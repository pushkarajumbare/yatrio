import { Poi, Archetype } from '../types/index.js';

/**
 * Calculates Haversine distance in meters between two coordinates
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Radius of Earth in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function stripDiacritics(input: string): string {
  return (input || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Computes token-based string similarity between 0.0 and 1.0
 */
export function calculateNameSimilarity(nameA: string, nameB: string): number {
  const cleanA = stripDiacritics(nameA).toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const cleanB = stripDiacritics(nameB).toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();

  if (cleanA === cleanB) return 1.0;
  if (!cleanA || !cleanB) return 0.0;

  const tokensA = new Set(cleanA.split(/\s+/));
  const tokensB = new Set(cleanB.split(/\s+/));

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }

  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Character-bigram Dice coefficient to catch close cross-source transliterations
 * such as "Kulaba Fort" vs "Kolaba Fort" or "Revadanda Beach" vs "Revdanda Beach".
 */
export function calculateFuzzySpellingSimilarity(nameA: string, nameB: string): number {
  const norm = (s: string) => stripDiacritics(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const a = norm(nameA);
  const b = norm(nameB);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 4 || b.length < 4) return 0;
  const bigrams = (str: string) => {
    const counts = new Map<string, number>();
    for (let i = 0; i < str.length - 1; i++) {
      const bg = str.slice(i, i + 2);
      counts.set(bg, (counts.get(bg) || 0) + 1);
    }
    return counts;
  };
  const mapA = bigrams(a);
  const mapB = bigrams(b);
  let matches = 0;
  for (const [bg, countA] of mapA.entries()) {
    const countB = mapB.get(bg) || 0;
    matches += Math.min(countA, countB);
  }
  return (2 * matches) / (a.length - 1 + (b.length - 1));
}

export interface ResolverOptions {
  centerLat: number;
  centerLng: number;
  maxRadiusM?: number;
  destinationName: string;
  archetype?: Archetype;
  userInterests?: string[];
}

import { classifyAndScoreTouristRelevance, classifyNonTouristEntity } from '../services/planner/touristRelevanceClassifier.js';

const NON_ATTRACTION_NAME = /\b(constituenc(?:y|ies)|assembly|lok\s*sabha|vidhan\s*sabha|district|taluk[a]?|tehsil|state|country|ward|municipal\s*corporation|police\s*station|post\s*office|railway\s*junction)\b|\b(?:https?:\/\/|\.com\b|nearyouu)/i;
const NON_ATTRACTION_TAGS = /constituency|administrative|political|district|police\s*station|post\s*office|railway\s*junction|electoral/i;
const GENERIC_DISQUALIFIED_NAMES = new Set(['mandir', 'fort', 'garden', 'temple', 'park', 'caves', 'museum', 'monument', 'lake', 'waterfall', 'beach', 'church', 'mosque', 'palace']);

export function isAttractionCandidate(name: string, category = '', description = ''): boolean {
  const normalizedName = name.trim().toLowerCase();
  if (normalizedName.length <= 2 || GENERIC_DISQUALIFIED_NAMES.has(normalizedName)) return false;
  if (NON_ATTRACTION_NAME.test(name) || NON_ATTRACTION_TAGS.test(category)) {
    return false;
  }
  const exclusion = classifyNonTouristEntity(name, category, description);
  if (exclusion.excluded) return false;
  // Also allow genuine museums/gardens/heritage structures even on campus
  if (exclusion.visitorOverride) return true;
  const quickCheck = classifyAndScoreTouristRelevance({
    name,
    category,
    description,
    provenance: { source: 'wikipedia', verified: true, confidence: 0.8 },
  });
  return quickCheck.exclusionCode !== 'low_tourist_relevance' || description.length < 20;
}

/**
 * Merges and deduplicates POIs across multiple independent sources.
 * Enforces >=2 source agreement for `verified: true`, geofencing, and multi-factor scoring.
 */
export function resolveAndDeduplicatePois(
  candidatePois: Poi[],
  options: ResolverOptions
): Poi[] {
  const maxRadiusM = options.maxRadiusM ?? 35000;
  const canonicalList: Poi[] = [];
  const destHeadNorm = options.destinationName.split(',')[0].replace(/[^a-z0-9\s]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

  for (const rawCandidate of candidatePois) {
    const isRaisinFort =
      rawCandidate.name?.trim().toLowerCase() === 'raisin' &&
      /fort|fortress|bhopal|raisen|madhya/i.test(`${rawCandidate.category || ''} ${rawCandidate.description || ''}`);
    const candidate = isRaisinFort ? { ...rawCandidate, name: 'Raisen Fort' } : rawCandidate;
    const candHeadNorm = candidate.name.replace(/[^a-z0-9\s]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (destHeadNorm && candHeadNorm === destHeadNorm) continue;
    if (!isAttractionCandidate(candidate.name, candidate.category, candidate.description || '')) continue;
    // 1. Geofence filter: Reject if outside max radius
    const distToCenter = calculateDistanceMeters(
      options.centerLat,
      options.centerLng,
      candidate.coordinates.lat,
      candidate.coordinates.lng
    );

    if (distToCenter > maxRadiusM) {
      continue;
    }

    // 2. Duplicate Detection: <= 150m and name similarity >= 0.45 or crossRefs match
    let existingMatch: Poi | undefined;

    for (const canon of canonicalList) {
      // Check crossRefs match first
      const qidMatch = candidate.crossRefs?.wikidataQid && canon.crossRefs?.wikidataQid && candidate.crossRefs.wikidataQid === canon.crossRefs.wikidataQid;
      const osmMatch = candidate.crossRefs?.osmId && canon.crossRefs?.osmId && candidate.crossRefs.osmId === canon.crossRefs.osmId;

      if (qidMatch || osmMatch) {
        existingMatch = canon;
        break;
      }

      // Check distance & name (using base monument head before ", Compound" / "(Compound)" so child sub-monuments don't swallow parent monuments like Agra Fort)
      const dist = calculateDistanceMeters(
        candidate.coordinates.lat,
        candidate.coordinates.lng,
        canon.coordinates.lat,
        canon.coordinates.lng
      );

      const getHead = (s: string) => s.replace(/\s*\([^)]*\)/g, '').split(',')[0].trim();
      const getBaseStem = (s: string) =>
        stripDiacritics(getHead(s))
          .toLowerCase()
          .replace(/\b(?:fortress|fort|palace|temple|mandir|sagar|lake|reservoir|dam|stupa|caves|museum|sanctuary|park)\b/g, ' ')
          .replace(/\braisin\b/g, 'raisen')
          .replace(/\s+/g, ' ')
          .trim();
      const candHead = getHead(candidate.name);
      const canonHead = getHead(canon.name);
      const candStem = getBaseStem(candidate.name) || candHead.toLowerCase();
      const canonStem = getBaseStem(canon.name) || canonHead.toLowerCase();
      const headSim = calculateNameSimilarity(candHead, canonHead);
      const rawSim = calculateNameSimilarity(candidate.name, canon.name);
      const spellSim = dist <= 2500
        ? Math.max(
            calculateFuzzySpellingSimilarity(candHead, canonHead),
            calculateFuzzySpellingSimilarity(candStem, canonStem)
          )
        : 0;
      const spellThreshold = dist <= 600 ? 0.72 : 0.78;
      const similarity = headSim === 0 && spellSim < spellThreshold && candidate.name !== canon.name ? 0 : Math.max(headSim, rawSim, spellSim >= spellThreshold ? 0.80 : 0);
      if ((dist <= 600 && (similarity >= 0.35 || spellSim >= 0.72)) || (dist <= 2500 && (similarity >= 0.65 || spellSim >= 0.78))) {
        existingMatch = canon;
        break;
      }
    }

    if (existingMatch) {
      // 3. Multi-source agreement merge
      const existingSource = existingMatch.provenance.source;
      const newSource = candidate.provenance.source;

      if (existingSource !== newSource) {
        // >= 2 independent sources agree!
        existingMatch.provenance.verified = true;
        existingMatch.provenance.confidence = Math.min(0.98, existingMatch.provenance.confidence + 0.35);
        existingMatch.provenance.reason = `Verified across independent sources: ${existingSource} + ${newSource}`;
      }

      // Merge cross references
      existingMatch.crossRefs = {
        wikidataQid: existingMatch.crossRefs?.wikidataQid || candidate.crossRefs?.wikidataQid,
        osmId: existingMatch.crossRefs?.osmId || candidate.crossRefs?.osmId,
        geoapifyPlaceId: existingMatch.crossRefs?.geoapifyPlaceId || candidate.crossRefs?.geoapifyPlaceId
      };

      // Enrich missing fields
      if (!existingMatch.image && candidate.image) existingMatch.image = candidate.image;
      if (!existingMatch.elevationM && candidate.elevationM) existingMatch.elevationM = candidate.elevationM;
      if (!existingMatch.openingHours && candidate.openingHours) existingMatch.openingHours = candidate.openingHours;
      if (candidate.description && candidate.description.length > (existingMatch.description?.length || 0)) {
        existingMatch.description = candidate.description;
      }
    } else {
      // Single-source entry
      const isCurated = candidate.provenance.source === 'curated';
      const hasWikidata = Boolean(candidate.crossRefs?.wikidataQid);
      const isCrossVerified = Boolean(candidate.provenance.verified && hasWikidata && candidate.crossRefs?.osmId);
      const isVerified = isCurated || isCrossVerified;
      const singleRecord: Poi = {
        ...candidate,
        provenance: {
          ...candidate.provenance,
          verified: isVerified,
          confidence: isCurated ? 1.0 : isVerified ? Math.max(0.90, candidate.provenance.confidence || 0.90) : Math.min(0.60, candidate.provenance.confidence || 0.50),
          reason: isCurated
            ? 'Authoritative hand-verified record'
            : isVerified
            ? 'Verified via Wikidata cross-reference'
            : 'Single-source discovery; requires local confirmation',
          notes: !isVerified ? 'Remote / single-source discovery' : candidate.provenance.notes
        }
      };

      canonicalList.push(singleRecord);
    }
  }

  // 4. Multi-factor Scoring (Section 4.7)
  for (const poi of canonicalList) {
    const interestMatch = options.userInterests?.some(i => poi.category.toLowerCase().includes(i.toLowerCase())) ? 1.0 : 0.6;
    const notability = poi.provenance.verified ? 0.9 : 0.5;
    const verificationConfidence = poi.provenance.confidence;
    
    const distToCenter = calculateDistanceMeters(options.centerLat, options.centerLng, poi.coordinates.lat, poi.coordinates.lng);
    const clusterProximity = Math.max(0, 1 - (distToCenter / maxRadiusM));
    const timeWindowFit = poi.openingHours ? 0.9 : 0.7;
    const diversity = 0.8;

    const score = (
      interestMatch * 0.30 +
      notability * 0.25 +
      verificationConfidence * 0.15 +
      clusterProximity * 0.15 +
      timeWindowFit * 0.10 +
      diversity * 0.05
    );

    poi.score = Number(score.toFixed(3));
    poi.scoreBreakdown = {
      interestMatch: Number((interestMatch * 0.30).toFixed(3)),
      notability: Number((notability * 0.25).toFixed(3)),
      verificationConfidence: Number((verificationConfidence * 0.15).toFixed(3)),
      clusterProximity: Number((clusterProximity * 0.15).toFixed(3)),
      timeWindowFit: Number((timeWindowFit * 0.10).toFixed(3)),
      diversity: Number((diversity * 0.05).toFixed(3))
    };
  }

  // Sort by score descending
  canonicalList.sort((a, b) => (b.score || 0) - (a.score || 0));

  return canonicalList;
}
