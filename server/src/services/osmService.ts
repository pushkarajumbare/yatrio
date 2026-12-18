import axios from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import { appCache, LruTtlCache } from '../utils/cache.js';
import { logger } from '../utils/logger.js';
import { Poi, Archetype } from '../types/index.js';
import { OSM_FIXTURES } from '../data/osmFixtures.js';
import { classifyAndScoreTouristRelevance } from './planner/touristRelevanceClassifier.js';
import { isAttractionCandidate } from '../utils/entityResolver.js';

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

const persistentCachePath = path.resolve(process.cwd(), 'data', 'osm_cache.json');
const SUCCESS_CACHE_MS = 7 * 24 * 60 * 60 * 1000;
const FAILURE_CACHE_MS = 3 * 60 * 1000;
type PersistentCache = Record<string, { expiresAt: number; places: Poi[] }>;
function readPersistentCache(): PersistentCache {
  try { return JSON.parse(fs.readFileSync(persistentCachePath, 'utf8')) as PersistentCache; } catch { return {}; }
}
function writePersistentCache(cache: PersistentCache): void {
  try {
    fs.mkdirSync(path.dirname(persistentCachePath), { recursive: true });
    const tmp = `${persistentCachePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cache), 'utf8');
    fs.renameSync(tmp, persistentCachePath);
  } catch { /* OSM caching must never block a plan. */ }
}

/**
 * Builds an optimized Overpass QL query: balances archetype speed (out center 25) with broader Wikidata-filtered nwr discovery (out center 50)
 */
export function buildOverpassQuery(lat: number, lng: number, radiusM: number, archetype?: Archetype): string {
  const clampedRadius = Math.min(60000, Math.max(5000, radiusM));

  let tagFilters = `
    nwr["tourism"~"attraction|viewpoint|museum|gallery"]["name"](around:${clampedRadius},${lat},${lng});
    nwr["historic"~"monument|ruins|fort|castle|palace|memorial|archaeological_site"]["name"](around:${clampedRadius},${lat},${lng});
    nwr["natural"~"peak|waterfall|beach|cave_entrance"]["name"](around:${clampedRadius},${lat},${lng});
    nwr["amenity"~"place_of_worship|arts_centre|theatre"]["wikidata"](around:${clampedRadius},${lat},${lng});
    node["leisure"~"park|garden|nature_reserve"]["wikidata"](around:${clampedRadius},${lat},${lng});
  `;

  if (archetype === 'alpine_trek') {
    tagFilters = `
      node["natural"~"peak|pass|waterfall"](around:${clampedRadius},${lat},${lng});
      node["tourism"~"alpine_hut|wilderness_hut|viewpoint"](around:${clampedRadius},${lat},${lng});
    `;
  } else if (archetype === 'coastal_beach') {
    tagFilters = `
      node["natural"~"beach|cape"](around:${clampedRadius},${lat},${lng});
      node["tourism"~"viewpoint|attraction|museum"](around:${clampedRadius},${lat},${lng});
      node["historic"~"fort|lighthouse|monument"](around:${clampedRadius},${lat},${lng});
    `;
  } else if (archetype === 'wildlife_nature') {
    tagFilters = `
      node["boundary"="national_park"](around:${clampedRadius},${lat},${lng});
      node["leisure"~"nature_reserve|park"](around:${clampedRadius},${lat},${lng});
      node["tourism"~"viewpoint|camp_site|attraction"](around:${clampedRadius},${lat},${lng});
    `;
  } else if (archetype === 'heritage_cultural') {
    tagFilters = `
      node["historic"]["name"](around:${clampedRadius},${lat},${lng});
      node["amenity"="place_of_worship"]["wikidata"](around:${clampedRadius},${lat},${lng});
      node["tourism"~"museum|attraction|viewpoint"]["name"](around:${clampedRadius},${lat},${lng});
    `;
  }

  const limitClause = archetype === 'alpine_trek' ? 'out center 25;' : 'out center 50;';
  return `[out:json][timeout:25];
(${tagFilters});
${limitClause}`;
}

/**
 * Queries OpenStreetMap Overpass API for real geographic features and trailheads.
 * Retries across multiple public mirrors with backoff.
 * Fixtures are STRICTLY restricted to test/eval environments.
 */
export async function fetchOsmPlaces(
  lat: number,
  lng: number,
  radiusM = 15000,
  archetype?: Archetype
): Promise<Poi[]> {
  const cacheKey = LruTtlCache.hashKey('osm_places_v2', { lat: lat.toFixed(3), lng: lng.toFixed(3), radiusM, archetype });
  const stored = readPersistentCache();
  const diskHit = stored[cacheKey];
  if (diskHit && diskHit.expiresAt > Date.now() && Array.isArray(diskHit.places) && diskHit.places.length > 0) {
    const ttlSeconds = Math.max(1, Math.ceil((diskHit.expiresAt - Date.now()) / 1000));
    appCache.set(cacheKey, diskHit.places, ttlSeconds);
    return diskHit.places;
  }

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    const query = buildOverpassQuery(lat, lng, radiusM, archetype);
    let elements: OverpassElement[] = [];

    // OSM is optional enrichment. Race two mirrors with one 12 second budget.
    let loggedServerError = false;
    const mirrorRequests = OVERPASS_MIRRORS.map(async endpoint => {
      try {
        const res = await axios.post(
          endpoint,
          `data=${encodeURIComponent(query)}`,
          {
            headers: {
              'User-Agent': 'Yatrio/1.0 (travel-planner; contact@yatrio.com)',
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            timeout: 12000
          }
        );

        if (res.data && Array.isArray(res.data.elements)) {
          const found = res.data.elements as OverpassElement[];
        logger.debug('Overpass mirror fetch successful', {
            provider: 'osm',
            endpoint,
          status: res.status,
            elementsCount: found.length
          });
          if (found.length > 0) return found;
        }
      } catch (err: any) {
        const status = err.response?.status;
        const providerBody = err.response?.data;
        const bodyText = typeof providerBody === 'string' ? providerBody : JSON.stringify(providerBody || '');
        logger.debug('Overpass mirror attempt failed, trying next mirror', {
          provider: 'osm',
          endpoint,
          status,
          code: err.code,
          ...(status >= 500 && !loggedServerError ? { responseBody: bodyText.slice(0, 500) } : {})
        });
        if (status >= 500) loggedServerError = true;
      }
      return [] as OverpassElement[];
    });
    let timeoutId: ReturnType<typeof setTimeout>;
    const timeout = new Promise<OverpassElement[]>(resolve => { timeoutId = setTimeout(() => resolve([]), 12000); });
    elements = await Promise.race([
      Promise.any(mirrorRequests.map(p => p.then(found => { if (found.length) return found; throw new Error('No OSM elements'); }))).catch(() => [] as OverpassElement[]),
      timeout
    ]).finally(() => clearTimeout(timeoutId!));

    const isTestEnv = process.env.NODE_ENV === 'test' || process.env.EVAL_USE_FIXTURES === 'true';

    if (elements.length === 0) {
      if (isTestEnv) {
        // Only allowed in test/eval environment (Item 1: FIXTURES MUST NEVER SERVE REAL REQUESTS)
        const maxDistanceM = radiusM || 35000;
        elements = OSM_FIXTURES.filter(f => {
          const dLat = Math.abs(f.lat - lat) * 111000;
          const dLng = Math.abs(f.lon - lng) * 111000 * Math.cos((lat * Math.PI) / 180);
          const dist = Math.sqrt(dLat * dLat + dLng * dLng);
          return dist <= maxDistanceM;
        }) as any;

        if (elements.length > 0) {
          logger.info('Overpass offline in test environment, using test fixtures', { count: elements.length });
        } else {
          return [];
        }
      } else {
        // Production behavior: never serve fixtures; cache failed attempt briefly in memory only (do not poison disk cache)
        logger.info('Overpass queries failed across all public mirrors, proceeding without OSM data', {
          provider: 'osm',
          mirrorsAttempted: OVERPASS_MIRRORS.length
        });
        appCache.set(cacheKey, [], FAILURE_CACHE_MS / 1000);
        return [];
      }
    }

    const pois: Poi[] = [];
    for (const el of elements) {
      const name = el.tags?.name || el.tags?.['name:en'];
      if (!name) continue;

      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      if (pLat === undefined || pLng === undefined) continue;

      const tags = el.tags || {};
      const elevation = tags.ele ? parseInt(tags.ele, 10) : undefined;
      const category = tags.tourism || tags.natural || tags.historic || tags.leisure || tags.amenity || 'attraction';

      // Extract Wikipedia link safely when formatted as "en:Title" or plain title
      let wikipediaUrl: string | undefined;
      if (tags.wikipedia) {
        const w = tags.wikipedia.trim();
        const colonIdx = w.indexOf(':');
        if (colonIdx > 0 && colonIdx <= 5) {
          const langCode = w.slice(0, colonIdx).toLowerCase();
          const pageTitle = w.slice(colonIdx + 1).trim();
          wikipediaUrl = `https://${langCode}.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`;
        } else {
          wikipediaUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(w.replace(/ /g, '_'))}`;
        }
      }

      const rawWebsite = tags.website || tags['contact:website'] || tags.url;
      const officialWebsite =
        rawWebsite && /^https?:\/\//i.test(rawWebsite.trim()) ? rawWebsite.trim() : undefined;

      const addrParts = [
        tags['addr:housename'],
        tags['addr:street'],
        tags['addr:suburb'] || tags['addr:locality'],
        tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
        tags['addr:state'],
      ].filter(Boolean);
      const address = addrParts.length > 0 ? Array.from(new Set(addrParts)).join(', ') : undefined;

      const feeTag = (tags.fee || '').toLowerCase().trim();
      const entryFeeUnknown = feeTag !== 'no';
      let accessibility: string | undefined;
      if (tags.wheelchair === 'yes') accessibility = 'Wheelchair accessible';
      else if (tags.wheelchair === 'limited') accessibility = 'Limited wheelchair accessibility';
      else if (tags.wheelchair === 'no') accessibility = 'Not wheelchair accessible';

      pois.push({
        id: `osm-${el.type}-${el.id}`,
        name: name.trim(),
        category,
        archetype,
        coordinates: { lat: pLat, lng: pLng },
        elevationM: !isNaN(elevation as number) ? elevation : undefined,
        address,
        city: tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
        district: tags['addr:district'] || tags['addr:county'],
        state: tags['addr:state'],
        country: tags['addr:country'],
        description: tags.description || `Notable ${category.replace(/_/g, ' ')} landmark in ${name}`,
        estimatedDurationMinutes: 60,
        entryFeeINR: 0,
        entryFeeUnknown,
        openingHours: tags.opening_hours,
        openingHoursVerified: Boolean(tags.opening_hours),
        accessibility,
        officialWebsite,
        wikipediaUrl,
        sourceUrl: officialWebsite || wikipediaUrl || `https://www.openstreetmap.org/${el.type}/${el.id}`,
        provenance: {
          source: 'osm',
          verified: Boolean(tags.wikidata || wikipediaUrl),
          confidence: tags.wikidata || wikipediaUrl ? 0.92 : 0.65,
          lastVerified: new Date().toISOString()
        },
        crossRefs: {
          osmId: `${el.type}/${el.id}`,
          wikidataQid: tags.wikidata
        }
      });
    }

    const result = pois.slice(0, 50);
    if (!isTestEnv && result.length > 0) {
      stored[cacheKey] = { expiresAt: Date.now() + SUCCESS_CACHE_MS, places: result };
      const freshEntries = Object.entries(stored)
        .filter(([, entry]) => entry.expiresAt > Date.now() && Array.isArray(entry.places) && entry.places.length > 0)
        .slice(-500);
      writePersistentCache(Object.fromEntries(freshEntries));
    }
    return result;
  });
}

function photonHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Free OpenStreetMap Photon POI discovery across coastal, fort, temple, nature & viewpoint categories
 * when Overpass public mirrors return 429/timeout. Strictly validates OSM keys and distance bounds.
 */
export async function fetchPhotonPlaces(
  destination: string,
  lat: number,
  lng: number,
  radiusKm = 32,
  archetype?: Archetype
): Promise<Poi[]> {
  const isTestEnv =
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((a) => a.includes('--test') || a.includes('.test.'));
  if (isTestEnv || !destination || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return [];
  }

  const clampedRadius = Math.max(8, Math.min(60, Math.round(radiusKm)));
  const cacheKey = LruTtlCache.hashKey('photon_places_v1', {
    dest: destination.toLowerCase().trim(),
    lat: lat.toFixed(2),
    lng: lng.toFixed(2),
    radiusKm: clampedRadius,
    archetype: archetype || 'auto',
  });

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    const cleanCity = destination.split(',')[0].trim();
    const keywords =
      archetype === 'coastal_beach'
        ? ['beach', 'fort', 'temple', 'viewpoint']
        : archetype === 'alpine_trek' || archetype === 'wildlife_nature'
        ? ['waterfall', 'viewpoint', 'lake', 'temple', 'fort']
        : ['fort', 'temple', 'museum', 'viewpoint', 'beach', 'park'];

    const ALLOWED_NATURAL = new Set(['beach', 'waterfall', 'peak', 'cliff', 'cave_entrance', 'spring', 'island', 'bay']);
    const ALLOWED_LEISURE = new Set(['park', 'garden', 'nature_reserve', 'water_park']);
    const collected: Poi[] = [];
    const seen = new Set<string>();

    const responses = await Promise.all(
      keywords.map(async (kw) => {
        try {
          const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(`${cleanCity} ${kw}`)}&lat=${lat}&lon=${lng}&lang=en&limit=10`;
          const res = await axios.get(url, {
            headers: { 'User-Agent': 'YatrioTravelPlanner/1.0' },
            timeout: 3200,
          });
          return Array.isArray(res.data?.features) ? res.data.features : [];
        } catch {
          return [];
        }
      })
    );

    for (const features of responses) {
      for (const f of features) {
        const props = f?.properties || {};
        const coords = f?.geometry?.coordinates;
        const name = String(props.name || '').trim();
        if (!name || !Array.isArray(coords) || coords.length < 2 || !/[a-zA-Z]/.test(name)) continue;

        const pLng = Number(coords[0]);
        const pLat = Number(coords[1]);
        if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
        if (photonHaversineKm(lat, lng, pLat, pLng) > clampedRadius) continue;

        const osmKey = String(props.osm_key || '').toLowerCase();
        const osmVal = String(props.osm_value || '').toLowerCase();
        const isTouristTag =
          osmKey === 'historic' ||
          osmKey === 'tourism' ||
          (osmKey === 'natural' && ALLOWED_NATURAL.has(osmVal)) ||
          (osmKey === 'leisure' && ALLOWED_LEISURE.has(osmVal)) ||
          (osmKey === 'amenity' && osmVal === 'place_of_worship');

        if (!isTouristTag) continue;
        if (/\b(?:road|street|rd|lane|marg|nagar|society|chs|depot|school|college|hospital|office)\b/i.test(name)) continue;

        const norm = name.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
        if (!norm || seen.has(norm)) continue;

        const locality = [props.city || props.town || props.village, props.county, props.state].filter(Boolean).join(', ');
        const desc = `${osmVal ? osmVal.replace(/_/g, ' ') : osmKey} in ${locality || cleanCity}`;

        if (!isAttractionCandidate(name, osmVal || osmKey, desc)) continue;
        const rel = classifyAndScoreTouristRelevance({
          name,
          category: osmVal || osmKey,
          description: `OpenStreetMap ${desc}. Public coastal, historical, or cultural visitor landmark.`,
          provenance: { source: 'osm', verified: false, confidence: 0.75 },
        });
        if (!rel.eligible) continue;

        seen.add(norm);
        const osmId = props.osm_id ? `${props.osm_type || 'N'}/${props.osm_id}` : undefined;
        collected.push({
          id: `osm-photon-${osmId || norm.replace(/\s+/g, '-')}`,
          name,
          category: rel.inferredCategory,
          archetype,
          coordinates: { lat: pLat, lng: pLng },
          address: locality || undefined,
          city: props.city || props.town || props.village,
          district: props.county,
          state: props.state,
          country: props.country,
          description: `Real OpenStreetMap ${osmVal.replace(/_/g, ' ') || 'attraction'} located near ${locality || cleanCity}.`,
          estimatedDurationMinutes: osmVal === 'beach' ? 120 : 90,
          entryFeeINR: 0,
          entryFeeUnknown: true,
          openingHoursVerified: false,
          estimatedFields: ['openingHours', 'entryFeeINR'],
          sourceUrl: props.osm_id ? `https://www.openstreetmap.org/${props.osm_type === 'W' ? 'way' : props.osm_type === 'R' ? 'relation' : 'node'}/${props.osm_id}` : undefined,
          score: rel.score,
          provenance: {
            source: 'osm',
            verified: false,
            confidence: 0.72,
            lastVerified: new Date().toISOString(),
            reason: `OSM Photon spatial match (${osmKey}=${osmVal})`,
          },
          crossRefs: osmId ? { osmId } : undefined,
        });
      }
    }

    return collected.slice(0, 36);
  });
}
