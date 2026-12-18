import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  BedDouble,
  UtensilsCrossed,
  MapPin,
  Search,
  Calendar,
  Users,
  SlidersHorizontal,
  Star,
  ExternalLink,
  Heart,
  BookmarkPlus,
  BookmarkCheck,
  ShieldCheck,
  Info,
  Clock,
  Navigation,
  Map as MapIcon,
  LayoutGrid,
  Columns,
  AlertTriangle,
  Leaf,
  Sparkles,
  CheckCircle2,
  Camera,
  X,
} from 'lucide-react';
import {
  FoodItem,
  FoodSearchResponse,
  HotelItem,
  HotelSearchResponse,
} from '../types/index.js';
import {
  getAutocompleteSuggestions,
  searchFood,
  searchHotels,
} from '../lib/api.js';
import { buildGoogleMapsSearchUrl } from '../lib/googleMaps.js';
import { buildExternalStayFoodLinks } from '../lib/externalDiscovery.js';
import { useTrips } from '../context/TripContext.js';
import { EntityDetailDrawer } from '../components/stayFood/EntityDetailDrawer.js';
import { LeafletMap, MapMarkerItem } from '../components/map/LeafletMap.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { Select } from '../components/ui/Select.js';

const QUICK_DESTINATIONS = [
  'Delhi',
  'Pune',
  'Mumbai',
  'Matheran',
  'Lonavala',
  'Goa',
  'Varanasi',
  'Jaipur',
  'London',
  'Paris',
  'Tokyo',
];

const RADIUS_OPTIONS = [2, 5, 10, 25, 50];

const AMENITY_FILTERS = [
  'Wi-Fi',
  'AC',
  'Swimming Pool',
  'Parking',
  'Breakfast Included',
  'Wheelchair Access',
];

interface StayFoodPageProps {
  defaultMode?: 'hotels' | 'food';
}

export const StayFoodPage: React.FC<StayFoodPageProps> = ({ defaultMode }) => {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    currentItinerary,
    savedItineraries,
    favoriteHotels,
    favoriteFoods,
    toggleFavoriteHotel,
    isFavoriteHotel,
    toggleFavoriteFood,
    isFavoriteFood,
    saveHotelToTrip,
    removeHotelFromTrip,
    saveFoodToTrip,
    removeFoodFromTrip,
  } = useTrips();

  const resolvedInitialMode: 'hotels' | 'food' = (() => {
    const m = searchParams.get('mode');
    if (m === 'food' || m === 'restaurants') return 'food';
    if (m === 'hotels' || m === 'stays') return 'hotels';
    if (defaultMode) return defaultMode;
    if (location.pathname.includes('restaurant') || location.pathname.includes('food')) return 'food';
    return 'hotels';
  })();

  const todayLocalStr = new Date().toLocaleDateString('en-CA');
  const defaultOutStr = new Date(Date.now() + 2 * 86400000).toLocaleDateString('en-CA');

  const activeTrip = useMemo(() => {
    const tripId = searchParams.get('tripId');
    if (tripId) {
      return (
        savedItineraries.find((t) => t.id === tripId) ||
        (currentItinerary?.id === tripId ? currentItinerary : null)
      );
    }
    return currentItinerary || savedItineraries[0] || null;
  }, [searchParams, savedItineraries, currentItinerary]);

  const initialDestination =
    searchParams.get('destination') || activeTrip?.destination || 'Delhi';

  const [mode, setMode] = useState<'hotels' | 'food'>(resolvedInitialMode);
  const [destination, setDestination] = useState<string>(initialDestination);
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | undefined>(
    undefined
  );
  const [radiusKm, setRadiusKm] = useState<number>(15);
  const [viewMode, setViewMode] = useState<'grid' | 'split' | 'map'>('grid');
  const [showSavedDrawer, setShowSavedDrawer] = useState<boolean>(false);

  // Autocomplete
  const [suggestions, setSuggestions] = useState<
    Array<{ name: string; formatted: string; lat: number; lng: number }>
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const autocompleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autocompleteAbort = useRef<AbortController | null>(null);

  // Trip Stop / Regional Anchor selector
  const [selectedAnchorStop, setSelectedAnchorStop] = useState<string>(
    searchParams.get('stop') || 'city_hub'
  );

  // Hotels mode state
  const [checkIn, setCheckIn] = useState<string>(todayLocalStr);
  const [checkOut, setCheckOut] = useState<string>(defaultOutStr);
  const [dateError, setDateError] = useState<string>('');
  const [guests, setGuests] = useState<number>(2);
  const [rooms, setRooms] = useState<number>(1);
  const [propertyCategory, setPropertyCategory] = useState<
    'all' | 'hotel' | 'resort' | 'guesthouse' | 'boutique' | 'homestay' | 'hostel'
  >('all');
  const [budgetTier, setBudgetTier] = useState<'all' | 'budget' | 'mid' | 'luxury'>('all');
  const [maxNightlyPrice, setMaxNightlyPrice] = useState<string>('');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [minStarsFilter, setMinStarsFilter] = useState<number>(0);
  const [hotelSortBy, setHotelSortBy] = useState<
    'distance' | 'price_asc' | 'price_desc' | 'rating_desc' | 'relevance'
  >('distance');

  const [hotelResponse, setHotelResponse] = useState<HotelSearchResponse | null>(null);
  const [hotelsLoading, setHotelsLoading] = useState<boolean>(true);
  const [hotelsError, setHotelsError] = useState<string>('');

  // Food mode state
  const [foodQuery, setFoodQuery] = useState<string>('');
  const [foodCategory, setFoodCategory] = useState<
    'all' | 'restaurant' | 'cafe' | 'street_food' | 'bakery' | 'food_market' | 'regional_experience'
  >('all');
  const [vegetarianOnly, setVegetarianOnly] = useState<boolean>(false);
  const [pureVegOnly, setPureVegOnly] = useState<boolean>(false);
  const [nonVegOnly, setNonVegOnly] = useState<boolean>(false);
  const [budgetFriendlyOnly, setBudgetFriendlyOnly] = useState<boolean>(false);
  const [openNowOnly, setOpenNowOnly] = useState<boolean>(false);
  const [foodMinRating, setFoodMinRating] = useState<number>(0);
  const [foodSortBy, setFoodSortBy] = useState<'distance' | 'rating_desc' | 'price_asc' | 'relevance'>(
    'distance'
  );

  const [foodResponse, setFoodResponse] = useState<FoodSearchResponse | null>(null);
  const [foodLoading, setFoodLoading] = useState<boolean>(false);
  const [foodError, setFoodError] = useState<string>('');

  // In-app detail view & image error cache
  const [selectedHotelDetail, setSelectedHotelDetail] = useState<HotelItem | null>(null);
  const [selectedFoodDetail, setSelectedFoodDetail] = useState<FoodItem | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [focusedMarkerCoords, setFocusedMarkerCoords] = useState<[number, number] | null>(null);

  // Sync mode when switching routes /hotels <-> /restaurants <-> /stay-food
  useEffect(() => {
    setMode(resolvedInitialMode);
  }, [resolvedInitialMode]);

  const validateDatesLocal = (inStr: string, outStr: string): string => {
    if (!inStr || !outStr) return 'Both check-in and check-out dates are required.';
    if (inStr < todayLocalStr) {
      return `Check-in date (${inStr}) is in the past. Please pick ${todayLocalStr} or later.`;
    }
    if (outStr <= inStr) {
      return 'Check-out date must be after the check-in date.';
    }
    return '';
  };

  // Compute coordinates from active trip stop if selected
  const anchorStopData = useMemo(() => {
    if (!activeTrip || selectedAnchorStop === 'city_hub') return null;
    for (const day of activeTrip.days || []) {
      for (const act of day.activities || []) {
        if (act.id === selectedAnchorStop) {
          return { lat: act.coordinates.lat, lng: act.coordinates.lng, label: act.title };
        }
      }
    }
    return null;
  }, [activeTrip, selectedAnchorStop]);

  const loadHotels = async (
    targetDest = destination,
    coords?: { lat: number; lng: number } | null,
    customCheckIn = checkIn,
    customCheckOut = checkOut
  ) => {
    const resolvedCoords =
      coords === null
        ? undefined
        : coords !== undefined
        ? coords
        : anchorStopData
        ? { lat: anchorStopData.lat, lng: anchorStopData.lng }
        : selectedCoords;
    const err = validateDatesLocal(customCheckIn, customCheckOut);
    setDateError(err);
    if (err) {
      setHotelsLoading(false);
      return;
    }

    setHotelsLoading(true);
    setHotelsError('');
    try {
      const res = await searchHotels({
        destination: targetDest,
        checkIn: customCheckIn,
        checkOut: customCheckOut,
        guests,
        rooms,
        budgetTier: 'all',
        propertyType: 'all',
        radiusKm,
        lat: resolvedCoords?.lat,
        lng: resolvedCoords?.lng,
      });
      setHotelResponse(res);
    } catch (e: any) {
      setHotelsError(e?.message || 'Unable to load accommodations for this destination.');
    } finally {
      setHotelsLoading(false);
    }
  };

  const loadFood = async (
    targetDest = destination,
    coords?: { lat: number; lng: number } | null
  ) => {
    const resolvedCoords =
      coords === null
        ? undefined
        : coords !== undefined
        ? coords
        : anchorStopData
        ? { lat: anchorStopData.lat, lng: anchorStopData.lng }
        : selectedCoords;
    setFoodLoading(true);
    setFoodError('');
    try {
      const res = await searchFood({
        destination: targetDest,
        radiusKm,
        lat: resolvedCoords?.lat,
        lng: resolvedCoords?.lng,
      });
      setFoodResponse(res);
    } catch (e: any) {
      setFoodError(e?.message || 'Unable to load food places for this destination.');
    } finally {
      setFoodLoading(false);
    }
  };

  useEffect(() => {
    if (mode === 'hotels') {
      loadHotels();
    } else {
      loadFood();
    }
  }, [mode, radiusKm, selectedAnchorStop]);

  const handleDestinationInputChange = (val: string) => {
    setDestination(val);
    setSelectedCoords(undefined);
    autocompleteAbort.current?.abort();
    if (autocompleteTimer.current) clearTimeout(autocompleteTimer.current);

    if (val.trim().length >= 3) {
      autocompleteTimer.current = setTimeout(async () => {
        const controller = new AbortController();
        autocompleteAbort.current = controller;
        try {
          const hits = await getAutocompleteSuggestions(val.trim(), controller.signal);
          if (!controller.signal.aborted) {
            setSuggestions(hits);
            setShowSuggestions(hits.length > 0);
          }
        } catch {
          if (!controller.signal.aborted) setSuggestions([]);
        }
      }, 280);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleSelectSuggestion = (s: { name: string; formatted: string; lat: number; lng: number }) => {
    setDestination(s.name);
    setSelectedCoords({ lat: s.lat, lng: s.lng });
    setSelectedAnchorStop('city_hub');
    setShowSuggestions(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('destination', s.name);
    nextParams.set('mode', mode);
    setSearchParams(nextParams, { replace: true });
    if (mode === 'hotels') loadHotels(s.name, { lat: s.lat, lng: s.lng });
    else loadFood(s.name, { lat: s.lat, lng: s.lng });
  };

  const handleSwitchMode = (nextMode: 'hotels' | 'food') => {
    setMode(nextMode);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('mode', nextMode);
    setSearchParams(nextParams, { replace: true });
  };

  const handleQuickCityClick = (city: string) => {
    setDestination(city);
    setSelectedCoords(undefined);
    setSelectedAnchorStop('city_hub');
    setShowSuggestions(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('destination', city);
    nextParams.set('mode', mode);
    setSearchParams(nextParams, { replace: true });
    if (mode === 'hotels') loadHotels(city, null);
    else loadFood(city, null);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('destination', destination);
    nextParams.set('mode', mode);
    setSearchParams(nextParams, { replace: true });
    if (mode === 'hotels') loadHotels();
    else loadFood();
  };

  // Client-side instant filtering & sorting for Hotels
  const filteredHotels = useMemo(() => {
    let list = [...(hotelResponse?.hotels || [])];
    if (propertyCategory !== 'all') {
      list = list.filter(
        (h) => h.propertyType === propertyCategory || h.category === propertyCategory
      );
    }
    if (budgetTier !== 'all') {
      list = list.filter((h) => h.priceLevel === budgetTier);
    }
    const maxCap = parseFloat(maxNightlyPrice);
    if (!isNaN(maxCap) && maxCap > 0) {
      list = list.filter((h) => (h.estimatedNightlyRate?.amount ?? h.estNightly ?? 0) <= maxCap);
    }
    if (selectedAmenities.length > 0) {
      list = list.filter((h) =>
        selectedAmenities.every((am) => (h.amenities || []).includes(am))
      );
    }
    if (minStarsFilter > 0) {
      list = list.filter((h) => {
        const verifiedScore = h.stars || h.rating || 0;
        return verifiedScore >= minStarsFilter;
      });
    }

    if (hotelSortBy === 'distance') {
      list.sort((a, b) => (a.distanceKmFromCenter ?? 99) - (b.distanceKmFromCenter ?? 99));
    } else if (hotelSortBy === 'price_asc') {
      list.sort(
        (a, b) =>
          (a.estimatedNightlyRate?.amount ?? a.estNightly ?? 999999) -
          (b.estimatedNightlyRate?.amount ?? b.estNightly ?? 999999)
      );
    } else if (hotelSortBy === 'price_desc') {
      list.sort(
        (a, b) =>
          (b.estimatedNightlyRate?.amount ?? b.estNightly ?? 0) -
          (a.estimatedNightlyRate?.amount ?? a.estNightly ?? 0)
      );
    } else if (hotelSortBy === 'rating_desc') {
      list.sort((a, b) => (b.rating || b.stars || 0) - (a.rating || a.stars || 0));
    }
    return list;
  }, [
    hotelResponse,
    propertyCategory,
    budgetTier,
    maxNightlyPrice,
    selectedAmenities,
    minStarsFilter,
    hotelSortBy,
  ]);

  // Client-side instant filtering & sorting for Food
  const filteredFood = useMemo(() => {
    let list = [...(foodResponse?.places || [])];
    if (foodQuery.trim()) {
      const q = foodQuery.toLowerCase().trim();
      list = list.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.cuisines.some((c) => c.toLowerCase().includes(q)) ||
          (f.description || '').toLowerCase().includes(q) ||
          f.address.toLowerCase().includes(q)
      );
    }
    if (foodCategory !== 'all') {
      list = list.filter((f) => f.category === foodCategory);
    }
    if (pureVegOnly) {
      list = list.filter((f) => f.dietary.pureVegVerified === true);
    } else if (vegetarianOnly) {
      list = list.filter(
        (f) => f.dietary.vegetarianOptions === true || f.dietary.pureVegVerified === true
      );
    }
    if (nonVegOnly) {
      list = list.filter((f) => f.dietary.nonVegAvailable === true);
    }
    if (budgetFriendlyOnly) {
      list = list.filter((f) => !f.priceLevel || f.priceLevel === '₹' || f.priceLevel === '₹₹');
    }
    if (openNowOnly) {
      list = list.filter((f) => f.isOpenNow === true);
    }
    if (foodMinRating > 0) {
      list = list.filter((f) => (f.rating || 0) >= foodMinRating);
    }

    if (foodSortBy === 'distance') {
      list.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
    } else if (foodSortBy === 'rating_desc') {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (foodSortBy === 'price_asc') {
      list.sort(
        (a, b) =>
          (a.estimatedMealCost?.amount ?? 999999) - (b.estimatedMealCost?.amount ?? 999999)
      );
    }
    return list;
  }, [
    foodResponse,
    foodQuery,
    foodCategory,
    vegetarianOnly,
    pureVegOnly,
    nonVegOnly,
    budgetFriendlyOnly,
    openNowOnly,
    foodMinRating,
    foodSortBy,
  ]);

  // Unified map markers for active mode (no fake routes!)
  const mapCenter: [number, number] = useMemo(() => {
    if (focusedMarkerCoords) return focusedMarkerCoords;
    if (anchorStopData) return [anchorStopData.lat, anchorStopData.lng];
    if (selectedCoords) return [selectedCoords.lat, selectedCoords.lng];
    if (mode === 'hotels' && filteredHotels[0]?.coordinates) {
      return [filteredHotels[0].coordinates.lat, filteredHotels[0].coordinates.lng];
    }
    if (mode === 'food' && filteredFood[0]?.coordinates) {
      return [filteredFood[0].coordinates.lat, filteredFood[0].coordinates.lng];
    }
    if (foodResponse?.coordinates) {
      return [foodResponse.coordinates.lat, foodResponse.coordinates.lng];
    }
    return [28.6139, 77.209];
  }, [
    focusedMarkerCoords,
    anchorStopData,
    selectedCoords,
    mode,
    filteredHotels,
    filteredFood,
    foodResponse,
  ]);

  const activeMarkers: MapMarkerItem[] = useMemo(() => {
    if (mode === 'hotels') {
      return filteredHotels.map((h) => ({
        id: h.id,
        title: h.name,
        category: h.propertyType || h.category,
        lat: h.coordinates.lat,
        lng: h.coordinates.lng,
        description: h.address,
        address: h.address,
        image: h.image,
        rating: h.rating,
        wikipediaUrl: h.wikipediaUrl,
        cost: h.estimatedNightlyRate?.amount,
        distanceKm: h.distanceKmFromCenter,
        markerKind: isFavoriteHotel(h.id) ? 'user_added' : 'hotel',
        googleMapsUrl: buildGoogleMapsSearchUrl({ name: h.name, address: h.address, city: h.city, lat: h.coordinates.lat, lng: h.coordinates.lng }) || undefined,
      }));
    }
    return filteredFood.map((f) => ({
      id: f.id,
      title: f.name,
      category: f.category.replace('_', ' '),
      lat: f.coordinates.lat,
      lng: f.coordinates.lng,
      description: `${f.cuisines.slice(0, 2).join(', ')} • ${f.address}`,
      address: f.address,
      image: f.image,
      rating: f.rating,
      cost: f.estimatedMealCost?.amount,
      distanceKm: f.distanceKm,
      markerKind: isFavoriteFood(f.id) ? 'user_added' : (f.category === 'cafe' ? 'cafe' : 'restaurant'),
      googleMapsUrl: buildGoogleMapsSearchUrl({ name: f.name, address: f.address, lat: f.coordinates.lat, lng: f.coordinates.lng }) || undefined,
    }));
  }, [mode, filteredHotels, filteredFood, favoriteHotels, favoriteFoods]);

  const savedShortlistCount =
    favoriteHotels.length +
    favoriteFoods.length +
    (activeTrip?.savedHotels?.length || 0) +
    (activeTrip?.savedRestaurants?.length || 0);

  return (
    <div className="space-y-7 pb-24">
      {/* Multi-colour Hero Band */}
      <div className="bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#C4542A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[13px] font-bold uppercase tracking-wider text-[#F4D078]">
              <Sparkles className="w-4 h-4" />
              <span>Unified Discovery Hub</span>
            </span>
            <h1 className="text-h1 font-display text-white tracking-tight">
              Stay & Food
            </h1>
            <p className="text-base sm:text-[18px] text-white/90 max-w-2xl leading-relaxed">
              Find your perfect stay and discover the flavours of every destination.
            </p>
          </div>

          {/* Primary In-Page Mode Switch: Hotels | Food + Shortlist Pill */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex p-1.5 rounded-2xl bg-black/30 backdrop-blur-md border border-white/25"
              role="tablist"
              aria-label="Switch between Hotels and Food"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'hotels'}
                onClick={() => handleSwitchMode('hotels')}
                className={`px-6 py-3 rounded-xl font-bold text-[15.5px] flex items-center gap-2 transition-all ${
                  mode === 'hotels'
                    ? 'bg-white text-[#12211C] shadow-md'
                    : 'text-white/90 hover:text-white hover:bg-white/10'
                }`}
              >
                <BedDouble className="w-4 h-4 text-[#1D72B8]" />
                <span>Hotels</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'food'}
                onClick={() => handleSwitchMode('food')}
                className={`px-6 py-3 rounded-xl font-bold text-[15.5px] flex items-center gap-2 transition-all ${
                  mode === 'food'
                    ? 'bg-white text-[#12211C] shadow-md'
                    : 'text-white/90 hover:text-white hover:bg-white/10'
                }`}
              >
                <UtensilsCrossed className="w-4 h-4 text-[#C4542A]" />
                <span>Food</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSavedDrawer(!showSavedDrawer)}
              className="px-5 py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[15px] font-bold flex items-center gap-2 transition-colors"
            >
              <Heart className={`w-4 h-4 ${savedShortlistCount > 0 ? 'fill-[#F4D078] text-[#F4D078]' : ''}`} />
              <span>Shortlist ({savedShortlistCount})</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Honest Data Integrity Disclosure */}
        <Card variant="surface-2" padding="md" className="flex items-start gap-3.5 border-border">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="text-[14.5px] space-y-1">
            <strong className="text-text font-bold block">
              Real Property & Dining Discovery Inside Yatrio:
            </strong>
            <p className="text-text-secondary leading-relaxed">
              {mode === 'hotels'
                ? 'Yatrio discovers real hotels, resorts, guesthouses, homestays, boutique stays, and hostels from OpenStreetMap, Geoapify, and curated city references. Nightly rates are honest destination estimates; confirm live room availability directly with optional Booking.com or Google Hotels comparison links.'
                : 'Yatrio discovers real restaurants, cafes, street food lanes, bakeries, and markets near your destination or trip itinerary. Pure Veg tags, opening hours, and websites are shown strictly when confirmed by source tags.'}
            </p>
          </div>
        </Card>

        {/* Saved Shortlist Panel (Toggleable) */}
        {showSavedDrawer && (
          <Card variant="surface" padding="lg" className="border-primary/30 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-lg font-display font-bold text-text">
                  Saved Stay & Food Shortlist
                </h2>
                <p className="text-xs text-text-secondary">
                  {activeTrip
                    ? `Synced with your account and active trip: ${activeTrip.title}`
                    : 'Saved locally in your browser (sign in to sync across devices)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSavedDrawer(false)}
                className="p-2 rounded-xl hover:bg-surface-2 text-text-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                  Saved Hotels ({favoriteHotels.length} Favourites • {activeTrip?.savedHotels?.length || 0} Trip)
                </h3>
                {favoriteHotels.length === 0 && (!activeTrip?.savedHotels || activeTrip.savedHotels.length === 0) ? (
                  <p className="text-xs text-text-muted py-2">No saved properties yet.</p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {Array.from(
                      new Map(
                        [...(activeTrip?.savedHotels || []), ...favoriteHotels].map((h) => [h.id, h])
                      ).values()
                    ).map((h) => (
                      <div
                        key={h.id}
                        className="p-2.5 rounded-xl bg-surface-2 border border-border flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text truncate">{h.name}</p>
                          <p className="text-[11px] text-text-secondary truncate">{h.address}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedHotelDetail(h)}
                          >
                            View
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isFavoriteHotel(h.id)) toggleFavoriteHotel(h);
                              if (activeTrip?.savedHotels?.some((x) => x.id === h.id)) {
                                removeHotelFromTrip(h.id, activeTrip.id);
                              }
                            }}
                            className="p-1.5 text-text-muted hover:text-danger"
                            title="Remove saved stay"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                  Food Places to Try ({favoriteFoods.length} Favourites • {activeTrip?.savedRestaurants?.length || 0} Trip)
                </h3>
                {favoriteFoods.length === 0 &&
                (!activeTrip?.savedRestaurants || activeTrip.savedRestaurants.length === 0) ? (
                  <p className="text-xs text-text-muted py-2">No saved food places yet.</p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {Array.from(
                      new Map(
                        [...(activeTrip?.savedRestaurants || []), ...favoriteFoods].map((f) => [f.id, f])
                      ).values()
                    ).map((f) => (
                      <div
                        key={f.id}
                        className="p-2.5 rounded-xl bg-surface-2 border border-border flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text truncate">{f.name}</p>
                          <p className="text-[11px] text-text-secondary truncate">
                            {f.cuisines.slice(0, 2).join(', ')} • {f.address}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedFoodDetail(f)}
                          >
                            View
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isFavoriteFood(f.id)) toggleFavoriteFood(f);
                              if (activeTrip?.savedRestaurants?.some((x) => x.id === f.id)) {
                                removeFoodFromTrip(f.id, activeTrip.id);
                              }
                            }}
                            className="p-1.5 text-text-muted hover:text-danger"
                            title="Remove saved food place"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>
        )}

        {/* Unified Shared Search Card */}
        <Card variant="surface" padding="lg" className="space-y-5">
          <form onSubmit={handleSearchSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              {/* Destination Autocomplete Input */}
              <div className="md:col-span-5 relative">
                <Input
                  label="Destination / City or Town"
                  type="text"
                  value={destination}
                  onChange={(e) => handleDestinationInputChange(e.target.value)}
                  onFocus={() => {
                    if (suggestions.length > 0 && destination.trim().length >= 3) {
                      setShowSuggestions(true);
                    }
                  }}
                  placeholder="Search Delhi, Pune, Mumbai, London, Paris, Tokyo..."
                  leftIcon={<MapPin className="w-4 h-4 text-primary" />}
                />
                {showSuggestions && suggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-surface dark:bg-surface-3 border-2 border-border rounded-2xl shadow-3 z-30 max-h-64 overflow-y-auto p-1">
                    {suggestions.map((s, idx) => (
                      <button
                        key={`${s.name}-${idx}`}
                        type="button"
                        onClick={() => handleSelectSuggestion(s)}
                        className="w-full text-left px-4 py-3 rounded-xl hover:bg-surface-2 flex items-start gap-2.5 border-b border-border/40 last:border-b-0 transition-colors"
                      >
                        <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="text-[15px] font-bold text-text block truncate">
                            {s.name}
                          </span>
                          <span className="text-[13.5px] text-text-secondary block truncate">
                            {s.formatted}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Trip / Attraction Context Anchor */}
              {activeTrip && (
                <div className="md:col-span-4">
                  <Select
                    label={`Near Itinerary Stop (${activeTrip.destination})`}
                    value={selectedAnchorStop}
                    onChange={(e) => setSelectedAnchorStop(e.target.value)}
                    options={[
                      { value: 'city_hub', label: `All of ${destination} Hub` },
                      ...activeTrip.days.flatMap((day) =>
                        day.activities.map((act) => ({
                          value: act.id,
                          label: `Day ${day.dayNumber}: ${act.title}`,
                        }))
                      ),
                    ]}
                  />
                </div>
              )}

              {/* Search CTA */}
              <div className={activeTrip ? 'md:col-span-3' : 'md:col-span-7 flex justify-end'}>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={mode === 'hotels' ? hotelsLoading : foodLoading}
                  leftIcon={<Search className="w-4 h-4" />}
                  className="w-full md:w-auto"
                >
                  {mode === 'hotels' ? 'Search Stays' : 'Discover Food'}
                </Button>
              </div>
            </div>

            {/* Hotels Date, Guests & Rooms Row */}
            {mode === 'hotels' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-2 border-t border-border">
                <div className="lg:col-span-3">
                  <Input
                    label="Check-in Date"
                    type="date"
                    value={checkIn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCheckIn(val);
                      setDateError(validateDatesLocal(val, checkOut));
                    }}
                    leftIcon={<Calendar className="w-4 h-4" />}
                  />
                </div>
                <div className="lg:col-span-3">
                  <Input
                    label="Check-out Date"
                    type="date"
                    value={checkOut}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCheckOut(val);
                      setDateError(validateDatesLocal(checkIn, val));
                    }}
                    leftIcon={<Calendar className="w-4 h-4" />}
                  />
                </div>
                <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                  <Select
                    label="Guests"
                    value={String(guests)}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    options={[1, 2, 3, 4, 5, 6, 8].map((n) => ({
                      value: String(n),
                      label: `${n} ${n === 1 ? 'Guest' : 'Guests'}`,
                    }))}
                  />
                  <Select
                    label="Rooms"
                    value={String(rooms)}
                    onChange={(e) => setRooms(Number(e.target.value))}
                    options={[1, 2, 3, 4].map((n) => ({
                      value: String(n),
                      label: `${n} ${n === 1 ? 'Room' : 'Rooms'}`,
                    }))}
                  />
                </div>
                <div className="lg:col-span-3">
                  <Select
                    label="Sort Stays By"
                    value={hotelSortBy}
                    onChange={(e) => setHotelSortBy(e.target.value as any)}
                    options={[
                      { value: 'distance', label: 'Distance (Nearest)' },
                      { value: 'price_asc', label: 'Est. Price: Low to High' },
                      { value: 'price_desc', label: 'Est. Price: High to Low' },
                      { value: 'rating_desc', label: 'Verified Stars / Rating' },
                      { value: 'relevance', label: 'Default Relevance' },
                    ]}
                  />
                </div>
              </div>
            )}

            {/* Food Search Filter Bar */}
            {mode === 'food' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-border">
                <div className="sm:col-span-8">
                  <Input
                    label="Filter by Restaurant Name, Dish, or Cuisine"
                    type="text"
                    value={foodQuery}
                    onChange={(e) => setFoodQuery(e.target.value)}
                    placeholder="e.g. thali, biryani, ramen, pastry, chaat, coffee..."
                    leftIcon={<Search className="w-4 h-4" />}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Select
                    label="Sort Dining Places By"
                    value={foodSortBy}
                    onChange={(e) => setFoodSortBy(e.target.value as any)}
                    options={[
                      { value: 'distance', label: 'Distance (Nearest)' },
                      { value: 'rating_desc', label: 'Verified Rating' },
                      { value: 'price_asc', label: 'Estimated Price: Low to High' },
                      { value: 'relevance', label: 'Default Relevance' },
                    ]}
                  />
                </div>
              </div>
            )}

            {/* Explicit Date Validation Banner (Never silently edits past dates) */}
            {mode === 'hotels' && dateError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-bold flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{dateError}</span>
              </div>
            )}
          </form>

          {/* Quick Destination Chips + Radius + View Mode */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-border text-sm">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <span className="font-bold text-text-secondary shrink-0 mr-1">Explore Cities:</span>
              {QUICK_DESTINATIONS.map((city) => {
                const isSelected = destination.toLowerCase() === city.toLowerCase();
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => handleQuickCityClick(city)}
                    className={`px-3.5 py-2 rounded-xl font-bold whitespace-nowrap transition-all border-2 ${
                      isSelected
                        ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                        : 'bg-surface-2 text-text border-border hover:border-border-strong'
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Distance Radius Pills */}
              <div className="flex items-center gap-1 bg-surface-2 p-1 rounded-xl border border-border">
                <span className="px-2 text-[11px] font-bold text-text-secondary">Radius:</span>
                {RADIUS_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRadiusKm(r)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                      radiusKm === r
                        ? 'bg-primary text-primary-on shadow-sm'
                        : 'text-text-secondary hover:text-text'
                    }`}
                  >
                    {r} km
                  </button>
                ))}
              </div>

              {/* List / Split / Map View */}
              <div className="flex items-center gap-1 bg-surface-2 p-1 rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                    viewMode === 'grid' ? 'bg-surface text-text shadow-sm' : 'text-text-secondary'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold hidden md:flex items-center gap-1 ${
                    viewMode === 'split' ? 'bg-surface text-text shadow-sm' : 'text-text-secondary'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>Split</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                    viewMode === 'map' ? 'bg-surface text-text shadow-sm' : 'text-text-secondary'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mode-Specific Filters */}
          {mode === 'hotels' ? (
            <div className="space-y-3 pt-2 border-t border-border text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-text-secondary flex items-center gap-1 mr-1">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Stay Type:</span>
                </span>
                {[
                  { id: 'all', label: 'All Stays' },
                  { id: 'hotel', label: 'Hotels' },
                  { id: 'resort', label: 'Resorts' },
                  { id: 'guesthouse', label: 'Guesthouses' },
                  { id: 'boutique', label: 'Boutique' },
                  { id: 'homestay', label: 'Homestays' },
                  { id: 'hostel', label: 'Hostels' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPropertyCategory(cat.id as any)}
                    className={`px-3 py-1.5 rounded-xl font-semibold border transition-all ${
                      propertyCategory === cat.id
                        ? 'bg-[#46A9E8]/15 border-[#46A9E8] text-[#17689c] dark:text-[#46A9E8]'
                        : 'bg-surface text-text-secondary border-border hover:text-text'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-text-secondary">Budget:</span>
                  {(['all', 'budget', 'mid', 'luxury'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setBudgetTier(tier)}
                      className={`px-3 py-1 rounded-xl font-semibold border capitalize ${
                        budgetTier === tier
                          ? 'bg-primary text-primary-on border-primary'
                          : 'bg-surface text-text-secondary border-border hover:text-text'
                      }`}
                    >
                      {tier === 'mid' ? 'Moderate' : tier}
                    </button>
                  ))}

                  <input
                    type="number"
                    min="0"
                    placeholder={`Max / night (${hotelResponse?.currency?.symbol || '₹'})`}
                    value={maxNightlyPrice}
                    onChange={(e) => setMaxNightlyPrice(e.target.value)}
                    className="w-36 px-2.5 py-1 rounded-xl border border-border bg-surface text-text text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />

                  <select
                    aria-label="Filter by verified stars or rating"
                    value={minStarsFilter}
                    onChange={(e) => setMinStarsFilter(Number(e.target.value))}
                    className="px-2.5 py-1 rounded-xl border border-border bg-surface text-text text-xs font-semibold"
                  >
                    <option value={0}>Any Stars/Rating</option>
                    <option value={3}>Verified 3★ / 3.0+</option>
                    <option value={4}>Verified 4★ / 4.0+</option>
                    <option value={5}>Verified 5★</option>
                  </select>
                </div>

                {/* Amenities chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-text-secondary mr-1">Facilities:</span>
                  {AMENITY_FILTERS.map((am) => {
                    const active = selectedAmenities.includes(am);
                    return (
                      <button
                        key={am}
                        type="button"
                        onClick={() =>
                          setSelectedAmenities((prev) =>
                            prev.includes(am) ? prev.filter((x) => x !== am) : [...prev, am]
                          )
                        }
                        className={`px-2.5 py-1 rounded-xl border font-semibold transition-all ${
                          active
                            ? 'bg-primary/15 border-primary text-primary'
                            : 'bg-surface-2 border-border text-text-secondary hover:text-text'
                        }`}
                      >
                        {am}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-2 border-t border-border text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-text-secondary flex items-center gap-1 mr-1">
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  <span>Food Category:</span>
                </span>
                {[
                  { id: 'all', label: 'All Food' },
                  { id: 'restaurant', label: 'Restaurants' },
                  { id: 'cafe', label: 'Cafes' },
                  { id: 'street_food', label: 'Street Food' },
                  { id: 'bakery', label: 'Bakeries' },
                  { id: 'food_market', label: 'Food Markets' },
                  { id: 'regional_experience', label: 'Regional Experiences' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFoodCategory(cat.id as any)}
                    className={`px-3 py-1.5 rounded-xl font-semibold border transition-all ${
                      foodCategory === cat.id
                        ? 'bg-[#FF914D]/15 border-[#FF914D] text-[#c75816] dark:text-[#FF914D]'
                        : 'bg-surface text-text-secondary border-border hover:text-text'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-text-secondary mr-1">Dietary & Filters:</span>
                <button
                  type="button"
                  onClick={() => setVegetarianOnly(!vegetarianOnly)}
                  className={`px-3 py-1.5 rounded-xl font-semibold border flex items-center gap-1 ${
                    vegetarianOnly
                      ? 'bg-success/15 border-success text-success'
                      : 'bg-surface border-border text-text-secondary hover:text-text'
                  }`}
                >
                  <Leaf className="w-3.5 h-3.5" />
                  <span>Vegetarian Options</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPureVegOnly(!pureVegOnly)}
                  className={`px-3 py-1.5 rounded-xl font-semibold border flex items-center gap-1 ${
                    pureVegOnly
                      ? 'bg-success/20 border-success text-success font-bold'
                      : 'bg-surface border-border text-text-secondary hover:text-text'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified Pure Veg</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNonVegOnly(!nonVegOnly)}
                  className={`px-3 py-1.5 rounded-xl font-semibold border ${
                    nonVegOnly
                      ? 'bg-[#F47769]/15 border-[#F47769] text-[#F47769]'
                      : 'bg-surface border-border text-text-secondary hover:text-text'
                  }`}
                >
                  Non-Veg Available
                </button>
                <button
                  type="button"
                  onClick={() => setBudgetFriendlyOnly(!budgetFriendlyOnly)}
                  className={`px-3 py-1.5 rounded-xl font-semibold border ${
                    budgetFriendlyOnly
                      ? 'bg-[#FFC857]/25 border-[#FFC857] text-text font-bold'
                      : 'bg-surface border-border text-text-secondary hover:text-text'
                  }`}
                >
                  Budget-Friendly
                </button>
                <button
                  type="button"
                  onClick={() => setOpenNowOnly(!openNowOnly)}
                  className={`px-3 py-1.5 rounded-xl font-semibold border flex items-center gap-1 ${
                    openNowOnly
                      ? 'bg-primary/15 border-primary text-primary'
                      : 'bg-surface border-border text-text-secondary hover:text-text'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Open Now (Verified Hours)</span>
                </button>
                <select
                  aria-label="Minimum verified rating"
                  value={foodMinRating}
                  onChange={(e) => setFoodMinRating(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-xl border border-border bg-surface text-text text-xs font-semibold"
                >
                  <option value={0}>Any Verified Rating</option>
                  <option value={4}>4.0+ Verified Only</option>
                  <option value={4.5}>4.5+ Verified Only</option>
                </select>
              </div>
            </div>
          )}
        </Card>

        {/* Results Status Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs">
          <div className="font-semibold text-text-secondary">
            {mode === 'hotels' ? (
              hotelsLoading ? (
                <span>Discovering properties in {destination}...</span>
              ) : (
                <span>
                  Showing <strong className="text-text">{filteredHotels.length}</strong> real
                  properties in <strong className="text-text">{destination}</strong> within{' '}
                  {radiusKm} km ({hotelResponse?.nights || 2} nights, {guests}{' '}
                  {guests === 1 ? 'guest' : 'guests'}, {rooms} {rooms === 1 ? 'room' : 'rooms'})
                </span>
              )
            ) : foodLoading ? (
              <span>Discovering dining spots around {destination}...</span>
            ) : (
              <span>
                Showing <strong className="text-text">{filteredFood.length}</strong> dining &
                food places in <strong className="text-text">{destination}</strong> within{' '}
                {radiusKm} km
              </span>
            )}
          </div>
          {anchorStopData && (
            <Badge variant="primary" size="sm">
              Centered on Stop: {anchorStopData.label}
            </Badge>
          )}
        </div>

        {/* Unified Content Area: List / Split + Map */}
        <div
          className={
            viewMode === 'split'
              ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
              : 'space-y-6'
          }
        >
          {/* Map Column when split or map view */}
          {(viewMode === 'map' || viewMode === 'split') && (
            <div className={viewMode === 'split' ? 'lg:col-span-5 lg:sticky lg:top-24' : ''}>
              <LeafletMap
                center={mapCenter}
                zoom={13}
                markers={activeMarkers}
                className={viewMode === 'map' ? 'h-[520px] w-full rounded-3xl' : 'h-[540px] w-full rounded-3xl'}
                onOpenDetails={(m) => {
                  if (mode === 'hotels') {
                    const hit = filteredHotels.find((h) => h.id === m.id);
                    if (hit) setSelectedHotelDetail(hit);
                  } else {
                    const hit = filteredFood.find((f) => f.id === m.id);
                    if (hit) setSelectedFoodDetail(hit);
                  }
                }}
              />
            </div>
          )}

          {/* List / Grid Column */}
          {viewMode !== 'map' && (
            <div className={viewMode === 'split' ? 'lg:col-span-7' : ''}>
              {/* ==================== HOTELS RESULTS GRID ==================== */}
              {mode === 'hotels' ? (
                hotelsLoading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <Card key={n} variant="surface" className="h-96" />
                    ))}
                  </div>
                ) : hotelsError ? (
                  <Card variant="surface" padding="lg" className="text-center py-12 border-danger/30 space-y-2">
                    <AlertTriangle className="w-8 h-8 text-danger mx-auto" />
                    <h3 className="text-base font-bold text-danger">{hotelsError}</h3>
                    <p className="text-xs text-text-secondary">
                      Adjust your dates or destination and search again.
                    </p>
                  </Card>
                ) : filteredHotels.length > 0 ? (
                  <div
                    className={`grid grid-cols-1 ${
                      viewMode === 'split' ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
                    } gap-6`}
                  >
                    {filteredHotels.map((hotel) => {
                      const imgOk = hotel.image && !brokenImages[hotel.image];
                      const isFav = isFavoriteHotel(hotel.id);
                      const isTripSaved = Boolean(
                        activeTrip?.savedHotels?.some((h) => h.id === hotel.id)
                      );
                      const rate = hotel.estimatedNightlyRate;

                      return (
                        <Card
                          key={hotel.id}
                          variant="surface"
                          padding="none"
                          className="overflow-hidden flex flex-col justify-between group border-border hover:border-primary/40 transition-all"
                        >
                          <div>
                            {/* Image Header */}
                            <div className="relative h-48 w-full bg-surface-2 overflow-hidden">
                              {imgOk ? (
                                <img
                                  src={hotel.image}
                                  alt={hotel.name}
                                  loading="lazy"
                                  onError={() =>
                                    setBrokenImages((prev) => ({
                                      ...prev,
                                      [hotel.image as string]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#123D32]/10 via-[#20B8A5]/10 to-[#46A9E8]/15 text-text-secondary p-4 text-center space-y-1.5">
                                  <BedDouble className="w-9 h-9 text-[#46A9E8]/75" />
                                  <span className="text-[11px] font-semibold">
                                    Photo unavailable on Wikimedia
                                  </span>
                                </div>
                              )}

                              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                                <Badge variant="primary" size="sm" className="capitalize">
                                  {hotel.propertyType || hotel.category}
                                </Badge>
                                <Badge variant="accent" size="sm">
                                  {hotel.source === 'osm' ? 'OSM Verified' : hotel.source === 'geoapify_listing' ? 'Geoapify' : 'Curated Ref'}
                                </Badge>
                              </div>

                              <button
                                type="button"
                                onClick={() => toggleFavoriteHotel(hotel)}
                                aria-label="Save property"
                                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center shadow-sm hover:scale-105 transition-transform"
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    isFav ? 'fill-[#F47769] text-[#F47769]' : 'text-text-secondary'
                                  }`}
                                />
                              </button>

                              {imgOk && hotel.imageAttribution?.attributionText && (
                                <span className="absolute bottom-2 left-2 right-2 truncate px-2 py-0.5 rounded bg-black/60 text-white text-[9px]">
                                  <Camera className="w-2.5 h-2.5 inline mr-1" />
                                  {hotel.imageAttribution.attributionText}
                                </span>
                              )}
                            </div>

                            {/* Body */}
                            <div className="p-5 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="font-display font-bold text-base text-text leading-snug">
                                  {hotel.name}
                                </h3>
                                {(hotel.rating || hotel.stars) && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F59E0B]/15 text-text text-xs font-bold shrink-0">
                                    <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706] dark:fill-[#FBBF24] dark:text-[#FBBF24]" />
                                    <span>
                                      {hotel.rating ? hotel.rating : `${hotel.stars}★`}
                                    </span>
                                    {hotel.reviewCount ? (
                                      <span className="text-[10px] text-text-secondary">
                                        ({hotel.reviewCount})
                                      </span>
                                    ) : null}
                                  </span>
                                )}
                              </div>

                              <p className="text-xs text-text-secondary flex items-start gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                                <span className="line-clamp-2">{hotel.address}</span>
                              </p>

                              {hotel.distanceKmFromCenter !== undefined && (
                                <p className="text-[11px] font-semibold text-primary">
                                  Approx. {hotel.distanceKmFromCenter} km from search anchor
                                </p>
                              )}

                              {hotel.description && (
                                <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
                                  {hotel.description}
                                </p>
                              )}

                              {/* Facilities */}
                              {hotel.amenities && hotel.amenities.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-1">
                                  {hotel.amenities.slice(0, 4).map((am) => (
                                    <span
                                      key={am}
                                      className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-surface-2 text-text-secondary border border-border"
                                    >
                                      {am}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* Honest Estimate Panel */}
                              {rate && (
                                <div className="pt-2.5 border-t border-border">
                                  <div className="flex items-baseline justify-between gap-2">
                                    <div>
                                      <span className="text-lg font-display font-bold text-text">
                                        {rate.symbol || '₹'}
                                        {rate.amount.toLocaleString()}
                                      </span>
                                      <span className="text-[11px] text-text-secondary ml-1">
                                        / night (est.)
                                      </span>
                                    </div>
                                    {rate.totalStayAmount && (
                                      <span className="text-xs font-bold text-primary">
                                        Total est: {rate.symbol || '₹'}
                                        {rate.totalStayAmount.toLocaleString()}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-text-muted mt-0.5">
                                    Est. tier rate • Check live vacancy with booking partner
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* In-App Primary View + Optional Comparison Actions */}
                          <div className="p-5 pt-0 space-y-2">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              className="w-full"
                              onClick={() => setSelectedHotelDetail(hotel)}
                            >
                              View Property Details
                            </Button>

                            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                              <a
                                href={hotel.bookingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="py-1.5 px-2 rounded-xl bg-[#003580]/10 hover:bg-[#003580]/20 text-[#003580] dark:text-[#7cb4ff] font-bold flex items-center justify-center gap-1 text-center transition-colors"
                                title="Compare price on Booking.com"
                              >
                                <span className="truncate">Booking</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                              <a
                                href={hotel.googleHotelsUrl || hotelResponse?.partnerSearchLinks?.googleHotels}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="py-1.5 px-2 rounded-xl bg-surface-2 hover:bg-border/50 text-text font-bold flex items-center justify-center gap-1 text-center border border-border transition-colors"
                                title="Compare price on Google Hotels"
                              >
                                <span className="truncate">Google</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  setFocusedMarkerCoords([
                                    hotel.coordinates.lat,
                                    hotel.coordinates.lng,
                                  ]);
                                  if (viewMode === 'grid') setViewMode('split');
                                }}
                                className="py-1.5 px-2 rounded-xl bg-surface-2 hover:bg-border/50 text-primary font-bold flex items-center justify-center gap-1 border border-border transition-colors"
                              >
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span>Map</span>
                              </button>
                            </div>

                            {activeTrip && (
                              <button
                                type="button"
                                onClick={() =>
                                  isTripSaved
                                    ? removeHotelFromTrip(hotel.id, activeTrip.id)
                                    : saveHotelToTrip(hotel, activeTrip.id)
                                }
                                className="w-full py-1 text-center text-[11px] font-semibold text-text-secondary hover:text-primary flex items-center justify-center gap-1"
                              >
                                {isTripSaved ? (
                                  <>
                                    <BookmarkCheck className="w-3.5 h-3.5 text-primary" />
                                    <span className="text-primary">Saved in {activeTrip.destination} Trip</span>
                                  </>
                                ) : (
                                  <>
                                    <BookmarkPlus className="w-3.5 h-3.5" />
                                    <span>Save to Trip Shortlist</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  <Card variant="surface" padding="lg" className="py-10 space-y-6">
                    <div className="text-center space-y-3">
                      <BedDouble className="w-9 h-9 text-text-secondary mx-auto" />
                      <h3 className="text-base font-bold font-display text-text">
                        No properties matched your active filters in {destination}
                      </h3>
                      <p className="text-xs text-text-secondary max-w-md mx-auto">
                        Try expanding the search radius, clearing facility filters, or searching on trusted external booking partners below. Yatrio never fabricates missing listings.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setPropertyCategory('all');
                          setBudgetTier('all');
                          setSelectedAmenities([]);
                          setMaxNightlyPrice('');
                          setMinStarsFilter(0);
                        }}
                      >
                        Reset Stay Filters
                      </Button>
                    </div>

                    <div className="border-t border-border pt-6 space-y-3 text-left">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold font-display text-text">
                            Explore more stays and food options
                          </h4>
                          <p className="text-xs text-text-secondary">
                            Search live availability and local options in {destination} on partner sites.
                          </p>
                        </div>
                        <Badge variant="neutral" size="sm">External Discovery</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {buildExternalStayFoodLinks(destination, { checkIn, checkOut, guests }).stayLinks.map((link) => (
                          <a
                            key={link.id}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-3.5 rounded-2xl bg-surface-2 hover:bg-surface-3 border border-border transition-colors flex items-start justify-between gap-2"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">{link.provider}</span>
                              <div className="text-sm font-bold text-text truncate">{link.label}</div>
                              <p className="text-xs text-text-secondary line-clamp-2">{link.description}</p>
                            </div>
                            <ExternalLink className="w-4 h-4 text-text-muted shrink-0 mt-0.5" />
                          </a>
                        ))}
                      </div>
                    </div>
                  </Card>
                )
              ) : /* ==================== FOOD RESULTS GRID ==================== */ foodLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <Card key={n} variant="surface" className="h-80" />
                  ))}
                </div>
              ) : foodError ? (
                <Card variant="surface" padding="lg" className="text-center py-12 border-danger/30 space-y-2">
                  <AlertTriangle className="w-8 h-8 text-danger mx-auto" />
                  <h3 className="text-base font-bold text-danger">{foodError}</h3>
                </Card>
              ) : filteredFood.length > 0 ? (
                <div
                  className={`grid grid-cols-1 ${
                    viewMode === 'split' ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
                  } gap-6`}
                >
                  {filteredFood.map((food) => {
                    const imgOk = food.image && !brokenImages[food.image];
                    const isFav = isFavoriteFood(food.id);
                    const isTripSaved = Boolean(
                      activeTrip?.savedRestaurants?.some((f) => f.id === food.id)
                    );

                    return (
                      <Card
                        key={food.id}
                        variant="surface"
                        padding="none"
                        className="overflow-hidden flex flex-col justify-between group border-border hover:border-[#FF914D]/50 transition-all"
                      >
                        <div>
                          <div className="relative h-44 w-full bg-surface-2 overflow-hidden">
                            {imgOk ? (
                              <img
                                src={food.image}
                                alt={food.name}
                                loading="lazy"
                                onError={() =>
                                  setBrokenImages((prev) => ({
                                    ...prev,
                                    [food.image as string]: true,
                                  }))
                                }
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#FF914D]/15 via-[#FFC857]/15 to-[#F47769]/15 text-text-secondary p-4 text-center space-y-1.5">
                                <UtensilsCrossed className="w-9 h-9 text-[#FF914D]/80" />
                                <span className="text-[11px] font-semibold">
                                  Photo unavailable on Wikimedia
                                </span>
                              </div>
                            )}

                            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                              <Badge variant="primary" size="sm" className="capitalize">
                                {food.category.replace('_', ' ')}
                              </Badge>
                              {food.dietary.pureVegVerified && (
                                <Badge variant="success" size="sm">
                                  Verified Pure Veg
                                </Badge>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleFavoriteFood(food)}
                              aria-label="Save restaurant"
                              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center shadow-sm hover:scale-105 transition-transform"
                            >
                              <Heart
                                className={`w-4 h-4 ${
                                  isFav ? 'fill-[#F47769] text-[#F47769]' : 'text-text-secondary'
                                }`}
                              />
                            </button>

                            {imgOk && food.imageAttribution?.attributionText && (
                              <span className="absolute bottom-2 left-2 right-2 truncate px-2 py-0.5 rounded bg-black/60 text-white text-[9px]">
                                <Camera className="w-2.5 h-2.5 inline mr-1" />
                                {food.imageAttribution.attributionText}
                              </span>
                            )}
                          </div>

                          <div className="p-5 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-display font-bold text-base text-text leading-snug">
                                {food.name}
                              </h3>
                              {food.rating && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F59E0B]/15 text-text text-xs font-bold shrink-0">
                                  <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706] dark:fill-[#FBBF24] dark:text-[#FBBF24]" />
                                  <span>{food.rating}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {food.cuisines.slice(0, 3).map((c) => (
                                <span
                                  key={c}
                                  className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FF914D]/10 text-[#c75816] dark:text-[#FF914D]"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>

                            <p className="text-xs text-text-secondary flex items-start gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{food.address}</span>
                            </p>

                            {food.distanceKm !== undefined && (
                              <p className="text-[11px] font-semibold text-primary">
                                {food.distanceKm} km from anchor
                              </p>
                            )}

                            {food.description && (
                              <p className="text-xs text-text-secondary line-clamp-2">
                                {food.description}
                              </p>
                            )}

                            <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span
                                className={`font-bold ${
                                  food.dietary.pureVegVerified || food.dietary.vegetarianOptions
                                    ? 'text-success'
                                    : 'text-text-secondary'
                                }`}
                              >
                                {food.dietary.label}
                              </span>
                              {food.isOpenNow !== null && food.isOpenNow !== undefined ? (
                                <span
                                  className={`font-bold px-2 py-0.5 rounded-md ${
                                    food.isOpenNow
                                      ? 'bg-success/15 text-success'
                                      : 'bg-danger/10 text-danger'
                                  }`}
                                >
                                  {food.isOpenNow ? 'Open Now' : 'Closed Now'}
                                </span>
                              ) : (
                                <span className="text-text-muted">
                                  {food.estimatedMealCost
                                    ? `~${food.estimatedMealCost.symbol}${food.estimatedMealCost.amount} (est.)`
                                    : food.source === 'curated'
                                    ? 'Curated Guide'
                                    : 'OSM Place'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="p-5 pt-0 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setSelectedFoodDetail(food)}
                            >
                              View Details
                            </Button>
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedMarkerCoords([
                                  food.coordinates.lat,
                                  food.coordinates.lng,
                                ]);
                                if (viewMode === 'grid') setViewMode('split');
                              }}
                              className="py-2 px-3 rounded-xl bg-surface-2 hover:bg-border/50 text-primary font-bold text-xs flex items-center justify-center gap-1 border border-border transition-colors"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              <span>Map & Pin</span>
                            </button>
                          </div>

                          {activeTrip && (
                            <button
                              type="button"
                              onClick={() =>
                                isTripSaved
                                  ? removeFoodFromTrip(food.id, activeTrip.id)
                                  : saveFoodToTrip(food, activeTrip.id)
                              }
                              className="w-full py-1 text-center text-[11px] font-semibold text-text-secondary hover:text-primary flex items-center justify-center gap-1"
                            >
                              {isTripSaved ? (
                                <>
                                  <BookmarkCheck className="w-3.5 h-3.5 text-primary" />
                                  <span className="text-primary">Saved in {activeTrip.destination} Trip</span>
                                </>
                              ) : (
                                <>
                                  <BookmarkPlus className="w-3.5 h-3.5" />
                                  <span>Add to Trip Food List</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Card variant="surface" padding="lg" className="py-10 space-y-6">
                  <div className="text-center space-y-3">
                    <UtensilsCrossed className="w-9 h-9 text-text-secondary mx-auto" />
                    <h3 className="text-base font-bold font-display text-text">
                      No food places matched your filters in {destination}
                    </h3>
                    <p className="text-xs text-text-secondary max-w-md mx-auto">
                      {openNowOnly
                        ? 'Note: "Open Now" strictly requires verified OpenStreetMap opening hours tags. Disable Open Now or explore external restaurant searches below.'
                        : 'Try clearing dietary filters, widening the radius, or exploring external restaurant & local food searches below.'}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFoodQuery('');
                        setFoodCategory('all');
                        setVegetarianOnly(false);
                        setPureVegOnly(false);
                        setNonVegOnly(false);
                        setBudgetFriendlyOnly(false);
                        setOpenNowOnly(false);
                        setFoodMinRating(0);
                      }}
                    >
                      Reset Food Filters
                    </Button>
                  </div>

                  <div className="border-t border-border pt-6 space-y-3 text-left">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold font-display text-text">
                          Explore more stays and food options
                        </h4>
                        <p className="text-xs text-text-secondary">
                          Discover restaurants, street food, and stays in {destination} via external search.
                        </p>
                      </div>
                      <Badge variant="neutral" size="sm">External Discovery</Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {buildExternalStayFoodLinks(destination, { checkIn, checkOut, guests }).foodLinks.map((link) => (
                        <a
                          key={link.id}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-3.5 rounded-2xl bg-surface-2 hover:bg-surface-3 border border-border transition-colors flex items-start justify-between gap-2"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">{link.provider}</span>
                            <div className="text-sm font-bold text-text truncate">{link.label}</div>
                            <p className="text-xs text-text-secondary line-clamp-2">{link.description}</p>
                          </div>
                          <ExternalLink className="w-4 h-4 text-text-muted shrink-0 mt-0.5" />
                        </a>
                      ))}
                    </div>
                  </div>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Unified In-App Property / Restaurant Detail Modal */}
      {selectedHotelDetail && (
        <EntityDetailDrawer
          kind="hotel"
          hotel={selectedHotelDetail}
          destination={destination}
          checkIn={checkIn}
          checkOut={checkOut}
          guests={guests}
          rooms={rooms}
          isFavorited={isFavoriteHotel(selectedHotelDetail.id)}
          isSavedToTrip={Boolean(
            activeTrip?.savedHotels?.some((h) => h.id === selectedHotelDetail.id)
          )}
          activeTripTitle={activeTrip?.title}
          onToggleFavorite={() => toggleFavoriteHotel(selectedHotelDetail)}
          onToggleSaveToTrip={() => {
            if (!activeTrip) {
              toggleFavoriteHotel(selectedHotelDetail);
              return;
            }
            const exists = activeTrip.savedHotels?.some((h) => h.id === selectedHotelDetail.id);
            if (exists) removeHotelFromTrip(selectedHotelDetail.id, activeTrip.id);
            else saveHotelToTrip(selectedHotelDetail, activeTrip.id);
          }}
          onClose={() => setSelectedHotelDetail(null)}
        />
      )}

      {selectedFoodDetail && (
        <EntityDetailDrawer
          kind="food"
          food={selectedFoodDetail}
          destination={destination}
          isFavorited={isFavoriteFood(selectedFoodDetail.id)}
          isSavedToTrip={Boolean(
            activeTrip?.savedRestaurants?.some((f) => f.id === selectedFoodDetail.id)
          )}
          activeTripTitle={activeTrip?.title}
          onToggleFavorite={() => toggleFavoriteFood(selectedFoodDetail)}
          onToggleSaveToTrip={() => {
            if (!activeTrip) {
              toggleFavoriteFood(selectedFoodDetail);
              return;
            }
            const exists = activeTrip.savedRestaurants?.some(
              (f) => f.id === selectedFoodDetail.id
            );
            if (exists) removeFoodFromTrip(selectedFoodDetail.id, activeTrip.id);
            else saveFoodToTrip(selectedFoodDetail, activeTrip.id);
          }}
          onClose={() => setSelectedFoodDetail(null)}
        />
      )}
    </div>
  );
};
