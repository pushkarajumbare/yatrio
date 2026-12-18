import { Itinerary, DayPlan, Activity, PlanQuality, PlanQualityMetrics, Archetype } from '../types/index.js';
import { haversineKm } from '../services/placesService.js';
import { calculateDistanceMeters } from './entityResolver.js';
import { DESTINATIONS } from '../data/destinations.js';

export interface StopVerificationEvaluation {
  isVerified: boolean;
  isSingleSource: boolean;
  isSynthesized: boolean;
  isFallback: boolean;
  weight: number;
}

/**
 * Evaluates the provenance and verification status of an activity stop.
 * Verified: curated OR >=2 independent sources agreement (weight 1.0).
 * Single-source: unverified single provider (weight 0.6, caps confidence at 0.60).
 * Synthesized: estimated/synthetic (weight 0.2, caps confidence at 0.40).
 * Fallback/Fixture: fallback data used when live provider failed.
 */
export function evaluateStopVerification(act: Activity): StopVerificationEvaluation {
  const prov = act.provenance;
  const isAiEst = Boolean(act.isAiEstimated || prov?.estimated);
  const provSource = (prov?.source || '').toLowerCase();
  const notes = (prov?.notes || '').toLowerCase();
  const reason = (prov?.reason || '').toLowerCase();

  // 1. Synthesized / AI stop
  if (
    provSource === 'synthesized' ||
    provSource === 'ai' ||
    (isAiEst && !prov?.verified) ||
    notes.includes('synthetic') ||
    notes.includes('ai-generated') ||
    notes.includes('fictional')
  ) {
    return {
      isVerified: false,
      isSingleSource: false,
      isSynthesized: true,
      isFallback: false,
      weight: 0.2
    };
  }

  // 2. Fallback / Fixture stop
  if (
    provSource === 'fixture' ||
    notes.includes('fallback') ||
    reason.includes('fallback') ||
    notes.includes('approximate stop')
  ) {
    return {
      isVerified: false,
      isSingleSource: false,
      isSynthesized: false,
      isFallback: true,
      weight: 0.2
    };
  }

  // 3. Verified stop (Curated or cross-verified >=2 sources)
  if (provSource === 'curated' || prov?.verified === true) {
    return {
      isVerified: true,
      isSingleSource: false,
      isSynthesized: false,
      isFallback: false,
      weight: 1.0
    };
  }

  // 4. Single-source stop
  return {
    isVerified: false,
    isSingleSource: true,
    isSynthesized: false,
    isFallback: false,
    weight: 0.6
  };
}

/**
 * Filters out duplicate activities within a day:
 * - Matching attractionId or ID
 * - Coordinates within 100 meters
 */
export function deduplicateDayActivities(activities: Activity[]): Activity[] {
  const deduped: Activity[] = [];
  for (const act of activities || []) {
    if (!act.coordinates || isNaN(act.coordinates.lat) || isNaN(act.coordinates.lng)) continue;
    const isDuplicate = deduped.some(existing => {
      if (existing.id && act.id && existing.id === act.id) return true;
      if (existing.attractionId && act.attractionId && existing.attractionId === act.attractionId) return true;
      const distM = calculateDistanceMeters(
        existing.coordinates.lat,
        existing.coordinates.lng,
        act.coordinates.lat,
        act.coordinates.lng
      );
      return distM < 100;
    });
    if (!isDuplicate) {
      deduped.push(act);
    }
  }
  return deduped;
}

/**
 * Resolves base / hotel coordinates for a given day in the itinerary.
 */
export function getHotelCoordinates(
  day: DayPlan,
  itinerary: Itinerary
): { lat: number; lng: number } {
  // 1. Day hotel coordinates
  const dayHotel = (day as any).hotel || (day as any).hotelRecommendation;
  if (dayHotel?.coordinates && !isNaN(dayHotel.coordinates.lat) && !isNaN(dayHotel.coordinates.lng)) {
    return dayHotel.coordinates;
  }

  // 2. Itinerary hotel coordinates
  const itinHotel = (itinerary as any).hotel;
  if (itinHotel?.coordinates && !isNaN(itinHotel.coordinates.lat) && !isNaN(itinHotel.coordinates.lng)) {
    return itinHotel.coordinates;
  }

  // 3. Destination catalog center
  const destName = (day.destinationCity || itinerary.destination || '').toLowerCase();
  const matched = DESTINATIONS.find(d => 
    destName.includes(d.name.toLowerCase()) || 
    d.name.toLowerCase().includes(destName) || 
    destName.includes(d.id)
  );
  if (matched?.coordinates) {
    return matched.coordinates;
  }

  // 4. Itinerary destinationDetails / coordinates
  if (itinerary.destinationDetails?.coordinates) {
    return itinerary.destinationDetails.coordinates;
  }
  if ((itinerary as any).coordinates) {
    return (itinerary as any).coordinates;
  }

  // 5. First activity coordinates fallback
  const firstAct = day.activities?.find(a => a.coordinates && !isNaN(a.coordinates.lat));
  if (firstAct?.coordinates) {
    return firstAct.coordinates;
  }

  // Fallback default (central Pune / general)
  return { lat: 18.5204, lng: 73.8567 };
}

/**
 * Computes road distance and realistic transit duration for a single travel leg.
 * Uses routing data when available, or haversine fallback multiplied by road-factor 1.3.
 */
export function calculateLegDistance(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  transitToNext?: { mode?: string; distanceKm?: number; durationMinutes?: number }
): { distanceKm: number; durationMinutes: number; estimated: boolean } {
  // If real routing distance is present
  if (transitToNext?.distanceKm && transitToNext.distanceKm > 0) {
    const km = Math.round(transitToNext.distanceKm * 10) / 10;
    const mins = transitToNext.durationMinutes || Math.max(5, Math.round((km / 22) * 60) + 5);
    return { distanceKm: km, durationMinutes: mins, estimated: false };
  }

  // Haversine fallback with 1.3 road curvature factor
  const straightKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
  const ROAD_FACTOR = 1.3;
  const roadKm = Math.round(straightKm * ROAD_FACTOR * 10) / 10;

  // Realistic city transit duration (~22 km/h for motor, ~4.5 km/h for walking <1.5 km)
  let durationMinutes = 5;
  if (roadKm <= 1.5) {
    durationMinutes = Math.max(5, Math.round((roadKm / 4.5) * 60));
  } else {
    durationMinutes = Math.max(5, Math.round((roadKm / 22) * 60) + 5);
  }

  return {
    distanceKm: roadKm,
    durationMinutes,
    estimated: true
  };
}

/**
 * Comprehensive calculator for total distance, transit time, backtracking, and verification metrics.
 */
export function calculatePlanMetrics(
  itinerary: Itinerary,
  archetype?: Archetype,
  existingViolations: number = 0,
  existingWarnings: string[] = [],
  existingRepairs: string[] = []
): { quality: PlanQuality; metrics: PlanQualityMetrics; warnings: string[] } {
  let totalKm = 0;
  let totalMinutes = 0;
  let backtrackingKm = 0;

  const warnings = [...existingWarnings];
  const repairs = [...existingRepairs];

  // 1. Process each day's travel (including hotel legs and deduplication)
  for (const day of itinerary.days || []) {
    const rawActs = day.activities || [];
    const acts = deduplicateDayActivities(rawActs);

    if (acts.length === 0) continue;

    const hotelCoord = getHotelCoordinates(day, itinerary);

    // Leg 1: Hotel -> First stop of the day
    const firstStop = acts[0];
    const leg1 = calculateLegDistance(hotelCoord, firstStop.coordinates);
    totalKm += leg1.distanceKm;
    totalMinutes += leg1.durationMinutes;

    // Intra-day legs: Stop i -> Stop i + 1
    for (let i = 0; i < acts.length - 1; i++) {
      const a1 = acts[i];
      const a2 = acts[i + 1];
      const leg = calculateLegDistance(a1.coordinates, a2.coordinates, a1.transitToNext);
      totalKm += leg.distanceKm;
      totalMinutes += leg.durationMinutes;

      // Backtracking check
      if (i < acts.length - 2) {
        const a3 = acts[i + 2];
        const dist1to3 = haversineKm(a1.coordinates.lat, a1.coordinates.lng, a3.coordinates.lat, a3.coordinates.lng);
        const dist2to3 = haversineKm(a2.coordinates.lat, a2.coordinates.lng, a3.coordinates.lat, a3.coordinates.lng);
        if (dist1to3 < dist2to3 * 0.7 && dist2to3 > 3) {
          backtrackingKm += Math.round((dist2to3 - dist1to3) * 10) / 10;
        }
      }
    }

    // Final Leg: Last stop of the day -> Hotel
    const lastStop = acts[acts.length - 1];
    const legLast = calculateLegDistance(lastStop.coordinates, hotelCoord);
    totalKm += legLast.distanceKm;
    totalMinutes += legLast.durationMinutes;
  }

  // 2. Evaluate POI Verification Status across all days
  const allActivities = (itinerary.days || []).flatMap(d => d.activities || []);
  const validStops = allActivities.filter(a => a && a.locationName);
  const totalStops = validStops.length;

  let verifiedStopsCount = 0;
  let singleSourceCount = 0;
  let synthesizedCount = 0;
  let fallbackCount = 0;
  let weightedSum = 0;

  for (const act of validStops) {
    const evalResult = evaluateStopVerification(act);
    weightedSum += evalResult.weight;

    if (evalResult.isVerified) verifiedStopsCount++;
    if (evalResult.isSingleSource) singleSourceCount++;
    if (evalResult.isSynthesized) synthesizedCount++;
    if (evalResult.isFallback) fallbackCount++;
  }

  const hasFallback = fallbackCount > 0 || Boolean(itinerary.generation?.usedFallback);
  if (totalStops === 0) warnings.push('No verified stops are available; choose nearby destinations or try again after place data is available.');
  if (hasFallback && !warnings.some(w => w.includes('fallback') || w.includes('temporarily limited'))) {
    warnings.push('Nearby-place data temporarily limited; plan contains approximate or fallback stops.');
  }

  const verifiedStopPct = totalStops > 0 ? Math.round((verifiedStopsCount / totalStops) * 100) : 0;
  const weightedShare = totalStops > 0 ? (weightedSum / totalStops) : 0;
  const mustSeeCoverage = Math.min(100, Math.round(weightedShare * 100));

  // 3. Compute Base Score & Apply Deductions
  let score = Math.round(weightedShare * 100);
  score -= existingViolations * 25;
  score -= existingWarnings.length * 5;

  if (backtrackingKm > 5) {
    score -= Math.min(15, Math.round(backtrackingKm));
  }

  if (hasFallback) {
    score -= 20; // Fallback data penalty
  }

  // 4. Strict Verification Caps
  // Single-source stops cap confidence at 0.60 (60)
  if (singleSourceCount > 0) {
    score = Math.min(score, 60);
  }

  // Synthesized stops count 0.2 and cap confidence at <= 40 (or 20 if all synthesized)
  if (synthesizedCount > 0) {
    const cap = synthesizedCount === totalStops ? 20 : 40;
    score = Math.min(score, cap);
  }

  // Fallback data caps confidence at <= 50
  if (hasFallback) {
    score = Math.min(score, 50);
  }

  score = Math.max(0, Math.min(100, score));

  const budgetFit: 'Under Budget' | 'Optimal' | 'Over Budget' =
    itinerary.planType === 'budgetSmart' ? 'Under Budget' : 'Optimal';

  const finalKm = Math.round(totalKm * 10) / 10;
  const finalBacktracking = Math.max(0, Math.round(backtrackingKm * 10) / 10);
  const backtrackRatio = finalKm > 0 ? Math.round((1 + (finalBacktracking / finalKm)) * 100) / 100 : 1.0;

  const quality: PlanQuality = {
    mustSeeCoverage,
    totalTravelKm: finalKm,
    totalTravelMinutes: totalMinutes,
    backtrackingKm: finalBacktracking,
    budgetFit,
    confidenceScore: score
  };

  const metrics: PlanQualityMetrics = {
    score,
    verifiedStopPct,
    coveragePct: mustSeeCoverage,
    backtrackingKm: finalBacktracking,
    backtrackRatio,
    totalTransitMin: totalMinutes,
    totalTravelKm: finalKm,
    budgetFit,
    hardRuleViolations: existingViolations,
    warnings,
    repairs
  };

  return { quality, metrics, warnings };
}

/**
 * Direct export for computePlanQuality
 */
export function computePlanQuality(itinerary: Itinerary): PlanQuality {
  const { quality } = calculatePlanMetrics(itinerary);
  return quality;
}
