import * as SunCalc from 'suncalc';
import { Itinerary, Archetype, PlanQualityMetrics } from '../types/index.js';
import { checkBannedKeywords } from '../data/archetypeProfiles.js';
import { checkOperatingSchedule } from '../data/operatingCalendars.js';
import { isAdministrativeOrBannedEntity } from '../services/planner/placeVerifier.js';
import { calculatePlanMetrics } from './planMetrics.js';

export interface ValidationReport {
  isValid: boolean;
  hardRuleViolations: number;
  quality: PlanQualityMetrics;
  warnings: string[];
  repairs: string[];
}

/**
 * Validates a travel plan against all hard physical, temporal, financial, and lexical rules.
 * Automatically repairs minor non-fatal anomalies (like cost rounding mismatches).
 */
export function validateItinerary(
  itinerary: Itinerary,
  archetype: Archetype
): ValidationReport {
  const warnings: string[] = [];
  const repairs: string[] = [];
  let hardRuleViolations = 0;

  const seenPlaceNames = new Set<string>();

  const isTrek = archetype === 'alpine_trek' && itinerary.days.some(d => d.theme?.toLowerCase().includes('stage') || d.theme?.toLowerCase().includes('trailhead'));
  const totalDays = itinerary.days.length;

  for (let dIdx = 0; dIdx < itinerary.days.length; dIdx++) {
    const day = itinerary.days[dIdx];
    if (day.dayNumber !== dIdx + 1) {
      repairs.push(`Auto-repaired dayNumber ${day.dayNumber} -> ${dIdx + 1}`);
      day.dayNumber = dIdx + 1;
    }

    const isTrailDay = isTrek && day.dayNumber > 1 && day.dayNumber < totalDays;
    const actDate = day.date
      ? new Date(day.date)
      : itinerary.startDate
      ? new Date(new Date(itinerary.startDate).getTime() + (day.dayNumber - 1) * 86400000)
      : null;

    for (const act of day.activities) {
      // 1. Sanity check: Coordinates & Name
      if (!act.locationName || act.locationName.trim().length === 0) {
        hardRuleViolations++;
        warnings.push(`Day ${day.dayNumber} has activity with missing location name.`);
      }

      if (!act.coordinates || isNaN(act.coordinates.lat) || isNaN(act.coordinates.lng)) {
        hardRuleViolations++;
        warnings.push(`Day ${day.dayNumber}: "${act.title}" has invalid coordinates.`);
      }

      // Check placeholder text
      if (/landmark\s*\d|spot\s*\d|attraction\s*\d/i.test(act.title)) {
        hardRuleViolations++;
        warnings.push(`Day ${day.dayNumber}: "${act.title}" contains banned placeholder text.`);
      }

      const isTransitActivity = act.category === 'transit' || String(act.category) === 'transport';

      // Check administrative or banned entity (comprehensive filter for tourist POIs only)
      if (!isTransitActivity) {
        const bannedCheck = isAdministrativeOrBannedEntity(act.locationName, act.category, act.description || '');
        if (bannedCheck.isBanned) {
          hardRuleViolations++;
          warnings.push(`Day ${day.dayNumber}: "${act.locationName}" is an administrative, banned, or generic entity (${bannedCheck.reason}).`);
        } else if (
          /\b(?:constituenc(?:y|ies)|assembly|lok\s*sabha|vidhan\s*sabha|district|taluk[a]?|tehsil|ward|police\s*station|post\s*office)\b/i.test(act.locationName) ||
          ['mandir', 'fort', 'garden'].includes(act.locationName.trim().toLowerCase()) ||
          /\b(?:https?:\/\/|\.com\b|nearyouu)/i.test(act.locationName)
        ) {
          hardRuleViolations++;
          warnings.push(`Day ${day.dayNumber}: "${act.locationName}" is an administrative, banned, or generic entity.`);
        }
      }

      // Check verified status or explicit reason
      if (!isTransitActivity && act.provenance && act.provenance.verified === false && !act.provenance.reason) {
        warnings.push(`Day ${day.dayNumber}: "${act.locationName}" is unverified without an explicit reason.`);
      }

      // Hard rule: Zero duplicate stops across the trip (cross-day tracking for non-transit stops)
      const normName = (act.locationName || act.title || '')
        .toLowerCase()
        .replace(/^the\s+/i, '')
        .replace(/[^a-z0-9]/g, '');

      if (!isTransitActivity && normName.length > 2) {
        if (seenPlaceNames.has(normName) && !isTrek) {
          hardRuleViolations++;
          warnings.push(`Day ${day.dayNumber}: Duplicate stop "${act.locationName}" detected across itinerary.`);
        } else {
          seenPlaceNames.add(normName);
        }
      }

      // Hard rule: Operating schedule check (closed days / seasonal closures)
      if (actDate && !isNaN(actDate.getTime())) {
        const schedule = checkOperatingSchedule(act.title || act.locationName, actDate);
        if (!schedule.isOpen) {
          hardRuleViolations++;
          warnings.push(
            `Day ${day.dayNumber}: "${act.title}" is closed on ${actDate.toLocaleDateString('en-US', { weekday: 'long' })} (${schedule.reason || 'Operating schedule'}).`
          );
        }

        if (act.openingHours) {
          const weekday = actDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
          const opHoursLower = act.openingHours.toLowerCase();
          if (
            opHoursLower.includes(`closed on ${weekday}`) ||
            opHoursLower.includes(`closed ${weekday}s`) ||
            opHoursLower.includes(`closed ${weekday}`)
          ) {
            hardRuleViolations++;
            warnings.push(`Day ${day.dayNumber}: "${act.title}" is closed on ${weekday} per opening hours.`);
          }
        }
      }

      // Hard rule: Daylight bounds check (SunCalc sunrise to sunset for outdoor activities)
      if (
        act.coordinates &&
        Number.isFinite(act.coordinates.lat) &&
        Number.isFinite(act.coordinates.lng) &&
        act.startTime &&
        actDate &&
        !isNaN(actDate.getTime())
      ) {
        const sunTimes = SunCalc.getTimes(actDate, act.coordinates.lat, act.coordinates.lng);
        if (sunTimes?.sunrise && sunTimes?.sunset) {
          const sunriseHour = sunTimes.sunrise.getHours() + sunTimes.sunrise.getMinutes() / 60;
          const sunsetHour = sunTimes.sunset.getHours() + sunTimes.sunset.getMinutes() / 60;

          const [sH, sM] = act.startTime.split(':').map(Number);
          if (!isNaN(sH)) {
            const startDecimal = sH + (sM || 0) / 60;
            const isNightExempt = /\b(?:night|sound\s*(?:and|&)\s*light|laser|stargaz|astronomy|dinner|market|pub|bar|club|promenade|marine\s*drive|evening\s*walk)\b/i.test(`${act.title} ${act.category}`);
            const isOutdoor = ['sightseeing', 'natural', 'adventure'].includes(act.category) ||
              /\b(?:fort|beach|viewpoint|lake|waterfall|garden|park|ghat|ridge|sanctuary)\b/i.test(act.title);

            if (isOutdoor && !isNightExempt) {
              if (startDecimal < sunriseHour - 1.0 || startDecimal > sunsetHour + 1.5) {
                hardRuleViolations++;
                warnings.push(
                  `Day ${day.dayNumber}: "${act.title}" is an outdoor activity scheduled outside daylight bounds (${act.startTime}, daylight: ${Math.floor(sunriseHour)}:${Math.round((sunriseHour % 1) * 60)} - ${Math.floor(sunsetHour)}:${Math.round((sunsetHour % 1) * 60)}).`
                );
              }
            }
          }
        }
      }

      // 2. Alpine Trek Hard Rules
      if (isTrailDay) {
        // Vehicle transit forbidden on trail days (Zero vehicle transit legs on foot trails)
        const transitMode = act.transitToNext?.mode?.toLowerCase() || '';
        const travelDistance = (act.travelDistanceToNext || '').toLowerCase();
        if (
          ['car', 'taxi', 'cab', 'metro', 'auto', 'e-rickshaw'].includes(transitMode) ||
          travelDistance.includes('cab') ||
          travelDistance.includes('taxi') ||
          travelDistance.includes('metro')
        ) {
          hardRuleViolations++;
          warnings.push(`Day ${day.dayNumber}: Banned vehicle transit leg detected on alpine trail day.`);
        }

        // Banned food keywords in alpine trek (poha, kachori, chaat)
        const allText = `${act.title} ${act.description} ${day.mealRecommendations?.breakfast || ''} ${day.mealRecommendations?.lunch || ''} ${day.mealRecommendations?.dinner || ''}`;
        const leaks = checkBannedKeywords('alpine_trek', allText);
        if (leaks.length > 0) {
          hardRuleViolations++;
          warnings.push(`Day ${day.dayNumber}: Banned keywords (${leaks.join(', ')}) found on alpine trail day.`);
        }
      }
    }

    // Daily transit time realism check
    const isSingleCity = !isTrek && archetype !== 'alpine_trek' && !itinerary.isMultiDestination && (!itinerary.destinations || itinerary.destinations.length <= 1);
    const dailyTransitMinutes =
      day.activities.reduce((sum, act) => sum + (act.transitToNext?.durationMinutes || 0), 0) +
      (day.hotelTransitLegs?.toFirstStop?.durationMinutes || 0) +
      (day.hotelTransitLegs?.fromLastStop?.durationMinutes || 0);

    if (isSingleCity && dailyTransitMinutes > 300) {
      hardRuleViolations++;
      warnings.push(`Day ${day.dayNumber}: Excessive daily transit time in single city (${dailyTransitMinutes} mins exceeds 5 hours limit).`);
    } else if (dailyTransitMinutes > 300) {
      warnings.push(`Day ${day.dayNumber}: High daily transit time (${dailyTransitMinutes} mins exceeds 5 hours).`);
    }

    // Zero single transit legs > 5 hours in single city
    if (isSingleCity) {
      for (const act of day.activities) {
        if (act.transitToNext && act.transitToNext.durationMinutes > 300) {
          hardRuleViolations++;
          warnings.push(`Day ${day.dayNumber}: Transit leg from "${act.title}" exceeds 5 hours (${act.transitToNext.durationMinutes} mins) in single city.`);
        }
      }
      if (day.hotelTransitLegs?.toFirstStop && day.hotelTransitLegs.toFirstStop.durationMinutes > 300) {
        hardRuleViolations++;
        warnings.push(`Day ${day.dayNumber}: Hotel departure transit leg exceeds 5 hours (${day.hotelTransitLegs.toFirstStop.durationMinutes} mins).`);
      }
      if (day.hotelTransitLegs?.fromLastStop && day.hotelTransitLegs.fromLastStop.durationMinutes > 300) {
        hardRuleViolations++;
        warnings.push(`Day ${day.dayNumber}: Hotel return transit leg exceeds 5 hours (${day.hotelTransitLegs.fromLastStop.durationMinutes} mins).`);
      }
    }
  }

  // 3. Financial Exact Sum Check (Zero sum-of-costs mismatch)
  const breakdown = itinerary.budgetBreakdown;
  if (breakdown) {
    const sum =
      (breakdown.transport || 0) +
      (breakdown.accommodation || 0) +
      (breakdown.food || 0) +
      (breakdown.activities || 0) +
      (breakdown.shopping || 0) +
      (breakdown.emergencyBuffer || 0);

    if (sum !== itinerary.estimatedTotalBudget) {
      repairs.push(`Auto-repaired budget sum mismatch: ${itinerary.estimatedTotalBudget} -> ${sum}`);
      itinerary.estimatedTotalBudget = sum;
    }
  }

  // 4. Day-Count Integrity Rule (Fail if day count differs from request)
  if (itinerary.days.length !== itinerary.totalDays) {
    if (itinerary.days.length > itinerary.totalDays) {
      repairs.push(`Auto-trimmed extraneous days: ${itinerary.days.length} -> ${itinerary.totalDays}`);
      itinerary.days = itinerary.days.slice(0, itinerary.totalDays);
    } else {
      hardRuleViolations++;
      warnings.push(
        `Day-count integrity violation: requested ${itinerary.totalDays} day(s), but itinerary contains ${itinerary.days.length} day(s).`
      );
    }
  }

  // 5. Multi-City Coverage Rule (Fail if any requested city has zero planned days)
  if (itinerary.destinations && itinerary.destinations.length > 1) {
    const plannedCityText = itinerary.days.map(d =>
      `${d.destinationCity || ''} ${d.theme || ''} ${d.description || ''} ${d.hotelAreaSuggestion || ''}`.toLowerCase()
    ).join(' ');

    for (const dest of itinerary.destinations) {
      const destName = (typeof dest === 'string' ? dest : dest.name).toLowerCase().trim();
      if (destName.length >= 2 && !plannedCityText.includes(destName)) {
        hardRuleViolations++;
        warnings.push(
          `Multi-city coverage failure: requested city "${typeof dest === 'string' ? dest : dest.name}" has zero planned days in the itinerary.`
        );
      }
    }
  }

  // 6. Quality Metric & Distance Scoring via planMetrics
  const { metrics, warnings: metricWarnings } = calculatePlanMetrics(
    itinerary,
    archetype,
    hardRuleViolations,
    warnings,
    repairs
  );

  return {
    isValid: hardRuleViolations === 0,
    hardRuleViolations,
    quality: metrics,
    warnings: metricWarnings,
    repairs
  };
}
