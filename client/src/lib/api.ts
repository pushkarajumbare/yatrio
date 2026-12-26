import { 
  Destination, 
  Itinerary, 
  WeatherData, 
  PlaceItem, 
  TravellerExperience, 
  ThreePlansResult, 
  RouteDetails,
  HotelSearchRequest,
  HotelSearchResponse,
  FoodSearchRequest,
  FoodSearchResponse,
  PhotoAssetAttribution,
  CustomizationResponse,
  NearbyPlaceItem,
  PoiDetailInfo,
  DiscoveredPoiItem,
  FeaturedEarthPin,
  EarthSearchCandidate,
  GeoHierarchyNode,
  EarthDiscoveryResponse,
  EarthGeoLevel
} from '../types/index.js';
import { INITIAL_DESTINATIONS, INITIAL_EXPERIENCES } from '../data/mockData.js';
import { aiStatusMessage } from './aiStatus.js';

const PRODUCTION_BACKEND_URL = 'https://yatrio-8rgv.onrender.com';

export function normalizeApiBaseUrl(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  return cleaned.replace(/\/api$/i, '');
}

export function resolveApiBaseUrl(): string {
  const metaEnv = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};
  const envUrl = normalizeApiBaseUrl(
    metaEnv.VITE_API_URL || metaEnv.VITE_API_BASE_URL || ''
  );
  if (envUrl) return envUrl;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return PRODUCTION_BACKEND_URL;
    }
  }
  return '';
}

export const BASE_URL = resolveApiBaseUrl();

let backendWarmed = false;

/**
 * Quietly wakes up the Render free-tier backend on app boot so initial requests hit an active container.
 */
export function warmUpBackend(): void {
  if (backendWarmed || typeof window === 'undefined') return;
  backendWarmed = true;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  fetch(`${BASE_URL}/api/health`, { method: 'GET', signal: controller.signal })
    .catch(() => {})
    .finally(() => window.clearTimeout(timer));
}

interface ApiFetchOptions {
  timeoutMs?: number;
  retries?: number;
}

/**
 * Wrapper around fetch for Yatrio backend API calls with Render cold-start timeout & transient 502/503/504 wake-up retry.
 */
export async function apiFetch(
  endpointPath: string,
  init: RequestInit = {},
  options: ApiFetchOptions = {}
): Promise<Response> {
  const path = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const url = `${BASE_URL}${path}`;
  const timeoutMs = options.timeoutMs ?? 45000;
  const maxRetries = options.retries ?? 1;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (init.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    init.signal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      globalThis.clearTimeout(timer);
      init.signal?.removeEventListener('abort', onExternalAbort);

      const isTransientWakeStatus = response.status === 502 || response.status === 503 || response.status === 504;
      if (isTransientWakeStatus && attempt < maxRetries) {
        await new Promise((r) => globalThis.setTimeout(r, 1500));
        continue;
      }
      return response;
    } catch (err: any) {
      globalThis.clearTimeout(timer);
      init.signal?.removeEventListener('abort', onExternalAbort);

      if (init.signal?.aborted) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => globalThis.setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }

  throw new Error('Backend request failed after retry');
}

export async function getDestinations(params?: { search?: string; region?: string; budgetTier?: string; tag?: string }): Promise<Destination[]> {
  try {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.region) query.set('region', params.region);
    if (params?.budgetTier) query.set('budgetTier', params.budgetTier);
    if (params?.tag) query.set('tag', params.tag);

    const res = await fetch(`${BASE_URL}/api/destinations?${query.toString()}`);
    if (!res.ok) throw new Error('Network response was not ok');
    const data = await res.json();
    return data.destinations || [];
  } catch (err) {
    console.warn('API call failed, serving local curated destinations:', err);
    let list = [...INITIAL_DESTINATIONS];
    if (params?.search) {
      const s = params.search.toLowerCase();
      list = list.filter(d => d.name.toLowerCase().includes(s) || d.state.toLowerCase().includes(s));
    }
    if (params?.region) {
      list = list.filter(d => d.region.toLowerCase() === params.region?.toLowerCase());
    }
    if (params?.budgetTier) {
      list = list.filter(d => d.budgetTier === params.budgetTier);
    }
    return list;
  }
}

export async function getDestinationById(id: string): Promise<Destination | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/destinations/${id}`);
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('Fetch destination failed, using local match:', err);
  }
  return INITIAL_DESTINATIONS.find(d => d.id === id) || null;
}

export async function getWeather(lat: number, lng: number, startDate?: string, endDate?: string): Promise<WeatherData> {
  try {
    const query = new URLSearchParams({ lat: lat.toString(), lng: lng.toString() });
    if (startDate) query.set('startDate', startDate);
    if (endDate) query.set('endDate', endDate);
    const res = await fetch(`${BASE_URL}/api/weather?${query.toString()}`);
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('Backend weather failed, fetching directly from Open-Meteo:', err);
  }

  // Direct client fallback to Open-Meteo
  try {
    const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`;
    const res = await fetch(openMeteoUrl);
    const data = await res.json();
    const temp = Math.round(data.current?.temperature_2m ?? 24);
    return {
      current: {
        temperature: temp,
        humidity: data.current?.relative_humidity_2m ?? 50,
        condition: temp > 28 ? 'Sunny & Warm' : 'Pleasant & Clear',
        weatherCode: data.current?.weather_code ?? 0,
        windSpeed: data.current?.wind_speed_10m ?? 10
      },
      daily: (data.daily?.time || []).slice(0, 5).map((date: string, i: number) => ({
        date,
        tempMax: Math.round(data.daily.temperature_2m_max[i] ?? 28),
        tempMin: Math.round(data.daily.temperature_2m_min[i] ?? 18),
        condition: 'Clear Sky',
        precipitationProbability: data.daily.precipitation_probability_max[i] ?? 10
      })),
      packingAdvice: ['Light layers', 'Sunscreen & sunglasses', 'Walking shoes'],
      activityAdvice: 'Great conditions for scenic walking tours and photography.',
      source: 'Open-Meteo Direct Client API'
    };
  } catch {
    return {
      current: { temperature: 24, humidity: 55, condition: 'Clear', weatherCode: 1, windSpeed: 10 },
      daily: [],
      packingAdvice: ['Comfortable clothing and layers.'],
      activityAdvice: 'Pleasant sightseeing weather.',
      source: 'Seasonal Average'
    };
  }
}

export async function searchPlaces(query: string, category: string = 'all', lat?: number, lng?: number, language?: string): Promise<PlaceItem[]> {
  try {
    const q = new URLSearchParams({ q: query, category });
    if (lat && lng) {
      q.set('lat', lat.toString());
      q.set('lng', lng.toString());
    }
    q.set('lang', (language || localStorage.getItem('yatrio-language') || 'en').toLowerCase());
    const res = await fetch(`${BASE_URL}/api/places/search?${q.toString()}`);
    if (res.ok) {
      const data = await res.json();
      return data.places || [];
    }
  } catch (err) {
    console.warn('Search places API failed:', err);
  }
  return [];
}

export async function fetchPoiImageApi(
  name: string,
  city: string,
  coordinates?: { lat: number; lng: number }
): Promise<{
  imageUrl?: string;
  thumbnailUrl?: string;
  sourceProvider?: string;
  sourcePageUrl?: string;
  author?: string;
  licenseName?: string;
  licenseUrl?: string;
  attributionText?: string;
  matchConfidence?: number;
} | null> {
  try {
    const q = new URLSearchParams({ name, city });
    if (coordinates?.lat && coordinates?.lng) {
      q.set('lat', String(coordinates.lat));
      q.set('lng', String(coordinates.lng));
    }
    const res = await fetch(`${BASE_URL}/api/places/image?${q.toString()}`);
    if (res.ok) {
      const data = await res.json();
      return data.image || null;
    }
  } catch {}
  return null;
}

export async function reportIncorrectImageApi(
  name: string,
  city: string,
  imageUrl?: string
): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/places/image/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, city, imageUrl })
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface RegionalExploreResponse {
  destination: {
    name: string;
    state?: string;
    country?: string;
    coordinates: { lat: number; lng: number };
  };
  radiusKm: number;
  isBroadRegion?: boolean;
  subAreasCovered?: string[];
  regionalClusters?: Array<{ name: string; count: number }>;
  pois: Array<DiscoveredPoiItem & { verificationWarnings?: string[] }>;
  report: {
    proposedCount: number;
    uniqueCount: number;
    verifiedCount: number;
    partiallyVerifiedCount: number;
    rejectedCount: number;
    effectiveRadiusKm: number;
    citiesCovered: string[];
    rejectedDetails?: Array<{ name: string; reason: string; sources?: string[] }>;
    unknownEntryFeesCount?: number;
    unknownOpeningHoursCount?: number;
  };
}

export async function exploreRegionalDestination(
  destination: string,
  radiusKm: number = 100,
  lat?: number,
  lng?: number,
  strictRadius?: boolean
): Promise<RegionalExploreResponse | null> {
  try {
    const q = new URLSearchParams({ destination, radiusKm: String(radiusKm) });
    if (typeof lat === 'number' && typeof lng === 'number') {
      q.set('lat', String(lat));
      q.set('lng', String(lng));
    }
    if (strictRadius) {
      q.set('strictRadius', 'true');
    }
    const res = await apiFetch(`/api/explore/regional?${q.toString()}`, {}, { timeoutMs: 75000 });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('Regional explore failed:', err);
  }
  return null;
}

export async function discoverSearchAttractionsApi(params: {
  query: string;
  city: string;
  cities?: string[];
  lat?: number;
  lng?: number;
  excludeNames?: string[];
  limit?: number;
  signal?: AbortSignal;
}): Promise<{
  query: string;
  city: string;
  results: Array<
    DiscoveredPoiItem & {
      matchTier?: 'exact' | 'alias' | 'partial' | 'nearby' | 'regional';
      source?: string;
      sources?: string[];
      aliases?: string[];
      area?: string;
    }
  >;
  providersQueried: string[];
  providerStatus?: Array<{ provider: string; ok: boolean; count: number; error?: string }>;
  failedProviders?: string[];
  hasProviderFailures?: boolean;
  cached: boolean;
}> {
  try {
    const q = new URLSearchParams({
      q: params.query.trim(),
      city: params.city.trim() || 'India',
    });
    if (params.cities && params.cities.length > 0) {
      q.set('cities', params.cities.join('||'));
    }
    if (params.lat !== undefined && params.lng !== undefined) {
      q.set('lat', String(params.lat));
      q.set('lng', String(params.lng));
    }
    if (params.excludeNames && params.excludeNames.length > 0) {
      q.set('exclude', params.excludeNames.slice(0, 80).join('||'));
    }
    if (params.limit) q.set('limit', String(params.limit));
    const res = await apiFetch(
      `/api/places/discover-search?${q.toString()}`,
      { signal: params.signal },
      { timeoutMs: 45000 }
    );
    if (!res.ok) {
      return {
        query: params.query,
        city: params.city,
        results: [],
        providersQueried: [],
        failedProviders: [`Search API (HTTP ${res.status})`],
        hasProviderFailures: true,
        cached: false,
      };
    }
    return res.json();
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    return {
      query: params.query,
      city: params.city,
      results: [],
      providersQueried: [],
      failedProviders: ['Search service unreachable'],
      hasProviderFailures: true,
      cached: false,
    };
  }
}

export async function resolvePlaceByName(query: string, destination: string, coordinates?: { lat: number; lng: number }, language?: string): Promise<any> {
  const res = await fetch(`${BASE_URL}/api/places/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, destination, coordinates, language: (language || localStorage.getItem('yatrio-language') || 'en').toLowerCase() })
  });
  if (!res.ok) return { winner: undefined, candidates: [] };
  return res.json();
}

export async function getNearbyPlaces(
  lat: number,
  lng: number,
  category: string = 'all',
  remainingMinutes: number = 60,
  options?: {
    tripId?: string;
    dayNumber?: number;
    around?: string;
    excludeNames?: string[];
  }
): Promise<NearbyPlaceItem[]> {
  try {
    const q = new URLSearchParams({
      lat: lat.toString(),
      lng: lng.toString(),
      category,
      remainingMinutes: remainingMinutes.toString()
    });
    if (options?.tripId) q.set('tripId', options.tripId);
    if (options?.dayNumber) q.set('dayNumber', String(options.dayNumber));
    if (options?.around) q.set('around', options.around);
    if (options?.excludeNames?.length) q.set('exclude', options.excludeNames.slice(0, 40).join('||'));
    const res = await fetch(`${BASE_URL}/api/places/nearby?${q.toString()}`);
    if (res.ok) {
      const data = await res.json();
      return data.places || [];
    }
  } catch (err) {
    console.warn('Fetch nearby places failed:', err);
  }
  return [];
}

export async function generateItinerary(payload: any): Promise<Itinerary> {
  const res = await apiFetch(
    '/api/itineraries/generate',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    },
    { timeoutMs: 75000 }
  );
  if (!res.ok) throw new Error('Failed to generate itinerary');
  return await res.json();
}

export async function modifyItinerary(payload: {
  currentItinerary: Itinerary;
  action:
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
  dayNumber?: number;
  userInstruction?: string;
}): Promise<Itinerary> {
  const res = await fetch(`${BASE_URL}/api/itineraries/modify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to modify itinerary');
  return await res.json();
}

export async function customizeItinerary(payload: {
  currentItinerary: Itinerary;
  instruction: string;
}): Promise<CustomizationResponse> {
  const res = await fetch(`${BASE_URL}/api/itineraries/customize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to customize itinerary');
  return await res.json();
}

export async function searchHotels(params: HotelSearchRequest): Promise<HotelSearchResponse> {
  const res = await apiFetch(
    '/api/hotels/search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    },
    { timeoutMs: 60000 }
  );
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new Error(errBody?.error || 'Failed to search hotels');
  }
  return await res.json();
}

export async function searchFood(params: FoodSearchRequest): Promise<FoodSearchResponse> {
  const res = await apiFetch(
    '/api/food/search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    },
    { timeoutMs: 60000 }
  );
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new Error(errBody?.error || 'Failed to search dining places');
  }
  return await res.json();
}

export async function fetchStayFoodEntityDetails(params: {
  id: string;
  name: string;
  destination: string;
  lat: number;
  lng: number;
  kind: 'hotel' | 'food';
  wikipediaUrl?: string;
}): Promise<{
  gallery: PhotoAssetAttribution[];
  wikiSummary?: string;
  wikiUrl?: string;
  nearbyAttractions: PlaceItem[];
}> {
  const res = await fetch(`${BASE_URL}/api/stay-food/details`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    return { gallery: [], nearbyAttractions: [] };
  }
  return await res.json();
}

export async function structureExperience(originalText: string, destination: string) {
  try {
    const res = await fetch(`${BASE_URL}/api/experiences/structure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ originalText, destination })
    });
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Structure experience API failed:', e);
  }

  return {
    summary: `Authentic traveler notes on navigating ${destination}.`,
    keyTakeaways: [
      'Early starts avoid peak crowds and heat.',
      'Local food outlets provide great value and flavor.'
    ],
    expenseCategory: 'Moderate',
    tags: ['Travel Advice', 'First-hand Tips'],
    suggestedAudience: 'All Travelers'
  };
}

export async function estimateBudget(destination: string, days: number, travellers: number, tier: string) {
  try {
    const res = await fetch(`${BASE_URL}/api/budget/estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destination, days, travellers, tier })
    });
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Budget estimate API failed:', e);
  }

  const basePerDay = tier === 'luxury' ? 8000 : tier === 'budget' ? 1500 : 3500;
  const total = basePerDay * days * travellers;
  return {
    destination,
    tier,
    days,
    travellers,
    costPerPerson: basePerDay * days,
    totalEstimatedCost: total,
    breakdown: {
      transport: Math.round(total * 0.25),
      accommodation: Math.round(total * 0.35),
      food: Math.round(total * 0.20),
      activities: Math.round(total * 0.12),
      shopping: Math.round(total * 0.05),
      emergencyBuffer: Math.round(total * 0.03)
    }
  };
}

export async function generateThreePlans(payload: any): Promise<ThreePlansResult> {
  const res = await apiFetch(
    '/api/itineraries/generate-three',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    },
    { timeoutMs: 75000 }
  );
  if (!res.ok) throw new Error('Failed to generate 3 plans');
  return await res.json();
}

const inFlightRouteRequests = new Map<string, Promise<RouteDetails>>();
const routeClientCache = new Map<string, RouteDetails>();

export function getRouteCacheKey(waypoints: Array<{ lat: number; lng: number }>, mode: string): string {
  const pts = waypoints.map(w => `${w.lat.toFixed(4)},${w.lng.toFixed(4)}`).join('|');
  return `${mode}:${pts}`;
}

export async function calculateRoute(
  waypoints: Array<{ lat: number; lng: number; name?: string }>,
  mode: 'drive' | 'walk' = 'drive',
  signal?: AbortSignal
): Promise<RouteDetails> {
  if (waypoints.length < 2) {
    return {
      totalDistanceKm: 0,
      totalDurationMinutes: 0,
      legs: [],
      coordinates: waypoints.map(w => [w.lat, w.lng]),
      source: 'fallback'
    };
  }

  const key = getRouteCacheKey(waypoints, mode);

  // 1. Check client-side cache
  const cached = routeClientCache.get(key);
  if (cached) {
    return cached;
  }

  // 2. In-flight request deduplication (prevents concurrent double-fetch at same moment)
  if (inFlightRouteRequests.has(key)) {
    return inFlightRouteRequests.get(key)!;
  }

  const requestPromise = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/routing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waypoints, mode }),
        signal
      });
      if (res.ok) {
        const data = await res.json();
        routeClientCache.set(key, data);
        return data;
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw err;
      }
      console.warn('Backend routing failed:', err);
    } finally {
      inFlightRouteRequests.delete(key);
    }

    // Fallback straight-line calculation
    let totalKm = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const p1 = waypoints[i];
      const p2 = waypoints[i + 1];
      const dLat = (p2.lat - p1.lat) * (Math.PI / 180);
      const dLon = (p2.lng - p1.lng) * (Math.PI / 180);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1.lat * (Math.PI / 180)) * Math.cos(p2.lat * (Math.PI / 180)) * Math.sin(dLon / 2) ** 2;
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      totalKm += Math.round(6371 * c * 10) / 10;
    }
    const speed = mode === 'walk' ? 4.5 : 25;
    const fallbackRoute: RouteDetails = {
      totalDistanceKm: Math.round(totalKm * 10) / 10,
      totalDurationMinutes: Math.max(5, Math.round((totalKm / speed) * 60)),
      legs: [],
      coordinates: waypoints.map(w => [w.lat, w.lng]),
      source: 'fallback'
    };
    routeClientCache.set(key, fallbackRoute);
    return fallbackRoute;
  })();

  inFlightRouteRequests.set(key, requestPromise);
  return requestPromise;
}

const autocompleteClientCache = new Map<string, Array<{
  name: string;
  formatted: string;
  lat: number;
  lng: number;
  category?: string;
}>>();

export async function getAutocompleteSuggestions(
  query: string,
  signal?: AbortSignal,
  language?: string
): Promise<Array<{
  name: string;
  formatted: string;
  lat: number;
  lng: number;
  category?: string;
}>> {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 3) return [];
  const lang = (language || localStorage.getItem('yatrio-language') || 'en').toLowerCase();
  const cacheKey = `${normalized}:${lang}`;

  const cached = autocompleteClientCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const res = await fetch(`${BASE_URL}/api/places/autocomplete?q=${encodeURIComponent(query.trim())}&lang=${encodeURIComponent(lang)}`, { signal });
    if (res.ok) {
      const data = await res.json();
      autocompleteClientCache.set(cacheKey, data);
      return data;
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      return [];
    }
    console.debug('Autocomplete request failed', { status: err?.status });
  }
  return [];
}

export async function chatWithTravelAssistant(
  message: string,
  context?: { destination?: string; currentItinerary?: any }
): Promise<{ reply: string; suggestedActions?: string[]; isOffline?: boolean }> {
  try {
    const res = await fetch(`${BASE_URL}/api/travel-assistant/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, context })
    });
    if (res.ok) return await res.json();
  } catch (err: any) {
    console.warn('Travel assistant chat request failed', { status: err?.status });
  }

  return {
    reply: aiStatusMessage({ available: false, reason: 'overloaded' }),
    isOffline: true,
    suggestedActions: []
  };
}

export async function undoItinerary(currentItinerary: Itinerary): Promise<{ canUndo: boolean; restoredItinerary: Itinerary; message: string }> {
  try {
    const res = await fetch(`${BASE_URL}/api/trips/${currentItinerary.id}/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentItinerary })
    });
    if (res.ok) {
      const data = await res.json();
      return {
        canUndo: true,
        restoredItinerary: data.itinerary || data.restoredItinerary || currentItinerary,
        message: 'Reverted to previous version.',
      };
    }
    const legacy = await fetch(`${BASE_URL}/api/itineraries/${currentItinerary.id}/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentItinerary })
    });
    if (!legacy.ok) throw new Error('Undo request failed');
    return await legacy.json();
  } catch (err) {
    console.warn('Undo request failed, falling back locally:', err);
    const history = currentItinerary.versionHistory || [];
    if (history.length > 0) {
      const last = history[history.length - 1];
      return {
        canUndo: history.length > 1,
        restoredItinerary: { ...last.itinerary, versionHistory: history.slice(0, -1) },
        message: `Reverted: "${last.action}"`
      };
    }
    return { canUndo: false, restoredItinerary: currentItinerary, message: 'No earlier version' };
  }
}

export async function redoItinerary(tripId: string): Promise<{ success: boolean; itinerary?: Itinerary; error?: string }> {
  try {
    const res = await fetch(`${BASE_URL}/api/trips/${tripId}/redo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { success: false, error: data.error || 'No undone version to redo' };
    return data;
  } catch {
    return { success: false, error: 'Redo request failed' };
  }
}

export async function chatWithTravelAssistantStream(
  message: string,
  context: {
    destination?: string;
    language?: string;
    currentItinerary?: any;
    history?: any[];
    tripId?: string;
    activeDayNumber?: number;
    selectedAttractions?: string[];
    unscheduledSpots?: string[];
    autoApplyDirect?: boolean;
  },
  onDelta: (chunk: string) => void,
  onDone: (data: { suggestedActions?: string[]; spotCards?: PlaceItem[]; draftCard?: any; updatedItinerary?: Itinerary; cards?: any[]; isOffline?: boolean }) => void,
  signal?: AbortSignal,
  onToolStart?: (tool: string, label: string) => void,
  onToolResult?: (tool: string, ok: boolean, summary: string) => void,
  onCard?: (card: { type: string; payload: any }) => void,
  onChips?: (chips: string[]) => void
): Promise<void> {
  const tripId = context.tripId || context.currentItinerary?.id;
  try {
    const res = await fetch(`${BASE_URL}/api/travel-assistant/chat-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        tripContext: context,
        tripId,
        history: context.history
      }),
      signal
    });

    if (!res.ok || !res.body) {
      const fallback = await chatWithTravelAssistant(message, context);
      onDelta(fallback.reply);
      onDone({ suggestedActions: fallback.suggestedActions, isOffline: fallback.isOffline });
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let latestDraftCard: any = undefined;
    let latestSpotCards: PlaceItem[] = [];
    let latestChips: string[] = [];
    let latestCards: any[] = [];
    let isOffline = false;
    let hasDoneCalled = false;
    let receivedAnyText = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'delta' || data.type === 'token') {
              const textDelta = data.content ?? data.delta ?? '';
              if (textDelta) {
                receivedAnyText = true;
                onDelta(textDelta);
              }
            } else if (data.type === 'tool_start') {
              onToolStart?.(data.tool, data.label);
            } else if (data.type === 'tool_result') {
              onToolResult?.(data.tool, data.ok, data.summary);
            } else if (data.type === 'card') {
              const cardObj = { type: data.cardType || data.type, payload: data.payload };
              latestCards.push(cardObj);
              onCard?.(cardObj);
              if (cardObj.type === 'draft') {
                latestDraftCard = cardObj.payload;
              } else if (cardObj.type === 'candidates' && cardObj.payload?.candidates) {
                latestSpotCards = cardObj.payload.candidates;
              }
            } else if (data.type === 'spot_cards' && data.spotCards) {
              latestSpotCards = data.spotCards;
            } else if (data.type === 'draft_card' && data.draft) {
              latestDraftCard = data.draft;
            } else if (data.type === 'chips' && (data.chips || data.suggestedActions)) {
              latestChips = data.chips || data.suggestedActions;
              onChips?.(latestChips);
            } else if (data.type === 'error') {
              isOffline = true;
              if (!receivedAnyText && data.error) {
                onDelta(data.error);
                receivedAnyText = true;
              }
            } else if (data.type === 'done') {
              hasDoneCalled = true;
              onDone({
                suggestedActions: data.suggestedActions || latestChips,
                spotCards: data.spotCards || latestSpotCards,
                draftCard: data.draftCard || latestDraftCard,
                updatedItinerary: data.updatedItinerary,
                cards: latestCards,
                isOffline: isOffline || data.isOffline
              });
            }
          } catch {
            // Ignore parse errors on malformed chunks
          }
        }
      }
    }
    if (!hasDoneCalled) {
      if (!receivedAnyText) {
        onDelta(isOffline ? 'AI service is currently unavailable. Please try again.' : 'No response received. Please try again.');
      }
      onDone({
        suggestedActions: latestChips,
        spotCards: latestSpotCards,
        draftCard: latestDraftCard,
        cards: latestCards,
        isOffline
      });
    }
    if (tripId) chatHistoryCache.delete(tripId);
  } catch (err: any) {
    if (err?.name === 'AbortError') return;
    console.debug('Streaming chat request failed; using chat endpoint', { status: err?.status });
    try {
      const fallback = await chatWithTravelAssistant(message, context);
      onDelta(fallback.reply);
      onDone({ suggestedActions: fallback.suggestedActions, isOffline: fallback.isOffline });
    } catch {
      onDelta(aiStatusMessage({ available: false, reason: 'overloaded' }));
      onDone({ isOffline: true });
    }
  }
}

const chatHistoryInFlight = new Map<string, Promise<any>>();
const chatHistoryCache = new Map<string, { expiresAt: number; value: any }>();
export async function fetchChatHistory(tripId: string) {
  const cached = chatHistoryCache.get(tripId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const existing = chatHistoryInFlight.get(tripId);
  if (existing) return existing;
  const request = (async () => {
  try {
    const res = await fetch(`${BASE_URL}/api/travel-assistant/history/${tripId}`);
    if (res.ok) {
      const value = await res.json();
      chatHistoryCache.set(tripId, { expiresAt: Date.now() + 15000, value });
      return value;
    }
  } catch (e) {
    // History is optional; keep connection failures quiet and retry on a later trip load.
  }
  return { history: [] };
  })().finally(() => chatHistoryInFlight.delete(tripId));
  chatHistoryInFlight.set(tripId, request);
  return request;
}

export async function clearChatHistory(tripId: string) {
  try {
    const res = await fetch(`${BASE_URL}/api/travel-assistant/history/${tripId}`, { method: 'DELETE' });
    if (res.ok) {
      const value = await res.json();
      chatHistoryCache.delete(tripId);
      return value;
    }
  } catch (e) {
    console.warn('Clear chat history failed:', e);
  }
  return { success: false };
}

export async function finalizeDraft(tripId: string, draftId: string) {
  const res = await fetch(`${BASE_URL}/api/trips/${tripId}/drafts/${draftId}/finalize`, {
    method: 'POST'
  });
  if (!res.ok) throw new Error('Finalize draft failed');
  return await res.json();
}

export async function discardDraft(tripId: string, draftId: string) {
  const res = await fetch(`${BASE_URL}/api/trips/${tripId}/drafts/${draftId}/discard`, {
    method: 'POST'
  });
  if (!res.ok) throw new Error('Discard draft failed');
  return await res.json();
}

export async function getDiagnostics(): Promise<any> {
  const res = await fetch(`${BASE_URL}/api/diagnostics`);
  if (!res.ok) throw new Error('Diagnostics call failed');
  return await res.json();
}

const placeDetailCache = new Map<string, PoiDetailInfo>();
const placeDetailInFlight = new Map<string, Promise<PoiDetailInfo | null>>();

export async function getPlaceDetailsApi(params: {
  id?: string;
  name: string;
  destination?: string;
  city?: string;
  state?: string;
  country?: string;
  lat?: number;
  lng?: number;
  category?: string;
  description?: string;
  address?: string;
  wikidataId?: string;
  wikipediaUrl?: string;
  officialWebsite?: string;
  openingHours?: string;
  entryFeeINR?: number;
  entryFeeUnknown?: boolean;
  openingHoursVerified?: boolean;
  accessibility?: string;
  visitDuration?: string;
  bestTimeToVisit?: string;
  whyVisit?: string;
  tips?: string[];
  sourceUrls?: string[];
  image?: string;
  imageAttribution?: any;
}): Promise<PoiDetailInfo | null> {
  const key = `${params.name.toLowerCase().trim()}|${(params.destination || params.city || '').toLowerCase().trim()}`;
  const cached = placeDetailCache.get(key);
  if (cached) return cached;
  const inflight = placeDetailInFlight.get(key);
  if (inflight) return inflight;

  const req = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/places/details`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as PoiDetailInfo;
      placeDetailCache.set(key, data);
      return data;
    } catch {
      return null;
    } finally {
      placeDetailInFlight.delete(key);
    }
  })();

  placeDetailInFlight.set(key, req);
  return req;
}

export async function getTripById(id: string): Promise<Itinerary | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/trips/${id}`);
    if (res.ok) {
      const data = await res.json();
      return data.current || null;
    }
  } catch (err) {
    console.warn('Failed to fetch trip by id:', err);
  }
  return null;
}

export async function getEarthFeaturedPins(): Promise<FeaturedEarthPin[]> {
  try {
    const res = await fetch(`${BASE_URL}/api/earth/featured`);
    if (res.ok) {
      const data = await res.json();
      return data.pins || [];
    }
  } catch (err) {
    console.warn('Failed to fetch featured Earth pins:', err);
  }
  return [];
}

export async function searchEarthLocationsApi(query: string): Promise<EarthSearchCandidate[]> {
  try {
    if (!query || query.trim().length < 2) return [];
    const q = new URLSearchParams({ q: query.trim() });
    const res = await fetch(`${BASE_URL}/api/earth/search?${q.toString()}`);
    if (res.ok) {
      const data = await res.json();
      return data.candidates || [];
    }
  } catch (err) {
    console.warn('Earth location search failed:', err);
  }
  return [];
}

const earthResolveClientCache = new Map<string, GeoHierarchyNode>();

function normalizeClientCoords(lat: number, lng: number): { lat: number; lng: number } {
  const clampedLat = Number(Math.max(-90, Math.min(90, lat)).toFixed(5));
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  const normalizedLng = Number((wrapped === -180 && lng > 0 ? 180 : wrapped).toFixed(5));
  return { lat: clampedLat, lng: normalizedLng };
}

export async function resolveEarthLocationApi(params: {
  query?: string;
  lat?: number;
  lng?: number;
  level?: EarthGeoLevel;
}): Promise<GeoHierarchyNode | null> {
  try {
    const hasCoords =
      typeof params.lat === 'number' &&
      typeof params.lng === 'number' &&
      Number.isFinite(params.lat) &&
      Number.isFinite(params.lng);
    const norm = hasCoords ? normalizeClientCoords(params.lat!, params.lng!) : undefined;
    const cacheKey = norm
      ? `c:${norm.lat.toFixed(2)},${norm.lng.toFixed(2)},${params.level || 'auto'}`
      : params.query
      ? `q:${params.query.trim().toLowerCase()},${params.level || 'auto'}`
      : '';

    if (cacheKey && earthResolveClientCache.has(cacheKey)) {
      return earthResolveClientCache.get(cacheKey)!;
    }

    const q = new URLSearchParams();
    if (params.query) q.set('q', params.query);
    if (norm) {
      q.set('lat', String(norm.lat));
      q.set('lng', String(norm.lng));
    }
    if (params.level) q.set('level', params.level);
    const res = await fetch(`${BASE_URL}/api/earth/resolve?${q.toString()}`);
    if (res.ok) {
      const data = await res.json();
      const node: GeoHierarchyNode | null = data.node || null;
      if (node && !node.oceanOrUnresolved && cacheKey) {
        if (earthResolveClientCache.size >= 200) {
          const oldest = earthResolveClientCache.keys().next().value;
          if (oldest) earthResolveClientCache.delete(oldest);
        }
        earthResolveClientCache.set(cacheKey, node);
      }
      return node;
    }
  } catch (err) {
    console.warn('Earth location resolution failed:', err);
  }
  return null;
}

export async function discoverEarthAttractionsApi(payload: {
  locationName: string;
  level: EarthGeoLevel;
  country: string;
  countryCode?: string;
  region?: string;
  city?: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
  interests?: string[];
  travelStyle?: string;
}): Promise<EarthDiscoveryResponse | null> {
  const res = await apiFetch(
    '/api/earth/discover',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    { timeoutMs: 75000 }
  );
  if (!res.ok) {
    throw new Error('Failed to discover attractions for this region');
  }
  return await res.json();
}



