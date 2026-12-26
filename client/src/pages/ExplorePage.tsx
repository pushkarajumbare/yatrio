import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  Search, 
  Filter, 
  LayoutGrid, 
  List, 
  Map as MapIcon, 
  X, 
  MapPin, 
  ArrowUpRight, 
  Sparkles,
  RotateCcw,
  Compass,
  Loader2,
  Check,
  Plus,
  Star,
  ExternalLink,
  BookOpen,
  Navigation,
  Globe
} from 'lucide-react';
import { INITIAL_DESTINATIONS } from '../data/mockData.js';
import { DestinationCard } from '../components/destination/DestinationCard.js';
import { LeafletMap, MapMarkerItem } from '../components/map/LeafletMap.js';
import { PlaceDetailPanel, PlaceDetailSeed, markerToDetailSeed } from '../components/map/PlaceDetailPanel.js';
import { ExploreQuickTripSection } from '../components/planner/ExploreQuickTripSection.js';
import { ItineraryDetailPage } from './ItineraryDetailPage.js';
import { useTrips } from '../context/TripContext.js';
import { buildGoogleMapsSearchUrl } from '../lib/googleMaps.js';
import { getAutocompleteSuggestions, exploreRegionalDestination, searchHotels, searchFood, RegionalExploreResponse } from '../lib/api.js';
import { Destination, HotelItem, FoodItem } from '../types/index.js';
import { 
  Button, 
  Card, 
  Chip, 
  Badge, 
  SegmentedControl,
  EmptyState 
} from '../components/ui/index.js';

export const ExplorePage: React.FC = () => {
  const { setCurrentThreePlans, setCurrentItinerary } = useTrips();
  const autocompleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autocompleteRequest = useRef<AbortController | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get('q') || '';
  const initialTag = searchParams.get('tag') || 'all';

  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [suggestions, setSuggestions] = useState<Array<{ name: string; formatted: string; lat: number; lng: number }>>([]);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedTier, setSelectedTier] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>(initialTag);
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'map'>('grid');

  // Regional 100 km Discovery State
  const [exploreRadiusKm, setExploreRadiusKm] = useState<number>(100);
  const [regionalData, setRegionalData] = useState<RegionalExploreResponse | null>(null);
  const [isLoadingRegional, setIsLoadingRegional] = useState<boolean>(false);
  const [regionalSpotQuery, setRegionalSpotQuery] = useState<string>('');
  const [regionalCategory, setRegionalCategory] = useState<string>('all');
  const [regionalClusterFilter, setRegionalClusterFilter] = useState<string>('all');
  const [strictRadiusMode, setStrictRadiusMode] = useState<boolean>(false);
  const [regionalVerifiedOnly, setRegionalVerifiedOnly] = useState<boolean>(false);
  const [regionalSort, setRegionalSort] = useState<'relevance' | 'distance' | 'category'>('relevance');
  const [selectedSuggestion, setSelectedSuggestion] = useState<{ name: string; lat: number; lng: number } | null>(null);
  const [selectedTripSpots, setSelectedTripSpots] = useState<string[]>([]);
  const [mustVisitSpots, setMustVisitSpots] = useState<string[]>([]);
  const [detailPlace, setDetailPlace] = useState<PlaceDetailSeed | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [hoveredMarkerId, setHoveredMarkerId] = useState<string | null>(null);
  const [includeStayFood, setIncludeStayFood] = useState<boolean>(false);
  const [regionalHotels, setRegionalHotels] = useState<HotelItem[]>([]);
  const [regionalFoods, setRegionalFoods] = useState<FoodItem[]>([]);
  const [showInlineQuickSetup, setShowInlineQuickSetup] = useState<boolean>(false);
  const [exploreResultView, setExploreResultView] = useState<boolean>(false);
  const mapViewRef = useRef<HTMLDivElement>(null);
  const discoverySectionRef = useRef<HTMLDivElement>(null);
  const quickSetupRef = useRef<HTMLDivElement>(null);

  // Dynamic destination list seeded with curated destinations
  const [allDestinations] = useState<Destination[]>(INITIAL_DESTINATIONS);

  const regions = ['North', 'South', 'East', 'West'];
  const tiers = ['budget', 'moderate', 'luxury'];
  const tags = ['Maharashtra', 'Hill Station', 'Heritage', 'Spiritual', 'Nature', 'Beach', 'Adventure', 'International', 'Culture', 'Budget-Friendly'];

  // Handle autocomplete input
  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    setSelectedSuggestion(null);
    setStrictRadiusMode(false);
    setRegionalClusterFilter('all');
    autocompleteRequest.current?.abort();
    if (autocompleteTimer.current) clearTimeout(autocompleteTimer.current);
    if (val.trim().length >= 3) {
      setIsSearching(true);
      autocompleteTimer.current = setTimeout(async () => {
        const controller = new AbortController();
        autocompleteRequest.current = controller;
        try {
          const results = await getAutocompleteSuggestions(val, controller.signal);
          if (!controller.signal.aborted) { setSuggestions(results); setShowSuggestions(true); }
        } catch {
          if (!controller.signal.aborted) setSuggestions([]);
        } finally {
          if (!controller.signal.aborted) setIsSearching(false);
        }
      }, 300);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
      setIsSearching(false);
    }
  };

  // Handle selecting an autocomplete destination
  const handleSelectSuggestion = (s: { name: string; formatted: string; lat: number; lng: number }) => {
    setSearchTerm(s.name);
    setSelectedSuggestion({ name: s.name, lat: s.lat, lng: s.lng });
    setStrictRadiusMode(false);
    setRegionalClusterFilter('all');
    setShowSuggestions(false);
    setSelectedRegion('all');
    setSelectedTier('all');
    setSelectedTag('all');
  };

  // Filtered destinations (prioritize exact / prefix name matches and avoid accidental substring hits inside descriptions like "Agra" -> "fragrant")
  const filtered = useMemo(() => {
    const qRaw = searchTerm.trim();
    const q = qRaw.toLowerCase();
    const wordRegex = q ? new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i') : null;

    const list = allDestinations.filter(dest => {
      const matchesSearch = !q ||
        dest.name.toLowerCase().includes(q) ||
        dest.state.toLowerCase().includes(q) ||
        (wordRegex ? wordRegex.test(dest.description) : false) ||
        dest.tags.some(t => t.toLowerCase().includes(q));

      const matchesRegion = selectedRegion === 'all' || dest.region.toLowerCase() === selectedRegion.toLowerCase();
      const matchesTier = selectedTier === 'all' || dest.budgetTier === selectedTier;
      const matchesTag = selectedTag === 'all' || dest.tags.some(t => t.toLowerCase() === selectedTag.toLowerCase());

      return matchesSearch && matchesRegion && matchesTier && matchesTag;
    });

    if (!q) return list;
    const rank = (d: Destination) => {
      const nameLow = d.name.toLowerCase();
      if (nameLow === q) return 0;
      if (nameLow.startsWith(q)) return 1;
      if (nameLow.includes(q)) return 2;
      if (d.state.toLowerCase().includes(q)) return 3;
      return 4;
    };
    return [...list].sort((a, b) => rank(a) - rank(b));
  }, [searchTerm, selectedRegion, selectedTier, selectedTag, allDestinations]);

  // Fetch full regional attractions (default 100 km) whenever a destination is actively focused
  const focusedDestinationName = useMemo(() => {
    if (selectedSuggestion) return selectedSuggestion.name;
    const q = searchTerm.trim();
    if (q.length < 2) return '';
    const qLow = q.toLowerCase();
    const exactOrPrefixName = allDestinations.find(
      d => d.name.toLowerCase() === qLow || d.name.toLowerCase().startsWith(qLow)
    );
    return exactOrPrefixName ? exactOrPrefixName.name : q;
  }, [searchTerm, allDestinations, selectedSuggestion]);

  const focusedCoords = useMemo(() => {
    if (selectedSuggestion) {
      return { lat: selectedSuggestion.lat, lng: selectedSuggestion.lng };
    }
    const qLow = searchTerm.trim().toLowerCase();
    if (qLow.length < 2) return undefined;
    const exactOrPrefixName = allDestinations.find(
      d => d.name.toLowerCase() === qLow || d.name.toLowerCase().startsWith(qLow)
    );
    return exactOrPrefixName?.coordinates;
  }, [allDestinations, searchTerm, selectedSuggestion]);

  useEffect(() => {
    if (!focusedDestinationName) {
      setRegionalData(null);
      return;
    }
    setRegionalClusterFilter('all');
    let cancelled = false;
    setIsLoadingRegional(true);
    const timer = setTimeout(() => {
      exploreRegionalDestination(
        focusedDestinationName,
        exploreRadiusKm,
        focusedCoords?.lat,
        focusedCoords?.lng,
        strictRadiusMode
      )
        .then((res) => {
          if (!cancelled && res) setRegionalData(res);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsLoadingRegional(false);
        });
    }, 320);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [focusedDestinationName, exploreRadiusKm, focusedCoords?.lat, focusedCoords?.lng, strictRadiusMode]);

  // Optional Hotels & Food map layer loader when user toggles Stays & Food on Explore Map
  useEffect(() => {
    if (!includeStayFood || !regionalData?.destination?.coordinates) {
      return;
    }
    let cancelled = false;
    const { name, coordinates } = regionalData.destination;
    Promise.all([
      searchHotels({ destination: name, lat: coordinates.lat, lng: coordinates.lng, radiusKm: 15 }).catch(() => null),
      searchFood({ destination: name, lat: coordinates.lat, lng: coordinates.lng, radiusKm: 10 }).catch(() => null),
    ]).then(([hRes, fRes]) => {
      if (cancelled) return;
      if (hRes?.hotels) setRegionalHotels(hRes.hotels.slice(0, 15));
      if (fRes?.places) setRegionalFoods(fRes.places.slice(0, 15));
    });
    return () => { cancelled = true; };
  }, [includeStayFood, regionalData?.destination?.name]);

  // Compute map center and markers dynamically (includes regional discovered POIs with NO fake route line)
  const { mapCenter, mapZoom, mapMarkers } = useMemo(() => {
    if (regionalData && regionalData.pois.length > 0 && searchTerm.trim().length >= 2) {
      const center = regionalData.destination.coordinates;
      const stayFoodMarkers: MapMarkerItem[] = includeStayFood
        ? [
            ...regionalHotels.map((h) => ({
              id: `hotel-${h.id}`,
              title: h.name,
              category: h.propertyType || 'hotel',
              lat: h.coordinates.lat,
              lng: h.coordinates.lng,
              address: h.address,
              city: regionalData.destination.name,
              description: h.description || h.address,
              cost: h.estimatedNightlyRate?.amount,
              image: h.image,
              wikipediaUrl: h.wikipediaUrl,
              markerKind: 'hotel' as const,
              isSecondaryLayer: true,
              googleMapsUrl: buildGoogleMapsSearchUrl({ name: h.name, address: h.address, lat: h.coordinates.lat, lng: h.coordinates.lng }) || undefined,
            })),
            ...regionalFoods.map((f) => ({
              id: `food-${f.id}`,
              title: f.name,
              category: f.category.replace('_', ' '),
              lat: f.coordinates.lat,
              lng: f.coordinates.lng,
              address: f.address,
              city: regionalData.destination.name,
              description: `${f.cuisines.slice(0, 2).join(', ')} • ${f.address}`,
              cost: f.estimatedMealCost?.amount,
              image: f.image,
              markerKind: (f.category === 'cafe' ? 'cafe' : 'restaurant') as 'cafe' | 'restaurant',
              isSecondaryLayer: true,
              googleMapsUrl: buildGoogleMapsSearchUrl({ name: f.name, address: f.address, lat: f.coordinates.lat, lng: f.coordinates.lng }) || undefined,
            })),
          ]
        : [];

      const markers: MapMarkerItem[] = [
        {
          id: 'hub-center',
          title: `${regionalData.destination.name} Hub`,
          category: 'Hub',
          lat: center.lat,
          lng: center.lng,
          city: regionalData.destination.name,
          state: regionalData.destination.state,
          country: regionalData.destination.country,
          description: `Discovery radius: ${regionalData.radiusKm} km`,
          markerKind: 'scheduled'
        },
        ...regionalData.pois.map((p) => ({
          id: p.id,
          title: p.name,
          category: p.category,
          lat: p.coordinates.lat,
          lng: p.coordinates.lng,
          description: p.description,
          whyVisit: p.whyVisit,
          address: p.address,
          city: p.city || regionalData.destination.name,
          district: p.district,
          state: p.state || regionalData.destination.state,
          country: p.country || regionalData.destination.country,
          wikipediaUrl: p.wikipediaUrl,
          wikidataId: p.wikidataId,
          officialWebsite: p.officialWebsite,
          googleMapsUrl: p.googleMapsUrl || buildGoogleMapsSearchUrl({ name: p.name, address: p.address, city: p.city || regionalData.destination.name, state: p.state, lat: p.coordinates.lat, lng: p.coordinates.lng }) || undefined,
          googleDirectionsUrl: p.googleDirectionsUrl,
          accessibility: p.accessibility,
          openingHours: p.openingHours,
          openingHoursVerified: p.openingHoursVerified,
          entryFeeUnknown: p.entryFeeUnknown,
          cost: p.entryFeeINR,
          distanceKm: p.distanceFromHubKm,
          verificationStatus: p.verificationStatus,
          visitDuration: p.estimatedDurationMinutes ? `${Math.max(45, p.estimatedDurationMinutes)} mins` : undefined,
          tips: Array.isArray(p.tips) ? p.tips : p.tips ? [p.tips] : undefined,
          sourceUrls: p.sourceUrls,
          image: p.image,
          imageAttribution: p.imageAttribution,
          isMustSee: mustVisitSpots.includes(p.name),
          markerKind: selectedTripSpots.includes(p.name) ? ('user_added' as const) : ('unscheduled' as const)
        })),
        ...stayFoodMarkers,
      ];
      return {
        mapCenter: [center.lat, center.lng] as [number, number],
        mapZoom: exploreRadiusKm <= 25 ? 12 : 10,
        mapMarkers: markers
      };
    }

    // If exactly 1 destination matches or is searched, zoom to its coordinates and show its attractions!
    if (filtered.length === 1) {
      const target = filtered[0];
      const markers: MapMarkerItem[] = [
        {
          id: target.id,
          title: target.name,
          category: 'Hub',
          lat: target.coordinates.lat,
          lng: target.coordinates.lng,
          city: target.name,
          state: target.state,
          description: target.description,
          cost: target.estimatedCostPerDay.budget
        },
        ...target.attractions.map((a, i) => ({
          id: a.id,
          title: a.name,
          category: a.category,
          lat: a.coordinates.lat,
          lng: a.coordinates.lng,
          orderNumber: i + 1,
          description: a.description,
          city: target.name,
          state: target.state,
          image: a.image,
          visitDuration: a.estimatedDuration,
          openingHours: a.openingHours,
          openingHoursVerified: a.openingHoursVerified,
          entryFeeUnknown: a.entryFeeUnknown,
          isMustSee: a.isMustSee,
          googleMapsUrl: buildGoogleMapsSearchUrl({ name: a.name, city: target.name, state: target.state, lat: a.coordinates.lat, lng: a.coordinates.lng }) || undefined,
        }))
      ];
      return {
        mapCenter: [target.coordinates.lat, target.coordinates.lng] as [number, number],
        mapZoom: 12,
        mapMarkers: markers
      };
    }

    // Default overview center showing all visible destinations
    const markers: MapMarkerItem[] = filtered.map(d => ({
      id: d.id,
      title: `${d.name}, ${d.state}`,
      category: d.region,
      lat: d.coordinates.lat,
      lng: d.coordinates.lng,
      description: d.description,
      image: d.heroImage,
      city: d.name,
      state: d.state,
      cost: d.estimatedCostPerDay.budget,
      googleMapsUrl: buildGoogleMapsSearchUrl({ name: d.name, state: d.state, lat: d.coordinates.lat, lng: d.coordinates.lng }) || undefined,
    }));

    return {
      mapCenter: [22.5937, 78.9629] as [number, number],
      mapZoom: 5,
      mapMarkers: markers
    };
  }, [filtered, regionalData, searchTerm, exploreRadiusKm, selectedTripSpots, mustVisitSpots, includeStayFood, regionalHotels, regionalFoods]);

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedSuggestion(null);
    setSelectedRegion('all');
    setSelectedTier('all');
    setSelectedTag('all');
    setSearchParams({});
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Spacious Photographic Header Band */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3.5">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[13px] font-bold uppercase tracking-wider text-[#F4D078]">
              <Compass className="w-4 h-4" />
              <span>Destination Explorer & Interactive Maps</span>
            </span>
            <h1 className="text-h1 font-display text-white tracking-tight">
              Discover Places Across India & Worldwide
            </h1>
            <p className="text-base sm:text-[18px] text-white/90 max-w-2xl leading-relaxed">
              Browse hill stations, sacred ghats, sunlit beaches, and international cities — explore guides, check weather, and launch personalized itineraries.
            </p>
          </div>
          <Link to="/explore-plan" className="shrink-0">
            <Button variant="accent" size="lg" withArrow className="rounded-2xl bg-[#C4542A] hover:bg-[#A6411D] text-white border-0 shadow-2">
              <Globe className="w-5 h-5 text-[#F4D078]" />
              <span>Open 3D Earth Explorer</span>
            </Button>
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Search & Filter Control Bar */}
        <div className="bg-surface rounded-3xl p-5 sm:p-6 border border-border shadow-2 space-y-4">
          {/* Search Input & View Mode Toggles */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="relative w-full sm:max-w-lg">
              <Search className="w-5 h-5 text-primary absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search destination (e.g. Matheran, Varanasi, Goa, Paris)..."
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
                onFocus={() => { if (suggestions.length > 0 && searchTerm.trim().length >= 3) setShowSuggestions(true); }}
                onKeyDown={(e) => { if (e.key === 'Escape') setShowSuggestions(false); }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                className="w-full h-12 pl-12 pr-10 rounded-2xl border-2 border-border bg-surface dark:bg-surface-2 text-[16px] font-medium text-text placeholder:text-text-3 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/20"
              />
            {isSearching && (
              <Loader2 className="w-4 h-4 text-primary animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
            )}
            {searchTerm && !isSearching && (
              <button 
                onClick={() => { setSearchTerm(''); setSuggestions([]); }} 
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text transition-colors p-1"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Live Autocomplete Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1.5 bg-surface dark:bg-surface-3 rounded-2xl border-2 border-border shadow-3 z-50 max-h-64 overflow-y-auto divide-y divide-border-subtle p-1">
                {suggestions.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="w-full text-left p-3.5 rounded-xl hover:bg-surface-2 transition-colors flex items-center space-x-3"
                  >
                    <MapPin className="w-4 h-4 text-primary shrink-0" />
                    <div className="truncate">
                      <strong className="block text-[15px] font-bold text-text">
                        {s.name}
                      </strong>
                      <span className="block text-[13.5px] text-text-secondary truncate">
                        {s.formatted}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* View Mode Toggle */}
          <SegmentedControl
            options={[
              { value: 'grid', label: 'Grid', icon: <LayoutGrid className="w-4 h-4" /> },
              { value: 'list', label: 'List', icon: <List className="w-4 h-4" /> },
              { value: 'map', label: 'Map', icon: <MapIcon className="w-4 h-4" /> },
            ]}
            value={viewMode}
            onChange={(val) => setViewMode(val as 'grid' | 'list' | 'map')}
            size="md"
            layoutId="exploreViewMode"
          />

        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border text-sm">
          <span className="font-bold text-text-muted flex items-center space-x-1.5 mr-1">
            <Filter className="w-4 h-4 text-primary" />
            <span>Filters:</span>
          </span>

          {/* Region */}
          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="h-10 px-3.5 py-2 rounded-xl border-2 border-border bg-surface dark:bg-surface-2 text-[15px] text-text font-semibold focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
          >
            <option value="all">All Regions</option>
            {regions.map(r => (
              <option key={r} value={r}>{r} India</option>
            ))}
          </select>

          {/* Tier */}
          <select
            value={selectedTier}
            onChange={(e) => setSelectedTier(e.target.value)}
            className="h-10 px-3.5 py-2 rounded-xl border-2 border-border bg-surface dark:bg-surface-2 text-[15px] text-text font-semibold focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
          >
            <option value="all">All Budget Tiers</option>
            {tiers.map(t => (
              <option key={t} value={t} className="capitalize">{t} Tier</option>
            ))}
          </select>

          {/* Tag Chips */}
          {tags.map(tag => (
            <Chip
              key={tag}
              label={tag}
              selected={selectedTag.toLowerCase() === tag.toLowerCase()}
              onToggle={() => setSelectedTag(selectedTag.toLowerCase() === tag.toLowerCase() ? 'all' : tag)}
            />
          ))}

          {/* Reset button if any filter active */}
          {(searchTerm || selectedRegion !== 'all' || selectedTier !== 'all' || selectedTag !== 'all') && (
            <button
              onClick={resetFilters}
              className="ml-auto text-sm text-text-muted hover:text-danger flex items-center space-x-1.5 font-bold transition-colors px-3 py-1.5 rounded-xl hover:bg-danger/10"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          )}

        </div>

        {/* Country & Destination Quick Discovery Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle text-xs">
          <span className="font-bold uppercase tracking-wider text-text-muted mr-1 flex items-center gap-1">
            <Globe className="w-3.5 h-3.5 text-primary" />
            <span>Quick Discover:</span>
          </span>
          {[
            { name: 'India', lat: 21.1458, lng: 79.0882 },
            { name: 'Matheran', lat: 18.9902, lng: 73.27 },
            { name: 'Varanasi', lat: 25.3176, lng: 82.9739 },
            { name: 'Pune', lat: 18.5204, lng: 73.8567 },
            { name: 'Goa', lat: 15.2993, lng: 74.124 },
            { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
            { name: 'Manali', lat: 32.2432, lng: 77.1892 },
            { name: 'France', lat: 46.6034, lng: 2.2137 },
            { name: 'Japan', lat: 36.2048, lng: 138.2529 },
          ].map((item) => {
            const active = focusedDestinationName.toLowerCase() === item.name.toLowerCase();
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => {
                  setSearchTerm(item.name);
                  setSelectedSuggestion({ name: item.name, lat: item.lat, lng: item.lng });
                  setExploreResultView(false);
                }}
                className={`px-3 py-1 rounded-full font-bold border transition-colors ${
                  active
                    ? 'bg-primary text-on-primary border-primary shadow-1'
                    : 'bg-surface-2 hover:bg-primary/10 text-text-secondary hover:text-primary border-border'
                }`}
              >
                {item.name}
              </button>
            );
          })}
        </div>

      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-sm sm:text-[15px] text-text-secondary">
        <span>
          Showing <strong>{filtered.length}</strong> {filtered.length === 1 ? 'destination' : 'destinations'}
          {filtered.length === 1 && <span className="ml-2 font-bold text-primary">({filtered[0].name} selected)</span>}
        </span>
        {viewMode === 'map' && <span>Map centers dynamically on searched destination</span>}
      </div>

      {/* Regional ~100 km Discovery Hub (shown whenever a destination is searched) */}
      {searchTerm.trim().length >= 2 && (
        <div ref={discoverySectionRef}>
        <Card variant="surface" padding="lg" className="border-primary/25 shadow-elevation-md space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-4">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <Compass className="w-4 h-4" />
                <span>
                  {regionalData?.isBroadRegion && !strictRadiusMode
                    ? `Regional Circuit & Multi-Hub Discovery (${regionalData.report?.effectiveRadiusKm || exploreRadiusKm} km)`
                    : `Regional Attraction Discovery (${exploreRadiusKm} km Radius)`}
                </span>
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold font-display text-text">
                {regionalData?.destination.name || focusedDestinationName}
                {regionalData?.destination.state &&
                regionalData.destination.state.toLowerCase() !== (regionalData.destination.name || '').toLowerCase()
                  ? `, ${regionalData.destination.state}`
                  : ''}
              </h2>
              {regionalData?.report && (
                <p className="text-xs sm:text-sm text-text-secondary">
                  <strong>{regionalData.pois.length}</strong> unique attractions within{' '}
                  {regionalData.report.effectiveRadiusKm || exploreRadiusKm} km •{' '}
                  <span className="text-primary font-semibold">{regionalData.report.verifiedCount} verified</span> •{' '}
                  <span>{regionalData.report.partiallyVerifiedCount} partially verified</span>
                  {regionalData.subAreasCovered && regionalData.subAreasCovered.length > 0 && (
                    <span className="ml-2 text-text">
                      • Hubs: {regionalData.subAreasCovered.slice(0, 6).join(', ')}
                    </span>
                  )}
                  {selectedTripSpots.length > 0 && (
                    <span className="ml-2 font-bold text-[#FF914D]">
                      • {selectedTripSpots.length} added to your trip
                    </span>
                  )}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  setViewMode('map');
                  setTimeout(() => mapViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
                }}
                className="rounded-2xl"
              >
                <MapIcon className="w-4 h-4 text-primary" />
                <span>Explore on Interactive Map</span>
              </Button>
              {regionalData && regionalData.pois.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTripSpots(regionalData.pois.map((p) => p.name))}
                    className="px-3.5 py-2 rounded-xl border-2 border-primary/30 bg-surface hover:bg-primary/10 text-xs sm:text-sm font-bold text-primary transition-colors"
                  >
                    Select All ({regionalData.pois.length})
                  </button>
                  {selectedTripSpots.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTripSpots([])}
                      className="px-3 py-2 rounded-xl border border-border bg-surface hover:bg-surface-2 text-xs sm:text-sm font-semibold text-text-secondary transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => {
                  setExploreResultView(false);
                  setShowInlineQuickSetup(true);
                  setTimeout(() => {
                    quickSetupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className="rounded-2xl bg-gradient-to-r from-[#15966A] to-[#20B8A5] text-white border-0 shadow-1"
              >
                <span>
                  {selectedTripSpots.length > 0
                    ? `Make Plan with ${selectedTripSpots.length} Selected`
                    : 'Make Plan on This'}
                </span>
                <ArrowUpRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Radius & Exploration Controls */}
          <div className="space-y-3.5 bg-surface-2/80 p-4 sm:p-5 rounded-2xl border border-border-subtle">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-text mr-1">Radius:</span>
                {regionalData?.isBroadRegion && (
                  <button
                    type="button"
                    onClick={() => setStrictRadiusMode(false)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-bold border-2 transition-all ${
                      !strictRadiusMode
                        ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                        : 'bg-surface text-text-secondary border-border hover:border-border-strong hover:text-text'
                    }`}
                  >
                    Whole Region ({regionalData.report?.effectiveRadiusKm || 450} km)
                  </button>
                )}
                {[10, 25, 50, 75, 100].map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => {
                      setStrictRadiusMode(true);
                      setExploreRadiusKm(km);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-sm font-bold border-2 transition-all ${
                      exploreRadiusKm === km && (!regionalData?.isBroadRegion || strictRadiusMode)
                        ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                        : 'bg-surface text-text-secondary border-border hover:border-border-strong hover:text-text'
                    }`}
                  >
                    Within {km} km
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className={`inline-flex items-center gap-2 text-sm font-semibold cursor-pointer px-3.5 py-2 rounded-xl border-2 transition-all ${
                  regionalVerifiedOnly
                    ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                    : 'bg-surface text-text border-border hover:border-border-strong'
                }`}>
                  <input
                    type="checkbox"
                    checked={regionalVerifiedOnly}
                    onChange={(e) => setRegionalVerifiedOnly(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  <span>Verified Only</span>
                </label>

                <select
                  aria-label="Sort discovered attractions"
                  value={regionalSort}
                  onChange={(e) => setRegionalSort(e.target.value as 'relevance' | 'distance' | 'category')}
                  className="px-3.5 py-2 rounded-xl border-2 border-border bg-surface text-sm font-bold text-text cursor-pointer"
                >
                  <option value="relevance">Sort: Relevance</option>
                  <option value="distance">Sort: Nearest</option>
                  <option value="category">Sort: Category</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={regionalSpotQuery}
                onChange={(e) => setRegionalSpotQuery(e.target.value)}
                placeholder="Filter attractions by name, fort, lake, temple, village..."
                className="flex-1 px-4 py-2.5 rounded-xl border-2 border-border bg-surface text-base text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <div className="flex flex-wrap gap-2">
                {['all', 'nature', 'heritage', 'spiritual', 'adventure', 'viewpoint', 'waterfall', 'lake', 'beach'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setRegionalCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-sm font-semibold capitalize border-2 transition-all ${
                      regionalCategory === cat
                        ? 'bg-accent text-on-accent border-accent font-bold shadow-glow-accent'
                        : 'bg-surface text-text-secondary border-border hover:border-border-strong hover:text-text'
                    }`}
                  >
                    {cat === 'all' ? 'All' : cat}
                  </button>
                ))}
              </div>
            </div>

            {regionalData?.regionalClusters && regionalData.regionalClusters.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border-subtle">
                <span className="text-xs font-bold text-text-secondary mr-1">Area / Hub:</span>
                <button
                  type="button"
                  onClick={() => setRegionalClusterFilter('all')}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                    regionalClusterFilter === 'all'
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-text-secondary border-border hover:text-text'
                  }`}
                >
                  All Areas ({regionalData.pois.length})
                </button>
                {regionalData.regionalClusters.slice(0, 12).map((cluster) => (
                  <button
                    key={cluster.name}
                    type="button"
                    onClick={() => setRegionalClusterFilter(cluster.name)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                      regionalClusterFilter.toLowerCase() === cluster.name.toLowerCase()
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface text-text-secondary border-border hover:text-text'
                    }`}
                  >
                    {cluster.name} ({cluster.count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {isLoadingRegional ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-primary mx-auto" />
              <p className="text-sm text-text-secondary">
                Discovering attractions within {exploreRadiusKm} km & matching photographs...
              </p>
            </div>
          ) : regionalData && regionalData.pois.length > 0 ? (() => {
            const CATEGORY_SYNONYMS: Record<string, RegExp> = {
              heritage: /\b(heritage|historic|fort|palace|mahal|museum|monument|caves?|haveli|tomb|memorial|stupa|ruins|castle)\b/i,
              spiritual: /\b(spiritual|temple|mandir|ghat|church|basilica|cathedral|mosque|shrine|monastery|stupa|ashram|gurudwara)\b/i,
              nature: /\b(nature|natural|garden|park|sanctuary|reserve|valley|forest|lake|waterfall|botanical|hill)\b/i,
              adventure: /\b(adventure|trek|peak|gondola|glacier|pass|safari|rafting|trail|ridge|climb)\b/i,
              viewpoint: /\b(viewpoint|sunset|sunrise|panorama|overlook|point|watchtower|bridge)\b/i,
              waterfall: /\b(waterfall|falls|cascade|dudhsagar)\b/i,
              lake: /\b(lake|sagar|tal|talao|backwater|lagoon|river|dam|reservoir)\b/i,
              beach: /\b(beach|coast|cove|seafront|bay|island|marine drive)\b/i,
            };

            const visiblePois = regionalData.pois
              .filter((p) => {
                if (regionalVerifiedOnly && p.verificationStatus !== 'verified') return false;
                if (regionalClusterFilter !== 'all') {
                  const areaText = `${p.city || ''} ${p.address || ''}`.toLowerCase();
                  if (!areaText.includes(regionalClusterFilter.toLowerCase())) return false;
                }
                const text = `${p.name} ${p.category} ${p.description} ${p.city || ''}`.toLowerCase();
                if (regionalSpotQuery.trim() && !text.includes(regionalSpotQuery.toLowerCase())) return false;
                if (regionalCategory !== 'all') {
                  const rx = CATEGORY_SYNONYMS[regionalCategory];
                  const matchesSynonym = rx ? rx.test(text) : text.includes(regionalCategory);
                  if (!matchesSynonym) return false;
                }
                return true;
              })
              .sort((a, b) => {
                if (regionalSort === 'distance') return (a.distanceFromHubKm ?? 999) - (b.distanceFromHubKm ?? 999);
                if (regionalSort === 'category') return (a.category || '').localeCompare(b.category || '');
                return b.weightedScore - a.weightedScore;
              });

            const effectiveMaxKm = regionalData.report?.effectiveRadiusKm || exploreRadiusKm;
            const groups = regionalData.isBroadRegion && !strictRadiusMode
              ? [
                  { title: 'Central Hub Attractions (Within 35 km)', items: visiblePois.filter((p) => (p.distanceFromHubKm ?? 0) <= 35) },
                  { title: 'Surrounding Regional Hubs (35–160 km)', items: visiblePois.filter((p) => (p.distanceFromHubKm ?? 0) > 35 && (p.distanceFromHubKm ?? 0) <= 160) },
                  { title: `Extended Regional Circuit (160–${effectiveMaxKm} km)`, items: visiblePois.filter((p) => (p.distanceFromHubKm ?? 0) > 160) }
                ].filter((g) => g.items.length > 0)
              : [
                  { title: 'Main Destination (Within 10 km)', items: visiblePois.filter((p) => (p.distanceFromHubKm ?? 0) <= 10) },
                  { title: 'Nearby Attractions & Towns (10–35 km)', items: visiblePois.filter((p) => (p.distanceFromHubKm ?? 0) > 10 && (p.distanceFromHubKm ?? 0) <= 35) },
                  { title: `Regional Highlights (35–${exploreRadiusKm} km)`, items: visiblePois.filter((p) => (p.distanceFromHubKm ?? 0) > 35) }
                ].filter((g) => g.items.length > 0);

            if (groups.length === 0) {
              return (
                <p className="py-6 text-center text-sm text-text-secondary">
                  No attractions match the active filters. Try clearing your filter or increasing the radius.
                </p>
              );
            }

            return (
              <div className="space-y-6">
                {groups.map((grp) => (
                  <div key={grp.title} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <h3 className="text-base sm:text-lg font-bold font-display text-text">{grp.title}</h3>
                      <Badge variant="primary" size="sm">{grp.items.length} Places</Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {grp.items.map((spot) => {
                        const isAdded = selectedTripSpots.includes(spot.name);
                        const isMust = mustVisitSpots.includes(spot.name);
                        const uploadYear = spot.imageAttribution?.uploadedAt?.slice(0, 4);

                        const spotGUrl = spot.googleMapsUrl || buildGoogleMapsSearchUrl({
                          name: spot.name,
                          address: spot.address,
                          city: spot.city || regionalData.destination.name,
                          state: spot.state || regionalData.destination.state,
                          lat: spot.coordinates.lat,
                          lng: spot.coordinates.lng,
                        });
                        const spotSeed: PlaceDetailSeed = {
                          id: spot.id,
                          name: spot.name,
                          category: spot.category,
                          description: spot.description,
                          whyVisit: spot.whyVisit,
                          lat: spot.coordinates.lat,
                          lng: spot.coordinates.lng,
                          address: spot.address,
                          city: spot.city || regionalData.destination.name,
                          district: spot.district,
                          state: spot.state || regionalData.destination.state,
                          country: spot.country || regionalData.destination.country,
                          wikipediaUrl: spot.wikipediaUrl,
                          wikidataId: spot.wikidataId,
                          officialWebsite: spot.officialWebsite,
                          openingHours: spot.openingHours,
                          openingHoursVerified: spot.openingHoursVerified,
                          entryFeeINR: spot.entryFeeINR,
                          entryFeeUnknown: spot.entryFeeUnknown,
                          accessibility: spot.accessibility,
                          visitDuration: `${Math.max(45, spot.estimatedDurationMinutes)} mins`,
                          tips: Array.isArray(spot.tips) ? spot.tips : spot.tips ? [spot.tips] : undefined,
                          sourceUrls: spot.sourceUrls,
                          distanceKm: spot.distanceFromHubKm,
                          verificationStatus: spot.verificationStatus,
                          image: spot.image,
                          imageAttribution: spot.imageAttribution,
                        };

                        return (
                          <div
                            key={spot.id}
                            onMouseEnter={() => setHoveredMarkerId(spot.id)}
                            onMouseLeave={() => setHoveredMarkerId(null)}
                            className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-all ${
                              selectedMarkerId === spot.id
                                ? 'bg-primary/10 border-[#E85D22] ring-2 ring-[#E85D22]/40'
                                : isAdded
                                ? 'bg-primary/5 border-primary ring-2 ring-primary/25'
                                : 'bg-surface-2/60 border-border hover:border-primary/40'
                            }`}
                          >
                            <div>
                              <div
                                onClick={() => setDetailPlace(spotSeed)}
                                className="h-36 w-full bg-surface-2 relative overflow-hidden flex items-center justify-center cursor-pointer"
                              >
                                {spot.image ? (
                                  <img
                                    src={spot.image}
                                    alt={spot.name}
                                    loading="lazy"
                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="flex flex-col items-center gap-1 text-text-muted">
                                    <MapPin className="w-6 h-6 text-primary/50" />
                                    <span className="text-[11px] capitalize">{spot.category || 'Attraction'}</span>
                                  </div>
                                )}
                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[11px] font-bold">
                                  {spot.distanceFromHubKm ?? 0} km
                                </span>
                                <span
                                  className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold text-white ${
                                    spot.verificationStatus === 'verified' ? 'bg-[#0F8E63]' : 'bg-[#E85D22]'
                                  }`}
                                >
                                  {spot.verificationStatus === 'verified' ? 'Verified' : 'Partial Verify'}
                                </span>
                                {spot.imageAttribution?.sourcePageUrl && (
                                  <a
                                    href={spot.imageAttribution.sourcePageUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title={spot.imageAttribution.attributionText}
                                    className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] hover:underline max-w-[85%] truncate"
                                  >
                                    {spot.imageAttribution.author || 'Attribution'}
                                    {uploadYear ? ` • ${uploadYear}` : ''} ({spot.imageAttribution.licenseName || 'CC'})
                                  </a>
                                )}
                              </div>

                              <div className="p-4 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setDetailPlace(spotSeed)}
                                    className="text-left font-bold font-display text-lg text-text hover:text-primary leading-snug"
                                  >
                                    {spot.name}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMustVisitSpots((prev) =>
                                        prev.includes(spot.name)
                                          ? prev.filter((n) => n !== spot.name)
                                          : [...prev, spot.name]
                                      )
                                    }
                                    title="Mark Must Visit"
                                    className={`p-1.5 rounded-lg border-2 shrink-0 transition-all ${
                                      isMust ? 'bg-accent border-accent text-on-accent shadow-1' : 'border-border text-text-muted hover:text-text'
                                    }`}
                                  >
                                    <Star className={`w-4 h-4 ${isMust ? 'fill-current' : ''}`} />
                                  </button>
                                </div>
                                <p className="text-[15px] text-text-secondary line-clamp-2 leading-relaxed">
                                  {spot.description}
                                </p>
                                <p className="text-[13px] text-text-muted">
                                  {spot.rankReason} • ~{Math.max(45, spot.estimatedDurationMinutes)}m visit
                                </p>
                              </div>
                            </div>

                            <div className="px-4 pb-3.5 pt-2.5 border-t border-border-subtle space-y-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setDetailPlace(spotSeed)}
                                  className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-2 border border-border text-[13.5px] font-bold text-text inline-flex items-center gap-1.5"
                                >
                                  <BookOpen className="w-3.5 h-3.5 text-primary" />
                                  <span>Details</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMarkerId(spot.id);
                                    setViewMode('map');
                                    setTimeout(() => mapViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-2 border border-border text-[13.5px] font-bold text-text inline-flex items-center gap-1.5"
                                >
                                  <Navigation className="w-3.5 h-3.5 text-primary" />
                                  <span>On Map</span>
                                </button>
                                {spotGUrl && (
                                  <a
                                    href={spotGUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-2 border border-border text-[13.5px] font-bold text-info inline-flex items-center gap-1.5"
                                    title="Open in Google Maps"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Maps</span>
                                  </a>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedTripSpots((prev) =>
                                    prev.includes(spot.name)
                                      ? prev.filter((n) => n !== spot.name)
                                      : [...prev, spot.name]
                                  )
                                }
                                className={`w-full py-2 px-4 rounded-xl text-[14.5px] font-bold flex items-center justify-center gap-2 border-2 transition-all ${
                                  isAdded
                                    ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                                    : 'bg-primary/10 border-primary/25 hover:bg-primary hover:border-primary hover:text-on-primary text-primary'
                                }`}
                              >
                                {isAdded ? <Check className="w-4 h-4 stroke-[2.75]" /> : <Plus className="w-4 h-4" />}
                                <span>{isAdded ? 'Added to My Trip' : 'Add to My Trip'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })() : null}
        </Card>
        </div>
      )}

      {/* Empty State (hide when regional discovery found real attractions or is actively searching) */}
      {filtered.length === 0 && !isLoadingRegional && !(searchTerm.trim().length >= 2 && regionalData && regionalData.pois.length > 0) && (
        <Card variant="surface" padding="lg" className="text-center py-16 space-y-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold font-display text-text">
            No destinations found matching "{searchTerm}"
          </h3>
          <p className="text-xs text-text-secondary max-w-md mx-auto">
            Try picking from autocomplete suggestions to dynamically discover places across India and worldwide.
          </p>
          <div className="pt-2">
            <Button
              onClick={resetFilters}
              variant="primary"
              size="sm"
            >
              Clear All Filters
            </Button>
          </div>
        </Card>
      )}

      {/* 1. Grid View */}
      {viewMode === 'grid' && filtered.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filtered.map(dest => (
            <DestinationCard key={dest.id} destination={dest} />
          ))}
        </div>
      )}

      {/* 2. List View */}
      {viewMode === 'list' && filtered.length > 0 && (
        <div className="space-y-4">
          {filtered.map(dest => (
            <Card
              key={dest.id}
              variant="interactive"
              padding="none"
              className="p-5 flex flex-col md:flex-row items-center gap-6"
            >
              <img
                src={dest.heroImage}
                alt={dest.name}
                className="w-full md:w-56 h-40 object-cover rounded-xl shrink-0"
              />
              <div className="flex-1 space-y-2 text-xs">
                <div className="flex items-center space-x-2">
                  <Badge variant="primary" size="sm">
                    {dest.region}
                  </Badge>
                  <span className="text-text-secondary">•</span>
                  <span className="font-semibold text-text-secondary">{dest.idealDurationDays}</span>
                  <span className="text-text-secondary">•</span>
                  <Badge variant="accent" size="sm">
                    {dest.budgetTier} Tier
                  </Badge>
                </div>

                <h3 className="text-xl font-bold font-display text-text">
                  {dest.name}, {dest.state}
                </h3>
                <p className="text-text-secondary line-clamp-2 leading-relaxed">
                  {dest.description}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-2">
                  {dest.tags.map(t => (
                    <span key={t} className="px-2.5 py-0.5 rounded-md bg-surface-2 border border-border text-text-secondary text-[10px] font-medium">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="shrink-0 flex flex-col space-y-2.5 w-full md:w-44">
                <div className="text-right pb-1">
                  <span className="text-[11px] text-text-secondary block">From</span>
                  <span className="text-lg font-bold font-mono text-text">
                    {dest.name === 'Paris' ? '€' : dest.name === 'London' ? '£' : '₹'}{dest.estimatedCostPerDay.budget} / day
                  </span>
                </div>
                <Link to={`/destinations/${dest.id}`} className="block">
                  <Button variant="outline" size="sm" className="w-full">
                    View Guide
                  </Button>
                </Link>
                <Link
                  to={`/planner?destination=${encodeURIComponent(dest.name)}&lat=${dest.coordinates.lat}&lng=${dest.coordinates.lng}`}
                  className="block"
                >
                  <Button variant="primary" size="sm" className="w-full" leftIcon={<Sparkles className="w-3.5 h-3.5 text-accent" />}>
                    Build Itinerary
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* 3. Map View */}
      {viewMode === 'map' && (filtered.length > 0 || (regionalData && regionalData.pois.length > 0)) && (
        <div ref={mapViewRef} className="space-y-4">
          <Card variant="surface-2" padding="sm" className="flex flex-wrap items-center justify-between gap-2 text-xs border-border">
            <span className="flex items-center space-x-2 text-text font-medium">
              <Compass className="w-4 h-4 text-primary" />
              <span>
                {regionalData?.pois.length
                  ? `Showing all ${regionalData.pois.length} discovered attractions within ${exploreRadiusKm} km of ${regionalData.destination.name}`
                  : filtered.length === 1
                  ? `Viewing local attractions & central area for ${filtered[0].name}`
                  : `Viewing all ${filtered.length} visible destination hubs across the map`}
              </span>
            </span>
            <span className="text-[11px] text-text-secondary">
              Vector Clustering • Click any pin for Wikipedia, details & Google Maps
            </span>
          </Card>

          <LeafletMap
            center={mapCenter}
            zoom={mapZoom}
            markers={mapMarkers}
            selectedMarkerId={selectedMarkerId}
            hoveredMarkerId={hoveredMarkerId}
            showHotelsAndFood={includeStayFood}
            onToggleHotelsAndFood={(next) => setIncludeStayFood(next)}
            onMarkerClick={(m) => setSelectedMarkerId(m.id)}
            onMarkerHover={(id) => setHoveredMarkerId(id)}
            onOpenDetails={(m) => setDetailPlace(markerToDetailSeed(m, regionalData?.destination.name || focusedDestinationName))}
            onAddToTrip={(m) => {
              const name = m.title.replace(/\s*\(\d+(\.\d+)?\s*km\)/gi, '').trim();
              setSelectedTripSpots((prev) => (prev.includes(name) ? prev : [...prev, name]));
            }}
            addedSpotNames={selectedTripSpots}
            onSwitchToList={() => setViewMode('list')}
            className="h-[620px] w-full rounded-2xl shadow-1"
          />
        </div>
      )}

      {/* ================= INTEGRATED QUICK TRIP SETUP & GENERATED ITINERARY INSIDE EXPLORE ================= */}
      {(regionalData || showInlineQuickSetup || filtered.length === 1 || exploreResultView) && (() => {
        const activeDestName =
          regionalData?.destination.name ||
          focusedDestinationName ||
          (filtered.length === 1 ? filtered[0].name : '');
        if (!activeDestName && !exploreResultView) return null;
        const activePois = regionalData?.pois || [];
        const selectedPoisList = activePois.filter((p) => selectedTripSpots.includes(p.name));
        return (
          <div ref={quickSetupRef} className="pt-4 border-t border-border">
            {exploreResultView ? (
              <ItineraryDetailPage
                embedded
                onBackToSetup={() => {
                  setExploreResultView(false);
                  setShowInlineQuickSetup(true);
                  setTimeout(() => quickSetupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                }}
                backLabel="Back to Explore Discovery & Quick Setup"
              />
            ) : (
              <ExploreQuickTripSection
                destinationName={activeDestName}
                countryName={regionalData?.destination.country || 'India'}
                coordinates={
                  regionalData?.destination.coordinates ||
                  focusedCoords ||
                  (filtered.length === 1 ? filtered[0].coordinates : undefined)
                }
                isRegionalArea={Boolean(regionalData?.isBroadRegion)}
                discoveryRadiusKm={regionalData?.report?.effectiveRadiusKm || exploreRadiusKm}
                allDiscoveredPois={activePois}
                selectedPois={selectedPoisList}
                researchReport={regionalData?.report}
                onRemoveSelectedPoi={(poi) =>
                  setSelectedTripSpots((prev) => prev.filter((n) => n !== poi.name))
                }
                onAddMoreClick={() => {
                  setViewMode('grid');
                  setTimeout(() => discoverySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                }}
                onGenerated={(enrichedPlans) => {
                  setCurrentThreePlans(enrichedPlans);
                  setCurrentItinerary(enrichedPlans.recommended);
                  setExploreResultView(true);
                  setTimeout(() => quickSetupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                }}
              />
            )}
          </div>
        );
      })()}
      </div>

      <PlaceDetailPanel
        place={detailPlace}
        destination={regionalData?.destination.name || focusedDestinationName}
        isAddedToTrip={Boolean(detailPlace && selectedTripSpots.includes(detailPlace.name))}
        onClose={() => setDetailPlace(null)}
        onFocusOnMap={(_coords, id) => {
          setSelectedMarkerId(id);
          setViewMode('map');
          setTimeout(() => mapViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
        }}
        onAddToTrip={(p) => {
          setSelectedTripSpots((prev) => (prev.includes(p.name) ? prev : [...prev, p.name]));
        }}
        onSelectNearby={(near) => {
          setDetailPlace({
            id: near.id,
            name: near.name,
            category: near.category,
            lat: near.coordinates.lat,
            lng: near.coordinates.lng,
            city: regionalData?.destination.name || focusedDestinationName,
            distanceKm: near.distanceKm,
          });
        }}
      />
    </div>
  );
};
