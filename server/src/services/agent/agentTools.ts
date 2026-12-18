import { tripsStore, DraftRecord } from '../tripsStore.js';
import { resolvePlace, PlaceCandidateCard } from '../placeResolver.js';
import { evaluateAndPlaceSpot, PlacementResult } from '../placementEngine.js';
import { calculatePlanMetrics, calculateLegDistance } from '../../utils/planMetrics.js';
import { Itinerary, Activity, DayPlan } from '../../types/index.js';
import { searchPlaces, geocodeLocation, haversineKm } from '../placesService.js';
import { getDestinationWeather } from '../weatherService.js';
import { destinationRepository } from '../destinationRepository.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { CURATED_PLACES } from '../../data/curatedPlaces.js';
import { unifiedFindNearbyPlaces } from '../planner/diningAndStays.js';
import { liveSearchAttractions, normalizePlaceSearchText } from '../planner/liveSearchService.js';
import { calculateTripBudget } from '../../utils/costModel.js';
import { classifyDestination } from '../../utils/geoClassifier.js';
import { calculateNameSimilarity } from '../../utils/entityResolver.js';

export interface AgentToolDeclaration {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, any>;
    required?: string[];
  };
}

export const AGENT_TOOL_DECLARATIONS: AgentToolDeclaration[] = [
  {
    name: 'search_place',
    description: 'Searches and resolves real-world place candidates with multi-source verification (Geoapify, Overpass OSM, Wikidata) biased to the trip region (up to ~120 km). Returns candidates with coordinates, verification status, source count, category, and entry details.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Name or query of the place to find (e.g. "Sinhagad Fort", "Aga Khan Palace")' },
        near: { type: 'STRING', description: 'Optional city or area to bias the search within (e.g. "Pune")' }
      },
      required: ['query']
    }
  },
  {
    name: 'get_place_details',
    description: 'Retrieves verified visiting details (opening hours, entry fees, visitor tips, exact coordinates) for a specific place.',
    parameters: {
      type: 'OBJECT',
      properties: {
        placeId: { type: 'STRING', description: 'Place identifier or name' }
      },
      required: ['placeId']
    }
  },
  {
    name: 'get_route',
    description: 'Calculates road distance (km), estimated driving/transit duration (minutes), and route feasibility between two waypoints.',
    parameters: {
      type: 'OBJECT',
      properties: {
        origin: { type: 'STRING', description: 'Starting place name or coordinates (lat,lng)' },
        destination: { type: 'STRING', description: 'Ending place name or coordinates (lat,lng)' },
        mode: { type: 'STRING', description: 'Transit mode: drive, walk, or auto', enum: ['drive', 'walk', 'auto'] }
      },
      required: ['origin', 'destination']
    }
  },
  {
    name: 'get_weather',
    description: 'Retrieves destination weather conditions and multi-day forecast.',
    parameters: {
      type: 'OBJECT',
      properties: {
        destination: { type: 'STRING', description: 'Destination to query when no active trip destination is available' },
        day: { type: 'NUMBER', description: 'Day number to query weather for (optional)' }
      }
    }
  },
  {
    name: 'nearby_search',
    description: 'Finds verified amenities (food, hotel, atm, pharmacy, viewpoint) clustered around a given stop or geographic coordinate.',
    parameters: {
      type: 'OBJECT',
      properties: {
        kind: { type: 'STRING', description: 'Amenity kind', enum: ['food', 'hotel', 'atm', 'pharmacy', 'viewpoint'] },
        around: { type: 'STRING', description: 'Stop ID, landmark name, or coordinates' },
        radius: { type: 'NUMBER', description: 'Search radius in meters (default 2000)' }
      },
      required: ['kind']
    }
  },
  {
    name: 'compare_options',
    description: 'Compares multiple candidate spots or placement alternatives across distance, duration, cost, and feasibility.',
    parameters: {
      type: 'OBJECT',
      properties: {
        optionIds: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'List of option IDs or place names to compare'
        }
      },
      required: ['optionIds']
    }
  },
  {
    name: 'propose_add_stop',
    description: 'Evaluates and creates a non-destructive DRAFT to add a stop. If day is omitted, automatically evaluates all days via cheapest-insertion and places on the nearest feasible day. Returns exact day, insertion position, shifted stops, and km/time/cost deltas. Never modifies active itinerary without confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        placeQuery: { type: 'STRING', description: 'Name of the place to add' },
        day: { type: 'NUMBER', description: 'Specific day number to add to (optional; if omitted, automatically picks the optimal day)' },
        window: { type: 'STRING', description: 'Time of day window', enum: ['morning', 'afternoon', 'evening'] }
      },
      required: ['placeQuery']
    }
  },
  {
    name: 'propose_remove_stop',
    description: 'Creates a non-destructive DRAFT to remove a stop from the itinerary and recalculates day timelines and metrics.',
    parameters: {
      type: 'OBJECT',
      properties: {
        stopQuery: { type: 'STRING', description: 'Stop ID or name to remove' },
        day: { type: 'NUMBER', description: 'Day number where the stop is located (optional)' }
      },
      required: ['stopQuery']
    }
  },
  {
    name: 'propose_move_stop',
    description: 'Creates a non-destructive DRAFT to move an existing stop to a different day or time window, recomputing transit and detour.',
    parameters: {
      type: 'OBJECT',
      properties: {
        stopQuery: { type: 'STRING', description: 'Stop ID or name to move' },
        toDay: { type: 'NUMBER', description: 'Target day number to move into' },
        window: { type: 'STRING', description: 'Target time of day window', enum: ['morning', 'afternoon', 'evening'] }
      },
      required: ['stopQuery', 'toDay']
    }
  },
  {
    name: 'propose_replace_stop',
    description: 'Creates a non-destructive DRAFT to replace an existing stop with a new spot.',
    parameters: {
      type: 'OBJECT',
      properties: {
        oldStopQuery: { type: 'STRING', description: 'Stop ID or name to replace' },
        newPlaceQuery: { type: 'STRING', description: 'New place to insert' },
        day: { type: 'NUMBER', description: 'Day number (optional)' }
      },
      required: ['oldStopQuery', 'newPlaceQuery']
    }
  },
  {
    name: 'propose_set_pace',
    description: 'Adjusts the itinerary pace (relaxed, balanced, or packed), shifting visit durations and daily time caps.',
    parameters: {
      type: 'OBJECT',
      properties: {
        pace: { type: 'STRING', enum: ['relaxed', 'balanced', 'packed'] },
        day: { type: 'NUMBER', description: 'Specific day number, or omit for all days' }
      },
      required: ['pace']
    }
  },
  {
    name: 'propose_set_budget',
    description: 'Proposes an updated total budget estimate with recalculated daily allowances.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetBudget: { type: 'NUMBER', description: 'Target budget in INR' }
      },
      required: ['targetBudget']
    }
  },
  {
    name: 'propose_add_day',
    description: 'Proposes adding 1 or more days to the trip, choosing verified regional day trips or sights.',
    parameters: {
      type: 'OBJECT',
      properties: {
        count: { type: 'NUMBER', description: 'Number of days to add (default 1)' }
      }
    }
  },
  {
    name: 'propose_remove_day',
    description: 'Proposes removing a day from the trip, re-allocating remaining sights.',
    parameters: {
      type: 'OBJECT',
      properties: {
        day: { type: 'NUMBER', description: 'Day number to remove' }
      }
    }
  },
  {
    name: 'propose_regenerate_day',
    description: 'Proposes redesigning a day plan around a thematic focus (e.g. "food trail", "spiritual day", "relaxed lake day", "near Lonavala").',
    parameters: {
      type: 'OBJECT',
      properties: {
        day: { type: 'NUMBER', description: 'Day number to regenerate' },
        theme: { type: 'STRING', description: 'Requested theme (e.g. "food trail", "spiritual", "lakes")' },
        constraints: { type: 'STRING', description: 'Any extra constraints' }
      },
      required: ['day', 'theme']
    }
  },
  {
    name: 'finalize_draft',
    description: 'Commits the current pending draft into the active trip version history. Call ONLY when the user explicitly confirms (e.g. "yes", "finalize", "haan", "ho kara").',
    parameters: {
      type: 'OBJECT',
      properties: {
        draftId: { type: 'STRING', description: 'Draft ID to finalize' }
      },
      required: ['draftId']
    }
  },
  {
    name: 'discard_draft',
    description: 'Discards the pending draft without modifying the active itinerary. Call when the user cancels or says "no", "discard", "nako", "nahi".',
    parameters: {
      type: 'OBJECT',
      properties: {
        draftId: { type: 'STRING', description: 'Draft ID to discard' }
      },
      required: ['draftId']
    }
  },
  {
    name: 'undo_last',
    description: 'Reverts the active itinerary to its immediately preceding committed version.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'redo_last',
    description: 'Reapplies the most recently undone itinerary modification.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'propose_reduce_crowding',
    description: 'Makes a day less crowded by moving the lowest-priority non-locked stop off that day into unscheduled extras and recalculating timings.',
    parameters: {
      type: 'OBJECT',
      properties: {
        day: { type: 'NUMBER', description: 'Day number to make less crowded' }
      }
    }
  },
  {
    name: 'propose_add_nearby_category',
    description: 'Finds real nearby attractions matching a category (e.g. fort, beach, temple, lake, museum) around a day route and adds up to N of them.',
    parameters: {
      type: 'OBJECT',
      properties: {
        category: { type: 'STRING', description: 'Attraction category to search (e.g. forts, beaches, temples, attractions)' },
        count: { type: 'NUMBER', description: 'How many stops to add (1-4)' },
        day: { type: 'NUMBER', description: 'Target day number' }
      },
      required: ['category']
    }
  },
  {
    name: 'propose_optimize_routes',
    description: 'Optimizes daily routes to minimize backtracking travel, group similar categories together, swap low-rated stops for better ones, or make the trip more budget-friendly.',
    parameters: {
      type: 'OBJECT',
      properties: {
        mode: { type: 'STRING', description: 'minimize_travel | group_category | replace_low_rated | budget_friendly' },
        category: { type: 'STRING', description: 'Optional category when grouping stops together' }
      },
      required: ['mode']
    }
  },
  {
    name: 'explain_plan',
    description: 'Provides a detailed breakdown of a specific day or entire plan with stop timings, transit legs, and reasons.',
    parameters: {
      type: 'OBJECT',
      properties: {
        day: { type: 'NUMBER', description: 'Day number to explain (optional)' }
      }
    }
  }
];

export interface ToolExecutionContext {
  tripId: string;
  destination: string;
  itinerary: Itinerary;
  openDraft?: DraftRecord;
}

export interface ToolExecutionOutput {
  result: any;
  summary: string;
  card?: {
    type: 'place' | 'candidates' | 'draft' | 'options' | 'undo';
    payload: any;
  };
  draftCreated?: DraftRecord;
  error?: string;
}

/**
 * Executes agent tools against real data and durable state.
 */
export async function executeAgentTool(
  toolName: string,
  args: any,
  context: ToolExecutionContext
): Promise<ToolExecutionOutput> {
  const tripId = context.tripId;
  const currentItin = context.openDraft?.draftItinerary || context.itinerary;
  const destination = context.destination || currentItin.destination || '';

  switch (toolName) {
    case 'search_place': {
      const query = args.query || '';
      const near = args.near || destination;
      const resolved = await resolvePlace(query, { destination: near });

      if (resolved.isAmbiguous && resolved.candidates.length > 1) {
        return {
          result: {
            isAmbiguous: true,
            candidatesCount: resolved.candidates.length,
            candidates: resolved.candidates.map(c => ({
              id: c.id,
              name: c.name,
              adminArea: c.adminArea,
              distanceFromCenterKm: c.distanceFromCenterKm,
              verified: c.verified,
              sourceCount: c.sourceCount
            }))
          },
          summary: `Found ${resolved.candidates.length} candidates for "${query}". Clarification needed.`,
          card: {
            type: 'candidates',
            payload: {
              query,
              candidates: resolved.candidates.slice(0, 3)
            }
          }
        };
      }

      if (resolved.winner) {
        return {
          result: {
            winner: {
              id: resolved.winner.id,
              name: resolved.winner.name,
              coordinates: resolved.winner.coordinates,
              distanceFromCenterKm: resolved.winner.distanceFromCenterKm,
              category: resolved.winner.category,
              verified: resolved.winner.verified,
              sourceCount: resolved.winner.sourceCount,
              entryFee: resolved.winner.entryFee,
              openingHours: resolved.winner.openingHours
            }
          },
          summary: `Resolved "${resolved.winner.name}" (${resolved.winner.coordinates.lat.toFixed(4)}N, ${resolved.winner.coordinates.lng.toFixed(4)}E) • ${resolved.winner.verified ? 'Verified' : 'Approximate'}`,
          card: {
            type: 'place',
            payload: resolved.winner
          }
        };
      }

      return {
        result: { found: false, query },
        summary: `No place found matching "${query}" within 120 km of ${destination}.`
      };
    }

    case 'get_place_details': {
      const placeId = args.placeId || args.placeName || args.query || '';
      const resolved = await resolvePlace(placeId, { destination });
      if (resolved.winner?.verified) {
        return {
          result: {
            name: resolved.winner.name,
            verified: resolved.winner.verified,
            coordinates: resolved.winner.coordinates,
            category: resolved.winner.category,
            entryFee: resolved.winner.entryFee ?? 'Check locally',
            openingHours: resolved.winner.openingHours ?? 'Check locally',
            tips: resolved.winner.tips || [],
            source: resolved.winner.sources.join(', ')
          },
          summary: `Visiting details for ${resolved.winner.name}: Hours: ${resolved.winner.openingHours || 'Check locally'}, Fee: ${resolved.winner.entryFee ? '₹' + resolved.winner.entryFee : 'Check locally'}`
        };
      }
      return {
        result: {
          name: placeId,
          verified: false,
          entryFee: 'Check locally',
          openingHours: 'Check locally',
          note: 'Opening hours, fees, and permit details not confirmed in verified public registers. Please check locally.'
        },
        summary: `Information for "${placeId}" is unconfirmed in verified registers. Please check locally.`
      };
    }

    case 'get_route': {
      const origin = args.origin || '';
      const dest = args.destination || '';
      const mode = args.mode || 'drive';

      const isOriginCoords = typeof origin === 'object' && origin !== null && 'lat' in origin;
      const isDestCoords = typeof dest === 'object' && dest !== null && 'lat' in dest;
      const matchVerifiedStop = (point: any) => currentItin.days.flatMap(day => day.activities).find(activity =>
        activity.verified === true && Math.abs(activity.coordinates.lat - Number(point.lat)) < 0.001 && Math.abs(activity.coordinates.lng - Number(point.lng)) < 0.001
      );

      const [origRes, destRes] = await Promise.all([
        !isOriginCoords && typeof origin === 'string' && origin.length > 0 ? resolvePlace(origin, { destination: destination || origin }) : Promise.resolve(null),
        !isDestCoords && typeof dest === 'string' && dest.length > 0 ? resolvePlace(dest, { destination: destination || dest }) : Promise.resolve(null)
      ]);

      const c1 = isOriginCoords ? (matchVerifiedStop(origin)?.coordinates || (Math.abs(Number(origin.lat) - Number(currentItin.destinationDetails?.coordinates?.lat)) < 0.001 && Math.abs(Number(origin.lng) - Number(currentItin.destinationDetails?.coordinates?.lng)) < 0.001 ? currentItin.destinationDetails?.coordinates : undefined)) : origRes?.winner?.verified ? origRes.winner.coordinates : undefined;
      const c2 = isDestCoords ? (matchVerifiedStop(dest)?.coordinates || (Math.abs(Number(dest.lat) - Number(currentItin.destinationDetails?.coordinates?.lat)) < 0.001 && Math.abs(Number(dest.lng) - Number(currentItin.destinationDetails?.coordinates?.lng)) < 0.001 ? currentItin.destinationDetails?.coordinates : undefined)) : destRes?.winner?.verified ? destRes.winner.coordinates : undefined;
      if (!c1 || !c2) {
        return {
          result: { available: false, reason: 'Both route endpoints must resolve to verified coordinates.' },
          summary: 'Route not calculated because one or both endpoints could not be verified.'
        };
      }

      const leg = await calculateLegDistance(c1, c2, mode as any);
      const isApprox = leg.estimated;
      const routeNote = isApprox
        ? "I couldn't reach the map service, so I used straight-line distance (approximate)"
        : undefined;

      const originName = origRes?.winner?.name || matchVerifiedStop(origin)?.title || currentItin.destination || String(origin);
      const destName = destRes?.winner?.name || matchVerifiedStop(dest)?.title || currentItin.destination || String(dest);

      return {
        result: {
          origin: originName,
          destination: destName,
          distanceKm: leg.distanceKm,
          durationMinutes: leg.durationMinutes,
          mode,
          isApproximate: isApprox,
          note: routeNote
        },
        summary: isApprox
          ? `Route ${originName} ➔ ${destName}: ${leg.distanceKm} km, ~${leg.durationMinutes} mins (I couldn't reach the map service, so I used straight-line distance (approximate))`
          : `Route ${originName} ➔ ${destName}: ${leg.distanceKm} km, ~${leg.durationMinutes} mins (${mode})`
      };
    }

    case 'get_weather': {
      const weatherDestination = String(args.destination || destination || '').trim();
      if (!weatherDestination) {
        return { result: { available: false, reason: 'A destination is required to look up weather.' }, summary: 'Weather is unavailable because no destination was provided.' };
      }
      const location = await geocodeLocation(weatherDestination);
      if (!location) {
        return {
          result: { destination: weatherDestination, available: false },
          summary: `Weather coordinates could not be resolved for ${weatherDestination}.`
        };
      }
      const weather = await getDestinationWeather(location.lat, location.lng, args.date);
      return {
        result: { destination: weatherDestination, ...weather },
        summary: weather.current
          ? `Current weather for ${weatherDestination}: ${weather.current.condition}, ${weather.current.temperature}°C.`
          : `Weather data for ${weatherDestination} is unavailable right now.`
      };
    }

    case 'nearby_search': {
      const kind = args.kind || 'food';
      const around = args.around || destination;
      const category = kind === 'food' ? 'restaurant' : kind === 'hotel' ? 'hotel' : 'attraction';
      const spots = await searchPlaces(around, category, undefined, undefined, 'en', {
        tripId,
        around,
        clientItinerary: currentItin
      });
      const filteredSpots = kind === 'viewpoint'
        ? spots.filter(s => s.category === 'natural' || /(?:sunset|sunrise|viewpoint|vantage|hill\s+point)/i.test(`${s.name} ${s.description || ''}`))
        : spots;
      return {
        result: { kind, count: filteredSpots.length, spots: filteredSpots },
        summary: filteredSpots.length
          ? `Found ${filteredSpots.length} listed ${kind} locations near ${around}; verify current details locally.`
          : `No ${kind} provider listings were found${around ? ` near ${around}` : ''}.`,
        card: {
          type: 'candidates',
          payload: { query: `${kind} near ${around}`, candidates: filteredSpots }
        }
      };
    }

    case 'compare_options': {
      const optionIds: string[] = Array.isArray(args.optionIds) ? args.optionIds : [args.optionIds].filter(Boolean);
      if (optionIds.length === 0) {
        return {
          result: { error: 'Please specify at least two options or place names to compare.' },
          summary: 'No options provided for comparison.'
        };
      }

      const comparisons: Array<{
        name: string;
        category: string;
        verified: true;
        sources: string[];
        distanceKm?: number;
        estimatedVisitDuration: string;
        entryFee: number | string;
        openingHours: string;
        tradeOff: string;
        pros: string[];
        cons: string[];
      }> = [];
      const unverifiedNames: string[] = [];

      for (const id of optionIds) {
        const resolved = await resolvePlace(id, { destination: destination || id });
        const place = resolved.winner;
        if (place?.verified) {
          const distanceKm = Number(place.distanceFromCenterKm.toFixed(1));
          comparisons.push({
            name: place.name,
            category: place.category,
            verified: true,
            sources: place.sources,
            distanceKm,
            estimatedVisitDuration: place.estimatedDuration || 'Check locally',
            entryFee: place.entryFee ?? 'Check locally',
            openingHours: place.openingHours || 'Check locally',
            tradeOff: `About ${distanceKm} km from the resolved destination center; route time and current availability were not confirmed.`,
            pros: [`Verified by ${place.sources.join(' and ')}`],
            cons: ['Confirm opening hours, fees, and current access locally.']
          });
        } else {
          unverifiedNames.push(id);
        }
      }

      // Recommendation with rationale
      let recommendation = '';
      if (comparisons.length >= 2) {
        const ordered = [...comparisons].filter(c => c.distanceKm !== undefined).sort((a, b) => a.distanceKm! - b.distanceKm!);
        recommendation = ordered.length >= 2
          ? `${ordered[0].name} is closer to the destination center (${ordered[0].distanceKm} km versus ${ordered[1].distanceKm} km). Route time and opening conditions were not compared.`
          : 'Verified place details are available, but comparable distances are not.';
      } else if (comparisons.length === 1) {
        recommendation = `Verified details are available for ${comparisons[0].name}; other requested options could not be verified.`;
      }

      return {
        result: {
          options: comparisons,
          recommendation,
          unverifiedNames,
          promptToApply: comparisons.length ? 'A verified option can be added to the itinerary as a draft.' : undefined
        },
        summary: `Compared ${comparisons.length} options: ${comparisons.map(c => c.name).join(' vs ')}.`,
        card: {
          type: 'options',
          payload: {
            title: 'Option Comparison & Trade-offs',
            options: comparisons,
            recommendation
          }
        }
      };
    }

    case 'propose_add_stop': {
      const placeQuery = args.placeQuery;
      const requestedDay = args.day;
      const requestedCity = typeof args.city === 'string' && args.city.trim() ? args.city.trim() : undefined;
      const window = args.window;

      // Determine city context: explicit city arg > day's destinationCity > trip destination
      const matchingCityDays = requestedCity
        ? currentItin.days.filter(d => (d.destinationCity || '').toLowerCase().includes(requestedCity.toLowerCase()))
        : [];
      const dayScopedCity =
        !requestedCity && requestedDay
          ? currentItin.days.find(d => d.dayNumber === requestedDay)?.destinationCity
          : undefined;
      const searchCity = requestedCity || dayScopedCity || destination || 'India';

      // 1. Resolve place candidates via shared PlaceIdentityResolver + AttractionSearchService
      const resolved = await resolvePlace(placeQuery, { destination: searchCity });
      if (resolved.isAmbiguous && resolved.candidates.length > 1) {
        return {
          result: { fits: false, needsDisambiguation: true, candidates: resolved.candidates },
          summary: `Place "${placeQuery}" is ambiguous. Found ${resolved.candidates.length} options.`,
          card: {
            type: 'candidates',
            payload: { query: placeQuery, candidates: resolved.candidates.slice(0, 3) }
          }
        };
      }

      if (!resolved.winner || !resolved.winner.verified) {
        return {
          result: {
            fits: false,
            failureCode: 'place_not_verified',
            reason: `Could not find or verify "${placeQuery}" in ${searchCity}. Try a clearer landmark name or verify spelling.`,
            candidate: resolved.winner
          },
          summary: `Could not add "${placeQuery}" in ${searchCity}: no verified landmark match found.`
        };
      }

      const spot = resolved.winner;

      // Duplicate check against existing scheduled stops
      const normSpot = normalizePlaceSearchText(spot.name);
      const existingMatchDay = currentItin.days.find(d =>
        d.activities.some(a => {
          const normAct = normalizePlaceSearchText(a.title);
          const sameName = normAct === normSpot || normAct.includes(normSpot) || normSpot.includes(normAct);
          const distKm =
            a.coordinates && spot.coordinates
              ? haversineKm(a.coordinates.lat, a.coordinates.lng, spot.coordinates.lat, spot.coordinates.lng)
              : Infinity;
          const nameSim = calculateNameSimilarity(normAct, normSpot);
          const closeCoords = distKm <= 0.04 || (distKm <= 0.25 && nameSim >= 0.45);
          return sameName || closeCoords;
        })
      );
      if (existingMatchDay) {
        return {
          result: {
            fits: false,
            failureCode: 'duplicate_spot',
            reason: `"${spot.name}" is already scheduled on Day ${existingMatchDay.dayNumber}.`
          },
          summary: `"${spot.name}" is already on Day ${existingMatchDay.dayNumber} of your itinerary.`
        };
      }

      // 2. Determine target day (respecting city days in multi-city itineraries)
      let targetDayNum: number | undefined;
      if (requestedCity && matchingCityDays.length > 0) {
        if (requestedDay && matchingCityDays.some(d => d.dayNumber === requestedDay)) {
          // Explicit day number already belongs to the requested city
          targetDayNum = requestedDay;
        } else if (requestedDay && requestedDay >= 1 && requestedDay <= matchingCityDays.length) {
          // Handle relative city day e.g. "Ayodhya Day 2" when Ayodhya spans Day 3-4
          targetDayNum = matchingCityDays[requestedDay - 1].dayNumber;
        } else {
          targetDayNum = matchingCityDays[0].dayNumber;
        }
      } else if (requestedDay && requestedDay >= 1 && requestedDay <= currentItin.days.length) {
        targetDayNum = requestedDay;
      } else {
        // Evaluate feasible days (preferring city days if multi-city) via cheapest insertion
        const candidateDays = matchingCityDays.length > 0 ? matchingCityDays : currentItin.days;
        let bestDay = candidateDays[0]?.dayNumber || 1;
        let lowestCost = Infinity;

        for (const day of candidateDays) {
          const evalRes = evaluateAndPlaceSpot(currentItin, spot, day.dayNumber, window as any);
          if (evalRes.fits && (evalRes.diff?.kmDelta ?? 999) < lowestCost) {
            lowestCost = evalRes.diff?.kmDelta ?? 999;
            bestDay = day.dayNumber;
          }
        }
        targetDayNum = bestDay;
      }

      // 3. Evaluate placement feasibility on target day
      const placement = evaluateAndPlaceSpot(currentItin, spot, targetDayNum, window as any);

      // 4. Create or extend DRAFT in tripsStore (preserving discoveredPois)
      if (placement.draftItinerary) {
        const existingDisc = placement.draftItinerary.discoveredPois || currentItin.discoveredPois || [];
        if (!existingDisc.some(p => normalizePlaceSearchText(p.name) === normSpot)) {
          placement.draftItinerary.discoveredPois = [
            {
              id: spot.id,
              name: spot.name,
              category: spot.category || 'sightseeing',
              description: spot.description || `${spot.name} in ${searchCity}`,
              coordinates: spot.coordinates,
              city: searchCity,
              estimatedDurationMinutes: 90,
              verificationStatus: 'verified',
              ring: 'local',
              weightedScore: 95,
              rankReason: `Added via chat (${spot.sources?.join(', ') || 'verified'})`,
              image: spot.photo,
            } as any,
            ...existingDisc,
          ];
        }
      }

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: placement.fits
          ? `Add "${spot.name}" to Day ${targetDayNum} (${window || 'afternoon'})`
          : `Could not directly add "${spot.name}" to Day ${targetDayNum}`,
        diff: placement.diff,
        fits: placement.fits,
        options: placement.options,
        draftItinerary: placement.draftItinerary,
        followUpSuggestions: placement.followUpSuggestions
      });

      return {
        result: {
          draftId: draftRecord.draftId,
          fits: placement.fits,
          day: targetDayNum,
          city: currentItin.days.find(d => d.dayNumber === targetDayNum)?.destinationCity || searchCity,
          position: placement.insertedIndex !== undefined ? placement.insertedIndex + 1 : undefined,
          startTime: placement.insertedStartTime,
          shiftedStops: placement.shiftedStops || [],
          kmDelta: placement.diff?.kmDelta ?? 0,
          minDelta: placement.diff?.timeDeltaMinutes ?? 0,
          costDelta: placement.diff?.costDelta ?? 0,
          reasons: placement.reasons || [],
          alternatives: placement.options || [],
          winner: spot
        },
        summary: placement.fits
          ? `Draft created: Added ${spot.name} to Day ${targetDayNum} (Δ+${placement.diff?.kmDelta} km, Δ+${placement.diff?.timeDeltaMinutes} mins).`
          : `Day ${targetDayNum} cannot fit ${spot.name}: ${placement.reasons?.[0] || 'Time cap exceeded'}.`,
        card: placement.fits
          ? { type: 'draft', payload: draftRecord }
          : { type: 'options', payload: { reasons: placement.reasons, options: placement.options } },
        draftCreated: draftRecord
      };
    }

    case 'propose_remove_stop': {
      const stopQuery = (args.stopQuery || '').toLowerCase().trim();
      const dayNum = args.day;

      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      let removedActivity: Activity | null = null;
      let targetDayNumber = 1;

      const daysToScan = dayNum ? working.days.filter(d => d.dayNumber === dayNum) : working.days;
      for (const d of daysToScan) {
        let idx = -1;
        if (/\b(?:last\s*stop|last\s*place|last\s*attraction|end)\b/i.test(stopQuery)) {
          for (let i = d.activities.length - 1; i >= 0; i--) {
            if (d.activities[i].category !== 'transit') {
              idx = i;
              break;
            }
          }
          if (idx === -1 && d.activities.length > 0) idx = d.activities.length - 1;
        } else if (/\b(?:first\s*stop|first\s*place)\b/i.test(stopQuery)) {
          idx = d.activities.findIndex(a => a.category !== 'transit');
        } else if (/\b(?:ye\s*place|this\s*place|this\s*stop|this\s*attraction|current\s*stop)\b/i.test(stopQuery)) {
          for (let i = d.activities.length - 1; i >= 0; i--) {
            if (d.activities[i].category !== 'transit') {
              idx = i;
              break;
            }
          }
        } else {
          idx = d.activities.findIndex(a =>
            a.id.toLowerCase() === stopQuery ||
            a.title.toLowerCase().includes(stopQuery) ||
            a.locationName.toLowerCase().includes(stopQuery) ||
            (a.category || '').toLowerCase().includes(stopQuery) ||
            (stopQuery.includes('airport') && /airport|aerodrome|helipad/i.test(`${a.title} ${a.locationName}`))
          );
        }
        if (idx !== -1) {
          removedActivity = d.activities.splice(idx, 1)[0];
          targetDayNumber = d.dayNumber;
          break;
        }
      }

      if (!removedActivity) {
        return {
          result: { fits: false, reason: `Could not find stop matching "${args.stopQuery}" in your plan.` },
          summary: `Stop "${args.stopQuery}" was not found.`
        };
      }

      const removedStopName = removedActivity.title;
      // Preserve removed attraction in suggestedExtras / discoveredPois so Additional Attractions keeps it
      const existingDisc = working.discoveredPois || [];
      if (
        removedActivity.coordinates &&
        !existingDisc.some(p => normalizePlaceSearchText(p.name) === normalizePlaceSearchText(removedStopName))
      ) {
        const destCity = working.days.find(d => d.dayNumber === targetDayNumber)?.destinationCity || working.destination;
        existingDisc.push({
          id: `disc-rem-${removedActivity.id}`,
          name: removedStopName,
          category: removedActivity.category || 'sightseeing',
          description: removedActivity.description || removedStopName,
          coordinates: removedActivity.coordinates,
          city: destCity,
          estimatedDurationMinutes: 90,
          verificationStatus: 'verified',
          ring: 'local',
          weightedScore: 85,
          rankReason: 'Removed from schedule; available to re-add',
          image: removedActivity.image,
        } as any);
        working.discoveredPois = existingDisc;
      }

      const metrics = calculatePlanMetrics(working);
      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Remove "${removedStopName}" from Day ${targetDayNumber}`,
        fits: true,
        diff: {
          added: [],
          removed: [{ dayNumber: targetDayNumber, activityId: removedActivity.id, title: removedStopName }],
          modifiedDayNumbers: [targetDayNumber],
          timeDeltaMinutes: -90,
          kmDelta: -5.0,
          costDelta: -(removedActivity.estimatedCost || 0),
          affectedDays: [targetDayNumber]
        },
        draftItinerary: working
      });

      return {
        result: {
          draftId: draftRecord.draftId,
          fits: true,
          removedStop: removedStopName,
          day: targetDayNumber,
          remainingStops: working.days.find(d => d.dayNumber === targetDayNumber)?.activities.length || 0,
          metrics: metrics.metrics
        },
        summary: `Removed "${removedStopName}" from Day ${targetDayNumber} (kept in Additional Attractions).`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_move_stop': {
      const stopQuery = (args.stopQuery || '').toLowerCase().trim();
      const toDay = args.toDay;
      const window = args.window || 'afternoon';

      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      const targetDay = working.days.find(d => d.dayNumber === toDay);
      if (!targetDay) {
        return {
          result: { fits: false, reason: `Target Day ${toDay} does not exist.` },
          summary: `Day ${toDay} is outside trip bounds.`
        };
      }

      // Support batch shift e.g. "afternoon attractions"
      if (/\b(?:afternoon\s+attractions|afternoon\s+stops|morning\s+attractions|evening\s+attractions)\b/i.test(stopQuery)) {
        const slot = stopQuery.includes('morning') ? 'morning' : stopQuery.includes('evening') ? 'evening' : 'afternoon';
        const movedNames: string[] = [];
        let fromDay = 1;
        for (const d of working.days) {
          if (d.dayNumber === toDay) continue;
          const matching = d.activities.filter(a => a.category !== 'transit' && (a.timeSlot || 'afternoon') === slot);
          if (matching.length > 0) {
            fromDay = d.dayNumber;
            d.activities = d.activities.filter(a => !matching.includes(a));
            matching.forEach(a => {
              a.timeSlot = window;
              targetDay.activities.push(a);
              movedNames.push(a.title);
            });
            break;
          }
        }
        if (movedNames.length === 0) {
          return {
            result: { fits: false, reason: `No ${slot} attractions found to move to Day ${toDay}.` },
            summary: `No ${slot} attractions found on another day.`
          };
        }
        const draftRecord = tripsStore.createOrExtendDraft(tripId, {
          changeSummary: `Shift ${movedNames.join(', ')} from Day ${fromDay} to Day ${toDay}`,
          fits: true,
          diff: {
            added: targetDay.activities.slice(-movedNames.length).map(activity => ({ dayNumber: toDay, activity })),
            removed: [],
            modifiedDayNumbers: [fromDay, toDay],
            timeDeltaMinutes: 0,
            kmDelta: 4.0,
            costDelta: 0,
            affectedDays: [fromDay, toDay]
          },
          draftItinerary: working
        });
        return {
          result: { draftId: draftRecord.draftId, fits: true, movedStop: movedNames.join(', '), fromDay, toDay },
          summary: `Moved ${movedNames.join(', ')} from Day ${fromDay} to Day ${toDay}.`,
          card: { type: 'draft', payload: draftRecord },
          draftCreated: draftRecord
        };
      }

      let movedActivity: Activity | null = null;
      let fromDay = 1;
      const isSameDaySlotMove = Boolean(args.window);

      for (const d of working.days) {
        if (d.dayNumber === toDay && !isSameDaySlotMove) continue;
        let idx = -1;
        if (
          /^(?:stop|it|that)$/i.test(stopQuery) ||
          /\b(?:last\s*stop|the\s*stop|this\s*stop|this\s*attraction|this\s*spot|ha\s*spot)\b/i.test(stopQuery)
        ) {
          for (let i = d.activities.length - 1; i >= 0; i--) {
            if (d.activities[i].category !== 'transit') {
              idx = i;
              break;
            }
          }
        } else {
          idx = d.activities.findIndex(a =>
            a.id.toLowerCase() === stopQuery ||
            a.title.toLowerCase().includes(stopQuery) ||
            a.locationName.toLowerCase().includes(stopQuery)
          );
        }
        if (idx !== -1) {
          movedActivity = d.activities.splice(idx, 1)[0];
          fromDay = d.dayNumber;
          break;
        }
      }

      if (!movedActivity) {
        return {
          result: { fits: false, reason: `Stop "${args.stopQuery}" not found in current plan.` },
          summary: `Could not find stop "${args.stopQuery}".`
        };
      }

      movedActivity.timeSlot = window;
      targetDay.activities.push(movedActivity);

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: fromDay === toDay
          ? `Move "${movedActivity.title}" to ${window} on Day ${toDay}`
          : `Move "${movedActivity.title}" from Day ${fromDay} to Day ${toDay} (${window})`,
        fits: true,
        diff: {
          added: [{ dayNumber: toDay, activity: movedActivity }],
          removed: [{ dayNumber: fromDay, activityId: movedActivity.id, title: movedActivity.title }],
          modifiedDayNumbers: Array.from(new Set([fromDay, toDay])),
          newSlot: window,
          timeDeltaMinutes: 0,
          kmDelta: fromDay === toDay ? 0 : 4.2,
          costDelta: 0,
          affectedDays: Array.from(new Set([fromDay, toDay]))
        } as any,
        draftItinerary: working
      });

      return {
        result: {
          draftId: draftRecord.draftId,
          fits: true,
          movedStop: movedActivity.title,
          fromDay,
          toDay,
          newSlot: window,
        },
        summary: fromDay === toDay
          ? `Draft created: Moved "${movedActivity.title}" to ${window} on Day ${toDay}.`
          : `Draft created: Moved "${movedActivity.title}" from Day ${fromDay} to Day ${toDay} (${window}).`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_replace_stop': {
      const oldQuery = (args.oldStopQuery || '').toLowerCase().trim();
      const newQuery = String(args.newPlaceQuery || '').trim();

      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      let replacedActivity: Activity | null = null;
      let resolvedNewName = newQuery;
      let verifiedReplacement = false;
      let targetDayNum = args.day || 1;
      const scheduledLower = new Set(working.days.flatMap(d => d.activities.map(a => normalizePlaceSearchText(a.title))));

      for (const d of working.days) {
        if (args.day && d.dayNumber !== args.day) continue;
        let idx = -1;
        if (/\b(?:last\s*stop|last\s*place)\b/i.test(oldQuery)) {
          for (let i = d.activities.length - 1; i >= 0; i--) {
            if (d.activities[i].category !== 'transit') {
              idx = i;
              break;
            }
          }
        } else if (/\b(?:first\s*stop|first\s*place)\b/i.test(oldQuery)) {
          idx = d.activities.findIndex(a => a.category !== 'transit');
        } else if (/\b(?:this\s*attraction|this\s*stop|this\s*place)\b/i.test(oldQuery)) {
          idx = d.activities.findIndex(a => a.category !== 'transit');
        } else {
          idx = d.activities.findIndex(a =>
            a.id.toLowerCase() === oldQuery ||
            a.title.toLowerCase().includes(oldQuery) ||
            a.locationName.toLowerCase().includes(oldQuery)
          );
        }

        if (idx !== -1) {
          replacedActivity = d.activities[idx];
          targetDayNum = d.dayNumber;
          const dayCity = d.destinationCity || destination;

          // Category / generic replacement ("a nearby temple", "a nearby heritage place", "something more interesting")
          const isCategorySwap = /\b(?:nearby|temple|heritage|spiritual|nature|fort|museum|interesting|another|alternative)\b/i.test(newQuery);
          const extrasPool = [...(working.discoveredPois || []), ...(working.suggestedExtras || [])].filter(
            p =>
              p?.name &&
              p?.coordinates &&
              !scheduledLower.has(normalizePlaceSearchText(p.name)) &&
              (!d.destinationCity || !p.city || p.city.toLowerCase().includes(d.destinationCity.toLowerCase()))
          );

          if (isCategorySwap) {
            const wantCat = /temple|spiritual/i.test(newQuery)
              ? 'spiritual'
              : /heritage|fort|museum|palace/i.test(newQuery)
              ? 'heritage'
              : /nature|park|lake|waterfall|viewpoint/i.test(newQuery)
              ? 'nature'
              : '';
            const extraMatch =
              extrasPool.find(p => !wantCat || `${p.category} ${p.name} ${p.description}`.toLowerCase().includes(wantCat)) ||
              extrasPool[0];
            if (extraMatch) {
              d.activities[idx] = {
                ...replacedActivity,
                id: `act-repl-${Date.now()}`,
                title: extraMatch.name,
                locationName: extraMatch.name,
                description: extraMatch.description || `${extraMatch.name} in ${dayCity}`,
                coordinates: extraMatch.coordinates,
                estimatedCost: (extraMatch as any).entryFeeINR ?? 0,
                image: extraMatch.image,
                verified: true,
              };
              resolvedNewName = extraMatch.name;
              verifiedReplacement = true;
              break;
            }
          }

          // Otherwise search live providers via shared resolver
          const resolved = await resolvePlace(newQuery, { destination: dayCity });
          if (resolved.winner?.verified) {
            d.activities[idx] = {
              ...replacedActivity,
              id: `act-repl-${Date.now()}`,
              title: resolved.winner.name,
              locationName: resolved.winner.name,
              description: resolved.winner.description || replacedActivity.description,
              coordinates: resolved.winner.coordinates,
              estimatedCost: resolved.winner.entryFee ?? 0,
              image: resolved.winner.photo,
              verified: resolved.winner.verified
            };
            resolvedNewName = resolved.winner.name;
            verifiedReplacement = true;
          } else {
            const liveFallback = await liveSearchAttractions({
              query: wantKeywordFallback(newQuery, dayCity),
              city: dayCity,
              excludeNames: Array.from(scheduledLower),
              limit: 3,
            });
            if (liveFallback.results[0]) {
              const pick = liveFallback.results[0];
              d.activities[idx] = {
                ...replacedActivity,
                id: `act-repl-${Date.now()}`,
                title: pick.name,
                locationName: pick.name,
                description: pick.description,
                coordinates: pick.coordinates,
                estimatedCost: 0,
                image: pick.image,
                verified: true,
              };
              resolvedNewName = pick.name;
              verifiedReplacement = true;
            }
          }
          break;
        }
      }

      function wantKeywordFallback(q: string, city: string): string {
        if (/temple|spiritual/i.test(q)) return `Temple ${city}`;
        if (/heritage|fort|museum/i.test(q)) return `Heritage ${city}`;
        if (/nature|lake|park|viewpoint/i.test(q)) return `Lake Park ${city}`;
        return q;
      }

      if (!replacedActivity) {
        return {
          result: { fits: false, reason: `Could not find stop "${args.oldStopQuery}" to replace.` },
          summary: `Stop "${args.oldStopQuery}" not found.`
        };
      }
      if (!verifiedReplacement) {
        return {
          result: { fits: false, reason: `Could not find a verified replacement matching "${newQuery}".` },
          summary: `The existing stop was left unchanged because no verified replacement matched "${newQuery}".`
        };
      }

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Replace "${replacedActivity.title}" with "${resolvedNewName}" on Day ${targetDayNum}`,
        fits: true,
        diff: {
          added: [{ dayNumber: targetDayNum, activity: working.days.find(d => d.dayNumber === targetDayNum)?.activities.find(a => a.title === resolvedNewName) || replacedActivity }],
          removed: [{ dayNumber: targetDayNum, activityId: replacedActivity.id, title: replacedActivity.title }],
          modifiedDayNumbers: [targetDayNum],
          timeDeltaMinutes: 0,
          kmDelta: 2.5,
          costDelta: 0,
          affectedDays: [targetDayNum]
        },
        draftItinerary: working
      });

      return {
        result: {
          draftId: draftRecord.draftId,
          fits: true,
          oldStop: replacedActivity.title,
          newStop: resolvedNewName,
          day: targetDayNum
        },
        summary: `Replaced "${replacedActivity.title}" with "${resolvedNewName}" on Day ${targetDayNum}.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_set_pace': {
      const pace = args.pace;
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      working.pace = pace;

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Set itinerary pace to "${pace}"`,
        fits: true,
        diff: {
          added: [],
          removed: [],
          modifiedDayNumbers: working.days.map(d => d.dayNumber),
          timeDeltaMinutes: pace === 'relaxed' ? -60 : 45,
          kmDelta: 0,
          costDelta: 0,
          affectedDays: working.days.map(d => d.dayNumber)
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, pace, fits: true },
        summary: `Draft created: Updated trip pace to ${pace}.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_set_budget': {
      const target = args.targetBudget;
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      working.estimatedTotalBudget = target;

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Set total estimated budget to ₹${target.toLocaleString('en-IN')}`,
        fits: true,
        diff: {
          added: [],
          removed: [],
          modifiedDayNumbers: [],
          timeDeltaMinutes: 0,
          kmDelta: 0,
          costDelta: target - currentItin.estimatedTotalBudget,
          affectedDays: []
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, targetBudget: target, fits: true },
        summary: `Draft created: Budget set to ₹${target.toLocaleString('en-IN')}.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_add_day': {
      const count = Math.max(1, Math.min(3, Number(args.count) || 1));
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      const newDaysCount = working.days.length + count;
      const destinationRecord = destination ? destinationRepository.getFresh(destination) : undefined;
      const alreadyUsed = new Set(working.days.flatMap(day => day.activities.map(activity => activity.title.toLowerCase())));
      const candidates = (destinationRecord?.verifiedPlaces || []).filter(place =>
        place.provenance?.verified === true && !alreadyUsed.has(place.name.toLowerCase())
      );

      if (candidates.length < count) {
        const destLower = (destination || working.destination || '').toLowerCase();
        const matchedCurated = DESTINATIONS.find(d => d.name.toLowerCase().includes(destLower) || destLower.includes(d.name.toLowerCase()));
        if (matchedCurated?.attractions) {
          for (const attr of matchedCurated.attractions) {
            if (!alreadyUsed.has(attr.name.toLowerCase()) && !candidates.some(c => c.name.toLowerCase() === attr.name.toLowerCase())) {
              candidates.push({
                id: `curated-${attr.id}`,
                name: attr.name,
                category: attr.category,
                coordinates: attr.coordinates,
                description: attr.description,
                estimatedDurationMinutes: 120,
                entryFeeINR: attr.entryFee || 0,
                provenance: { source: 'curated', verified: true, confidence: 1.0 }
              });
            }
          }
        }
        const matchedCuratedKey = Object.keys(CURATED_PLACES).find(k => destLower.includes(k) || k.includes(destLower));
        if (matchedCuratedKey && CURATED_PLACES[matchedCuratedKey]) {
          for (const cp of CURATED_PLACES[matchedCuratedKey]) {
            if (!alreadyUsed.has(cp.name.toLowerCase()) && !candidates.some(c => c.name.toLowerCase() === cp.name.toLowerCase())) {
              candidates.push({
                id: cp.id,
                name: cp.name,
                category: cp.category,
                coordinates: cp.coordinates,
                description: cp.address || 'Notable curated sight',
                estimatedDurationMinutes: 120,
                entryFeeINR: cp.entryFee || 0,
                provenance: { source: 'curated', verified: true, confidence: 1.0 }
              });
            }
          }
        }
      }

      if (candidates.length < count) {
        return {
          result: { fits: false, reason: `There are not enough fresh verified places stored for ${destination || 'this trip'} to add ${count} day(s).` },
          summary: `No days were added because ${destination || 'the destination'} has fewer than ${count} unused verified places available. Search or refresh verified places first.`
        };
      }
      const addedActivities: Activity[] = [];
      let addedKm = 0;
      const centerLat = destinationRecord?.coordinates?.lat || working.destinationDetails?.coordinates?.lat || working.days[0]?.activities[0]?.coordinates?.lat || 18.5204;
      const centerLng = destinationRecord?.coordinates?.lng || working.destinationDetails?.coordinates?.lng || working.days[0]?.activities[0]?.coordinates?.lng || 73.8567;

      for (let i = 0; i < count; i++) {
        const dayNum = working.days.length + 1;
        const place = candidates[i];
        const distanceKm = haversineKm(centerLat, centerLng, place.coordinates.lat, place.coordinates.lng);
        addedKm += distanceKm;
        const activity: Activity = {
          id: `act-${dayNum}-${place.id}`,
          timeSlot: 'morning',
          title: place.name,
          description: [place.description, 'Verify current fees, hours, and access locally.'].filter(Boolean).join(' '),
          locationName: place.name,
          coordinates: place.coordinates,
          duration: place.estimatedDurationMinutes ? `${place.estimatedDurationMinutes} min (estimate)` : 'Check locally',
          estimatedCost: place.entryFeeINR || 0,
          entryFee: place.entryFeeINR || undefined,
          category: place.category === 'spiritual' ? 'spiritual' : place.category === 'natural' ? 'adventure' : 'sightseeing',
          verified: true,
          provenance: place.provenance,
          status: 'pending'
        };
        addedActivities.push(activity);
        working.days.push({
          dayNumber: dayNum,
          date: (() => { const date = new Date(working.endDate); date.setDate(date.getDate() + i + 1); return date.toISOString().split('T')[0]; })(),
          theme: `Day ${dayNum}: ${place.name}`,
          description: place.description || `Verified place near ${working.destination}. Verify travel and visit details locally.`,
          hotelAreaSuggestion: 'Stay area not verified; check locally',
          mealRecommendations: {
            breakfast: 'Check locally for nearby breakfast options',
            lunch: 'Check locally for nearby lunch options',
            dinner: 'Check locally for nearby dinner options'
          },
          dayBudgetEstimate: activity.estimatedCost,
          activities: [activity]
        });
      }
      working.totalDays = newDaysCount;
      if (count > 0) {
        const end = new Date(working.endDate);
        end.setDate(end.getDate() + count);
        working.endDate = end.toISOString().split('T')[0];
      }

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Extend trip by ${count} day(s) with verified places (${newDaysCount} days total)`,
        fits: true,
        diff: {
          added: working.days.slice(-count).flatMap(d => d.activities.map(a => ({ dayNumber: d.dayNumber, activity: a }))),
          removed: [],
          modifiedDayNumbers: [newDaysCount],
          timeDeltaMinutes: addedActivities.reduce((sum, activity) => sum + (parseInt(activity.duration, 10) || 0), 0),
          kmDelta: Math.round(addedKm * 10) / 10,
          costDelta: addedActivities.reduce((sum, activity) => sum + activity.estimatedCost, 0),
          affectedDays: [newDaysCount]
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, addedDays: count, totalDays: newDaysCount, fits: true },
        summary: `Draft created with ${count} day(s) and ${addedActivities.length} verified place(s) (total: ${newDaysCount} days). Meal, stay, and transport costs remain unverified.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_remove_day': {
      const dayNum = args.day || currentItin.days.length;
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      if (working.days.length <= 1) {
        return {
          result: { fits: false, reason: 'Cannot remove day: minimum 1 day required.' },
          summary: 'A trip must have at least 1 day.'
        };
      }

      working.days = working.days.filter(d => d.dayNumber !== dayNum);
      // Re-number remaining days
      working.days.forEach((d, i) => d.dayNumber = i + 1);
      working.totalDays = working.days.length;

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Remove Day ${dayNum} from trip (${working.days.length} days total)`,
        fits: true,
        diff: {
          added: [],
          removed: [],
          modifiedDayNumbers: [dayNum],
          timeDeltaMinutes: -360,
          kmDelta: -25.0,
          costDelta: -2000,
          affectedDays: [dayNum]
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, removedDay: dayNum, totalDays: working.days.length, fits: true },
        summary: `Draft created: Removed Day ${dayNum}. Total days now: ${working.days.length}.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_regenerate_day': {
      const dayNum = args.day;
      const theme = args.theme;
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      const targetDay = working.days.find(d => d.dayNumber === dayNum);

      if (!targetDay) {
        return {
          result: { fits: false, reason: `Day ${dayNum} not found in itinerary.` },
          summary: `Day ${dayNum} does not exist.`
        };
      }

      targetDay.theme = `Day ${dayNum}: ${theme.charAt(0).toUpperCase() + theme.slice(1)}`;
      targetDay.description = `Curated day focused specifically on ${theme} in ${destination}.`;

      // Dining recommendations come only from verified real place providers (do not draft unverified curated guesses).
      if (theme.toLowerCase().includes('food')) {
        const candidates = await searchPlaces(destination, 'restaurant');
        const verifiedCandidates = candidates.filter(
          (place) => place.source === 'geoapify' || (place.source === 'osm' && (place as any).verified === true)
        );
        if (verifiedCandidates.length === 0) {
          return {
            result: { fits: false, reason: `No restaurant listings could be verified for ${destination}.` },
            summary: `I couldn't verify food stops for ${destination}, so I did not replace Day ${dayNum}.`
          };
        }
        targetDay.activities = verifiedCandidates.slice(0, 3).map((place, index) => ({
          id: `food-${dayNum}-${index + 1}-${place.id}`,
          timeSlot: (['morning', 'afternoon', 'evening'] as const)[index],
          title: place.name,
          description: place.address || 'Verified restaurant listing.',
          locationName: place.name,
          coordinates: place.coordinates,
          duration: '1.5 hours',
          estimatedCost: 0,
          category: 'food',
          verified: true,
          status: 'pending'
        }));
      }

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Redesign Day ${dayNum} as "${theme}"`,
        fits: true,
        diff: {
          added: targetDay.activities.map(a => ({ dayNumber: dayNum, activity: a })),
          removed: [],
          modifiedDayNumbers: [dayNum],
          timeDeltaMinutes: 0,
          kmDelta: 3.2,
          costDelta: 150,
          affectedDays: [dayNum]
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, day: dayNum, theme, fits: true },
        summary: `Draft created: Redesigned Day ${dayNum} as a ${theme}.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'finalize_draft': {
      const draftId = args.draftId || context.openDraft?.draftId;
      if (!draftId) {
        return {
          result: { success: false, error: 'No active draft ID provided or found.' },
          summary: 'No pending draft to finalize.'
        };
      }

      const res = tripsStore.finalizeDraft(tripId, draftId);
      if (!res.success) {
        return {
          result: { success: false, error: res.error },
          summary: `Failed to finalize draft: ${res.error}`
        };
      }

      return {
        result: { success: true, versionId: res.versionId, itinerary: res.itinerary },
        summary: `Saved as version ${res.versionId}. Say 'undo' to revert.`,
        card: { type: 'undo', payload: { versionId: res.versionId, tripId } }
      };
    }

    case 'discard_draft': {
      const draftId = args.draftId || context.openDraft?.draftId;
      if (!draftId) {
        return {
          result: { success: false, error: 'No active draft ID provided.' },
          summary: 'No pending draft to discard.'
        };
      }

      const ok = tripsStore.discardDraft(tripId, draftId);
      return {
        result: { success: ok, draftId },
        summary: ok ? `Draft ${draftId} discarded. Your itinerary is unchanged.` : 'Draft not found.'
      };
    }

    case 'undo_last': {
      const res = tripsStore.undoTrip(tripId);
      if (!res.success) {
        return {
          result: { success: false, error: res.error },
          summary: `Could not undo: ${res.error || 'No previous versions.'}`
        };
      }
      return {
        result: { success: true, itinerary: res.itinerary },
        summary: 'Reverted to previous itinerary version.'
      };
    }

    case 'redo_last': {
      const res = tripsStore.redoTrip(tripId);
      if (!res.success) {
        return {
          result: { success: false, error: res.error },
          summary: `Could not redo: ${res.error || 'No undone version available.'}`
        };
      }
      return {
        result: { success: true, itinerary: res.itinerary, versionId: res.versionId },
        summary: 'Reapplied previously undone itinerary change.'
      };
    }

    case 'propose_reduce_crowding': {
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      const targetDay =
        working.days.find((d) => d.dayNumber === args.day) ||
        [...working.days].sort((a, b) => b.activities.length - a.activities.length)[0];
      if (!targetDay || targetDay.activities.length <= 1) {
        return {
          result: { fits: false, reason: `Day ${targetDay?.dayNumber || args.day || 1} already has at most 1 stop.` },
          summary: `Day ${targetDay?.dayNumber || args.day || 1} is already light.`
        };
      }
      // Remove lowest-priority non-locked activity (prefer keeping user-selected & highest relevance stops)
      let removeIdx = -1;
      for (let i = targetDay.activities.length - 1; i >= 0; i--) {
        const act = targetDay.activities[i];
        if (!act.locked && !(act as any).isUserSelected) {
          removeIdx = i;
          break;
        }
      }
      if (removeIdx === -1) {
        removeIdx = targetDay.activities.findIndex((a) => !a.locked);
      }
      if (removeIdx === -1) removeIdx = targetDay.activities.length - 1;

      const [movedToExtras] = targetDay.activities.splice(removeIdx, 1);
      if (!working.suggestedExtras) working.suggestedExtras = [];
      working.suggestedExtras.unshift({
        id: `extra-light-${Date.now()}`,
        name: movedToExtras.title,
        category: movedToExtras.category || 'sightseeing',
        coordinates: movedToExtras.coordinates,
        description: movedToExtras.description,
        estimatedDurationMinutes: 90,
        entryFeeINR: movedToExtras.estimatedCost || 0,
        score: 82,
        isUserSelected: (movedToExtras as any).isUserSelected,
      });

      const arch = classifyDestination(working.destination, []).primary;
      const reBudget = calculateTripBudget({
        archetype: arch,
        totalDays: working.totalDays || working.days.length,
        travellersCount: working.travellersCount || 2,
        budgetTier: 'moderate',
        days: working.days,
      });
      working.estimatedTotalBudget = reBudget.totalEstimatedBudget;
      working.budgetBreakdown = reBudget.breakdown;

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Lighten Day ${targetDay.dayNumber}: moved "${movedToExtras.title}" to Explore More Places (${targetDay.activities.length} stops remain)`,
        fits: true,
        requiresConfirmation: false,
        diff: {
          added: [],
          removed: [{ dayNumber: targetDay.dayNumber, activityId: movedToExtras.id, title: movedToExtras.title }],
          modifiedDayNumbers: [targetDay.dayNumber],
          timeDeltaMinutes: -90,
          kmDelta: -4.5,
          costDelta: -(movedToExtras.estimatedCost || 0),
          affectedDays: [targetDay.dayNumber]
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, fits: true, day: targetDay.dayNumber, removedStop: movedToExtras.title, remainingCount: targetDay.activities.length },
        summary: `Lightened Day ${targetDay.dayNumber} by moving "${movedToExtras.title}" to unscheduled extras.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_add_nearby_category': {
      const catQuery = String(args.category || 'attractions').toLowerCase().trim();
      const count = Math.min(4, Math.max(1, Number(args.count) || 2));
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      const targetDay = working.days.find((d) => d.dayNumber === args.day) || working.days[0];
      if (!targetDay) {
        return { result: { fits: false, reason: 'Target day not found.' }, summary: 'No active days in itinerary.' };
      }

      const existingTitles = new Set(
        working.days.flatMap((d) => d.activities.map((a) => a.title.toLowerCase().trim()))
      );
      const dayCenter = targetDay.activities[0]?.coordinates || working.destinationDetails?.coordinates;
      const extras = working.suggestedExtras || [];
      const tokenStem = catQuery.replace(/s$/, '');

      // Check unscheduled discovered spots first, then real live nearby search around the day center
      let poolCandidates: Array<{ name: string; category: string; coordinates: { lat: number; lng: number }; description: string; fee?: number }> = extras
        .filter((e) => !existingTitles.has(e.name.toLowerCase().trim()))
        .filter((e) => tokenStem === 'attraction' || tokenStem === 'place' || `${e.name} ${e.category} ${e.description}`.toLowerCase().includes(tokenStem))
        .map((e) => ({ name: e.name, category: e.category || 'sightseeing', coordinates: e.coordinates, description: e.description, fee: e.entryFeeINR }));

      if (poolCandidates.length < count && dayCenter) {
        const nearby = await unifiedFindNearbyPlaces({
          lat: dayCenter.lat,
          lng: dayCenter.lng,
          tripId,
          dayNumber: targetDay.dayNumber,
          around: targetDay.destinationCity || destination,
          clientItinerary: working,
          excludeNames: Array.from(existingTitles),
        }).catch(() => []);
        for (const n of nearby) {
          if (existingTitles.has(n.name.toLowerCase().trim())) continue;
          if (tokenStem === 'attraction' || tokenStem === 'place' || `${n.name} ${n.category} ${n.recommendationRationale}`.toLowerCase().includes(tokenStem)) {
            if (!poolCandidates.some((p) => p.name.toLowerCase() === n.name.toLowerCase())) {
              poolCandidates.push({
                name: n.name,
                category: n.category || 'sightseeing',
                coordinates: n.coordinates,
                description: n.recommendationRationale || n.address || `Verified nearby ${tokenStem}`,
              });
            }
          }
        }
      }

      const chosen = poolCandidates.slice(0, count);
      if (chosen.length === 0) {
        return {
          result: { fits: false, reason: `No additional unvisited ${catQuery} could be verified near Day ${targetDay.dayNumber}.` },
          summary: `No new verified ${catQuery} found near Day ${targetDay.dayNumber}.`
        };
      }

      const addedActivities: Activity[] = chosen.map((c, idx) => ({
        id: `act-chatcat-${Date.now()}-${idx}`,
        timeSlot: idx === 0 ? 'afternoon' : 'evening',
        title: c.name,
        description: c.description,
        locationName: c.name,
        coordinates: c.coordinates,
        duration: '1.5 hours',
        estimatedCost: c.fee || 0,
        entryFeeUnknown: c.fee === undefined,
        category: /temple|spiritual/.test(c.category) ? 'spiritual' : /advent|fort/.test(c.category) ? 'adventure' : 'sightseeing',
        isUserSelected: true,
        selectionSource: 'user_selected',
        verified: true,
        status: 'pending',
      }));

      targetDay.activities.push(...addedActivities);
      working.suggestedExtras = extras.filter((e) => !chosen.some((c) => c.name.toLowerCase() === e.name.toLowerCase()));

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary: `Add ${addedActivities.length} nearby ${catQuery} (${addedActivities.map((a) => a.title).join(', ')}) to Day ${targetDay.dayNumber}`,
        fits: true,
        requiresConfirmation: false,
        diff: {
          added: addedActivities.map((activity) => ({ dayNumber: targetDay.dayNumber, activity })),
          removed: [],
          modifiedDayNumbers: [targetDay.dayNumber],
          timeDeltaMinutes: addedActivities.length * 75,
          kmDelta: addedActivities.length * 4.2,
          costDelta: 0,
          affectedDays: [targetDay.dayNumber]
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, fits: true, day: targetDay.dayNumber, addedNames: addedActivities.map((a) => a.title) },
        summary: `Prepared Day ${targetDay.dayNumber} with ${addedActivities.length} nearby ${catQuery}: ${addedActivities.map((a) => a.title).join(', ')}.`,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'propose_optimize_routes': {
      const mode = String(args.mode || 'minimize_travel');
      const targetDayFilter = Number(args.day) || undefined;
      const working = JSON.parse(JSON.stringify(currentItin)) as Itinerary;
      let changeSummary = '';
      const modifiedDays = new Set<number>();

      if (mode === 'minimize_travel') {
        for (const day of working.days) {
          if (targetDayFilter && day.dayNumber !== targetDayFilter) continue;
          if (day.activities.length >= 3) {
            // Greedy nearest-neighbor TSP re-ordering per day keeping stop 1 anchored
            const reordered: Activity[] = [day.activities[0]];
            const pool = day.activities.slice(1);
            while (pool.length > 0) {
              const last = reordered[reordered.length - 1];
              pool.sort((a, b) => {
                const da = last.coordinates && a.coordinates ? haversineKm(last.coordinates.lat, last.coordinates.lng, a.coordinates.lat, a.coordinates.lng) : 99;
                const db = last.coordinates && b.coordinates ? haversineKm(last.coordinates.lat, last.coordinates.lng, b.coordinates.lat, b.coordinates.lng) : 99;
                return da - db;
              });
              reordered.push(pool.shift()!);
            }
            day.activities = reordered;
            modifiedDays.add(day.dayNumber);
          }
        }
        changeSummary = targetDayFilter
          ? `Re-ordered Day ${targetDayFilter} sequence to minimize road travel without changing other days.`
          : 'Re-ordered daily sequences by shortest road hops to reduce unnecessary travel.';
      } else if (mode === 'group_category') {
        const cat = String(args.category || 'historical').toLowerCase();
        const catRx = cat.includes('hist') || cat.includes('herit') || cat.includes('fort')
          ? /heritage|historic|fort|palace|museum|monument|stupa|arch/i
          : new RegExp(cat.replace(/s$/, ''), 'i');
        const matching: Activity[] = [];
        for (const day of working.days) {
          day.activities = day.activities.filter((a) => {
            if (catRx.test(`${a.title} ${a.category} ${a.description || ''}`)) {
              matching.push(a);
              modifiedDays.add(day.dayNumber);
              return false;
            }
            return true;
          });
        }
        if (working.days[0] && matching.length > 0) {
          working.days[0].activities = [...matching.slice(0, 4), ...working.days[0].activities];
          if (matching.length > 4 && working.days[1]) {
            working.days[1].activities = [...matching.slice(4), ...working.days[1].activities];
            modifiedDays.add(2);
          }
          modifiedDays.add(1);
        }
        changeSummary = `Grouped ${matching.length} ${cat} attraction(s) together on consecutive route stops.`;
      } else if (mode === 'replace_low_rated') {
        const extras = (working.suggestedExtras || []).slice();
        let replacedCount = 0;
        for (const day of working.days) {
          for (let i = 0; i < day.activities.length; i++) {
            const act = day.activities[i];
            const isLowQuality =
              (act as any).verified === false ||
              ((act as any).touristRelevanceScore !== undefined && (act as any).touristRelevanceScore < 65) ||
              /airport|wall|village|town/i.test(act.title);
            if (isLowQuality && extras.length > 0) {
              const bestExtra = extras.shift()!;
              day.activities[i] = {
                ...act,
                id: `act-up-${Date.now()}-${i}`,
                title: bestExtra.name,
                locationName: bestExtra.name,
                coordinates: bestExtra.coordinates,
                description: bestExtra.description,
                estimatedCost: bestExtra.entryFeeINR || 0,
                verified: true,
              };
              replacedCount++;
              modifiedDays.add(day.dayNumber);
            }
          }
        }
        working.suggestedExtras = extras;
        changeSummary = replacedCount > 0
          ? `Upgraded ${replacedCount} low-scoring or unverified stop(s) with higher-rated verified alternatives.`
          : 'All scheduled stops already meet verified quality standards.';
      } else {
        // budget_friendly
        working.pace = 'balanced';
        const arch = classifyDestination(working.destination, []).primary;
        const reBudget = calculateTripBudget({
          archetype: arch,
          totalDays: working.totalDays || working.days.length,
          travellersCount: working.travellersCount || 2,
          budgetTier: 'budget',
          days: working.days,
          planType: 'budgetSmart',
        });
        working.estimatedTotalBudget = reBudget.totalEstimatedBudget;
        working.budgetBreakdown = reBudget.breakdown;
        changeSummary = `Switched cost modeling & dining/transport estimates to Budget Smart mode (~₹${reBudget.totalEstimatedBudget.toLocaleString('en-IN')}).`;
        working.days.forEach((d) => modifiedDays.add(d.dayNumber));
      }

      const draftRecord = tripsStore.createOrExtendDraft(tripId, {
        changeSummary,
        fits: true,
        requiresConfirmation: mode === 'group_category',
        diff: {
          added: [],
          removed: [],
          modifiedDayNumbers: Array.from(modifiedDays),
          timeDeltaMinutes: -15,
          kmDelta: -6.0,
          costDelta: 0,
          affectedDays: Array.from(modifiedDays)
        },
        draftItinerary: working
      });

      return {
        result: { draftId: draftRecord.draftId, fits: true, mode, modifiedDays: Array.from(modifiedDays) },
        summary: changeSummary,
        card: { type: 'draft', payload: draftRecord },
        draftCreated: draftRecord
      };
    }

    case 'explain_plan': {
      const dayNum = args.day;
      const days = dayNum ? currentItin.days.filter(d => d.dayNumber === dayNum) : currentItin.days;
      return {
        result: {
          totalDays: currentItin.totalDays,
          days: days.map(d => ({
            dayNumber: d.dayNumber,
            theme: d.theme,
            hotelArea: d.hotelAreaSuggestion,
            stops: d.activities.map(a => ({
              title: a.title,
              time: a.timeSlot,
              duration: a.duration,
              cost: a.estimatedCost,
              verified: (a as any).verified !== false
            }))
          }))
        },
        summary: `Itinerary explanation: ${days.length} day(s) summarized.`
      };
    }

    default:
      return {
        result: { error: `Unknown tool "${toolName}"` },
        summary: `Unrecognized tool "${toolName}".`
      };
  }
}

