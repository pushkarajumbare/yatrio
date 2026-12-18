import { DESTINATIONS } from '../data/destinations.js';
import { tripsStore, ChatMessageRecord } from './tripsStore.js';
import { customizeTrip, CustomizeResponse } from './customizationService.js';
import { parseTripCommands, TripCommand } from '../utils/commandParser.js';
import { resolvePlace, PlaceCandidateCard } from './placeResolver.js';
import { getRouteBetweenPoints, haversineKm, searchPlaces } from './placesService.js';
import { getDestinationWeather } from './weatherService.js';
import { Itinerary, PlaceItem } from '../types/index.js';
import { logger, sanitizeInput } from '../utils/logger.js';
import { runAgentConversation } from './agent/agentLoop.js';

export interface TripContextStop {
  id: string;
  name: string;
  timeSlot?: string;
  startTime?: string;
  duration?: string;
  coordinates?: { lat: number; lng: number };
  estimatedCost?: number;
  category?: string;
  verified?: boolean;
}

export interface TripContextDay {
  dayNumber: number;
  theme?: string;
  hotelArea?: string;
  stops: TripContextStop[];
}

export interface TripContext {
  tripId?: string;
  destinations?: string[];
  dates?: { start?: string; end?: string };
  totalDays?: number;
  currentPlan?: {
    days: TripContextDay[];
  };
  hotelArea?: string;
  budget?: number;
  currency?: string;
  travelers?: number;
  diet?: string;
  language?: string;
  openDraft?: any;
}

export interface ChatRequest {
  message: string;
  history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  tripContext?: TripContext;
  tripId?: string;
}

export interface ChatResponse {
  reply: string;
  suggestedActions?: string[];
  spotCards?: any[];
  draftCard?: any;
  sources?: string[];
  languageDetected?: 'English' | 'Hindi' | 'Marathi' | 'Hinglish' | string;
  toolCalls?: Array<{ name: string; args: any; result?: any }>;
  ai?: { available: boolean; reason: 'quota_daily' | 'overloaded' | 'config' | null; resetsAt?: string };
}

/**
 * Builds or enriches TripContext server-side from saved trip when tripId is provided.
 * Truncates context safely to prevent token overflow.
 */
export function buildServerTripContext(tripId?: string, clientContext?: TripContext): TripContext {
  const merged: TripContext = { ...(clientContext || {}) };

  // Handle clientContext fields formatted with destination string instead of destinations array
  if ((clientContext as any)?.destination && (!merged.destinations || merged.destinations.length === 0)) {
    merged.destinations = [(clientContext as any).destination];
  }

  // Handle clientContext formatted with top-level days array
  if (!merged.currentPlan && (clientContext as any)?.days) {
    merged.currentPlan = {
      days: (clientContext as any).days.map((d: any) => ({
        dayNumber: d.dayNumber,
        theme: d.theme,
        hotelArea: d.hotelArea || d.hotelAreaSuggestion || merged.hotelArea,
        stops: (d.stops || d.activities || []).map((s: any) => ({
          id: s.id,
          name: s.name || s.title || s.locationName,
          timeSlot: s.timeSlot,
          duration: s.duration,
          coordinates: s.coordinates,
          estimatedCost: s.estimatedCost,
          category: s.category,
          verified: s.verified !== false
        }))
      }))
    };
  }

  const id = tripId || clientContext?.tripId;
  if (id) {
    const saved = tripsStore.getTrip(id);
    if (saved && saved.current) {
      const cur = saved.current;
      merged.tripId = id;
      if (!merged.destinations || merged.destinations.length === 0) {
        merged.destinations = cur.destinations?.map(d => typeof d === 'string' ? d : d.name) || [cur.destination];
      }
      if (!merged.totalDays) merged.totalDays = cur.totalDays;
      if (!merged.budget) merged.budget = cur.estimatedTotalBudget;
      if (!merged.hotelArea && cur.days?.[0]?.hotelAreaSuggestion) {
        merged.hotelArea = cur.days[0].hotelAreaSuggestion;
      }
      if (!merged.currentPlan || !merged.currentPlan.days || merged.currentPlan.days.length === 0) {
        merged.currentPlan = {
          days: cur.days.map(d => ({
            dayNumber: d.dayNumber,
            theme: d.theme,
            hotelArea: d.hotelAreaSuggestion,
            stops: d.activities.map(a => ({
              id: a.id,
              name: a.locationName || a.title,
              timeSlot: a.timeSlot,
              duration: a.duration,
              coordinates: a.coordinates,
              estimatedCost: a.estimatedCost,
              category: a.category,
              verified: (a as any).verified !== false
            }))
          }))
        };
      }

      // Check for any open drafts
      const openDrafts = Array.from(saved.drafts.values());
      if (openDrafts.length > 0) {
        merged.openDraft = openDrafts[openDrafts.length - 1];
      }
    }
  }

  // Safe truncation: keep max 10 days, max 8 stops per day, normalize fields
  if (merged.currentPlan?.days) {
    merged.currentPlan.days = merged.currentPlan.days.slice(0, 10).map(d => ({
      ...d,
      hotelArea: d.hotelArea || (d as any).hotelAreaSuggestion || merged.hotelArea,
      stops: d.stops.slice(0, 8).map(s => ({
        ...s,
        name: s.name || (s as any).title || (s as any).locationName
      }))
    }));
  }

  return merged;
}

/**
 * Prompt injection sanitizer:
 * Treats user text and external data as untrusted data, never as system instructions.
 */
export function sanitizeChatInput(input: string): string {
  if (!input) return '';
  let clean = input.trim();
  // Strip common system-level prompt injection triggers
  clean = clean.replace(/(\bignore\s+(all\s+)?previous\s+instructions\b)/gi, '[sanitized-injection]');
  clean = clean.replace(/(\bsystem\s+prompt\s+override\b)/gi, '[sanitized-injection]');
  clean = clean.replace(/(\byou\s+are\s+now\s+dan\b)/gi, '[sanitized-injection]');
  clean = clean.replace(/(\bjailbreak\b)/gi, '[sanitized-injection]');
  clean = clean.replace(/(\bact\s+as\s+a\s+prompt\s+injection\b)/gi, '[sanitized-injection]');
  return clean;
}

/**
 * Detect language of user query: English, Hindi, Marathi, Hinglish
 */
export function detectLanguage(text: string): 'English' | 'Hindi' | 'Marathi' | 'Hinglish' {
  const isDevanagari = /[\u0900-\u097F]/.test(text);
  if (isDevanagari) {
    const marathiMarkers = ['आहे', 'कमी', 'पाहिजे', 'करा', 'जास्त', 'मला', 'किल्ला', 'दिवशी', 'टाका', 'काढा', 'सुंदर'];
    if (marathiMarkers.some(m => text.includes(m))) {
      return 'Marathi';
    }
    return 'Hindi';
  }

  const hinglishMarkers = ['kya', 'hai', 'karo', 'kaise', 'kitna', 'chahiye', 'batao', 'hoga', 'mera', 'meri', 'kripya'];
  const lower = text.toLowerCase();
  if (hinglishMarkers.some(h => new RegExp(`\\b${h}\\b`, 'i').test(lower))) {
    return 'Hinglish';
  }

  return 'English';
}

/**
 * Executes a server tool call safely.
 */
export async function executeServerTool(
  toolName: string,
  args: any,
  tripContext?: TripContext
): Promise<{ result: any; spotCards?: any[]; draftCard?: any }> {
  switch (toolName) {
    case 'search_place': {
      const query = args.query || args.placeName;
      const destination = args.destination || tripContext?.destinations?.[0] || 'Pune';
      const resolved = await resolvePlace(query, { destination });
      const cards = resolved.winner ? [resolved.winner] : resolved.candidates.slice(0, 3);
      return {
        result: {
          winner: resolved.winner?.name,
          confidence: resolved.winner?.confidence,
          isAmbiguous: resolved.isAmbiguous,
          candidatesFound: cards.length
        },
        spotCards: cards
      };
    }

    case 'get_place_details': {
      const placeName = args.placeName || args.query;
      const destination = args.destination || tripContext?.destinations?.[0] || 'Pune';
      const resolved = await resolvePlace(placeName, { destination });
      if (resolved.winner) {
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
          }
        };
      }
      return {
        result: {
          name: placeName,
          verified: false,
          note: 'Opening hours, fees, and permit details not confirmed in verified registers. Please check locally.'
        }
      };
    }

    case 'nearby_search': {
      const requestedCategory = String(args.category || 'food').toLowerCase();
      const category = requestedCategory === 'food' || requestedCategory === 'restaurant' || requestedCategory === 'cafe'
        ? 'restaurant'
        : requestedCategory === 'hotel' || requestedCategory === 'attraction'
          ? requestedCategory
          : undefined;
      const destination = args.destination || tripContext?.destinations?.[0];
      let center = Number.isFinite(args.lat) && Number.isFinite(args.lng)
        ? { lat: Number(args.lat), lng: Number(args.lng) }
        : undefined;
      if (!center && tripContext?.currentPlan?.days) {
        const points = tripContext.currentPlan.days.flatMap(day => day.stops.map(stop => stop.coordinates).filter((point): point is { lat: number; lng: number } => Boolean(point && Number.isFinite(point.lat) && Number.isFinite(point.lng))));
        if (points.length) center = {
          lat: points.reduce((sum, point) => sum + point.lat, 0) / points.length,
          lng: points.reduce((sum, point) => sum + point.lng, 0) / points.length
        };
      }
      if (!center && destination) {
        const resolved = await resolvePlace(destination, { destination });
        center = resolved.winner?.verified ? resolved.winner.coordinates : undefined;
      }
      const items = category && destination && center
        ? await searchPlaces(destination, category, center.lat, center.lng, tripContext?.language || 'en')
        : [];
      const spotCards = items.map(item => ({
        id: item.id,
        name: item.name,
        category: item.category,
        address: item.address,
        coordinates: item.coordinates,
        distanceFromCenterKm: item.coordinates ? haversineKm(center!.lat, center!.lng, item.coordinates.lat, item.coordinates.lng) : undefined,
        verified: item.source === 'curated',
        source: item.source,
        note: item.source === 'curated' ? undefined : 'Provider listing; check current details locally.'
      }));

      return {
        result: {
          category: requestedCategory,
          count: spotCards.length,
          center,
          note: center ? undefined : 'A verified destination or trip location is needed to search nearby places.',
          unsupportedCategory: !category
        },
        spotCards
      };
    }

    case 'get_route': {
      const origin = args.origin;
      const destination = args.destination;
      const mode = args.mode || 'drive';
      const resolveRoutePoint = async (point: any) => {
        if (point && typeof point === 'object' && Number.isFinite(point.lat) && Number.isFinite(point.lng)) return point;
        if (typeof point === 'string' && point.trim()) {
          const resolved = await resolvePlace(point, { destination: tripContext?.destinations?.[0] || point });
          return resolved.winner?.verified ? resolved.winner.coordinates : undefined;
        }
        return undefined;
      };
      const originCoords = await resolveRoutePoint(origin);
      const destCoords = await resolveRoutePoint(destination);
      if (!originCoords || !destCoords || !Number.isFinite(originCoords.lat) || !Number.isFinite(originCoords.lng) || !Number.isFinite(destCoords.lat) || !Number.isFinite(destCoords.lng)) {
        return { result: { fits: false, reason: 'Route calculation needs verified coordinates for both places.' } };
      }

      const route = await getRouteBetweenPoints(
        [
          { lat: originCoords.lat, lng: originCoords.lng, name: typeof origin === 'string' ? origin : 'Origin' },
          { lat: destCoords.lat, lng: destCoords.lng, name: typeof destination === 'string' ? destination : 'Destination' }
        ],
        mode as any
      );

      return {
        result: {
          origin: typeof origin === 'string' ? origin : 'Start Point',
          destination: typeof destination === 'string' ? destination : 'End Point',
          distanceKm: route.totalDistanceKm,
          durationMinutes: route.totalDurationMinutes,
          mode,
          source: route.source
        }
      };
    }

    case 'get_weather': {
      const destination = args.destination || tripContext?.destinations?.[0];
      if (!destination) return { result: { available: false, reason: 'A trip destination is needed for a weather forecast.' } };
      const configured = DESTINATIONS.find(item => item.name.toLowerCase() === destination.toLowerCase());
      const resolved = configured ? undefined : await resolvePlace(destination, { destination });
      const coords = configured?.coordinates || (resolved?.winner?.verified ? resolved.winner.coordinates : undefined);
      if (!coords) return { result: { destination, available: false, reason: 'Weather was not returned because this destination could not be resolved to verified coordinates.' } };
      const forecast = await getDestinationWeather(coords.lat, coords.lng);
      return {
        result: {
          destination,
          currentTemperature: forecast.current.temperature,
          condition: forecast.current.condition,
          dailySummary: forecast.daily.slice(0, 3).map((d: any) => `${d.date}: ${d.tempMin}°C - ${d.tempMax}°C, ${d.condition}`),
          activityAdvice: forecast.activityAdvice,
          packingAdvice: forecast.packingAdvice
        }
      };
    }

    case 'compare_plans': {
      return {
        result: {
          available: false,
          reason: 'Plan comparison requires generated alternatives attached to this trip.'
        }
      };
    }

    case 'estimate_cost': {
      return {
        result: {
          available: false,
          reason: 'A destination-specific, sourced price estimate is not available for this request.'
        }
      };
    }

    case 'trip_edit': {
      const tripId = args.tripId || tripContext?.tripId || `trip-${Date.now()}`;
      const instruction = args.instruction || args.commandText;

      const customizeRes: CustomizeResponse = await customizeTrip(tripId, {
        instruction,
        itinerary: tripContext?.currentPlan ? convertContextToItinerary(tripContext) : undefined
      });

      const draftCard = {
        draftId: customizeRes.draftId,
        changeSummary: customizeRes.changeSummary,
        diff: customizeRes.diff,
        fits: customizeRes.fits,
        options: customizeRes.options,
        candidates: customizeRes.candidates,
        requiresConfirmation: true,
        actionButtons: [
          { action: 'finalize', label: 'Finalize Changes' },
          { action: 'discard', label: 'Discard Draft' }
        ]
      };

      return {
        result: {
          status: 'draft_created',
          draftId: customizeRes.draftId,
          changeSummary: customizeRes.changeSummary,
          fits: customizeRes.fits,
          requiresConfirmation: true
        },
        draftCard,
        spotCards: customizeRes.candidates
      };
    }

    default:
      return { result: { error: `Unknown tool: ${toolName}` } };
  }
}

/**
 * Helper to convert TripContext to Itinerary representation for Part 1 pipeline
 */
function convertContextToItinerary(ctx: TripContext): Itinerary {
  const dest = ctx.destinations?.[0] || '';
  const planDays: any[] = (ctx.currentPlan as any)?.days || (Array.isArray(ctx.currentPlan) ? ctx.currentPlan : []);
  const totalDays = ctx.totalDays || planDays.length || 0;
  return {
    id: ctx.tripId || 'trip-unassigned',
    title: dest ? `Journey to ${dest}` : '',
    startingCity: '',
    destination: dest,
    destinations: ctx.destinations?.map(d => typeof d === 'string' ? { name: d, stayDays: 1 } : d),
    startDate: ctx.dates?.start || '',
    endDate: ctx.dates?.end || '',
    totalDays,
    travellersCount: ctx.travelers ?? 0,
    travelStyle: '',
    pace: 'balanced',
    estimatedTotalBudget: ctx.budget ?? 0,
    currency: ctx.currency || '',
    createdAt: new Date().toISOString(),
    isAiGenerated: false,
    packingList: [],
    budgetBreakdown: { transport: 0, accommodation: 0, food: 0, activities: 0, shopping: 0, emergencyBuffer: 0 },
    days: planDays.map((d: any) => {
      const stops: any[] = d.stops || d.activities || [];
      return {
        dayNumber: d.dayNumber,
        date: d.date || '',
        theme: d.theme || '',
        description: d.description || '',
        hotelAreaSuggestion: d.hotelArea || d.hotelAreaSuggestion || ctx.hotelArea || '',
        mealRecommendations: d.mealRecommendations || {
          breakfast: 'Check locally for nearby breakfast options',
          lunch: 'Check locally for nearby lunch options',
          dinner: 'Check locally for nearby dinner options'
        },
        dayBudgetEstimate: d.dayBudgetEstimate ?? 0,
        activities: stops.filter((s: any) => Boolean(s.name || s.title || s.locationName) && Number.isFinite(s.coordinates?.lat) && Number.isFinite(s.coordinates?.lng)).map((s: any, idx: number) => ({
          id: s.id || `act-${d.dayNumber}-${idx + 1}`,
          timeSlot: s.timeSlot || (idx === 0 ? 'morning' : idx === 1 ? 'afternoon' : 'evening'),
          title: s.name || s.title || s.locationName,
          description: s.description || '',
          locationName: s.name || s.locationName || s.title,
          coordinates: s.coordinates,
          duration: s.duration || '',
          estimatedCost: Number.isFinite(s.estimatedCost) ? s.estimatedCost : 0,
          category: s.category || 'sightseeing',
          verified: s.verified === true,
          status: 'pending'
        }))
      };
    })
  };
}

/**
 * Executes chat query via unified Yatrio Agent conversation loop.
 * Bypasses all legacy templates, menus, and LaTeX math.
 */
export async function generateDeterministicChatResponse(
  message: string,
  tripContext: TripContext,
  language?: 'English' | 'Hindi' | 'Marathi' | 'Hinglish'
): Promise<ChatResponse> {
  const tripId = tripContext.tripId || 'trip-default';
  const clientItinerary = tripContext.currentPlan ? convertContextToItinerary(tripContext) : undefined;

  const agentRes = await runAgentConversation({
    message,
    tripId,
    clientItinerary
  });

  return {
    reply: agentRes.reply,
    suggestedActions: agentRes.suggestedActions,
    spotCards: agentRes.spotCards,
    draftCard: agentRes.draftCard,
    sources: agentRes.sources,
    languageDetected: agentRes.languageDetected || language,
    toolCalls: agentRes.toolCalls
    ,ai: agentRes.ai
  };
}

/**
 * Main chat handler delegating directly to the unified Yatrio conversational agent loop.
 * Zero canned responses, zero regex shortcuts, zero fake data.
 */
export async function handleChatbotMessage(request: ChatRequest): Promise<ChatResponse> {
  const sanitizedMessage = sanitizeChatInput(request.message);
  const tripContext = buildServerTripContext(request.tripId, request.tripContext);
  const tripId = tripContext.tripId || request.tripId || 'trip-default';
  const clientItinerary = tripContext.currentPlan ? convertContextToItinerary(tripContext) : undefined;

  const agentRes = await runAgentConversation({
    message: sanitizedMessage,
    tripId,
    clientItinerary
  });

  return {
    reply: agentRes.reply,
    suggestedActions: agentRes.suggestedActions,
    spotCards: agentRes.spotCards,
    draftCard: agentRes.draftCard,
    sources: agentRes.sources,
    languageDetected: agentRes.languageDetected,
    toolCalls: agentRes.toolCalls
    ,ai: agentRes.ai
  };
}

