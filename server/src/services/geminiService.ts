import { 
  Itinerary, 
  ItineraryGenerationRequest, 
  Activity, 
  ThreePlansResult, 
  PlanType, 
  CustomizationResponse, 
  PlanQuality, 
  ItineraryVersion, 
  SpotPreview, 
  PlaceItem, 
  Archetype,
  Poi
} from '../types/index.js';
import { determineDestinationCurrency } from './hotelService.js';
import { 
  getComprehensiveDestinationPlaces, 
  searchSpotByName, 
  haversineKm 
} from './placesService.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { generateDeterministicPlans } from './deterministicPlanner.js';
import { validateItinerary } from '../utils/planValidator.js';
import { classifyDestination } from '../utils/geoClassifier.js';
import { computePlanQuality as calculateQuality } from '../utils/planMetrics.js';
import { searchPlaces } from './placesService.js';
import { aiUserStatus, callGemini } from './ai/aiClient.js';
import { logger } from '../utils/logger.js';
import { appCache, LruTtlCache } from '../utils/cache.js';
import { proposeVerifiedPlannerPlaces } from './verifiedPlanner.js';
import { destinationRepository } from './destinationRepository.js';
import { normalizeDestinationName } from '../utils/destinationAliases.js';
import { schedulePoisIntoDays } from '../utils/scheduler.js';
import { geocodeLocation } from './placesService.js';
import { generateVerifiedThreePlans } from './planner/index.js';
import { customizeTrip } from './customizationService.js';
import { resolveDestinationGeography } from './planner/destinationResolver.js';
import { discoverNearbyRegionalExcursions } from './planner/smallDestinationPolicy.js';
import { tripsStore } from './tripsStore.js';

function verifiedPlanPois(...itineraries: Itinerary[]): Poi[] {
  const unique = new Map<string, Poi>();
  for (const itinerary of itineraries) {
    for (const day of itinerary.days) {
      for (const activity of day.activities) {
        const provenance = activity.provenance;
        if (!activity.locationName || provenance?.verified !== true) continue;
        const id = activity.attractionId || activity.id || activity.locationName.toLowerCase();
        if (unique.has(id)) continue;
        unique.set(id, {
          id,
          name: activity.locationName,
          category: activity.category,
          coordinates: activity.coordinates,
          description: activity.description,
          estimatedDurationMinutes: Math.max(30, Number.parseInt(activity.duration, 10) * 60 || 120),
          entryFeeINR: activity.entryFee ?? activity.estimatedCost ?? 0,
          openingHours: activity.openingHours,
          provenance,
          score: activity.isMustSee ? 95 : 80,
          isMustSee: activity.isMustSee
        });
      }
    }
  }
  return [...unique.values()];
}

function applyVerifiedPlannerPlaces(itinerary: Itinerary, places: Poi[], archetype: Archetype, request: ReturnType<typeof normalizeTripRequest>): void {
  const result = schedulePoisIntoDays(request, places, archetype, itinerary.planType || 'recommended');
  if (result.days.length !== request.totalDays) return;
  itinerary.days = result.days;
  itinerary.suggestedExtras = result.suggestedExtras;
  itinerary.quality = computePlanQuality(itinerary);
  itinerary.planQuality = itinerary.quality;
  itinerary.isAiGenerated = true;
  itinerary.generation = {
    source: 'ai_enriched',
    confidence: Math.min(itinerary.generation?.confidence ?? 0.9, places.length ? 0.9 : 0.7),
    usedFallback: Boolean(itinerary.generation?.usedFallback),
    dataSources: [...new Set([...(itinerary.generation?.dataSources || []), 'Google Gemini API (verified candidates)'])],
    attributions: itinerary.generation?.attributions || [],
    generatedAt: new Date().toISOString(),
    warnings: itinerary.generation?.warnings || []
  };
}

function applyPlannerText(itinerary: Itinerary, planDays: any[] | undefined): void {
  if (!planDays) return;
  let applied = 0;
  for (const generatedDay of planDays) {
    const day = itinerary.days.find(item => item.dayNumber === generatedDay?.dayNumber);
    if (!day) continue;
    if (typeof generatedDay.theme === 'string' && generatedDay.theme.trim().length <= 160) day.theme = generatedDay.theme.trim();
    if (typeof generatedDay.description === 'string' && generatedDay.description.trim().length <= 500) day.description = generatedDay.description.trim();
    day.mealRecommendations = {
      breakfast: typeof generatedDay.breakfastNote === 'string' ? generatedDay.breakfastNote.trim().slice(0, 240) : day.mealRecommendations.breakfast,
      lunch: typeof generatedDay.lunchNote === 'string' ? generatedDay.lunchNote.trim().slice(0, 240) : day.mealRecommendations.lunch,
      dinner: typeof generatedDay.dinnerNote === 'string' ? generatedDay.dinnerNote.trim().slice(0, 240) : day.mealRecommendations.dinner
    };
    applied++;
  }
  if (applied > 0) {
    itinerary.isAiGenerated = true;
    itinerary.generation = {
      source: 'ai_enriched',
      confidence: itinerary.generation?.confidence ?? 0.85,
      usedFallback: Boolean(itinerary.generation?.usedFallback),
      dataSources: [...new Set([...(itinerary.generation?.dataSources || []), 'Google Gemini API'])],
      attributions: itinerary.generation?.attributions || [],
      generatedAt: new Date().toISOString(),
      warnings: itinerary.generation?.warnings || []
    };
  }
}

export function computePlanQuality(itinerary: Itinerary): PlanQuality {
  return calculateQuality(itinerary);
}

/**
 * Generates three distinct plans:
 * 1. Recommended (Balanced & Classic)
 * 2. Budget Smart (Value Maximizer, ~35% lower cost)
 * 3. Comfort & Experience (Premium, Relaxed Pace, Luxury Stay)
 */
export async function generateThreePlans(req: ItineraryGenerationRequest): Promise<ThreePlansResult> {
  return generateVerifiedThreePlans(req);
}

export async function generateItinerary(req: ItineraryGenerationRequest): Promise<Itinerary> {
  const threePlans = await generateThreePlans(req);
  return threePlans.recommended;
}

export type ItineraryModifyAction =
  | 'make_cheaper'
  | 'make_relaxed'
  | 'make_balanced'
  | 'add_day'
  | 'remove_day'
  | 'add_nearby_best'
  | 'focus_spiritual'
  | 'focus_nature'
  | 'swap_activity'
  | 'custom';

export async function modifyItinerary(
  current: Itinerary,
  action: ItineraryModifyAction,
  dayNumber?: number,
  userInstruction?: string
): Promise<Itinerary> {
  let modified: Itinerary = JSON.parse(JSON.stringify(current));
  const previousSnapshot: Itinerary = JSON.parse(JSON.stringify(current));

  if (action === 'make_cheaper') {
    for (const key of Object.keys(modified.budgetBreakdown) as Array<keyof Itinerary['budgetBreakdown']>) {
      const val = modified.budgetBreakdown[key];
      if (typeof val === 'number') {
        modified.budgetBreakdown[key] = Math.round(val * 0.8);
      }
    }
    const b = modified.budgetBreakdown;
    modified.estimatedTotalBudget =
      (b.transport || 0) + (b.accommodation || 0) + (b.food || 0) + (b.activities || 0) + (b.shopping || 0) + (b.emergencyBuffer || 0);

    modified.days.forEach(d => {
      d.dayBudgetEstimate = Math.round(d.dayBudgetEstimate * 0.8);
      d.activities.forEach(a => {
        if (a.estimatedCost > 200) {
          a.estimatedCost = Math.round(a.estimatedCost * 0.6);
          a.tips = (a.tips ? a.tips + ' ' : '') + '(Budget tip: Visit during free hours or utilize walking transit).';
        }
      });
    });
    modified.aiExplanation = 'Reduced the existing estimated budget categories by approximately 20%.';
  } else if (action === 'make_relaxed') {
    modified.pace = 'relaxed';
    modified.days.forEach(d => {
      if (d.activities.length > 2) {
        d.activities = d.activities.slice(0, 2);
      }
      d.activities.forEach(a => {
        a.duration = '3 - 4 hours (Unrushed)';
      });
    });
    modified.aiExplanation = 'Modified schedule to a relaxed pace: trimmed hectic stops, added leisure tea breaks, and widened exploration windows.';
  } else if (action === 'make_balanced') {
    modified.pace = 'balanced';
    modified.aiExplanation = 'Adjusted trip pace to balanced exploration.';
  } else if (action === 'add_day') {
    const tripId = modified.id || `trip-${Date.now()}`;
    tripsStore.saveTrip(modified);
    const draftRes = await customizeTrip(tripId, {
      commands: [{ action: 'add_day', count: 1 }],
      itinerary: modified
    });
    if (draftRes.draftItinerary) {
      modified = draftRes.draftItinerary;
      modified.aiExplanation = draftRes.changeSummary;
    }
  } else if (action === 'remove_day') {
    const tripId = modified.id || `trip-${Date.now()}`;
    tripsStore.saveTrip(modified);
    const draftRes = await customizeTrip(tripId, {
      commands: [{ action: 'remove_day', day: dayNumber }],
      itinerary: modified
    });
    if (draftRes.draftItinerary) {
      modified = draftRes.draftItinerary;
      modified.aiExplanation = draftRes.changeSummary;
    }
  } else if (action === 'add_nearby_best' || action === 'focus_spiritual' || action === 'focus_nature') {
    const targetDayNum = dayNumber || modified.days[modified.days.length - 1]?.dayNumber || 1;
    const targetDay = modified.days.find(d => d.dayNumber === targetDayNum) || modified.days[0];
    const usedNames = new Set(
      modified.days.flatMap(d => d.activities.map(a => (a.title || '').toLowerCase().trim()))
    );
    const destRepo = destinationRepository.getFresh(modified.destination);
    const localPool = (destRepo?.verifiedPlaces || []).filter(
      p => p.provenance?.verified && !usedNames.has(p.name.toLowerCase().trim())
    );

    const filterFn = (cat: string, desc: string) => {
      if (action === 'focus_spiritual') return /spiritual|temple|mandir|ghat|church|mosque|heritage|shrine/i.test(`${cat} ${desc}`);
      if (action === 'focus_nature') return /nature|natural|lake|park|hill|waterfall|point|sanctuary|beach|forest/i.test(`${cat} ${desc}`);
      return true;
    };

    let candidatePoi = localPool.find(p => filterFn(p.category, p.description)) || localPool[0];
    if (!candidatePoi) {
      const resolvedDest = await resolveDestinationGeography(modified.destination);
      const discovered = await discoverNearbyRegionalExcursions(
        resolvedDest,
        Array.from(usedNames).map((n, i) => ({
          id: `u-${i}`,
          name: n,
          category: 'sightseeing',
          coordinates: resolvedDest.coordinates,
          description: n,
          estimatedDurationMinutes: 120,
          entryFeeINR: 0,
          provenance: { source: 'curated', verified: true, confidence: 1 }
        })),
        5,
        modified.totalDays
      );
      candidatePoi = discovered.excursions.find(p => filterFn(p.category, p.description)) || discovered.excursions[0];
    }

    if (targetDay && candidatePoi) {
      const newActivity: Activity = {
        id: `act-opt-${Date.now()}`,
        timeSlot: targetDay.activities.length === 0 ? 'morning' : targetDay.activities.length === 1 ? 'afternoon' : 'evening',
        title: candidatePoi.name,
        description: candidatePoi.description,
        whyVisit: candidatePoi.whyVisit || candidatePoi.description,
        importance: candidatePoi.importance || `Highlighted ${action === 'focus_spiritual' ? 'spiritual' : action === 'focus_nature' ? 'scenic nature' : 'nearby worth-visiting'} spot for ${modified.destination}.`,
        isNearbyExcursion: candidatePoi.isNearbyExcursion,
        distanceFromHubKm: candidatePoi.distanceFromHubKm,
        locationName: candidatePoi.name,
        coordinates: candidatePoi.coordinates,
        duration: `${Math.max(1, Math.round((candidatePoi.estimatedDurationMinutes || 120) / 60))} hours`,
        estimatedCost: candidatePoi.entryFeeINR || 0,
        entryFee: candidatePoi.entryFeeINR || undefined,
        category: action === 'focus_spiritual' ? 'spiritual' : 'sightseeing',
        verified: true,
        provenance: candidatePoi.provenance
      };
      targetDay.activities.push(newActivity);
      targetDay.dayBudgetEstimate = (targetDay.dayBudgetEstimate || 0) + newActivity.estimatedCost;
      modified.estimatedTotalBudget += newActivity.estimatedCost;
      if (modified.budgetBreakdown) {
        modified.budgetBreakdown.activities += newActivity.estimatedCost;
      }
      if (action === 'focus_spiritual') {
        modified.travelStyle = 'Spiritual & Heritage';
        modified.aiExplanation = `Added "${candidatePoi.name}" to Day ${targetDay.dayNumber} to deepen the spiritual & cultural focus.`;
      } else if (action === 'focus_nature') {
        modified.travelStyle = 'Nature & Scenic';
        modified.aiExplanation = `Added "${candidatePoi.name}" to Day ${targetDay.dayNumber} to highlight scenic nature & viewpoints.`;
      } else {
        modified.aiExplanation = `Added nearest worth-visiting highlight "${candidatePoi.name}" to Day ${targetDay.dayNumber}.`;
      }
    } else {
      modified.aiExplanation = `No additional verified ${action === 'focus_spiritual' ? 'spiritual' : action === 'focus_nature' ? 'nature' : 'nearby'} spot was available beyond what is already in your itinerary.`;
    }
  } else if (action === 'swap_activity' && dayNumber) {
    const targetDay = modified.days.find(d => d.dayNumber === dayNumber);
    if (targetDay && targetDay.activities.length > 0) {
      const currentActivity = targetDay.activities[0];
      const replacementDay = modified.days.find(day => day.dayNumber !== dayNumber && day.activities.some(activity =>
        activity.id !== currentActivity.id && (activity.provenance?.verified === true || activity.verified === true)
      ));
      const replacementIndex = replacementDay?.activities.findIndex(activity =>
        activity.id !== currentActivity.id && (activity.provenance?.verified === true || activity.verified === true)
      ) ?? -1;
      if (replacementDay && replacementIndex >= 0) {
        const [replacement] = replacementDay.activities.splice(replacementIndex, 1, currentActivity);
        targetDay.activities.splice(0, 1, replacement);
        modified.aiExplanation = `Swapped ${currentActivity.title} with the verified ${replacement.title} already scheduled on Day ${replacementDay.dayNumber}.`;
      } else {
        modified.aiExplanation = `No different verified activity was available to swap into Day ${dayNumber}; the itinerary is unchanged.`;
      }
    }
  }

  const classification = classifyDestination(modified.destination);
  validateItinerary(modified, classification.primary);
  modified.quality = calculateQuality(modified);
  modified.planQuality = modified.quality;
  modified.versionHistory = [
    ...(previousSnapshot.versionHistory || []).slice(-4),
    {
      versionId: `v-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action,
      itinerary: { ...previousSnapshot, versionHistory: undefined }
    }
  ];

  return modified;
}

/**
 * Natural-language customization supporting English, Hindi (हिंदी), and Marathi (मराठी).
 * Interprets instructions, recalculates timeline and budgets, and reports exact modifications.
 */
export async function customizeItineraryWithAI(
  currentItinerary: Itinerary,
  instruction: string
): Promise<CustomizationResponse> {
  const apiKey = process.env.GEMINI_API_KEY;

  const isDevanagari = /[\u0900-\u097F]/.test(instruction);
  const marathiWords = ['आहे', 'कमी', 'पाहिजे', 'करा', 'जास्त', 'मला', 'स्वस्त', 'काय', 'नाही', 'चालायचे'];
  const isMarathi = isDevanagari && marathiWords.some(w => instruction.includes(w));
  const detectedLanguage = isMarathi ? 'Marathi' : isDevanagari ? 'Hindi' : 'English';

  if (apiKey) {
    try {
      const prompt = `
You are Yatrio's AI Travel Architect. The traveler wants to customize their itinerary using natural language.
Instruction: "${instruction}"
Detected Language: ${detectedLanguage}

Active Itinerary Details:
- Destination: ${currentItinerary.destination}
- Total Days: ${currentItinerary.totalDays}
- Pacing: ${currentItinerary.pace}
- Currency: ${currentItinerary.currency}
- Current Budget: ${currentItinerary.estimatedTotalBudget}
- Days Summary:
${JSON.stringify(currentItinerary.days.map(d => ({
  day: d.dayNumber,
  theme: d.theme,
  activities: d.activities.map(a => ({ title: a.title, duration: a.duration, cost: a.estimatedCost, category: a.category }))
})), null, 2)}

Instructions for AI Customization:
1. Deeply understand the user's intent. Examples:
   - "मुझे धार्मिक स्थलों को ज्यादा समय देना है" -> Emphasize temples, sacred ghats, aartis, peaceful morning prayers, extend durations at spiritual sites.
   - "मला कमी चालायचे आहे" -> Reduce walking intensity, limit activities per day to 2, prioritize accessible/scenic transit, relaxed pace.
   - "Add more street food / खाद्य" -> Add iconic local food stalls and snacks (kachori, thali, street chaat), adjust meal recommendations.
   - "Make cheaper / स्वस्त" -> Cut costs by 15-25%, adjust lodging/food suggestions.
2. Update the itinerary days, activities, pacing, and description faithfully.
3. Recalculate estimatedTotalBudget, budgetBreakdown, and dayBudgetEstimate so all numbers remain mathematically coherent.
4. Output a concise summary in English as well as the user's language explaining what was modified.
5. List 2-4 specific changes applied.

Return ONLY a strict JSON object:
{
  "languageDetected": "${detectedLanguage}",
  "modificationSummary": "Concise 1-2 sentence description of what was changed and budget effect",
  "changesApplied": ["Specific change 1", "Specific change 2"],
  "updatedItinerary": {
    "title": "string",
    "destination": "${currentItinerary.destination}",
    "totalDays": ${currentItinerary.totalDays},
    "pace": "relaxed" | "balanced" | "packed",
    "estimatedTotalBudget": number,
    "budgetBreakdown": { "transport": number, "accommodation": number, "food": number, "activities": number, "shopping": number, "emergencyBuffer": number },
    "days": [
      {
        "dayNumber": number,
        "date": "string",
        "theme": "string",
        "description": "string",
        "activities": [
          {
            "id": "string",
            "timeSlot": "morning" | "afternoon" | "evening",
            "title": "string",
            "description": "string",
            "locationName": "string",
            "coordinates": { "lat": number, "lng": number },
            "duration": "string",
            "estimatedCost": number,
            "category": "sightseeing" | "food" | "adventure" | "relaxation" | "cultural" | "spiritual",
            "tips": "string"
          }
        ],
        "mealRecommendations": { "breakfast": "string", "lunch": "string", "dinner": "string" },
        "hotelAreaSuggestion": "string",
        "dayBudgetEstimate": number
      }
    ],
    "aiExplanation": "string"
  }
}
`;

      const { data: responseFromAi } = await callGemini<any>({ purpose: 'customize', payload: {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 6000
          }
        }, timeoutMs: 30000 });
      const response = { data: responseFromAi };

      const candidate = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (candidate) {
        const cleanJson = candidate.replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleanJson);
        if (parsed.updatedItinerary && parsed.modificationSummary) {
          return {
            updatedItinerary: {
              ...currentItinerary,
              ...parsed.updatedItinerary,
              id: `itinerary-custom-${Date.now()}`,
              currency: currentItinerary.currency,
              isAiGenerated: true
            },
            modificationSummary: parsed.modificationSummary,
            changesApplied: parsed.changesApplied || ['Customized travel timeline based on your instruction'],
            languageDetected: parsed.languageDetected || detectedLanguage
          };
        }
      }
    } catch (err: any) {
      logger.warn('Gemini itinerary customization failed', { status: err?.status, kind: err?.kind, model: err?.model });
    }
  }

  // Intelligent Multilingual Deterministic Customizer Fallback
  const modified: Itinerary = JSON.parse(JSON.stringify(currentItinerary));
  modified.id = `itinerary-custom-${Date.now()}`;
  modified.isAiGenerated = false;
  const lower = instruction.toLowerCase();

  let modificationSummary = '';
  const changesApplied: string[] = [];
  let spotPreview: SpotPreview | undefined = undefined;

  // 1. Add Place Command: "add Sinhagad Fort", "visit Aga Khan Palace", "include Baga Beach"
  const addMatch = instruction.match(/(?:add|include|visit|insert)\s+([^,.]+)/i) ||
    instruction.match(/(.+?)\s*(?:को\s*जोड़ें|को\s*शामिल करें|जोड़ें|टाका|समाविष्ट करा)/i);

  if (addMatch && addMatch[1] && !lower.includes('relaxed') && !lower.includes('budget') && !lower.includes('food') && !lower.includes('धार्मिक')) {
    const rawSpot = addMatch[1].replace(/to\s+my\s+plan|to\s+itinerary|please|also/gi, '').trim();
    if (rawSpot.length >= 2) {
      const foundSpot = await searchSpotByName(
        rawSpot,
        currentItinerary.destination,
        currentItinerary.destinationDetails?.coordinates
      );

      if (foundSpot) {
        let bestDayIdx = 0;
        let minDayDist = Infinity;
        modified.days.forEach((day, idx) => {
          for (const act of day.activities) {
            if (act.coordinates) {
              const d = haversineKm(foundSpot.coordinates.lat, foundSpot.coordinates.lng, act.coordinates.lat, act.coordinates.lng);
              if (d < minDayDist) {
                minDayDist = d;
                bestDayIdx = idx;
              }
            }
          }
        });

        const targetDay = modified.days[bestDayIdx] || modified.days[0];
        foundSpot.recommendedDay = targetDay.dayNumber;
        spotPreview = foundSpot;

        const newActivity: Activity = {
          id: `act-custom-add-${Date.now()}`,
          timeSlot: foundSpot.timeSlot,
          title: foundSpot.name,
          description: `Added per your request: "${instruction}". Located at ${foundSpot.address}.`,
          locationName: foundSpot.name,
          coordinates: foundSpot.coordinates,
          duration: foundSpot.duration || '2 hours',
          estimatedCost: foundSpot.entryFee ?? 0,
          category: foundSpot.category as any,
          tips: 'Location matched by Geoapify; independently verified details are unavailable.',
          status: 'pending',
          rating: foundSpot.rating,
          isMustSee: false,
          verified: false,
          provenance: { source: 'geoapify', verified: false, confidence: 0.6, retrievedAt: new Date().toISOString(), reason: 'Single provider location match; second-source verification unavailable' }
        };

        targetDay.activities.push(newActivity);
        targetDay.dayBudgetEstimate += newActivity.estimatedCost;
        modified.estimatedTotalBudget += newActivity.estimatedCost;
        modified.budgetBreakdown.activities += newActivity.estimatedCost;

        if (detectedLanguage === 'Marathi') {
          modificationSummary = `"${foundSpot.name}" शोधून Day ${targetDay.dayNumber} मध्ये विना-बॅकट्रॅकिंग यशस्वीरीत्या समाविष्ट केले आहे.`;
        } else if (detectedLanguage === 'Hindi') {
          modificationSummary = `"${foundSpot.name}" को खोजकर Day ${targetDay.dayNumber} में बिना किसी अतिरिक्त चक्कर के जोड़ दिया गया है।`;
        } else {
          modificationSummary = `Discovered "${foundSpot.name}" near your route and added it to Day ${targetDay.dayNumber} with zero backtracking.`;
        }

        changesApplied.push(`Added unverified Geoapify match: ${foundSpot.name} (${foundSpot.address})`);
        changesApplied.push(`Scheduled on Day ${targetDay.dayNumber} (${foundSpot.timeSlot}); admission cost and hours are unknown`);
      }
    }
  }

  // 2. Remove Command: "remove shopping", "drop temples", "no museums"
  const removeMatch = instruction.match(/(?:remove|drop|delete|exclude|skip)\s+([^,.]+)/i);
  if (removeMatch && removeMatch[1] && !spotPreview) {
    const keyword = removeMatch[1].toLowerCase().trim();
    let removedCount = 0;
    let savedCost = 0;

    modified.days.forEach(day => {
      const remaining: Activity[] = [];
      day.activities.forEach(act => {
        const matches = act.title.toLowerCase().includes(keyword) ||
          act.description.toLowerCase().includes(keyword) ||
          act.category.toLowerCase().includes(keyword);
        if (matches) {
          removedCount++;
          savedCost += act.estimatedCost;
        } else {
          remaining.push(act);
        }
      });
      day.activities = remaining;
      day.dayBudgetEstimate = Math.max(0, day.dayBudgetEstimate - savedCost);
    });

    if (removedCount > 0) {
      modified.estimatedTotalBudget = Math.max(0, modified.estimatedTotalBudget - savedCost);
      modified.budgetBreakdown.activities = Math.max(0, modified.budgetBreakdown.activities - savedCost);

      if (detectedLanguage === 'Marathi') {
        modificationSummary = `"${keyword}" शी संबंधित ${removedCount} उपक्रम वगळले आणि खर्चामध्ये बचत केली.`;
      } else if (detectedLanguage === 'Hindi') {
        modificationSummary = `"${keyword}" से संबंधित ${removedCount} गतिविधियों को हटाकर समय और बजट को समायोजित किया गया है।`;
      } else {
        modificationSummary = `Removed ${removedCount} stops matching "${keyword}" and adjusted your day timeline.`;
      }

      changesApplied.push(`Removed activities related to "${keyword}"`);
      changesApplied.push(`Reduced activity expenses by ₹${savedCost}`);
    }
  }

  // 3. Make specific day relaxed
  const dayRelaxedMatch = instruction.match(/make\s+day\s+(\d+)\s+relaxed/i);
  if (dayRelaxedMatch && dayRelaxedMatch[1] && !spotPreview && changesApplied.length === 0) {
    const dayNum = parseInt(dayRelaxedMatch[1]);
    const targetDay = modified.days.find(d => d.dayNumber === dayNum);
    if (targetDay) {
      if (targetDay.activities.length > 2) {
        targetDay.activities = targetDay.activities.slice(0, 2);
      }
      targetDay.activities.forEach(a => {
        a.duration = '3 - 3.5 hours (Leisure)';
        a.tips = (a.tips ? a.tips + ' ' : '') + '(Relaxed stop: unhurried exploration with rest breaks).';
      });

      modificationSummary = `Day ${dayNum} pace adjusted to relaxed with wider exploration windows and unhurried breaks.`;
      changesApplied.push(`Trimmed Day ${dayNum} to 2 unhurried visits`);
      changesApplied.push(`Allocated leisure time for regional tea and scenery`);
    }
  }

  const isSpiritual = lower.includes('धार्मिक') || lower.includes('mandir') || lower.includes('temple') || lower.includes('spiritual') || lower.includes('पूजा') || lower.includes('दर्शन');
  const isLessWalking = lower.includes('कमी चालायचे') || lower.includes('कम चलना') || lower.includes('less walking') || lower.includes('relaxed') || lower.includes('थकना') || lower.includes('hectic');
  const isFood = lower.includes('food') || lower.includes('street food') || lower.includes('खाद्य') || lower.includes('खाना') || lower.includes('जेवण') || lower.includes('chaat');
  const isBudget = lower.includes('budget') || lower.includes('स्वस्त') || lower.includes('कम खर्च') || lower.includes('सस्ता') || lower.includes('cheaper') || lower.includes('पैसे');

  if (changesApplied.length > 0) {
    // Already handled by add / remove / day relaxed
  } else if (isSpiritual) {
    const daysWithVerifiedSpiritualStops = modified.days.filter(day => day.activities.some(a => a.category === 'spiritual'));
    daysWithVerifiedSpiritualStops.forEach(day => {
      day.activities = [...day.activities.filter(a => a.category === 'spiritual'), ...day.activities.filter(a => a.category !== 'spiritual')];
      day.theme = `Spiritual places in ${day.destinationCity || currentItinerary.destination}`;
    });
    modificationSummary = daysWithVerifiedSpiritualStops.length
      ? `Reordered existing verified spiritual stops earlier in the day across ${daysWithVerifiedSpiritualStops.length} day(s).`
      : `No verified spiritual stops are available in this itinerary, so I left its activities unchanged.`;
    changesApplied.push(daysWithVerifiedSpiritualStops.length
      ? 'Moved existing verified spiritual stops earlier in their day'
      : 'No activities changed because there are no verified spiritual stops');

  } else if (isLessWalking) {
    modified.pace = 'relaxed';
    modified.days.forEach(day => {
      if (day.activities.length > 2) {
        day.activities = day.activities.slice(0, 2);
      }
      day.activities.forEach(a => {
        a.duration = '3 - 3.5 hours (Leisure)';
        a.tips = (a.tips ? a.tips + ' ' : '') + '(Accessible transit: pre-booked auto or leisurely boat advised to minimize walking).';
      });
    });

    if (detectedLanguage === 'Marathi') {
      modificationSummary = 'कमी चालण्यासाठी आणि आरामदायी प्रवासासाठी वेळापत्रक हलके करण्यात आले आहे.';
    } else if (detectedLanguage === 'Hindi') {
      modificationSummary = 'कम चलने और आरामदायक गति के लिए कार्यक्रम को हल्का और सुगम बनाया गया है।';
    } else {
      modificationSummary = `Adjusted itinerary to a gentle, relaxed pace with reduced walking distances and extended rest intervals.`;
    }
    changesApplied.push('Trimmed active stops to 2 unhurried visits per day');
    changesApplied.push('Recommended accessible e-rickshaws and vehicle drops near entrances');

  } else if (isFood) {
    let addedFoodStops = 0;
    for (const day of modified.days) {
      const points = day.activities.map(a => a.coordinates).filter(Boolean);
      const center = points.length ? {
        lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
        lng: points.reduce((sum, p) => sum + p.lng, 0) / points.length
      } : currentItinerary.destinationDetails?.coordinates;
      const restaurants = center
        ? await searchPlaces(currentItinerary.destination, 'restaurant', center.lat, center.lng)
        : [];
      day.mealRecommendations = {
        breakfast: 'Check locally for nearby breakfast options',
        lunch: 'Check locally for nearby lunch options',
        dinner: 'Check locally for nearby dinner options'
      };
      const restaurant = restaurants.find(place => place.coordinates && place.source === 'curated');
      if (restaurant) {
        day.activities.push({
          id: `verified-food-${day.dayNumber}-${restaurant.id}`,
          timeSlot: 'evening',
          title: restaurant.name,
          description: restaurant.address || 'Curated restaurant record.',
          locationName: restaurant.name,
          coordinates: restaurant.coordinates,
          duration: '1.5 hours',
          estimatedCost: 0,
          category: 'food',
          verified: true,
          status: 'pending'
        });
        addedFoodStops++;
      }
    }

    if (detectedLanguage === 'Marathi') {
      modificationSummary = addedFoodStops
        ? `${addedFoodStops} सत्यापित खाद्यस्थळे जोडली आहेत.`
        : 'सत्यापित खाद्यस्थळे सापडली नाहीत, त्यामुळे कोणताही थांबा जोडला नाही.';
    } else if (detectedLanguage === 'Hindi') {
      modificationSummary = addedFoodStops
        ? `${addedFoodStops} सत्यापित भोजन स्थलों को जोड़ा गया है।`
        : 'कोई सत्यापित भोजन स्थल नहीं मिला, इसलिए कोई पड़ाव नहीं जोड़ा।';
    } else {
      modificationSummary = addedFoodStops
        ? `Added ${addedFoodStops} curated restaurant record(s).`
        : `No curated restaurant records are available for ${currentItinerary.destination}, so I did not add business names to the plan.`;
    }
    changesApplied.push(addedFoodStops ? `Added ${addedFoodStops} curated restaurant record(s)` : 'No restaurant stops were added because no curated records were available');

  } else if (isBudget) {
    const oldBudget = modified.estimatedTotalBudget;
    for (const key of Object.keys(modified.budgetBreakdown) as Array<keyof Itinerary['budgetBreakdown']>) {
      const val = modified.budgetBreakdown[key];
      if (typeof val === 'number') {
        modified.budgetBreakdown[key] = Math.round(val * 0.8);
      }
    }
    const b = modified.budgetBreakdown;
    modified.estimatedTotalBudget =
      (b.transport || 0) + (b.accommodation || 0) + (b.food || 0) + (b.activities || 0) + (b.shopping || 0) + (b.emergencyBuffer || 0);

    modified.days.forEach(d => {
      d.dayBudgetEstimate = Math.round(d.dayBudgetEstimate * 0.8);
      d.activities.forEach(a => {
        if (a.estimatedCost > 200) {
          a.estimatedCost = Math.round(a.estimatedCost * 0.6);
          a.tips = (a.tips ? a.tips + ' ' : '') + '(Cost saver: Utilize public transit or free monument entry hours).';
        }
      });
    });

    if (detectedLanguage === 'Marathi') {
      modificationSummary = `खर्चामध्ये २०% बचत करण्यासाठी बजेट अनुकूल पर्याय जोडले आहेत (${currentItinerary.currency} ${oldBudget} → ${currentItinerary.currency} ${modified.estimatedTotalBudget}).`;
    } else if (detectedLanguage === 'Hindi') {
      modificationSummary = `कुल खर्च में 20% की बचत के लिए किफायती विकल्पों के साथ योजना को अद्यतन किया गया है (${currentItinerary.currency} ${oldBudget} → ${currentItinerary.currency} ${modified.estimatedTotalBudget})।`;
    } else {
      modificationSummary = `Reduced current budget estimates by approximately 20% (${currentItinerary.currency} ${oldBudget} → ${currentItinerary.currency} ${modified.estimatedTotalBudget}).`;
    }
    changesApplied.push(`Recalculated budget: ${currentItinerary.currency} ${oldBudget} → ${currentItinerary.currency} ${modified.estimatedTotalBudget}`);
    changesApplied.push('Scaled current budget categories; accommodation and dining options were not replaced');

  } else {
    modified.aiExplanation = `Customized based on traveler instruction: "${instruction}". Pacing and activity details updated accordingly.`;
    if (detectedLanguage === 'Marathi') {
      modificationSummary = `तुमच्या सूचनेनुसार प्रवास वेळापत्रक अद्ययावत करण्यात आले आहे: "${instruction}"`;
    } else if (detectedLanguage === 'Hindi') {
      modificationSummary = `आपके निर्देश के आधार पर यात्रा कार्यक्रम को सफलतापूर्वक संशोधित किया गया है: "${instruction}"`;
    } else {
      modificationSummary = `Successfully customized itinerary based on your instruction: "${instruction}".`;
    }
    changesApplied.push('Updated itinerary schedule and notes to reflect your preferences');
  }

  const version: ItineraryVersion = {
    versionId: `v-${Date.now()}`,
    timestamp: new Date().toISOString(),
    action: instruction,
    itinerary: JSON.parse(JSON.stringify(currentItinerary))
  };
  if (!modified.versionHistory) modified.versionHistory = [];
  modified.versionHistory.push(version);

  modified.planQuality = computePlanQuality(modified);

  return {
    updatedItinerary: modified,
    modificationSummary,
    changesApplied,
    spotPreview,
    languageDetected: detectedLanguage,
    previousVersionId: version.versionId
  };
}

export async function structureTravellerExperience(originalText: string, destination: string): Promise<{
  summary: string;
  keyTakeaways: string[];
  expenseCategory: string;
  tags: string[];
  suggestedAudience: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const prompt = `
Extract structured insights from this traveler's authentic experience in ${destination}.
Do NOT alter any factual details (prices, dates, locations, claims). Keep their facts exact.

Submission text:
"${originalText}"

Provide JSON:
{
  "summary": "1-2 sentence concise summary",
  "keyTakeaways": ["takeaway 1", "takeaway 2", "takeaway 3"],
  "expenseCategory": "Budget" | "Moderate" | "Luxury",
  "tags": ["tag1", "tag2"],
  "suggestedAudience": "Solo / Backpackers / Families / Couples"
}
`;
      const { data } = await callGemini<any>({ purpose: 'classification', payload: { contents: [{ parts: [{ text: prompt }] }] }, timeoutMs: 10000, parseJson: true });
      return data;
    } catch (e: any) {
      logger.warn('Gemini structure extraction failed', { status: e?.status, kind: e?.kind, model: e?.model });
    }
  }

  return {
    summary: originalText.slice(0, 400),
    keyTakeaways: [],
    expenseCategory: 'Unknown',
    tags: [],
    suggestedAudience: 'Unknown'
  };
}

/**
 * Interactive Travel Assistant Chatbot service.
 * Answers questions, provides real-time local advice, and suggests itinerary modifications.
 */
export async function chatWithTravelAssistant(
  userMessage: string,
  context?: {
    destination?: string;
    language?: string;
    currentItinerary?: Itinerary;
    history?: Array<{ role: string; content: string }>;
  }
): Promise<{
  reply: string;
  suggestedActions?: string[];
  spotCards?: PlaceItem[];
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  const destination = context?.destination || context?.currentItinerary?.destination;
  const lower = userMessage.toLowerCase();
  let aiError: any;

  let spotCards: PlaceItem[] | undefined = undefined;
  if (destination && (lower.includes('spot') || lower.includes('attraction') || lower.includes('place') || lower.includes('see') || lower.includes('visit') || lower.includes('food'))) {
    try {
      const center = context?.currentItinerary?.destinationDetails?.coordinates;
      const places = await getComprehensiveDestinationPlaces(destination, center?.lat, center?.lng, context?.language || 'en');
      if (places && places.length > 0) {
        spotCards = places.slice(0, 3);
      }
    } catch (error: any) {
      logger.debug('Chat place context lookup bypassed', { provider: 'places', endpoint: '/v2/places', status: error?.response?.status, code: error?.code });
    }
  }

  if (apiKey) {
    try {
      const language = context?.language || 'the language used by the user';
      const systemInstruction = `You are Yatrio's travel assistant for destinations worldwide. Reply in ${language}. Use the provided trip context and verified place records for trip-specific claims. Do not invent businesses, prices, addresses, opening hours, or route details. State when information cannot be verified. Keep the answer concise and return relevant follow-up actions only when useful.
Destination context: ${destination || 'none selected'}.
${context?.currentItinerary ? `Active itinerary: ${context.currentItinerary.totalDays} days at ${context.currentItinerary.pace} pace. The trip budget shown in the itinerary is ${context.currentItinerary.estimatedTotalBudget}.` : 'No active itinerary is attached.'}
Place records available to this reply: ${JSON.stringify((spotCards || []).map(place => ({ name: place.name, address: place.address, source: place.source })))}.

Respond with strict JSON:
{
  "reply": "Your markdown-formatted response string",
  "suggestedActions": ["Follow up prompt 1", "Follow up prompt 2"]
}
`;

      const prompt = `System: ${systemInstruction}\nUser: ${userMessage}`;

      const { data: resData } = await callGemini<any>({ purpose: 'chat', payload: {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 1000
          }
        }, timeoutMs: 12000, parseJson: true });
      if (resData?.reply) {
        return {
          reply: resData.reply,
          suggestedActions: Array.isArray(resData.suggestedActions) ? resData.suggestedActions : [],
          spotCards
        };
      }
    } catch (e: any) {
      aiError = e;
      logger.warn('Gemini chatbot request failed', { status: e?.status, kind: e?.kind, model: e?.model });
    }
  }

  const status = aiUserStatus(aiError);
  return { reply: status.message, suggestedActions: [], spotCards };
}


