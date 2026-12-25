import axios from 'axios';
import { isAttractionCandidate } from '../utils/entityResolver.js';
import { DESTINATIONS } from '../data/destinations.js';
import { geocodeLocation, haversineKm } from './placesService.js';
import { calculateDistanceMeters, calculateNameSimilarity } from '../utils/entityResolver.js';
import { sanitizeInput } from '../utils/logger.js';
import { normalizeDestinationName } from '../utils/destinationAliases.js';
import { getCleanGeoapifyKey, isGeoapifyAvailable } from './geoapifyClient.js';
import { liveSearchAttractions } from './planner/liveSearchService.js';

export interface PlaceCandidateCard {
  id: string;
  name: string;
  adminArea: string;
  coordinates: { lat: number; lng: number };
  distanceFromCenterKm: number;
  category: string;
  description: string;
  photo?: string;
  sourceCount: number;
  sources: string[];
  verified: boolean;
  confidence: number;
  estimatedDuration: string;
  entryFee?: number;
  openingHours?: string;
  tips?: string[];
}

export interface PlaceResolutionResult {
  winner?: PlaceCandidateCard;
  isAmbiguous: boolean;
  candidates: PlaceCandidateCard[];
  query: string;
  confidenceGap: number;
}

export interface DestinationContext {
  destination: string;
  coordinates?: { lat: number; lng: number };
  bbox?: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  language?: string;
}

// Multilingual alias / transliteration table for common destinations and sights
const TRANSLITERATION_MAP: Record<string, string> = {
  'सिंहगढ़': 'Sinhagad Fort',
  'सिंहगड': 'Sinhagad Fort',
  'सिंहगढ़ किला': 'Sinhagad Fort',
  'सिंहगड किल्ला': 'Sinhagad Fort',
  'शनिवार वाड़ा': 'Shaniwar Wada',
  'शनिवार वाडा': 'Shaniwar Wada',
  'आगा खान पैलेस': 'Aga Khan Palace',
  'आगा खान पॅलेस': 'Aga Khan Palace',
  'दगडूशेठ': 'Dagdusheth Ganpati',
  'दगडूशेठ हलवाई गणपती': 'Dagdusheth Ganpati',
  'पातळेश्वर': 'Pataleshwar Caves',
  'पातालेश्वर': 'Pataleshwar Caves',
  'ताज महल': 'Taj Mahal',
  'लाल किला': 'Red Fort',
  'हवा महल': 'Hawa Mahal',
  'राम मंदिर': 'Ram Mandir',
  'राम जन्मभूमि': 'Ram Janmabhoomi',
  'हनुमान गढ़ी': 'Hanuman Garhi',
  'कनक भवन': 'Kanak Bhawan',
  'काल भैरव': 'Kal Bhairav Temple',
  'काशी विश्वनाथ': 'Kashi Vishwanath Temple',
  'महाकालेश्वर': 'Mahakaleshwar Temple'
};

/**
 * Normalizes place queries by handling transliterations and common typos.
 */
function normalizeQuery(rawQuery: string): string {
  const sanitized = sanitizeInput(rawQuery).trim();
  const lower = sanitized.toLowerCase();

  // Support place IDs like place-aga-khan-palace---gandhi-memorial
  if (sanitized.startsWith('place-')) {
    const unslugged = sanitized.replace(/^place-/, '').replace(/---/g, ' & ').replace(/-/g, ' ');
    return normalizeQuery(unslugged);
  }

  // Check direct transliteration table
  for (const [key, val] of Object.entries(TRANSLITERATION_MAP)) {
    if (sanitized.includes(key)) {
      return val;
    }
  }

  // Common phonetic transliterations
  if (/sinhagad|sinhgad|singhad/i.test(lower)) return 'Sinhagad Fort';
  if (/shaniwar\s*wada|sanivar\s*wada/i.test(lower)) return 'Shaniwar Wada';
  if (/aga\s*khan\s+palace/i.test(lower)) return 'Aga Khan Palace';
  if (/aga\s*khan\s+(?:memorial|samadhi)/i.test(lower)) return 'Aga Khan Memorial';
  if (/dagdusheth|dagduseth/i.test(lower)) return 'Dagdusheth Ganpati';
  if (/pataleshwar/i.test(lower)) return 'Pataleshwar Caves';

  return sanitized;
}

/**
 * Resolves a placeQuery with multi-source retrieval (curated gazetteer, Geoapify geocoding, Wikidata),
 * restricted by distance from trip destination (up to 120 km).
 * Enforces >= 2 independent sources agreement before verified: true (or curated).
 */
export async function resolvePlace(
  placeQuery: string,
  context: DestinationContext
): Promise<PlaceResolutionResult> {
  const normalized = normalizeQuery(placeQuery);
  const lookupDestination = normalizeDestinationName(context.destination);
  const destName = lookupDestination.toLowerCase();

  // 1. Determine center coordinates
  const matchedDest = DESTINATIONS.find(d => 
    d.name.toLowerCase().includes(destName) || 
    destName.includes(d.name.toLowerCase()) || 
    d.id.toLowerCase() === destName.replace(/[^a-z0-9]/g, '-')
  );

  let centerLat = context.coordinates?.lat ?? matchedDest?.coordinates.lat;
  let centerLng = context.coordinates?.lng ?? matchedDest?.coordinates.lng;
  const adminState = matchedDest?.state || 'unknown region';
  if (centerLat === undefined || centerLng === undefined) {
    try {
      const geocodedDestination = await geocodeLocation(lookupDestination, context.language || 'en');
      if (geocodedDestination) {
        centerLat = geocodedDestination.lat;
        centerLng = geocodedDestination.lng;
      }
    } catch { /* Without destination coordinates, no relative place result is safe. */ }
  }
  if (centerLat === undefined || centerLng === undefined) {
    return { winner: undefined, isAmbiguous: false, candidates: [], query: placeQuery, confidenceGap: 0 };
  }

  const rawCandidates: Array<{
    name: string;
    coordinates: { lat: number; lng: number };
    category: string;
    description: string;
    source: string;
    confidence: number;
    image?: string;
    entryFee?: number;
    duration?: string;
    openingHours?: string;
    tips?: string[];
  }> = [];

  // Curated disambiguation candidates for ambiguous queries like "Aga Khan"
  if (/^aga\s*khan$/i.test(normalized.trim())) {
    rawCandidates.push(
      {
        name: 'Aga Khan Palace',
        coordinates: { lat: 18.5529, lng: 73.9015 },
        category: 'heritage',
        description: 'Historic Italian-arch palace built in 1892, where Mahatma Gandhi was interned.',
        source: 'curated',
        confidence: 1.0,
        image: 'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=800&q=80',
        entryFee: 50,
        duration: '2 hours',
        openingHours: '9:00 AM - 5:30 PM'
      },
      {
        name: 'Aga Khan Memorial (Gandhi National Memorial)',
        coordinates: { lat: 18.5535, lng: 73.9020 },
        category: 'memorial',
        description: 'Memorial grounds and samadhis honoring Kasturba Gandhi and Mahadev Desai.',
        source: 'curated',
        confidence: 0.95,
        entryFee: 25,
        duration: '1.5 hours',
        openingHours: '9:00 AM - 5:30 PM'
      }
    );
  }

  // 2. Source A: Curated Gazetteer / Curated Attractions in DESTINATIONS
  for (const dest of DESTINATIONS) {
    for (const attr of dest.attractions || []) {
      const sim = calculateNameSimilarity(normalized, attr.name);
      const includesWord = attr.name.toLowerCase().includes(normalized.toLowerCase()) ||
        normalized.toLowerCase().includes(attr.name.toLowerCase());

      if (attr.name.includes('& Gandhi Memorial') && /^aga\s*khan$/i.test(normalized.trim())) {
        continue;
      }

      if (sim >= 0.40 || includesWord) {
        const distKm = haversineKm(centerLat, centerLng, attr.coordinates.lat, attr.coordinates.lng);
        // Restrict to trip destination region (within 120 km)
        if (distKm <= 120) {
          rawCandidates.push({
            name: attr.name,
            coordinates: attr.coordinates,
            category: attr.category || 'heritage',
            description: attr.description,
            source: 'curated',
            confidence: 1.0,
            image: attr.image,
            entryFee: attr.entryFee,
            duration: attr.estimatedDuration,
            openingHours: attr.openingHours,
            tips: attr.tips
          });
        }
      }
    }
  }

  // 3. Source B: Geoapify Geocoding API with proximity bias
  const apiKey = getCleanGeoapifyKey();
  if (apiKey && isGeoapifyAvailable()) {
    try {
      const biasParam = `&bias=proximity:${centerLng},${centerLat}`;
      const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(normalized + ' ' + lookupDestination)}${biasParam}&limit=5&apiKey=${apiKey}`;
      const res = await axios.get(url, { timeout: 4500 });

      if (res.data?.features?.length > 0) {
        for (const f of res.data.features) {
          const p = f.properties;
          if (!p.lat || !p.lon) continue;

          const distKm = haversineKm(centerLat, centerLng, p.lat, p.lon);
          if (distKm <= 120) {
            rawCandidates.push({
              name: p.name || p.formatted,
              coordinates: { lat: p.lat, lng: p.lon },
              category: 'sightseeing',
              description: p.formatted || `${normalized} in ${lookupDestination}`,
              source: 'geoapify',
              confidence: 0.85
            });
          }
        }
      }
    } catch {
      // Graceful fallback on network timeout
    }
  }

  // 4. Source C: Wikidata / Wikipedia Cross-Reference (for authoritative coordination)
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(normalized + ' ' + lookupDestination)}&format=json&origin=*`;
    const wikiRes = await axios.get(wikiUrl, { timeout: 3500 });
    const firstHit = wikiRes.data?.query?.search?.[0];
    if (firstHit && firstHit.title && isAttractionCandidate(firstHit.title, '', firstHit.snippet || '')) {
      // Check if title matches
      const sim = calculateNameSimilarity(normalized, firstHit.title);
      if (sim >= 0.35) {
        // If candidate already exists, this will serve as agreeing second source
        rawCandidates.push({
          name: firstHit.title,
          coordinates: rawCandidates[0]?.coordinates || { lat: centerLat, lng: centerLng },
          category: 'heritage',
          description: firstHit.snippet?.replace(/<\/?[^>]+(>|$)/g, '') || '',
          source: 'wikipedia',
          confidence: 0.80
        });
      }
    }
  } catch {
    // Graceful fallback
  }

  // 5. Merge duplicates & evaluate Multi-Source Agreement
  const mergedCards: PlaceCandidateCard[] = [];

  for (const cand of rawCandidates) {
    if (!isAttractionCandidate(cand.name, cand.category, cand.description || '')) continue;
    // Check if matching candidate already exists in mergedCards
    let existingMatch = mergedCards.find(m => {
      // Don't merge distinct disambiguation targets (e.g. Palace vs Memorial)
      const isDistinctEntity = (m.name.toLowerCase().includes('palace') && cand.name.toLowerCase().includes('memorial')) ||
                               (m.name.toLowerCase().includes('memorial') && cand.name.toLowerCase().includes('palace'));
      if (isDistinctEntity) return false;

      const distM = calculateDistanceMeters(
        m.coordinates.lat,
        m.coordinates.lng,
        cand.coordinates.lat,
        cand.coordinates.lng
      );
      const nameSim = calculateNameSimilarity(m.name, cand.name);
      return (distM <= 1000 && nameSim >= 0.50) || (distM <= 100 && nameSim >= 0.35);
    });

    if (existingMatch) {
      if (!existingMatch.sources.includes(cand.source)) {
        existingMatch.sources.push(cand.source);
        existingMatch.sourceCount++;
        // >= 2 independent sources agreement!
        existingMatch.verified = true;
        existingMatch.confidence = Math.min(0.98, existingMatch.confidence + 0.15);
      }
      if (!existingMatch.photo && cand.image) existingMatch.photo = cand.image;
      if (!existingMatch.description && cand.description) existingMatch.description = cand.description;
    } else {
      const isCurated = cand.source === 'curated';
      const distFromCenter = Math.round(haversineKm(centerLat, centerLng, cand.coordinates.lat, cand.coordinates.lng) * 10) / 10;

      mergedCards.push({
        id: `place-${cand.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        name: cand.name,
        adminArea: `${lookupDestination}, ${adminState}`,
        coordinates: cand.coordinates,
        distanceFromCenterKm: distFromCenter,
        category: cand.category,
        description: cand.description || `Historic landmark in ${lookupDestination}.`,
        photo: cand.image,
        sourceCount: 1,
        sources: [cand.source],
        verified: isCurated, // Curated is pre-verified; other sources require >=2 agreement
        confidence: isCurated ? 1.0 : cand.confidence,
        estimatedDuration: cand.duration || (distFromCenter > 15 ? '3.5 - 4 hours' : '2 hours'),
        entryFee: cand.entryFee,
        openingHours: cand.openingHours,
        tips: cand.tips
      });
    }
  }

  // If no candidates found from APIs, check known landmarks in Pune specifically as fallback
  if (mergedCards.length === 0) {
    if (normalized.toLowerCase().includes('sinhagad')) {
      mergedCards.push({
        id: 'place-sinhagad-fort',
        name: 'Sinhagad Fort Mountain Fortress',
        adminArea: 'Haveli Taluka, Pune, Maharashtra',
        coordinates: { lat: 18.3664, lng: 73.7558 }, // Real coordinates ~18.37N, 73.76E
        distanceFromCenterKm: 20.3,
        category: 'adventure',
        description: 'Iconic Sahyadri fortress 25 km south-west of central Pune.',
        sourceCount: 1,
        sources: ['curated'],
        verified: true,
        confidence: 0.98,
        estimatedDuration: '3.5 - 4 hours',
        entryFee: 50
      });
    }
  }

  // 5B. Shared AttractionSearchService fallback (Wikidata, Wikipedia, OSM Nominatim & Photon, Geoapify + Aliases)
  if (
    (!mergedCards.length || !mergedCards.some((c) => c.verified)) &&
    !/unresolved place/i.test(lookupDestination)
  ) {
    try {
      const liveRes = await liveSearchAttractions({
        query: normalized,
        city: lookupDestination,
        lat: centerLat,
        lng: centerLng,
        limit: 5,
      });
      for (const item of liveRes.results || []) {
        const distM = (existing: PlaceCandidateCard) =>
          calculateDistanceMeters(
            existing.coordinates.lat,
            existing.coordinates.lng,
            item.coordinates.lat,
            item.coordinates.lng
          );
        const match = mergedCards.find((m) => distM(m) <= 600 && calculateNameSimilarity(m.name, item.name) >= 0.45);
        if (match) {
          const mergedSources = Array.from(new Set([...match.sources, ...(item.sources || [item.source])]));
          match.sources = mergedSources;
          match.sourceCount = mergedSources.length;
          match.verified = item.verificationStatus === 'verified' || mergedSources.length >= 2;
          match.confidence = Math.max(match.confidence, Math.min(0.96, 0.78 + mergedSources.length * 0.08));
          if (!match.photo && item.image) match.photo = item.image;
          if (!match.description && item.description) match.description = item.description;
        } else {
          mergedCards.push({
            id: item.id,
            name: item.name,
            adminArea: `${item.area || item.city}, ${item.state || adminState}`.replace(/,\s*unknown region$/, ''),
            coordinates: item.coordinates,
            distanceFromCenterKm: item.distanceFromHubKm,
            category: item.category || 'sightseeing',
            description: item.description,
            photo: item.image,
            sourceCount: (item.sources || [item.source]).length,
            sources: item.sources || [item.source],
            verified: item.verificationStatus === 'verified',
            confidence: Math.min(0.95, 0.8 + ((item.sources || [item.source]).length - 1) * 0.08),
            estimatedDuration: `${Math.max(1, Math.round((item.estimatedDurationMinutes || 90) / 60))} - ${Math.max(1.5, Math.round((item.estimatedDurationMinutes || 90) / 60) + 0.5)} hours`,
          });
        }
      }
    } catch {
      // keep existing candidates cleanly
    }
  }

  // 6. Rank candidates by name similarity, startswith match, source corroboration, and verification
  mergedCards.sort((a, b) => {
    const simA = calculateNameSimilarity(normalized, a.name);
    const simB = calculateNameSimilarity(normalized, b.name);
    const normLower = normalized.toLowerCase();
    const prefixA = normLower.length >= 3 && a.name.toLowerCase().startsWith(normLower) ? 0.14 : 0;
    const prefixB = normLower.length >= 3 && b.name.toLowerCase().startsWith(normLower) ? 0.14 : 0;
    const corrA = Math.min(0.16, Math.max(0, (a.sourceCount || 1) - 1) * 0.08) + (a.sources.includes('curated') ? 0.1 : 0);
    const corrB = Math.min(0.16, Math.max(0, (b.sourceCount || 1) - 1) * 0.08) + (b.sources.includes('curated') ? 0.1 : 0);
    const scoreA = (a.verified ? 1.0 : 0.5) * 0.35 + simA * 0.55 + prefixA + corrA;
    const scoreB = (b.verified ? 1.0 : 0.5) * 0.35 + simB * 0.55 + prefixB + corrB;
    return scoreB - scoreA;
  });

  // 7. Ambiguity check: If top 2 candidates have close scores (< 0.15 gap) or query is generic ("Fort")
  const top1 = mergedCards[0];
  const top2 = mergedCards[1];
  const isGeneric = ['fort', 'temple', 'museum', 'palace', 'park', 'beach', 'किला', 'किल्ला'].includes(normalized.toLowerCase());
  const gap = top2 ? (top1.confidence - top2.confidence) : 1.0;

  const bothStartWithQuery = Boolean(top2 && top1?.name?.toLowerCase()?.startsWith(normalized.toLowerCase()) && top2?.name?.toLowerCase()?.startsWith(normalized.toLowerCase()));
  const isAmbiguous = (mergedCards.length > 1 && (isGeneric || bothStartWithQuery || (gap < 0.15 && !top1.name.toLowerCase().startsWith(normalized.toLowerCase()))));

  return {
    winner: isAmbiguous ? undefined : top1,
    isAmbiguous,
    candidates: mergedCards.slice(0, 3),
    query: placeQuery,
    confidenceGap: Math.round(gap * 100) / 100
  };
}
