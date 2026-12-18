import {
  NormalizedTripRequest,
  PlanGenerationResult,
  Itinerary,
  PlanType,
  GenerationMetadata
} from '../types/index.js';
import { classifyDestination } from '../utils/geoClassifier.js';
import { checkTripFeasibility } from '../utils/feasibility.js';
import { findCuratedTrek, buildTrekItinerary } from '../utils/trekPlanner.js';
import * as SunCalc from 'suncalc';
import { getVerifiedPoisForDestination, geocodeLocation, haversineKm } from './placesService.js';
import { schedulePoisIntoDays } from '../utils/scheduler.js';
import { calculateTripBudget } from '../utils/costModel.js';
import { validateItinerary } from '../utils/planValidator.js';
import { DESTINATIONS } from '../data/destinations.js';
import { allocateDaysForMultiCity, resolveCityMetadata, MultiCityAllocationPlan } from '../utils/dayAllocator.js';
import { normalizeDestinationName } from '../utils/destinationAliases.js';
import { calculateDistanceMeters, calculateNameSimilarity } from '../utils/entityResolver.js';
import { discoverRegionalPois, finalizeResearchReport } from './planner/regionalDiscoveryService.js';
import { isAdministrativeOrBannedEntity } from './planner/placeVerifier.js';
import { evaluatePoiAvailability } from './planner/touristRelevanceClassifier.js';
import { checkOperatingSchedule } from '../data/operatingCalendars.js';
import { buildServerGoogleMapsUrls } from '../utils/googleMaps.js';

/**
 * Builds a single complete Itinerary plan for a specific plan type
 */
function assembleItinerary(
  request: NormalizedTripRequest,
  planType: PlanType,
  days: any[],
  archetype: any,
  suggestedExtras: any[] = [],
  feasibilityWarnings: string[] = []
): Itinerary {
  const budgetResult = calculateTripBudget({
    archetype,
    totalDays: request.totalDays,
    travellersCount: request.travellersCount,
    budgetTier: request.budgetTier,
    days,
    planType
  });

  const matchedDest = DESTINATIONS.find(d => 
    d.name.toLowerCase().includes(request.destination.toLowerCase()) || 
    request.destination.toLowerCase().includes(d.name.toLowerCase())
  );

  const planTitles: Record<PlanType, string> = {
    recommended: `Curated ${request.destination} Experience (${request.totalDays} Days)`,
    budgetSmart: `Smart Saver ${request.destination} Expedition (${request.totalDays} Days)`,
    comfortExperience: `Comfort & Heritage ${request.destination} Journey (${request.totalDays} Days)`
  };

  const hasFallbackStops = days.some(d =>
    d.activities?.some((a: any) => a.provenance?.estimated || a.provenance?.source === 'synthesized' || a.provenance?.verified === false || a.isAiEstimated)
  );

  const warnings = [...feasibilityWarnings];
  if (hasFallbackStops && !warnings.includes('Nearby-place data temporarily limited')) {
    warnings.push('Nearby-place data temporarily limited');
  }

  const itinerary: Itinerary = {
    id: `itin-${request.destination.toLowerCase().replace(/[^a-z0-9]/g, '')}-${planType}-${Date.now()}`,
    title: planTitles[planType],
    startingCity: request.startingCity,
    destination: request.destination,
    destinations: request.destinations,
    isMultiDestination: request.isMultiDestination,
    destinationDetails: matchedDest,
    startDate: request.startDate,
    endDate: request.endDate,
    totalDays: request.totalDays,
    travellersCount: request.travellersCount,
    travelStyle: (request.interests && request.interests.length > 0) ? request.interests.join(', ') : 'Cultural & Scenic',
    pace: request.pace,
    planType,
    planTag: planType === 'budgetSmart' ? 'Budget Smart (~35% Lower)' : planType === 'comfortExperience' ? 'Relaxed & Premium' : 'Recommended Balanced',
    estimatedTotalBudget: budgetResult.totalEstimatedBudget,
    currency: 'INR',
    budgetBreakdown: budgetResult.breakdown,
    days,
    packingList: [
      'Government Photo ID & Permits',
      'Comfortable walking/hiking footwear',
      'Weather-appropriate seasonal layers',
      'Personal medications and hydration pack'
    ],
    aiExplanation: `Deterministic terrain-aware plan engineered for ${request.destination} (${archetype}) with zero hallucinations.`,
    createdAt: new Date().toISOString(),
    isAiGenerated: false, // Deterministic plan is NEVER falsely marked AI generated
    generation: {
      source: 'deterministic',
      confidence: hasFallbackStops ? 0.70 : 0.95,
      usedFallback: hasFallbackStops,
      dataSources: ['Curated Gazetteer', 'OpenStreetMap', 'Wikipedia', 'TAAN Survey Records'],
      attributions: ['OpenStreetMap contributors (ODbL)', 'Wikipedia / Wikimedia (CC BY-SA)'],
      generatedAt: new Date().toISOString(),
      warnings
    },
    suggestedExtras
  };

  // Run Validator
  const validation = validateItinerary(itinerary, archetype);
  itinerary.quality = {
    mustSeeCoverage: validation.quality.coveragePct,
    totalTravelKm: validation.quality.totalTravelKm || 0,
    totalTravelMinutes: validation.quality.totalTransitMin,
    backtrackingKm: validation.quality.backtrackingKm,
    budgetFit: validation.quality.budgetFit,
    confidenceScore: validation.quality.score
  };
  itinerary.planQuality = itinerary.quality;
  if (itinerary.generation) {
    itinerary.generation.confidence = Math.min(itinerary.generation.confidence, validation.quality.score / 100);
    itinerary.generation.warnings = Array.from(new Set([...(itinerary.generation.warnings || []), ...validation.warnings]));
  }

  return itinerary;
}

/**
 * Deterministic Planning Engine (Stage 4-7)
 * Produces 3 distinct verified, terrain-aware plans with exact budget sums and zero hard violations.
 */
export async function generateDeterministicPlans(
  request: NormalizedTripRequest
): Promise<PlanGenerationResult> {
  const lookupDestination = normalizeDestinationName(request.destination);
  // 1. Classification
  const classification = classifyDestination(lookupDestination, request.interests);

  // 2. Feasibility Check
  const feasibility = checkTripFeasibility(request, classification);

  // 2B. Multi-City Planning Check
  const isMulti = request.isMultiDestination || (request.destinations && request.destinations.length > 1);
  if (isMulti && request.destinations && request.destinations.length > 1) {
    // Resolve real geocoded coordinates for every multi-city stop before allocation so unknown towns never fall back to Pune
    const cityInputs = await Promise.all(
      request.destinations.map(async (d: any) => {
        const name = typeof d === 'string' ? d.trim() : String(d.name || '').trim();
        const pinnedDays = typeof d === 'string' ? undefined : (d.stayDays >= 1 ? d.stayDays : undefined);
        const existingCoords =
          typeof d !== 'string' && d.coordinates && Number.isFinite(d.coordinates.lat) && Number.isFinite(d.coordinates.lng)
            ? d.coordinates
            : undefined;
        let coords = existingCoords;
        if (!coords) {
          const geo = await geocodeLocation(name).catch(() => null);
          if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) {
            coords = { lat: geo.lat, lng: geo.lng };
          }
        }
        return {
          name,
          pinnedDays,
          coordinates: coords,
        };
      })
    );

    const allocation = allocateDaysForMultiCity(
      cityInputs,
      request.totalDays,
      { startingCity: request.startingCity, userFixedOrder: true }
    );

    if (allocation.isInfeasible) {
      const emptyItin = (type: PlanType) => assembleItinerary(request, type, [], classification.primary, [], [allocation.infeasibilityReason!]);
      return {
        plans: {
          recommended: emptyItin('recommended'),
          budgetSmart: emptyItin('budgetSmart'),
          comfortExperience: emptyItin('comfortExperience')
        },
        classification,
        feasibility: {
          ok: false,
          severity: 'infeasible',
          reasons: [allocation.infeasibilityReason!],
          alternatives: ['Extend trip duration to cover trek and intercity travel days', 'Focus on a single destination']
        },
        generation: {
          source: 'deterministic',
          confidence: 0.95,
          usedFallback: false,
          dataSources: ['Curated Gazetteer', 'TAAN Survey Records'],
          attributions: ['Yatrio Spatial Engine'],
          generatedAt: new Date().toISOString(),
          warnings: [allocation.infeasibilityReason!]
        }
      };
    }

    return await generateMultiCityDeterministicPlans(request, allocation, classification);
  }

  // 3. Resolve Coordinates
  const matchedDest = DESTINATIONS.find(d => 
      d.name.toLowerCase().includes(lookupDestination.toLowerCase()) || 
    lookupDestination.toLowerCase().includes(d.name.toLowerCase())
  );
  let centerLat = request.coordinates?.lat || matchedDest?.coordinates.lat;
  let centerLng = request.coordinates?.lng || matchedDest?.coordinates.lng;

  const DESTINATION_CENTERS: Record<string, { lat: number; lng: number }> = {
    'agra': { lat: 27.1751, lng: 78.0421 },
    'alleppey': { lat: 9.4981, lng: 76.3264 },
    'alappuzha': { lat: 9.4981, lng: 76.3264 },
    'andaman': { lat: 11.6739, lng: 92.7478 },
    'port blair': { lat: 11.6739, lng: 92.7478 },
    'havelock': { lat: 11.9844, lng: 92.9511 },
    'jim corbett': { lat: 29.5300, lng: 78.7747 },
    'corbett': { lat: 29.5300, lng: 78.7747 },
    'ranthambore': { lat: 26.0173, lng: 76.5026 },
    'kaziranga': { lat: 26.5775, lng: 93.1711 },
    'periyar': { lat: 9.4679, lng: 77.1428 },
    'bandhavgarh': { lat: 23.6872, lng: 81.0287 },
    'hampi': { lat: 15.3350, lng: 76.4600 },
    'khajuraho': { lat: 24.8530, lng: 79.9197 },
    'gokarna': { lat: 14.5434, lng: 74.3168 },
    'pondicherry': { lat: 11.9338, lng: 79.8359 },
    'puducherry': { lat: 11.9338, lng: 79.8359 },
    'leh': { lat: 34.1642, lng: 77.5848 },
    'ladakh': { lat: 34.1642, lng: 77.5848 },
    'rishikesh': { lat: 30.1235, lng: 78.3283 },
    'munnar': { lat: 10.0889, lng: 77.0595 },
    'darjeeling': { lat: 27.0410, lng: 88.2663 },
    'kyoto': { lat: 34.9671, lng: 135.7727 },
    'phuket': { lat: 7.8278, lng: 98.3129 },
    'malana': { lat: 32.0620, lng: 77.2670 },
    'turtuk': { lat: 34.8480, lng: 76.8270 },
    'mawlynnong': { lat: 25.2010, lng: 91.9050 },
    'singapore': { lat: 1.2816, lng: 103.8636 },
    'new york': { lat: 40.7851, lng: -73.9683 },
    'kochi': { lat: 9.9312, lng: 76.2673 },
    'cochin': { lat: 9.9312, lng: 76.2673 },
    'vasota': { lat: 17.6698, lng: 73.6931 },
    'vasota fort': { lat: 17.6698, lng: 73.6931 }
  };

  if (centerLat === undefined || centerLng === undefined) {
    const destNorm = lookupDestination.toLowerCase().trim();
    for (const [k, c] of Object.entries(DESTINATION_CENTERS)) {
      if (destNorm.includes(k) || k.includes(destNorm)) {
        centerLat = c.lat;
        centerLng = c.lng;
        break;
      }
    }
  }

  if (centerLat === undefined || centerLng === undefined) {
    const trek = findCuratedTrek(lookupDestination);
    if (trek) {
      centerLat = trek.trailhead.coordinates.lat;
      centerLng = trek.trailhead.coordinates.lng;
    }
  }

  if (centerLat === undefined || centerLng === undefined) {
    try {
      const geocoded = await geocodeLocation(lookupDestination, request.language);
      if (geocoded) {
        centerLat = geocoded.lat;
        centerLng = geocoded.lng;
      }
    } catch {
      // Ignore geocode error
    }
  }

  if (centerLat === undefined || centerLng === undefined) {
    const warnings = [`No destination coordinates could be resolved for ${request.destination}; no location-based stops were added.`];
    const emptyDays = Array.from({ length: request.totalDays }, (_, index) => ({
      dayNumber: index + 1,
      date: new Date(new Date(request.startDate).getTime() + index * 86400000).toISOString().slice(0, 10),
      theme: `Day ${index + 1}: planning required`,
      description: 'Verified local places are unavailable for this day.',
      activities: [],
      mealRecommendations: {
        breakfast: 'Check locally for nearby breakfast options',
        lunch: 'Check locally for nearby lunch options',
        dinner: 'Check locally for nearby dinner options'
      },
      hotelAreaSuggestion: `${request.destination} (approximate stay area; verify locally)`,
      dayBudgetEstimate: 0
    }));
    return {
      plans: {
        recommended: assembleItinerary(request, 'recommended', emptyDays, classification.primary, [], warnings),
        budgetSmart: assembleItinerary(request, 'budgetSmart', emptyDays, classification.primary, [], warnings),
        comfortExperience: assembleItinerary(request, 'comfortExperience', emptyDays, classification.primary, [], warnings)
      },
      classification,
      feasibility: { ok: false, severity: 'warning', reasons: warnings, alternatives: ['Retry destination search', 'Choose a nearby destination with verified place data'] },
      generation: {
        source: 'deterministic', confidence: 0.1, usedFallback: true,
        dataSources: [], attributions: [], generatedAt: new Date().toISOString(), warnings
      }
    };
  }

  let recDays: any[] = [];
  let budgetDays: any[] = [];
  let comfortDays: any[] = [];
  let extras: any[] = [];

  // 4A. Alpine Trek Engine
  const curatedTrek = findCuratedTrek(lookupDestination);
  if (classification.primary === 'alpine_trek' && curatedTrek) {
    recDays = buildTrekItinerary({ ...request, pace: 'balanced' }, curatedTrek);
    budgetDays = buildTrekItinerary({ ...request, pace: 'packed' }, curatedTrek);
    comfortDays = buildTrekItinerary({ ...request, pace: 'relaxed' }, curatedTrek);
  } else {
    // 4B. Standard & Cultural Pipeline
    const verifiedPois = await getVerifiedPoisForDestination(
      lookupDestination,
      centerLat,
      centerLng,
      classification.primary,
      request.interests,
      request.language
    );

    // User-selected places can only influence the schedule after they match a real,
    // verified item already present in the destination place pool.
    const selectedNames = (request.selectedAttractions || []).map(name => name.trim()).filter(Boolean);
    for (const poi of verifiedPois) {
      if (selectedNames.some(name => calculateNameSimilarity(name, poi.name) >= 0.72)) {
        poi.isMustSee = true;
        poi.score = Math.max(100, poi.score || 0);
      }
    }

    // Sparse real data remains sparse; never pad an ordinary destination with generated places.

    const recResult = schedulePoisIntoDays(request, verifiedPois, classification.primary, 'recommended');
    recDays = recResult.days;
    extras = recResult.suggestedExtras;

    const budgetResult = schedulePoisIntoDays(request, verifiedPois, classification.primary, 'budgetSmart');
    budgetDays = budgetResult.days;

    const comfortResult = schedulePoisIntoDays(request, verifiedPois, classification.primary, 'comfortExperience');
    comfortDays = comfortResult.days;
  }

  // 5. Assemble 3 Plans
  const recommended = assembleItinerary(request, 'recommended', recDays, classification.primary, extras, feasibility.reasons);
  const budgetSmart = assembleItinerary(request, 'budgetSmart', budgetDays, classification.primary, [], feasibility.reasons);
  const comfortExperience = assembleItinerary(request, 'comfortExperience', comfortDays, classification.primary, [], feasibility.reasons);

  const hasFallbackStops = [recommended, budgetSmart, comfortExperience].some(p => p.generation?.usedFallback);
  const combinedWarnings = [...(feasibility.reasons || [])];
  if (hasFallbackStops && !combinedWarnings.includes('Nearby-place data temporarily limited')) {
    combinedWarnings.push('Nearby-place data temporarily limited');
  }

  const generation: GenerationMetadata = {
    source: curatedTrek ? 'curated' : 'deterministic',
    confidence: curatedTrek ? 1.0 : hasFallbackStops ? 0.70 : 0.92,
    usedFallback: hasFallbackStops,
    dataSources: ['Curated Gazetteer', 'OpenStreetMap', 'Wikipedia'],
    attributions: ['OpenStreetMap contributors (ODbL)', 'Wikipedia / Wikimedia (CC BY-SA)'],
    generatedAt: new Date().toISOString(),
    warnings: combinedWarnings
  };

  return {
    plans: {
      recommended,
      budgetSmart,
      comfortExperience
    },
    classification,
    feasibility,
    generation
  };
}

/**
 * Multi-City Deterministic Planning Engine
 * Generates coherent day-by-day plans across multiple cities in order,
 * with real intercity transfer legs, hotel shifts, and content-exhaustion handling.
 */
async function generateMultiCityDeterministicPlans(
  request: NormalizedTripRequest,
  allocation: MultiCityAllocationPlan,
  classification: any
): Promise<PlanGenerationResult> {
  // STAGE 1: Discover and rank verified attractions independently for every city in parallel
  const cityPoiMap = new Map<string, any[]>();
  const allDiscoveredMerged: any[] = [];
  let aggregatedReport: any = null;
  const selNorm = (request.selectedAttractions || []).map((s) => s.toLowerCase().trim()).filter(Boolean);
  const avoidTerms = (request.avoidPlaces || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const interestTokens = (request.interests || []).map((i) => i.toLowerCase().trim()).filter(Boolean);

  const cityDiscoveryResults = await Promise.all(
    allocation.orderedCities.map(async (city) => {
      const alloc = allocation.cityAllocations.find(a => a.city === city);
      const meta = resolveCityMetadata(city, alloc?.coordinates);
      const center = alloc?.coordinates || { lat: meta.lat, lng: meta.lng };
      const cityArchetype = classifyDestination(city, request.interests).primary;
      const targetMinPois = Math.max(4, (alloc?.allocatedDays || 1) * 3);

      const basePois = await getVerifiedPoisForDestination(
        city,
        center.lat,
        center.lng,
        cityArchetype,
        request.interests
      );

      const preselectedForCity = Array.isArray((request as any).preselectedPois)
        ? (request as any).preselectedPois.filter((p: any) =>
            p?.coordinates &&
            Number.isFinite(Number(p.coordinates.lat)) &&
            Number.isFinite(Number(p.coordinates.lng)) &&
            haversineKm(center.lat, center.lng, Number(p.coordinates.lat), Number(p.coordinates.lng)) <= 45
          )
        : [];

      let cityPois = [...preselectedForCity, ...basePois];
      let cityReport: any = null;
      try {
        const discovery = await discoverRegionalPois({
          destination: city,
          coordinates: center,
          totalDays: alloc?.allocatedDays || 2,
          archetype: cityArchetype,
          interests: request.interests,
          avoidPlaces: request.avoidPlaces,
          existingPois: cityPois,
          selectedAttractions: request.selectedAttractions,
          isSingleDestinationMode: false,
          regionRadiusKm: 40,
        });
        if (discovery.pois.length > 0) {
          cityPois = discovery.pois;
        }
        cityReport = discovery.report;

        // Expand radius if initial 40km yields too few attractions for the allocated days
        const usableCount = cityPois.filter((p) => p?.name && p?.coordinates && !isAdministrativeOrBannedEntity(p.name, p.category, p.description).isBanned).length;
        if (usableCount < targetMinPois) {
          const wider = await discoverRegionalPois({
            destination: city,
            coordinates: center,
            totalDays: alloc?.allocatedDays || 2,
            archetype: cityArchetype,
            interests: request.interests,
            avoidPlaces: request.avoidPlaces,
            existingPois: cityPois,
            selectedAttractions: request.selectedAttractions,
            isSingleDestinationMode: false,
            regionRadiusKm: 85,
          });
          if (wider.pois.length > cityPois.length) {
            cityPois = wider.pois;
            cityReport = wider.report;
          }
        }
      } catch {
        // keep basePois fallback cleanly
      }

      const cleaned = cityPois
        .filter((p) => {
          if (!p?.name || !p?.coordinates) return false;
          if (isAdministrativeOrBannedEntity(p.name, p.category, p.description).isBanned) return false;
          if (avoidTerms.some((t) => p.name.toLowerCase().includes(t))) return false;
          return true;
        })
        .map((p) => {
          const distFromCityKm = Math.round(haversineKm(center.lat, center.lng, p.coordinates.lat, p.coordinates.lng) * 10) / 10;
          const userSel =
            Boolean(p.isUserSelected) ||
            selNorm.some((s) => p.name.toLowerCase().includes(s) || s.includes(p.name.toLowerCase()));
          const catText = `${p.category || ''} ${p.touristCategory || ''} ${p.description || ''}`.toLowerCase();
          const interestBoost = interestTokens.some((tok) => catText.includes(tok)) ? 12 : 0;
          return {
            ...p,
            city,
            distanceFromHubKm: p.distanceFromHubKm ?? distFromCityKm,
            isUserSelected: userSel || undefined,
            selectionSource: p.selectionSource || (userSel ? 'user_selected' : 'ai_recommended'),
            weightedScore: (p.weightedScore || p.score || 80) + interestBoost,
          };
        })
        .filter((p) => (p.distanceFromHubKm ?? 0) <= 90 || p.isUserSelected)
        .sort((a, b) => {
          const aSel = a.isUserSelected ? 1 : 0;
          const bSel = b.isUserSelected ? 1 : 0;
          if (aSel !== bSel) return bSel - aSel;
          const da = a.distanceFromHubKm ?? 99;
          const db = b.distanceFromHubKm ?? 99;
          const bandDiff = (da <= 25 ? 0 : da <= 50 ? 1 : 2) - (db <= 25 ? 0 : db <= 50 ? 1 : 2);
          if (bandDiff !== 0) return bandDiff;
          return (b.weightedScore || b.score || 80) - (a.weightedScore || a.score || 80);
        });

      return { city, cleaned, cityReport };
    })
  );

  for (const { city, cleaned, cityReport } of cityDiscoveryResults) {
    cityPoiMap.set(city, cleaned);
    if (cityReport) {
      if (!aggregatedReport) {
        aggregatedReport = { ...cityReport };
      } else {
        aggregatedReport.proposedCount += cityReport.proposedCount;
        aggregatedReport.uniqueCount += cityReport.uniqueCount;
        aggregatedReport.verifiedCount += cityReport.verifiedCount;
        aggregatedReport.partiallyVerifiedCount += cityReport.partiallyVerifiedCount;
        aggregatedReport.rejectedCount += cityReport.rejectedCount;
        aggregatedReport.citiesCovered = Array.from(new Set([
          ...aggregatedReport.citiesCovered,
          ...cityReport.citiesCovered,
        ]));
      }
    }
    for (const p of cleaned) {
      const dup = allDiscoveredMerged.some((ex) =>
        calculateDistanceMeters(ex.coordinates.lat, ex.coordinates.lng, p.coordinates.lat, p.coordinates.lng) <= 250 ||
        calculateNameSimilarity(ex.name, p.name) >= 0.72
      );
      if (!dup) allDiscoveredMerged.push(p);
    }
  }

  const fmtDec = (dec: number) => {
    const totalM = Math.round(dec * 60);
    return `${Math.floor(totalM / 60).toString().padStart(2, '0')}:${(totalM % 60).toString().padStart(2, '0')}`;
  };

  const toScheduledActivity = (
    p: any,
    city: string,
    dayNumber: number,
    pIdx: number,
    startH: number,
    endH: number,
    stopDurH: number,
    nextStop?: any
  ) => {
    const legKm = nextStop ? Math.round(haversineKm(p.coordinates.lat, p.coordinates.lng, nextStop.coordinates.lat, nextStop.coordinates.lng) * 1.28 * 10) / 10 : undefined;
    const legMin = legKm !== undefined ? Math.max(8, Math.round((legKm / 26) * 60)) : undefined;
    const { googleMapsUrl, googleDirectionsUrl } = buildServerGoogleMapsUrls({
      name: p.name,
      address: p.address,
      city: p.city || city,
      state: p.state,
      country: p.country,
      lat: p.coordinates.lat,
      lng: p.coordinates.lng,
    });
    const availEval = evaluatePoiAvailability(p, new Date(request.startDate));
    return {
      id: `act-${city.toLowerCase().replace(/[^a-z0-9]/g, '')}-d${dayNumber}-${pIdx + 1}`,
      title: p.name,
      description: p.description || `Explore ${p.name} in ${city}.`,
      locationName: p.name,
      city: p.city || city,
      state: p.state,
      country: p.country,
      coordinates: p.coordinates,
      duration: `${stopDurH.toFixed(1)} hours`,
      estimatedCost: p.entryFeeINR ?? 0,
      category: p.category?.includes('worship') || p.category?.includes('temple')
        ? 'spiritual'
        : p.category?.includes('advent') || p.category?.includes('trek')
        ? 'adventure'
        : p.category?.includes('cultur') || p.category?.includes('museum')
        ? 'cultural'
        : 'sightseeing',
      timeSlot: startH < 12 ? 'morning' : startH < 17 ? 'afternoon' : 'evening',
      startTime: fmtDec(startH),
      endTime: fmtDec(endH),
      isMustSee: p.isMustSee || Boolean(p.isUserSelected),
      selectionSource: p.selectionSource || (p.isUserSelected ? 'user_selected' : 'ai_recommended'),
      isUserSelected: p.isUserSelected,
      availabilityStatus: p.availabilityStatus || availEval.status,
      availabilityNote: p.availabilityNote || availEval.note,
      googleMapsUrl: p.googleMapsUrl || googleMapsUrl,
      googleDirectionsUrl: p.googleDirectionsUrl || googleDirectionsUrl,
      image: p.image,
      imageAttribution: p.imageAttribution,
      openingHours: p.openingHours,
      entryFee: p.entryFeeINR,
      travelDistanceToNext: legKm !== undefined ? `${legKm} km` : undefined,
      travelTimeToNext: legMin !== undefined ? `${legMin} mins` : undefined,
      provenance: p.provenance || { source: 'osm', verified: true, confidence: 0.92, retrievedAt: new Date().toISOString() }
    };
  };

  // STAGE 1 + STAGE 2 + STAGE 3: Build city-wise plans independently, combine in order with transitions, then prevent empty days
  const buildMultiCityDays = (planType: PlanType): { days: any[]; usedGlobalIds: Set<string>; scheduledTitles: Set<string> } => {
    const usedGlobalIds = new Set<string>();
    const scheduledTitles = new Set<string>();
    const usedGlobalCoords: Array<{ lat: number; lng: number; name: string }> = [];

    const isGloballyUsed = (p: any) =>
      usedGlobalIds.has(p.id) ||
      scheduledTitles.has(p.name.toLowerCase().trim()) ||
      usedGlobalCoords.some((u) =>
        calculateDistanceMeters(u.lat, u.lng, p.coordinates.lat, p.coordinates.lng) <= 250 ||
        calculateNameSimilarity(u.name, p.name) >= 0.72
      );

    const markGloballyUsed = (p: any) => {
      usedGlobalIds.add(p.id);
      scheduledTitles.add(p.name.toLowerCase().trim());
      usedGlobalCoords.push({ lat: p.coordinates.lat, lng: p.coordinates.lng, name: p.name });
    };

    const cityItineraries: any[][] = [];
    let curDate = new Date(request.startDate);
    let runningDayNum = 1;

    // Stage 1: Independent city planning for each city's allocatedDays
    for (let cIdx = 0; cIdx < allocation.orderedCities.length; cIdx++) {
      const city = allocation.orderedCities[cIdx];
      const alloc = allocation.cityAllocations.find(a => a.city === city)!;
      const pois = cityPoiMap.get(city) || [];
      const priorLeg = cIdx > 0 ? allocation.transferLegs[cIdx - 1] : undefined;
      const cityDays: any[] = [];

      if (priorLeg && priorLeg.isTravelDay) {
        const dateStr = curDate.toISOString().split('T')[0];
        cityDays.push({
          dayNumber: runningDayNum++,
          date: dateStr,
          theme: `Intercity Scenic Transit: ${priorLeg.fromCity} to ${priorLeg.toCity}`,
          description: `Scenic journey (${priorLeg.distanceKm} km, ~${priorLeg.durationHours}h) via ${priorLeg.recommendedMode}. Check into ${alloc.hotelAreaSuggestion}.`,
          activities: [],
          mealRecommendations: {
            breakfast: 'No verified dining suggestion; check locally.',
            lunch: 'No verified dining suggestion; check locally.',
            dinner: 'No verified dining suggestion; check locally.'
          },
          hotelAreaSuggestion: alloc.hotelAreaSuggestion,
          dayBudgetEstimate: 3500,
          destinationCity: city,
          planningStatus: 'complete',
          intercityTransition: {
            fromCity: priorLeg.fromCity,
            toCity: city,
            distanceKm: priorLeg.distanceKm,
            durationHours: priorLeg.durationHours,
            recommendedMode: priorLeg.recommendedMode,
            estimatedCostINR: priorLeg.transferCostINR,
          }
        });
        curDate.setDate(curDate.getDate() + 1);
      }

      for (let sIdx = 1; sIdx <= alloc.allocatedDays; sIdx++) {
        const dateStr = curDate.toISOString().split('T')[0];
        const isArrivalDay = sIdx === 1 && Boolean(priorLeg) && !priorLeg!.isTravelDay;
        const remainingCityPois = pois.filter((p) => {
          if (isGloballyUsed(p)) return false;
          const op = checkOperatingSchedule(p.name, curDate);
          if (!op.isOpen) return false;
          const avail = evaluatePoiAvailability(p, curDate);
          return avail.status !== 'temporarily_closed' && avail.status !== 'not_suitable';
        });

        const dayActivities: any[] = [];
        let dayCost = 0;

        if (isArrivalDay && priorLeg) {
          dayActivities.push({
            id: `act-transfer-arr-${runningDayNum}`,
            title: `Morning Transfer: ${priorLeg.fromCity} to ${city}`,
            description: `Intercity travel (${priorLeg.distanceKm} km, about ${priorLeg.durationHours} hours) by ${priorLeg.recommendedMode}.`,
            locationName: city,
            coordinates: alloc.coordinates,
            duration: `${priorLeg.durationHours} hours`,
            estimatedCost: Math.round(priorLeg.transferCostINR / (request.travellersCount || 1)),
            category: 'transit',
            timeSlot: 'morning',
            startTime: '08:30',
            endTime: `${Math.min(18, Math.floor(8.5 + priorLeg.durationHours)).toString().padStart(2, '0')}:00`,
            travelDistanceToNext: `${priorLeg.distanceKm} km (${priorLeg.recommendedMode})`,
            travelTimeToNext: `${Math.round(priorLeg.durationHours * 60)} mins`,
            provenance: { source: 'estimated', verified: false, confidence: 0.8, retrievedAt: new Date().toISOString(), reason: 'Intercity transfer estimate, not a place' }
          });
          dayCost += Math.round(priorLeg.transferCostINR / (request.travellersCount || 1));
        }

        const sunTimes = SunCalc.getTimes(curDate, alloc.coordinates.lat, alloc.coordinates.lng);
        const sunsetDecimal =
          sunTimes.sunset && !isNaN(sunTimes.sunset.getTime())
            ? sunTimes.sunset.getHours() + sunTimes.sunset.getMinutes() / 60
            : 18.0;
        const arrivalStartH = Math.max(12.5, Math.min(15.0, 8.5 + (priorLeg?.durationHours || 3) + 0.5));
        const maxDaytimeCount = isArrivalDay
          ? Math.max(2, Math.min(3, Math.floor((sunsetDecimal + 1.5 - arrivalStartH) / 1.4)))
          : planType === 'comfortExperience'
          ? 3
          : planType === 'budgetSmart'
          ? 5
          : 4;

        const picked: any[] = [];
        const catCounts = new Map<string, number>();
        while (picked.length < maxDaytimeCount) {
          const pool = remainingCityPois.filter((p) => !isGloballyUsed(p));
          if (pool.length === 0) break;
          pool.sort((a, b) => {
            const aSel = a.isUserSelected ? -9000 : 0;
            const bSel = b.isUserSelected ? -9000 : 0;
            const catA = (a.touristCategory || a.category || 'sightseeing').toLowerCase();
            const catB = (b.touristCategory || b.category || 'sightseeing').toLowerCase();
            const varA = (catCounts.get(catA) || 0) >= 2 ? 6500 : (catCounts.get(catA) || 0) === 1 ? 1500 : 0;
            const varB = (catCounts.get(catB) || 0) >= 2 ? 6500 : (catCounts.get(catB) || 0) === 1 ? 1500 : 0;
            const anchor = picked.length > 0 ? picked[picked.length - 1].coordinates : alloc.coordinates;
            const dA = calculateDistanceMeters(anchor.lat, anchor.lng, a.coordinates.lat, a.coordinates.lng);
            const dB = calculateDistanceMeters(anchor.lat, anchor.lng, b.coordinates.lat, b.coordinates.lng);
            const qualPenaltyA = (115 - Math.min(115, a.weightedScore || a.score || 72)) * 320;
            const qualPenaltyB = (115 - Math.min(115, b.weightedScore || b.score || 72)) * 320;
            return (dA + aSel + varA + qualPenaltyA) - (dB + bSel + varB + qualPenaltyB);
          });
          const next = pool[0];
          picked.push(next);
          markGloballyUsed(next);
          const nextCat = (next.touristCategory || next.category || 'sightseeing').toLowerCase();
          catCounts.set(nextCat, (catCounts.get(nextCat) || 0) + 1);
        }

        // Order today's selected famous attractions along shortest path from city center to prevent backtracking
        if (picked.length >= 2) {
          const orderedPicked: any[] = [];
          const poolToOrder = [...picked];
          let curAnchor = alloc.coordinates;
          while (poolToOrder.length > 0) {
            poolToOrder.sort((a, b) =>
              calculateDistanceMeters(curAnchor.lat, curAnchor.lng, a.coordinates.lat, a.coordinates.lng) -
              calculateDistanceMeters(curAnchor.lat, curAnchor.lng, b.coordinates.lat, b.coordinates.lng)
            );
            const chosen = poolToOrder.shift()!;
            orderedPicked.push(chosen);
            curAnchor = chosen.coordinates;
          }
          picked.splice(0, picked.length, ...orderedPicked);
        }

        const baseStart = isArrivalDay ? arrivalStartH : 8.75;
        const availWindow = Math.max(2.5, sunsetDecimal + 0.5 - baseStart);
        const slotSpanH = availWindow / Math.max(1, picked.length);
        const stopDurH = Math.max(0.8, Math.min(1.6, slotSpanH - 0.2));

        picked.forEach((p, pIdx) => {
          dayCost += p.entryFeeINR ?? 0;
          const startH = Math.min(20.0, baseStart + pIdx * slotSpanH);
          const endH = Math.min(21.0, startH + stopDurH);
          dayActivities.push(toScheduledActivity(p, city, runningDayNum, pIdx, startH, endH, stopDurH, picked[pIdx + 1]));
        });

        cityDays.push({
          dayNumber: runningDayNum++,
          date: dateStr,
          theme: isArrivalDay
            ? `Arrival in ${city} & Highlights (from ${priorLeg!.fromCity})`
            : `${city} Highlights - Day ${sIdx}`,
          description: isArrivalDay && priorLeg
            ? `Morning transfer from ${priorLeg.fromCity} (${priorLeg.distanceKm} km, ~${priorLeg.durationHours}h). Afternoon check-in at ${alloc.hotelAreaSuggestion} and local sightseeing.`
            : `Explore top sights, cultural landmarks, and nearby attractions around ${city}.`,
          activities: dayActivities,
          mealRecommendations: {
            breakfast: 'No verified dining suggestion; check locally.',
            lunch: 'No verified dining suggestion; check locally.',
            dinner: 'No verified dining suggestion; check locally.'
          },
          hotelAreaSuggestion: alloc.hotelAreaSuggestion,
          dayBudgetEstimate: dayCost + 2500,
          destinationCity: city,
          intercityTransition: isArrivalDay && priorLeg ? {
            fromCity: priorLeg.fromCity,
            toCity: city,
            distanceKm: priorLeg.distanceKm,
            durationHours: priorLeg.durationHours,
            recommendedMode: priorLeg.recommendedMode,
            estimatedCostINR: priorLeg.transferCostINR,
          } : undefined,
        });

        curDate.setDate(curDate.getDate() + 1);
      }

      // Stage 3A: Same-city empty-day rebalancing if any stay day has 0 sightseeing stops
      const stayDays = cityDays.filter((d) => !(d.theme || '').startsWith('Intercity Scenic Transit'));
      for (const emptyDay of stayDays) {
        const nonTransit = emptyDay.activities.filter((a: any) => a.category !== 'transit');
        if (nonTransit.length > 0) continue;

        // First try remaining unscheduled POIs in this city (even if slightly relaxed operating filter)
        const rescuePool = pois.filter((p) => !isGloballyUsed(p));
        if (rescuePool.length > 0) {
          const take = rescuePool.slice(0, 2);
          take.forEach((p, idx) => {
            markGloballyUsed(p);
            const startH = 9.5 + idx * 2.2;
            emptyDay.activities.push(toScheduledActivity(p, city, emptyDay.dayNumber, idx, startH, startH + 1.5, 1.5, take[idx + 1]));
          });
          continue;
        }

        // Otherwise borrow 1-2 stops from the fullest day in the SAME city
        const donorDay = stayDays
          .filter((d) => d.dayNumber !== emptyDay.dayNumber)
          .sort((a, b) =>
            b.activities.filter((x: any) => x.category !== 'transit').length -
            a.activities.filter((x: any) => x.category !== 'transit').length
          )[0];
        if (donorDay) {
          const donorNonTransit = donorDay.activities.filter((a: any) => a.category !== 'transit');
          if (donorNonTransit.length >= 3) {
            const movedCount = donorNonTransit.length >= 4 ? 2 : 1;
            const movedIds = new Set(donorNonTransit.slice(-movedCount).map((a: any) => a.id));
            const movedActs = donorDay.activities.filter((a: any) => movedIds.has(a.id));
            donorDay.activities = donorDay.activities.filter((a: any) => !movedIds.has(a.id));
            emptyDay.activities.push(...movedActs);
          }
        }
      }

      // Stage 3B: Compute explicit planningStatus & clear notes for every day of this city
      for (const d of cityDays) {
        const isDedicatedTransit = (d.theme || '').startsWith('Intercity Scenic Transit');
        const sightseeingCount = d.activities.filter((a: any) => a.category !== 'transit').length;
        if (isDedicatedTransit) {
          d.planningStatus = 'complete';
        } else if (sightseeingCount >= 2 || (d.intercityTransition && sightseeingCount >= 1)) {
          d.planningStatus = 'complete';
        } else if (sightseeingCount === 1) {
          d.planningStatus = 'partially_filled';
          d.planningStatusNote = `Limited verified attractions found near ${city}; add extra nearby places from Additional Attractions if desired.`;
        } else {
          d.planningStatus = 'insufficient_verified_attractions';
          d.planningStatusNote = `No additional verified tourist attractions were available around ${city} after searching nearby areas.`;
          d.theme = `${city}: Insufficient verified attractions for this day`;
          d.description = d.planningStatusNote;
        }
      }

      cityItineraries.push(cityDays);
    }

    // Stage 2: Combine all city itineraries sequentially in user's selected city order
    const days = cityItineraries.flat();
    days.forEach((d, idx) => {
      d.dayNumber = idx + 1;
    });

    return { days, usedGlobalIds, scheduledTitles };
  };

  const recBuild = buildMultiCityDays('recommended');
  const budgetBuild = buildMultiCityDays('budgetSmart');
  const comfortBuild = buildMultiCityDays('comfortExperience');

  const unscheduledExtras = allDiscoveredMerged
    .filter((p) => !recBuild.usedGlobalIds.has(p.id) && !recBuild.scheduledTitles.has(p.name.toLowerCase().trim()))
    .sort((a, b) => (b.isUserSelected ? 1 : 0) - (a.isUserSelected ? 1 : 0));

  const warnings = [...allocation.contentExhaustionWarnings];

  const recommended = assembleItinerary(request, 'recommended', recBuild.days, classification.primary, unscheduledExtras, warnings);
  const budgetSmart = assembleItinerary(request, 'budgetSmart', budgetBuild.days, classification.primary, [], warnings);
  const comfortExperience = assembleItinerary(request, 'comfortExperience', comfortBuild.days, classification.primary, [], warnings);

  const finalizedReport = aggregatedReport
    ? finalizeResearchReport(aggregatedReport, recBuild.scheduledTitles.size, {
        userSelectedCount: selNorm.length,
        validatedSelectedCount: allDiscoveredMerged.filter((p) => p.isUserSelected).length,
        scheduledSelectedCount: allDiscoveredMerged.filter((p) => p.isUserSelected && recBuild.scheduledTitles.has(p.name.toLowerCase().trim())).length,
        unscheduledSelectedNames: allDiscoveredMerged.filter((p) => p.isUserSelected && !recBuild.scheduledTitles.has(p.name.toLowerCase().trim())).map((p) => p.name),
      })
    : undefined;

  const result: any = {
    plans: {
      recommended,
      budgetSmart,
      comfortExperience
    },
    classification,
    feasibility: {
      ok: true,
      severity: warnings.length > 0 ? 'warning' : 'ok',
      reasons: warnings,
      alternatives: []
    },
    generation: {
      source: 'deterministic',
      confidence: 0.95,
      usedFallback: false,
      dataSources: ['Curated Gazetteer', 'OpenStreetMap', 'Wikipedia', 'Wikidata', 'Yatrio Intercity Router'],
      attributions: ['OpenStreetMap contributors (ODbL)', 'Wikipedia / Wikimedia (CC BY-SA)'],
      generatedAt: new Date().toISOString(),
      warnings
    },
    discoveredPois: allDiscoveredMerged,
    suggestedExtras: unscheduledExtras,
    researchReport: finalizedReport,
  };

  return result;
}
