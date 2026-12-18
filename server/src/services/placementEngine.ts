import { Itinerary, DayPlan, Activity } from '../types/index.js';
import { PlaceCandidateCard } from './placeResolver.js';
import { calculateLegDistance, deduplicateDayActivities } from '../utils/planMetrics.js';
import { checkOperatingSchedule } from '../data/operatingCalendars.js';
import { haversineKm } from './placesService.js';

export interface PlacementOption {
  id: string;
  title: string;
  description: string;
  actionType: 'move_to_day' | 'replace_stop' | 'extend_trip' | 'full_day_excursion';
  targetDay?: number;
  replacedStopId?: string;
  deltaKm: number;
  deltaTimeMinutes: number;
  deltaCostINR: number;
}

export interface FollowUpSuggestion {
  type: 'dining' | 'hotel_shift' | 'transit_advice';
  title: string;
  description: string;
  actionPayload?: any;
}

export interface PlacementResult {
  fits: boolean;
  reasons: string[];
  options?: PlacementOption[];
  diff?: {
    added: Array<{ dayNumber: number; activity: Activity }>;
    removed: Array<{ dayNumber: number; activityId: string; title: string }>;
    modifiedDayNumbers: number[];
    timeDeltaMinutes?: number;
    kmDelta?: number;
    costDelta?: number;
    affectedDays?: number[];
  };
  draftItinerary?: Itinerary;
  changeSummary: string;
  followUpSuggestions?: FollowUpSuggestion[];
  insertedIndex?: number;
  insertedStartTime?: string;
  shiftedStops?: Array<{ name: string; minutes: number }>;
}

const PACE_HOURS_CAP = {
  relaxed: 7.0,
  balanced: 9.0,
  packed: 11.0
};

/**
 * Parses duration string like "2 hours", "3.5 - 4 hours" into numeric hours.
 */
function parseDurationHours(durationStr: string): number {
  const match = durationStr.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 2.0;
  return parseFloat(match[1]);
}

/**
 * Calculates total active scheduled hours in a day (activity durations + transit times).
 */
function calculateDayTotalHours(day: DayPlan): number {
  let totalHours = 0;
  for (const act of day.activities || []) {
    totalHours += parseDurationHours(act.duration || '2 hours');
    if (act.transitToNext?.durationMinutes) {
      totalHours += act.transitToNext.durationMinutes / 60;
    } else {
      totalHours += 0.35; // ~20 mins estimated transit
    }
  }
  return totalHours;
}

/**
 * Placement Engine: Evaluates physical, temporal, and schedule feasibility of inserting
 * or modifying a place in the itinerary. Uses cheapest insertion and respects locking.
 */
export function evaluateAndPlaceSpot(
  currentItinerary: Itinerary,
  resolvedPlace: PlaceCandidateCard,
  preferredDay?: number,
  preferredTimeOfDay?: 'morning' | 'afternoon' | 'evening',
  targetPosition?: 'start' | 'end' | 'after_lunch' | 'before_sunset'
): PlacementResult {
  const draftItinerary: Itinerary = JSON.parse(JSON.stringify(currentItinerary));
  draftItinerary.id = `draft-${Date.now()}`;

  const pace = draftItinerary.pace || 'balanced';
  const paceCapHours = PACE_HOURS_CAP[pace] || 9.0;
  const isFarSpot = resolvedPlace.distanceFromCenterKm >= 18.0;

  // 1. Resolve Target Day
  let targetDayNum = preferredDay;
  if (!targetDayNum || targetDayNum < 1 || targetDayNum > draftItinerary.days.length) {
    if (targetDayNum === -1) {
      targetDayNum = draftItinerary.days.length; // Last day
    } else {
      // Find the day with minimum existing load or closest cluster
      let minHours = Infinity;
      targetDayNum = 1;
      for (const day of draftItinerary.days) {
        const hours = calculateDayTotalHours(day);
        if (hours < minHours) {
          minHours = hours;
          targetDayNum = day.dayNumber;
        }
      }
    }
  }

  const targetDay = draftItinerary.days.find(d => d.dayNumber === targetDayNum);
  if (!targetDay) {
    return {
      fits: false,
      reasons: [`Day ${targetDayNum} does not exist in this ${draftItinerary.totalDays}-day plan`],
      changeSummary: `Cannot place "${resolvedPlace.name}": requested day ${targetDayNum} does not exist.`
    };
  }

  // 2. Operating Schedule Check
  const dayDate = targetDay.date ? new Date(targetDay.date) : new Date();
  const scheduleCheck = checkOperatingSchedule(resolvedPlace.name, dayDate);
  if (!scheduleCheck.isOpen) {
    return {
      fits: false,
      reasons: [`${resolvedPlace.name} is closed on ${targetDay.date || 'this day'}: ${scheduleCheck.reason}`],
      options: [
        {
          id: 'opt-alt-day',
          title: `Move to Day ${targetDayNum === 1 ? 2 : 1}`,
          description: `Visit ${resolvedPlace.name} on a day when it is open to visitors.`,
          actionType: 'move_to_day',
          targetDay: targetDayNum === 1 ? 2 : 1,
          deltaKm: 0,
          deltaTimeMinutes: 0,
          deltaCostINR: 0
        }
      ],
      changeSummary: `${resolvedPlace.name} is closed on Day ${targetDayNum} (${scheduleCheck.reason}).`
    };
  }

  // 3. Time Capacity & Feasibility Check
  const currentDayHours = calculateDayTotalHours(targetDay);
  const placeDurationHours = isFarSpot ? 4.0 : parseDurationHours(resolvedPlace.estimatedDuration);
  const extraTransitHours = isFarSpot ? 2.0 : 0.8; // Far spots like Sinhagad take ~1h each way
  const requiredTotalHours = currentDayHours + placeDurationHours + extraTransitHours;

  if (requiredTotalHours > paceCapHours && targetDay.activities.length >= 2) {
    // Spot does not fit comfortably on this day!
    const overflowHours = Math.round((requiredTotalHours - paceCapHours) * 10) / 10;
    const reasons = [
      `Day ${targetDayNum} exceeds your ${pace} pace cap (${requiredTotalHours.toFixed(1)}h required vs ${paceCapHours}h limit, overflow by ${overflowHours}h).`,
      isFarSpot ? `${resolvedPlace.name} is located ${resolvedPlace.distanceFromCenterKm} km away and requires a dedicated half-day block (~5–6 hours with travel).` : 'The day schedule is already packed with existing visits.'
    ];

    // Find unlocked candidate to replace
    const unlockedStops = targetDay.activities.filter(a => !(a as any).locked);
    const lowestStop = unlockedStops[unlockedStops.length - 1];

    const options: PlacementOption[] = [];

    // Option 1: Move to an alternative day with less load
    const altDay = draftItinerary.days.find(d => d.dayNumber !== targetDayNum && calculateDayTotalHours(d) < paceCapHours - 3);
    if (altDay) {
      options.push({
        id: 'opt-shift-day',
        title: `Move to Day ${altDay.dayNumber} (+${resolvedPlace.distanceFromCenterKm * 2} km, fits within schedule)`,
        description: `Day ${altDay.dayNumber} currently has ample capacity to accommodate ${resolvedPlace.name}.`,
        actionType: 'move_to_day',
        targetDay: altDay.dayNumber,
        deltaKm: Math.round(resolvedPlace.distanceFromCenterKm * 2),
        deltaTimeMinutes: 120,
        deltaCostINR: resolvedPlace.entryFee || 100
      });
    }

    // Option 2: Replace lowest-priority stop on this day
    if (lowestStop) {
      options.push({
        id: 'opt-replace-stop',
        title: `Replace "${lowestStop.title}" on Day ${targetDayNum}`,
        description: `Swaps out "${lowestStop.title}" so ${resolvedPlace.name} fits comfortably without exhausting your schedule.`,
        actionType: 'replace_stop',
        targetDay: targetDayNum,
        replacedStopId: lowestStop.id,
        deltaKm: Math.round(resolvedPlace.distanceFromCenterKm),
        deltaTimeMinutes: 60,
        deltaCostINR: Math.max(0, (resolvedPlace.entryFee || 100) - lowestStop.estimatedCost)
      });
    }

    // Option 3: Make this day a dedicated full-day excursion and shift others
    if (isFarSpot && targetDay.activities.length > 0) {
      options.push({
        id: 'opt-full-day',
        title: `Make Day ${targetDayNum} a dedicated ${resolvedPlace.name} full-day excursion`,
        description: `Dedicates Day ${targetDayNum} to the fortress and shifts existing stops to Day ${targetDayNum < draftItinerary.days.length ? targetDayNum + 1 : 1}.`,
        actionType: 'full_day_excursion',
        targetDay: targetDayNum,
        deltaKm: Math.round(resolvedPlace.distanceFromCenterKm * 2.2),
        deltaTimeMinutes: 140,
        deltaCostINR: resolvedPlace.entryFee || 100
      });
    }

    // Option 4: Extend trip by 1 day
    options.push({
      id: 'opt-extend-trip',
      title: 'Extend the trip by 1 day',
      description: `Adds Day ${draftItinerary.days.length + 1} dedicated entirely to ${resolvedPlace.name}.`,
      actionType: 'extend_trip',
      targetDay: draftItinerary.days.length + 1,
      deltaKm: Math.round(resolvedPlace.distanceFromCenterKm * 2),
      deltaTimeMinutes: 180,
      deltaCostINR: (resolvedPlace.entryFee || 100) + 2000
    });

    return {
      fits: false,
      reasons,
      options,
      changeSummary: `${resolvedPlace.name} does not fit on Day ${targetDayNum} under your ${pace} pace. Please choose one of the suggested options.`
    };
  }

  // 4. Spot Fits! Find Best Insertion Index (Cheapest Detour)
  const existingActs = [...targetDay.activities];
  const hotelCoord =
    (targetDay as any).cityLat && (targetDay as any).cityLng
      ? { lat: Number((targetDay as any).cityLat), lng: Number((targetDay as any).cityLng) }
      : existingActs[0]?.coordinates || { lat: resolvedPlace.coordinates.lat, lng: resolvedPlace.coordinates.lng };

  let bestIndex = existingActs.length;
  let minExtraDetourKm = Infinity;

  // Handle explicit target positions first
  if (targetPosition === 'start') {
    bestIndex = 0;
  } else if (targetPosition === 'end') {
    bestIndex = existingActs.length;
  } else if (targetPosition === 'after_lunch') {
    // Insert after morning activities
    const morningCount = existingActs.filter(a => a.timeSlot === 'morning').length;
    bestIndex = Math.max(1, morningCount);
  } else {
    for (let k = 0; k <= existingActs.length; k++) {
      let detourKm = 0;
      if (k === 0) {
        const nextCoord = existingActs[0]?.coordinates || hotelCoord;
        detourKm = haversineKm(hotelCoord.lat, hotelCoord.lng, resolvedPlace.coordinates.lat, resolvedPlace.coordinates.lng) +
          haversineKm(resolvedPlace.coordinates.lat, resolvedPlace.coordinates.lng, nextCoord.lat, nextCoord.lng);
        // Penalty if placing afternoon/evening activity before morning activities
        if (preferredTimeOfDay === 'afternoon' && existingActs[0]?.timeSlot === 'morning') {
          detourKm += 500;
        } else if (preferredTimeOfDay === 'evening' && (existingActs[0]?.timeSlot === 'morning' || existingActs[0]?.timeSlot === 'afternoon')) {
          detourKm += 500;
        }
      } else if (k === existingActs.length) {
        const prevCoord = existingActs[existingActs.length - 1].coordinates;
        detourKm = haversineKm(prevCoord.lat, prevCoord.lng, resolvedPlace.coordinates.lat, resolvedPlace.coordinates.lng) +
          haversineKm(resolvedPlace.coordinates.lat, resolvedPlace.coordinates.lng, hotelCoord.lat, hotelCoord.lng);
        // Penalty if placing morning activity at the very end when there are afternoon/evening activities
        if (preferredTimeOfDay === 'morning' && existingActs.some(a => a.timeSlot === 'afternoon' || a.timeSlot === 'evening')) {
          detourKm += 500;
        }
      } else {
        const prevCoord = existingActs[k - 1].coordinates;
        const nextCoord = existingActs[k].coordinates;
        const direct = haversineKm(prevCoord.lat, prevCoord.lng, nextCoord.lat, nextCoord.lng);
        const withNew = haversineKm(prevCoord.lat, prevCoord.lng, resolvedPlace.coordinates.lat, resolvedPlace.coordinates.lng) +
          haversineKm(resolvedPlace.coordinates.lat, resolvedPlace.coordinates.lng, nextCoord.lat, nextCoord.lng);
        detourKm = withNew - direct;

        // Slot consistency checks
        if (preferredTimeOfDay === 'afternoon' && existingActs[k - 1].timeSlot !== 'morning') {
          detourKm += 50;
        }
      }

      if (detourKm < minExtraDetourKm) {
        minExtraDetourKm = detourKm;
        bestIndex = k;
      }
    }
  }

  // Determine time slot
  const timeSlot = preferredTimeOfDay || (bestIndex === 0 ? 'morning' : bestIndex === 1 ? 'afternoon' : 'evening');

  const newActivity: Activity = {
    id: `act-add-${Date.now()}`,
    title: resolvedPlace.name,
    description: resolvedPlace.description,
    locationName: resolvedPlace.name,
    coordinates: resolvedPlace.coordinates,
    duration: isFarSpot ? '4 hours' : (resolvedPlace.estimatedDuration || '2 hours'),
    estimatedCost: resolvedPlace.entryFee || 50,
    category: (resolvedPlace.category as any) || 'sightseeing',
    timeSlot,
    status: 'pending',
    isMustSee: true,
    tips: resolvedPlace.tips?.[0] || 'Arrive early for optimal vistas and minimal transit queues.',
    openingHours: resolvedPlace.openingHours,
    entryFee: resolvedPlace.entryFee,
    provenance: {
      source: resolvedPlace.verified ? 'curated' : 'osm',
      verified: resolvedPlace.verified,
      confidence: resolvedPlace.confidence,
      reason: resolvedPlace.verified ? 'Verified place resolution' : 'Single-source discovery',
      lastVerified: new Date().toISOString()
    }
  };

  // Insert into target day
  targetDay.activities.splice(bestIndex, 0, newActivity);

  // Re-time activities on the day
  let curHour = 9.0;
  for (let i = 0; i < targetDay.activities.length; i++) {
    const act = targetDay.activities[i];
    if (act.timeSlot === 'afternoon' && curHour < 13.0) {
      curHour = 13.0;
    } else if (act.timeSlot === 'evening' && curHour < 17.0) {
      curHour = 17.0;
    }
    const durHours = parseDurationHours(act.duration);
    const startHourInt = Math.floor(curHour);
    const startMinInt = Math.round((curHour % 1) * 60);
    const startStr = `${startHourInt.toString().padStart(2, '0')}:${startMinInt.toString().padStart(2, '0')}`;
    curHour += durHours;
    const endHourInt = Math.floor(curHour);
    const endMinInt = Math.round((curHour % 1) * 60);
    const endStr = `${endHourInt.toString().padStart(2, '0')}:${endMinInt.toString().padStart(2, '0')}`;
    act.startTime = startStr;
    act.endTime = endStr;

    // Recompute transit leg to next stop
    if (i < targetDay.activities.length - 1) {
      const next = targetDay.activities[i + 1];
      const leg = calculateLegDistance(act.coordinates, next.coordinates);
      act.transitToNext = {
        mode: isFarSpot ? 'Cab' : 'Auto',
        distanceKm: leg.distanceKm,
        durationMinutes: leg.durationMinutes
      };
      act.travelDistanceToNext = `${leg.distanceKm} km (${act.transitToNext.mode})`;
      act.travelTimeToNext = `${leg.durationMinutes} mins`;
      curHour += leg.durationMinutes / 60;
    } else {
      act.transitToNext = undefined;
      act.travelDistanceToNext = undefined;
      act.travelTimeToNext = undefined;
    }
  }

  // Update budget sums
  targetDay.dayBudgetEstimate += newActivity.estimatedCost;
  draftItinerary.estimatedTotalBudget += newActivity.estimatedCost;
  if (draftItinerary.budgetBreakdown) {
    draftItinerary.budgetBreakdown.activities = (draftItinerary.budgetBreakdown.activities || 0) + newActivity.estimatedCost;
  }

  // Follow-up suggestions for food and hotel
  const followUpSuggestions: FollowUpSuggestion[] = [];
  if (isFarSpot) {
    followUpSuggestions.push({
      type: 'dining',
      title: 'Local Sahyadri Pitla-Bhakri & Thecha',
      description: `Famous hot pitla bhakri, kanda bhaji, and fresh matka dahi are freshly served at summit stalls along Tanaji Malusare path at ${resolvedPlace.name}.`
    });
    followUpSuggestions.push({
      type: 'transit_advice',
      title: 'Return Transit to Central Pune',
      description: `Return journey from ${resolvedPlace.name} to central Pune takes ~50–60 mins by private cab. Plan return before dusk.`
    });
  }

  const changeSummary = `Inserted "${resolvedPlace.name}" into Day ${targetDayNum} (${timeSlot}) with optimized transit sequence.`;

  return {
    fits: true,
    reasons: [],
    diff: {
      added: [{ dayNumber: targetDayNum, activity: newActivity }],
      removed: [],
      modifiedDayNumbers: [targetDayNum],
      kmDelta: Math.round(minExtraDetourKm * 10) / 10,
      timeDeltaMinutes: Math.round((minExtraDetourKm / 35) * 60 + parseDurationHours(newActivity.duration) * 60),
      costDelta: newActivity.estimatedCost,
      affectedDays: [targetDayNum]
    },
    draftItinerary,
    changeSummary,
    followUpSuggestions,
    insertedIndex: bestIndex,
    insertedStartTime: newActivity.startTime,
    shiftedStops: targetDay.activities.slice(bestIndex + 1).map(a => ({ name: a.title, minutes: 60 }))
  };
}
