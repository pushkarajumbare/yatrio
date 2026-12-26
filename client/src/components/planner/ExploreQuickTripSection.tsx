import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Coffee,
  Compass,
  Flame,
  Landmark,
  Loader2,
  MapPin,
  MountainSnow,
  Plus,
  Sparkles,
  Tent,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { generateThreePlans, RegionalExploreResponse } from '../../lib/api.js';
import { saveUserTravelPreferences } from '../../lib/firebaseServices.js';
import { useAuth } from '../../context/AuthContext.js';
import { Button, Card, Badge, Input } from '../ui/index.js';
import {
  DiscoveredPoiItem,
  EarthGeoLevel,
  ThreePlansResult,
} from '../../types/index.js';

export const QUICK_SETUP_VIBE_OPTIONS = [
  { id: 'Nature & Scenic', label: 'Nature & Scenic', icon: MountainSnow, tags: ['Nature', 'Scenic', 'Lakes'] },
  { id: 'Adventure & Trails', label: 'Adventure & Trails', icon: Tent, tags: ['Adventure', 'Hiking', 'Trekking'] },
  { id: 'Heritage & History', label: 'Heritage & History', icon: Landmark, tags: ['Heritage', 'Forts', 'Culture'] },
  { id: 'Spiritual & Serene', label: 'Spiritual & Serene', icon: Flame, tags: ['Spiritual', 'Temples'] },
  { id: 'Local Markets & Food', label: 'Local Markets & Food', icon: Utensils, tags: ['Food', 'Markets', 'Culture'] },
  { id: 'Relaxed & Scenic', label: 'Relaxed & Scenic', icon: Coffee, tags: ['Relaxed', 'Viewpoints'] },
];

export const QUICK_SETUP_BUDGET_TIERS = [
  { id: 'budget' as const, label: 'Smart Budget', subtitle: 'Local stays & scenic transit', defaultInrPerDay: 2200 },
  { id: 'moderate' as const, label: 'Balanced Comfort', subtitle: 'Boutique stays & private cabs', defaultInrPerDay: 4800 },
  { id: 'luxury' as const, label: 'Premium Escape', subtitle: 'Scenic resorts & curated guides', defaultInrPerDay: 11000 },
];

export interface ExploreQuickTripSectionProps {
  destinationName: string;
  countryName?: string;
  coordinates?: { lat: number; lng: number };
  bbox?: [number, number, number, number];
  earthLevel?: EarthGeoLevel;
  isRegionalArea?: boolean;
  discoveryRadiusKm?: number;
  hierarchyLabel?: string;
  allDiscoveredPois: DiscoveredPoiItem[];
  selectedPois: DiscoveredPoiItem[];
  onRemoveSelectedPoi?: (poi: DiscoveredPoiItem) => void;
  onAddMoreClick?: () => void;
  onBackClick?: () => void;
  backButtonLabel?: string;
  researchReport?: RegionalExploreResponse['report'] | ThreePlansResult['researchReport'];
  onGenerated: (plans: ThreePlansResult) => void;
}

export const ExploreQuickTripSection: React.FC<ExploreQuickTripSectionProps> = ({
  destinationName,
  countryName,
  coordinates,
  bbox,
  earthLevel,
  isRegionalArea = false,
  discoveryRadiusKm,
  hierarchyLabel,
  allDiscoveredPois,
  selectedPois,
  onRemoveSelectedPoi,
  onAddMoreClick,
  onBackClick,
  backButtonLabel = 'Back to Attractions',
  researchReport,
  onGenerated,
}) => {
  const { user } = useAuth();

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const computeEnd = (start: string, days: number) => {
    const dt = new Date(start || todayStr);
    if (Number.isNaN(dt.getTime())) return todayStr;
    return new Date(dt.getTime() + Math.max(0, days - 1) * 86400000).toISOString().split('T')[0];
  };

  const [durationDays, setDurationDays] = useState<number>(3);
  const [startDate, setStartDate] = useState<string>(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState<string>(() =>
    computeEnd(new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0], 3)
  );
  const [companyType, setCompanyType] = useState<'solo' | 'couple' | 'friends' | 'family'>('couple');
  const [travellersCount, setTravellersCount] = useState<number>(2);
  const [budgetTier, setBudgetTier] = useState<'budget' | 'moderate' | 'luxury'>('moderate');
  const [customBudget, setCustomBudget] = useState<number>(20000);
  const [budgetManuallyEdited, setBudgetManuallyEdited] = useState<boolean>(false);
  const [selectedVibes, setSelectedVibes] = useState<string[]>(['Nature & Scenic', 'Heritage & History']);
  const [pace, setPace] = useState<'relaxed' | 'balanced' | 'packed'>('balanced');
  const [startingCity, setStartingCity] = useState<string>('Pune');
  const [generatingPlans, setGeneratingPlans] = useState<boolean>(false);
  const [loadingIdx, setLoadingIdx] = useState<number>(0);
  const [generationError, setGenerationError] = useState<string>('');

  const loadingMessages = [
    `Analyzing ${destinationName || 'your destination'} & ${selectedPois.length || 'top'} attractions...`,
    'Building Recommended Classic, Smart Budget Explorer & Comfort Heritage options...',
    'Optimizing day-wise routes, travel times & verified schedules...',
    'Calculating transparent budget & travel readiness...',
  ];

  // Recompute estimated budget automatically until the user manually overrides the number
  useEffect(() => {
    if (budgetManuallyEdited) return;
    const tierObj = QUICK_SETUP_BUDGET_TIERS.find((t) => t.id === budgetTier) || QUICK_SETUP_BUDGET_TIERS[1];
    const est = Math.max(2000, Math.round(tierObj.defaultInrPerDay * durationDays * (0.7 + 0.35 * travellersCount)));
    setCustomBudget(est);
  }, [budgetTier, durationDays, travellersCount, budgetManuallyEdited]);

  const selectDays = (d: number) => {
    const safe = Math.max(1, Math.min(14, d));
    setDurationDays(safe);
    setEndDate(computeEnd(startDate, safe));
  };

  const handleStartChange = (val: string) => {
    setStartDate(val);
    setEndDate(computeEnd(val, durationDays));
  };

  const toggleVibe = (id: string) => {
    setSelectedVibes((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      return [...prev, id];
    });
  };

  const handleGenerate = async () => {
    const destClean = (destinationName || '').trim();
    if (!destClean) {
      setGenerationError('Please select or search a destination first.');
      return;
    }

    setGeneratingPlans(true);
    setGenerationError('');
    setLoadingIdx(0);
    const timer = setInterval(() => {
      setLoadingIdx((prev) => (prev + 1) % loadingMessages.length);
    }, 1500);

    try {
      const chosenPois =
        selectedPois.length > 0
          ? selectedPois
          : allDiscoveredPois.slice(0, Math.min(12, allDiscoveredPois.length));

      const preselectedPoisPayload = chosenPois
        .filter((p) => p.coordinates && Number.isFinite(p.coordinates.lat) && Number.isFinite(p.coordinates.lng) && (p.coordinates.lat !== 0 || p.coordinates.lng !== 0))
        .slice(0, 120)
        .map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          touristCategory: p.touristCategory || p.category,
          coordinates: p.coordinates,
          city: p.city || destClean,
          district: p.district,
          state: p.state,
          country: p.country || countryName,
          description: p.description,
          address: p.address,
          image: p.image,
          rating: p.rating,
          reviewCount: p.reviewCount,
          imageAttribution: p.imageAttribution,
          whyVisit: p.whyVisit || p.rankReason,
          wikipediaUrl: p.wikipediaUrl,
          wikidataId: p.wikidataId,
          officialWebsite: p.officialWebsite,
          openingHours: p.openingHours,
          openingHoursVerified: p.openingHoursVerified,
          entryFeeINR: p.entryFeeINR,
          entryFeeUnknown: p.entryFeeUnknown,
        }));

      const selectedNames = chosenPois.map((p) => p.name);
      const interestTags = QUICK_SETUP_VIBE_OPTIONS
        .filter((v) => selectedVibes.includes(v.id))
        .flatMap((v) => v.tags);

      const payload = {
        startingCity: startingCity.trim() || countryName || 'New Delhi',
        destination: destClean,
        selectedAttractions: selectedNames,
        preselectedPois: preselectedPoisPayload.length > 0 ? preselectedPoisPayload : undefined,
        isRegionalArea: Boolean(isRegionalArea || (earthLevel && earthLevel !== 'city')),
        discoveryRadiusKm: discoveryRadiusKm || undefined,
        regionRadiusKm: discoveryRadiusKm || (isRegionalArea ? 180 : 100),
        bbox,
        earthLevel,
        coordinates: coordinates || chosenPois[0]?.coordinates,
        startDate,
        endDate,
        travellersCount,
        travelers: {
          adults: Math.max(1, companyType === 'family' ? Math.max(2, travellersCount - 2) : travellersCount),
          children: companyType === 'family' ? Math.max(0, travellersCount - 2) : 0,
          seniors: 0,
        },
        travelStyle: `${selectedVibes.join(' & ') || 'Balanced & Cultural'}${companyType === 'friends' ? ' (With Friends)' : ''}`,
        pace,
        budgetTier,
        totalBudget: customBudget,
        interests: interestTags.length > 0 ? interestTags : ['Nature', 'Scenic', 'Heritage'],
        language: 'en',
        notes: [
          hierarchyLabel ? `Explored in Explore: ${hierarchyLabel}` : `Planned directly from Explore for ${destClean}`,
          companyType === 'friends'
            ? 'Group trip with friends: prioritize social spots, scenic viewpoints, and budget-split friendly stops.'
            : '',
        ]
          .filter(Boolean)
          .join(' '),
      };

      const threePlans = await generateThreePlans(payload);

      if (user && !user.isGuest) {
        saveUserTravelPreferences({
          uid: user.uid,
          interests: selectedVibes,
          preferredPace: pace,
          dietaryPreferences: 'any',
          accommodationPreferences: budgetTier === 'budget' ? 'budget' : budgetTier === 'luxury' ? 'luxury' : 'mid',
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }

      const selectedLower = new Set(selectedNames.map((n) => n.toLowerCase().trim()));
      const mergedDiscovered: DiscoveredPoiItem[] = [...(threePlans.discoveredPois || [])].map((p) => ({
        ...p,
        isUserSelected: Boolean(p.isUserSelected || selectedLower.has(p.name.toLowerCase().trim())),
      }));
      for (const srcPoi of allDiscoveredPois) {
        if (!mergedDiscovered.some((m) => m.name.toLowerCase().trim() === srcPoi.name.toLowerCase().trim())) {
          mergedDiscovered.push({
            ...srcPoi,
            isUserSelected: selectedLower.has(srcPoi.name.toLowerCase().trim()),
          });
        }
      }

      const syncedSelectedNames = Array.from(
        new Set([...(threePlans.recommended.selectedAttractions || []), ...selectedNames])
      );

      const enrichPlan = (plan: ThreePlansResult['recommended']) => ({
        ...plan,
        discoveredPois: mergedDiscovered,
        researchReport: threePlans.researchReport || plan.researchReport || (researchReport as ThreePlansResult['researchReport']),
        selectedAttractions: syncedSelectedNames,
      });

      const enrichedPlans: ThreePlansResult = {
        ...threePlans,
        discoveredPois: mergedDiscovered,
        recommended: enrichPlan(threePlans.recommended),
        budgetSmart: enrichPlan(threePlans.budgetSmart),
        comfortExperience: enrichPlan(threePlans.comfortExperience),
      };

      onGenerated(enrichedPlans);
    } catch (err: any) {
      setGenerationError(
        err?.message || 'Could not generate your plans right now. Please try adjusting preferences or retry.'
      );
    } finally {
      clearInterval(timer);
      setGeneratingPlans(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card variant="surface" padding="lg" className="border-primary/25 shadow-elevation-md space-y-6">
        {/* Header & Destination Context */}
        <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-accent" />
              <span>Quick Trip Setup • {destinationName}{countryName && countryName !== destinationName ? `, ${countryName}` : ''}</span>
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-text">
              Configure & Generate 3 Tailored Plans Here
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary">
              Prefilled from Explore with your selected destination and chosen attractions. Your 3 plans will open right below.
            </p>
          </div>
          <Badge variant="accent" size="md">
            {selectedPois.length > 0 ? `${selectedPois.length} Selected Spots` : 'Auto-Pick Best Spots'}
          </Badge>
        </div>

        {/* Selected Attractions Transfer Strip */}
        <div className="p-4 rounded-2xl bg-surface-2 border border-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-text flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-primary" />
              <span>
                Selected Attractions Included ({selectedPois.length})
              </span>
            </span>
            {onAddMoreClick && (
              <button
                type="button"
                onClick={onAddMoreClick}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add More from Discovery</span>
              </button>
            )}
          </div>

          {selectedPois.length > 0 ? (
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pr-1">
              {selectedPois.map((poi) => (
                <span
                  key={poi.id || poi.name}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-primary/35 text-xs font-semibold text-text shadow-sm"
                >
                  <span>{poi.name}</span>
                  {poi.city && poi.city.toLowerCase() !== destinationName.toLowerCase() && (
                    <span className="text-[10px] text-text-muted">({poi.city})</span>
                  )}
                  {onRemoveSelectedPoi && (
                    <button
                      type="button"
                      onClick={() => onRemoveSelectedPoi(poi)}
                      aria-label={`Remove ${poi.name} from trip`}
                      className="p-0.5 rounded-full hover:bg-danger/15 text-text-muted hover:text-danger transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-secondary">
              No individual spots pinned yet — Yatrio will prioritize the top verified highlights from {destinationName}, or click "+ Add More from Discovery" to pick exact places.
            </p>
          )}
        </div>

        {generationError && (
          <div className="p-4 rounded-2xl bg-danger/10 border border-danger/30 text-danger text-sm font-semibold">
            {generationError}
          </div>
        )}

        {/* Days + Start/End Dates & Travellers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <label className="text-base font-bold text-text flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              <span>How Many Days?</span>
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[2, 3, 4, 5, 7, 10].map((d) => {
                const active = durationDays === d;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectDays(d)}
                    className={`py-2.5 rounded-xl font-bold text-sm border-2 transition-all flex items-center justify-center gap-1 ${
                      active
                        ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                        : 'bg-surface dark:bg-surface-2 text-text-secondary border-border hover:border-border-strong'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    <span>{d}d</span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <Input
                label="Start Date"
                type="date"
                min={todayStr}
                value={startDate}
                onChange={(e) => handleStartChange(e.target.value)}
              />
              <Input
                label="End Date"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  const diff =
                    Math.round((new Date(e.target.value).getTime() - new Date(startDate).getTime()) / 86400000) + 1;
                  if (diff >= 1 && diff <= 14) setDurationDays(diff);
                }}
              />
            </div>
          </div>

          <div className="space-y-3">
            <label className="text-base font-bold text-text flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              <span>Who Is Travelling?</span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'solo' as const, label: 'Solo Explorer', count: 1 },
                { id: 'couple' as const, label: 'Couple / Duo', count: 2 },
                { id: 'friends' as const, label: 'With Friends', count: 4 },
                { id: 'family' as const, label: 'Family', count: 4 },
              ].map((item) => {
                const active = companyType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCompanyType(item.id);
                      setTravellersCount(item.count);
                    }}
                    className={`py-2.5 px-3 rounded-2xl border-2 text-sm font-bold flex items-center justify-center gap-1.5 transition-all ${
                      active
                        ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                        : 'bg-surface dark:bg-surface-2 text-text-secondary border-border hover:border-border-strong'
                    }`}
                  >
                    {active && <Check className="w-4 h-4 stroke-[2.75]" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-surface-2 border border-border">
              <span className="text-sm font-semibold text-text">Total Travellers</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTravellersCount((c) => Math.max(1, c - 1))}
                  aria-label="Decrease travellers"
                  className="w-8 h-8 rounded-lg bg-surface border border-border font-bold text-text"
                >
                  -
                </button>
                <span className="w-8 text-center font-bold text-primary">{travellersCount}</span>
                <button
                  type="button"
                  onClick={() => setTravellersCount((c) => Math.min(16, c + 1))}
                  aria-label="Increase travellers"
                  className="w-8 h-8 rounded-lg bg-surface border border-border font-bold text-text"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Approximate Comfort & Budget */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2 border-t border-border">
          <div className="md:col-span-8 space-y-2.5">
            <label className="text-base font-bold text-text flex items-center gap-2">
              <Wallet className="w-5 h-5 text-primary" />
              <span>Approximate Comfort & Budget</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {QUICK_SETUP_BUDGET_TIERS.map((tier) => {
                const active = budgetTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setBudgetTier(tier.id);
                      setBudgetManuallyEdited(false);
                    }}
                    className={`p-3 rounded-2xl border-2 text-left transition-all ${
                      active
                        ? 'bg-primary/15 dark:bg-primary/20 border-primary shadow-glow-primary'
                        : 'bg-surface dark:bg-surface-2 border-border hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-sm font-bold text-text">{tier.label}</strong>
                      {active && <Check className="w-4 h-4 text-primary stroke-[2.75]" />}
                    </div>
                    <span className="text-xs text-text-secondary block mt-0.5">{tier.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <Input
              label="Est. Total Budget (₹)"
              type="number"
              min={1000}
              step={1000}
              value={customBudget}
              onChange={(e) => {
                setBudgetManuallyEdited(true);
                setCustomBudget(Math.max(1000, Number(e.target.value) || 1000));
              }}
            />
          </div>
        </div>

        {/* Optional Interests, Starting City & Daily Pace */}
        <div className="space-y-4 pt-2 border-t border-border">
          <div className="flex items-center justify-between">
            <span className="text-base font-bold text-text">Optional Interests & Pace</span>
            <span className="text-xs text-text-muted">Skip or customize</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_SETUP_VIBE_OPTIONS.map((v) => {
              const VIcon = v.icon;
              const active = selectedVibes.includes(v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleVibe(v.id)}
                  className={`px-3.5 py-2 rounded-full text-sm font-semibold border-2 flex items-center gap-1.5 transition-all ${
                    active
                      ? 'bg-primary text-on-primary border-primary shadow-1'
                      : 'bg-surface dark:bg-surface-2 text-text-secondary border-border hover:border-border-strong'
                  }`}
                >
                  <VIcon className="w-4 h-4" />
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <Input
              label="Starting City (Optional — for transit context)"
              value={startingCity}
              onChange={(e) => setStartingCity(e.target.value)}
              placeholder="e.g. Pune, Mumbai, New Delhi"
            />
            <div className="space-y-1.5">
              <label className="block text-[15px] font-semibold text-text">Daily Pace</label>
              <div className="grid grid-cols-3 gap-2">
                {(['relaxed', 'balanced', 'packed'] as const).map((p) => {
                  const active = pace === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPace(p)}
                      className={`h-12 rounded-xl border-2 font-bold text-sm capitalize transition-all ${
                        active
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface dark:bg-surface-2 text-text-secondary border-border'
                      }`}
                    >
                      {p === 'packed' ? 'Active' : p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-4 border-t border-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {onBackClick ? (
            <Button type="button" variant="outline" size="lg" onClick={onBackClick}>
              <ArrowLeft className="w-4 h-4" />
              <span>{backButtonLabel}</span>
            </Button>
          ) : (
            <div className="text-xs text-text-muted flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-primary" />
              <span>Generates Recommended Classic, Smart Budget Explorer & Comfort & Heritage Indulgence</span>
            </div>
          )}
          <Button
            type="button"
            variant="primary"
            size="lg"
            withArrow
            onClick={handleGenerate}
            disabled={generatingPlans}
            className="shadow-glow-primary"
          >
            {generatingPlans ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Building 3 Plans…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5 text-[#F4D078]" />
                <span>Generate 3 Travel Plans ({durationDays} Days)</span>
              </>
            )}
          </Button>
        </div>
      </Card>

      {/* Generation Loading Overlay */}
      {generatingPlans && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg/90 backdrop-blur-xl">
          <div className="w-full max-w-md bg-surface border-2 border-border rounded-3xl p-8 shadow-3 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-primary/15 text-primary mx-auto flex items-center justify-center">
              <Compass className="w-8 h-8 animate-spin" style={{ animationDuration: '4s' }} />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-display font-bold text-text">
                Crafting 3 Verified Plans for {destinationName}
              </h3>
              <p className="text-sm text-text-secondary">
                {loadingMessages[loadingIdx]}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
