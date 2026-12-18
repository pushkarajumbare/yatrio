import { Itinerary, Activity } from '../types/index.js';
import { parseTripCommands, TripCommand } from '../utils/commandParser.js';
import { resolvePlace, PlaceCandidateCard } from './placeResolver.js';
import { evaluateAndPlaceSpot, PlacementResult } from './placementEngine.js';
import { tripsStore, DraftRecord } from './tripsStore.js';
import { calculatePlanMetrics } from '../utils/planMetrics.js';
import { destinationRepository } from './destinationRepository.js';
import { resolveDestinationGeography } from './planner/destinationResolver.js';
import { discoverNearbyRegionalExcursions } from './planner/smallDestinationPolicy.js';

export interface CustomizeRequest {
  instruction?: string;
  commands?: TripCommand[];
  itinerary?: Itinerary;
}

export interface CustomizeResponse {
  draftId: string;
  changeSummary: string;
  diff?: PlacementResult['diff'];
  fits: boolean;
  options?: PlacementResult['options'];
  candidates?: PlaceCandidateCard[];
  followUpSuggestions?: PlacementResult['followUpSuggestions'];
  draftItinerary?: Itinerary;
}

/**
 * Executes the complete Add-Spot / Customization pipeline:
 * 1. Parse free-text commands (multilingual, clean place names)
 * 2. Resolve place candidates with multi-source verification
 * 3. Evaluate placement feasibility (cheapest insertion, locking)
 * 4. Create non-destructive DRAFT in tripsStore
 */
export async function customizeTrip(
  tripId: string,
  request: CustomizeRequest
): Promise<CustomizeResponse> {
  // 1. Get or initialize base trip
  let trip = tripsStore.getTrip(tripId);
  if ((!trip || !trip.current?.days?.length) && request.itinerary) {
    trip = tripsStore.saveTrip(request.itinerary);
  }
  const currentItinerary: Itinerary = trip
    ? JSON.parse(JSON.stringify(trip.current))
    : request.itinerary
    ? JSON.parse(JSON.stringify(request.itinerary))
    : {
        id: tripId,
        title: `Trip ${tripId}`,
        startingCity: 'Mumbai',
        destination: 'Pune',
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date().toISOString().split('T')[0],
        totalDays: 3,
        travellersCount: 2,
        travelStyle: 'cultural',
        pace: 'balanced',
        estimatedTotalBudget: 15000,
        currency: 'INR',
        createdAt: new Date().toISOString(),
        isAiGenerated: false,
        packingList: [],
        budgetBreakdown: { transport: 3000, accommodation: 6000, food: 3000, activities: 1500, shopping: 750, emergencyBuffer: 750 },
        days: []
      };

  // 2. Parse commands
  let commands: TripCommand[] = request.commands || [];
  let detectedLang = 'English';
  let parseSummary = '';

  if (request.instruction && commands.length === 0) {
    const parseRes = parseTripCommands(request.instruction);
    commands = parseRes.commands;
    detectedLang = parseRes.detectedLanguage;
    parseSummary = parseRes.summary;
  }

  if (commands.length === 0) {
    // Fallback: treat instruction as add_place
    const cleanQuery = (request.instruction || '').replace(/add|please|to plan/gi, '').trim();
    if (cleanQuery.length >= 2) {
      commands.push({ action: 'add_place', placeQuery: cleanQuery });
    }
  }

  let workingItinerary: Itinerary = JSON.parse(JSON.stringify(currentItinerary));
  let combinedDiff: PlacementResult['diff'] = {
    added: [],
    removed: [],
    modifiedDayNumbers: []
  };
  const summaries: string[] = [];
  const allFollowUps: NonNullable<PlacementResult['followUpSuggestions']> = [];
  let overallFits = true;
  let overallOptions: PlacementResult['options'] = [];
  let candidateCards: PlaceCandidateCard[] | undefined = undefined;

  // 3. Process commands sequentially onto workingItinerary
  for (const cmd of commands) {
    if (cmd.action === 'add_place') {
      // 3.1 Resolve Place
      const res = await resolvePlace(cmd.placeQuery, {
        destination: workingItinerary.destination,
        coordinates: workingItinerary.destinationDetails?.coordinates
      });

      if (res.isAmbiguous && res.candidates.length > 1) {
        // Query is ambiguous -> Return candidate cards for user selection
        candidateCards = res.candidates;
        const draft = tripsStore.createDraft(tripId, {
          changeSummary: `Found multiple matching locations for "${cmd.placeQuery}". Please select your preferred spot:`,
          fits: true,
          candidates: res.candidates,
          draftItinerary: workingItinerary
        });

        return {
          draftId: draft.draftId,
          changeSummary: draft.changeSummary,
          fits: true,
          candidates: res.candidates,
          draftItinerary: workingItinerary
        };
      }

      const placeToPlace = res.winner || res.candidates[0];
      if (placeToPlace) {
        // 3.2 Placement Engine
        const placement = evaluateAndPlaceSpot(
          workingItinerary,
          placeToPlace,
          cmd.day,
          cmd.timeOfDay,
          cmd.targetPosition
        );

        if (!placement.fits) {
          overallFits = false;
          overallOptions = placement.options;
          summaries.push(placement.changeSummary);
        } else {
          workingItinerary = placement.draftItinerary!;
          summaries.push(placement.changeSummary);
          if (placement.diff) {
            combinedDiff.added.push(...placement.diff.added);
            combinedDiff.modifiedDayNumbers.push(...placement.diff.modifiedDayNumbers);
          }
          if (placement.followUpSuggestions) {
            allFollowUps.push(...placement.followUpSuggestions);
          }
        }
      }
    } else if (cmd.action === 'remove_place') {
      const keyword = cmd.placeQuery.toLowerCase().trim();
      let removedCount = 0;
      let savedCost = 0;

      workingItinerary.days.forEach(day => {
        if (cmd.day && day.dayNumber !== cmd.day) return;
        const remaining: Activity[] = [];
        for (const act of day.activities) {
          // Locked stops can NEVER be removed
          if ((act as any).locked) {
            remaining.push(act);
            continue;
          }
          const matches = act.title.toLowerCase().includes(keyword) ||
            act.locationName.toLowerCase().includes(keyword) ||
            act.category.toLowerCase().includes(keyword);

          if (matches) {
            removedCount++;
            savedCost += act.estimatedCost;
            combinedDiff.removed.push({ dayNumber: day.dayNumber, activityId: act.id, title: act.title });
            combinedDiff.modifiedDayNumbers.push(day.dayNumber);
          } else {
            remaining.push(act);
          }
        }
        day.activities = remaining;
        day.dayBudgetEstimate = Math.max(0, day.dayBudgetEstimate - savedCost);
      });

      if (removedCount > 0) {
        workingItinerary.estimatedTotalBudget = Math.max(0, workingItinerary.estimatedTotalBudget - savedCost);
        if (workingItinerary.budgetBreakdown) {
          workingItinerary.budgetBreakdown.activities = Math.max(0, workingItinerary.budgetBreakdown.activities - savedCost);
        }
        summaries.push(`Removed "${cmd.placeQuery}" (${removedCount} stop(s) removed, saved ₹${savedCost})`);
      }
    } else if (cmd.action === 'set_pace') {
      workingItinerary.pace = cmd.pace;
      summaries.push(`Set trip pace to ${cmd.pace}`);
    } else if (cmd.action === 'set_budget') {
      workingItinerary.estimatedTotalBudget = cmd.budget;
      summaries.push(`Updated total budget to ₹${cmd.budget}`);
    } else if (cmd.action === 'add_day') {
      const count = Math.max(1, Math.min(3, Number(cmd.count) || 1));
      const initialDaysCount = workingItinerary.days.length;
      workingItinerary.totalDays += count;
      const destinationRecord = workingItinerary.destination ? destinationRepository.getFresh(workingItinerary.destination) : undefined;
      const usedNames = workingItinerary.days.flatMap(day =>
        day.activities.flatMap(activity => [
          (activity.title || '').toLowerCase(),
          (activity.locationName || '').toLowerCase()
        ])
      );
      const verifiedCandidates = (destinationRecord?.verifiedPlaces || []).filter(place => {
        if (place.provenance?.verified !== true) return false;
        const pName = place.name.toLowerCase();
        const pTokens = pName.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(t => t.length >= 4);
        return !usedNames.some(name =>
          name.includes(pName) ||
          pName.includes(name) ||
          pTokens.some(tok => name.includes(tok))
        );
      });

      // If local verified places are exhausted, discover nearest worth-visiting regional spots
      if (verifiedCandidates.length < count && workingItinerary.destination) {
        try {
          const resolvedDest = await resolveDestinationGeography(workingItinerary.destination);
          const alreadyUsedPois = [
            ...(destinationRecord?.verifiedPlaces || []),
            ...usedNames.map((n, idx) => ({
              id: `used-${idx}`,
              name: n,
              category: 'sightseeing',
              coordinates: resolvedDest.coordinates,
              description: n,
              estimatedDurationMinutes: 120,
              entryFeeINR: 0,
              provenance: { source: 'curated' as const, verified: true, confidence: 1 }
            }))
          ];
          const discovered = await discoverNearbyRegionalExcursions(
            resolvedDest,
            alreadyUsedPois,
            count - verifiedCandidates.length,
            workingItinerary.totalDays
          );
          for (const exc of discovered.excursions) {
            if (!verifiedCandidates.some(v => v.name.toLowerCase() === exc.name.toLowerCase())) {
              verifiedCandidates.push(exc);
            }
          }
        } catch {
          // Graceful fallback if destination lookup fails
        }
      }

      let verifiedDays = 0;

      // Extend endDate by count days
      if (workingItinerary.endDate) {
        const end = new Date(workingItinerary.endDate);
        end.setDate(end.getDate() + count);
        workingItinerary.endDate = end.toISOString().split('T')[0];
      }

      for (let i = 0; i < count; i++) {
        const num = initialDaysCount + 1 + i;
        const lastDay = workingItinerary.days[workingItinerary.days.length - 1];
        const lastCity = lastDay?.destinationCity || workingItinerary.destination;
        const place = verifiedCandidates[i];
        const dayActivities: Activity[] = place ? [{
          id: `act-ext-d${num}-${place.id}`,
          title: place.name,
          description: [place.description, 'Check current travel time, hours, access, and fees locally.'].filter(Boolean).join(' '),
          whyVisit: place.whyVisit || place.description,
          importance: place.importance || (place.travelTimeFromHubText ? `Nearby worth-visiting regional spot (${place.travelTimeFromHubText}).` : `Recommended cultural or scenic stop near ${workingItinerary.destination}.`),
          isNearbyExcursion: place.isNearbyExcursion,
          distanceFromHubKm: place.distanceFromHubKm,
          locationName: place.name,
          coordinates: place.coordinates,
          duration: place.estimatedDurationMinutes ? `${(place.estimatedDurationMinutes / 60).toFixed(1)} hours` : '2.0 hours',
          estimatedCost: place.entryFeeINR || 0,
          entryFee: place.entryFeeINR || undefined,
          category: place.category === 'spiritual' ? 'spiritual' : place.category === 'natural' ? 'adventure' : 'sightseeing',
          timeSlot: 'morning',
          verified: true,
          provenance: place.provenance
        }] : [];
        if (place) verifiedDays++;
        const addedDate = new Date(workingItinerary.endDate);
        if (Number.isFinite(addedDate.getTime())) addedDate.setDate(addedDate.getDate() + i + 1);
        const date = Number.isFinite(addedDate.getTime()) ? addedDate.toISOString().split('T')[0] : undefined;

        workingItinerary.days.push({
          dayNumber: num,
          date,
          theme: place
            ? (place.isNearbyExcursion ? `Day ${num}: Nearby Best Excursion — ${place.name}` : `Day ${num}: ${place.name}`)
            : `Day ${num}: choose a verified nearby place`,
          description: place ? (place.description || `Verified place record for ${place.name}.`) : 'No unused verified nearby places are available in the destination data yet. Search for places before scheduling this day.',
          activities: dayActivities,
          mealRecommendations: {
            breakfast: 'Check locally for nearby breakfast options',
            lunch: 'Check locally for nearby lunch options',
            dinner: 'Check locally for nearby dinner options'
          },
          hotelAreaSuggestion: lastDay?.hotelAreaSuggestion || `Near ${lastCity} Center`,
          dayBudgetEstimate: dayActivities.reduce((sum, activity) => sum + activity.estimatedCost, 0) + 2000,
          destinationCity: lastCity
        });

        dayActivities.forEach(activity => combinedDiff.added.push({ dayNumber: num, activity }));
        combinedDiff.modifiedDayNumbers.push(num);
        workingItinerary.estimatedTotalBudget += dayActivities.reduce((sum, activity) => sum + activity.estimatedCost, 0) + (place ? 2000 : 0);
        if (workingItinerary.budgetBreakdown) {
          workingItinerary.budgetBreakdown.activities += dayActivities.reduce((sum, activity) => sum + activity.estimatedCost, 0);
          if (place) {
            workingItinerary.budgetBreakdown.accommodation += 1200;
            workingItinerary.budgetBreakdown.food += 800;
          }
        }
      }
      summaries.push(
        verifiedDays === count
          ? `Extended trip by ${count} day(s) (total ${workingItinerary.totalDays} days) with ${verifiedDays} nearby worth-visiting stop(s).`
          : `Extended trip by ${count} day(s) (total ${workingItinerary.totalDays}); ${verifiedDays} new day(s) have verified places, and ${count - verifiedDays} need place selection.`
      );
    } else if (cmd.action === 'remove_day') {
      if (workingItinerary.days.length > 1) {
        let removeIndex = workingItinerary.days.length - 1; // default to last day
        if (cmd.day && cmd.day >= 1 && cmd.day <= workingItinerary.days.length) {
          removeIndex = cmd.day - 1;
        }

        const removedDay = workingItinerary.days.splice(removeIndex, 1)[0];
        workingItinerary.totalDays = workingItinerary.days.length;

        // Shift endDate back by 1 day
        if (workingItinerary.endDate) {
          const end = new Date(workingItinerary.endDate);
          end.setDate(end.getDate() - 1);
          workingItinerary.endDate = end.toISOString().split('T')[0];
        }

        // Re-index remaining days to ensure strict 1..totalDays continuity
        workingItinerary.days.forEach((d, idx) => {
          const oldNum = d.dayNumber;
          d.dayNumber = idx + 1;
          if (oldNum !== d.dayNumber) {
            combinedDiff.modifiedDayNumbers.push(d.dayNumber);
          }
        });

        const savedBudget = removedDay.dayBudgetEstimate || 2500;
        workingItinerary.estimatedTotalBudget = Math.max(0, workingItinerary.estimatedTotalBudget - savedBudget);
        if (workingItinerary.budgetBreakdown) {
          workingItinerary.budgetBreakdown.accommodation = Math.max(0, (workingItinerary.budgetBreakdown.accommodation || 0) - 1500);
          workingItinerary.budgetBreakdown.food = Math.max(0, (workingItinerary.budgetBreakdown.food || 0) - 800);
          workingItinerary.budgetBreakdown.activities = Math.max(0, (workingItinerary.budgetBreakdown.activities || 0) - (removedDay.activities.reduce((s, a) => s + a.estimatedCost, 0)));
        }

        removedDay.activities.forEach(a => {
          combinedDiff.removed.push({ dayNumber: removedDay.dayNumber, activityId: a.id, title: a.title });
        });
        combinedDiff.modifiedDayNumbers.push(removedDay.dayNumber);

        summaries.push(`Removed Day ${removedDay.dayNumber} (trip updated to ${workingItinerary.totalDays} days)`);
      } else {
        summaries.push(`Cannot remove day: minimum 1 day required`);
      }
    } else if (cmd.action === 'change_hotel_area') {
      workingItinerary.days.forEach(d => {
        if (!cmd.day || d.dayNumber === cmd.day) {
          d.hotelAreaSuggestion = cmd.area;
          combinedDiff.modifiedDayNumbers.push(d.dayNumber);
        }
      });
      summaries.push(`Updated hotel base to "${cmd.area}"`);
      allFollowUps.push({
        type: 'hotel_shift',
        title: `Hotel Base Shifted to ${cmd.area}`,
        description: `Morning and evening travel legs have been re-anchored around your new base in ${cmd.area}.`
      });
    }
  }

  // 4. Recompute Quality & Verification Metrics
  const metricsResult = calculatePlanMetrics(workingItinerary);
  workingItinerary.quality = metricsResult.quality;
  workingItinerary.planQuality = metricsResult.quality;

  // 5. Store as non-destructive DRAFT in tripsStore
  combinedDiff.modifiedDayNumbers = Array.from(new Set(combinedDiff.modifiedDayNumbers));
  const finalSummary = summaries.length > 0 ? summaries.join('; ') : parseSummary || 'Customized trip timeline';

  const draft = tripsStore.createDraft(tripId, {
    changeSummary: finalSummary,
    diff: combinedDiff,
    fits: overallFits,
    options: (overallOptions && overallOptions.length > 0) ? overallOptions : undefined,
    candidates: candidateCards,
    draftItinerary: workingItinerary,
    followUpSuggestions: allFollowUps.length > 0 ? allFollowUps : undefined
  });

  return {
    draftId: draft.draftId,
    changeSummary: finalSummary,
    diff: combinedDiff,
    fits: overallFits,
    options: (overallOptions && overallOptions.length > 0) ? overallOptions : undefined,
    candidates: candidateCards,
    followUpSuggestions: allFollowUps.length > 0 ? allFollowUps : undefined,
    draftItinerary: workingItinerary
  };
}

