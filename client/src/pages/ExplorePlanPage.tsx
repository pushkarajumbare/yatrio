import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Globe,
  Search,
  Sparkles,
  Compass,
  MapPin,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Check,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  Info,
  Calendar,
  Users,
  Wallet,
  Map as MapIcon,
  LayoutGrid,
  Loader2,
  RotateCcw,
  Navigation,
  MountainSnow,
  Landmark,
  Flame,
  Coffee,
  Utensils,
  Tent,
} from 'lucide-react';
import {
  getEarthFeaturedPins,
  searchEarthLocationsApi,
  resolveEarthLocationApi,
  discoverEarthAttractionsApi,
  generateThreePlans,
} from '../lib/api.js';
import { useTrips } from '../context/TripContext.js';
import { EarthGlobe, EarthMarkerPin } from '../components/map/EarthGlobe.js';
import { YatrioInteractiveMap } from '../components/map/YatrioInteractiveMap.js';
import { PlaceDetailPanel, PlaceDetailSeed } from '../components/map/PlaceDetailPanel.js';
import type { MapMarkerItem } from '../components/map/mapMarkers.js';
import { Button, Card, Badge, Input, Stepper } from '../components/ui/index.js';
import type {
  EarthDiscoveryResponse,
  EarthGeoLevel,
  EarthSearchCandidate,
  EarthSubArea,
  FeaturedEarthPin,
  GeoHierarchyNode,
} from '../types/index.js';

const INSPIRE_DESTINATIONS = [
  { query: 'Kashmir Valley', label: 'Kashmir Valley, India' },
  { query: 'Kerala', label: 'Kerala Backwaters & Hills, India' },
  { query: 'Provence', label: 'Provence & Riviera, France' },
  { query: 'Kyoto', label: 'Kyoto Shrines & Bamboo, Japan' },
  { query: 'Switzerland', label: 'Swiss Alps & Lakes' },
  { query: 'Maharashtra', label: 'Sahyadri Forts & Pune, India' },
];

const VIBE_OPTIONS = [
  { id: 'Nature & Scenic', label: 'Nature & Scenic', icon: MountainSnow, tags: ['Nature', 'Scenic', 'Lakes'] },
  { id: 'Adventure & Trails', label: 'Adventure & Trails', icon: Tent, tags: ['Adventure', 'Hiking', 'Trekking'] },
  { id: 'Heritage & Culture', label: 'Heritage & History', icon: Landmark, tags: ['Heritage', 'Forts', 'Culture'] },
  { id: 'Spiritual & Peace', label: 'Spiritual & Serene', icon: Flame, tags: ['Spiritual', 'Temples'] },
  { id: 'Food & Local', label: 'Local Markets & Food', icon: Utensils, tags: ['Food', 'Markets', 'Culture'] },
  { id: 'Relaxed & Leisure', label: 'Relaxed & Scenic', icon: Coffee, tags: ['Relaxed', 'Viewpoints'] },
];

const BUDGET_TIERS = [
  { id: 'budget' as const, label: 'Smart Budget', subtitle: 'Local stays & scenic transit', defaultInrPerDay: 2200 },
  { id: 'moderate' as const, label: 'Balanced Comfort', subtitle: 'Boutique stays & private cabs', defaultInrPerDay: 4800 },
  { id: 'luxury' as const, label: 'Premium Escape', subtitle: 'Scenic resorts & curated guides', defaultInrPerDay: 11000 },
];

export const ExplorePlanPage: React.FC = () => {
  const navigate = useNavigate();
  const { setCurrentThreePlans, setCurrentItinerary } = useTrips();

  const [stage, setStage] = useState<number>(1);
  const [featuredPins, setFeaturedPins] = useState<FeaturedEarthPin[]>([]);
  const [hierarchyStack, setHierarchyStack] = useState<GeoHierarchyNode[]>([]);
  const [resolvingLocation, setResolvingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');

  // Global search bar state
  const [searchInput, setSearchInput] = useState('');
  const [searchCandidates, setSearchCandidates] = useState<EarthSearchCandidate[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchingCandidates, setSearchingCandidates] = useState(false);

  // Stage 2: Discovered attractions state
  const [discoveringPois, setDiscoveringPois] = useState(false);
  const [discoveryResult, setDiscoveryResult] = useState<EarthDiscoveryResponse | null>(null);
  const [selectedPoiIds, setSelectedPoiIds] = useState<Set<string>>(new Set());
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [subAreaFilter, setSubAreaFilter] = useState<string>('all');
  const [poiSearchText, setPoiSearchText] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [detailSeed, setDetailSeed] = useState<PlaceDetailSeed | null>(null);
  const [selectedMapMarkerId, setSelectedMapMarkerId] = useState<string | null>(null);

  // Stage 3: Essential trip preferences
  const todayStr = new Date().toISOString().split('T')[0];
  const defaultStart = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
  const computeEnd = (start: string, days: number) => {
    const dt = new Date(start || todayStr);
    if (isNaN(dt.getTime())) return todayStr;
    return new Date(dt.getTime() + Math.max(0, days - 1) * 86400000).toISOString().split('T')[0];
  };

  const [durationDays, setDurationDays] = useState<number>(4);
  const [startDate, setStartDate] = useState<string>(defaultStart);
  const [endDate, setEndDate] = useState<string>(computeEnd(defaultStart, 4));
  const [travellersCount, setTravellersCount] = useState<number>(2);
  const [companyType, setCompanyType] = useState<'solo' | 'couple' | 'friends' | 'family'>('couple');
  const [budgetTier, setBudgetTier] = useState<'budget' | 'moderate' | 'luxury'>('moderate');
  const [customBudget, setCustomBudget] = useState<number>(38400);
  const [budgetManuallyEdited, setBudgetManuallyEdited] = useState(false);
  const [selectedVibes, setSelectedVibes] = useState<string[]>(['Nature & Scenic', 'Heritage & Culture']);
  const [pace, setPace] = useState<'relaxed' | 'balanced' | 'packed'>('balanced');
  const [startingCity, setStartingCity] = useState<string>('New Delhi');

  // Plan generation state
  const [generatingPlans, setGeneratingPlans] = useState(false);
  const [generationError, setGenerationError] = useState('');
  const [inspireIdx, setInspireIdx] = useState(0);

  const selectedNode = hierarchyStack.length > 0 ? hierarchyStack[hierarchyStack.length - 1] : null;

  useEffect(() => {
    getEarthFeaturedPins().then((pins) => {
      if (pins.length > 0) setFeaturedPins(pins);
    });
  }, []);

  // Recompute sensible estimated budget when days/travellers/tier change unless edited manually
  useEffect(() => {
    if (budgetManuallyEdited) return;
    const tierObj = BUDGET_TIERS.find((t) => t.id === budgetTier) || BUDGET_TIERS[1];
    setCustomBudget(Math.round(tierObj.defaultInrPerDay * durationDays * travellersCount));
  }, [durationDays, travellersCount, budgetTier, budgetManuallyEdited]);

  // Debounced Earth autocomplete
  useEffect(() => {
    const q = searchInput.trim();
    if (q.length < 2) {
      setSearchCandidates([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingCandidates(true);
      const list = await searchEarthLocationsApi(q);
      setSearchCandidates(list);
      setSearchingCandidates(false);
    }, 240);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const applyResolvedNode = async (node: GeoHierarchyNode, mode: 'push' | 'replace_root' = 'replace_root') => {
    if (node.oceanOrUnresolved) {
      setLocationError(
        'You clicked open ocean or an unmapped area. Try clicking a landmass, featured pin, or search a destination above.'
      );
      return;
    }
    setLocationError('');
    setDiscoveryResult(null);

    if (mode === 'push' && hierarchyStack.length > 0) {
      // Avoid pushing identical duplicate onto breadcrumb
      const top = hierarchyStack[hierarchyStack.length - 1];
      if (top.name.toLowerCase() === node.name.toLowerCase()) {
        setHierarchyStack((prev) => [...prev.slice(0, -1), node]);
        return;
      }
      setHierarchyStack((prev) => [...prev, node]);
      return;
    }

    // Build clean logical parent breadcrumb when jumping directly via search or pin!
    const nextStack: GeoHierarchyNode[] = [];
    if (node.level !== 'country' && node.country && node.country.toLowerCase() !== node.name.toLowerCase()) {
      const parentCountry = await resolveEarthLocationApi({ query: node.country, level: 'country' });
      if (parentCountry && !parentCountry.oceanOrUnresolved) {
        nextStack.push(parentCountry);
      }
    }
    if (
      node.level === 'city' &&
      node.region &&
      node.region.toLowerCase() !== node.name.toLowerCase() &&
      node.region.toLowerCase() !== (node.country || '').toLowerCase()
    ) {
      const parentRegion = await resolveEarthLocationApi({
        query: `${node.region}, ${node.country}`,
        level: 'region',
      });
      if (parentRegion && !parentRegion.oceanOrUnresolved) {
        nextStack.push(parentRegion);
      }
    }
    nextStack.push(node);
    setHierarchyStack(nextStack);
  };

  const handleSearchSelect = async (candidate: EarthSearchCandidate) => {
    setSearchInput(candidate.name);
    setShowDropdown(false);
    setResolvingLocation(true);
    setLocationError('');
    const resolved = await resolveEarthLocationApi({
      query:
        candidate.level === 'country'
          ? candidate.country
          : candidate.region && candidate.name !== candidate.region
          ? `${candidate.name}, ${candidate.region}, ${candidate.country}`
          : `${candidate.name}, ${candidate.country}`,
      level: candidate.level,
    });
    setResolvingLocation(false);
    if (resolved) {
      await applyResolvedNode(resolved, 'replace_root');
    } else {
      setLocationError(`Could not resolve "${candidate.name}". Try another destination.`);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;
    setShowDropdown(false);
    setResolvingLocation(true);
    setLocationError('');
    const resolved = await resolveEarthLocationApi({ query: q });
    setResolvingLocation(false);
    if (resolved) {
      await applyResolvedNode(resolved, 'replace_root');
    } else {
      setLocationError(`No geographical match found for "${q}". Try another country, region, or city.`);
    }
  };

  const handleGlobeCoordinateClick = async (lat: number, lng: number, level: EarthGeoLevel) => {
    setResolvingLocation(true);
    setLocationError('');
    const resolved = await resolveEarthLocationApi({ lat, lng, level });
    setResolvingLocation(false);
    if (resolved) {
      await applyResolvedNode(resolved, resolved.level === 'country' ? 'replace_root' : 'push');
    }
  };

  const handleGlobePinClick = async (pin: EarthMarkerPin) => {
    setResolvingLocation(true);
    setLocationError('');
    const queryStr =
      pin.subtitle && pin.subtitle !== pin.name && pin.kind === 'subarea' && selectedNode?.country
        ? `${pin.name}, ${selectedNode.country}`
        : pin.name;
    const resolved = await resolveEarthLocationApi({ query: queryStr });
    setResolvingLocation(false);
    if (resolved) {
      await applyResolvedNode(resolved, pin.kind === 'subarea' ? 'push' : 'replace_root');
    }
  };

  const handleSubAreaClick = async (sub: EarthSubArea) => {
    setResolvingLocation(true);
    setLocationError('');
    const query = selectedNode?.country ? `${sub.name}, ${selectedNode.country}` : sub.name;
    const resolved = await resolveEarthLocationApi({ query, level: sub.level });
    setResolvingLocation(false);
    if (resolved) {
      await applyResolvedNode(resolved, 'push');
    }
  };

  const handleStepUpBreadcrumb = (targetIndex: number) => {
    setLocationError('');
    if (targetIndex < 0) {
      setHierarchyStack([]);
      setSearchInput('');
      return;
    }
    setHierarchyStack((prev) => prev.slice(0, targetIndex + 1));
  };

  const handleInspireMe = async () => {
    const pick = INSPIRE_DESTINATIONS[inspireIdx % INSPIRE_DESTINATIONS.length];
    setInspireIdx((i) => i + 1);
    setSearchInput(pick.query);
    setResolvingLocation(true);
    setLocationError('');
    const resolved = await resolveEarthLocationApi({ query: pick.query });
    setResolvingLocation(false);
    if (resolved) {
      await applyResolvedNode(resolved, 'replace_root');
    }
  };

  const handleDiscoverRegionAttractions = async () => {
    if (!selectedNode) return;
    setStage(2);
    setDiscoveringPois(true);
    setCategoryFilter('all');
    setSubAreaFilter('all');
    setPoiSearchText('');
    setLocationError('');

    try {
      const interests = VIBE_OPTIONS.filter((v) => selectedVibes.includes(v.id)).flatMap((v) => v.tags);
      const data = await discoverEarthAttractionsApi({
        locationName: selectedNode.name,
        level: selectedNode.level,
        country: selectedNode.country || selectedNode.name,
        countryCode: selectedNode.countryCode,
        region: selectedNode.region,
        city: selectedNode.city,
        coordinates: selectedNode.coordinates,
        bbox: selectedNode.bbox,
        interests,
        travelStyle: selectedVibes.join(' & '),
      });

      if (data) {
        setDiscoveryResult(data);
        // Automatically pre-select top recommended attractions balanced across sub-areas
        const autoCount = Math.min(data.pois.length, Math.max(6, Math.min(12, data.pois.length)));
        const topIds = new Set(data.pois.slice(0, autoCount).map((p) => p.id));
        setSelectedPoiIds(topIds);
      }
    } catch (err: any) {
      setLocationError(err?.message || 'Could not load attractions right now. Please try again.');
    } finally {
      setDiscoveringPois(false);
    }
  };

  const togglePoiSelection = (id: string) => {
    setSelectedPoiIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openPoiDetails = (poi: EarthDiscoveryResponse['pois'][number]) => {
    setDetailSeed({
      id: poi.id,
      name: poi.name,
      category: poi.category,
      description: poi.description,
      whyVisit: poi.rankReason,
      lat: poi.coordinates.lat,
      lng: poi.coordinates.lng,
      address: poi.address,
      city: poi.city,
      district: poi.district,
      state: poi.state || selectedNode?.region,
      country: poi.country || selectedNode?.country,
      wikipediaUrl: poi.wikipediaUrl,
      officialWebsite: poi.officialWebsite,
      openingHours: poi.openingHours,
      entryFeeINR: poi.entryFeeINR,
      entryFeeUnknown: poi.entryFeeUnknown,
      openingHoursVerified: poi.openingHoursVerified,
      image: poi.image,
      imageAttribution: poi.imageAttribution,
      sourceUrls: poi.sourceUrls,
      visitDuration: poi.estimatedDurationMinutes ? `${Math.round(poi.estimatedDurationMinutes / 60 * 10) / 10} hours` : '1.5 hours',
    });
  };

  const filteredPois = useMemo(() => {
    if (!discoveryResult?.pois) return [];
    const q = poiSearchText.trim().toLowerCase();
    return discoveryResult.pois.filter((p) => {
      if (categoryFilter !== 'all' && p.touristCategory !== categoryFilter && p.category !== categoryFilter) {
        return false;
      }
      if (subAreaFilter !== 'all' && (p.city || '').toLowerCase() !== subAreaFilter.toLowerCase()) {
        return false;
      }
      if (q) {
        const text = `${p.name} ${p.description || ''} ${p.city || ''} ${p.category || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [discoveryResult, categoryFilter, subAreaFilter, poiSearchText]);

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    return filteredPois.map((p) => ({
      id: p.id,
      lat: p.coordinates.lat,
      lng: p.coordinates.lng,
      title: p.name,
      category: p.category,
      markerKind: selectedPoiIds.has(p.id) ? 'scheduled' : 'unscheduled',
      city: p.city,
      state: p.state,
      country: p.country,
      description: p.description,
      image: p.image,
      wikipediaUrl: p.wikipediaUrl,
      officialWebsite: p.officialWebsite,
    }));
  }, [filteredPois, selectedPoiIds]);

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

  const handleGenerateThreePlans = async () => {
    if (!selectedNode) return;
    setGeneratingPlans(true);
    setGenerationError('');

    try {
      const pool = discoveryResult?.pois || [];
      const chosenPois =
        selectedPoiIds.size > 0
          ? pool.filter((p) => selectedPoiIds.has(p.id))
          : pool.slice(0, Math.min(10, pool.length));

      const interestTags = VIBE_OPTIONS.filter((v) => selectedVibes.includes(v.id)).flatMap((v) => v.tags);
      const isRegionalArea =
        selectedNode.level !== 'city' ||
        Boolean(discoveryResult?.area.isBroadRegion);

      const payload = {
        startingCity: startingCity.trim() || selectedNode.country || 'New Delhi',
        destination: selectedNode.name,
        selectedAttractions: chosenPois.map((p) => p.name),
        preselectedPois: chosenPois.slice(0, 24),
        isRegionalArea,
        regionRadiusKm: discoveryResult?.area.effectiveRadiusKm || (isRegionalArea ? 180 : 65),
        bbox: selectedNode.bbox,
        earthLevel: selectedNode.level,
        coordinates: selectedNode.coordinates,
        startDate,
        endDate,
        travellersCount,
        travelers: {
          adults: Math.max(1, companyType === 'family' ? Math.max(2, travellersCount - 2) : travellersCount),
          children: companyType === 'family' ? Math.max(0, travellersCount - 2) : 0,
          seniors: 0,
        },
        travelStyle: `${selectedVibes.join(' & ') || 'Scenic & Cultural'}${companyType === 'friends' ? ' (With Friends)' : ''}`,
        pace,
        budgetTier,
        totalBudget: customBudget,
        interests: interestTags.length > 0 ? interestTags : ['Nature', 'Scenic', 'Heritage'],
        language: (localStorage.getItem('yatrio-language') || 'en').toLowerCase(),
        notes: [
          selectedNode.country ? `Explored from Earth Globe: ${hierarchyStack.map((n) => n.name).join(' → ')}` : '',
          companyType === 'friends' ? 'Group trip with friends: highlight scenic viewpoints and per-person split friendly experiences.' : '',
        ]
          .filter(Boolean)
          .join(' '),
      };

      const threePlans = await generateThreePlans(payload);
      setCurrentThreePlans(threePlans);
      setCurrentItinerary(threePlans.recommended);
      navigate(`/trips/${threePlans.recommended.id}`);
    } catch (err: any) {
      setGenerationError(
        err?.message || 'Could not generate your plans right now. Please try adjusting preferences or retry.'
      );
    } finally {
      setGeneratingPlans(false);
    }
  };

  const stepsList = [
    { id: 1, label: 'Explore Earth' },
    { id: 2, label: 'Best Attractions' },
    { id: 3, label: 'Build 3 Plans' },
  ];

  return (
    <div className="min-h-[85vh] bg-bg pb-24 sm:pb-16">
      {/* Cinematic Luxury Header */}
      <div className="bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] text-white pt-10 pb-16 sm:pt-12 sm:pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[13px] font-bold uppercase tracking-wider text-[#F4D078]">
              <Globe className="w-4 h-4 text-[#F4D078]" />
              <span>Explore & Plan • Interactive Earth Discovery</span>
            </span>
            <h1 className="text-h1 font-display text-white tracking-tight">
              Spin the Earth. Discover Anywhere. Plan in Seconds.
            </h1>
            <p className="text-base sm:text-[17px] text-white/90 leading-relaxed">
              Pick a country, state, valley, or city on the interactive 3D globe — we’ll gather real local highlights and build three tailored Yatrio itineraries.
            </p>
          </div>

          <Button
            type="button"
            variant="accent"
            size="lg"
            onClick={handleInspireMe}
            className="rounded-2xl bg-[#C4542A] hover:bg-[#A6411D] text-white border-0 shadow-2 self-start lg:self-auto shrink-0"
          >
            <Sparkles className="w-5 h-5 text-[#F4D078]" />
            <span>Surprise Destination</span>
          </Button>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-9 space-y-6 relative z-10">
        <Stepper
          steps={stepsList}
          currentStep={stage}
          onStepClick={(target) => {
            if (target === 1) setStage(1);
            if (target === 2 && selectedNode && discoveryResult) setStage(2);
            if (target === 3 && selectedNode) setStage(3);
          }}
        />

        {locationError && (
          <div className="p-4 rounded-2xl bg-warning/15 border border-warning/35 text-text flex items-center gap-3 text-sm sm:text-base font-medium">
            <AlertTriangle className="w-5 h-5 text-warning shrink-0" />
            <span>{locationError}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* ================= STAGE 1: INTERACTIVE EARTH & GEOGRAPHY HIERARCHY ================= */}
          {stage === 1 && (
            <motion.div
              key="stage-earth"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Search Bar + Selected Location Breadcrumb Card */}
              <Card variant="surface" padding="md" className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <form onSubmit={handleSearchSubmit} className="relative flex-1">
                    <div className="relative flex items-center">
                      <Search className="w-5 h-5 text-text-muted absolute left-4 pointer-events-none" />
                      <input
                        type="text"
                        value={searchInput}
                        onFocus={() => setShowDropdown(true)}
                        onChange={(e) => {
                          setSearchInput(e.target.value);
                          setShowDropdown(true);
                        }}
                        placeholder="Search any country, state, valley or city (e.g. Kashmir Valley, Kerala, France, Tokyo)..."
                        aria-label="Search any global destination"
                        className="w-full h-12 pl-12 pr-28 rounded-2xl bg-surface dark:bg-surface-2 border-2 border-border focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/20 text-base font-medium text-text placeholder:text-text-muted"
                      />
                      <button
                        type="submit"
                        disabled={resolvingLocation}
                        className="absolute right-1.5 h-9 px-4 rounded-xl bg-primary text-on-primary text-sm font-bold hover:bg-primary-hover transition-colors flex items-center gap-1.5"
                      >
                        {resolvingLocation ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Explore</span>}
                      </button>
                    </div>

                    {showDropdown && (searchCandidates.length > 0 || searchingCandidates) && (
                      <div className="absolute left-0 right-0 mt-2 z-30 rounded-2xl bg-surface dark:bg-surface-2 border border-border shadow-3 max-h-72 overflow-y-auto py-1.5">
                        {searchingCandidates && searchCandidates.length === 0 && (
                          <div className="px-4 py-3 text-sm text-text-secondary flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                            <span>Searching worldwide destinations…</span>
                          </div>
                        )}
                        {searchCandidates.map((cand) => (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => handleSearchSelect(cand)}
                            className="w-full text-left px-4 py-2.5 hover:bg-surface-2 dark:hover:bg-surface-3 flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <MapPin className="w-4 h-4 text-primary shrink-0" />
                              <span className="text-[15px] font-medium text-text truncate">{cand.displayLabel}</span>
                            </div>
                            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cream dark:bg-surface-3 text-text-secondary shrink-0">
                              {cand.level}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </form>

                  {hierarchyStack.length > 0 && (
                    <div className="flex items-center gap-2 shrink-0">
                      {hierarchyStack.length > 1 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="md"
                          onClick={() => handleStepUpBreadcrumb(hierarchyStack.length - 2)}
                        >
                          <ArrowLeft className="w-4 h-4" />
                          <span>Up One Level</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        onClick={() => handleStepUpBreadcrumb(-1)}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>World Globe</span>
                      </Button>
                    </div>
                  )}
                </div>

                {/* Location Hierarchy Breadcrumb */}
                <div className="flex flex-wrap items-center gap-1.5 text-sm pt-1 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={() => handleStepUpBreadcrumb(-1)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold transition-colors ${
                      hierarchyStack.length === 0
                        ? 'bg-primary text-on-primary shadow-1'
                        : 'bg-surface-2 text-text-secondary hover:text-text'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Earth</span>
                  </button>

                  {hierarchyStack.map((node, idx) => {
                    const isCurrent = idx === hierarchyStack.length - 1;
                    return (
                      <React.Fragment key={`${node.id}-${idx}`}>
                        <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
                        <button
                          type="button"
                          onClick={() => handleStepUpBreadcrumb(idx)}
                          className={`px-3 py-1 rounded-full font-semibold transition-colors ${
                            isCurrent
                              ? 'bg-primary text-on-primary shadow-glow-primary'
                              : 'bg-surface-2 text-text-secondary hover:text-text'
                          }`}
                        >
                          {node.name}
                        </button>
                      </React.Fragment>
                    );
                  })}

                  {hierarchyStack.length === 0 && (
                    <span className="text-text-secondary text-sm ml-1">
                      Select a pin on the Earth below or search a country / region above.
                    </span>
                  )}
                </div>
              </Card>

              {/* Main 2-Column Interactive Globe + Progressive Hierarchy Drawer */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 xl:col-span-8">
                  <EarthGlobe
                    selectedNode={selectedNode}
                    featuredPins={featuredPins}
                    loading={resolvingLocation}
                    onCoordinateClick={handleGlobeCoordinateClick}
                    onPinClick={handleGlobePinClick}
                    onResetGlobe={() => handleStepUpBreadcrumb(-1)}
                    className="h-[440px] sm:h-[540px] lg:h-[610px] w-full"
                  />
                </div>

                <div className="lg:col-span-5 xl:col-span-4 space-y-4">
                  {selectedNode ? (
                    <Card variant="surface" padding="lg" className="space-y-5 border-2 border-primary/25 shadow-2">
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="primary" size="sm">
                            {selectedNode.level === 'country'
                              ? 'Country Level'
                              : selectedNode.level === 'region'
                              ? 'State / Valley / Region'
                              : 'City / Town'}
                          </Badge>
                          <span className="text-xs font-mono text-text-3">
                            {selectedNode.recommendedDays} • {selectedNode.source}
                          </span>
                        </div>

                        <h2 className="text-h2 font-display text-text leading-tight">
                          {selectedNode.name}
                        </h2>
                        <p className="text-sm font-semibold text-primary">
                          {selectedNode.subtitle}
                        </p>
                        <p className="text-[15.5px] text-text-secondary leading-relaxed">
                          {selectedNode.description}
                        </p>
                      </div>

                      {/* Primary Action: Discover Attractions at ANY Chosen Hierarchy Level */}
                      <Button
                        type="button"
                        variant="primary"
                        size="lg"
                        withArrow
                        onClick={handleDiscoverRegionAttractions}
                        className="w-full rounded-2xl shadow-glow-primary"
                      >
                        <Compass className="w-5 h-5 shrink-0" />
                        <span className="truncate">Discover Attractions</span>
                      </Button>

                      {/* Optional Drill-Down Sub-Areas */}
                      {selectedNode.suggestedSubAreas.length > 0 && (
                        <div className="pt-3 border-t border-border space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold uppercase tracking-wider text-text-secondary">
                              Optional: Narrow Down Area
                            </span>
                            <span className="text-xs text-text-muted">Click to zoom in</span>
                          </div>

                          <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                            {selectedNode.suggestedSubAreas.map((sub) => (
                              <button
                                key={sub.name}
                                type="button"
                                onClick={() => handleSubAreaClick(sub)}
                                className="w-full text-left p-3.5 rounded-2xl bg-surface-2 hover:bg-primary/10 border border-border hover:border-primary/50 transition-all flex items-center justify-between gap-3 group"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <strong className="text-[15.5px] font-bold text-text group-hover:text-primary transition-colors truncate">
                                      {sub.name}
                                    </strong>
                                    <span className="text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-cream dark:bg-surface-3 text-text-secondary">
                                      {sub.level}
                                    </span>
                                  </div>
                                  <p className="text-xs sm:text-[13px] text-text-secondary line-clamp-1 mt-0.5">
                                    {sub.tagline}
                                  </p>
                                </div>
                                <ChevronRight className="w-4 h-4 text-text-muted group-hover:text-primary shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  ) : (
                    <Card variant="surface" padding="lg" className="space-y-5">
                      <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                          <Navigation className="w-3.5 h-3.5" />
                          <span>World Highlights</span>
                        </span>
                        <h2 className="text-2xl font-display font-bold text-text">
                          Where Do You Feel Drawn To?
                        </h2>
                        <p className="text-[15px] text-text-secondary leading-relaxed">
                          Click any region on the 3D Earth or start with one of these curated world starting points.
                        </p>
                      </div>

                      <div className="space-y-2 max-h-[370px] overflow-y-auto pr-1">
                        {featuredPins.map((pin) => (
                          <button
                            key={pin.id}
                            type="button"
                            onClick={() => handleSearchSelect({
                              id: pin.id,
                              name: pin.name,
                              level: pin.level,
                              country: pin.country,
                              countryCode: 'XX',
                              displayLabel: pin.name,
                              coordinates: pin.coordinates,
                              source: 'featured',
                            })}
                            className="w-full text-left p-3.5 rounded-2xl bg-surface-2 hover:bg-primary/10 border border-border hover:border-primary/50 transition-all flex items-center justify-between gap-3 group"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <strong className="text-[15.5px] font-bold text-text group-hover:text-primary transition-colors">
                                  {pin.name}
                                </strong>
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-cream dark:bg-surface-3 text-text-secondary font-semibold">
                                  {pin.regionBadge}
                                </span>
                              </div>
                              <p className="text-xs sm:text-[13px] text-text-secondary line-clamp-1 mt-0.5">
                                {pin.tagline}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-text-muted group-hover:text-primary shrink-0" />
                          </button>
                        ))}
                      </div>
                    </Card>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* ================= STAGE 2: DISCOVERED ATTRACTIONS OVERVIEW ================= */}
          {stage === 2 && selectedNode && (
            <motion.div
              key="stage-discover"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Region Header & Honest Discovery Summary */}
              <Card variant="surface" padding="lg" className="space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="px-3 py-1 rounded-full bg-primary/15 text-primary border border-primary/25 uppercase tracking-wider">
                        {selectedNode.level} Discovery
                      </span>
                      {selectedNode.country && (
                        <span className="px-3 py-1 rounded-full bg-surface-2 text-text-secondary">
                          {hierarchyStack.map((h) => h.name).join(' → ')}
                        </span>
                      )}
                      {discoveryResult && (
                        <span className="px-3 py-1 rounded-full bg-accent/15 text-accent">
                          ~{discoveryResult.area.effectiveRadiusKm} km Discovery Radius
                        </span>
                      )}
                    </div>
                    <h2 className="text-h2 font-display text-text">
                      Best Attractions Across {selectedNode.name}
                    </h2>
                    <p className="text-[15.5px] text-text-secondary max-w-3xl leading-relaxed">
                      {discoveryResult?.area.intro || selectedNode.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Button type="button" variant="outline" size="md" onClick={() => setStage(1)}>
                      <Globe className="w-4 h-4" />
                      <span>Change Earth Location</span>
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      withArrow
                      onClick={() => setStage(3)}
                      disabled={discoveringPois}
                      className="shadow-glow-primary"
                    >
                      <span>Plan With {selectedPoiIds.size || 'Best'} Spots</span>
                    </Button>
                  </div>
                </div>

                {discoveringPois ? (
                  <div className="py-16 flex flex-col items-center justify-center space-y-4 text-center">
                    <Loader2 className="w-10 h-10 text-primary animate-spin" />
                    <div className="space-y-1">
                      <p className="text-lg font-display font-bold text-text">
                        Discovering verified attractions across {selectedNode.name}…
                      </p>
                      <p className="text-sm text-text-secondary">
                        Querying Wikipedia, OpenStreetMap, nearby regional hubs & Wikimedia photography.
                      </p>
                    </div>
                  </div>
                ) : discoveryResult ? (
                  <>
                    {/* Summary Counts */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div className="p-3.5 rounded-2xl bg-surface-2 border border-border">
                        <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Discovered</span>
                        <strong className="text-2xl font-display text-text">{discoveryResult.summary.totalDiscovered}</strong>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-surface-2 border border-border">
                        <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Multi-Source Verified</span>
                        <strong className="text-2xl font-display text-primary">{discoveryResult.summary.verifiedCount}</strong>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-surface-2 border border-border">
                        <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Sub-Areas Covered</span>
                        <strong className="text-2xl font-display text-text">{Math.max(1, discoveryResult.summary.citiesCovered.length)}</strong>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-surface-2 border border-border">
                        <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Selected for Trip</span>
                        <strong className="text-2xl font-display text-accent">{selectedPoiIds.size}</strong>
                      </div>
                    </div>

                    {/* Filters + Grid/Map Toggle */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-border">
                      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                        <button
                          type="button"
                          onClick={() => setCategoryFilter('all')}
                          className={`px-4 py-1.5 rounded-full text-sm font-bold whitespace-nowrap border transition-colors ${
                            categoryFilter === 'all'
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface border-border text-text-secondary hover:text-text'
                          }`}
                        >
                          All ({discoveryResult.pois.length})
                        </button>
                        {discoveryResult.summary.categories.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setCategoryFilter(c.id)}
                            className={`px-4 py-1.5 rounded-full text-sm font-bold whitespace-nowrap border transition-colors ${
                              categoryFilter === c.id
                                ? 'bg-primary text-on-primary border-primary'
                                : 'bg-surface border-border text-text-secondary hover:text-text'
                            }`}
                          >
                            {c.label} ({c.count})
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="relative">
                          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={poiSearchText}
                            onChange={(e) => setPoiSearchText(e.target.value)}
                            placeholder="Filter places…"
                            className="h-9 pl-9 pr-3 rounded-xl bg-surface dark:bg-surface-2 border border-border text-sm text-text focus:outline-none focus:border-primary"
                          />
                        </div>
                        <div className="flex items-center p-1 rounded-xl bg-surface-2 border border-border">
                          <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                              viewMode === 'grid' ? 'bg-primary text-on-primary' : 'text-text-secondary hover:text-text'
                            }`}
                          >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span>Grid</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode('map')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                              viewMode === 'map' ? 'bg-primary text-on-primary' : 'text-text-secondary hover:text-text'
                            }`}
                          >
                            <MapIcon className="w-3.5 h-3.5" />
                            <span>Map</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Optional Sub-Area Filter Pills */}
                    {discoveryResult.summary.citiesCovered.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                        <span className="text-xs font-bold uppercase tracking-wider text-text-muted shrink-0">
                          Area:
                        </span>
                        <button
                          type="button"
                          onClick={() => setSubAreaFilter('all')}
                          className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                            subAreaFilter === 'all'
                              ? 'bg-accent text-on-accent'
                              : 'bg-surface-2 text-text-secondary hover:text-text'
                          }`}
                        >
                          All Hubs
                        </button>
                        {discoveryResult.summary.citiesCovered.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setSubAreaFilter(c)}
                            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                              subAreaFilter.toLowerCase() === c.toLowerCase()
                                ? 'bg-accent text-on-accent'
                                : 'bg-surface-2 text-text-secondary hover:text-text'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : null}
              </Card>

              {/* Map or Attractions Cards Grid */}
              {!discoveringPois && discoveryResult && (
                viewMode === 'map' ? (
                  <YatrioInteractiveMap
                    center={[selectedNode.coordinates.lat, selectedNode.coordinates.lng]}
                    zoom={selectedNode.level === 'country' ? 6 : selectedNode.level === 'region' ? 9 : 12}
                    markers={mapMarkers}
                    selectedMarkerId={selectedMapMarkerId}
                    onMarkerClick={(m) => {
                      setSelectedMapMarkerId(m.id);
                      const found = discoveryResult.pois.find((p) => p.id === m.id);
                      if (found) openPoiDetails(found);
                    }}
                    onAddToTrip={(m) => togglePoiSelection(m.id)}
                    addedSpotNames={discoveryResult.pois.filter((p) => selectedPoiIds.has(p.id)).map((p) => p.name)}
                    className="h-[540px] w-full rounded-3xl"
                  />
                ) : filteredPois.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredPois.map((poi) => {
                      const isIncluded = selectedPoiIds.has(poi.id);
                      return (
                        <Card
                          key={poi.id}
                          variant="surface"
                          padding="none"
                          onClick={() => togglePoiSelection(poi.id)}
                          className={`cursor-pointer overflow-hidden border-2 flex flex-col justify-between transition-all ${
                            isIncluded
                              ? 'border-primary bg-primary/5 dark:bg-primary/15 shadow-glow-primary'
                              : 'border-border hover:border-border-strong'
                          }`}
                        >
                          <div className="h-44 w-full relative overflow-hidden bg-gradient-to-br from-[#143D32]/15 via-surface-2 to-[#C4542A]/10 flex items-center justify-center">
                            {poi.image ? (
                              <img
                                src={poi.image}
                                alt={poi.name}
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                              />
                            ) : (
                              <div className="flex flex-col items-center justify-center gap-1.5 text-text-muted px-4 text-center">
                                <MapPin className="w-7 h-7 text-primary/65" />
                                <span className="text-xs font-semibold capitalize">
                                  {poi.touristCategory || poi.category || 'Attraction'}
                                </span>
                              </div>
                            )}

                            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                              {poi.city && (
                                <span className="px-2.5 py-0.5 rounded-full bg-black/75 text-white text-xs font-bold backdrop-blur-sm">
                                  {poi.city}
                                </span>
                              )}
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 backdrop-blur-sm ${
                                  poi.verificationStatus === 'verified'
                                    ? 'bg-[#0D7658] text-white'
                                    : 'bg-black/70 text-[#F4D078]'
                                }`}
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>{poi.verificationStatus === 'verified' ? 'Verified' : 'Discovered'}</span>
                              </span>
                            </div>

                            {poi.imageAttribution?.licenseName && (
                              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium">
                                {poi.imageAttribution.licenseName}
                              </span>
                            )}
                          </div>

                          <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="text-lg font-bold font-display text-text leading-snug">
                                  {poi.name}
                                </h3>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openPoiDetails(poi);
                                  }}
                                  aria-label={`View details for ${poi.name}`}
                                  className="p-1.5 rounded-lg text-text-secondary hover:text-primary hover:bg-surface-2 shrink-0"
                                >
                                  <Info className="w-4 h-4" />
                                </button>
                              </div>
                              <p className="text-sm text-text-secondary line-clamp-3 leading-relaxed">
                                {poi.description || `Explore ${poi.name} in ${poi.city || selectedNode.name}.`}
                              </p>
                            </div>

                            <div className="pt-2.5 border-t border-border-subtle flex items-center justify-between text-xs">
                              <span className="text-text-muted font-medium">
                                {poi.sourceUrls?.slice(0, 2).join(' · ') || 'Verified Source'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-bold text-[13px] ${
                                  isIncluded ? 'text-primary' : 'text-text-secondary'
                                }`}
                              >
                                {isIncluded && <Check className="w-4 h-4 stroke-[2.75]" />}
                                <span>{isIncluded ? 'Included' : 'Tap to add'}</span>
                              </span>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  <Card variant="surface" padding="lg" className="text-center space-y-3">
                    <p className="text-lg font-bold text-text">
                      No attractions matched the current filter.
                    </p>
                    <p className="text-sm text-text-secondary">
                      Clear your filter or continue directly — our planning engine will automatically discover highlights around {selectedNode.name}.
                    </p>
                    <div className="flex justify-center gap-3">
                      <Button type="button" variant="outline" onClick={() => { setCategoryFilter('all'); setSubAreaFilter('all'); setPoiSearchText(''); }}>
                        Reset Filters
                      </Button>
                      <Button type="button" variant="primary" onClick={() => setStage(3)}>
                        Continue Anyway
                      </Button>
                    </div>
                  </Card>
                )
              )}

              {/* Bottom Sticky/Action Navigation for Stage 2 */}
              {!discoveringPois && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                  <Button type="button" variant="outline" size="lg" onClick={() => setStage(1)}>
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Earth Globe</span>
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    withArrow
                    onClick={() => setStage(3)}
                    className="shadow-glow-primary"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {selectedPoiIds.size > 0
                        ? `Continue with ${selectedPoiIds.size} Selected Places`
                        : 'Let Yatrio Choose Top Highlights'}
                    </span>
                  </Button>
                </div>
              )}
            </motion.div>
          )}

          {/* ================= STAGE 3: ESSENTIAL PREFERENCES -> GENERATE 3 PLANS ================= */}
          {stage === 3 && selectedNode && (
            <motion.div
              key="stage-prefs"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <Card variant="surface" padding="lg" className="max-w-4xl mx-auto space-y-6">
                <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      Quick Trip Setup • {selectedNode.name}
                    </span>
                    <h2 className="text-h2 font-display text-text">
                      Just a Few Essentials Before We Build 3 Plans
                    </h2>
                  </div>
                  <Badge variant="accent" size="md">
                    {selectedPoiIds.size || 'Auto'} Must-See Picks
                  </Badge>
                </div>

                {generationError && (
                  <div className="p-4 rounded-2xl bg-danger/10 border border-danger/30 text-danger text-sm font-semibold">
                    {generationError}
                  </div>
                )}

                {/* Days + Start Date */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="text-base font-bold text-text flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-primary" />
                      <span>How Many Days?</span>
                    </label>
                    <div className="grid grid-cols-6 gap-2">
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
                    <div className="grid grid-cols-2 gap-3 pt-1">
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
                          const diff = Math.round(
                            (new Date(e.target.value).getTime() - new Date(startDate).getTime()) / 86400000
                          ) + 1;
                          if (diff >= 1 && diff <= 14) setDurationDays(diff);
                        }}
                      />
                    </div>
                  </div>

                  {/* Travellers */}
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
                          className="w-8 h-8 rounded-lg bg-surface border border-border font-bold text-text"
                        >
                          -
                        </button>
                        <span className="w-8 text-center font-bold text-primary">{travellersCount}</span>
                        <button
                          type="button"
                          onClick={() => setTravellersCount((c) => Math.min(16, c + 1))}
                          className="w-8 h-8 rounded-lg bg-surface border border-border font-bold text-text"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Budget + Starting City */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2 border-t border-border">
                  <div className="md:col-span-8 space-y-2.5">
                    <label className="text-base font-bold text-text flex items-center gap-2">
                      <Wallet className="w-5 h-5 text-primary" />
                      <span>Approximate Comfort & Budget</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {BUDGET_TIERS.map((tier) => {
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

                {/* Optional Vibes, Pace & Starting City */}
                <div className="space-y-4 pt-2 border-t border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-bold text-text">Optional Interests & Pace</span>
                    <span className="text-xs text-text-muted">Skip or customize</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {VIBE_OPTIONS.map((v) => {
                      const VIcon = v.icon;
                      const active = selectedVibes.includes(v.id);
                      return (
                        <button
                          key={v.id}
                          type="button"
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

                <div className="pt-4 border-t border-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <Button type="button" variant="outline" size="lg" onClick={() => setStage(2)}>
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Attractions</span>
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    withArrow
                    onClick={handleGenerateThreePlans}
                    disabled={generatingPlans}
                    className="shadow-glow-primary"
                  >
                    <Sparkles className="w-5 h-5 text-[#F4D078]" />
                    <span>Generate 3 Travel Plans</span>
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Place Detail Slide-Over Panel */}
      <PlaceDetailPanel
        place={detailSeed}
        destination={selectedNode?.name}
        onClose={() => setDetailSeed(null)}
        onAddToTrip={(p) => togglePoiSelection(p.id)}
        isAddedToTrip={detailSeed ? selectedPoiIds.has(detailSeed.id) : false}
      />

      {/* Fullscreen Generation Loading Overlay */}
      <AnimatePresence>
        {generatingPlans && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg/90 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-surface border-2 border-border rounded-3xl p-8 shadow-3 text-center space-y-5"
            >
              <div className="w-16 h-16 rounded-2xl bg-primary/15 text-primary mx-auto flex items-center justify-center">
                <Globe className="w-8 h-8 animate-spin" style={{ animationDuration: '6s' }} />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-display font-bold text-text">
                  Crafting 3 Verified Plans for {selectedNode?.name}
                </h3>
                <p className="text-sm text-text-secondary">
                  Clustering attractions geographically, calculating routes, estimating budgets, and enriching details…
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
