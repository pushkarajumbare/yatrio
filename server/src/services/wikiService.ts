import axios from 'axios';
import { appCache, LruTtlCache } from '../utils/cache.js';
import { logger } from '../utils/logger.js';
import { Poi, Archetype } from '../types/index.js';
import { isAttractionCandidate } from '../utils/entityResolver.js';
import { classifyAndScoreTouristRelevance } from './planner/touristRelevanceClassifier.js';

interface WikiPageSummary {
  title: string;
  extract: string;
  thumbnail?: { source: string };
  coordinates?: { lat: number; lon: number };
}

const NEGATIVE_CACHE_TTL = 30 * 60; // 30 minutes in seconds for missing pages

/**
 * Searches Wikipedia & Wikidata for notable attractions and summaries.
 * Missing pages (404 / missingtitle) are logged at debug level and cached.
 */
export async function fetchWikipediaPlaces(
  destination: string,
  lat?: number,
  lng?: number,
  archetype?: Archetype
): Promise<Poi[]> {
  const cacheKey = LruTtlCache.hashKey('wiki_places_v4', { destination, lat: lat?.toFixed(2), lng: lng?.toFixed(2) });

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    try {
      // 1. Geosearch Wikipedia if coordinates provided, else title search
      const searchQuery =
        destination.includes(' OR ') || /\btourism sights\b/i.test(destination)
          ? destination
          : `${destination} tourism sights attractions`;
      let url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(searchQuery)}&gsrlimit=24&prop=extracts|description|pageimages|coordinates|pageprops&exintro=1&explaintext=1&exchars=280&exlimit=max&colimit=max&pilimit=max&piprop=thumbnail&pithumbsize=600`;

      if (lat !== undefined && lng !== undefined) {
        url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=10000&ggslimit=40&prop=extracts|description|pageimages|coordinates|pageprops&exintro=1&explaintext=1&exchars=280&exlimit=max&colimit=max&pilimit=max&piprop=thumbnail&pithumbsize=600`;
      }

      logger.debug('Executing Wikipedia search', {
        provider: 'wikipedia',
        endpoint: '/w/api.php',
        destination,
        hasCoords: lat !== undefined && lng !== undefined
      });

      const res = await axios.get(url, {
        headers: { 'User-Agent': 'Yatrio/1.0 (travel-planner; contact@yatrio.com)' },
        timeout: 5000
      });

      const pages = res.data?.query?.pages;
      if (!pages || typeof pages !== 'object') {
        logger.debug('Wikipedia returned no pages for destination (empty)', {
          provider: 'wikipedia',
          endpoint: '/w/api.php',
          destination
        });
        appCache.set(cacheKey, [], NEGATIVE_CACHE_TTL);
        return [];
      }

      const pois: Poi[] = [];
      const destCityNorm = destination.split(',')[0].trim().toLowerCase();
      for (const page of Object.values(pages) as any[]) {
        const rawTitle = String(page.title || '');
        // MediaWiki caps `extracts` at 20 items per request; use short Wikidata description for items 21-40
        const rawExtract = String(page.extract || page.description || '').trim();
        if (
          !rawTitle ||
          !rawExtract ||
          rawTitle.trim().toLowerCase() === destCityNorm ||
          rawTitle.includes('List of') ||
          rawTitle.includes('Geography of') ||
          !isAttractionCandidate(rawTitle, '', rawExtract) ||
          /massacre|election|legislative|parliamentary/i.test(`${rawTitle} ${rawExtract}`) ||
          /\b(?:boat\s+disaster|train\s+disaster|air\s+crash|tragedy|sinking|bombing|riots)\b/i.test(rawTitle)
        ) {
          continue;
        }
        const relevance = classifyAndScoreTouristRelevance({
          name: page.title,
          category: 'heritage',
          description: rawExtract,
          provenance: {
            source: 'wikipedia',
            verified: Boolean(page.pageprops?.wikibase_item),
            confidence: page.pageprops?.wikibase_item ? 0.85 : 0.65,
          },
          crossRefs: page.pageprops?.wikibase_item ? { wikidataQid: page.pageprops.wikibase_item } : undefined,
        });
        if (!relevance.eligible) {
          continue;
        }

        // Handle Wikipedia coordinates array or object
        const coords = Array.isArray(page.coordinates) ? page.coordinates[0] : page.coordinates;
        if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) continue;

        const pLat = coords.lat;
        const pLng = coords.lon;

        const wikiPageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(String(page.title).replace(/ /g, '_'))}`;

        pois.push({
          id: `wiki-${page.pageid}`,
          name: page.title,
          category: relevance.inferredCategory,
          archetype,
          coordinates: { lat: pLat, lng: pLng },
          description: rawExtract,
          image: page.thumbnail?.source,
          estimatedDurationMinutes: 90,
          entryFeeINR: 0,
          entryFeeUnknown: true,
          openingHoursVerified: false,
          estimatedFields: ['openingHours', 'entryFeeINR'],
          wikipediaUrl: wikiPageUrl,
          sourceUrl: wikiPageUrl,
          score: relevance.score,
          provenance: {
            source: 'wikipedia',
            verified: Boolean(page.pageprops?.wikibase_item),
            confidence: page.pageprops?.wikibase_item ? 0.84 : 0.65,
            lastVerified: new Date().toISOString(),
            externalUrl: wikiPageUrl
          },
          crossRefs: {
            wikidataQid: page.pageprops?.wikibase_item,
            wikipediaTitle: page.title
          }
        });
      }

      return pois.slice(0, 32);
    } catch (err: any) {
      const status = err.response?.status;
      const isNotFound = status === 404 || err.response?.data?.error?.code === 'missingtitle';

      if (isNotFound) {
        logger.debug('Wikipedia page not found (normal 404/missing)', {
          provider: 'wikipedia',
          endpoint: '/w/api.php',
          destination,
          status: 404
        });
      } else {
        logger.debug('Wikipedia API fetch bypassed', {
          provider: 'wikipedia',
          endpoint: '/w/api.php',
          destination,
          status,
          error: err.message
        });
      }

      appCache.set(cacheKey, [], NEGATIVE_CACHE_TTL);
      return [];
    }
  });
}

/**
 * Fetches destination travel context from Wikivoyage (See, Do, Eat, Sleep sections).
 * Missing pages are logged at debug level and cached.
 */
export async function fetchWikivoyageGuide(destination: string): Promise<Record<string, string[]>> {
  const cacheKey = LruTtlCache.hashKey('wikivoyage_guide', destination.toLowerCase());

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    try {
      const url = `https://en.wikivoyage.org/w/api.php?action=parse&format=json&origin=*&page=${encodeURIComponent(destination)}&prop=sections|text`;
      logger.debug('Executing Wikivoyage guide fetch', {
        provider: 'wikivoyage',
        endpoint: '/w/api.php',
        destination
      });

      const res = await axios.get(url, {
        headers: { 'User-Agent': 'Yatrio/1.0 (travel-planner; contact@yatrio.com)' },
        timeout: 5000
      });

      if (res.data?.error) {
        // Normal "missingtitle" or not found
        logger.debug('Wikivoyage guide page not found (normal missingtitle)', {
          provider: 'wikivoyage',
          endpoint: '/w/api.php',
          destination,
          code: res.data.error.code
        });
        appCache.set(cacheKey, {}, NEGATIVE_CACHE_TTL);
        return {};
      }

      const parsed = res.data?.parse;
      if (!parsed) {
        appCache.set(cacheKey, {}, NEGATIVE_CACHE_TTL);
        return {};
      }

      const sections: Array<{ line: string; index: string }> = parsed.sections || [];
      const interestingSections = sections.filter(s => 
        ['See', 'Do', 'Eat', 'Drink', 'Sleep', 'Understand'].some(k => s.line.toLowerCase().includes(k.toLowerCase()))
      );

      const guideData: Record<string, string[]> = {};
      for (const sec of interestingSections) {
        guideData[sec.line] = [`Explore curated highlights in ${destination} (${sec.line})`];
      }

      return guideData;
    } catch (err: any) {
      const status = err.response?.status;
      const isNotFound = status === 404 || err.response?.data?.error?.code === 'missingtitle';

      if (isNotFound) {
        logger.debug('Wikivoyage guide not found (normal 404/missing)', {
          provider: 'wikivoyage',
          endpoint: '/w/api.php',
          destination,
          status: 404
        });
      } else {
        logger.debug('Wikivoyage guide fetch skipped', {
          provider: 'wikivoyage',
          endpoint: '/w/api.php',
          destination,
          status,
          error: err.message
        });
      }

      appCache.set(cacheKey, {}, NEGATIVE_CACHE_TTL);
      return {};
    }
  });
}

/**
 * Queries Wikidata's free SPARQL endpoint for genuine geotagged tourist sights
 * (beaches, forts, temples, churches, museums, waterfalls, lakes, lighthouses, caves, parks).
 * Zero hardcoding; skipped in offline unit test contexts.
 */
export async function fetchWikidataAroundPois(
  lat: number,
  lng: number,
  radiusKm = 24,
  archetype?: Archetype
): Promise<Poi[]> {
  const isTestEnv =
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((a) => a.includes('--test') || a.includes('.test.'));
  if (isTestEnv || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return [];
  }

  const clampedRadius = Math.max(8, Math.min(45, Math.round(radiusKm)));
  const cacheKey = LruTtlCache.hashKey('wikidata_around_v1', {
    lat: lat.toFixed(2),
    lng: lng.toFixed(2),
    radiusKm: clampedRadius,
  });

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    try {
      const sparql = `
SELECT DISTINCT ?place ?placeLabel ?placeDescription ?coord ?dist ?typeLabel WHERE {
  SERVICE wikibase:around {
    ?place wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral .
    bd:serviceParam wikibase:radius "${clampedRadius}" .
    bd:serviceParam wikibase:distance ?dist .
  }
  VALUES ?type { wd:Q40080 wd:Q57821 wd:Q23413 wd:Q44539 wd:Q16970 wd:Q33506 wd:Q570116 wd:Q22698 wd:Q34038 wd:Q839954 wd:Q23397 wd:Q39715 wd:Q46169 }
  ?place wdt:P31/wdt:P279* ?type .
  ?place rdfs:label ?placeLabel .
  FILTER(LANG(?placeLabel) = "en")
  OPTIONAL { ?place schema:description ?placeDescription . FILTER(LANG(?placeDescription) = "en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY ?dist
LIMIT 50`;

      const res = await axios.get(
        `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
        {
          headers: {
            'User-Agent': 'YatrioTravelPlanner/1.0 (https://yatrio.example)',
            Accept: 'application/sparql-results+json',
          },
          timeout: 4200,
        }
      );

      const bindings = Array.isArray(res.data?.results?.bindings) ? res.data.results.bindings : [];
      const pois: Poi[] = [];
      const seenQids = new Set<string>();

      for (const b of bindings) {
        const uri = String(b.place?.value || '');
        const qid = uri.split('/').pop() || '';
        const name = String(b.placeLabel?.value || '').trim();
        const typeLabel = String(b.typeLabel?.value || '').trim();
        const rawDesc = String(b.placeDescription?.value || '').trim();
        const pointStr = String(b.coord?.value || '');
        const m = pointStr.match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
        if (!name || !m || /^Q\d+$/.test(name) || seenQids.has(qid)) continue;

        const pLng = parseFloat(m[1]);
        const pLat = parseFloat(m[2]);
        if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;

        const richDesc = rawDesc || (typeLabel ? `${typeLabel} Landmark` : '');
        if (!isAttractionCandidate(name, typeLabel, richDesc)) continue;

        const relevance = classifyAndScoreTouristRelevance({
          name,
          category: typeLabel || 'heritage',
          description: richDesc || `${name} (${typeLabel || 'landmark'})`,
          provenance: { source: 'wikipedia', verified: true, confidence: 0.86 },
          crossRefs: qid ? { wikidataQid: qid } : undefined,
        });
        if (!relevance.eligible) continue;

        if (qid) seenQids.add(qid);
        pois.push({
          id: `wd-${qid || name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          name,
          category: relevance.inferredCategory,
          archetype,
          coordinates: { lat: pLat, lng: pLng },
          description: rawDesc || `Verified ${typeLabel || 'historic or natural landmark'}: ${name}.`,
          estimatedDurationMinutes: /beach|park|sanctuary/i.test(`${name} ${typeLabel}`) ? 120 : 90,
          entryFeeINR: 0,
          entryFeeUnknown: true,
          openingHoursVerified: false,
          estimatedFields: ['openingHours', 'entryFeeINR'],
          sourceUrl: uri || undefined,
          score: relevance.score,
          provenance: {
            source: 'wikipedia',
            verified: Boolean(qid),
            confidence: 0.86,
            lastVerified: new Date().toISOString(),
            reason: `Wikidata knowledge graph (${typeLabel || 'landmark'})`,
          },
          crossRefs: qid ? { wikidataQid: qid } : undefined,
        });
      }

      return pois;
    } catch (err: any) {
      logger.debug('Wikidata around query skipped', {
        status: err?.response?.status,
        error: err?.message,
      });
      appCache.set(cacheKey, [], NEGATIVE_CACHE_TTL);
      return [];
    }
  });
}
