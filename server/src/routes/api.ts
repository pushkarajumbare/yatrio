import { Router, Request, Response } from 'express';
import { DESTINATIONS } from '../data/destinations.js';
import { getDestinationWeather } from '../services/weatherService.js';
import { 
  searchPlaces, 
  geocodeLocation, 
  getRouteBetweenPoints, 
  getAutocompleteSuggestions,
  findNearbyPlaces 
} from '../services/placesService.js';
import { 
  generateItinerary, 
  generateThreePlans,
  modifyItinerary, 
  customizeItineraryWithAI,
  structureTravellerExperience,
  chatWithTravelAssistant
} from '../services/geminiService.js';
import { searchHotels } from '../services/hotelService.js';
import { ItineraryGenerationRequest } from '../types/index.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { resolveDestination } from '../services/disambiguationService.js';
import { classifyDestination } from '../utils/geoClassifier.js';
import { checkTripFeasibility } from '../utils/feasibility.js';
import { generateDeterministicPlans } from '../services/deterministicPlanner.js';
import { enrichItineraryWithGemini } from '../services/aiEnricher.js';
import { sanitizeInput, logger } from '../utils/logger.js';
import { customizeTrip } from '../services/customizationService.js';
import { tripsStore } from '../services/tripsStore.js';
import { handleChatbotMessage, ChatRequest } from '../services/chatbotService.js';
import { liveSearchAttractions } from '../services/planner/liveSearchService.js';
import { checkGeoapifyHealth, getCleanGeoapifyKey, isGeoapifyAvailable } from '../services/geoapifyClient.js';
import { runAgentConversation } from '../services/agent/index.js';
import { geminiModel as getGeminiModel } from '../config/gemini.js';
import { aiHealthState, callGemini } from '../services/ai/aiClient.js';
import { resolvePlace } from '../services/placeResolver.js';
import { appCache } from '../utils/cache.js';
import { telemetry } from '../utils/telemetry.js';
import axios from 'axios';

export const apiRouter = Router();

const safeWriteSse = (res: Response, data: string) => {
  if (!res.writableEnded && !res.destroyed) {
    try {
      res.write(data);
    } catch {
      // socket closed or aborted by client, safely ignore
    }
  }
};

const safeEndSse = (res: Response) => {
  if (!res.writableEnded && !res.destroyed) {
    try {
      res.end();
    } catch {
      // socket closed or aborted by client, safely ignore
    }
  }
};

// Health check
apiRouter.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'Yatrio API Backend',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsage: process.memoryUsage(),
    cache: appCache.getStats(),
    telemetry: telemetry.getReport(),
    geminiConfigured: !!process.env.GEMINI_API_KEY,
    ai: aiHealthState(),
    geoapifyConfigured: !!getCleanGeoapifyKey(),
    geoapifyAvailable: isGeoapifyAvailable()
  });
});

// Comprehensive system diagnostics without key exposure
apiRouter.get('/diagnostics', async (req: Request, res: Response) => {
  const geminiConfigured = !!process.env.GEMINI_API_KEY;
  const geoapifyConfigured = !!getCleanGeoapifyKey();

  let geminiLive = false;
  const model = getGeminiModel();
  let geoapifyLive = false;
  let geoDiagStatus: string = 'unconfigured';
  let geoValidFormat = false;
  let geoMessage = 'GEOAPIFY_API_KEY is not set.';
  let weatherLive = false;

  // 1. Check Gemini connectivity
  if (geminiConfigured) {
    try {
      await callGemini({ purpose: 'other', payload: { contents: [{ parts: [{ text: 'Respond with: PING_OK' }] }] }, timeoutMs: 5000 });
      geminiLive = true;
    } catch (err: any) {
      logger.warn('Gemini diagnostics request failed', { model: err?.model || model, status: err?.status, kind: err?.kind });
      geminiLive = false;
    }
  }

  // 2. Check Geoapify connectivity safely
  if (geoapifyConfigured) {
    const geoDiag = await checkGeoapifyHealth(false);
    geoapifyLive = geoDiag.live;
    geoDiagStatus = geoDiag.status;
    geoValidFormat = geoDiag.validFormat;
    geoMessage = geoDiag.message;
  }

  // 3. Check Open-Meteo Weather
  try {
    const wRes = await axios.get(
      'https://api.open-meteo.com/v1/forecast?latitude=25.3176&longitude=82.9739&current=temperature_2m&timezone=auto',
      { timeout: 4000 }
    );
    if (wRes.data?.current?.temperature_2m !== undefined) {
      weatherLive = true;
    }
  } catch {
    weatherLive = false;
  }

  res.json({
    status: 'completed',
    timestamp: new Date().toISOString(),
    services: {
      geminiAi: {
        configured: geminiConfigured,
        model,
        status: geminiLive ? 'LIVE_VERIFIED' : geminiConfigured ? 'FALLBACK_READY' : 'OFFLINE_FALLBACK'
      },
      geoapify: {
        configured: geoapifyConfigured,
        validFormat: geoValidFormat,
        diagnosticStatus: geoDiagStatus,
        message: geoMessage,
        features: ['places', 'routing', 'autocomplete', 'geocoding'],
        status: geoapifyLive ? 'LIVE_VERIFIED' : 'FALLBACK_READY'
      },
      openMeteoWeather: {
        freeApi: true,
        status: weatherLive ? 'LIVE_VERIFIED' : 'FALLBACK_READY'
      },
      destinationsDatabase: {
        count: DESTINATIONS.length,
        status: 'READY'
      }
    }
  });
});


// Destination listing with filters
apiRouter.get('/destinations', (req: Request, res: Response) => {
  try {
    const { search, region, budgetTier, tag } = req.query;
    let list = [...DESTINATIONS];

    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      list = list.filter(d => 
        d.name.toLowerCase().includes(q) || 
        d.state.toLowerCase().includes(q) || 
        d.description.toLowerCase().includes(q) ||
        d.tags.some(t => t.toLowerCase().includes(q))
      );
    }

    if (region && typeof region === 'string') {
      list = list.filter(d => d.region.toLowerCase() === region.toLowerCase());
    }

    if (budgetTier && typeof budgetTier === 'string') {
      list = list.filter(d => d.budgetTier === budgetTier);
    }

    if (tag && typeof tag === 'string') {
      list = list.filter(d => d.tags.some(t => t.toLowerCase() === tag.toLowerCase()));
    }

    res.json({ count: list.length, destinations: list });
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve destinations' });
  }
});

// Single destination details (with dynamic worldwide resolution)
apiRouter.get('/destinations/:id', async (req: Request, res: Response) => {
  try {
    const rawId = req.params.id;
    let dest = DESTINATIONS.find(d => 
      d.id.toLowerCase() === rawId.toLowerCase() || 
      d.name.toLowerCase() === rawId.toLowerCase()
    );
    if (!dest) {
      const formattedName = rawId
        .split('-')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      
      const geocoded = await geocodeLocation(formattedName);
      const lat = geocoded?.lat || 18.5204;
      const lng = geocoded?.lng || 73.8567;
      
      const placesResult = await searchPlaces(formattedName, 'attraction', lat, lng);
      const attractionsList = (placesResult.length > 0 ? placesResult : []).slice(0, 4).map((p, idx) => ({
        id: `${rawId}-attr-${idx + 1}`,
        name: p.name,
        category: (idx % 2 === 0 ? 'heritage' : 'culture') as 'heritage' | 'culture',
        description: `Explore the celebrated attractions and cultural heritage of ${p.name} in ${formattedName}.`,
        estimatedDuration: '2 hours',
        bestTimeToVisit: idx % 2 === 0 ? 'Morning' : 'Late Afternoon',
        image: p.image || 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80',
        coordinates: p.coordinates || { lat: lat + (idx * 0.005), lng: lng + (idx * 0.005) },
        tips: ['Arrive early for scenic vistas and pleasant weather.', 'Carry water and wear walking shoes.']
      }));

      dest = {
        id: rawId.toLowerCase(),
        name: formattedName,
        state: geocoded?.displayName?.split(',').slice(-2, -1)[0]?.trim() || 'Global',
        region: 'West',
        tagline: `Discover the breathtaking wonders and heritage of ${formattedName}`,
        description: `Experience unforgettable travel moments, authentic culture, and iconic sights across ${formattedName}.`,
        heroImage: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1600&q=80',
        gallery: [
          'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80'
        ],
        coordinates: { lat, lng },
        bestSeason: 'October to March',
        idealDurationDays: '2 - 4 Days',
        budgetTier: 'moderate',
        estimatedCostPerDay: {
          budget: 1500,
          moderate: 3500,
          luxury: 8000
        },
        tags: ['Scenic', 'Heritage', 'Culture', 'Exploration'],
        attractions: attractionsList.length > 0 ? attractionsList : [
          {
            id: `${rawId}-landmark-1`,
            name: `${formattedName} Scenic Vantage Point`,
            category: 'nature' as const,
            description: `Historic ramparts and panoramic vistas across the valley.`,
            estimatedDuration: '2.5 hours',
            bestTimeToVisit: 'Sunrise / Early Morning',
            image: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80',
            coordinates: { lat, lng },
            tips: ['Start trek before sunrise for the best views and cooler weather.']
          }
        ],
        aiSummary: `A captivating travel hub renowned for memorable views, heritage architecture, and rich local experiences.`,
        practicalTips: [
          'Pre-check weather forecasts before outdoor explorations.',
          'Support local guides and vendors.',
          'Carry comfortable footwear for walks and trails.'
        ]
      };
    }
    res.json(dest);
  } catch (error) {
    logger.error('Failed to get destination details', { status: (error as any)?.status || (error as any)?.response?.status });
    res.status(500).json({ error: 'Failed to retrieve destination details' });
  }
});

// Live Weather from Open-Meteo with Horizon Detection (>16 days)
apiRouter.get('/weather', async (req: Request, res: Response) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const startDate = req.query.startDate as string | undefined;
    const endDate = req.query.endDate as string | undefined;

    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ error: 'Valid lat and lng query parameters required' });
    }

    const weather = await getDestinationWeather(lat, lng, startDate, endDate);
    res.json(weather);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch weather data' });
  }
});

// Places (Hotels, Restaurants, Attractions)
apiRouter.get('/places/search', async (req: Request, res: Response) => {
  try {
    const query = (req.query.q as string) || (req.query.query as string) || 'Varanasi';
    const category = (req.query.category as any) || 'all';
    const lat = req.query.lat ? parseFloat(req.query.lat as string) : undefined;
    const lng = req.query.lng ? parseFloat(req.query.lng as string) : undefined;
    const language = typeof req.query.lang === 'string' ? sanitizeInput(req.query.lang, 8) : 'en';
    const tripId = typeof req.query.tripId === 'string' ? sanitizeInput(req.query.tripId, 120) : undefined;
    const stopId = typeof req.query.stopId === 'string' ? sanitizeInput(req.query.stopId, 120) : undefined;
    const dayNumber = req.query.dayNumber ? parseInt(req.query.dayNumber as string, 10) : undefined;
    const around = typeof req.query.around === 'string' ? sanitizeInput(req.query.around, 160) : undefined;

    const places = await searchPlaces(query, category, lat, lng, language, {
      tripId,
      stopId,
      dayNumber,
      around
    });
    res.json({ count: places.length, places });
  } catch (error) {
    res.status(500).json({ error: 'Failed to search places' });
  }
});

// Live Attraction Search beyond preloaded discovery lists
apiRouter.get('/places/discover-search', async (req: Request, res: Response) => {
  try {
    const query = typeof req.query.q === 'string' ? sanitizeInput(req.query.q, 140) : '';
    const city = typeof req.query.city === 'string' ? sanitizeInput(req.query.city, 140) : 'India';
    const lat = req.query.lat ? parseFloat(req.query.lat as string) : undefined;
    const lng = req.query.lng ? parseFloat(req.query.lng as string) : undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 12;
    const excludeNames =
      typeof req.query.exclude === 'string'
        ? req.query.exclude.split('||').map((s) => sanitizeInput(s, 120)).filter(Boolean)
        : [];
    let cities: Array<{ name: string; lat?: number; lng?: number }> | undefined;
    if (typeof req.query.cities === 'string' && req.query.cities.trim()) {
      cities = req.query.cities
        .split('||')
        .map((c) => sanitizeInput(c, 120))
        .filter(Boolean)
        .map((name) => ({ name }));
    }

    if (!query || query.trim().length < 2) {
      return res.json({
        query,
        city,
        results: [],
        providersQueried: [],
        providerStatus: [],
        failedProviders: [],
        hasProviderFailures: false,
        cached: false,
      });
    }

    const result = await liveSearchAttractions({
      query,
      city,
      cities,
      lat,
      lng,
      excludeNames,
      limit,
    });
    res.json(result);
  } catch (error) {
    logger.warn('Live attraction search failed', { error: (error as any)?.message });
    res.status(500).json({ error: 'Failed to search live attractions' });
  }
});

// Contextual Nearby Places with Proximity & Smart Rules
apiRouter.get('/places/nearby', async (req: Request, res: Response) => {
  try {
    const lat = req.query.lat ? parseFloat(req.query.lat as string) : undefined;
    const lng = req.query.lng ? parseFloat(req.query.lng as string) : undefined;
    const category = (req.query.category as string) || 'all';
    const remainingMinutes = req.query.remainingMinutes ? parseInt(req.query.remainingMinutes as string) : 60;
    const tripId = typeof req.query.tripId === 'string' ? sanitizeInput(req.query.tripId, 120) : undefined;
    const stopId = typeof req.query.stopId === 'string' ? sanitizeInput(req.query.stopId, 120) : undefined;
    const dayNumber = req.query.dayNumber ? parseInt(req.query.dayNumber as string, 10) : undefined;
    const around = typeof req.query.around === 'string' ? sanitizeInput(req.query.around, 160) : undefined;
    const excludeRaw = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    const excludeNames = excludeRaw ? excludeRaw.split('||').map((s) => sanitizeInput(s, 140)).filter(Boolean) : undefined;

    if ((lat === undefined || lng === undefined || isNaN(lat) || isNaN(lng)) && !tripId && !around && !stopId) {
      return res.status(400).json({ error: 'Valid lat and lng query parameters or tripId/around required' });
    }

    const nearby = await findNearbyPlaces(lat || 0, lng || 0, category, remainingMinutes, {
      tripId,
      stopId,
      dayNumber,
      around,
      excludeNames
    });
    res.json({ count: nearby.length, places: nearby });
  } catch (error) {
    logger.error('Nearby places request failed', { status: (error as any)?.status || (error as any)?.response?.status });
    res.status(500).json({ error: 'Failed to find nearby places' });
  }
});

// Free Real Attraction Image Search (Wikimedia Commons & Openverse with Attribution)
apiRouter.get('/places/image', async (req: Request, res: Response) => {
  try {
    const name = typeof req.query.name === 'string' ? sanitizeInput(req.query.name, 160) : '';
    const city = typeof req.query.city === 'string' ? sanitizeInput(req.query.city, 120) : '';
    const lat = req.query.lat ? parseFloat(req.query.lat as string) : undefined;
    const lng = req.query.lng ? parseFloat(req.query.lng as string) : undefined;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const { fetchPoiImage } = await import('../services/planner/poiImageService.js');
    const image = await fetchPoiImage(`poi-${name.toLowerCase()}`, name, city, {
      coordinates: typeof lat === 'number' && !isNaN(lat) && typeof lng === 'number' && !isNaN(lng) ? { lat, lng } : undefined,
    });
    res.json({ image });
  } catch (error) {
    res.status(500).json({ error: 'Failed to resolve attraction image' });
  }
});

// Rich Place Detail Panel Endpoint (Wikipedia + Wikidata + Official Sites + Wikimedia Gallery + Gemini Grounded Summary + Google Maps Links)
apiRouter.post('/places/details', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? sanitizeInput(body.name, 160) : '';
    if (!name) return res.status(400).json({ error: 'name is required' });

    const { getRichPoiDetails } = await import('../services/planner/poiDetailService.js');
    const details = await getRichPoiDetails({
      id: body.id ? sanitizeInput(String(body.id), 160) : undefined,
      name,
      destination: body.destination ? sanitizeInput(String(body.destination), 140) : undefined,
      city: body.city ? sanitizeInput(String(body.city), 120) : undefined,
      state: body.state ? sanitizeInput(String(body.state), 120) : undefined,
      country: body.country ? sanitizeInput(String(body.country), 120) : undefined,
      lat: typeof body.lat === 'number' ? body.lat : undefined,
      lng: typeof body.lng === 'number' ? body.lng : undefined,
      category: body.category ? sanitizeInput(String(body.category), 80) : undefined,
      description: body.description ? sanitizeInput(String(body.description), 800) : undefined,
      address: body.address ? sanitizeInput(String(body.address), 300) : undefined,
      wikidataId: body.wikidataId ? sanitizeInput(String(body.wikidataId), 40) : undefined,
      wikipediaUrl: body.wikipediaUrl ? sanitizeInput(String(body.wikipediaUrl), 320) : undefined,
      officialWebsite: body.officialWebsite ? sanitizeInput(String(body.officialWebsite), 320) : undefined,
      openingHours: body.openingHours ? sanitizeInput(String(body.openingHours), 180) : undefined,
      entryFeeINR: typeof body.entryFeeINR === 'number' ? body.entryFeeINR : undefined,
      entryFeeUnknown: typeof body.entryFeeUnknown === 'boolean' ? body.entryFeeUnknown : undefined,
      openingHoursVerified: typeof body.openingHoursVerified === 'boolean' ? body.openingHoursVerified : undefined,
      accessibility: body.accessibility ? sanitizeInput(String(body.accessibility), 160) : undefined,
      visitDuration: body.visitDuration ? sanitizeInput(String(body.visitDuration), 80) : undefined,
      bestTimeToVisit: body.bestTimeToVisit ? sanitizeInput(String(body.bestTimeToVisit), 160) : undefined,
      whyVisit: body.whyVisit ? sanitizeInput(String(body.whyVisit), 400) : undefined,
      tips: Array.isArray(body.tips) ? body.tips.map((t: any) => sanitizeInput(String(t), 240)) : undefined,
      sourceUrls: Array.isArray(body.sourceUrls) ? body.sourceUrls.map((s: any) => String(s).slice(0, 320)) : undefined,
      image: typeof body.image === 'string' ? body.image.slice(0, 600) : undefined,
      imageAttribution: body.imageAttribution,
    });
    res.json(details);
  } catch (error: any) {
    logger.error('Place details request failed', { message: error?.message });
    res.status(500).json({ error: 'Failed to retrieve place details' });
  }
});

// Report Incorrect Attraction Image (invalidates mismatched cache entry)
apiRouter.post('/places/image/report', async (req: Request, res: Response) => {
  try {
    const name = typeof req.body?.name === 'string' ? sanitizeInput(req.body.name, 160) : '';
    const city = typeof req.body?.city === 'string' ? sanitizeInput(req.body.city, 120) : '';
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.slice(0, 500) : undefined;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const { reportIncorrectPoiImage } = await import('../services/planner/poiImageService.js');
    reportIncorrectPoiImage(name, city, imageUrl);
    res.json({ reported: true });
  } catch {
    res.status(500).json({ error: 'Failed to report image' });
  }
});

// Complete Regional Discovery Endpoint (~100 km radius or full state/region multi-hub clusters)
apiRouter.get('/explore/regional', async (req: Request, res: Response) => {
  try {
    const destination = typeof req.query.destination === 'string' ? sanitizeInput(req.query.destination, 160) : '';
    const radiusKmRaw = req.query.radiusKm ? parseFloat(req.query.radiusKm as string) : 100;
    const radiusKm = Math.max(5, Math.min(500, isNaN(radiusKmRaw) ? 100 : radiusKmRaw));
    const strictRadius = req.query.strictRadius === 'true';
    const lat = req.query.lat ? parseFloat(req.query.lat as string) : undefined;
    const lng = req.query.lng ? parseFloat(req.query.lng as string) : undefined;

    if (!destination) {
      return res.status(400).json({ error: 'destination query parameter is required' });
    }

    const { resolveDestinationGeography } = await import('../services/planner/destinationResolver.js');
    const { discoverRegionalPois } = await import('../services/planner/regionalDiscoveryService.js');
    const { detectMacroRegionContext } = await import('../services/planner/earthDiscoveryService.js');

    const resolved = await resolveDestinationGeography(destination, 'en');
    const coords =
      typeof lat === 'number' && !isNaN(lat) && typeof lng === 'number' && !isNaN(lng)
        ? { lat, lng }
        : resolved.coordinates;

    const macroCtx = await detectMacroRegionContext({
      destination: resolved.canonicalName || destination,
      adminArea: resolved.adminArea,
      country: resolved.country,
      coordinates: coords,
      bbox: resolved.bbox,
    }).catch(() => null);

    const isBroadRegion = Boolean(macroCtx?.isBroadRegion);
    const effectiveRadius =
      isBroadRegion && !strictRadius && radiusKm >= 95
        ? Math.max(radiusKm, macroCtx!.effectiveRadiusKm)
        : radiusKm;

    const maxOneWayMinutes = Math.round((effectiveRadius / 45) * 60);
    const regionalResult = await discoverRegionalPois({
      destination: macroCtx?.cleanName || resolved.canonicalName || destination,
      coordinates: macroCtx?.atlasNode?.coordinates || coords,
      totalDays: isBroadRegion ? 7 : 5,
      archetype: resolved.archetype,
      state: resolved.adminArea,
      country: resolved.country,
      countryCode: resolved.countryCode,
      explorationRange: effectiveRadius <= 15 ? 'main_only' : effectiveRadius <= 40 ? 'nearby' : 'regional_circuit',
      isRegionalArea: isBroadRegion,
      regionRadiusKm: effectiveRadius,
      bbox: macroCtx?.bbox || resolved.bbox,
      subHubs: macroCtx?.subHubs,
      maxOneWayMinutes,
    });

    const filteredPois = regionalResult.pois.filter(
      (p) => (p.distanceFromHubKm ?? 0) <= effectiveRadius + (isBroadRegion ? 35 : 2)
    );

    const verifiedCount = filteredPois.filter((p) => p.verificationStatus === 'verified').length;
    const partiallyVerifiedCount = filteredPois.filter(
      (p) => p.verificationStatus === 'partially_verified'
    ).length;
    const unverifiedCount = filteredPois.filter((p) => p.verificationStatus === 'unverified').length;
    const unknownOpeningHoursCount = filteredPois.filter((p) => !p.openingHours).length;
    const unknownEntryFeesCount = filteredPois.filter((p) => p.entryFeeINR === undefined).length;

    const clusterCounts = new Map<string, number>();
    for (const p of filteredPois) {
      const cName = (p.city || resolved.canonicalName || destination).trim();
      clusterCounts.set(cName, (clusterCounts.get(cName) || 0) + 1);
    }
    const regionalClusters = Array.from(clusterCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const citiesCovered = Array.from(
      new Set([
        ...(macroCtx?.subHubs?.map((h) => h.name) || []),
        ...filteredPois.map((p) => p.city).filter(Boolean) as string[],
      ])
    );

    res.json({
      destination: {
        name: macroCtx?.cleanName || resolved.canonicalName || destination,
        state: resolved.adminArea,
        country: resolved.country,
        coordinates: macroCtx?.atlasNode?.coordinates || coords,
      },
      radiusKm: effectiveRadius,
      isBroadRegion,
      subAreasCovered: macroCtx?.subHubs?.map((h) => h.name) || [],
      regionalClusters,
      pois: filteredPois,
      report: {
        ...regionalResult.report,
        verifiedCount,
        partiallyVerifiedCount,
        unverifiedCount,
        acceptedCount: filteredPois.length,
        acceptedUnscheduledCount: filteredPois.length,
        unknownOpeningHoursCount,
        unknownEntryFeesCount,
        citiesCovered: citiesCovered.length > 0 ? citiesCovered : [resolved.canonicalName || destination],
        effectiveRadiusKm: effectiveRadius,
      },
    });
  } catch (error) {
    logger.error('Regional explore failed', { message: (error as any)?.message });
    res.status(500).json({ error: 'Failed to discover regional attractions' });
  }
});

// ==================== EXPLORE & PLAN: INTERACTIVE EARTH DISCOVERY ENDPOINTS ====================
apiRouter.get('/earth/featured', async (_req: Request, res: Response) => {
  try {
    const { getFeaturedEarthPins } = await import('../services/planner/earthDiscoveryService.js');
    res.json({ pins: getFeaturedEarthPins() });
  } catch (error) {
    logger.error('Earth featured pins failed', { message: (error as any)?.message });
    res.status(500).json({ error: 'Failed to load Earth pins' });
  }
});

apiRouter.get('/earth/search', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? sanitizeInput(req.query.q, 140) : '';
    if (!q || q.trim().length < 2) {
      return res.json({ candidates: [] });
    }
    const { searchEarthLocations } = await import('../services/planner/earthDiscoveryService.js');
    const candidates = await searchEarthLocations(q);
    res.json({ candidates });
  } catch (error) {
    logger.error('Earth search failed', { message: (error as any)?.message });
    res.status(500).json({ error: 'Failed to search global destinations' });
  }
});

apiRouter.get('/earth/resolve', async (req: Request, res: Response) => {
  try {
    const query = typeof req.query.q === 'string' ? sanitizeInput(req.query.q, 160) : undefined;
    const latRaw = req.query.lat !== undefined ? parseFloat(String(req.query.lat)) : undefined;
    const lngRaw = req.query.lng !== undefined ? parseFloat(String(req.query.lng)) : undefined;
    const levelRaw = typeof req.query.level === 'string' ? req.query.level : undefined;
    const level =
      levelRaw === 'country' || levelRaw === 'region' || levelRaw === 'city'
        ? levelRaw
        : undefined;

    if (!query && (latRaw === undefined || lngRaw === undefined || Number.isNaN(latRaw) || Number.isNaN(lngRaw))) {
      return res.status(400).json({ error: 'Provide either q or valid lat & lng parameters' });
    }

    const { resolveEarthLocation } = await import('../services/planner/earthDiscoveryService.js');
    const node = await resolveEarthLocation({ query, lat: latRaw, lng: lngRaw, level });
    res.json({ node });
  } catch (error) {
    logger.error('Earth location resolution failed', { message: (error as any)?.message });
    res.status(500).json({ error: 'Failed to resolve location on Earth' });
  }
});

apiRouter.post('/earth/discover', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const locationName = sanitizeInput(String(body.locationName || body.region || body.country || ''), 160);
    if (!locationName) {
      return res.status(400).json({ error: 'locationName is required' });
    }
    const levelRaw = String(body.level || 'region');
    const level = levelRaw === 'country' || levelRaw === 'city' ? levelRaw : 'region';
    const lat = Number(body.coordinates?.lat);
    const lng = Number(body.coordinates?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Valid coordinates { lat, lng } are required' });
    }
    const bbox =
      Array.isArray(body.bbox) && body.bbox.length === 4 && body.bbox.every((n: any) => Number.isFinite(Number(n)))
        ? (body.bbox.map(Number) as [number, number, number, number])
        : undefined;

    const { discoverEarthRegionAttractions } = await import('../services/planner/earthDiscoveryService.js');
    const discovery = await discoverEarthRegionAttractions({
      locationName,
      level,
      country: sanitizeInput(String(body.country || locationName), 120),
      countryCode: typeof body.countryCode === 'string' ? sanitizeInput(body.countryCode, 8) : undefined,
      region: typeof body.region === 'string' ? sanitizeInput(body.region, 120) : undefined,
      city: typeof body.city === 'string' ? sanitizeInput(body.city, 120) : undefined,
      coordinates: { lat, lng },
      bbox,
      interests: Array.isArray(body.interests) ? body.interests.map((i: any) => sanitizeInput(String(i), 60)) : [],
      travelStyle: typeof body.travelStyle === 'string' ? sanitizeInput(body.travelStyle, 100) : undefined,
    });
    res.json(discovery);
  } catch (error) {
    logger.error('Earth regional attraction discovery failed', { message: (error as any)?.message });
    res.status(500).json({ error: 'Failed to discover attractions for the selected Earth region' });
  }
});

// Real Hotel Search with Geoapify, OpenStreetMap Overpass/Nominatim & Partner Comparison Links
apiRouter.post('/hotels/search', async (req: Request, res: Response) => {
  try {
    const {
      destination,
      checkIn,
      checkOut,
      guests = 2,
      rooms = 1,
      budgetTier = 'all',
      propertyType = 'all',
      radiusKm = 15,
      lat,
      lng,
      tripId,
      stopId,
      dayNumber,
      around
    } = req.body;

    if (!destination && !tripId && !around) {
      return res.status(400).json({ error: 'destination or tripId is required' });
    }
    const result = await searchHotels({
      destination: destination || 'Trip Destination',
      checkIn,
      checkOut,
      guests: Number(guests),
      rooms: Number(rooms),
      budgetTier,
      propertyType,
      radiusKm: Number(radiusKm),
      lat: lat ? Number(lat) : undefined,
      lng: lng ? Number(lng) : undefined,
      tripId,
      stopId,
      dayNumber: dayNumber ? Number(dayNumber) : undefined,
      around
    });
    res.json(result);
  } catch (error) {
    const status = (error as any)?.status || (error as any)?.response?.status || 500;
    if (status === 400) {
      return res.status(400).json({
        error: (error as Error).message || 'Invalid stay search parameters',
        field: (error as any)?.field,
      });
    }
    logger.error('Hotel search request failed', { status });
    res.status(500).json({ error: 'Failed to search hotels' });
  }
});

// Unified Food, Cafes, Street Food & Dining Search
apiRouter.post('/food/search', async (req: Request, res: Response) => {
  try {
    const {
      destination,
      query,
      category = 'all',
      cuisine,
      radiusKm = 10,
      lat,
      lng,
      tripId,
      stopId,
      dayNumber,
      around,
      vegetarianOnly = false,
      pureVegOnly = false,
      nonVegOnly = false,
      budgetFriendlyOnly = false,
      openNowOnly = false,
    } = req.body || {};

    if (!destination && !tripId && !around && (typeof lat !== 'number' || typeof lng !== 'number')) {
      return res.status(400).json({ error: 'destination, coordinates, or tripId is required' });
    }

    const { searchUnifiedFood } = await import('../services/planner/stayFoodService.js');
    const result = await searchUnifiedFood({
      destination: destination || 'Delhi',
      query,
      category,
      cuisine,
      radiusKm: Number(radiusKm),
      lat: typeof lat === 'number' ? lat : lat ? Number(lat) : undefined,
      lng: typeof lng === 'number' ? lng : lng ? Number(lng) : undefined,
      tripId,
      stopId,
      dayNumber: dayNumber ? Number(dayNumber) : undefined,
      around,
      vegetarianOnly: Boolean(vegetarianOnly),
      pureVegOnly: Boolean(pureVegOnly),
      nonVegOnly: Boolean(nonVegOnly),
      budgetFriendlyOnly: Boolean(budgetFriendlyOnly),
      openNowOnly: Boolean(openNowOnly),
    });

    res.json(result);
  } catch (error) {
    logger.error('Food search request failed', { message: (error as any)?.message });
    res.status(500).json({ error: 'Failed to search dining places' });
  }
});

// Stay & Food Entity Details (Multi-photo Wikimedia Commons gallery + Wiki summary + nearby attractions)
apiRouter.post('/stay-food/details', async (req: Request, res: Response) => {
  try {
    const { id, name, destination, lat, lng, kind = 'hotel', wikipediaUrl } = req.body || {};
    if (!name || typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ error: 'name, lat, and lng are required' });
    }
    const { getStayFoodEntityDetails } = await import('../services/planner/stayFoodService.js');
    const details = await getStayFoodEntityDetails({
      id: String(id || name),
      name: sanitizeInput(String(name), 180),
      destination: sanitizeInput(String(destination || ''), 120),
      lat,
      lng,
      kind: kind === 'food' ? 'food' : 'hotel',
      wikipediaUrl: typeof wikipediaUrl === 'string' && wikipediaUrl.startsWith('https://en.wikipedia.org/wiki/') ? wikipediaUrl : undefined,
    });
    res.json(details);
  } catch (error) {
    logger.error('Stay/food details request failed', { message: (error as any)?.message });
    res.status(500).json({ error: 'Failed to load property details' });
  }
});

// Geocode
apiRouter.get('/geocode', async (req: Request, res: Response) => {
  try {
    const query = req.query.q as string;
    if (!query) {
      return res.status(400).json({ error: 'Query parameter q is required' });
    }
    const location = await geocodeLocation(query);
    if (!location) {
      return res.status(404).json({ error: 'Location not found' });
    }
    res.json(location);
  } catch (error) {
    res.status(500).json({ error: 'Geocoding request failed' });
  }
});

// AI Itinerary Generation
apiRouter.post('/itineraries/generate', async (req: Request, res: Response) => {
  try {
    const body: ItineraryGenerationRequest = req.body;
    if (!body.destination || !body.startDate || !body.endDate) {
      return res.status(400).json({ error: 'destination, startDate, and endDate are required' });
    }
    const itinerary = await generateItinerary(body);
    if (itinerary) {
      tripsStore.saveTrip(itinerary);
    }
    res.json(itinerary);
  } catch (error) {
    logger.error('Itinerary generation failed', {
      error: (error as any)?.message,
      status: (error as any)?.status || (error as any)?.response?.status
    });
    res.status(500).json({ error: 'Failed to generate itinerary' });
  }
});

// AI Itinerary Modification
apiRouter.post('/itineraries/modify', async (req: Request, res: Response) => {
  try {
    const { currentItinerary, action, dayNumber, userInstruction } = req.body;
    if (!currentItinerary || !action) {
      return res.status(400).json({ error: 'currentItinerary and action are required' });
    }
    const modified = await modifyItinerary(currentItinerary, action, dayNumber, userInstruction);
    res.json(modified);
  } catch (error) {
    logger.error('Itinerary modification failed', { status: (error as any)?.status || (error as any)?.response?.status });
    res.status(500).json({ error: 'Failed to modify itinerary' });
  }
});

// ==========================================
// Part 1: Trip Customization & Draft Flow
// ==========================================

// GET /api/trips/:id - Retrieve trip with current committed version and version history
apiRouter.get('/trips/:id', (req: Request, res: Response) => {
  const trip = tripsStore.getTrip(req.params.id);
  if (!trip) {
    return res.status(404).json({ error: `Trip "${req.params.id}" not found.` });
  }
  res.json({
    id: trip.id,
    current: trip.current,
    history: trip.history
  });
});

// POST /api/trips/:id/customize - Parse & evaluate customization, create non-destructive DRAFT
apiRouter.post('/trips/:id/customize', async (req: Request, res: Response) => {
  try {
    const tripId = req.params.id;
    const { instruction, commands, itinerary } = req.body;
    if (!instruction && (!commands || commands.length === 0)) {
      return res.status(400).json({ error: 'Instruction or typed commands are required.' });
    }

    const result = await customizeTrip(tripId, { instruction, commands, itinerary });
    res.json(result);
  } catch (error) {
    logger.error('Trip customization failed', { status: (error as any)?.status || (error as any)?.response?.status });
    res.status(500).json({ error: 'Failed to customize trip' });
  }
});

// POST /api/trips/:id/drafts/:draftId/finalize - Commit draft into trip current
apiRouter.post('/trips/:id/drafts/:draftId/finalize', (req: Request, res: Response) => {
  try {
    const { id: tripId, draftId } = req.params;
    const result = tripsStore.finalizeDraft(tripId, draftId);
    if (!result.success) {
      return res.status(404).json({ error: result.error });
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to finalize draft' });
  }
});

// POST /api/trips/:id/drafts/:draftId/discard - Discard draft version
apiRouter.post('/trips/:id/drafts/:draftId/discard', (req: Request, res: Response) => {
  try {
    const { id: tripId, draftId } = req.params;
    const discarded = tripsStore.discardDraft(tripId, draftId);
    if (!discarded) {
      return res.status(404).json({ error: `Draft "${draftId}" not found for trip "${tripId}".` });
    }
    res.json({ success: true, message: `Draft "${draftId}" discarded.` });
  } catch (error) {
    res.status(500).json({ error: 'Failed to discard draft' });
  }
});

// POST /api/trips/:id/undo - Revert last committed version
apiRouter.post('/trips/:id/undo', (req: Request, res: Response) => {
  try {
    const tripId = req.params.id;
    const result = tripsStore.undoTrip(tripId);
    if (!result || !result.success) {
      return res.status(400).json({ error: result?.error || 'Unable to undo trip' });
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to undo trip change' });
  }
});

// POST /api/trips/:id/redo - Reapply last undone version
apiRouter.post('/trips/:id/redo', (req: Request, res: Response) => {
  try {
    const tripId = req.params.id;
    const result = tripsStore.redoTrip(tripId);
    if (!result || !result.success) {
      return res.status(400).json({ error: result?.error || 'Unable to redo trip' });
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to redo trip change' });
  }
});

// Natural-language AI Itinerary Customization (Backwards-compatible legacy route + Streaming SSE support)
apiRouter.post('/itineraries/customize', async (req: Request, res: Response) => {
  try {
    const { currentItinerary, instruction, tripId: reqTripId, stream } = req.body;
    const tripId = reqTripId || currentItinerary?.id;
    let baseItinerary = currentItinerary;
    if (!baseItinerary && tripId) {
      baseItinerary = tripsStore.getTrip(tripId)?.current;
    }
    if (!baseItinerary || !instruction) {
      return res.status(400).json({ error: 'Valid tripId (or currentItinerary) and instruction are required' });
    }
    const finalTripId = tripId || baseItinerary.id || `trip-${Date.now()}`;

    const isStream = Boolean(
      stream === true ||
      req.query.stream === 'true' ||
      req.headers.accept?.includes('text/event-stream')
    );

    if (isStream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const controller = new AbortController();
      req.on('close', () => controller.abort());

      try {
        const agentRes = await runAgentConversation({
          message: instruction,
          tripId: finalTripId,
          clientItinerary: baseItinerary,
          signal: controller.signal,
          callbacks: {
            onToken: (chunk) => {
              safeWriteSse(res, `data: ${JSON.stringify({ type: 'token', content: chunk, delta: chunk, text: chunk })}\n\n`);
              safeWriteSse(res, `data: ${JSON.stringify({ type: 'delta', content: chunk })}\n\n`);
            },
            onToolStart: (tool, label) => {
              safeWriteSse(res, `data: ${JSON.stringify({ type: 'tool_start', tool, label })}\n\n`);
            },
            onToolResult: (tool, ok, summary) => {
              safeWriteSse(res, `data: ${JSON.stringify({ type: 'tool_result', tool, ok, summary })}\n\n`);
            },
            onCard: (card) => {
              safeWriteSse(res, `data: ${JSON.stringify({ type: 'card', cardType: card.type, card, payload: card.payload })}\n\n`);
              if (card.type === 'draft') {
                safeWriteSse(res, `data: ${JSON.stringify({ type: 'draft_card', draft: card.payload })}\n\n`);
              }
            },
            onChips: (chips) => {
              safeWriteSse(res, `data: ${JSON.stringify({ type: 'chips', chips, suggestedActions: chips })}\n\n`);
            }
          }
        });

        safeWriteSse(res, `data: ${JSON.stringify({
          type: 'done',
          reply: agentRes.reply,
          suggestedActions: agentRes.suggestedActions,
          draftCard: agentRes.draftCard,
          spotCards: agentRes.spotCards,
          isOffline: agentRes.isOffline,
          ai: agentRes.ai
        })}\n\n`);
        safeEndSse(res);
      } catch (err: any) {
        const isAbort = err?.name === 'AbortError' || err?.code === 'ABORT_ERR' || err?.message?.includes('aborted') || req.destroyed;
        if (!isAbort) {
          logger.error('Customize stream failed', { status: err?.status || err?.response?.status });
          safeWriteSse(res, `data: ${JSON.stringify({ type: 'error', error: 'Streaming error' })}\n\n`);
        }
        safeEndSse(res);
      }
      return;
    }

    const draftRes = await customizeTrip(finalTripId, { instruction, itinerary: baseItinerary });

    res.json({
      itinerary: draftRes.draftItinerary || baseItinerary,
      changesApplied: [draftRes.changeSummary],
      modificationSummary: draftRes.changeSummary,
      draftId: draftRes.draftId,
      diff: draftRes.diff,
      fits: draftRes.fits,
      options: draftRes.options,
      candidates: draftRes.candidates,
      followUpSuggestions: draftRes.followUpSuggestions
    });
  } catch (error) {
    logger.error('Natural-language customization failed', { status: (error as any)?.status || (error as any)?.response?.status });
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to customize itinerary' });
    }
  }
});

// AI Traveller Story Structuring
apiRouter.post('/experiences/structure', async (req: Request, res: Response) => {
  try {
    const { originalText, destination } = req.body;
    if (!originalText) {
      return res.status(400).json({ error: 'originalText is required' });
    }
    const structured = await structureTravellerExperience(originalText, destination || 'India');
    res.json(structured);
  } catch (error) {
    res.status(500).json({ error: 'Failed to structure experience' });
  }
});

// Budget Estimation API
apiRouter.post('/budget/estimate', (req: Request, res: Response) => {
  try {
    const { destination, days = 3, travellers = 1, tier = 'moderate' } = req.body;
    const dest = DESTINATIONS.find(d => d.name.toLowerCase().includes(destination?.toLowerCase() || '')) || DESTINATIONS[0];
    
    const costPerDay = tier === 'luxury' 
      ? dest.estimatedCostPerDay.luxury 
      : tier === 'budget' 
      ? dest.estimatedCostPerDay.budget 
      : dest.estimatedCostPerDay.moderate;

    const total = costPerDay * Number(days) * Number(travellers);

    res.json({
      destination: dest.name,
      tier,
      days,
      travellers,
      costPerPerson: costPerDay * Number(days),
      totalEstimatedCost: total,
      breakdown: {
        transport: Math.round(total * 0.25),
        accommodation: Math.round(total * 0.35),
        food: Math.round(total * 0.20),
        activities: Math.round(total * 0.12),
        shopping: Math.round(total * 0.05),
        emergencyBuffer: Math.round(total * 0.03)
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to calculate budget estimate' });
  }
});

// Autocomplete Places & Cities
apiRouter.post('/places/resolve', async (req: Request, res: Response) => {
  const query = typeof req.body?.query === 'string' ? sanitizeInput(req.body.query, 160) : '';
  const destination = typeof req.body?.destination === 'string' ? sanitizeInput(req.body.destination, 160) : '';
  const coordinates = req.body?.coordinates;
  const language = typeof req.body?.language === 'string' ? sanitizeInput(req.body.language, 8) : 'en';
  if (!query || !destination) return res.status(400).json({ error: 'query and destination are required' });
  try {
    const result = await resolvePlace(query, { destination, coordinates, language });
    res.json(result);
  } catch (error: any) {
    logger.warn('Place resolution failed', { provider: 'place-resolver', endpoint: '/api/places/resolve', status: error?.status || error?.response?.status, code: error?.code });
    res.status(500).json({ error: 'Could not resolve place' });
  }
});

apiRouter.get('/places/autocomplete', async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string) || '';
    if (!q || q.trim().length < 3) {
      return res.json([]);
    }
    const language = typeof req.query.lang === 'string' ? sanitizeInput(req.query.lang, 8) : 'en';
    const suggestions = await getAutocompleteSuggestions(q, language);
    res.json(suggestions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get autocomplete suggestions' });
  }
});

// Geoapify Routing & Distance Metrics
apiRouter.post('/routing', async (req: Request, res: Response) => {
  try {
    const { waypoints, mode = 'drive' } = req.body;
    if (!waypoints || !Array.isArray(waypoints) || waypoints.length < 2) {
      return res.status(400).json({ error: 'At least 2 waypoints with lat and lng are required' });
    }
    const route = await getRouteBetweenPoints(waypoints, mode);
    res.json(route);
  } catch (error) {
    logger.error('Routing calculation failed', { status: (error as any)?.status || (error as any)?.response?.status });
    res.status(500).json({ error: 'Failed to calculate route' });
  }
});

// Generate 3 Distinct Itinerary Plans (Recommended, Budget Smart, Comfort & Experience)
apiRouter.post('/itineraries/generate-three', async (req: Request, res: Response) => {
  try {
    const body: ItineraryGenerationRequest = req.body;
    if (!body.destination || !body.startDate || !body.endDate) {
      return res.status(400).json({ error: 'destination, startDate, and endDate are required' });
    }
    const threePlans = await generateThreePlans(body);
    if (threePlans?.recommended) tripsStore.saveTrip(threePlans.recommended);
    if (threePlans?.budgetSmart) tripsStore.saveTrip(threePlans.budgetSmart);
    if (threePlans?.comfortExperience) tripsStore.saveTrip(threePlans.comfortExperience);
    res.json(threePlans);
  } catch (error) {
    logger.error('Three-plan generation failed', {
      error: (error as any)?.message,
      status: (error as any)?.status || (error as any)?.response?.status,
      kind: (error as any)?.kind
    });
    res.status(500).json({ error: 'Failed to generate 3 plans' });
  }
});

// Interactive AI Travel Assistant Chat (Unified Conversational Agent)
apiRouter.post('/travel-assistant/chat', async (req: Request, res: Response) => {
  try {
    const { message, tripContext, context, tripId } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'User message is required' });
    }
    const resolvedTripId = tripId || tripContext?.tripId || context?.tripId || 'trip-default';
    const clientItin = tripContext?.currentItinerary || context?.currentItinerary;
    const response = await runAgentConversation({
      message,
      tripId: resolvedTripId,
      clientItinerary: clientItin,
      language: tripContext?.language || context?.language,
      tripContext: {
        activeDayNumber: tripContext?.activeDayNumber ?? context?.activeDayNumber,
        selectedAttractions: tripContext?.selectedAttractions ?? context?.selectedAttractions,
        unscheduledSpots: tripContext?.unscheduledSpots ?? context?.unscheduledSpots,
        autoApplyDirect: Boolean(tripContext?.autoApplyDirect ?? context?.autoApplyDirect),
      },
    });
    res.json(response);
  } catch (error) {
    logger.error('Travel assistant chat failed', { status: (error as any)?.status || (error as any)?.response?.status, kind: (error as any)?.kind });
    res.status(500).json({ error: 'Chat assistant error' });
  }
});

// Interactive AI Travel Assistant Chat (Streaming SSE via Agent Loop)
apiRouter.post('/travel-assistant/chat-stream', async (req: Request, res: Response) => {
  try {
    const { message, tripContext, context, tripId } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'User message is required' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    const timeoutId = setTimeout(() => {
      if (!res.writableEnded) {
        logger.warn('Travel assistant stream timed out after 55s');
        const timeoutMsg = 'The request took too long to complete. Please try asking again.';
        safeWriteSse(res, `data: ${JSON.stringify({ type: 'delta', content: timeoutMsg })}\n\n`);
        safeWriteSse(res, `data: ${JSON.stringify({ type: 'done', reply: timeoutMsg, isOffline: true })}\n\n`);
        safeEndSse(res);
        controller.abort();
      }
    }, 55000);
    res.on('finish', () => clearTimeout(timeoutId));
    res.on('close', () => clearTimeout(timeoutId));

    const resolvedTripId = tripId || tripContext?.tripId || context?.tripId || 'trip-default';
    const clientItin = tripContext?.currentItinerary || context?.currentItinerary;

    const response = await runAgentConversation({
      message,
      tripId: resolvedTripId,
      clientItinerary: clientItin,
      language: tripContext?.language || context?.language,
      tripContext: {
        activeDayNumber: tripContext?.activeDayNumber ?? context?.activeDayNumber,
        selectedAttractions: tripContext?.selectedAttractions ?? context?.selectedAttractions,
        unscheduledSpots: tripContext?.unscheduledSpots ?? context?.unscheduledSpots,
        autoApplyDirect: Boolean(tripContext?.autoApplyDirect ?? context?.autoApplyDirect),
      },
      signal: controller.signal,
      callbacks: {
        onToken: (chunk) => {
          safeWriteSse(res, `data: ${JSON.stringify({ type: 'delta', content: chunk })}\n\n`);
          safeWriteSse(res, `data: ${JSON.stringify({ type: 'token', content: chunk })}\n\n`);
        },
        onToolStart: (tool, label) => {
          safeWriteSse(res, `data: ${JSON.stringify({ type: 'tool_start', tool, label })}\n\n`);
        },
        onToolResult: (tool, ok, summary) => {
          safeWriteSse(res, `data: ${JSON.stringify({ type: 'tool_result', tool, ok, summary })}\n\n`);
        },
        onCard: (card) => {
          safeWriteSse(res, `data: ${JSON.stringify({ type: 'card', cardType: card.type, payload: card.payload })}\n\n`);
          if (card.type === 'draft') {
            safeWriteSse(res, `data: ${JSON.stringify({ type: 'draft_card', draft: card.payload })}\n\n`);
          }
          if (card.type === 'candidates') {
            safeWriteSse(res, `data: ${JSON.stringify({ type: 'spot_cards', spotCards: card.payload.candidates })}\n\n`);
          }
        },
        onChips: (chips) => {
          safeWriteSse(res, `data: ${JSON.stringify({ type: 'chips', suggestedActions: chips })}\n\n`);
        }
      }
    });

    safeWriteSse(res, `data: ${JSON.stringify({
      type: 'done',
      reply: response.reply,
      suggestedActions: response.suggestedActions,
      spotCards: response.spotCards,
      draftCard: response.draftCard,
      updatedItinerary: response.updatedItinerary,
      sources: response.sources
    })}\n\n`);
    safeEndSse(res);
  } catch (error: any) {
    const isAbort = error?.name === 'AbortError' || error?.code === 'ABORT_ERR' || error?.message?.includes('aborted') || req.destroyed || res.destroyed;
    if (!isAbort) {
      logger.error('Travel assistant stream failed', { status: (error as any)?.status || (error as any)?.response?.status, kind: (error as any)?.kind });
      const errorMsg = 'AI is temporarily unavailable. Please try again.';
      safeWriteSse(res, `data: ${JSON.stringify({ type: 'error', error: errorMsg })}\n\n`);
      safeWriteSse(res, `data: ${JSON.stringify({ type: 'delta', content: errorMsg })}\n\n`);
      safeWriteSse(res, `data: ${JSON.stringify({ type: 'done', reply: errorMsg, isOffline: true })}\n\n`);
    }
    safeEndSse(res);
  }
});

// Trip Conversation History Persistence
apiRouter.get('/travel-assistant/history/:tripId', (req: Request, res: Response) => {
  const { tripId } = req.params;
  const history = tripsStore.getChatHistory(tripId);
  res.json({ tripId, history });
});

apiRouter.delete('/travel-assistant/history/:tripId', (req: Request, res: Response) => {
  const { tripId } = req.params;
  tripsStore.clearChatHistory(tripId);
  res.json({ tripId, success: true, message: 'Chat history cleared' });
});

// Itinerary Version Stack for Undo / Redo
apiRouter.post('/itineraries/:id/undo', (req: Request, res: Response) => {
  try {
    const { currentItinerary } = req.body;
    if (!currentItinerary) {
      return res.status(400).json({ error: 'currentItinerary is required' });
    }

    const history = currentItinerary.versionHistory || [];
    if (history.length === 0) {
      return res.json({ canUndo: false, restoredItinerary: currentItinerary, message: 'No earlier version available' });
    }

    const lastVersion = history[history.length - 1];
    const newHistory = history.slice(0, -1);

    res.json({
      canUndo: newHistory.length > 0,
      restoredItinerary: {
        ...lastVersion.itinerary,
        versionHistory: newHistory
      },
      message: `Reverted: "${lastVersion.action}"`
    });
  } catch (e) {
    logger.error('Undo failed', { status: (e as any)?.status || (e as any)?.response?.status });
    res.status(500).json({ error: 'Failed to undo itinerary' });
  }
});

// Place feedback endpoint for user signals (Section 10)
apiRouter.post('/feedback/place', (req: Request, res: Response) => {
  try {
    const { placeId, placeName, destination, feedbackType, comments } = req.body;
    if (!placeId && !placeName) {
      return res.status(400).json({ error: 'placeId or placeName is required' });
    }
    logger.info('Received user feedback on place', {
      placeId,
      placeName,
      destination,
      feedbackType,
      comments: sanitizeInput(comments || '', 300)
    });
    res.json({
      status: 'success',
      recordedAt: new Date().toISOString(),
      message: 'Feedback recorded for review.'
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to record feedback' });
  }
});

// Server-Sent Events (SSE) Stream for Itinerary Generation (Section 2 & 10)
apiRouter.post('/itineraries/generate-stream', async (req: Request, res: Response) => {
  try {
    const body: ItineraryGenerationRequest = req.body;
    if (!body.destination) {
      return res.status(400).json({ error: 'destination is required' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (stage: string, message: string, data?: any) => {
      res.write(`data: ${JSON.stringify({ stage, message, data, timestamp: new Date().toISOString() })}\n\n`);
    };

    sendEvent('parsing', 'Normalizing request parameters and intent...');
    const normalized = normalizeTripRequest(body);

    sendEvent('resolving', `Resolving destination geography for ${normalized.destination}...`);
    const resolved = resolveDestination(normalized.destination);

    sendEvent('feasibility', 'Checking terrain constraints and seasonal safety...');
    const classification = classifyDestination(resolved.canonicalName, normalized.interests);
    const feasibility = checkTripFeasibility(normalized, classification);

    sendEvent('planning', 'Generating terrain-aware deterministic schedule...');
    const deterministic = await generateDeterministicPlans(normalized);

    sendEvent('costing', 'Computing exact rule-based cost breakdowns...');
    sendEvent('validating', 'Enforcing hard physical and lexical validation rules...');

    if (process.env.GEMINI_API_KEY) {
      sendEvent('enriching_text', 'Enriching descriptions and tips with Gemini...');
      try {
        await enrichItineraryWithGemini(deterministic.plans.recommended, classification.primary, normalized.language || 'en');
      } catch (e: any) {
        logger.warn('Streaming enrichment bypassed', { provider: 'gemini', endpoint: 'generateContent', status: e?.status || e?.response?.status, kind: e?.kind });
      }
    }

    sendEvent('completed', 'Itinerary generation completed successfully.', deterministic);
    res.end();
  } catch (error: any) {
    logger.error('Stream generation failed', { status: error?.status || error?.response?.status, kind: error?.kind });
    res.write(`data: ${JSON.stringify({ stage: 'error', error: 'Generation failed' })}\n\n`);
    res.end();
  }
});

