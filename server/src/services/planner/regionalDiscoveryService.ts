import { Archetype, Poi } from '../../types/index.js';
import { getVerifiedPoisForDestination, searchPlaces } from '../placesService.js';
import { fetchWikipediaPlaces, fetchWikidataAroundPois } from '../wikiService.js';
import { fetchPhotonPlaces } from '../osmService.js';
import { calculateFuzzySpellingSimilarity, calculateNameSimilarity } from '../../utils/entityResolver.js';
import { isAdministrativeOrBannedEntity } from './placeVerifier.js';
import {
  classifyAndScoreTouristRelevance,
  evaluatePoiAvailability,
  MIN_TOURIST_RELEVANCE_SCORE,
} from './touristRelevanceClassifier.js';
import { discoverNearbyRegionalExcursions } from './smallDestinationPolicy.js';
import { enrichPoisWithImages, PoiImageMetadata } from './poiImageService.js';
import { buildServerGoogleMapsUrls } from '../../utils/googleMaps.js';
import { DESTINATIONS } from '../../data/destinations.js';

export type ExplorationRange =
  | 'main_only'
  | 'nearby'
  | 'districts'
  | 'regional_circuit'
  | 'ai_recommended';

export type PoiVerificationStatus = 'verified' | 'partially_verified' | 'unverified';

export interface PoiVerificationDimensions {
  existence: 'multi_source' | 'curated' | 'single_source' | 'unconfirmed';
  coordinates: 'exact' | 'approximate' | 'missing';
  geographicMembership: 'core_destination' | 'nearby_region' | 'regional_circuit' | 'outside_bounds';
  accessibility: 'public_confirmed' | 'unconfirmed' | 'restricted';
  openingHours: 'verified' | 'unknown';
  entryFee?: 'verified' | 'unknown';
  touristRelevance?: 'high' | 'moderate' | 'low' | 'rejected';
}

export interface NormalizedPoi extends Poi {
  normalizedName: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  verificationStatus: PoiVerificationStatus;
  verificationDimensions: PoiVerificationDimensions;
  verificationWarnings: string[];
  sourceUrls: string[];
  retrievedAt: string;
  ring: 'local' | 'nearby' | 'regional';
  weightedScore: number;
  touristRelevanceScore?: number;
  touristCategory?: string;
  entryFeeUnknown?: boolean;
  openingHoursVerified?: boolean;
  rankReason: string;
  image?: string;
  imageAttribution?: PoiImageMetadata | Poi['imageAttribution'];
}

export interface SubHubAnchor {
  name: string;
  lat: number;
  lng: number;
}

export interface RegionalDiscoveryOptions {
  destination: string;
  coordinates: { lat: number; lng: number };
  totalDays: number;
  archetype?: Archetype;
  state?: string;
  country?: string;
  countryCode?: string;
  pace?: 'relaxed' | 'balanced' | 'packed';
  explorationRange?: ExplorationRange;
  travelStyle?: string;
  interests?: string[];
  avoidPlaces?: string[];
  maxOneWayMinutes?: number;
  maxDailyTravelHours?: number;
  existingPois?: Poi[];
  isRegionalArea?: boolean;
  regionRadiusKm?: number;
  bbox?: [number, number, number, number];
  subHubs?: SubHubAnchor[];
  selectedAttractions?: string[];
  isSingleDestinationMode?: boolean;
}

export interface RejectedPoiDiagnostic {
  name: string;
  coordinates?: { lat: number; lng: number };
  reason: string;
  sources: string[];
}

export interface RegionalDiscoveryReport {
  proposedCount: number;
  uniqueCount: number;
  duplicateRemovedCount: number;
  verifiedCount: number;
  partiallyVerifiedCount: number;
  unverifiedCount: number;
  rejectedCount: number;
  acceptedCount: number;
  scheduledCount: number;
  acceptedUnscheduledCount: number;
  userSelectedCount?: number;
  validatedSelectedCount?: number;
  scheduledSelectedCount?: number;
  unscheduledSelectedCount?: number;
  unscheduledSelectedNames?: string[];
  unknownOpeningHoursCount: number;
  unknownEntryFeesCount: number;
  relevanceScoreDistribution?: {
    high: number;
    moderate: number;
    low: number;
  };
  openingHoursCoveragePercent?: number;
  routeFeasibility?: 'verified' | 'estimated' | 'unfeasible';
  geographicCoverage?: string;
  rejectionReasons: Record<string, number>;
  rejectedDetails: RejectedPoiDiagnostic[];
  citiesCovered: string[];
  effectiveRadiusKm: number;
  providersQueried: string[];
  successfulProviders: string[];
  failedProviders: string[];
  sourceHealth: {
    placesService: 'ok' | 'degraded';
    multiSourcePois: 'ok' | 'degraded';
    regionalExcursions: 'ok' | 'degraded';
  };
}

export interface RegionalDiscoveryResult {
  pois: NormalizedPoi[];
  report: RegionalDiscoveryReport;
}

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function normalizePoiName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/,\s*(bhopal|indore|jaipur|varanasi|pune|mumbai|matheran|alibag|goa|udaipur|khajuraho|orchha|gwalior|sanchi|ujjain|madhya\s*pradesh|maharashtra|rajasthan|india)\b.*$/i, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeEffectiveRadiusKm(options: RegionalDiscoveryOptions): number {
  if (typeof options.regionRadiusKm === 'number' && Number.isFinite(options.regionRadiusKm) && options.regionRadiusKm > 0) {
    return Math.min(550, Math.max(25, Math.round(options.regionRadiusKm)));
  }
  const range = options.explorationRange || 'ai_recommended';
  const days = Math.max(1, options.totalDays || 1);
  const maxOneWayMins = options.maxOneWayMinutes ?? (days >= 3 ? 115 : 85);
  const timeBasedKm = Math.round((maxOneWayMins / 60) * 45);

  if (options.isRegionalArea) {
    return Math.min(450, Math.max(130, timeBasedKm));
  }
  if (range === 'main_only') return Math.min(12, timeBasedKm);
  if (range === 'nearby') return Math.min(45, Math.max(25, timeBasedKm));
  if (range === 'districts' || range === 'regional_circuit') {
    return Math.min(110, Math.max(60, timeBasedKm));
  }
  // Discover broadly even on 1-2 day trips (days control scheduling, not discovery)
  if (days <= 2) return Math.min(85, Math.max(65, timeBasedKm));
  return Math.min(115, Math.max(80, timeBasedKm));
}

function scorePoiWeighted(
  poi: Poi,
  distanceKm: number,
  interests: string[],
  seenCategories: Map<string, number>,
  travelStyle = ''
): {
  weightedScore: number;
  touristRelevanceScore: number;
  touristCategory: string;
  inferredCategory: string;
  rankReason: string;
  eligible: boolean;
  exclusionCode?: string;
  exclusionReason?: string;
} {
  const relevance = classifyAndScoreTouristRelevance(poi, {
    travelStyle,
    interests,
  });

  if (!relevance.eligible) {
    return {
      weightedScore: relevance.score,
      touristRelevanceScore: relevance.score,
      touristCategory: relevance.touristCategory,
      inferredCategory: relevance.inferredCategory,
      rankReason: relevance.exclusionReason || 'Excluded non-tourist or low-relevance entity',
      eligible: false,
      exclusionCode: relevance.exclusionCode,
      exclusionReason: relevance.exclusionReason,
    };
  }

  let score = relevance.score;
  const reasons: string[] = [`Relevance ${relevance.score}/100`];

  if (poi.provenance?.verified) {
    score += 5;
    reasons.push('Verified');
  }
  if (poi.isMustSee) {
    score += 12;
    reasons.push('Signature must-see');
  }
  if (poi.wikipediaUrl || poi.crossRefs?.wikidataQid) {
    score += 7;
    reasons.push('Encyclopedia / Heritage record');
  }
  const hasRichDesc = (poi.description || '').trim().length >= 55;
  if (!poi.isMustSee && !poi.wikipediaUrl && !poi.crossRefs?.wikidataQid && !hasRichDesc && typeof (poi as any).rating !== 'number') {
    score -= 10;
  }
  // Bayesian/log-weighted rating bonus when real rating & reviewCount exist (prevents 4.9 w/ 3 reviews outranking 4.5 w/ thousands)
  const rawRating = (poi as any).rating;
  const rawReviews = (poi as any).reviewCount;
  if (typeof rawRating === 'number' && rawRating > 0 && rawRating <= 5) {
    const revWeight = typeof rawReviews === 'number' && rawReviews > 0 ? Math.min(1.0, Math.log10(rawReviews + 1) / 3.2) : 0.35;
    const bonus = Math.round((rawRating - 3.2) * 3.5 * revWeight);
    if (bonus > 0) {
      score += bonus;
      if (typeof rawReviews === 'number' && rawReviews >= 200) {
        reasons.push(`${rawRating.toFixed(1)}★ (${rawReviews.toLocaleString()} reviews)`);
      }
    }
  }
  if (distanceKm <= 8) {
    score += 4;
    reasons.push('Core destination stop');
  } else if (distanceKm <= 35) {
    score += 1;
    reasons.push(`Nearby (~${Math.round(distanceKm)} km)`);
  } else {
    reasons.push(`Regional (~${Math.round(distanceKm)} km)`);
  }

  const catKey = relevance.touristCategory;
  const catCount = seenCategories.get(catKey) || 0;
  seenCategories.set(catKey, catCount + 1);
  if (catCount >= 3) {
    score -= Math.min(8, (catCount - 2) * 3);
  }

  if (relevance.signals.styleMatchScore >= 14) {
    reasons.push('Strong style match');
  }

  return {
    weightedScore: Math.round(Math.max(1, Math.min(100, score))),
    touristRelevanceScore: relevance.score,
    touristCategory: relevance.touristCategory,
    inferredCategory: relevance.inferredCategory,
    rankReason: reasons.slice(0, 3).join(' • '),
    eligible: true,
  };
}

function withProviderTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  onTimeout: () => void,
  fallback: T
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.finally(() => {
      if (timer) clearTimeout(timer);
    }),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => {
        onTimeout();
        resolve(fallback);
      }, timeoutMs);
    }),
  ]);
}

export async function discoverRegionalPois(
  options: RegionalDiscoveryOptions
): Promise<RegionalDiscoveryResult> {
  const effectiveRadiusKm = computeEffectiveRadiusKm(options);
  const interests = options.interests || [];
  const nowIso = new Date().toISOString();

  let placesStatus: 'ok' | 'degraded' = 'ok';
  let multiSourceStatus: 'ok' | 'degraded' = 'ok';
  let regionalStatus: 'ok' | 'degraded' = 'ok';

  // Broad concurrent discovery across Geoapify/Curated, Multi-Source OSM/Wiki/Geoapify, and Regional Excursions
  const distinctSubHubs: SubHubAnchor[] = [];
  if (Array.isArray(options.subHubs) && options.subHubs.length > 0) {
    const seenHub = new Set<string>([normalizePoiName(options.destination)]);
    for (const h of options.subHubs) {
      const n = normalizePoiName(h?.name || '');
      if (!n || seenHub.has(n) || !Number.isFinite(h.lat) || !Number.isFinite(h.lng)) continue;
      seenHub.add(n);
      distinctSubHubs.push(h);
      if (distinctSubHubs.length >= 8) break;
    }
  }

  const [primaryPlaces, multiSourcePois, regionalPlaces, subHubCandidates, wikiRegionalText] = await Promise.all([
    withProviderTimeout(
      searchPlaces(
        options.destination,
        'attraction',
        options.coordinates.lat,
        options.coordinates.lng,
        'en',
        { limit: 50 }
      ).catch(() => {
        placesStatus = 'degraded';
        return [];
      }),
      12000,
      () => {
        placesStatus = 'degraded';
      },
      []
    ),
    withProviderTimeout(
      getVerifiedPoisForDestination(
        options.destination,
        options.coordinates.lat,
        options.coordinates.lng,
        options.archetype,
        interests
      ).catch(() => {
        multiSourceStatus = 'degraded';
        return [] as Poi[];
      }),
      12000,
      () => {
        multiSourceStatus = 'degraded';
      },
      [] as Poi[]
    ),
    withProviderTimeout(
      discoverNearbyRegionalExcursions(
        {
          canonicalName: options.destination,
          coordinates: options.coordinates,
          archetype: options.archetype || 'regional',
          adminArea: options.state,
        } as any,
        options.existingPois || [],
        effectiveRadiusKm >= 60 ? 36 : 24,
        options.totalDays,
        { allowExternalMajorHubs: Boolean(options.isRegionalArea) }
      )
        .then((r) => r.excursions || [])
        .catch(() => {
          regionalStatus = 'degraded';
          return [] as Poi[];
        }),
      12000,
      () => {
        regionalStatus = 'degraded';
      },
      [] as Poi[]
    ),
    distinctSubHubs.length > 0
      ? withProviderTimeout(
          Promise.all(
            distinctSubHubs.map(async (hub) => {
              const [hubVerified, hubSearch, hubWikiText] = await Promise.all([
                getVerifiedPoisForDestination(
                  hub.name,
                  hub.lat,
                  hub.lng,
                  options.archetype,
                  interests
                ).catch(() => [] as Poi[]),
                searchPlaces(hub.name, 'attraction', hub.lat, hub.lng, 'en', { limit: 35 }).catch(() => []),
                options.isRegionalArea
                  ? fetchWikipediaPlaces(hub.name).catch(() => [] as Poi[])
                  : Promise.resolve([] as Poi[]),
              ]);
              const taggedSearch = hubSearch.map((p, idx): Poi => ({
                id: p.id || `hub-sp-${hub.name.toLowerCase().replace(/\s+/g, '-')}-${idx}`,
                name: p.name,
                category: p.category || 'sightseeing',
                coordinates: p.coordinates,
                description: p.description || p.address || `Attraction near ${hub.name}`,
                estimatedDurationMinutes: 90,
                entryFeeINR: p.entryFee ?? 0,
                openingHours: p.openingHours,
                score: 84,
                city: hub.name,
                provenance: {
                  source: (p.source as any) || 'geoapify',
                  verified: Boolean((p.source as string) === 'curated' || (p.source as string) === 'wikipedia'),
                  confidence: (p.source as string) === 'curated' ? 0.94 : 0.72,
                  retrievedAt: nowIso,
                  reason: `Discovered via ${p.source || 'geoapify'} (${hub.name})`,
                },
              }));
              return [...hubVerified, ...hubWikiText, ...taggedSearch].map((p): Poi => {
                const nearThisHub =
                  p.coordinates &&
                  Number.isFinite(p.coordinates.lat) &&
                  Number.isFinite(p.coordinates.lng) &&
                  haversineDistanceMeters(p.coordinates.lat, p.coordinates.lng, hub.lat, hub.lng) <= 52000;
                const cityIsDestMacro = p.city && normalizePoiName(p.city) === normalizePoiName(options.destination);
                return {
                  ...p,
                  city: !p.city || cityIsDestMacro ? (nearThisHub ? hub.name : p.city) : p.city,
                };
              });
            })
          ).then((batches): Poi[] => batches.flat()),
          18000,
          () => {},
          [] as Poi[]
        )
      : Promise.resolve([] as Poi[]),
    effectiveRadiusKm >= 35 && distinctSubHubs.length === 0
      ? withProviderTimeout(
          fetchWikipediaPlaces(options.destination, undefined, undefined, options.archetype).catch(() => [] as Poi[]),
          6000,
          () => {},
          [] as Poi[]
        )
      : Promise.resolve([] as Poi[]),
  ]);

  // Level 2 progressive expansion: directional Wikipedia sweep + wider Wikidata/OSM discovery when local density < 22
  let ringSweepPois: Poi[] = [];
  if (
    effectiveRadiusKm >= 38 &&
    distinctSubHubs.length === 0 &&
    (multiSourcePois.length < 22 || Boolean(options.isRegionalArea))
  ) {
    const offsets: Array<[number, number]> = [
      [0.20, -0.22],
      [-0.22, -0.12],
      [0.16, 0.20],
    ];
    ringSweepPois = await withProviderTimeout(
      Promise.all([
        ...offsets.map(([dLat, dLng]) =>
          fetchWikipediaPlaces(
            options.destination,
            options.coordinates.lat + dLat,
            options.coordinates.lng + dLng,
            options.archetype
          ).catch(() => [] as Poi[])
        ),
        fetchWikidataAroundPois(
          options.coordinates.lat,
          options.coordinates.lng,
          Math.min(45, effectiveRadiusKm),
          options.archetype
        ).catch(() => [] as Poi[]),
        fetchPhotonPlaces(
          options.destination,
          options.coordinates.lat,
          options.coordinates.lng,
          Math.min(45, effectiveRadiusKm),
          options.archetype
        ).catch(() => [] as Poi[]),
      ]).then((batches): Poi[] => batches.flat()),
      9000,
      () => {},
      [] as Poi[]
    );
  }

  const rawCandidates: Poi[] = [
    ...(options.existingPois || []),
    ...multiSourcePois,
    ...subHubCandidates,
    ...wikiRegionalText,
    ...ringSweepPois,
    ...primaryPlaces.map((p, idx) => ({
      id: p.id || `reg-p-${idx}`,
      name: p.name,
      category: p.category || 'sightseeing',
      coordinates: p.coordinates,
      description: p.description || p.address || `Attraction in ${options.destination}`,
      estimatedDurationMinutes: 90,
      entryFeeINR: p.entryFee ?? 0,
      openingHours: p.openingHours,
      score: 85,
      provenance: {
        source: (p.source as any) || 'geoapify',
        verified: Boolean((p.source as string) === 'curated' || (p.source as string) === 'wikipedia'),
        confidence: (p.source as string) === 'curated' ? 0.95 : 0.72,
        retrievedAt: nowIso,
        reason: `Discovered via ${p.source || 'geoapify'}`,
      },
    })),
    ...regionalPlaces,
  ];

  const proposedCount = rawCandidates.length;
  const dedupedMap = new Map<string, NormalizedPoi>();
  const rejectionReasons: Record<string, number> = {};
  const rejectedDetails: RejectedPoiDiagnostic[] = [];
  let rejectedCount = 0;

  const seenCategories = new Map<string, number>();
  const destNormName = normalizePoiName(options.destination);
  const regionalHubNames = new Set<string>(
    [
      destNormName,
      ...(options.isRegionalArea ? (options.subHubs || []).map((h) => normalizePoiName(h.name)) : []),
    ].filter(Boolean)
  );
  const getHeadNorm = (rawName: string) =>
    normalizePoiName(rawName.replace(/\s*\([^)]*\)/g, '').split(',')[0].trim());
  const userSelectedRaw = (options.selectedAttractions || []).map((s) => s.toLowerCase().trim()).filter(Boolean);
  const userSelectedHeads = userSelectedRaw.map((s) => getHeadNorm(s)).filter(Boolean);
  const isCandidateUserSelected = (cand: { name: string; isUserSelected?: boolean }): boolean => {
    if (cand.isUserSelected) return true;
    if (userSelectedRaw.length === 0) return false;
    const cn = cand.name.toLowerCase().trim();
    const ch = getHeadNorm(cand.name);
    return userSelectedRaw.some((u, idx) => {
      const uh = userSelectedHeads[idx];
      return (
        u === cn ||
        (ch.length >= 4 && uh.length >= 4 && ch === uh) ||
        calculateNameSimilarity(u, cand.name) >= 0.72
      );
    });
  };
  const externalCuratedHubs = options.isRegionalArea
    ? []
    : DESTINATIONS.filter((d) => {
        const dn = normalizePoiName(d.name);
        if (!dn || dn === destNormName) return false;
        const hubDistKm =
          haversineDistanceMeters(
            options.coordinates.lat,
            options.coordinates.lng,
            d.coordinates.lat,
            d.coordinates.lng
          ) / 1000;
        return hubDistKm > 22;
      }).map((d) => ({
        name: d.name,
        norm: normalizePoiName(d.name),
        lat: d.coordinates.lat,
        lng: d.coordinates.lng,
        anchors: [d.coordinates, ...(d.attractions || []).map((a) => a.coordinates)],
      }));

  for (const rawCand of rawCandidates) {
    const isRaisinFort =
      rawCand.name?.trim().toLowerCase() === 'raisin' &&
      /fort|fortress|bhopal|raisen|madhya/i.test(`${rawCand.category || ''} ${rawCand.description || ''}`);
    const cand = isRaisinFort ? { ...rawCand, name: 'Raisen Fort' } : rawCand;
    const norm = normalizePoiName(cand.name || '');
    const candIsUserSelected = isCandidateUserSelected(cand);
    const srcName = cand.provenance?.source || 'unknown';
    if (!norm || norm.length < 2 || regionalHubNames.has(norm)) {
      rejectedCount++;
      rejectionReasons['invalid_name'] = (rejectionReasons['invalid_name'] || 0) + 1;
      rejectedDetails.push({
        name: cand.name || '(empty)',
        coordinates: cand.coordinates,
        reason: regionalHubNames.has(norm) ? 'Broad city/region hub article rather than discrete POI' : 'Invalid or empty place name',
        sources: [srcName],
      });
      continue;
    }

    const banCheck = isAdministrativeOrBannedEntity(cand.name, cand.category, cand.description);
    if (banCheck.isBanned) {
      rejectedCount++;
      rejectionReasons['banned_non_attraction'] =
        (rejectionReasons['banned_non_attraction'] || 0) + 1;
      rejectedDetails.push({
        name: cand.name,
        coordinates: cand.coordinates,
        reason: banCheck.reason || 'Administrative or non-attraction entity',
        sources: [srcName],
      });
      continue;
    }

    const avoidList = (options.avoidPlaces || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
    if (avoidList.some((avoid) => cand.name.toLowerCase().includes(avoid))) {
      rejectedCount++;
      rejectionReasons['user_excluded'] = (rejectionReasons['user_excluded'] || 0) + 1;
      rejectedDetails.push({
        name: cand.name,
        coordinates: cand.coordinates,
        reason: 'Excluded by traveler avoid-list preference',
        sources: [srcName],
      });
      continue;
    }

    const lat = cand.coordinates?.lat;
    const lng = cand.coordinates?.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number' || (lat === 0 && lng === 0)) {
      rejectedCount++;
      rejectionReasons['missing_coordinates'] = (rejectionReasons['missing_coordinates'] || 0) + 1;
      rejectedDetails.push({
        name: cand.name,
        reason: 'Missing or zero latitude/longitude coordinates',
        sources: [srcName],
      });
      continue;
    }

    const distKm =
      haversineDistanceMeters(
        options.coordinates.lat,
        options.coordinates.lng,
        lat,
        lng
      ) / 1000;

    const hasBbox = Array.isArray(options.bbox) && options.bbox.length === 4;
    const inBbox =
      hasBbox &&
      lng >= options.bbox![0] - 0.15 &&
      lat >= options.bbox![1] - 0.15 &&
      lng <= options.bbox![2] + 0.15 &&
      lat <= options.bbox![3] + 0.15;

    if (options.isRegionalArea && hasBbox && !inBbox) {
      rejectedCount++;
      rejectionReasons['outside_regional_bounds'] =
        (rejectionReasons['outside_regional_bounds'] || 0) + 1;
      rejectedDetails.push({
        name: cand.name,
        coordinates: { lat, lng },
        reason: `Located outside ${options.destination} regional boundaries`,
        sources: [srcName],
      });
      continue;
    }

    if (!inBbox && distKm > effectiveRadiusKm + (options.isRegionalArea ? 25 : candIsUserSelected ? 30 : 10)) {
      rejectedCount++;
      rejectionReasons['outside_regional_radius'] =
        (rejectionReasons['outside_regional_radius'] || 0) + 1;
      rejectedDetails.push({
        name: cand.name,
        coordinates: { lat, lng },
        reason: `${Math.round(distKm)} km from ${options.destination} exceeds ${effectiveRadiusKm} km regional range`,
        sources: [srcName],
      });
      continue;
    }

    // Deduplicate by normalized name, overlapping base head within 650m, transliteration variant <= 2500m (e.g. Yashwant/Yeshwant, Raisen/Raisin), or tight same-category pin (<55m)
    const stripLandmarkSuffix = (s: string) =>
      normalizePoiName(s)
        .replace(/\b(?:fortress|fort|palace|temple|mandir|sagar|lake|reservoir|dam|stupa|caves|museum|sanctuary|park)\b/g, ' ')
        .replace(/\braisin\b/g, 'raisen')
        .replace(/\s+/g, ' ')
        .trim();
    const candHeadNorm = getHeadNorm(cand.name) || norm;
    const candStemNorm = stripLandmarkSuffix(cand.name) || candHeadNorm;
    let existing = dedupedMap.get(norm);
    if (!existing) {
      for (const item of dedupedMap.values()) {
        const dMeters = haversineDistanceMeters(item.coordinates.lat, item.coordinates.lng, lat, lng);
        const itemHeadNorm = getHeadNorm(item.name) || item.normalizedName;
        const itemStemNorm = stripLandmarkSuffix(item.name) || itemHeadNorm;
        const overlappingName =
          candHeadNorm.length >= 5 &&
          itemHeadNorm.length >= 5 &&
          (itemHeadNorm.includes(candHeadNorm) || candHeadNorm.includes(itemHeadNorm));
        const sameBroadCat =
          item.category === (cand.category || 'sightseeing') ||
          /\b(heritage|fort|monument|nature|lake|reservoir|temple|spiritual)\b/i.test(`${item.category} ${cand.category || ''}`);
        const rawSpellSim =
          dMeters <= 2500 && sameBroadCat
            ? Math.max(
                calculateFuzzySpellingSimilarity(candHeadNorm, itemHeadNorm),
                candStemNorm.length >= 4 && itemStemNorm.length >= 4
                  ? calculateFuzzySpellingSimilarity(candStemNorm, itemStemNorm)
                  : 0
              )
            : 0;
        const firstWordMatch =
          candHeadNorm.split(' ')[0].length >= 7 &&
          candHeadNorm.split(' ')[0] === itemHeadNorm.split(' ')[0];
        if (
          (dMeters < 55 && item.category === (cand.category || 'sightseeing')) ||
          (dMeters < 650 && overlappingName) ||
          (dMeters < 450 && firstWordMatch) ||
          (dMeters <= 2500 && rawSpellSim >= 0.78)
        ) {
          existing = item;
          break;
        }
      }
    }

    if (existing) {
      // Prefer canonical landmark title (e.g., "Raisen Fort" over "Raisin") when merging close transliterations
      if (/^raisin$/i.test(existing.name.trim()) && /raisen/i.test(cand.name)) {
        existing.name = cand.name;
      } else if (
        cand.name.length > existing.name.length &&
        cand.name.toLowerCase().includes(existing.name.toLowerCase().slice(0, 4)) &&
        !/\(.*\)/.test(cand.name)
      ) {
        if (/^(?:raisin|yashwant|yeshwant)/i.test(existing.name)) {
          existing.name = cand.name;
        }
      }
      if (candIsUserSelected) {
        existing.isUserSelected = true;
        existing.selectionSource = 'user_selected';
        existing.isMustSee = true;
      }
      if (cand.provenance?.source && !existing.sourceUrls.includes(cand.provenance.source)) {
        existing.sourceUrls.push(cand.provenance.source);
        // Promote single-source partially verified POI to verified when a second independent source confirms it
        if (existing.verificationStatus === 'partially_verified' && existing.sourceUrls.length >= 2) {
          existing.verificationStatus = 'verified';
          existing.verificationDimensions.existence = 'multi_source';
          existing.provenance = {
            ...existing.provenance,
            verified: true,
            confidence: 0.92,
            reason: `Confirmed across ${existing.sourceUrls.join(' & ')}`,
          };
        }
      }
      if (!existing.openingHours && cand.openingHours) {
        existing.openingHours = cand.openingHours;
        existing.verificationDimensions.openingHours = 'verified';
      }
      if (!existing.image && cand.image) existing.image = cand.image;
      if (!existing.whyVisit && cand.whyVisit) existing.whyVisit = cand.whyVisit;
      if (!existing.importance && cand.importance) existing.importance = cand.importance;
      if (!existing.wikipediaUrl && cand.wikipediaUrl) existing.wikipediaUrl = cand.wikipediaUrl;
      if (!existing.officialWebsite && cand.officialWebsite) existing.officialWebsite = cand.officialWebsite;
      if (!existing.address && cand.address) existing.address = cand.address;
      if (!existing.accessibility && cand.accessibility) existing.accessibility = cand.accessibility;
      if (!existing.crossRefs?.wikidataQid && cand.crossRefs?.wikidataQid) {
        existing.crossRefs = { ...(existing.crossRefs || {}), wikidataQid: cand.crossRefs.wikidataQid };
      }
      continue;
    }

    const ring: 'local' | 'nearby' | 'regional' =
      distKm <= 8 ? 'local' : distKm <= 35 ? 'nearby' : 'regional';

    const sources = cand.provenance?.source ? [cand.provenance.source] : ['curated'];
    const hasCuratedOrVerified = Boolean(cand.provenance?.verified || sources.includes('curated'));
    const verificationStatus: PoiVerificationStatus = hasCuratedOrVerified
      ? 'verified'
      : 'partially_verified';

    const travelStyle = options.travelStyle || options.archetype || '';
    const scoreEval = scorePoiWeighted(
      cand,
      distKm,
      interests,
      seenCategories,
      travelStyle
    );

    if (!scoreEval.eligible) {
      rejectedCount++;
      const code = scoreEval.exclusionCode || 'low_tourist_relevance';
      rejectionReasons[code] = (rejectionReasons[code] || 0) + 1;
      rejectedDetails.push({
        name: cand.name,
        coordinates: cand.coordinates,
        reason: scoreEval.exclusionReason || 'Excluded low tourist relevance',
        sources: [srcName],
      });
      continue;
    }

    const openingHoursKnown = Boolean(cand.openingHours && !cand.estimatedFields?.includes('openingHours'));
    const entryFeeKnown = cand.entryFeeINR !== undefined && !cand.estimatedFields?.includes('entryFeeINR');

    const verificationDimensions: PoiVerificationDimensions = {
      existence: sources.includes('curated')
        ? 'curated'
        : cand.provenance?.verified
        ? 'multi_source'
        : 'single_source',
      coordinates: 'exact',
      geographicMembership:
        ring === 'local'
          ? 'core_destination'
          : ring === 'nearby'
          ? 'nearby_region'
          : 'regional_circuit',
      accessibility: hasCuratedOrVerified ? 'public_confirmed' : 'unconfirmed',
      openingHours: openingHoursKnown ? 'verified' : 'unknown',
      entryFee: entryFeeKnown ? 'verified' : 'unknown',
      touristRelevance:
        scoreEval.touristRelevanceScore >= 75
          ? 'high'
          : scoreEval.touristRelevanceScore >= MIN_TOURIST_RELEVANCE_SCORE
          ? 'moderate'
          : 'low',
    };

    const verificationWarnings: string[] = [];
    if (!hasCuratedOrVerified) {
      verificationWarnings.push(`Single-source discovery (${sources.join(', ')}) — confirm details locally`);
    }
    if (!openingHoursKnown) {
      verificationWarnings.push('Opening hours unconfirmed — verify locally');
    }
    if (!entryFeeKnown) {
      verificationWarnings.push('Entry fee unconfirmed — verify ticket price locally');
    }

    let resolvedCity = cand.city;
    if (!resolvedCity && Array.isArray(options.subHubs) && options.subHubs.length > 0) {
      let bestDistKm = Infinity;
      for (const hub of options.subHubs) {
        const dKm = haversineDistanceMeters(lat, lng, hub.lat, hub.lng) / 1000;
        if (dKm < 55 && dKm < bestDistKm) {
          bestDistKm = dKm;
          resolvedCity = hub.name;
        }
      }
    }
    const displayCity = resolvedCity || options.destination;

    const { googleMapsUrl, googleDirectionsUrl } = buildServerGoogleMapsUrls({
      name: cand.name,
      address: cand.address,
      city: displayCity,
      state: cand.state || options.state,
      country: cand.country || options.country,
      lat,
      lng,
    });

    const availability = evaluatePoiAvailability({
      ...cand,
      openingHoursVerified: openingHoursKnown,
    });

    const metaTextLower = `${cand.name} ${cand.city || ''} ${cand.description || ''} ${cand.address || ''}`.toLowerCase();
    const isExternalMajorHub =
      !candIsUserSelected &&
      !options.isRegionalArea &&
      distKm > 18 &&
      (Boolean(cand.isExternalMajorHub) ||
        externalCuratedHubs.some((hub) => {
          const mentionsExternalCity =
            new RegExp(`\\b(?:in|near|,|\\()\\s*${hub.norm}\\b`, 'i').test(metaTextLower) ||
            (cand.city && normalizePoiName(cand.city) === hub.norm);
          const minDistToHubKm = Math.min(
            ...hub.anchors.map((a) => haversineDistanceMeters(lat, lng, a.lat, a.lng) / 1000)
          );
          return (mentionsExternalCity && minDistToHubKm < 22) || minDistToHubKm <= 11;
        }));

    const adjustedWeightedScore = isExternalMajorHub
      ? Math.max(48, scoreEval.weightedScore - 16)
      : scoreEval.weightedScore;

    dedupedMap.set(norm, {
      ...cand,
      category: scoreEval.inferredCategory || cand.category,
      distanceFromHubKm: Math.round(distKm * 10) / 10,
      isNearbyExcursion: distKm > 12,
      isExternalMajorHub,
      isUserSelected: candIsUserSelected,
      selectionSource: candIsUserSelected ? 'user_selected' : 'ai_recommended',
      availabilityStatus: availability.status,
      availabilityNote: availability.note,
      normalizedName: norm,
      city: displayCity,
      district: cand.district,
      state: cand.state || options.state,
      country: cand.country || options.country,
      googleMapsUrl: cand.googleMapsUrl || googleMapsUrl,
      googleDirectionsUrl: cand.googleDirectionsUrl || googleDirectionsUrl,
      verificationStatus,
      verificationDimensions,
      verificationWarnings,
      sourceUrls: Array.from(new Set([
        ...sources,
        ...(cand.wikipediaUrl ? [cand.wikipediaUrl] : []),
        ...(cand.officialWebsite ? [cand.officialWebsite] : []),
        ...(cand.sourceUrl ? [cand.sourceUrl] : []),
      ])),
      retrievedAt: nowIso,
      ring,
      weightedScore: adjustedWeightedScore,
      touristRelevanceScore: scoreEval.touristRelevanceScore,
      touristCategory: scoreEval.touristCategory,
      entryFeeUnknown: !entryFeeKnown,
      openingHoursVerified: openingHoursKnown,
      rankReason: isExternalMajorHub
        ? `${scoreEval.rankReason} • External nearby hub (optional)`
        : candIsUserSelected
        ? `${scoreEval.rankReason} • Selected by traveler`
        : scoreEval.rankReason,
    });
  }

  const sortedPois = Array.from(dedupedMap.values()).sort((a, b) => {
    const selDiff = Number(Boolean(b.isUserSelected)) - Number(Boolean(a.isUserSelected));
    if (selDiff !== 0) return selDiff;
    const hubDiff = Number(Boolean(a.isExternalMajorHub)) - Number(Boolean(b.isExternalMajorHub));
    if (hubDiff !== 0) return hubDiff;
    return b.weightedScore - a.weightedScore;
  });

  // Enrich top 24 unique ranked POIs with real Wikimedia Commons / Openverse photos + Attribution
  const pois = await enrichPoisWithImages(sortedPois, options.destination, 24);

  const verifiedCount = pois.filter((p) => p.verificationStatus === 'verified').length;
  const partiallyVerifiedCount = pois.filter(
    (p) => p.verificationStatus === 'partially_verified'
  ).length;
  const unverifiedCount = pois.filter((p) => p.verificationStatus === 'unverified').length;
  const acceptedCount = pois.length;
  const uniqueCount = acceptedCount + rejectedCount;
  const duplicateRemovedCount = Math.max(0, proposedCount - uniqueCount);

  const citiesCovered = Array.from(
    new Set([options.destination, ...pois.map((p) => p.city).filter(Boolean) as string[]])
  );

  const unknownOpeningHoursCount = pois.filter((p) => !p.openingHoursVerified).length;
  const unknownEntryFeesCount = pois.filter((p) => p.entryFeeUnknown === true).length;
  const providersQueried = ['placesService', 'multiSourcePois', 'regionalExcursions'];
  const successfulProviders = providersQueried.filter((p) =>
    p === 'placesService'
      ? placesStatus === 'ok'
      : p === 'multiSourcePois'
      ? multiSourceStatus === 'ok'
      : regionalStatus === 'ok'
  );
  const failedProviders = providersQueried.filter((p) => !successfulProviders.includes(p));

  const relevanceScoreDistribution = {
    high: pois.filter((p) => (p.touristRelevanceScore ?? p.weightedScore ?? 0) >= 75).length,
    moderate: pois.filter((p) => {
      const s = p.touristRelevanceScore ?? p.weightedScore ?? 0;
      return s >= MIN_TOURIST_RELEVANCE_SCORE && s < 75;
    }).length,
    low: rejectedCount,
  };
  const openingHoursCoveragePercent =
    pois.length > 0
      ? Math.round((pois.filter((p) => p.openingHoursVerified === true).length / pois.length) * 100)
      : 0;
  const geographicCoverage =
    effectiveRadiusKm <= 15
      ? `${options.destination} Core Hub`
      : `${options.destination} + Regional Radius (${effectiveRadiusKm} km across ${citiesCovered.length} areas)`;

  return {
    pois,
    report: {
      proposedCount,
      uniqueCount,
      duplicateRemovedCount,
      verifiedCount,
      partiallyVerifiedCount,
      unverifiedCount,
      rejectedCount,
      acceptedCount,
      scheduledCount: 0,
      acceptedUnscheduledCount: acceptedCount,
      unknownOpeningHoursCount,
      unknownEntryFeesCount,
      relevanceScoreDistribution,
      openingHoursCoveragePercent,
      routeFeasibility: acceptedCount > 0 ? 'estimated' : 'unfeasible',
      geographicCoverage,
      rejectionReasons,
      rejectedDetails: rejectedDetails.slice(0, 25),
      citiesCovered,
      effectiveRadiusKm,
      providersQueried,
      successfulProviders,
      failedProviders,
      sourceHealth: {
        placesService: placesStatus,
        multiSourcePois: multiSourceStatus,
        regionalExcursions: regionalStatus,
      },
    },
  };
}

export function finalizeResearchReport(
  report: RegionalDiscoveryReport,
  scheduledCount: number,
  selectionStats?: {
    userSelectedCount?: number;
    validatedSelectedCount?: number;
    scheduledSelectedCount?: number;
    unscheduledSelectedNames?: string[];
  }
): RegionalDiscoveryReport {
  const clampedScheduled = Math.min(report.acceptedCount, Math.max(0, scheduledCount));
  const unscheduledSelectedNames = selectionStats?.unscheduledSelectedNames || [];
  return {
    ...report,
    scheduledCount: clampedScheduled,
    acceptedUnscheduledCount: Math.max(0, report.acceptedCount - clampedScheduled),
    ...(selectionStats
      ? {
          userSelectedCount: selectionStats.userSelectedCount ?? 0,
          validatedSelectedCount: selectionStats.validatedSelectedCount ?? 0,
          scheduledSelectedCount: selectionStats.scheduledSelectedCount ?? 0,
          unscheduledSelectedCount: unscheduledSelectedNames.length,
          unscheduledSelectedNames,
        }
      : {}),
  };
}
