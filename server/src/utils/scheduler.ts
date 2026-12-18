import * as SunCalc from 'suncalc';
import {
  NormalizedTripRequest,
  Poi,
  Archetype,
  DayPlan,
  Activity,
  Itinerary,
  PlanType
} from '../types/index.js';
import { ARCHETYPE_PROFILES } from '../data/archetypeProfiles.js';
import { checkOperatingSchedule } from '../data/operatingCalendars.js';
import { calculateDistanceMeters } from './entityResolver.js';

interface ScheduledActivitySlot {
  timeSlot: 'morning' | 'afternoon' | 'evening';
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

/**
 * Assigns realistic time slots for activities throughout a day
 */
function assignTimeSlots(
  index: number,
  totalInDay: number,
  baseDate: Date,
  lat: number,
  lng: number
): ScheduledActivitySlot {
  // Check sunset time for golden hour slot
  const times = SunCalc.getTimes(baseDate, lat, lng);
  const sunsetHour = times.sunset ? times.sunset.getHours() : 18;
  const sunsetMinute = times.sunset ? times.sunset.getMinutes() : 0;
  const safeSunsetDec = Math.max(16.75, sunsetHour + sunsetMinute / 60 - 0.15);
  const fmt = (dec: number) => {
    const mins = Math.round(dec * 60);
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  };

  if (totalInDay <= 2) {
    if (index === 0) {
      return { timeSlot: 'morning', startTime: '09:30', endTime: '12:30', durationMinutes: 180 };
    } else {
      const endDec = Math.min(safeSunsetDec, 18.0);
      return { timeSlot: 'afternoon', startTime: fmt(Math.max(14.0, endDec - 2.5)), endTime: fmt(endDec), durationMinutes: 150 };
    }
  }

  if (totalInDay === 3) {
    if (index === 0) {
      return { timeSlot: 'morning', startTime: '09:00', endTime: '11:30', durationMinutes: 150 };
    } else if (index === 1) {
      return { timeSlot: 'afternoon', startTime: '12:00', endTime: '14:15', durationMinutes: 135 };
    } else {
      const endDec = Math.min(safeSunsetDec, 18.0);
      return { timeSlot: endDec >= 17.5 ? 'evening' : 'afternoon', startTime: fmt(Math.max(14.5, endDec - 2.0)), endTime: fmt(endDec), durationMinutes: 120 };
    }
  }

  // 4 or more spots in day (balanced / packed) — fit inside local daylight
  const compactWindow = safeSunsetDec < 17.6;
  const slots: ScheduledActivitySlot[] = compactWindow
    ? [
        { timeSlot: 'morning', startTime: '08:00', endTime: '09:45', durationMinutes: 105 },
        { timeSlot: 'morning', startTime: '10:00', endTime: '11:45', durationMinutes: 105 },
        { timeSlot: 'afternoon', startTime: '12:30', endTime: '14:15', durationMinutes: 105 },
        { timeSlot: 'afternoon', startTime: '14:30', endTime: fmt(Math.min(safeSunsetDec - 0.1, 16.5)), durationMinutes: 105 },
        { timeSlot: 'evening', startTime: fmt(Math.max(15.25, safeSunsetDec - 1.5)), endTime: fmt(safeSunsetDec), durationMinutes: 90 }
      ]
    : [
        { timeSlot: 'morning', startTime: '08:30', endTime: '10:30', durationMinutes: 120 },
        { timeSlot: 'morning', startTime: '10:45', endTime: '12:45', durationMinutes: 120 },
        { timeSlot: 'afternoon', startTime: '13:45', endTime: '15:30', durationMinutes: 105 },
        { timeSlot: 'evening', startTime: '15:45', endTime: fmt(Math.min(safeSunsetDec, 17.75)), durationMinutes: 105 },
        { timeSlot: 'evening', startTime: fmt(Math.max(16.0, safeSunsetDec - 1.5)), endTime: fmt(safeSunsetDec), durationMinutes: 90 }
      ];

  return slots[Math.min(index, slots.length - 1)];
}

/**
 * Computes deterministic transit mode and duration between two coordinates
 */
export function computeTransitBetween(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  archetype: Archetype
): { mode: string; distanceKm: number; durationMinutes: number } {
  const distM = calculateDistanceMeters(lat1, lng1, lat2, lng2);
  const distKm = Number((distM / 1000).toFixed(1));
  const profile = ARCHETYPE_PROFILES[archetype];

  // If under 1.5 km and walkable
  if (distKm <= 1.5) {
    const walkSpeed = profile.baseTransitSpeedKmh['Walking'] || 4.0;
    const durationMins = Math.max(5, Math.round((distKm / walkSpeed) * 60));
    return {
      mode: 'Walking',
      distanceKm: distKm,
      durationMinutes: durationMins
    };
  }

  // Archetype-specific vehicular transit
  if (archetype === 'urban_metro') {
    if (distKm > 4.5) {
      const metroSpeed = profile.baseTransitSpeedKmh['Metro'] || 30.0;
      return { mode: 'Metro', distanceKm: distKm, durationMinutes: Math.round((distKm / metroSpeed) * 60) + 8 };
    } else {
      const autoSpeed = profile.baseTransitSpeedKmh['Auto'] || 20.0;
      return { mode: 'Auto', distanceKm: distKm, durationMinutes: Math.round((distKm / autoSpeed) * 60) + 5 };
    }
  }

  if (archetype === 'heritage_cultural') {
    if (distKm <= 3.0) {
      return { mode: 'E-Rickshaw', distanceKm: distKm, durationMinutes: Math.round((distKm / 14.0) * 60) + 5 };
    } else {
      return { mode: 'Auto', distanceKm: distKm, durationMinutes: Math.round((distKm / 18.0) * 60) + 5 };
    }
  }

  if (archetype === 'coastal_beach') {
    if (distKm > 6.0) {
      return { mode: 'Cab', distanceKm: distKm, durationMinutes: Math.round((distKm / 32.0) * 60) + 5 };
    } else {
      return { mode: 'Scooter', distanceKm: distKm, durationMinutes: Math.round((distKm / 30.0) * 60) + 5 };
    }
  }

  if (archetype === 'wildlife_nature') {
    return { mode: 'Safari Vehicle', distanceKm: distKm, durationMinutes: Math.round((distKm / 15.0) * 60) + 10 };
  }

  // Default cab/auto
  return { mode: 'Cab', distanceKm: distKm, durationMinutes: Math.round((distKm / 25.0) * 60) + 8 };
}

/**
 * Builds realistic DayPlans by spatially clustering verified POIs across days
 */
export function schedulePoisIntoDays(
  request: NormalizedTripRequest,
  pois: Poi[],
  archetype: Archetype,
  planType: PlanType = 'recommended'
): { days: DayPlan[]; suggestedExtras: Poi[] } {
  const profile = ARCHETYPE_PROFILES[archetype];
  const pace = request.pace || 'balanced';
  const totalDays = request.totalDays;

  // Pace caps for spots per day
  let maxSpotsPerDay = profile.maxStopsPerDay[pace];
  if (planType === 'budgetSmart') {
    maxSpotsPerDay = Math.min(maxSpotsPerDay, 4);
  } else if (planType === 'comfortExperience') {
    maxSpotsPerDay = Math.min(maxSpotsPerDay, 3); // Relaxed comfort pace
  }

  const days: DayPlan[] = [];
  const allocatedPoiIds = new Set<string>();
  const availablePois = [...pois];
  let curDate = new Date(request.startDate);

  for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
    const dateStr = curDate.toISOString().split('T')[0];
    const dayPois: Poi[] = [];

    // Filter available POIs for today based on operating calendar and openingHours weekday closure notes
    const weekdayName = curDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const openCandidates = availablePois.filter(p => {
      if (allocatedPoiIds.has(p.id)) return false;
      const op = checkOperatingSchedule(p.name, curDate);
      if (!op.isOpen) return false;
      if (p.openingHours && /closed\s+on/i.test(p.openingHours) && p.openingHours.toLowerCase().includes(weekdayName)) {
        return false;
      }
      return true;
    });

    openCandidates.sort((a, b) => {
      const aVer = a.provenance?.verified ? 1 : 0;
      const bVer = b.provenance?.verified ? 1 : 0;
      if (bVer !== aVer) return bVer - aVer;
      return (b.score || 0) - (a.score || 0);
    });

    // Select seed POI for today (highest score available)
    if (openCandidates.length > 0) {
      const seed = openCandidates[0];
      dayPois.push(seed);
      allocatedPoiIds.add(seed.id);

      // Select subsequent POIs closest to the seed to minimize transit time
      while (dayPois.length < maxSpotsPerDay) {
        const remaining = openCandidates.filter(p => !allocatedPoiIds.has(p.id));
        if (remaining.length === 0) break;

        const lastAdded = dayPois[dayPois.length - 1];
        remaining.sort((a, b) => {
          const aVer = a.provenance?.verified ? 1 : 0;
          const bVer = b.provenance?.verified ? 1 : 0;
          if (bVer !== aVer) return bVer - aVer;
          const distA = calculateDistanceMeters(lastAdded.coordinates.lat, lastAdded.coordinates.lng, a.coordinates.lat, a.coordinates.lng);
          const distB = calculateDistanceMeters(lastAdded.coordinates.lat, lastAdded.coordinates.lng, b.coordinates.lat, b.coordinates.lng);
          return distA - distB;
        });

        const closest = remaining[0];
        dayPois.push(closest);
        allocatedPoiIds.add(closest.id);
      }
    }

    // Convert selected POIs to Activities with realistic timings and transit
    const activities: Activity[] = [];
    let dayCost = 0;

    for (let pIdx = 0; pIdx < dayPois.length; pIdx++) {
      const p = dayPois[pIdx];
      const slot = assignTimeSlots(pIdx, dayPois.length, curDate, p.coordinates.lat, p.coordinates.lng);

      // Transit to next spot
      let transitInfo: { mode: string; distanceKm: number; durationMinutes: number } | undefined;
      if (pIdx < dayPois.length - 1) {
        const next = dayPois[pIdx + 1];
        transitInfo = computeTransitBetween(
          p.coordinates.lat,
          p.coordinates.lng,
          next.coordinates.lat,
          next.coordinates.lng,
          archetype
        );
      }

      // A reported zero fee is meaningful (free admission); do not replace it
      // with a guessed ticket price.
      const cost = p.entryFeeINR ?? 0;
      dayCost += cost;

      activities.push({
        id: `act-${request.destination.toLowerCase()}-d${dayNum}-${pIdx + 1}`,
        timeSlot: slot.timeSlot,
        startTime: slot.startTime,
        endTime: slot.endTime,
        title: p.name,
        description: p.description,
        locationName: p.name,
        coordinates: p.coordinates,
        duration: `${slot.durationMinutes / 60} hours`,
        estimatedCost: cost,
        category: p.category.includes('worship') || p.category.includes('temple') ? 'spiritual' : 'sightseeing',
        travelTimeToNext: transitInfo ? `${transitInfo.durationMinutes} mins` : undefined,
        travelDistanceToNext: transitInfo ? `${transitInfo.distanceKm} km (${transitInfo.mode})` : undefined,
        isMustSee: p.isMustSee,
        openingHours: p.openingHours,
        entryFee: p.entryFeeINR,
        tips: p.tips?.[0] || 'Arrive early to avoid mid-day queues.',
        provenance: p.provenance || {
          source: 'osm',
          verified: true,
          confidence: 0.92,
          retrievedAt: new Date().toISOString()
        },
        transitToNext: transitInfo ? {
          mode: transitInfo.mode as any,
          distanceKm: transitInfo.distanceKm,
          durationMinutes: transitInfo.durationMinutes
        } : undefined
      });
    }

    // Meal recommendations from profile
    const meals = {
      breakfast: 'No verified dining suggestion; check locally.',
      lunch: 'No verified dining suggestion; check locally.',
      dinner: 'No verified dining suggestion; check locally.'
    };

    days.push({
      dayNumber: dayNum,
      date: dateStr,
      theme: dayPois.length > 0 ? `Exploration of ${dayPois[0].name} & Vicinity` : `Leisure & Discovery in ${request.destination}`,
      description: `Immerse in the iconic landmarks, regional culture, and culinary highlights of ${request.destination}.`,
      activities,
      mealRecommendations: meals,
      hotelAreaSuggestion: `Approximate stay area near ${request.destination}`,
      dayBudgetEstimate: dayCost + 2200,
      destinationCity: request.destination
    });

    curDate.setDate(curDate.getDate() + 1);
  }

  // Any unused verified POIs placed in suggested extras
  const suggestedExtras = availablePois.filter(p => !allocatedPoiIds.has(p.id));

  return { days, suggestedExtras };
}

// ==========================================
// CUSTOMIZATION & REPLAN HOOKS (Section 6.8)
// ==========================================

export function insertStopIntoDay(
  itinerary: Itinerary,
  place: Poi,
  dayNumber: number
): Itinerary {
  const day = itinerary.days.find(d => d.dayNumber === dayNumber);
  if (!day) return itinerary;

  const newActivity: Activity = {
    id: `act-custom-${Date.now()}`,
    timeSlot: 'afternoon',
    startTime: '15:30',
    endTime: '17:30',
    title: place.name,
    description: place.description,
    locationName: place.name,
    coordinates: place.coordinates,
    duration: '2 hours',
    estimatedCost: place.entryFeeINR ?? 0,
    category: 'sightseeing',
    isMustSee: false
  };

  day.activities.push(newActivity);
  return itinerary;
}

export function removeStopFromDay(
  itinerary: Itinerary,
  activityId: string
): Itinerary {
  for (const day of itinerary.days) {
    day.activities = day.activities.filter(a => a.id !== activityId);
  }
  return itinerary;
}

export function lockStopInPlan(
  itinerary: Itinerary,
  activityId: string
): Itinerary {
  for (const day of itinerary.days) {
    const act = day.activities.find(a => a.id === activityId);
    if (act) {
      act.isMustSee = true; // locked
    }
  }
  return itinerary;
}
