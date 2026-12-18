import * as SunCalc from 'suncalc';
import {
  NormalizedTripRequest,
  Poi,
  Archetype,
  DayPlan,
  Activity,
  PlanType
} from '../../types/index.js';
import { ARCHETYPE_PROFILES } from '../../data/archetypeProfiles.js';
import { checkOperatingSchedule } from '../../data/operatingCalendars.js';
import { calculateDistanceMeters } from '../../utils/entityResolver.js';
import { haversineKm, getRouteBetweenPoints } from '../placesService.js';
import { ResolvedDestination } from './destinationResolver.js';
import { verifyMealsForDay, resolveStayForDay } from './diningAndStays.js';
import { getSmallDestinationPolicy } from './smallDestinationPolicy.js';
import { isAdministrativeOrBannedEntity } from './placeVerifier.js';
import { evaluatePoiAvailability } from './touristRelevanceClassifier.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { buildServerGoogleMapsUrls } from '../../utils/googleMaps.js';

export interface ProposedDayHints {
  dayNumber: number;
  theme?: string;
  stopIds?: string[];
  meals?: {
    breakfast?: { dishOrCuisine: string; restaurantName?: string; areaName: string; estimatedCost: number };
    lunch?: { dishOrCuisine: string; restaurantName?: string; areaName: string; estimatedCost: number };
    dinner?: { dishOrCuisine: string; restaurantName?: string; areaName: string; estimatedCost: number };
  };
  stayAreaSuggestion?: string;
  tips?: string;
  safetyWeatherNotes?: string;
}

export interface SchedulingResult {
  days: DayPlan[];
  suggestedExtras: Poi[];
  sparseDayNotice?: string;
}

/**
 * Calculates transit distance and duration between two coordinates using Geoapify routing
 * with fallback to Haversine * 1.35 road winding factor.
 */
export async function calculateLegDistanceAndDuration(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  archetype: Archetype
): Promise<{ mode: string; distanceKm: number; durationMinutes: number }> {
  const directKm = haversineKm(lat1, lng1, lat2, lng2);

  if (directKm <= 1.2) {
    const walkMins = Math.max(5, Math.round((directKm / 4.0) * 60));
    return { mode: 'Walking', distanceKm: Math.round(directKm * 10) / 10, durationMinutes: walkMins };
  }

  let finalDistanceKm: number;
  let durationMinutes: number;

  try {
    const route = await getRouteBetweenPoints([
      { lat: lat1, lng: lng1 },
      { lat: lat2, lng: lng2 }
    ], 'drive');

    if (route && route.totalDistanceKm > 0 && route.source === 'geoapify') {
      finalDistanceKm = route.totalDistanceKm;
      durationMinutes = Math.max(8, route.totalDurationMinutes);
    } else {
      // Explicit 1.35 road winding factor
      finalDistanceKm = Math.round(directKm * 1.35 * 10) / 10;
      const speedKmh = archetype === 'urban_metro' ? 22 : 35;
      durationMinutes = Math.max(10, Math.round((finalDistanceKm / speedKmh) * 60) + 5);
    }
  } catch {
    finalDistanceKm = Math.round(directKm * 1.35 * 10) / 10;
    const speedKmh = archetype === 'urban_metro' ? 22 : 35;
    durationMinutes = Math.max(10, Math.round((finalDistanceKm / speedKmh) * 60) + 5);
  }

  let mode: string;
  if (archetype === 'heritage_cultural' && finalDistanceKm <= 4.0) {
    mode = 'Auto-Rickshaw';
  } else if (archetype === 'urban_metro' && finalDistanceKm > 5.0) {
    mode = 'Public Transit / Metro';
  } else {
    mode = 'Cab';
  }

  return { mode, distanceKm: finalDistanceKm, durationMinutes };
}

/**
 * 2-opt resequencing to optimize the traversal order of stops within a single day.
 */
function twoOptResequence(pois: Poi[], center: { lat: number; lng: number }): Poi[] {
  if (pois.length <= 2) return pois;

  const route = [...pois];
  let improved = true;
  let iterations = 0;

  const cost = (p1: { lat: number; lng: number }, p2: { lat: number; lng: number }) =>
    haversineKm(p1.lat, p1.lng, p2.lat, p2.lng) * 1.35;

  while (improved && iterations < 20) {
    improved = false;
    iterations++;

    for (let i = 0; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const prev = i === 0 ? center : route[i - 1].coordinates;
        const current = route[i].coordinates;
        const next = route[k].coordinates;
        const afterNext = k === route.length - 1 ? center : route[k + 1].coordinates;

        const currentDist = cost(prev, current) + cost(next, afterNext);
        const newDist = cost(prev, next) + cost(current, afterNext);

        if (newDist < currentDist - 0.2) {
          // Reverse segment between i and k
          const segment = route.slice(i, k + 1).reverse();
          route.splice(i, segment.length, ...segment);
          improved = true;
        }
      }
    }
  }

  return route;
}

function getPreferredSlotWeight(poi: Poi): number {
  if (poi.bestTimeOfDay === 'morning') return -1;
  if (poi.bestTimeOfDay === 'evening') return 1;
  const text = `${poi.name} ${poi.category} ${poi.whyVisit || ''}`.toLowerCase();
  if (/sunrise|morning|sanctuary|wildlife|safari|trek|trail|temple|darshan/.test(text)) return -1;
  if (/sunset|evening|aarti|ghat|bazaar|market|night|promenade|chowk/.test(text)) return 1;
  return 0;
}

/**
 * Keeps the 2-opt minimal-distance path while flipping traversal direction if reversing
 * places sunrise/morning sights earlier and sunset/evening spots later.
 */
function orientRouteForTimeOfDay(pois: Poi[]): Poi[] {
  if (pois.length <= 1) return pois;
  const forwardScore = pois.reduce((acc, p, idx) => acc + getPreferredSlotWeight(p) * idx, 0);
  const reverseScore = [...pois].reverse().reduce((acc, p, idx) => acc + getPreferredSlotWeight(p) * idx, 0);
  return reverseScore > forwardScore ? [...pois].reverse() : pois;
}

function formatDecimalHour(decimalHour: number): string {
  const clampedMinutes = Math.max(0, Math.min(23 * 60 + 55, Math.round(decimalHour * 60)));
  const hh = Math.floor(clampedMinutes / 60).toString().padStart(2, '0');
  const mm = (clampedMinutes % 60).toString().padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Computes compass sector (0: NE, 1: SE, 2: SW, 3: NW) from destination center
 * so outer (<100 km) days follow one directional corridor without zig-zagging.
 */
function getBearingSector(
  center: { lat: number; lng: number },
  point: { lat: number; lng: number }
): number {
  const dLat = point.lat - center.lat;
  const dLng = point.lng - center.lng;
  if (dLat >= 0 && dLng >= 0) return 0; // NE
  if (dLat < 0 && dLng >= 0) return 1;  // SE
  if (dLat < 0 && dLng < 0) return 2;   // SW
  return 3;                             // NW
}

/**
 * Derives clear, grounded Purpose ("whyVisit") and Cultural/Natural Importance
 * so first-time travelers who do not know a spot understand why it is worth visiting.
 */
function buildPlaceSpecificTip(poi: Poi, destinationName: string): string {
  const n = poi.name.toLowerCase();
  if (/pichola|lake|sagar|boating/.test(n)) {
    return `Check boat departure timing at the jetty for ${poi.name}; sunset sailings and island stopovers typically require separate higher-tier tickets.`;
  }
  if (/city palace|palace|fort|mahal|garh|qila/.test(n)) {
    return `Allow unhurried time for upper courtyards and museum wings at ${poi.name}; audio guides and special galleries may carry separate entry fees.`;
  }
  if (/bagore|folk|kala mandal|puppet|shilpgram|theatre/.test(n)) {
    return `Verify daytime museum hours separately from evening performance/puppet showtimes at ${poi.name}; seats often open 45–60 minutes before showtime.`;
  }
  if (/sajjangarh|monsoon|hill|magri|peak|viewpoint|bahubali/.test(n)) {
    return `Confirm last uphill vehicle/gate entry before sunset at ${poi.name} and wear footwear with reliable grip for sloping stone paths.`;
  }
  if (/temple|mandir|eklingji|shrine|cathedral|mosque|stupa/.test(n)) {
    return `Follow modest attire, footwear check, and camera/bag locker guidelines at ${poi.name}; verify morning vs evening darshan windows.`;
  }
  if (/garden|bagh|bari|park|sanctuary|wildlife/.test(n)) {
    return `Visit ${poi.name} during cooler morning or late afternoon light when shaded walkways and fountains are most enjoyable.`;
  }
  if (/museum|ahar|cenotaph|archaeolog|gallery/.test(n)) {
    return `Confirm weekly museum holiday closures (commonly Mondays/state holidays) before visiting ${poi.name} in ${destinationName}.`;
  }
  return `Pair ${poi.name} with adjacent stops in this sector of ${destinationName} and confirm local opening timings before departure.`;
}

function buildPlaceSpecificAlternatives(poi: Poi, destinationName: string): {
  rainyDay?: string;
  ifClosed?: string;
  lowWalking?: string;
} {
  const n = poi.name.toLowerCase();
  const isUdaipur = destinationName.toLowerCase().includes('udaipur');
  if (/lake|pichola|fateh sagar|badi|bagh|bari|garden|hill|magri|sajjangarh|park|viewpoint/.test(n)) {
    return {
      rainyDay: isUdaipur
        ? 'Swap for covered indoor galleries at City Palace Museum, Bagore Ki Haveli Museum, or Bhartiya Lok Kala Mandal.'
        : `Swap for a covered indoor museum, palace gallery, or craft centre in ${destinationName}.`,
      lowWalking: isUdaipur
        ? 'Replace hilly trails with flat lakeside carriage-free promenades along Fateh Sagar Paal or Gangaur Ghat.'
        : 'Ask driver/cab drop close to the main gate and favor flat pavilion overlooks.',
    };
  }
  if (/museum|ahar|cenotaph|kala mandal|palace|haveli/.test(n)) {
    return {
      ifClosed: isUdaipur
        ? 'If museum wings are closed on a weekly holiday, shift to open courtyard views at Jagdish Temple, Lake Pichola ghats, or Saheliyon-ki-Bari.'
        : `Shift to an open historic temple courtyard, waterfront promenade, or public heritage garden in ${destinationName}.`,
      lowWalking: 'Pace stops on lower courtyard floors with shaded seating breaks rather than steep upper ramparts.',
    };
  }
  return {
    rainyDay: `Pair with nearby covered heritage halls or sheltered craft workshops in ${destinationName}.`,
  };
}

function parseTimeToDecimalHour(hhmm: string | undefined, fallback: number): number {
  if (!hhmm || typeof hhmm !== 'string') return fallback;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const mins = Number(m[2]);
  if (h < 5 || h > 23 || mins < 0 || mins > 59) return fallback;
  return h + mins / 60;
}

function extractSeparateTicketNote(poi: Poi, bookingNote?: string): string | undefined {
  const combined = `${poi.tips?.join(' ') || ''} ${poi.description || ''} ${bookingNote || ''}`.trim();
  if (/separate ticket|separate higher-tier|separate.*ticket|charged separately|boat.*ticket|camera.*surcharge|locker/i.test(combined)) {
    return bookingNote || poi.tips?.find((t) => /separate|boat|ticket|locker|camera|show/i.test(t)) || combined;
  }
  return bookingNote;
}

function buildPurposeAndImportance(poi: Poi, destinationName: string): { whyVisit: string; importance: string } {
  const nameLower = poi.name.toLowerCase();
  const cat = (poi.category || '').toLowerCase();
  const cleanDesc = (poi.description || '').trim();
  const whyVisit = (poi.whyVisit && poi.whyVisit.trim().length > 12)
    ? poi.whyVisit.trim()
    : (cleanDesc.length > 12 ? cleanDesc : `Experience ${poi.name} in ${destinationName}.`);

  if (poi.importance && poi.importance.trim().length > 12) {
    return { whyVisit, importance: poi.importance.trim() };
  }

  let importance = `Genuine sightseeing stop contributing distinctive local character to your ${destinationName} route.`;
  if (/pichola|fateh sagar|badi lake|lake/.test(nameLower)) {
    importance = `Scenic Aravalli-framed freshwater lake offering shoreline promenades, island views, and optional boat rides in ${destinationName}.`;
  } else if (/city palace|jag mandir|bagore|haveli|monsoon palace|sajjangarh|fort|mahal/.test(nameLower)) {
    importance = `Architectural royal heritage complex showcasing historic courtyards, craftsmanship, and panoramic overlooks across ${destinationName}.`;
  } else if (/shilpgram|lok kala|puppet|craft|museum|ahar/.test(nameLower)) {
    importance = `Curated cultural & heritage collection highlighting regional folk traditions, artisan craft, and historical artifacts around ${destinationName}.`;
  } else if (cat.includes('spiritual') || /temple|mandir|eklingji|jagdish|shrine|stupa|ghat/.test(nameLower)) {
    importance = `Active sacred complex and stone shrine celebrated for carved iconography, ritual atmosphere, and community devotion in ${destinationName}.`;
  } else if (/garden|bagh|bari|saheliyon|park|magri|viewpoint/.test(nameLower)) {
    importance = `Shaded open-air promenade or hilltop viewpoint ideal for relaxed walking and golden-hour views in ${destinationName}.`;
  } else if (cat.includes('heritage') || cat.includes('historic') || cat.includes('museum')) {
    importance = `Recognized heritage monument or museum highlighting the architectural and social history of ${destinationName}.`;
  } else if (cat.includes('natur') || cat.includes('mountain') || cat.includes('beach')) {
    importance = `Scenic natural attraction valued for open-air vistas, trails, and coastal or highland scenery around ${destinationName}.`;
  }

  if (poi.isNearbyExcursion && poi.travelTimeFromHubText) {
    importance = `${importance} (${poi.travelTimeFromHubText})`;
  }

  return { whyVisit, importance };
}

/**
 * Deterministically schedules verified POIs into EXACTLY N days.
 * Synthesized waypoints allowed ONLY for alpine_trek with curated trail data, NEVER for towns.
 */
export async function scheduleVerifiedPoisIntoDays(
  request: NormalizedTripRequest,
  verifiedPois: Poi[],
  destination: ResolvedDestination,
  planType: PlanType = 'recommended',
  dayHints: ProposedDayHints[] = []
): Promise<SchedulingResult> {
  const totalDays = request.totalDays;
  const pace = request.pace || 'balanced';

  // Pace caps & senior/mobility sensitivity for stops per day
  const hasSeniorsOrLowMobility =
    (request.travelers?.seniors ?? 0) > 0 ||
    /wheelchair|senior|mobility|knee|low\s*walk/i.test(request.mobilityNotes || '');

  const avoidTerms = (request.avoidPlaces || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
  const selNorm = (request.selectedAttractions || []).map((s) => s.toLowerCase().trim()).filter(Boolean);
  const matchesSelectedName = (poi: Poi) =>
    Boolean(poi.isUserSelected) ||
    selNorm.some((s) => poi.name.toLowerCase().includes(s) || s.includes(poi.name.toLowerCase()));

  const days: DayPlan[] = [];
  const allocatedIds = new Set<string>();
  let availablePois: Poi[] = [...verifiedPois]
    .filter(
      (p) =>
        !isAdministrativeOrBannedEntity(p.name, p.category, p.description).isBanned &&
        !avoidTerms.some((term) => p.name.toLowerCase().includes(term))
    )
    .map((p, idx) => {
      const userSel = matchesSelectedName(p);
      const safeId =
        p.id && typeof p.id === 'string' && p.id.trim().length > 0
          ? p.id
          : `poi-${idx}-${(p.name || 'stop').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)}`;
      return {
        ...p,
        id: safeId,
        isUserSelected: userSel || undefined,
        selectionSource: p.selectionSource || (userSel ? 'user_selected' : 'ai_recommended'),
      };
    });

  // If no POIs were supplied, attempt fallback to curated DESTINATIONS gazetteer or small-destination nearby hubs
  if (availablePois.length === 0) {
    const matched = DESTINATIONS.find(d => 
      d.name.toLowerCase() === destination.canonicalName.toLowerCase() ||
      d.id.toLowerCase() === destination.canonicalName.toLowerCase()
    );
    if (matched && matched.attractions && matched.attractions.length > 0) {
      for (const attr of matched.attractions) {
        if (avoidTerms.some((term) => attr.name.toLowerCase().includes(term))) continue;
        availablePois.push({
          id: `poi-${attr.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          name: attr.name,
          category: attr.category || 'sightseeing',
          coordinates: attr.coordinates,
          description: attr.description,
          estimatedDurationMinutes: attr.estimatedDuration?.includes('3') ? 180 : 120,
          entryFeeINR: attr.entryFee ?? 0,
          openingHours: attr.openingHours,
          estimatedFields: [
            ...(attr.openingHours ? [] : ['openingHours']),
            ...(attr.entryFee !== undefined ? [] : ['entryFeeINR']),
          ],
          tips: attr.tips,
          score: 95,
          selectionSource: 'ai_recommended',
          provenance: {
            source: 'curated',
            verified: true,
            confidence: 1.0,
            retrievedAt: new Date().toISOString(),
            reason: 'Curated destination catalog fallback'
          }
        });
      }
    }

    if (availablePois.length === 0) {
      const smallPolicy = getSmallDestinationPolicy(destination.canonicalName, totalDays, 0);
      if (smallPolicy.nearbyDayTrips.length > 0) {
        availablePois.push(...smallPolicy.nearbyDayTrips);
      }
    }
  }

  if (availablePois.length === 0) {
    throw new Error(`No verified attractions available for ${destination.canonicalName}. Unable to construct a verified itinerary.`);
  }

  // Single-destination adherence: do not pull unrequested distant major hubs when enough local/regional spots exist
  const isSingleDestinationMode = !(request as any).isMultiDestination && !request.isRegionalArea;
  const nonExternalCount = availablePois.filter((p) => !p.isExternalMajorHub || matchesSelectedName(p)).length;
  if (isSingleDestinationMode && nonExternalCount >= Math.max(4, totalDays * 2)) {
    availablePois = availablePois.filter((p) => !p.isExternalMajorHub || matchesSelectedName(p));
  }

  // Adaptive stops-per-day budget driven by destination spot density, pace, and mobility
  let maxStopsPerDay = availablePois.length >= totalDays * 4 ? 5 : 4;
  if (planType === 'comfortExperience' || pace === 'relaxed') {
    maxStopsPerDay = hasSeniorsOrLowMobility ? 2 : 3;
  } else if (planType === 'budgetSmart' || pace === 'packed') {
    maxStopsPerDay = hasSeniorsOrLowMobility ? 4 : availablePois.length >= totalDays * 5 ? 6 : 5;
  } else if (hasSeniorsOrLowMobility) {
    maxStopsPerDay = 3;
  }

  // Prioritize user-selected spots first, keep distant hubs optional, prefer local core spots first, then sort by planType
  const interestNorm = (request.interests || []).map(i => i.toLowerCase().trim());
  availablePois.sort((a, b) => {
    // 1. User-selected attractions ALWAYS take highest priority
    const aSel = matchesSelectedName(a) ? 1 : 0;
    const bSel = matchesSelectedName(b) ? 1 : 0;
    if (aSel !== bSel) return bSel - aSel;

    // 2. Non-external spots stay ahead of external major hubs
    const aExt = a.isExternalMajorHub ? 1 : 0;
    const bExt = b.isExternalMajorHub ? 1 : 0;
    if (aExt !== bExt) return aExt - bExt;

    // 3. Local spots first, nearby excursions on later days
    const aNear = a.isNearbyExcursion ? 1 : 0;
    const bNear = b.isNearbyExcursion ? 1 : 0;
    if (aNear !== bNear) return aNear - bNear;

    // If both are nearby excursions, visit nearest worth-visiting spots first
    if (aNear === 1 && bNear === 1) {
      const aDist = a.roadDistanceFromHubKm ?? a.distanceFromHubKm ?? 999;
      const bDist = b.roadDistanceFromHubKm ?? b.distanceFromHubKm ?? 999;
      if (Math.abs(aDist - bDist) >= 5) return aDist - bDist;
    }

    // 4. Plan-specific weighting so all 3 plans offer distinct character
    if (planType === 'budgetSmart') {
      const aFree = !a.entryFeeUnknown && (a.entryFeeINR || 0) === 0 ? 1 : 0;
      const bFree = !b.entryFeeUnknown && (b.entryFeeINR || 0) === 0 ? 1 : 0;
      if (aFree !== bFree) return bFree - aFree;
    } else if (planType === 'comfortExperience') {
      const aScenic = /nature|natural|heritage|spiritual|lake|palace|beach|fort/i.test(a.category || '') ? 1 : 0;
      const bScenic = /nature|natural|heritage|spiritual|lake|palace|beach|fort/i.test(b.category || '') ? 1 : 0;
      if (aScenic !== bScenic) return bScenic - aScenic;
    }

    // 5. Interest match boost
    if (interestNorm.length > 0) {
      const aInt = interestNorm.some(int => (a.category || '').toLowerCase().includes(int) || (a.description || '').toLowerCase().includes(int)) ? 1 : 0;
      const bInt = interestNorm.some(int => (b.category || '').toLowerCase().includes(int) || (b.description || '').toLowerCase().includes(int)) ? 1 : 0;
      if (aInt !== bInt) return bInt - aInt;
    }

    return (b.score || 80) - (a.score || 80);
  });

  // 2C. Geographic Cluster Formation & Regional Circuit Selection (groups nearby sights per day and prevents cross-state zigzags)
  interface GeoCluster {
    id: string;
    label: string;
    center: { lat: number; lng: number };
    poiIds: Set<string>;
    score: number;
  }
  const destLower = destination.canonicalName.toLowerCase().trim();
  const clusters: GeoCluster[] = [];
  const clusterRadiusKm = request.isRegionalArea ? 42 : 24;

  for (const poi of availablePois) {
    const rawCity = (poi.city || '').trim();
    const hasSpecificCity = rawCity.length >= 2 && rawCity.toLowerCase() !== destLower && rawCity.toLowerCase() !== (destination.adminArea || '').toLowerCase();
    let matchedCluster = clusters.find(
      (c) =>
        (hasSpecificCity && c.label.toLowerCase() === rawCity.toLowerCase()) ||
        calculateDistanceMeters(c.center.lat, c.center.lng, poi.coordinates.lat, poi.coordinates.lng) / 1000 <= clusterRadiusKm
    );
    if (!matchedCluster) {
      matchedCluster = {
        id: `cluster-${clusters.length + 1}`,
        label: hasSpecificCity ? rawCity : (poi.city || destination.canonicalName),
        center: { ...poi.coordinates },
        poiIds: new Set<string>(),
        score: 0,
      };
      clusters.push(matchedCluster);
    }
    matchedCluster.poiIds.add(poi.id);
  }

  for (const cl of clusters) {
    const members = availablePois.filter((p) => cl.poiIds.has(p.id));
    // Re-anchor cluster label to majority non-macro city so one outlier stop doesn't misname the hub
    const cityCounts = new Map<string, { label: string; count: number }>();
    for (const m of members) {
      const mc = (m.city || '').trim();
      if (mc.length >= 2 && mc.toLowerCase() !== destLower && mc.toLowerCase() !== (destination.adminArea || '').toLowerCase()) {
        const key = mc.toLowerCase();
        const prev = cityCounts.get(key);
        cityCounts.set(key, { label: prev?.label || mc, count: (prev?.count || 0) + 1 });
      }
    }
    if (cityCounts.size > 0) {
      const topCity = Array.from(cityCounts.values()).sort((a, b) => b.count - a.count)[0];
      if (topCity?.label) cl.label = topCity.label;
    }
    const userSelInCluster = members.filter((p) => matchesSelectedName(p)).length;
    const topAvg =
      members
        .slice(0, 5)
        .reduce((acc, p) => acc + ((p as any).weightedScore || p.score || 75), 0) /
      Math.max(1, Math.min(5, members.length));
    const uniqueCats = new Set(members.map((p) => ((p as any).touristCategory || p.category || '').toLowerCase())).size;
    cl.score = Math.round(topAvg + userSelInCluster * 25 + uniqueCats * 4 + Math.min(12, members.length * 1.5));
  }

  const maxSpreadKm = availablePois.reduce((maxD, p) => {
    const d = calculateDistanceMeters(destination.coordinates.lat, destination.coordinates.lng, p.coordinates.lat, p.coordinates.lng) / 1000;
    return Math.max(maxD, d);
  }, 0);
  const isBroadMacroRegion = Boolean(request.isRegionalArea) || (clusters.length >= 2 && maxSpreadKm >= 85);

  const dayClusterMap = new Map<number, GeoCluster>();
  let regionalCircuitNotice: string | undefined;

  if (isBroadMacroRegion && clusters.length > 0) {
    const sortedClusters = [...clusters].sort((a, b) => b.score - a.score);
    const maxClustersForDuration =
      totalDays <= 2 ? 1 : totalDays <= 4 ? 2 : totalDays <= 6 ? 3 : Math.min(4, sortedClusters.length);
    const selectedCircuit: GeoCluster[] = [sortedClusters[0]];
    const remainingClusters = sortedClusters.slice(1);

    while (selectedCircuit.length < maxClustersForDuration && remainingClusters.length > 0) {
      const last = selectedCircuit[selectedCircuit.length - 1];
      remainingClusters.sort((a, b) => {
        const dA = calculateDistanceMeters(last.center.lat, last.center.lng, a.center.lat, a.center.lng) / 1000;
        const dB = calculateDistanceMeters(last.center.lat, last.center.lng, b.center.lat, b.center.lng) / 1000;
        return (b.score - dB * 0.28) - (a.score - dA * 0.28);
      });
      selectedCircuit.push(remainingClusters.shift()!);
    }

    // Assign consecutive days to each selected cluster proportionally to cluster depth
    const totalWeights = selectedCircuit.reduce((s, c) => s + Math.min(3, Math.max(1, Math.ceil(c.poiIds.size / 4))), 0);
    let assignedDay = 1;
    selectedCircuit.forEach((cl, idx) => {
      const daysRemaining = totalDays - assignedDay + 1;
      const clustersLeft = selectedCircuit.length - idx;
      const share =
        clustersLeft === 1
          ? daysRemaining
          : Math.max(1, Math.min(daysRemaining - (clustersLeft - 1), Math.round((Math.min(3, Math.max(1, Math.ceil(cl.poiIds.size / 4))) / totalWeights) * totalDays)));
      for (let k = 0; k < share && assignedDay <= totalDays; k++) {
        dayClusterMap.set(assignedDay++, cl);
      }
    });

    if (clusters.length > selectedCircuit.length) {
      const chosenNames = selectedCircuit.map((c) => c.label).join(', ');
      const otherNames = remainingClusters.slice(0, 4).map((c) => c.label).join(', ');
      regionalCircuitNotice = `Focused ${totalDays}-day ${destination.canonicalName} route on ${selectedCircuit.length} connected cluster(s): ${chosenNames} (ranked by attraction quality and road travel feasibility).${
        otherNames ? ` Additional regions (${otherNames}) remain available in Explore More Places.` : ''
      }`;
    }
  }

  let curDate = new Date(request.startDate);

  // If proposedDayHints reference verified stopIds, prioritize them
  const hintsByDay = new Map<number, ProposedDayHints>();
  for (const hint of dayHints) {
    if (hint.dayNumber >= 1 && hint.dayNumber <= totalDays) {
      hintsByDay.set(hint.dayNumber, hint);
    }
  }

  for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
    const dateStr = curDate.toISOString().split('T')[0];
    const hint = hintsByDay.get(dayNum);
    const dayPois: Poi[] = [];

    const remainingDays = totalDays - dayNum;
    const unallocatedCount = availablePois.filter(p => !allocatedIds.has(p.id)).length;
    // Distribute stops evenly across remaining days so later days are never starved into 1-stop tails
    const balancedToday = Math.ceil(unallocatedCount / (remainingDays + 1));
    const targetStopsToday =
      unallocatedCount <= maxStopsPerDay * (remainingDays + 1)
        ? Math.max(1, Math.min(maxStopsPerDay, balancedToday))
        : Math.max(1, Math.min(maxStopsPerDay, unallocatedCount > remainingDays ? unallocatedCount - remainingDays : 1));

    // 1. Check if Gemini suggested verified stop IDs for today
    if (hint?.stopIds && Array.isArray(hint.stopIds)) {
      for (const rawStopId of hint.stopIds) {
        const stopId = typeof rawStopId === 'string' ? rawStopId.trim() : '';
        if (!stopId) continue;
        const found = availablePois.find(p =>
          !allocatedIds.has(p.id) &&
          (p.id === stopId ||
            (p.id && (p.id.endsWith(stopId) || stopId.endsWith(p.id))) ||
            (p.name && p.name.toLowerCase() === stopId.toLowerCase()))
        );
        if (found && dayPois.length < targetStopsToday) {
          dayPois.push(found);
          allocatedIds.add(found.id);
        }
      }
    }

    // 2. Filter remaining available POIs for today based on operating calendar & seasonal/monsoon availability
    const openCandidates = availablePois.filter(p => {
      if (allocatedIds.has(p.id)) return false;
      const op = checkOperatingSchedule(p.name, curDate);
      if (!op.isOpen) return false;
      if (p.openingHours?.toLowerCase().includes('closed on') &&
          p.openingHours.toLowerCase().includes(curDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase())) {
        return false;
      }
      const avail = evaluatePoiAvailability(p, curDate);
      if (avail.status === 'temporarily_closed' || avail.status === 'not_suitable') return false;
      return true;
    });

    // 2b. Prioritize user-selected attractions from Step 3 (clustered geographically for today's zone)
    if (selNorm.length > 0 && dayPois.length < targetStopsToday) {
      const matchingSelected = openCandidates.filter(
        cand => !allocatedIds.has(cand.id) && matchesSelectedName(cand)
      );
      if (matchingSelected.length > 0) {
        if (dayPois.length === 0) {
          // On Day 1 prefer near center & non-external; on Day 2+ prefer next distinct high-scoring zone
          matchingSelected.sort((a, b) => {
            const aExt = a.isExternalMajorHub ? 1 : 0;
            const bExt = b.isExternalMajorHub ? 1 : 0;
            if (aExt !== bExt) return aExt - bExt;
            const da = calculateDistanceMeters(destination.coordinates.lat, destination.coordinates.lng, a.coordinates.lat, a.coordinates.lng);
            const db = calculateDistanceMeters(destination.coordinates.lat, destination.coordinates.lng, b.coordinates.lat, b.coordinates.lng);
            return dayNum === 1 ? da - db : (b.score || 80) - (a.score || 80);
          });
          const anchorPick = matchingSelected[0];
          dayPois.push(anchorPick);
          allocatedIds.add(anchorPick.id);
        }
        const dayAnchor = dayPois[0];
        const nearbySelected = matchingSelected
          .filter(c => !allocatedIds.has(c.id))
          .map(c => ({
            poi: c,
            distKm: calculateDistanceMeters(dayAnchor.coordinates.lat, dayAnchor.coordinates.lng, c.coordinates.lat, c.coordinates.lng) / 1000
          }))
          .filter(item => item.distKm <= 38)
          .sort((a, b) => a.distKm - b.distKm);

        for (const item of nearbySelected) {
          if (dayPois.length >= targetStopsToday) break;
          dayPois.push(item.poi);
          allocatedIds.add(item.poi.id);
        }
      }
    }

    // 3. Time-Budget Fill Loop (respecting wakeTime/returnTime, geo clusters & category variety)
    const defaultStart = planType === 'comfortExperience' || pace === 'relaxed' ? 9.5 : pace === 'packed' || planType === 'budgetSmart' ? 8.5 : 9.0;
    const dayStartHour = parseTimeToDecimalHour((request as any).wakeTime, defaultStart);
    const dayReturnHour = parseTimeToDecimalHour((request as any).returnTime, 20.5);
    const maxWindowHours = Math.max(4.5, dayReturnHour - dayStartHour);
    const dayBudgetHours = Math.min(
      maxWindowHours,
      planType === 'comfortExperience' || pace === 'relaxed'
        ? 6.5
        : planType === 'budgetSmart' || pace === 'packed'
        ? 10.5
        : 9.0
    );
    const maxSafetyCap = planType === 'comfortExperience' || pace === 'relaxed' ? 4 : hasSeniorsOrLowMobility ? 4 : 7;

    let accumulatedHours = 0;
    for (const existing of dayPois) {
      accumulatedHours += Math.max(0.75, Math.min(3.0, (existing.estimatedDurationMinutes || 90) / 60)) + 0.35;
    }

    const firstDayStops = days[0]?.activities || [];
    const prevCenter =
      firstDayStops.length > 0
        ? {
            lat: firstDayStops.reduce((s, a) => s + a.coordinates.lat, 0) / firstDayStops.length,
            lng: firstDayStops.reduce((s, a) => s + a.coordinates.lng, 0) / firstDayStops.length,
          }
        : undefined;

    const dayCluster = dayClusterMap.get(dayNum);

    if (dayPois.length === 0 && openCandidates.length > 0) {
      if (dayCluster) {
        const clusterCandidates = openCandidates.filter((c) => dayCluster.poiIds.has(c.id));
        const pool = clusterCandidates.length > 0 ? clusterCandidates : openCandidates;
        pool.sort((a, b) => {
          const dA = calculateDistanceMeters(dayCluster.center.lat, dayCluster.center.lng, a.coordinates.lat, a.coordinates.lng) / 1000;
          const dB = calculateDistanceMeters(dayCluster.center.lat, dayCluster.center.lng, b.coordinates.lat, b.coordinates.lng) / 1000;
          return ((b.score || 80) - dB * 0.4) - ((a.score || 80) - dA * 0.4);
        });
        const seed = pool[0];
        dayPois.push(seed);
        allocatedIds.add(seed.id);
        accumulatedHours += Math.max(0.75, Math.min(3.0, (seed.estimatedDurationMinutes || 90) / 60));
      } else if (dayNum === 1) {
        openCandidates.sort((a, b) => {
          const dA = calculateDistanceMeters(destination.coordinates.lat, destination.coordinates.lng, a.coordinates.lat, a.coordinates.lng) / 1000;
          const dB = calculateDistanceMeters(destination.coordinates.lat, destination.coordinates.lng, b.coordinates.lat, b.coordinates.lng) / 1000;
          const coreA = dA <= 18 ? 0 : 1;
          const coreB = dB <= 18 ? 0 : 1;
          if (coreA !== coreB) return coreA - coreB;
          const wA = (a as any).weightedScore ?? a.score ?? 75;
          const wB = (b as any).weightedScore ?? b.score ?? 75;
          return wB - wA || dA - dB;
        });
        const seed = openCandidates[0];
        dayPois.push(seed);
        allocatedIds.add(seed.id);
        accumulatedHours += Math.max(0.75, Math.min(3.0, (seed.estimatedDurationMinutes || 90) / 60));
      } else {
        // Prefer distinct geographic sector / zone for Day 2+ after Day 1 core center
        openCandidates.sort((a, b) => {
          const scoreDiff = (b.score || 0) - (a.score || 0);
          if (prevCenter && Math.abs(scoreDiff) < 15) {
            const distFromDay1A = calculateDistanceMeters(prevCenter.lat, prevCenter.lng, a.coordinates.lat, a.coordinates.lng);
            const distFromDay1B = calculateDistanceMeters(prevCenter.lat, prevCenter.lng, b.coordinates.lat, b.coordinates.lng);
            return (b.score || 0) + Math.min(8, distFromDay1B / 1500) - ((a.score || 0) + Math.min(8, distFromDay1A / 1500));
          }
          return scoreDiff;
        });
        const seed = openCandidates[0];
        dayPois.push(seed);
        allocatedIds.add(seed.id);
        accumulatedHours += Math.max(0.75, Math.min(3.0, (seed.estimatedDurationMinutes || 90) / 60));
      }
    }

    const seedSector = dayPois[0]
      ? getBearingSector(destination.coordinates, dayPois[0].coordinates)
      : 0;

    while (dayPois.length < maxSafetyCap && accumulatedHours < dayBudgetHours) {
      // Reserve minimum unallocated stops per remaining day so no later day repeats stops
      const remainingUnallocated = openCandidates.filter(p => !allocatedIds.has(p.id));
      if (remainingUnallocated.length === 0) break;
      const minPerRemainingDay = unallocatedCount >= (remainingDays + 1) * 2 ? 2 : 1;
      if (remainingDays > 0 && remainingUnallocated.length <= remainingDays * minPerRemainingDay && dayPois.length >= 1) {
        break;
      }

      const lastAdded = dayPois[dayPois.length - 1];
      const existingCategoryCounts = new Map<string, number>();
      for (const dp of dayPois) {
        const key = ((dp as any).touristCategory || dp.category || 'sightseeing').toLowerCase();
        existingCategoryCounts.set(key, (existingCategoryCounts.get(key) || 0) + 1);
      }

      remainingUnallocated.sort((a, b) => {
        const distA = calculateDistanceMeters(lastAdded.coordinates.lat, lastAdded.coordinates.lng, a.coordinates.lat, a.coordinates.lng);
        const distB = calculateDistanceMeters(lastAdded.coordinates.lat, lastAdded.coordinates.lng, b.coordinates.lat, b.coordinates.lng);

        // Strong geographic cluster cohesion when touring broad macro-regions so a day never jumps 200 km across state
        const clusterPenaltyA = isBroadMacroRegion && distA > 48000 && (!dayCluster || !dayCluster.poiIds.has(a.id)) ? 95000 : 0;
        const clusterPenaltyB = isBroadMacroRegion && distB > 48000 && (!dayCluster || !dayCluster.poiIds.has(b.id)) ? 95000 : 0;

        const secPenaltyA = dayNum > 1 && distA > 8000 && getBearingSector(destination.coordinates, a.coordinates) !== seedSector ? 12000 : 0;
        const secPenaltyB = dayNum > 1 && distB > 8000 && getBearingSector(destination.coordinates, b.coordinates) !== seedSector ? 12000 : 0;

        // Avoid scheduling >2 identical categories on the same day unless alternatives exhausted
        const catA = ((a as any).touristCategory || a.category || 'sightseeing').toLowerCase();
        const catB = ((b as any).touristCategory || b.category || 'sightseeing').toLowerCase();
        const countA = existingCategoryCounts.get(catA) || 0;
        const countB = existingCategoryCounts.get(catB) || 0;
        const varietyPenaltyA = countA >= 2 ? 7500 : countA === 1 ? 1500 : 0;
        const varietyPenaltyB = countB >= 2 ? 7500 : countB === 1 ? 1500 : 0;

        const userSelBonusA = matchesSelectedName(a) ? -9000 : 0;
        const userSelBonusB = matchesSelectedName(b) ? -9000 : 0;
        const extPenaltyA = a.isExternalMajorHub ? 35000 : 0;
        const extPenaltyB = b.isExternalMajorHub ? 35000 : 0;
        // Weight verified prominence & iconic score in distance-equivalent meters so famous spots outrank obscure street markers
        const wA = Math.min(110, (a as any).weightedScore ?? a.score ?? 72);
        const wB = Math.min(110, (b as any).weightedScore ?? b.score ?? 72);
        const qualPenaltyA = (110 - wA) * 320;
        const qualPenaltyB = (110 - wB) * 320;

        return (distA + clusterPenaltyA + secPenaltyA + varietyPenaltyA + userSelBonusA + extPenaltyA + qualPenaltyA) -
               (distB + clusterPenaltyB + secPenaltyB + varietyPenaltyB + userSelBonusB + extPenaltyB + qualPenaltyB);
      });

      // Avoid hopping across >75 km inside a single sightseeing day when broad region already has stops today
      const candidatePick = remainingUnallocated[0];
      const hopCheckKm = calculateDistanceMeters(lastAdded.coordinates.lat, lastAdded.coordinates.lng, candidatePick.coordinates.lat, candidatePick.coordinates.lng) / 1000;
      if (isBroadMacroRegion && dayPois.length >= 1 && hopCheckKm > 75) {
        break;
      }

      const nextClosest = remainingUnallocated[0];
      const hopMeters = calculateDistanceMeters(
        lastAdded.coordinates.lat,
        lastAdded.coordinates.lng,
        nextClosest.coordinates.lat,
        nextClosest.coordinates.lng
      );
      const speedKmH = request.transportPreference === 'cab' || request.transportPreference === 'rental' ? 32 : 24;
      const estTransitHours = Math.max(0.2, Math.min(2.5, (hopMeters / 1000) / speedKmH));
      const visitHours = Math.max(0.75, Math.min(3.0, (nextClosest.estimatedDurationMinutes || 90) / 60));

      // Respect daily time budget + lunch buffer (~1.0h once midday passed)
      const lunchAddon = dayPois.length === 2 ? 1.0 : 0;
      if (accumulatedHours + estTransitHours + visitHours + lunchAddon > dayBudgetHours && dayPois.length >= 2) {
        break;
      }
      if (dayStartHour + accumulatedHours + estTransitHours > dayReturnHour && dayPois.length >= 2) {
        break;
      }

      dayPois.push(nextClosest);
      allocatedIds.add(nextClosest.id);
      accumulatedHours += estTransitHours + visitHours + lunchAddon;
    }

    // 3b. Never clone an already-scheduled stop just to pad days; only assign genuinely unallocated spots
    if (dayPois.length === 0 && availablePois.length > 0) {
      const unallocatedAny = availablePois.find(p => !allocatedIds.has(p.id));
      if (unallocatedAny) {
        dayPois.push(unallocatedAny);
        allocatedIds.add(unallocatedAny.id);
      }
    }

    // 4. Optimize stop sequence with 2-opt resequencing & time-of-day orientation (sunrise first, sunset last)
    const orderedPois = orientRouteForTimeOfDay(twoOptResequence(dayPois, destination.coordinates));

    // 5. Calculate daylight bounds from SunCalc
    const sunTimes = SunCalc.getTimes(curDate, destination.coordinates.lat, destination.coordinates.lng);
    const sunsetDate = sunTimes.sunset;
    const sunsetValid = Boolean(sunsetDate && !isNaN(sunsetDate.getTime()));
    const sunsetHour = sunsetValid && sunsetDate ? sunsetDate.getHours() : 18;
    const sunsetMinute = sunsetValid && sunsetDate ? sunsetDate.getMinutes() : 15;
    const sunsetDecimal = sunsetHour + sunsetMinute / 60;
    const sunsetStr = formatDecimalHour(sunsetDecimal);

    // Compute all inter-stop transit legs concurrently
    const legTransits = await Promise.all(
      orderedPois.slice(0, -1).map((poi, idx) => {
        const nextPoi = orderedPois[idx + 1];
        return calculateLegDistanceAndDuration(
          poi.coordinates.lat,
          poi.coordinates.lng,
          nextPoi.coordinates.lat,
          nextPoi.coordinates.lng,
          destination.archetype
        );
      })
    );

    // 6. Build Activities with realistic timings, transit, hub-excursion departure window, and daylight bounds
    const activities: Activity[] = [];
    let dayCost = 0;

    const firstIsExcursion = orderedPois[0]?.isNearbyExcursion || (orderedPois[0]?.distanceFromHubKm ?? 0) > 15;
    let currentHour = firstIsExcursion ? Math.max(dayStartHour, 10.0) : dayStartHour;

    for (let pIdx = 0; pIdx < orderedPois.length; pIdx++) {
      const poi = orderedPois[pIdx];

      // Insert lunch window between 12:15 and 13:30
      if (currentHour >= 12.25 && currentHour < 13.5 && pIdx > 0) {
        currentHour = 13.75; // Lunch break consumed
      }

      const startMinutesTotal = Math.round(currentHour * 60);
      const startH = Math.floor(startMinutesTotal / 60);
      const durationHours = Math.max(0.75, Math.min(3.5, (poi.estimatedDurationMinutes || 105) / 60));
      const endDecimal = Math.min(21.5, currentHour + durationHours);

      const timeSlot: 'morning' | 'afternoon' | 'evening' =
        startH < 12 ? 'morning' : startH < 17 ? 'afternoon' : 'evening';

      const startTimeStr = formatDecimalHour(currentHour);
      const endTimeStr = formatDecimalHour(endDecimal);

      const transitInfo = legTransits[pIdx];

      const opCheck = checkOperatingSchedule(poi.name, curDate);
      const openingHoursVerified = Boolean(
        poi.openingHours &&
        !(poi as any).estimatedFields?.includes('openingHours') &&
        (poi as any).openingHoursVerified !== false
      );
      const entryFeeUnknown =
        poi.entryFeeINR === undefined ||
        Boolean((poi as any).estimatedFields?.includes('entryFeeINR')) ||
        Boolean((poi as any).entryFeeUnknown);

      const cost = entryFeeUnknown ? 0 : (poi.entryFeeINR ?? 0);
      dayCost += cost;
      const { whyVisit, importance } = buildPurposeAndImportance(poi, destination.canonicalName);

      const isEveningFriendly = getPreferredSlotWeight(poi) === 1;
      const endsPastSunset = endDecimal > sunsetDecimal + 0.25 && !isEveningFriendly;
      const baseTip = poi.tips?.[0] || buildPlaceSpecificTip(poi, destination.canonicalName);
      let smartTip = baseTip;
      const prevActTitle = pIdx > 0 ? orderedPois[pIdx - 1]?.name : undefined;
      const dayHubBase =
        pIdx > 0 && prevActTitle
          ? prevActTitle
          : (poi.city && poi.city.toLowerCase() !== destination.canonicalName.toLowerCase()
              ? `${poi.city} base stay`
              : request.isRegionalArea
              ? `${poi.city || 'your regional'} base stay`
              : `${destination.canonicalName} stay`);
      if (pIdx === 0 && firstIsExcursion && poi.distanceFromHubKm) {
        const legKmLabel = poi.roadDistanceFromHubKm || poi.distanceFromHubKm;
        smartTip = request.isRegionalArea && poi.city
          ? `Start early from your ${poi.city} base (~${legKmLabel} km along today's corridor) to arrive by ${startTimeStr}.`
          : `Depart from ${dayHubBase} early (~${legKmLabel} km route) to reach comfortably by ${startTimeStr}.`;
      } else if (endsPastSunset) {
        smartTip = `Local sunset is around ${sunsetStr} — plan entry early so outdoor portions wrap up in daylight.`;
      }

      const separateTicketNote = extractSeparateTicketNote(poi, opCheck.bookingNote);
      const alternatives = buildPlaceSpecificAlternatives(poi, destination.canonicalName);
      const availEval = evaluatePoiAvailability(poi, curDate);
      const { googleMapsUrl, googleDirectionsUrl } = buildServerGoogleMapsUrls({
        name: poi.name,
        address: poi.address,
        city: poi.city || destination.canonicalName,
        state: poi.state || destination.adminArea,
        country: poi.country || destination.country,
        lat: poi.coordinates.lat,
        lng: poi.coordinates.lng,
      });

      activities.push({
        id: `act-${destination.canonicalName.toLowerCase().replace(/[^a-z0-9]/g, '')}-d${dayNum}-${pIdx + 1}`,
        timeSlot,
        startTime: startTimeStr,
        endTime: endTimeStr,
        title: poi.name,
        description: poi.description,
        whyVisit,
        importance,
        isNearbyExcursion: poi.isNearbyExcursion,
        distanceFromHubKm: poi.distanceFromHubKm,
        locationName: poi.name,
        address: poi.address,
        city: poi.city || destination.canonicalName,
        state: poi.state || destination.adminArea,
        country: poi.country || destination.country,
        accessibility: poi.accessibility,
        wikipediaUrl: poi.wikipediaUrl,
        wikidataId: poi.crossRefs?.wikidataQid,
        officialWebsite: poi.officialWebsite,
        googleMapsUrl: poi.googleMapsUrl || googleMapsUrl,
        googleDirectionsUrl: poi.googleDirectionsUrl || googleDirectionsUrl,
        coordinates: poi.coordinates,
        duration: `${durationHours.toFixed(1)} hours`,
        estimatedCost: cost,
        category: poi.category.includes('temple') || poi.category.includes('worship') || poi.category.includes('spiritual')
          ? 'spiritual'
          : poi.category.includes('cultur') || poi.category.includes('folk') || poi.category.includes('museum')
          ? 'cultural'
          : poi.category.includes('advent') || poi.category.includes('trek')
          ? 'adventure'
          : 'sightseeing',
        travelTimeToNext: transitInfo ? `${transitInfo.durationMinutes} mins` : undefined,
        travelDistanceToNext: transitInfo ? `${transitInfo.distanceKm} km (${transitInfo.mode})` : undefined,
        isMustSee: poi.isMustSee || (poi.score ? poi.score >= 90 : false),
        openingHours: openingHoursVerified ? poi.openingHours : undefined,
        openingHoursVerified,
        entryFee: entryFeeUnknown ? undefined : cost,
        entryFeeUnknown,
        separateTicketNote,
        alternatives,
        touristRelevanceScore: (poi as any).touristRelevanceScore ?? poi.score,
        touristCategory: (poi as any).touristCategory ?? poi.category,
        selectionSource: poi.selectionSource || (matchesSelectedName(poi) ? 'user_selected' : 'ai_recommended'),
        isUserSelected: matchesSelectedName(poi),
        availabilityStatus: poi.availabilityStatus || availEval.status,
        availabilityNote: poi.availabilityNote || availEval.note,
        roadDistanceFromHubKm: poi.roadDistanceFromHubKm,
        roadDurationFromHubMinutes: poi.roadDurationFromHubMinutes,
        tips: smartTip,
        image: (poi as any).image,
        imageAttribution: (poi as any).imageAttribution,
        provenance: poi.provenance || {
          source: 'geoapify',
          verified: true,
          confidence: 0.95,
          retrievedAt: new Date().toISOString()
        },
        transitToNext: transitInfo ? {
          mode: transitInfo.mode as any,
          distanceKm: transitInfo.distanceKm,
          durationMinutes: transitInfo.durationMinutes
        } : undefined
      });

      const transitBufferHours = (transitInfo?.durationMinutes || 20) / 60;
      currentHour += durationHours + transitBufferHours;
    }

    // 7 & 8. Parallelize Meals & Stay Resolution for this day
    const [verifiedMeals, stayResult] = await Promise.all([
      verifyMealsForDay({
        dayNumber: dayNum,
        activities,
        destination,
        proposedMeals: hint?.meals,
        dietaryPreference: request.dietaryPreference,
        language: request.language
      }),
      resolveStayForDay({
        dayNumber: dayNum,
        activities,
        destination,
        budgetTier: request.budgetTier,
        language: request.language,
        proposedStayArea: hint?.stayAreaSuggestion
      })
    ]);

    const mealRecs = {
      breakfast: verifiedMeals.breakfast,
      lunch: verifiedMeals.lunch,
      dinner: verifiedMeals.dinner
    };

    // 9. Hotel Transit Legs: Base stay -> Stop 1, Stop N -> Base stay
    let hotelTransitLegs: DayPlan['hotelTransitLegs'];
    if (orderedPois.length > 0) {
      const stayCoords = (stayResult.verifiedHotels && stayResult.verifiedHotels.length > 0)
        ? stayResult.verifiedHotels[0].coordinates
        : (stayResult.centroid || destination.coordinates);
      const stayName = (stayResult.verifiedHotels && stayResult.verifiedHotels.length > 0)
        ? stayResult.verifiedHotels[0].name
        : (stayResult.hotelAreaSuggestion || `Hotel in ${destination.canonicalName}`);

      const firstPoi = orderedPois[0];
      const lastPoi = orderedPois[orderedPois.length - 1];

      const [toFirstLeg, fromLastLeg] = await Promise.all([
        calculateLegDistanceAndDuration(stayCoords.lat, stayCoords.lng, firstPoi.coordinates.lat, firstPoi.coordinates.lng, destination.archetype),
        calculateLegDistanceAndDuration(lastPoi.coordinates.lat, lastPoi.coordinates.lng, stayCoords.lat, stayCoords.lng, destination.archetype)
      ]);

      hotelTransitLegs = {
        toFirstStop: {
          mode: toFirstLeg.mode,
          distanceKm: toFirstLeg.distanceKm,
          durationMinutes: toFirstLeg.durationMinutes,
          from: stayName,
          to: firstPoi.name
        },
        fromLastStop: {
          mode: fromLastLeg.mode,
          distanceKm: fromLastLeg.distanceKm,
          durationMinutes: fromLastLeg.durationMinutes,
          from: lastPoi.name,
          to: stayName
        }
      };
    }

    const mealCostSum = (hint?.meals?.breakfast?.estimatedCost || 250) +
                        (hint?.meals?.lunch?.estimatedCost || 450) +
                        (hint?.meals?.dinner?.estimatedCost || 600);

    const isExcursionDay = orderedPois.length > 0 && orderedPois.every(p => p.isNearbyExcursion);
    const dayHubLabel =
      (dayCluster?.label && dayCluster.label.toLowerCase() !== destination.canonicalName.toLowerCase()
        ? dayCluster.label
        : orderedPois.find((p) => p.city && p.city.toLowerCase() !== destination.canonicalName.toLowerCase())?.city) ||
      destination.canonicalName;
    const stopTextLower = orderedPois.map((p) => `${p.name} ${p.city || ''} ${p.address || ''}`).join(' ').toLowerCase();
    const KNOWN_HUB_MENTIONS = ['bhopal', 'sanchi', 'bhimbetka', 'khajuraho', 'orchha', 'gwalior', 'ujjain', 'indore', 'jabalpur', 'pachmarhi', 'mandu', 'jaipur', 'udaipur', 'jodhpur', 'jaisalmer', 'mumbai', 'pune', 'matheran', 'alibag', 'lonavala', 'varanasi', 'agra', 'delhi', 'kochi', 'munnar', 'alleppey'];
    const REGIONAL_TERM_HUB_MAP: Array<{ term: RegExp; allowedHubs: RegExp }> = [
      { term: /\b(?:bundelkhand|chandela|chandelas)\b/i, allowedHubs: /\b(?:khajuraho|orchha|panna|chhatarpur|datia|tikamgarh|mahoba)\b/i },
      { term: /\b(?:baghelkhand|vindhya)\b/i, allowedHubs: /\b(?:rewa|bandhavgarh|satna|maihar|chitrakoot)\b/i },
      { term: /\b(?:malwa|paramara|holkar)\b/i, allowedHubs: /\b(?:indore|ujjain|mandu|dhar|maheshwar|omkareshwar|dewas)\b/i },
      { term: /\b(?:chambal|scindia|tomar)\b/i, allowedHubs: /\b(?:gwalior|morena|shivpuri|orchha)\b/i },
      { term: /\b(?:satpura|mahakoshal)\b/i, allowedHubs: /\b(?:pachmarhi|jabalpur|kanha|pench|bhedaghat|satpura)\b/i },
    ];
    const rawHintTheme = (hint?.theme || '').trim();
    const themeMentionsDifferentHub = rawHintTheme
      ? KNOWN_HUB_MENTIONS.some((h) => {
          const rx = new RegExp(`\\b${h}\\b`, 'i');
          return rx.test(rawHintTheme) && !rx.test(dayHubLabel) && !rx.test(stopTextLower);
        }) ||
        REGIONAL_TERM_HUB_MAP.some(
          ({ term, allowedHubs }) =>
            term.test(rawHintTheme) && !allowedHubs.test(dayHubLabel) && !allowedHubs.test(stopTextLower)
        )
      : false;
    const theme = (!themeMentionsDifferentHub && rawHintTheme) || (
      isExcursionDay && !request.isRegionalArea
        ? `Nearby Excursion: ${orderedPois[0].name}`
        : orderedPois.length > 0
        ? (dayHubLabel.toLowerCase() !== destination.canonicalName.toLowerCase()
            ? `${dayHubLabel}: ${orderedPois[0].name} & Surroundings`
            : `Highlights of ${orderedPois[0].name} & Surroundings`)
        : `Leisurely Discovery & Vicinity of ${dayHubLabel}`
    );
    const description = isExcursionDay && !request.isRegionalArea
      ? `Short scenic route from ${dayHubLabel} to explore ${orderedPois.map(p => p.name).join(', ')}.`
      : orderedPois.length > 0
      ? `Explore ${orderedPois.map(p => p.name).join(', ')} around ${dayHubLabel} with geographically grouped stops.`
      : `A relaxed pace day around ${dayHubLabel}; browse local markets or pick an extra from Explore More Places.`;

    days.push({
      dayNumber: dayNum,
      date: dateStr,
      theme,
      description,
      activities,
      mealRecommendations: mealRecs,
      hotelAreaSuggestion: stayResult.hotelAreaSuggestion,
      dayBudgetEstimate: dayCost + mealCostSum + 1500,
      destinationCity: dayHubLabel,
      hotelTransitLegs
    });

    curDate.setDate(curDate.getDate() + 1);
  }

  const startDateObj = new Date(request.startDate);
  const suggestedExtras = availablePois
    .filter(p => !allocatedIds.has(p.id))
    .map(p => {
      const avail = evaluatePoiAvailability(p, startDateObj);
      const userSel = matchesSelectedName(p);
      return {
        ...p,
        isUserSelected: userSel || undefined,
        selectionSource: p.selectionSource || (userSel ? 'user_selected' : 'ai_recommended'),
        availabilityStatus: p.availabilityStatus || avail.status,
        availabilityNote: p.availabilityNote || avail.note,
      } as Poi;
    })
    .sort((a, b) => {
      const aSel = a.isUserSelected ? 1 : 0;
      const bSel = b.isUserSelected ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      return (b.score || 70) - (a.score || 70);
    });

  let sparseDayNotice: string | undefined = regionalCircuitNotice;
  const policy = getSmallDestinationPolicy(destination.canonicalName, totalDays, verifiedPois.length);
  if (!sparseDayNotice && policy.explanation) {
    sparseDayNotice = policy.explanation;
  } else if (!sparseDayNotice && verifiedPois.length < totalDays) {
    sparseDayNotice = `Found ${verifiedPois.length} verified sights in ${destination.canonicalName}; filled the rest with a relaxing pace / nearby scenic excursion.`;
  }

  return { days, suggestedExtras, sparseDayNotice };
}
