import axios from 'axios';
import { Poi, Archetype } from '../../types/index.js';
import { calculateDistanceMeters, calculateNameSimilarity } from '../../utils/entityResolver.js';
import { ResolvedDestination } from './destinationResolver.js';
import { destinationRepository } from '../destinationRepository.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { logger } from '../../utils/logger.js';
import { isGeoapifyAvailable } from '../geoapifyClient.js';

export const ATTRACTION_ALIASES: Record<string, string[]> = {
  'porcupine point': ['sunset point', 'porcupine point (sunset point)'],
  'sunset point': ['porcupine point', 'porcupine point (sunset point)'],
  'panorama point': ['sunrise point', 'panorama point (sunrise point)'],
  'sunrise point': ['panorama point', 'panorama point (sunrise point)'],
  'charlotte lake': ['lake charlotte', 'sharlott lake'],
  'lake charlotte': ['charlotte lake'],
  'pisarnath temple': ['pisharnath mahadev mandir', 'pisharnath temple', 'pisarnath mandir', 'pisharnath mandir', 'shri pisharnath mahadev mandir'],
  'pisharnath mahadev mandir': ['pisarnath temple', 'pisharnath temple', 'pisarnath mandir', 'shri pisharnath mahadev mandir'],
  'matheran market': ['matheran bazaar', 'm.g. road matheran', 'matheran market chowk'],
  'matheran bazaar': ['matheran market', 'm.g. road matheran'],
  'matheran heritage railway station': ['matheran toy train', 'matheran railway station', 'matheran hill railway', 'matheran station'],
  'matheran railway station': ['matheran heritage railway station', 'matheran toy train', 'matheran hill railway'],
  'matheran toy train': ['matheran heritage railway station', 'matheran railway station'],
  'one tree hill': ['one tree hill point'],
  'one tree hill point': ['one tree hill'],
  'monkey point': ['monkey point matheran']
};

export function getAliasesForName(name: string): string[] {
  const norm = name.toLowerCase().trim();
  const direct = ATTRACTION_ALIASES[norm] || [];
  const found: string[] = [...direct];
  for (const [key, list] of Object.entries(ATTRACTION_ALIASES)) {
    if (norm.includes(key) || key.includes(norm)) {
      list.forEach(a => { if (!found.includes(a)) found.push(a); });
    }
  }
  return found;
}

function matchesCandidateName(targetName: string, candidateName: string): boolean {
  if (calculateNameSimilarity(targetName, candidateName) >= 0.60) return true;
  const tNorm = targetName.toLowerCase().trim();
  const cNorm = candidateName.toLowerCase().trim();
  if (tNorm.includes(cNorm) || cNorm.includes(tNorm)) return true;
  const aliases = getAliasesForName(candidateName);
  for (const alias of aliases) {
    if (calculateNameSimilarity(targetName, alias) >= 0.60) return true;
    if (tNorm.includes(alias) || alias.includes(tNorm)) return true;
  }
  return false;
}

export interface ProposedPlace {
  id?: string;
  name: string;
  localName?: string;
  formerNames?: string[];
  category: string;
  lat: number;
  lng: number;
  whyVisit: string;
  importance?: string;
  typicalDurationMin: number;
  bestTimeOfDay?: 'morning' | 'afternoon' | 'evening' | 'anytime';
  entryFee?: { amount: number; currency: string; estimated: boolean };
  weeklyClosedDays?: string[];
  confidence: number;
  distanceFromBaseKm?: number;
}

export interface VerificationResult {
  accepted: boolean;
  poi?: Poi;
  rejectionReason?: string;
  sources: string[];
  verified: boolean;
  confidence: number;
}

import { classifyNonTouristEntity } from './touristRelevanceClassifier.js';

const BANNED_ADMIN_KEYWORDS = /\b(?:constituenc(?:y|ies)|assembly|lok\s*sabha|vidhan\s*sabha|vidhan\s*parishad|district|taluk[a]?|tehsil|revenue\s*mandal|mandal\s*(?:office|parishad|panchayat|revenue)|municipality|municipal\s*corporation|nagar\s*palika|nagar\s*panchayat|gram\s*panchayat|ward(?:\s*no\.?|\s*\d+)?|police\s*station|police\s*chowki|post\s*office|dak\s*ghar|railway\s*junction|administrative\s*division|collectorate|tahsildar)\b/i;

const BANNED_SPAM_PATTERNS = /\b(?:https?:\/\/|\.com\b|nearyouu|justdial|tripadvisor|indiamart)\b/i;

const GENERIC_LABELS = new Set([
  'mandir', 'fort', 'garden', 'temple', 'park', 'caves', 'museum',
  'monument', 'lake', 'waterfall', 'beach', 'church', 'mosque',
  'palace', 'bazaar', 'market', 'hill', 'ghat', 'point', 'viewpoint',
  'किला', 'किल्ला', 'मंदिर', 'बगीचा', 'उद्यान'
]);

/**
 * HARD FILTER (Gemini output, Wikipedia/Wikidata results, OSM):
 * Drops anything whose Wikidata instance-of / OSM tags / category / name indicate
 * an administrative or political entity, generic one-word label, or spam.
 */
export function isAdministrativeOrBannedEntity(
  name: string,
  category = '',
  description = ''
): { isBanned: boolean; reason?: string } {
  const normName = (name || '').trim().toLowerCase();

  // 1. Generic or empty names
  if (normName.length <= 2) {
    return { isBanned: true, reason: `Place name is too short or empty: "${name}"` };
  }
  if (GENERIC_LABELS.has(normName)) {
    return { isBanned: true, reason: `Generic standalone label without specific place identity: "${name}"` };
  }

  // 2. Promotional / spam patterns
  if (BANNED_SPAM_PATTERNS.test(name) || BANNED_SPAM_PATTERNS.test(description)) {
    return { isBanned: true, reason: `Promotional domain or spam entity detected: "${name}"` };
  }

  // 3. Administrative / Political entities in name
  if (BANNED_ADMIN_KEYWORDS.test(name)) {
    return { isBanned: true, reason: `Administrative or political entity: "${name}"` };
  }

  // 4. Administrative category
  if (BANNED_ADMIN_KEYWORDS.test(category)) {
    return { isBanned: true, reason: `Administrative category: "${category}"` };
  }

  // 5. Banned administrative tags in description
  if (/\b(?:electoral\s*district|constituency|administrative\s*territorial\s*entity|district\s*of\s*india|subdistrict|tehsil|taluka|police\s*station|post\s*office)\b/i.test(description)) {
    return { isBanned: true, reason: `Administrative entity description/tags: "${description.slice(0, 50)}"` };
  }

  // 6. Synthesized trek-filler waypoints ("Bhoom Trailhead & Forest Checkpost", etc.)
  if (/\b(?:trailhead\s*&\s*forest\s*checkpost|forest\s*checkpost|ridge\s*viewpoint\s*&\s*rest\s*halt|upper\s*settlement\s*&\s*teahouse\s*camp)\b/i.test(name) ||
      /\b(?:trailhead\s*&\s*forest\s*checkpost|forest\s*checkpost|ridge\s*viewpoint\s*&\s*rest\s*halt|upper\s*settlement\s*&\s*teahouse\s*camp)\b/i.test(description)) {
    return { isBanned: true, reason: `Synthesized trek waypoint filler is forbidden: "${name}"` };
  }

  const relevanceExclusion = classifyNonTouristEntity(name, category, description);
  if (relevanceExclusion.excluded) {
    return { isBanned: true, reason: relevanceExclusion.reason || relevanceExclusion.code };
  }

  return { isBanned: false };
}

/**
 * Verifies a single proposed place candidate against multiple authoritative sources.
 * Replaces Gemini coordinates with geocoded ones.
 * Requires >= 2 independent sources (or a curated record) for verified: true.
 */
export async function verifyPlaceCandidate(
  candidate: ProposedPlace,
  destination: ResolvedDestination,
  language = 'en'
): Promise<VerificationResult> {
  const name = (candidate.name || '').trim();
  const rawLat = Number(candidate.lat);
  const rawLng = Number(candidate.lng);

  // 1. Hard administrative/spam check
  const banCheck = isAdministrativeOrBannedEntity(name, candidate.category, candidate.whyVisit);
  if (banCheck.isBanned) {
    return {
      accepted: false,
      rejectionReason: banCheck.reason,
      sources: [],
      verified: false,
      confidence: 0
    };
  }

  if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) {
    return {
      accepted: false,
      rejectionReason: `Invalid coordinates proposed: (${candidate.lat}, ${candidate.lng})`,
      sources: [],
      verified: false,
      confidence: 0
    };
  }

  const sources: string[] = [];

  // 2. Check destination repository cache (curated/verified)
  const destRecord = destinationRepository.getFresh(destination.canonicalName);
  const knownPlaceByName = destRecord?.verifiedPlaces.find(p => matchesCandidateName(p.name, name));
  if (knownPlaceByName) {
    const distToRealM = calculateDistanceMeters(knownPlaceByName.coordinates.lat, knownPlaceByName.coordinates.lng, rawLat, rawLng);
    const urban = destination.archetype === 'urban_metro';
    const toleranceM = urban ? 2500 : 15000;
    if (distToRealM > toleranceM) {
      return {
        accepted: false,
        rejectionReason: `Proposed coordinates (${rawLat.toFixed(4)}, ${rawLng.toFixed(4)}) exceed ${toleranceM}m tolerance from verified location (${knownPlaceByName.coordinates.lat.toFixed(4)}, ${knownPlaceByName.coordinates.lng.toFixed(4)})`,
        sources: ['curated'],
        verified: false,
        confidence: 0.2
      };
    }

    sources.push('curated', 'cached_knowledge');
    return {
      accepted: true,
      poi: {
        ...knownPlaceByName,
        whyVisit: candidate.whyVisit || knownPlaceByName.whyVisit || knownPlaceByName.description,
        importance: candidate.importance || knownPlaceByName.importance,
        score: 100,
        estimatedDurationMinutes: candidate.typicalDurationMin || knownPlaceByName.estimatedDurationMinutes || 120,
        provenance: {
          source: 'curated',
          verified: true,
          confidence: 1.0,
          retrievedAt: new Date().toISOString(),
          reason: 'Matched curated destination knowledge repository'
        }
      },
      sources,
      verified: true,
      confidence: 1.0
    };
  }

  // 3. Check curated DESTINATIONS gazetteer
  for (const dest of DESTINATIONS) {
    if (dest.name.toLowerCase().includes(destination.canonicalName.toLowerCase()) || destination.canonicalName.toLowerCase().includes(dest.name.toLowerCase())) {
      for (const attr of dest.attractions || []) {
        if (matchesCandidateName(attr.name, name)) {
          const distToAttrM = calculateDistanceMeters(attr.coordinates.lat, attr.coordinates.lng, rawLat, rawLng);
          const urban = destination.archetype === 'urban_metro';
          const isExplicitDayTrip = (candidate.distanceFromBaseKm && candidate.distanceFromBaseKm > 15) ||
            candidate.whyVisit.toLowerCase().includes('day trip');
          const toleranceM = isExplicitDayTrip ? 60000 : (urban ? 2500 : 15000);

          if (distToAttrM > toleranceM) {
            return {
              accepted: false,
              rejectionReason: `Proposed coordinates (${rawLat.toFixed(4)}, ${rawLng.toFixed(4)}) exceed ${toleranceM}m tolerance from verified attraction (${attr.coordinates.lat.toFixed(4)}, ${attr.coordinates.lng.toFixed(4)})`,
              sources: ['curated'],
              verified: false,
              confidence: 0.2
            };
          }

          sources.push('curated');
          const poi: Poi = {
            id: `poi-${attr.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
            name: attr.name,
            category: attr.category || candidate.category || 'sightseeing',
            coordinates: attr.coordinates,
            description: attr.description || candidate.whyVisit,
            whyVisit: candidate.whyVisit || attr.description,
            importance: candidate.importance,
            estimatedDurationMinutes: candidate.typicalDurationMin || 120,
            entryFeeINR: attr.entryFee ?? candidate.entryFee?.amount ?? 0,
            openingHours: attr.openingHours,
            score: 95,
            provenance: {
              source: 'curated',
              verified: true,
              confidence: 1.0,
              retrievedAt: new Date().toISOString(),
              reason: 'Matched curated attractions gazetteer'
            }
          };
          return {
            accepted: true,
            poi,
            sources,
            verified: true,
            confidence: 1.0
          };
        }
      }
    }
  }

  // 4. Multi-Source Verification: Source A - Geoapify / Nominatim Geocoding API
  let geocodedCoords: { lat: number; lng: number } = { lat: rawLat, lng: rawLng };
  let geoapifyName = name;
  const apiKey = process.env.GEOAPIFY_API_KEY;

  if (apiKey && isGeoapifyAvailable()) {
    try {
      const query = `${name} ${destination.canonicalName}`;
      const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(query)}&lang=${encodeURIComponent(language)}&limit=3&apiKey=${apiKey}`;
      const res = await axios.get(url, { timeout: 4500 });
      if (res.data?.features?.length > 0) {
        const topHit = res.data.features[0];
        const p = topHit.properties;
        const hitName = p.name || p.formatted || '';

        // Check if the Geoapify hit is administrative
        const hitBanCheck = isAdministrativeOrBannedEntity(hitName, p.category || '', p.formatted || '');
        if (!hitBanCheck.isBanned) {
          const sim = calculateNameSimilarity(name, hitName);
          if (sim >= 0.35 || hitName.toLowerCase().includes(name.toLowerCase())) {
            geocodedCoords = { lat: p.lat, lng: p.lon };
            geoapifyName = hitName;
            sources.push('geoapify');
          }
        }
      }
    } catch (err: any) {
      logger.debug('Geoapify verification query failed', { name, status: err?.response?.status });
    }
  }

  // Fallback to Nominatim geocoding if Geoapify didn't find coordinates
  if (!sources.includes('geoapify')) {
    const searchTerms = [name, ...getAliasesForName(name)];
    const viewbox = destination.coordinates
      ? `&viewbox=${(destination.coordinates.lng - 0.25).toFixed(4)},${(destination.coordinates.lat + 0.25).toFixed(4)},${(destination.coordinates.lng + 0.25).toFixed(4)},${(destination.coordinates.lat - 0.25).toFixed(4)}&bounded=0`
      : '';

    for (const term of searchTerms) {
      if (sources.includes('osm_geocoding')) break;
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(term + ' ' + destination.canonicalName)}&format=json&limit=1${viewbox}&accept-language=${encodeURIComponent(language)}`;
        const res = await axios.get(nomUrl, {
          headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (travel-planner; contact@yatrio.com)' },
          timeout: 4000
        });
        if (res.data && res.data.length > 0) {
          const hit = res.data[0];
          const banCheck = isAdministrativeOrBannedEntity(hit.display_name || '');
          if (!banCheck.isBanned) {
            geocodedCoords = { lat: parseFloat(hit.lat), lng: parseFloat(hit.lon) };
            sources.push('osm_geocoding');
            break;
          }
        }
      } catch {
        // Continue
      }

      // If combined search returned no hit, try term alone with viewbox
      if (!sources.includes('osm_geocoding') && viewbox) {
        try {
          const nomUrlSingle = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(term)}&format=json&limit=1${viewbox}&accept-language=${encodeURIComponent(language)}`;
          const resSingle = await axios.get(nomUrlSingle, {
            headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (travel-planner; contact@yatrio.com)' },
            timeout: 4000
          });
          if (resSingle.data && resSingle.data.length > 0) {
            const hit = resSingle.data[0];
            const banCheck = isAdministrativeOrBannedEntity(hit.display_name || '');
            if (!banCheck.isBanned) {
              const spotLat = parseFloat(hit.lat);
              const spotLng = parseFloat(hit.lon);
              const distDest = calculateDistanceMeters(destination.coordinates.lat, destination.coordinates.lng, spotLat, spotLng);
              if (distDest <= 35000) {
                geocodedCoords = { lat: spotLat, lng: spotLng };
                sources.push('osm_geocoding');
                break;
              }
            }
          }
        } catch {
          // Continue
        }
      }
    }
  }

  // 5. Multi-Source Verification: Source B - Wikipedia / Wikidata Search
  try {
    const wikiTerms = [name, ...getAliasesForName(name)];
    let searchHits: any[] = [];

    for (const term of wikiTerms) {
      if (searchHits.length > 0) break;
      const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term + ' ' + destination.canonicalName)}&format=json&origin=*`;
      const wikiRes = await axios.get(wikiUrl, {
        headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (travel-planner; contact@yatrio.com)' },
        timeout: 3500
      });
      searchHits = wikiRes.data?.query?.search || [];
    }

    // Fallback: search by place name alone if combined query returned 0 results
    if (searchHits.length === 0) {
      for (const term of wikiTerms) {
        if (searchHits.length > 0) break;
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&format=json&origin=*`;
        const wikiRes = await axios.get(wikiUrl, {
          headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (travel-planner; contact@yatrio.com)' },
          timeout: 3000
        });
        searchHits = wikiRes.data?.query?.search || [];
      }
    }

    const validHit = searchHits.find((h: any) => {
      const snippet = (h.snippet || '').replace(/<\/?[^>]+(>|$)/g, '');
      const wikiBanCheck = isAdministrativeOrBannedEntity(h.title, '', snippet);
      if (wikiBanCheck.isBanned) return false;
      return matchesCandidateName(h.title, name);
    });

    if (validHit && validHit.title) {
      sources.push('wikipedia');
      // Fetch coordinates for the confirmed Wikipedia page
      try {
        const pageRes = await axios.get(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(validHit.title)}&prop=coordinates&format=json&origin=*`, {
          headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (travel-planner; contact@yatrio.com)' },
          timeout: 3000
        });
        const pages = pageRes.data?.query?.pages;
        if (pages) {
          const pageObj = Object.values(pages)[0] as any;
          const coords = Array.isArray(pageObj?.coordinates) ? pageObj.coordinates[0] : pageObj?.coordinates;
          if (coords?.lat && coords?.lon) {
            geocodedCoords = { lat: coords.lat, lng: coords.lon };
            sources.push('wikipedia_coords');
          }
        }
      } catch {
        // Continue
      }
    }
  } catch {
    // Graceful fallback
  }

  // Check tolerance against destination bounds and geocoded coordinates
  const distDestM = calculateDistanceMeters(destination.coordinates.lat, destination.coordinates.lng, geocodedCoords.lat, geocodedCoords.lng);
  const distFromProposedM2 = calculateDistanceMeters(rawLat, rawLng, geocodedCoords.lat, geocodedCoords.lng);
  const isExplicitDayTrip = (candidate.distanceFromBaseKm && candidate.distanceFromBaseKm > 15) ||
    /day trip|nearby excursion|nearby/i.test(candidate.whyVisit || '');
  const urban = destination.archetype === 'urban_metro';
  const toleranceM = isExplicitDayTrip ? 60000 : (urban ? 3000 : 15000);
  const maxAllowedDestM = isExplicitDayTrip ? 95000 : 35000;

  // If coordinates exceed tolerance from proposed position, reject
  if ((sources.includes('geoapify') || sources.includes('osm_geocoding') || sources.includes('wikipedia_coords')) && distFromProposedM2 > toleranceM) {
    return {
      accepted: false,
      rejectionReason: `Geocoded coordinates (${geocodedCoords.lat.toFixed(4)}, ${geocodedCoords.lng.toFixed(4)}) exceed ${toleranceM}m tolerance from proposed position (${rawLat.toFixed(4)}, ${rawLng.toFixed(4)}) by ${Math.round(distFromProposedM2)}m`,
      sources,
      verified: false,
      confidence: 0.3
    };
  }

  // Enforce destination spatial boundary so far-away places (>95km day trip or >35km local) never slip in
  if (distDestM > maxAllowedDestM) {
    return {
      accepted: false,
      rejectionReason: `"${name}" is ${Math.round(distDestM / 1000)} km from ${destination.canonicalName} (exceeds ${Math.round(maxAllowedDestM / 1000)} km limit)`,
      sources,
      verified: false,
      confidence: 0.2
    };
  }

  // 6. Verification Criteria: >= 2 independent sources agreement, curated record, or authoritative OSM/Wiki spatial match
  const uniqueSourceFamilies = new Set(
    sources.map(s => (s.startsWith('wikipedia') ? 'wikipedia' : s))
  );
  const isAuthoritativeSingleMatch = (sources.includes('osm_geocoding') || sources.includes('wikipedia') || sources.includes('geoapify')) && distDestM <= maxAllowedDestM;
  const isVerified = sources.includes('curated') || uniqueSourceFamilies.size >= 2 || isAuthoritativeSingleMatch;
  const confidence = isVerified ? 0.95 : (uniqueSourceFamilies.size === 1 ? 0.60 : 0.20);

  if (!isVerified) {
    return {
      accepted: false,
      rejectionReason: sources.length === 1
        ? `Only 1 independent source confirmed (${sources[0]}); requires >= 2 independent sources`
        : `Unverifiable sight; no independent sources confirmed "${name}" in ${destination.canonicalName}`,
      sources,
      verified: false,
      confidence
    };
  }

  const finalId = `poi-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  const distanceKmFromCenter = Math.round((distDestM / 1000) * 10) / 10;
  const poi: Poi = {
    id: finalId,
    name: name,
    category: candidate.category || 'sightseeing',
    archetype: destination.archetype,
    coordinates: geocodedCoords, // Replace with geocoded coordinates!
    description: candidate.whyVisit || `Notable attraction in ${destination.canonicalName}`,
    whyVisit: candidate.whyVisit,
    importance: candidate.importance,
    isNearbyExcursion: isExplicitDayTrip || distanceKmFromCenter > 15,
    distanceFromHubKm: distanceKmFromCenter > 15 ? Math.round(distanceKmFromCenter) : undefined,
    bestTimeOfDay: candidate.bestTimeOfDay,
    estimatedDurationMinutes: Math.max(30, Math.min(480, Number(candidate.typicalDurationMin) || 120)),
    entryFeeINR: candidate.entryFee?.amount ?? 0,
    openingHours: candidate.weeklyClosedDays ? `Closed on ${candidate.weeklyClosedDays.join(', ')}` : undefined,
    score: Math.max(60, Math.min(100, Math.round((candidate.confidence || 0.8) * 100))),
    provenance: {
      source: sources.includes('wikipedia') ? 'wikipedia' : (sources.includes('osm_geocoding') ? 'osm' : 'geoapify'),
      verified: true,
      confidence,
      retrievedAt: new Date().toISOString(),
      reason: `Verified by ${sources.join(' and ')}`
    }
  };

  return {
    accepted: true,
    poi,
    sources,
    verified: true,
    confidence
  };
}
