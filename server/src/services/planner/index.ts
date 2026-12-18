import {
  Itinerary,
  ItineraryGenerationRequest,
  NormalizedTripRequest,
  PlanType,
  Poi,
  ThreePlansResult
} from '../../types/index.js';
import { normalizeTripRequest } from '../../utils/requestParser.js';
import { resolveDestinationGeography, ResolvedDestination } from './destinationResolver.js';
import { generateAiVerifiedPlanProposal, VerificationReport } from './aiPlanner.js';
import { scheduleVerifiedPoisIntoDays } from './deterministicScheduler.js';
import { isAdministrativeOrBannedEntity, verifyPlaceCandidate } from './placeVerifier.js';
import { validateItinerary } from '../../utils/planValidator.js';
import { calculateTripBudget } from '../../utils/costModel.js';
import { computePlanQuality } from '../../utils/planMetrics.js';
import { destinationRepository } from '../destinationRepository.js';
import { getVerifiedPoisForDestination, searchSpotByName } from '../placesService.js';
import { aiUserStatus } from '../ai/aiClient.js';
import { logger } from '../../utils/logger.js';
import { appCache, LruTtlCache } from '../../utils/cache.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { findCuratedTrek, buildTrekItinerary } from '../../utils/trekPlanner.js';
import { getSmallDestinationPolicy, discoverNearbyRegionalExcursions } from './smallDestinationPolicy.js';
import {
  getLocalizedMessage,
  getLocalizedPackingList,
  getLocalizedPlanTitles
} from '../../utils/i18n.js';
import { traceSpan } from '../../utils/telemetry.js';

export * from './destinationResolver.js';
export * from './placeVerifier.js';
export * from './aiPlanner.js';
export * from './deterministicScheduler.js';
export * from './smallDestinationPolicy.js';
export * from './regionalDiscoveryService.js';
export * from './poiDetailService.js';
export * from '../../utils/i18n.js';

function assembleVerifiedItinerary(
  request: NormalizedTripRequest,
  destination: ResolvedDestination,
  planType: PlanType,
  days: any[],
  suggestedExtras: Poi[] = [],
  warnings: string[] = [],
  isAi = true
): Itinerary {
  const budgetResult = calculateTripBudget({
    archetype: destination.archetype,
    totalDays: request.totalDays,
    travellersCount: request.travellersCount,
    budgetTier: request.budgetTier,
    days,
    planType,
    currency: destination.currency.currency,
    transportPreference: request.transportPreference
  });

  const matchedDest = DESTINATIONS.find(d =>
    d.name.toLowerCase() === destination.canonicalName.toLowerCase()
  );

  const planTitles = getLocalizedPlanTitles(destination.canonicalName, request.totalDays, request.language);
  const packingList = getLocalizedPackingList(request.language);

  // Reconcile per-day budgets so sum(days.dayBudgetEstimate) equals estimatedTotalBudget cleanly
  const dayCount = Math.max(1, days.length);
  const travCount = Math.max(1, request.travellersCount || 1);
  const perDayEntryFees = days.map((d) =>
    d.activities.reduce((s: number, a: any) => {
      if (a?.entryFeeUnknown || a?.estimatedCost === undefined || a?.estimatedCost === null) return s;
      return s + (a.estimatedCost || 0) * travCount;
    }, 0)
  );
  const sumRawEntryFees = perDayEntryFees.reduce((s, v) => s + v, 0);
  const remainingSharedBudget = budgetResult.totalEstimatedBudget - sumRawEntryFees;
  const basePerDayShare = Math.floor(remainingSharedBudget / dayCount);
  const remainder = remainingSharedBudget - basePerDayShare * dayCount;
  days.forEach((d, idx) => {
    d.dayBudgetEstimate = Math.max(0, perDayEntryFees[idx] + basePerDayShare + (idx === 0 ? remainder : 0));
  });

  const itinerary: Itinerary = {
    id: `itin-${destination.canonicalName.toLowerCase().replace(/[^a-z0-9]/g, '')}-${planType}-${Date.now()}`,
    title: planTitles[planType],
    startingCity: request.startingCity,
    destination: destination.canonicalName,
    destinations: request.destinations,
    isMultiDestination: request.isMultiDestination,
    destinationDetails: matchedDest,
    startDate: request.startDate,
    endDate: request.endDate,
    totalDays: request.totalDays,
    travellersCount: request.travellersCount,
    travelStyle: request.travelStyle || ((request.interests && request.interests.length > 0) ? request.interests.join(', ') : 'Cultural & Scenic'),
    pace: request.pace,
    planType,
    planTag: planType === 'budgetSmart' ? 'Budget Smart (~35% Lower)' : planType === 'comfortExperience' ? 'Relaxed & Premium' : 'Recommended Balanced',
    estimatedTotalBudget: budgetResult.totalEstimatedBudget,
    currency: destination.currency.currency,
    budgetBreakdown: budgetResult.breakdown,
    budgetRateBasis: budgetResult.rateBasis,
    selectedAttractions: request.selectedAttractions,
    days,
    packingList,
    aiExplanation: '',
    createdAt: new Date().toISOString(),
    isAiGenerated: isAi,
    generation: {
      source: isAi ? 'ai_enriched' : 'deterministic',
      confidence: isAi ? 0.95 : 0.85,
      usedFallback: !isAi,
      dataSources: isAi
        ? ['Google Gemini API', 'Geoapify Places & Geocoding', 'Wikipedia / Wikidata', 'Curated Knowledge']
        : ['Curated Gazetteer', 'Geoapify Geocoding', 'OpenStreetMap', 'Wikipedia'],
      attributions: ['Geoapify contributors', 'Wikipedia / Wikimedia (CC BY-SA)', 'OpenStreetMap contributors (ODbL)'],
      generatedAt: new Date().toISOString(),
      warnings
    },
    suggestedExtras
  };

  itinerary.quality = computePlanQuality(itinerary);
  itinerary.planQuality = itinerary.quality;

  const backtrackSummary =
    itinerary.quality.backtrackingKm <= 1.5
      ? `efficient calculated route (~${itinerary.quality.totalTravelKm} km total travel, ~${itinerary.quality.backtrackingKm} km backtrack)`
      : `calculated regional route (~${itinerary.quality.totalTravelKm} km total travel, ~${itinerary.quality.backtrackingKm} km detour)`;

  itinerary.aiExplanation = isAi
    ? `AI-crafted, server-verified itinerary for ${destination.canonicalName} (${destination.archetype}) with spot purpose, local significance, and ${backtrackSummary}.`
    : `Verified smart-route plan for ${destination.canonicalName} with ${backtrackSummary}.`;
  return itinerary;
}

/**
 * Unified AI-First Verified Planner entry point.
 * Generates three distinct plans (recommended, budgetSmart, comfortExperience)
 * verified by multi-source server verification with exact day counts and quality gates.
 */
export async function generateVerifiedThreePlans(rawReq: ItineraryGenerationRequest): Promise<ThreePlansResult> {
  const normalized = normalizeTripRequest(rawReq);
  const cacheKey = LruTtlCache.hashKey('unified_planner_v2', {
    dest: normalized.destination.toLowerCase().trim(),
    days: normalized.totalDays,
    pace: normalized.pace,
    budgetTier: normalized.budgetTier,
    interests: normalized.interests?.slice().sort(),
    selectedAttractions: normalized.selectedAttractions?.slice().sort(),
    isMultiDestination: Boolean(normalized.isMultiDestination),
    destinations: normalized.destinations?.map((d) => d.name.toLowerCase().trim()),
    isRegionalArea: Boolean(normalized.isRegionalArea),
    regionRadiusKm: normalized.regionRadiusKm || null,
    lang: normalized.language || 'en',
    dataVersion: '2026-12-v12'
  });

  return appCache.dedup(
    cacheKey,
    LruTtlCache.TTL.PLANS,
    async () => {
    // 1. Destination Geography Resolution
    const destination = await traceSpan('planner.destination_resolution', { destination: normalized.destination }, async () => {
      const resolved = await resolveDestinationGeography(
        normalized.destination,
        normalized.language || 'en',
        normalized.interests
      );
      if (normalized.coordinates && Number.isFinite(normalized.coordinates.lat) && Number.isFinite(normalized.coordinates.lng)) {
        resolved.coordinates = normalized.coordinates;
      }
      if (normalized.bbox && normalized.bbox.length === 4) {
        resolved.bbox = normalized.bbox;
      }
      return resolved;
    });

    // 2. Curated Alpine Trek check
    const curatedTrek = findCuratedTrek(destination.canonicalName);
    if (destination.archetype === 'alpine_trek' && curatedTrek) {
      const recDays = buildTrekItinerary({ ...normalized, pace: 'balanced' }, curatedTrek);
      const budgetDays = buildTrekItinerary({ ...normalized, pace: 'packed' }, curatedTrek);
      const comfortDays = buildTrekItinerary({ ...normalized, pace: 'relaxed' }, curatedTrek);

      return {
        recommended: assembleVerifiedItinerary(normalized, destination, 'recommended', recDays, [], [], false),
        budgetSmart: assembleVerifiedItinerary(normalized, destination, 'budgetSmart', budgetDays, [], [], false),
        comfortExperience: assembleVerifiedItinerary(normalized, destination, 'comfortExperience', comfortDays, [], [], false),
        destination: destination.canonicalName,
        generatedAt: new Date().toISOString(),
        currency: `${destination.currency.currency} (${destination.currency.symbol})`,
        ai: { available: true, reason: null }
      };
    }

    // 2B. Multi-destination handling
    if (normalized.isMultiDestination) {
      const deterministicResult = await traceSpan('planner.multi_destination_scheduling', { destinationCount: normalized.destinations?.length }, async () => {
        const { generateDeterministicPlans } = await import('../deterministicPlanner.js');
        return generateDeterministicPlans(normalized);
      });
      const { recommended, budgetSmart, comfortExperience } = deterministicResult.plans;
      return {
        recommended,
        budgetSmart,
        comfortExperience,
        destination: normalized.destination,
        generatedAt: new Date().toISOString(),
        currency: `${destination.currency.currency} (${destination.currency.symbol})`,
        discoveredPois: (deterministicResult as any).discoveredPois || [],
        researchReport: (deterministicResult as any).researchReport,
        ai: { available: true, reason: null }
      };
    }

    let aiStatus = aiUserStatus();
    let verifiedPois: Poi[] = [];
    let dayHintsByPlan: Partial<Record<PlanType, any[]>> = {};
    let isAi = false;
    let sparseNotice: string | undefined;

    // Seed verified/user-curated POIs passed explicitly from Explore / Planner / Earth discovery
    if (Array.isArray(normalized.preselectedPois) && normalized.preselectedPois.length > 0) {
      for (const rawPoi of normalized.preselectedPois) {
        if (!rawPoi?.name || !rawPoi?.coordinates) continue;
        const lat = Number(rawPoi.coordinates.lat);
        const lng = Number(rawPoi.coordinates.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;
        if (isAdministrativeOrBannedEntity(rawPoi.name, rawPoi.category, rawPoi.description).isBanned) continue;
        if (!verifiedPois.some(p => p.name.toLowerCase() === rawPoi.name.toLowerCase())) {
          const slug = rawPoi.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'spot';
          verifiedPois.push({
            ...rawPoi,
            id: rawPoi.id || `preselected-${verifiedPois.length}-${slug}`,
            coordinates: { lat, lng },
            score: Math.max(88, rawPoi.score || 92),
            isMustSee: true,
            isUserSelected: true,
            selectionSource: 'user_selected',
            estimatedDurationMinutes: rawPoi.estimatedDurationMinutes || 120,
            provenance: rawPoi.provenance || {
              source: 'curated',
              verified: false,
              confidence: 0.78,
              retrievedAt: new Date().toISOString()
            }
          });
        }
      }
    }

    // Also resolve any selectedAttractions missing from preselectedPois using curated / geocoded sources
    const requestedSelectedNames = Array.from(
      new Set((normalized.selectedAttractions || []).map((s) => String(s || '').trim()).filter(Boolean))
    );

    const { discoverRegionalPois, finalizeResearchReport } = await import('./regionalDiscoveryService.js');
    let regionCtx: {
      bbox?: [number, number, number, number];
      effectiveRadiusKm: number;
      subHubs: Array<{ name: string; lat: number; lng: number }>;
    } | null = null;
    let preRegionalDiscovery: Awaited<ReturnType<typeof discoverRegionalPois>> | null = null;
    let effectiveIsRegional = Boolean(normalized.isRegionalArea);

    try {
      const { getEarthRegionDiscoveryContext, detectMacroRegionContext } = await import('./earthDiscoveryService.js');
      if (effectiveIsRegional) {
        regionCtx = await getEarthRegionDiscoveryContext({
          locationName: destination.canonicalName,
          level: normalized.earthLevel || 'region',
          country: destination.country,
          region: destination.adminArea,
          coordinates: destination.coordinates,
          bbox: destination.bbox || normalized.bbox,
        });
      } else {
        const detectedMacro = await detectMacroRegionContext({
          destination: destination.canonicalName,
          adminArea: destination.adminArea,
          country: destination.country,
          coordinates: destination.coordinates,
          bbox: destination.bbox || normalized.bbox,
        });
        if (detectedMacro?.isBroadRegion) {
          effectiveIsRegional = true;
          regionCtx = detectedMacro;
          normalized.isRegionalArea = true;
          normalized.bbox = detectedMacro.bbox;
          if (detectedMacro.atlasNode?.coordinates) {
            destination.coordinates = detectedMacro.atlasNode.coordinates;
          }
        }
      }
    } catch (err: any) {
      logger.debug('Earth region context skipped', { message: err?.message });
    }

    // Run unified regional discovery UPFRONT so Gemini & scheduler both work from the richest real pool
    try {
      const targetSearchRadiusKm =
        normalized.regionRadiusKm ||
        regionCtx?.effectiveRadiusKm ||
        (requestedSelectedNames.length >= 6 ? Math.max(normalized.totalDays >= 4 ? 95 : 85) : undefined);

      preRegionalDiscovery = await discoverRegionalPois({
        destination: destination.canonicalName,
        coordinates: destination.coordinates,
        totalDays: normalized.totalDays,
        archetype: destination.archetype,
        state: destination.adminArea,
        country: destination.country,
        countryCode: destination.countryCode,
        pace: normalized.pace,
        travelStyle: normalized.travelStyle || (normalized.interests || []).join(', '),
        interests: normalized.interests,
        avoidPlaces: normalized.avoidPlaces,
        existingPois: verifiedPois,
        isRegionalArea: effectiveIsRegional,
        isSingleDestinationMode: !normalized.isMultiDestination && !effectiveIsRegional,
        selectedAttractions: requestedSelectedNames,
        regionRadiusKm: targetSearchRadiusKm,
        bbox: regionCtx?.bbox || destination.bbox,
        subHubs: regionCtx?.subHubs,
      });
      for (const p of preRegionalDiscovery.pois) {
        if (!verifiedPois.some(v => v.name.toLowerCase() === p.name.toLowerCase())) {
          verifiedPois.push(p);
        }
      }
    } catch (err: any) {
      logger.debug('Upfront regional discovery bypassed', { message: err?.message });
    }

    // Resolve up to 8 user-selected spot names still absent after regional discovery (so custom/specific spots never vanish)
    let resolvedExtraSelectedCount = 0;
    if (requestedSelectedNames.length > 0) {
      const missingSelected = requestedSelectedNames
        .filter((name) => !verifiedPois.some((p) => p.name.toLowerCase() === name.toLowerCase()))
        .slice(0, 8);
      if (missingSelected.length > 0) {
        const extraResolved = await Promise.all(
          missingSelected.map((name) =>
            searchSpotByName(name, destination.canonicalName, destination.coordinates).catch(() => null)
          )
        );
        extraResolved.forEach((hit, idx) => {
          const origName = missingSelected[idx];
          if (hit && hit.coordinates && !isAdministrativeOrBannedEntity(hit.name, hit.category, hit.address).isBanned) {
            if (!verifiedPois.some((p) => p.name.toLowerCase() === hit.name.toLowerCase())) {
              resolvedExtraSelectedCount++;
              verifiedPois.push({
                id: `selected-${origName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
                name: hit.name || origName,
                category: hit.category || 'sightseeing',
                archetype: destination.archetype,
                coordinates: hit.coordinates,
                address: hit.address,
                description: `User-selected attraction near ${destination.canonicalName}.`,
                estimatedDurationMinutes: 120,
                entryFeeINR: 0,
                entryFeeUnknown: true,
                openingHoursVerified: false,
                estimatedFields: ['openingHours', 'entryFeeINR'],
                score: 94,
                isMustSee: true,
                isUserSelected: true,
                selectionSource: 'user_selected',
                provenance: {
                  source: 'osm',
                  verified: false,
                  confidence: 0.78,
                  retrievedAt: new Date().toISOString(),
                  reason: 'Resolved user-selected attraction',
                },
              });
            }
          }
        });
      }
    }

    // 3. AI Planner execution with Verification & Repair Loop (seeded with full local & user-selected pool)
    let aiAddedPois = false;
    if (process.env.GEMINI_API_KEY && aiStatus.available) {
      try {
        const aiSeedPool = verifiedPois.filter((p) => !p.isExternalMajorHub || p.isUserSelected);
        const aiProposal = await traceSpan('planner.ai_generation', { destination: destination.canonicalName }, async () => {
          return generateAiVerifiedPlanProposal(normalized, destination, aiSeedPool.length > 0 ? aiSeedPool : verifiedPois);
        });
        for (const p of aiProposal.verifiedPois) {
          if (!verifiedPois.some(v => v.name.toLowerCase() === p.name.toLowerCase())) {
            verifiedPois.push({
              ...p,
              isUserSelected: requestedSelectedNames.some((s) => p.name.toLowerCase().includes(s.toLowerCase())),
              selectionSource: requestedSelectedNames.some((s) => p.name.toLowerCase().includes(s.toLowerCase()))
                ? 'user_selected'
                : 'ai_recommended',
            });
            aiAddedPois = true;
          }
        }
        dayHintsByPlan = aiProposal.dayHintsByPlan;
        sparseNotice = aiProposal.sparseDayNotice;
        if (verifiedPois.length > 0) {
          isAi = aiProposal.verifiedPois.length > 0;
        } else {
          logger.warn('AI proposal returned 0 verified POIs, falling back to deterministic mode', { destination: destination.canonicalName });
          aiStatus = { available: false, reason: 'overloaded', message: 'AI is busy; retrying. Your plan edits still work.' };
        }
      } catch (err: any) {
        aiStatus = aiUserStatus(err);
        logger.warn('Gemini verified planning bypassed, degrading to verified deterministic mode', {
          reason: aiStatus.reason,
          status: (err as any)?.status,
          message: (err as any)?.message
        });
      }
    }

    // 4. Honest Degraded Mode: If still empty, use verified places repository
    if (verifiedPois.length === 0) {
      verifiedPois = await traceSpan('planner.fallback_places', { destination: destination.canonicalName }, async () => {
        const cached = destinationRepository.getFresh(destination.canonicalName);
        if (cached?.verifiedPlaces && cached.verifiedPlaces.length > 0) {
          return [...cached.verifiedPlaces];
        }
        return getVerifiedPoisForDestination(
          destination.canonicalName,
          destination.coordinates.lat,
          destination.coordinates.lng,
          destination.archetype,
          normalized.interests,
          normalized.language
        );
      });

      const smallPolicy = getSmallDestinationPolicy(destination.canonicalName, normalized.totalDays, verifiedPois.length);
      if (verifiedPois.length < Math.max(normalized.totalDays * 2, normalized.totalDays + 1)) {
        const needed = Math.max(normalized.totalDays * 2, normalized.totalDays + 2) - verifiedPois.length;
        const discovered = await discoverNearbyRegionalExcursions(destination, verifiedPois, needed, normalized.totalDays, {
          allowExternalMajorHubs: Boolean(normalized.isRegionalArea),
        });
        for (const trip of discovered.excursions) {
          if (!verifiedPois.some(p => p.id === trip.id || p.name.toLowerCase() === trip.name.toLowerCase())) {
            verifiedPois.push(trip);
          }
        }
        if (discovered.explanation && !sparseNotice) {
          sparseNotice = discovered.explanation;
        }
      }
      if (smallPolicy.explanation && !sparseNotice) {
        sparseNotice = smallPolicy.explanation;
      }
    }

    // 5. Enrich & deduplicate final discovery pool + produce Research Report
    const warnings: string[] = [];
    if (!isAi) {
      warnings.push('AI unavailable: basic verified plan');
      const localizedAiMsg = getLocalizedMessage('AI_UNAVAILABLE_BASIC', normalized.language);
      if (localizedAiMsg !== 'AI unavailable: basic verified plan') {
        warnings.push(localizedAiMsg);
      }
    }
    if (sparseNotice) {
      warnings.push(sparseNotice);
    }

    const regionalDiscovery =
      preRegionalDiscovery && !aiAddedPois && resolvedExtraSelectedCount === 0
        ? preRegionalDiscovery
        : await discoverRegionalPois({
            destination: destination.canonicalName,
            coordinates: destination.coordinates,
            totalDays: normalized.totalDays,
            archetype: destination.archetype,
            state: destination.adminArea,
            country: destination.country,
            countryCode: destination.countryCode,
            pace: normalized.pace,
            travelStyle: normalized.travelStyle || (normalized.interests || []).join(', '),
            interests: normalized.interests,
            avoidPlaces: normalized.avoidPlaces,
            existingPois: verifiedPois,
            isRegionalArea: effectiveIsRegional,
            isSingleDestinationMode: !normalized.isMultiDestination && !effectiveIsRegional,
            selectedAttractions: requestedSelectedNames,
            regionRadiusKm: normalized.regionRadiusKm || regionCtx?.effectiveRadiusKm,
            bbox: regionCtx?.bbox || destination.bbox,
            subHubs: regionCtx?.subHubs,
          });
    if (regionalDiscovery.pois.length > 0) {
      verifiedPois = regionalDiscovery.pois;
    }

    const { recResult, budgetResult, comfortResult } = await traceSpan('planner.deterministic_scheduling', { days: normalized.totalDays }, async () => {
      const [rec, bud, com] = await Promise.all([
        scheduleVerifiedPoisIntoDays(normalized, verifiedPois, destination, 'recommended', dayHintsByPlan.recommended),
        scheduleVerifiedPoisIntoDays(normalized, verifiedPois, destination, 'budgetSmart', dayHintsByPlan.budgetSmart),
        scheduleVerifiedPoisIntoDays(normalized, verifiedPois, destination, 'comfortExperience', dayHintsByPlan.comfortExperience)
      ]);
      return { recResult: rec, budgetResult: bud, comfortResult: com };
    });

    if (recResult.sparseDayNotice && !warnings.includes(recResult.sparseDayNotice)) {
      warnings.push(recResult.sparseDayNotice);
    }

    // 6. Assemble the 3 Itineraries
    const recommended = assembleVerifiedItinerary(normalized, destination, 'recommended', recResult.days, recResult.suggestedExtras, warnings, isAi);
    const budgetSmart = assembleVerifiedItinerary(normalized, destination, 'budgetSmart', budgetResult.days, budgetResult.suggestedExtras, warnings, isAi);
    const comfortExperience = assembleVerifiedItinerary(normalized, destination, 'comfortExperience', comfortResult.days, comfortResult.suggestedExtras, warnings, isAi);

    if (sparseNotice) {
      for (const plan of [recommended, budgetSmart, comfortExperience]) {
        plan.aiExplanation = `${sparseNotice} ${plan.aiExplanation}`.trim();
      }
    }

    // 7. Run Quality Gate & Validator on each plan
    await traceSpan('planner.validation', { planCount: 3 }, async () => {
      for (const plan of [recommended, budgetSmart, comfortExperience]) {
        const report = validateItinerary(plan, destination.archetype);
        if (!report.isValid) {
          logger.warn('Plan validation detected warnings', { planType: plan.planType, violations: report.hardRuleViolations, warnings: report.warnings });
        }
      }
    });

    const scheduledTitles = new Set(
      recommended.days.flatMap((d) => d.activities.map((a) => a.title.toLowerCase().trim()))
    );
    const validatedSelectedPois = regionalDiscovery.pois.filter((p) => p.isUserSelected);
    const scheduledSelectedCount = validatedSelectedPois.filter((p) =>
      scheduledTitles.has(p.name.toLowerCase().trim())
    ).length;
    const unscheduledSelectedNames = validatedSelectedPois
      .filter((p) => !scheduledTitles.has(p.name.toLowerCase().trim()))
      .map((p) => p.name);

    const finalizedReport = finalizeResearchReport(regionalDiscovery.report, scheduledTitles.size, {
      userSelectedCount: requestedSelectedNames.length || validatedSelectedPois.length,
      validatedSelectedCount: validatedSelectedPois.length,
      scheduledSelectedCount,
      unscheduledSelectedNames,
    });

    const compactDiscoveredPois = regionalDiscovery.pois.slice(0, 180).map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      touristCategory: p.touristCategory,
      city: p.city,
      district: p.district,
      state: p.state,
      country: p.country,
      coordinates: p.coordinates,
      description: p.description,
      whyVisit: p.whyVisit,
      importance: p.importance,
      estimatedDurationMinutes: p.estimatedDurationMinutes,
      entryFeeINR: p.entryFeeINR,
      entryFeeUnknown: p.entryFeeUnknown,
      openingHours: p.openingHours,
      openingHoursVerified: p.openingHoursVerified,
      rating: (p as any).rating,
      reviewCount: (p as any).reviewCount,
      weightedScore: p.weightedScore,
      distanceFromHubKm: p.distanceFromHubKm,
      ring: p.ring,
      rankReason: p.rankReason,
      verificationStatus: p.verificationStatus,
      isUserSelected: p.isUserSelected,
      image: p.image,
      imageAttribution: p.imageAttribution,
      wikipediaUrl: p.wikipediaUrl,
      wikidataId: (p as any).wikidataId,
      officialWebsite: p.officialWebsite,
      googleMapsUrl: p.googleMapsUrl,
      googleDirectionsUrl: p.googleDirectionsUrl,
      sourceUrls: p.sourceUrls,
      tips: p.tips,
    }));

    for (const plan of [recommended, budgetSmart, comfortExperience]) {
      plan.discoveredPois = compactDiscoveredPois;
      plan.researchReport = finalizedReport;
    }

    const result = {
      recommended,
      budgetSmart,
      comfortExperience,
      destination: destination.canonicalName,
      generatedAt: new Date().toISOString(),
      currency: `${destination.currency.currency} (${destination.currency.symbol})`,
      discoveredPois: compactDiscoveredPois,
      researchReport: finalizedReport,
      ai: isAi
        ? { available: true, reason: null }
        : { available: false, reason: aiStatus.reason, ...(aiStatus.resetsAt ? { resetsAt: aiStatus.resetsAt } : {}) }
    };

    return result;
  },
  (res) => res?.ai?.available !== false);
}
