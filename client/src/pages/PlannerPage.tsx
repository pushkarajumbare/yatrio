import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  MapPin,
  Calendar,
  ArrowRight,
  ArrowLeft,
  Compass,
  Info,
  Loader2,
  Plus,
  Trash2,
  Star,
  Check,
  Navigation,
  ChevronDown,
  ChevronUp,
  MountainSnow,
  Landmark,
  Utensils,
  Coffee,
  Users,
  Tent,
  Search,
  Camera,
  Heart,
  Waves,
  Map as MapIcon,
  LayoutGrid,
  ExternalLink,
  ShieldCheck,
  BookOpen,
  SlidersHorizontal
} from 'lucide-react';
import {
  generateThreePlans,
  searchPlaces,
  resolvePlaceByName,
  fetchPoiImageApi,
  exploreRegionalDestination,
  RegionalExploreResponse
} from '../lib/api.js';
import { useTrips } from '../context/TripContext.js';
import { useAuth } from '../context/AuthContext.js';
import { loadUserTravelPreferences, saveUserTravelPreferences } from '../lib/firebaseServices.js';
import { DestinationStop, DiscoveredPoiItem } from '../types/index.js';
import { LeafletMap, MapMarkerItem } from '../components/map/LeafletMap.js';
import { PlaceDetailPanel, PlaceDetailSeed } from '../components/map/PlaceDetailPanel.js';
import { buildGoogleMapsSearchUrl } from '../lib/googleMaps.js';
import {
  Button,
  Card,
  Badge,
  Input,
  Select,
  Combobox,
  Stepper,
  Skeleton,
  SegmentedControl
} from '../components/ui/index.js';
import {
  stepDirectionVariants,
  starBurstVariants
} from '../lib/motion.js';

interface SelectableAttraction {
  id: string;
  name: string;
  category: string;
  touristCategory?: string;
  duration: string;
  coordinates: { lat: number; lng: number };
  isSelected: boolean;
  isPriority: boolean;
  address: string;
  district?: string;
  state?: string;
  country?: string;
  distanceFromHubKm?: number;
  tips?: string;
  whyVisit?: string;
  rankReason?: string;
  weightedScore?: number;
  verificationStatus?: 'verified' | 'partially_verified' | 'unverified';
  wikipediaUrl?: string;
  wikidataId?: string;
  officialWebsite?: string;
  openingHours?: string;
  openingHoursVerified?: boolean;
  entryFeeUnknown?: boolean;
  sourceUrls?: string[];
  image?: string;
  description?: string;
  entryFee?: number;
  rating?: number;
  reviewCount?: number;
  source?: string;
  externalUrl?: string;
  cityName?: string;
  matchesPreference?: boolean;
  imageAttribution?: {
    sourceProvider?: string;
    author?: string;
    sourcePageUrl?: string;
    licenseName?: string;
    licenseUrl?: string;
    attributionText?: string;
  };
}

const CORE_FOCUS_OPTIONS = [
  {
    id: 'Nature & Scenic',
    label: 'Nature & Scenic',
    subtitle: 'Hills, lakes, valleys & viewpoints',
    icon: MountainSnow,
    tags: ['Nature', 'Scenic', 'Viewpoints']
  },
  {
    id: 'Adventure & Trails',
    label: 'Adventure & Trails',
    subtitle: 'Forts, hikes, safaris & outdoor thrills',
    icon: Tent,
    tags: ['Adventure', 'Hiking', 'Forts', 'Outdoor']
  },
  {
    id: 'Spiritual & Heritage',
    label: 'Spiritual & Heritage',
    subtitle: 'Temples, ghats, rituals & history',
    icon: Landmark,
    tags: ['Spiritual', 'Heritage', 'Temples']
  },
  {
    id: 'Food & Local Culture',
    label: 'Food & Local Culture',
    subtitle: 'Local cuisine, markets & crafts',
    icon: Utensils,
    tags: ['Local Food', 'Culture', 'Markets']
  },
  {
    id: 'Relaxed & Leisure',
    label: 'Relaxed & Leisure',
    subtitle: 'Calm walks, cafes & sunset spots',
    icon: Coffee,
    tags: ['Relaxed', 'Leisure', 'Scenic']
  },
  {
    id: 'Hidden Gems & Nearby',
    label: 'Hidden Gems & Nearby',
    subtitle: 'Offbeat places & short scenic excursions',
    icon: Compass,
    tags: ['Offbeat', 'Nearby', 'Scenic']
  },
  {
    id: 'Beaches & Waterfront',
    label: 'Beaches & Waterfront',
    subtitle: 'Lakes, coastal promenades & boat rides',
    icon: Waves,
    tags: ['Beaches', 'Lakes', 'Waterfront']
  },
  {
    id: 'Photography & Views',
    label: 'Photography & Views',
    subtitle: 'Golden-hour palaces, vistas & lookouts',
    icon: Camera,
    tags: ['Photography', 'Viewpoints', 'Architecture']
  },
  {
    id: 'Family & Kids',
    label: 'Family & Kids',
    subtitle: 'Accessible parks, folk shows & museums',
    icon: Users,
    tags: ['Family', 'Gardens', 'Museums']
  },
  {
    id: 'Romantic & Sunset',
    label: 'Romantic & Sunset',
    subtitle: 'Evening boat cruises & calm viewpoints',
    icon: Heart,
    tags: ['Romantic', 'Sunset', 'Lakes']
  }
];

const QUICK_DESTINATIONS = [
  { name: 'Varanasi', lat: 25.3176, lng: 82.9739 },
  { name: 'Matheran', lat: 18.9902, lng: 73.2700 },
  { name: 'Alibag', lat: 18.6414, lng: 72.8722 },
  { name: 'Madhya Pradesh', lat: 23.4733, lng: 77.9479, isRegion: true },
  { name: 'Goa', lat: 15.2993, lng: 74.1240 },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { name: 'Bhopal', lat: 23.2599, lng: 77.4126 },
  { name: 'Manali', lat: 32.2432, lng: 77.1892 }
];

const isBroadRegionQuery = (name: string) =>
  /\b(madhya pradesh|rajasthan|kerala|himachal pradesh|uttarakhand|uttar pradesh|maharashtra|karnataka|tamil nadu|gujarat|kashmir|ladakh)\b/i.test(
    (name || '').trim()
  );

export const PlannerPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setCurrentItinerary, setCurrentThreePlans } = useTrips();
  const { user, isFirebaseAuthenticated } = useAuth();

  // Pre-fill from query parameters if present
  const defaultDest = searchParams.get('destination') || 'Varanasi';
  const defaultLat = searchParams.get('lat') ? parseFloat(searchParams.get('lat')!) : undefined;
  const defaultLng = searchParams.get('lng') ? parseFloat(searchParams.get('lng')!) : undefined;
  const defaultDays = Math.max(1, Math.min(14, parseInt(searchParams.get('days') || '3') || 3));
  const defaultTravellers = Math.max(1, parseInt(searchParams.get('travellers') || '2') || 2);
  const defaultCircuit = searchParams.get('circuit') === 'true';
  const defaultRegional = searchParams.get('regional') === 'true';
  const defaultSecondCity = searchParams.get('secondCity');
  const defaultStyle = searchParams.get('style') || '';

  const initialFocuses = (() => {
    const s = defaultStyle.toLowerCase();
    const matched: string[] = [];
    if (s.includes('nature') || s.includes('scenic')) matched.push('Nature & Scenic');
    if (s.includes('adventure') || s.includes('trail')) matched.push('Adventure & Trails');
    if (s.includes('spiritual') || s.includes('heritage') || s.includes('sacred')) matched.push('Spiritual & Heritage');
    if (s.includes('food') || s.includes('culture')) matched.push('Food & Local Culture');
    if (s.includes('relaxed') || s.includes('leisure')) matched.push('Relaxed & Leisure');
    return matched.length > 0 ? matched : ['Nature & Scenic', 'Adventure & Trails', 'Spiritual & Heritage'];
  })();

  const [step, setStep] = useState<number>(1);
  const [direction, setDirection] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingStepIndex, setLoadingStepIndex] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  const getPairedCity = (dest: string): DestinationStop => {
    const d = (dest || '').toLowerCase();
    if (d.includes('pune')) return { name: 'Mumbai', stayDays: 2, coordinates: { lat: 18.9220, lng: 72.8347 } };
    if (d.includes('mumbai')) return { name: 'Pune', stayDays: 2, coordinates: { lat: 18.5204, lng: 73.8567 } };
    if (d.includes('delhi')) return { name: 'Agra', stayDays: 1, coordinates: { lat: 27.1767, lng: 78.0081 } };
    if (d.includes('jaipur')) return { name: 'Udaipur', stayDays: 2, coordinates: { lat: 24.5854, lng: 73.7125 } };
    return { name: 'Agra', stayDays: 1, coordinates: { lat: 27.1767, lng: 78.0081 } };
  };

  // Step 1: Core Trip Basics (minimal friction, pre-filled from Landing Hero if provided)
  const [isMultiDestination, setIsMultiDestination] = useState<boolean>(defaultCircuit);
  const [startingCity, setStartingCity] = useState<string>(searchParams.get('startingCity') || 'New Delhi');
  const [destination, setDestination] = useState<string>(defaultDest);
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lng: number } | null>(
    defaultLat && defaultLng ? { lat: defaultLat, lng: defaultLng } : null
  );

  const [multiDestinations, setMultiDestinations] = useState<DestinationStop[]>([
    { name: defaultDest, stayDays: 2, coordinates: defaultLat && defaultLng ? { lat: defaultLat, lng: defaultLng } : undefined },
    defaultSecondCity ? { name: defaultSecondCity, stayDays: 2 } : getPairedCity(defaultDest)
  ]);

  const todayStr = new Date().toISOString().split('T')[0];
  const computeEndDate = (start: string, days: number) => {
    const s = new Date(start || todayStr);
    if (isNaN(s.getTime())) return todayStr;
    return new Date(s.getTime() + Math.max(0, days - 1) * 86400000).toISOString().split('T')[0];
  };

  const defaultStart = searchParams.get('startDate') || todayStr;
  const defaultEnd = searchParams.get('endDate') || computeEndDate(defaultStart, defaultDays);
  const defaultBudgetNum = Math.max(2000, parseInt(searchParams.get('budget') || '12500') || 12500);

  const [startDate, setStartDate] = useState<string>(defaultStart);
  const [durationDays, setDurationDays] = useState<number>(defaultDays);
  const [endDate, setEndDate] = useState<string>(defaultEnd);
  const [travellersCount, setTravellersCount] = useState<number>(defaultTravellers);
  const [companyType, setCompanyType] = useState<'solo' | 'couple' | 'friends' | 'family'>(
    defaultTravellers === 1 ? 'solo' : defaultTravellers >= 5 ? 'family' : defaultTravellers >= 3 ? 'friends' : 'couple'
  );

  // Clean, inviting organizer vibes (Nature, Adventure, Spiritual, Food, Relaxed, Nearby)
  const [selectedFocuses, setSelectedFocuses] = useState<string[]>(initialFocuses);
  const [pace, setPace] = useState<'relaxed' | 'balanced' | 'packed'>('balanced');

  // Optional Fine-Tuning
  const [totalBudget, setTotalBudget] = useState<number>(defaultBudgetNum);
  const [accommodationTier, setAccommodationTier] = useState<'budget' | 'mid' | 'luxury'>('mid');
  const [transportPreference, setTransportPreference] = useState<'train' | 'flight' | 'bus' | 'cab' | 'rental'>('cab');
  const [dietaryPreference, setDietaryPreference] = useState<'any' | 'vegetarian' | 'vegan' | 'jain' | 'non-veg'>('vegetarian');
  const [accessibilityNotes, setAccessibilityNotes] = useState<string>('');
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [seniorsCount, setSeniorsCount] = useState<number>(0);
  const [wakeTime, setWakeTime] = useState<string>('08:30');
  const [returnTime, setReturnTime] = useState<string>('20:30');
  const [avoidPlacesInput, setAvoidPlacesInput] = useState<string>('');
  const [customNotes, setCustomNotes] = useState<string>('');

  // Step 2: Spot Discovery & Pre-Selection (reuses Explore's regional discovery technology)
  const [discoveredAttractions, setDiscoveredAttractions] = useState<SelectableAttraction[]>([]);
  const [regionalMeta, setRegionalMeta] = useState<RegionalExploreResponse | null>(null);
  const [plannerRadiusKm, setPlannerRadiusKm] = useState<number>(defaultRegional || isBroadRegionQuery(defaultDest) ? 450 : 100);
  const [loadedForDestination, setLoadedForDestination] = useState<string>('');
  const [isLoadingAttractions, setIsLoadingAttractions] = useState<boolean>(false);
  const [customAttractionInput, setCustomAttractionInput] = useState<string>('');
  const [attractionSearch, setAttractionSearch] = useState<string>('');
  const [attractionCategory, setAttractionCategory] = useState<string>('all');
  const [selectedCityFilter, setSelectedCityFilter] = useState<string>('all');
  const [selectionFilter, setSelectionFilter] = useState<'all' | 'selected' | 'unselected'>('all');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);
  const [plannerSort, setPlannerSort] = useState<'relevance' | 'distance' | 'rating' | 'category'>('relevance');
  const [plannerVisibleCount, setPlannerVisibleCount] = useState<number>(24);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [selectedMapMarkerId, setSelectedMapMarkerId] = useState<string | null>(null);
  const [detailPlace, setDetailPlace] = useState<PlaceDetailSeed | null>(null);

  useEffect(() => {
    const qDest = searchParams.get('destination');
    if (qDest && qDest !== destination) {
      setDestination(qDest);
      const qLat = searchParams.get('lat') ? parseFloat(searchParams.get('lat')!) : undefined;
      const qLng = searchParams.get('lng') ? parseFloat(searchParams.get('lng')!) : undefined;
      if (qLat && qLng) {
        setDestinationCoords({ lat: qLat, lng: qLng });
      }
      const pair = getPairedCity(qDest);
      setMultiDestinations([
        { name: qDest, stayDays: 2, coordinates: qLat && qLng ? { lat: qLat, lng: qLng } : undefined },
        pair
      ]);
    }
  }, [searchParams]);

  // Restore user preferences from Firebase `userPreferences/{uid}` when signed in
  useEffect(() => {
    if (!user || user.isGuest || !isFirebaseAuthenticated) return;
    let active = true;
    loadUserTravelPreferences(user.uid).then((prefs) => {
      if (!active || !prefs) return;
      if (!defaultStyle && Array.isArray(prefs.interests) && prefs.interests.length > 0) {
        setSelectedFocuses(prefs.interests);
      }
      if (prefs.preferredPace === 'relaxed' || prefs.preferredPace === 'balanced' || prefs.preferredPace === 'packed') {
        setPace(prefs.preferredPace);
      }
      if (prefs.dietaryPreferences && ['any', 'vegetarian', 'vegan', 'jain', 'non-veg'].includes(prefs.dietaryPreferences)) {
        setDietaryPreference(prefs.dietaryPreferences as any);
      }
      if (prefs.accommodationPreferences && ['budget', 'mid', 'luxury'].includes(prefs.accommodationPreferences)) {
        setAccommodationTier(prefs.accommodationPreferences as any);
      }
    });
    return () => { active = false; };
  }, [user?.uid, isFirebaseAuthenticated]);

  const selectDurationDays = (days: number) => {
    const safeDays = Math.max(1, Math.min(14, days));
    setDurationDays(safeDays);
    setEndDate(computeEndDate(startDate, safeDays));
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    setEndDate(computeEndDate(val, durationDays));
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    const s = new Date(startDate);
    const e = new Date(val);
    if (!isNaN(s.getTime()) && !isNaN(e.getTime()) && e >= s) {
      const diff = Math.max(1, Math.min(14, Math.ceil((e.getTime() - s.getTime()) / 86400000) + 1));
      setDurationDays(diff);
    }
  };

  const toggleFocus = (focusId: string) => {
    setSelectedFocuses(prev => {
      if (prev.includes(focusId)) {
        return prev.length > 1 ? prev.filter(f => f !== focusId) : prev;
      }
      return [...prev, focusId];
    });
  };

  const totalMultiDays = multiDestinations.reduce((acc, d) => acc + d.stayDays, 0);

  const addMultiDestination = () => {
    setMultiDestinations(prev => [
      ...prev,
      { name: '', stayDays: 2 }
    ]);
  };

  const removeMultiDestination = (idx: number) => {
    if (multiDestinations.length <= 1) return;
    setMultiDestinations(prev => prev.filter((_, i) => i !== idx));
  };

  const updateMultiDays = (idx: number, days: number) => {
    setMultiDestinations(prev => prev.map((d, i) => i === idx ? { ...d, stayDays: Math.max(1, days) } : d));
  };

  const activeTargetCity = isMultiDestination
    ? multiDestinations.map(d => d.name.trim()).filter(Boolean).join(', ') || destination
    : destination;

  const activeTargetKey = isMultiDestination
    ? multiDestinations.map(d => d.name.trim()).filter(Boolean).join('|') || destination
    : destination;

  const toPlaceDetailSeed = (attr: SelectableAttraction): PlaceDetailSeed => ({
    id: attr.id,
    name: attr.name,
    category: attr.touristCategory || attr.category,
    description: attr.description,
    whyVisit: attr.whyVisit || attr.rankReason || attr.tips,
    lat: attr.coordinates?.lat || destinationCoords?.lat || 0,
    lng: attr.coordinates?.lng || destinationCoords?.lng || 0,
    address: attr.address,
    city: attr.cityName || destination,
    district: attr.district,
    state: attr.state,
    country: attr.country,
    wikipediaUrl: attr.wikipediaUrl,
    wikidataId: attr.wikidataId,
    officialWebsite: attr.officialWebsite,
    openingHours: attr.openingHours,
    openingHoursVerified: attr.openingHoursVerified,
    entryFeeINR: attr.entryFee,
    entryFeeUnknown: attr.entryFeeUnknown,
    visitDuration: attr.duration,
    tips: attr.tips ? [attr.tips] : undefined,
    sourceUrls: attr.sourceUrls,
    distanceKm: attr.distanceFromHubKm,
    verificationStatus: attr.verificationStatus,
    image: attr.image,
    imageAttribution: attr.imageAttribution,
  });

  const loadAttractionsForPlanning = async (radiusOverride?: number) => {
    setIsLoadingAttractions(true);
    setSelectedCityFilter('all');
    try {
      const citiesToFetch = isMultiDestination
        ? multiDestinations.map(d => d.name.trim()).filter(Boolean)
        : [destination.trim()].filter(Boolean);

      const prefTokens = CORE_FOCUS_OPTIONS
        .filter(f => selectedFocuses.includes(f.id))
        .flatMap(f => f.tags)
        .map(t => t.toLowerCase());

      const rawSpotsParam = searchParams.get('spots') || '';
      const preselectedParam = (rawSpotsParam.includes('||') ? rawSpotsParam.split('||') : rawSpotsParam.split(','))
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);

      const priorSelectedNames = new Set(
        discoveredAttractions.filter(a => a.isSelected).map(a => a.name.toLowerCase().trim())
      );

      // Recover full POI objects staged from Explore tab if same destination
      let stagedExplorePois: any[] = [];
      try {
        const rawStaged = sessionStorage.getItem('yatrio_explore_selection');
        if (rawStaged) {
          const parsed = JSON.parse(rawStaged);
          if (
            parsed?.destination &&
            parsed.destination.toLowerCase().trim() === (citiesToFetch[0] || '').toLowerCase().trim() &&
            Array.isArray(parsed.pois)
          ) {
            stagedExplorePois = parsed.pois;
          }
        }
      } catch {
        // ignore storage read error
      }

      const defaultRadiusForCity = isMultiDestination
        ? 30
        : (defaultRegional || isBroadRegionQuery(citiesToFetch[0] || ''))
          ? 450
          : 100;
      const effectiveRadius = radiusOverride ?? defaultRadiusForCity;
      if (!radiusOverride) {
        setPlannerRadiusKm(effectiveRadius);
      }

      const perCityResults = await Promise.all(
        citiesToFetch.map(async (city, cityIdx) => {
          const coords = isMultiDestination
            ? multiDestinations.filter(d => d.name.trim())[cityIdx]?.coordinates
            : (cityIdx === 0 ? destinationCoords || undefined : undefined);
          const isMacroRegion = !isMultiDestination && (defaultRegional || isBroadRegionQuery(city) || effectiveRadius >= 250);
          try {
            const [places, regionalRes] = await Promise.all([
              searchPlaces(city, 'attraction', coords?.lat, coords?.lng).catch(() => []),
              exploreRegionalDestination(city, isMultiDestination ? 30 : effectiveRadius, coords?.lat, coords?.lng).catch(() => null),
            ]);
            const mergedPlaces: any[] = [...(cityIdx === 0 ? stagedExplorePois : [])];
            if (regionalRes?.pois?.length) {
              for (const rp of regionalRes.pois) {
                const existingIdx = mergedPlaces.findIndex(
                  (m) => m.name?.toLowerCase().trim() === rp.name.toLowerCase().trim()
                );
                const mappedRp = {
                  id: rp.id,
                  name: rp.name,
                  category: rp.category,
                  touristCategory: rp.touristCategory,
                  coordinates: rp.coordinates,
                  address: rp.address,
                  city: rp.city,
                  district: rp.district,
                  state: rp.state,
                  country: rp.country,
                  distanceFromHubKm: rp.distanceFromHubKm,
                  description: rp.description,
                  whyVisit: rp.whyVisit || rp.rankReason,
                  rankReason: rp.rankReason,
                  weightedScore: rp.weightedScore,
                  verificationStatus: rp.verificationStatus === 'verified' ? 'verified' : rp.verificationStatus === 'partially_verified' ? 'partially_verified' : 'unverified',
                  wikipediaUrl: rp.wikipediaUrl,
                  wikidataId: rp.wikidataId,
                  officialWebsite: rp.officialWebsite,
                  openingHours: rp.openingHours,
                  openingHoursVerified: rp.openingHoursVerified,
                  entryFee: rp.entryFeeINR,
                  entryFeeUnknown: rp.entryFeeUnknown,
                  sourceUrls: rp.sourceUrls,
                  image: rp.image,
                  imageAttribution: rp.imageAttribution,
                  rating: (rp as any).rating,
                  reviewCount: (rp as any).reviewCount,
                  typicalDuration: rp.estimatedDurationMinutes ? `${Math.max(1, Math.round(rp.estimatedDurationMinutes / 60))} hours` : '2 hours',
                  source: 'regional_discovery',
                };
                if (existingIdx === -1) {
                  mergedPlaces.push(mappedRp);
                } else {
                  mergedPlaces[existingIdx] = { ...mappedRp, ...mergedPlaces[existingIdx], image: mergedPlaces[existingIdx].image || mappedRp.image };
                }
              }
            }
            for (const sp of places) {
              if (!mergedPlaces.some((m) => m.name?.toLowerCase().trim() === sp.name?.toLowerCase().trim())) {
                mergedPlaces.push(sp);
              }
            }
            return { city, places: mergedPlaces, isMacroRegion, regionalRes };
          } catch {
            return { city, places: [], isMacroRegion: false, regionalRes: null as RegionalExploreResponse | null };
          }
        })
      );

      setRegionalMeta(perCityResults[0]?.regionalRes || null);

      const seen = new Set<string>();
      const combined: SelectableAttraction[] = [];

      perCityResults.forEach(({ city, places }, cityIdx) => {
        const hasStagedForCity = cityIdx === 0 && stagedExplorePois.length > 0;
        places.forEach((p, idx) => {
          const dedupeKey = `${city.toLowerCase()}::${(p.name || '').toLowerCase().trim()}`;
          if (!p?.name || seen.has(dedupeKey)) return;
          seen.add(dedupeKey);

          const text = `${p.category || ''} ${p.name || ''} ${p.description || ''}`.toLowerCase();
          const matchesPref = prefTokens.some(tok => text.includes(tok)) ||
            (selectedFocuses.includes('Spiritual & Heritage') && /temple|mandir|ghat|fort|palace|heritage|shrine/.test(text)) ||
            (selectedFocuses.includes('Nature & Scenic') && /lake|hill|valley|waterfall|point|park|garden|beach/.test(text)) ||
            (selectedFocuses.includes('Adventure & Trails') && /trek|trail|fort|cave|safari|ridge|waterfall/.test(text));

          const pLower = p.name.toLowerCase().trim();
          const isStagedMatch = hasStagedForCity && stagedExplorePois.some((sp) => sp.name?.toLowerCase().trim() === pLower);
          const isPreselected =
            priorSelectedNames.has(pLower) ||
            isStagedMatch ||
            preselectedParam.some((sp) => pLower === sp || pLower.includes(sp) || sp.includes(pLower));

          const hasExplicitExploreSelection = preselectedParam.length > 0 || stagedExplorePois.length > 0 || priorSelectedNames.size > 0;

          combined.push({
            id: p.id || `attr-${city}-${idx}`,
            name: p.name,
            category: p.category || 'heritage',
            touristCategory: p.touristCategory,
            duration: p.typicalDuration || (p.estimatedDurationMinutes ? `${Math.max(1, Math.round(p.estimatedDurationMinutes / 60))} hours` : '2 hours'),
            coordinates: p.coordinates,
            isSelected: hasExplicitExploreSelection ? isPreselected : idx < (isMultiDestination ? 4 : Math.max(durationDays * 3, 8)),
            isPriority: isPreselected || idx < 2,
            address: p.address || [p.city, p.district, p.state].filter(Boolean).join(', ') || city,
            district: p.district,
            state: p.state,
            country: p.country,
            distanceFromHubKm: p.distanceFromHubKm,
            image: p.image && !p.image.includes('unsplash.com') ? p.image : undefined,
            imageAttribution: p.imageAttribution,
            description: p.description,
            whyVisit: p.whyVisit || p.rankReason,
            rankReason: p.rankReason,
            weightedScore: p.weightedScore,
            verificationStatus: p.verificationStatus,
            wikipediaUrl: p.wikipediaUrl,
            wikidataId: p.wikidataId,
            officialWebsite: p.officialWebsite,
            openingHours: p.openingHours,
            openingHoursVerified: p.openingHoursVerified,
            entryFee: p.entryFee ?? p.entryFeeINR,
            entryFeeUnknown: p.entryFeeUnknown,
            sourceUrls: p.sourceUrls,
            rating: p.rating,
            reviewCount: p.reviewCount,
            source: p.source,
            externalUrl: p.externalUrl,
            cityName: isMultiDestination ? city : (p.city && p.city.toLowerCase() !== city.toLowerCase() ? p.city : (p.district || undefined)),
            matchesPreference: matchesPref,
            tips: p.whyVisit || p.description || 'Explore at an unhurried pace with morning or golden-hour light.'
          });
        });
      });

      // Sort preselected spots first, then preference-matching spots within natural order
      combined.sort((a, b) => {
        if (a.isSelected !== b.isSelected) return a.isSelected ? -1 : 1;
        return Number(Boolean(b.matchesPreference)) - Number(Boolean(a.matchesPreference));
      });

      setDiscoveredAttractions(combined);
      setLoadedForDestination(activeTargetKey.toLowerCase().trim());

      // Asynchronously fetch real Wikimedia / Openverse photos for spots without verified photos
      const needingImages = combined.filter(c => !c.image).slice(0, 12);
      if (needingImages.length > 0) {
        Promise.all(
          needingImages.map(async (item) => {
            const meta = await fetchPoiImageApi(item.name, item.cityName || destination, item.coordinates);
            return { id: item.id, meta };
          })
        ).then((updates) => {
          const hitMap = new Map(updates.filter(u => u.meta?.thumbnailUrl).map(u => [u.id, u.meta!]));
          if (hitMap.size > 0) {
            setDiscoveredAttractions(prev =>
              prev.map(attr => {
                const m = hitMap.get(attr.id);
                return m
                  ? {
                      ...attr,
                      image: m.thumbnailUrl,
                      imageAttribution: {
                        sourcePageUrl: m.sourcePageUrl,
                        licenseName: m.licenseName,
                        attributionText: m.attributionText
                      }
                    }
                  : attr;
              })
            );
          }
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('Failed to load attractions:', e);
    } finally {
      setIsLoadingAttractions(false);
    }
  };

  useEffect(() => {
    if (step === 2 && activeTargetKey.trim().toLowerCase() !== loadedForDestination) {
      loadAttractionsForPlanning();
    }
  }, [step, activeTargetKey]);

  useEffect(() => {
    setPlannerVisibleCount(24);
  }, [attractionSearch, attractionCategory, selectedCityFilter, selectionFilter, verifiedOnly, loadedForDestination]);

  const toggleAttractionSelection = (id: string) => {
    setDiscoveredAttractions(prev => prev.map(a =>
      a.id === id ? { ...a, isSelected: !a.isSelected } : a
    ));
  };

  const toggleAttractionPriority = (id: string) => {
    setDiscoveredAttractions(prev => prev.map(a =>
      a.id === id ? { ...a, isPriority: !a.isPriority, isSelected: true } : a
    ));
  };

  const handleAddCustomAttraction = async () => {
    if (!customAttractionInput.trim()) return;
    setErrorMessage('');
    const inputName = customAttractionInput.trim();
    try {
      const result = await resolvePlaceByName(inputName, destination, destinationCoords || undefined);
      const match = result?.winner;
      const newAttr: SelectableAttraction = {
        id: `custom-${Date.now()}`,
        name: match?.name || inputName,
        category: match?.category || 'sightseeing',
        duration: '2 hours',
        coordinates: match?.coordinates || destinationCoords || { lat: 25.3176, lng: 82.9739 },
        isSelected: true,
        isPriority: true,
        address: match?.adminArea || destination,
        description: match?.whyVisit || match?.description || 'Custom landmark added by traveler.',
        source: match?.verified ? 'verified' : 'custom'
      };
      setDiscoveredAttractions(prev => [newAttr, ...prev]);
      setCustomAttractionInput('');
    } catch {
      const newAttr: SelectableAttraction = {
        id: `custom-${Date.now()}`,
        name: inputName,
        category: 'sightseeing',
        duration: '2 hours',
        coordinates: destinationCoords || { lat: 25.3176, lng: 82.9739 },
        isSelected: true,
        isPriority: true,
        address: destination,
        description: 'Custom landmark added by traveler.',
        source: 'custom'
      };
      setDiscoveredAttractions(prev => [newAttr, ...prev]);
      setCustomAttractionInput('');
    }
  };

  const selectedAttractionsCount = discoveredAttractions.filter(a => a.isSelected).length;

  const loadingMessages = [
    'Discovering amazing places...',
    'Finding attractions near your destination...',
    'Creating your perfect itinerary...',
    'Calculating your travel budget...',
    'Preparing your travel experience...'
  ];

  const handleGenerate = async () => {
    const validMultiStops = isMultiDestination
      ? multiDestinations.map(d => ({ ...d, name: d.name.trim() })).filter(d => Boolean(d.name))
      : [];

    if (!destination.trim() && !isMultiDestination) {
      setErrorMessage('Please enter a destination first.');
      return;
    }
    if (isMultiDestination && validMultiStops.length === 0) {
      setErrorMessage('Please enter at least one city first.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setLoadingStepIndex(0);

    const interval = setInterval(() => {
      setLoadingStepIndex(prev => (prev + 1) % loadingMessages.length);
    }, 1400);

    try {
      const selectedPoisList = discoveredAttractions.filter(a => a.isSelected);
      const selectedNames = selectedPoisList.map(a => a.name);
      const preselectedPoisPayload = selectedPoisList
        .filter(a => a.coordinates && Number.isFinite(a.coordinates.lat) && Number.isFinite(a.coordinates.lng) && (a.coordinates.lat !== 0 || a.coordinates.lng !== 0))
        .slice(0, 120)
        .map(a => ({
          id: a.id,
          name: a.name,
          category: a.category,
          coordinates: a.coordinates,
          city: a.cityName,
          description: a.description,
          address: a.address,
          image: a.image,
          rating: a.rating,
          reviewCount: a.reviewCount,
          imageAttribution: a.imageAttribution,
        }));
      const effectiveDestination = isMultiDestination
        ? validMultiStops.map(d => d.name).join(' → ')
        : destination;
      const validMultiDays = validMultiStops.reduce((acc, d) => acc + d.stayDays, 0);
      const isBroadMacro = !isMultiDestination && (defaultRegional || isBroadRegionQuery(effectiveDestination) || plannerRadiusKm >= 250);

      const interestTags = CORE_FOCUS_OPTIONS
        .filter(f => selectedFocuses.includes(f.id))
        .flatMap(f => f.tags);

      const payload = {
        startingCity,
        destination: effectiveDestination,
        isMultiDestination,
        isRegionalArea: isBroadMacro || undefined,
        discoveryRadiusKm: !isMultiDestination ? plannerRadiusKm : undefined,
        destinations: isMultiDestination ? validMultiStops : undefined,
        selectedAttractions: selectedNames,
        preselectedPois: preselectedPoisPayload.length > 0 ? preselectedPoisPayload : undefined,
        startDate,
        endDate: isMultiDestination
          ? computeEndDate(startDate, validMultiDays || totalMultiDays)
          : endDate,
        travellersCount,
        travelers: {
          adults: Math.max(1, travellersCount - childrenCount - seniorsCount),
          children: childrenCount,
          seniors: seniorsCount,
        },
        travelStyle: `${selectedFocuses.join(' & ') || 'Balanced & Cultural'}${companyType === 'friends' ? ' (With Friends)' : ''}`,
        pace,
        totalBudget,
        accommodationTier,
        transportPreference,
        dietaryPreference,
        accessibilityNotes,
        wakeTime,
        returnTime,
        avoidPlaces: avoidPlacesInput
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
        interests: interestTags.length > 0 ? interestTags : ['Nature', 'Adventure', 'Spiritual'],
        notes: [customNotes, companyType === 'friends' ? 'Group trip with friends: prioritize social spots, scenic photo points, and budget-split friendly stops.' : ''].filter(Boolean).join(' '),
        language: 'en',
        coordinates: isMultiDestination
          ? (validMultiStops[0]?.coordinates || destinationCoords || undefined)
          : (destinationCoords || undefined)
      };

      const threePlans = await generateThreePlans(payload);
      if (user && !user.isGuest) {
        saveUserTravelPreferences({
          uid: user.uid,
          interests: selectedFocuses,
          preferredPace: pace,
          dietaryPreferences: dietaryPreference,
          accommodationPreferences: accommodationTier,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      const selectedLower = new Set(selectedNames.map(s => s.toLowerCase().trim()));
      const extraFromStep2: DiscoveredPoiItem[] = discoveredAttractions
        .filter(a => a.coordinates && (a.coordinates.lat !== 0 || a.coordinates.lng !== 0))
        .map(a => ({
          id: a.id,
          name: a.name,
          category: a.category,
          touristCategory: a.touristCategory || a.category,
          description: a.description || a.tips || '',
          coordinates: a.coordinates,
          estimatedDurationMinutes: Math.max(45, (parseInt(a.duration, 10) || 2) * 60),
          entryFeeINR: a.entryFee,
          entryFeeUnknown: a.entryFeeUnknown,
          distanceFromHubKm: a.distanceFromHubKm,
          address: a.address,
          city: a.cityName || destination,
          district: a.district,
          state: a.state,
          country: a.country,
          wikipediaUrl: a.wikipediaUrl,
          wikidataId: a.wikidataId,
          officialWebsite: a.officialWebsite,
          openingHours: a.openingHours,
          openingHoursVerified: a.openingHoursVerified,
          whyVisit: a.whyVisit,
          sourceUrls: a.sourceUrls,
          verificationStatus: a.verificationStatus || 'partially_verified',
          ring: (a.distanceFromHubKm ?? 0) <= 15 ? 'local' : (a.distanceFromHubKm ?? 0) <= 60 ? 'nearby' : 'regional',
          weightedScore: a.weightedScore ?? (a.isPriority ? 90 : 75),
          rankReason: a.rankReason || (selectedLower.has(a.name.toLowerCase().trim()) ? 'Selected by you' : 'Discovered in region'),
          rating: a.rating,
          reviewCount: a.reviewCount,
          isUserSelected: selectedLower.has(a.name.toLowerCase().trim()),
          image: a.image,
          imageAttribution: a.imageAttribution,
        }));
      const existingDiscovered: DiscoveredPoiItem[] = [...(threePlans.discoveredPois || [])].map(p => ({
        ...p,
        isUserSelected: Boolean(p.isUserSelected || selectedLower.has(p.name.toLowerCase().trim())),
      }));
      for (const item of extraFromStep2) {
        if (!existingDiscovered.some(e => e.name.toLowerCase().trim() === item.name.toLowerCase().trim())) {
          existingDiscovered.push(item);
        }
      }
      const syncedSelectedNames = Array.from(new Set([
        ...(threePlans.recommended.selectedAttractions || []),
        ...selectedNames,
      ]));
      const attachDiscovery = (plan: any) => ({
        ...plan,
        discoveredPois: existingDiscovered,
        researchReport: threePlans.researchReport || plan.researchReport,
        selectedAttractions: syncedSelectedNames,
      });
      const enrichedPlans = {
        ...threePlans,
        discoveredPois: existingDiscovered,
        recommended: attachDiscovery(threePlans.recommended),
        budgetSmart: attachDiscovery(threePlans.budgetSmart),
        comfortExperience: attachDiscovery(threePlans.comfortExperience),
      };
      setCurrentThreePlans(enrichedPlans);
      setCurrentItinerary(enrichedPlans.recommended);
      navigate(`/trips/${enrichedPlans.recommended.id}`);
    } catch (err) {
      console.error(err);
      setErrorMessage('Could not create plans right now. Please check your connection and try again.');
    } finally {
      clearInterval(interval);
      setLoading(false);
    }
  };

  const stepsList = [
    { id: 1, label: 'Trip & Vibe' },
    { id: 2, label: 'Key Spots & Create' }
  ];

  return (
    <div className="relative min-h-[85vh] pb-24 sm:pb-16 bg-bg overflow-hidden">
      {/* Multi-colour Gradient Header Band */}
      <div className="bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] text-white pb-16 pt-12 sm:pt-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3.5">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[13px] font-bold uppercase tracking-wider text-[#F4D078]">
            <Sparkles className="w-4 h-4 text-[#EA9C3E]" />
            <span>AI Trip Planner • Step {step} of 2</span>
          </span>
          <h1 className="text-h1 font-display text-white tracking-tight">
            Plan Your Journey Effortlessly
          </h1>
          <p className="text-base sm:text-[18px] text-white/90 max-w-2xl mx-auto leading-relaxed">
            Pick your destination, preferences, and favourite spots — we'll craft 3 distinct itineraries with real routes and budgets.
          </p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-9 space-y-6 relative z-10">
        {/* Clean 2-Step Indicator */}
        <Stepper
          steps={stepsList}
          currentStep={step}
          onStepClick={(target) => {
            setDirection(target > step ? 1 : -1);
            setStep(target);
          }}
        />

        {errorMessage && (
          <div className="p-4 rounded-2xl bg-danger/10 border border-danger/30 text-danger text-sm sm:text-base text-center font-semibold">
            {errorMessage}
          </div>
        )}

        <Card variant="surface" padding="lg" className="border-border shadow-elevation-lg relative overflow-hidden">
          <AnimatePresence custom={direction} mode="wait">
            <motion.div
              key={step}
              custom={direction}
              variants={stepDirectionVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="space-y-8"
            >
              {/* ================= STEP 1: DESTINATION, DAYS & 4 CLEAN VIBES ================= */}
              {step === 1 && (
                <div className="space-y-8">
                  {/* Section 1: Where */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <label className="text-lg sm:text-xl font-bold font-display text-text flex items-center gap-2">
                        <MapPin className="w-5 h-5 text-primary" />
                        <span>Where would you like to go?</span>
                      </label>

                      <SegmentedControl
                        options={[
                          { value: 'single', label: 'Single Place' },
                          { value: 'multi', label: 'Multi-City', icon: <Navigation className="w-3.5 h-3.5" /> }
                        ]}
                        value={isMultiDestination ? 'multi' : 'single'}
                        onChange={(val) => setIsMultiDestination(val === 'multi')}
                        size="sm"
                        layoutId="plannerModeSegment"
                      />
                    </div>

                    {!isMultiDestination ? (
                      <div className="space-y-3">
                        <Combobox
                          value={destination}
                          onChange={(val) => {
                            setDestination(val);
                            setDestinationCoords(null);
                          }}
                          onSelect={(place) => {
                            setDestination(place.name);
                            setDestinationCoords({ lat: place.lat, lng: place.lng });
                          }}
                          placeholder="Search any city, hill station, or town (e.g. Varanasi, Matheran, Goa)"
                          leftIcon={<MapPin className="w-5 h-5 text-primary" />}
                        />

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-sm font-semibold text-text-muted mr-1">Popular:</span>
                          {QUICK_DESTINATIONS.map(qd => {
                            const isSelected = destination.toLowerCase() === qd.name.toLowerCase();
                            return (
                              <button
                                key={qd.name}
                                type="button"
                                onClick={() => {
                                  setDestination(qd.name);
                                  setDestinationCoords({ lat: qd.lat, lng: qd.lng });
                                }}
                                className={`px-4 py-2 rounded-full text-[15px] font-semibold border-2 transition-all inline-flex items-center gap-1.5 ${
                                  isSelected
                                    ? 'bg-primary text-on-primary border-primary font-bold shadow-glow-primary'
                                    : 'bg-surface dark:bg-surface-2 text-text-secondary border-border hover:border-border-strong hover:text-text'
                                }`}
                              >
                                {isSelected && <Check className="w-4 h-4 stroke-[2.75]" />}
                                <span>{qd.name}</span>
                                {'isRegion' in qd && qd.isRegion && (
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-primary/12 text-primary'}`}>
                                    Circuit
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {(defaultRegional || isBroadRegionQuery(destination)) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-primary/8 border border-primary/25 text-xs sm:text-sm text-text">
                            <span>
                              <strong>Regional Circuit Mode:</strong> Yatrio automatically discovers multiple hubs across <strong>{destination}</strong> and clusters each day nearby to avoid unrealistic long drives.
                            </span>
                            <button
                              type="button"
                              onClick={() => navigate(`/explore?q=${encodeURIComponent(destination)}`)}
                              className="font-bold text-primary hover:underline shrink-0"
                            >
                              Explore All Hubs →
                            </button>
                          </div>
                        )}

                        {Boolean(searchParams.get('spots')) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-accent/10 border border-accent/30 text-xs sm:text-sm text-text">
                            <span>
                              <strong>Staged from Explore:</strong> Your selected spots for <strong>{destination}</strong> are loaded and ready to schedule or review in Step 2.
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3 bg-surface-2 p-4 sm:p-5 rounded-2xl border border-border">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-text text-base">
                            Multi-City Circuit ({totalMultiDays} Days Total)
                          </span>
                          <Button type="button" variant="primary" size="sm" onClick={addMultiDestination}>
                            <Plus className="w-4 h-4" />
                            <span>Add City</span>
                          </Button>
                        </div>
                        <div className="space-y-2.5">
                          {multiDestinations.map((stop, idx) => (
                            <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                              <span className="w-7 h-7 rounded-full bg-primary text-primary-on flex items-center justify-center font-bold text-sm shrink-0">
                                {idx + 1}
                              </span>
                              <Combobox
                                id={`multi-city-stop-${idx}`}
                                className="flex-1 min-w-[200px] sm:min-w-0"
                                value={stop.name}
                                onChange={(val) =>
                                  setMultiDestinations(prev =>
                                    prev.map((d, i) =>
                                      i === idx ? { ...d, name: val, coordinates: undefined } : d
                                    )
                                  )
                                }
                                onSelect={(place) =>
                                  setMultiDestinations(prev =>
                                    prev.map((d, i) =>
                                      i === idx
                                        ? {
                                            ...d,
                                            name: place.name,
                                            coordinates: { lat: place.lat, lng: place.lng },
                                          }
                                        : d
                                    )
                                  )
                                }
                                placeholder={`Search city ${idx + 1} (e.g. Udaipur, Jaipur, Goa)`}
                                leftIcon={<MapPin className="w-5 h-5 text-primary" />}
                              />
                              <div className="flex items-center gap-1.5 shrink-0 ml-9 sm:ml-0">
                                <input
                                  type="number"
                                  min={1}
                                  max={7}
                                  value={stop.stayDays}
                                  onChange={(e) => updateMultiDays(idx, parseInt(e.target.value) || 1)}
                                  className="w-16 px-2 py-2.5 text-base font-bold text-center rounded-xl bg-surface border border-border text-text"
                                />
                                <span className="text-sm text-text-muted">Days</span>
                              </div>
                              {multiDestinations.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeMultiDestination(idx)}
                                  aria-label={`Remove city ${idx + 1}`}
                                  className="p-2 text-text-muted hover:text-danger"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Section 2: How Long & Travellers */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-border">
                    <div className="space-y-3">
                      <label className="text-lg font-bold font-display text-text flex items-center gap-2">
                        <Calendar className="w-5 h-5 text-primary" />
                        <span>Trip Length</span>
                      </label>

                      {!isMultiDestination && (
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {[1, 2, 3, 4, 5, 7].map(d => (
                            <button
                              key={d}
                              type="button"
                              aria-pressed={durationDays === d}
                              onClick={() => selectDurationDays(d)}
                              className={`py-3 rounded-xl font-bold text-sm sm:text-[15px] border-2 transition-all flex items-center justify-center gap-1.5 ${
                                durationDays === d
                                  ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                                  : 'bg-surface dark:bg-surface-2 text-text-secondary border-border hover:border-border-strong hover:text-text'
                              }`}
                            >
                              {durationDays === d && <Check className="w-4 h-4 stroke-[2.75]" />}
                              <span>{d} {d === 1 ? 'Day' : 'Days'}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <Input
                          type="date"
                          label="Start Date"
                          value={startDate}
                          min={todayStr}
                          onChange={(e) => handleStartDateChange(e.target.value)}
                        />
                        <Input
                          type="date"
                          label="End Date"
                          value={isMultiDestination ? computeEndDate(startDate, totalMultiDays) : endDate}
                          min={startDate || todayStr}
                          disabled={isMultiDestination}
                          onChange={(e) => handleEndDateChange(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="text-lg font-bold font-display text-text flex items-center gap-2">
                        <Users className="w-5 h-5 text-primary" />
                        <span>Who’s Travelling?</span>
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {[
                          { id: 'solo' as const, count: 1, label: 'Solo' },
                          { id: 'couple' as const, count: 2, label: 'Couple / Duo' },
                          { id: 'friends' as const, count: 4, label: 'With Friends' },
                          { id: 'family' as const, count: 5, label: 'Family' }
                        ].map(item => {
                          const isSelected = companyType === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setCompanyType(item.id);
                                setTravellersCount(item.count);
                              }}
                              className={`py-3 px-2.5 rounded-2xl font-bold text-[15px] border-2 transition-all flex items-center justify-center gap-1.5 ${
                                isSelected
                                  ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                                  : 'bg-surface dark:bg-surface-2 text-text-secondary border-border hover:border-border-strong hover:text-text'
                              }`}
                            >
                              {isSelected && <Check className="w-4 h-4 stroke-[2.75]" />}
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {companyType === 'friends' && (
                        <div className="p-3.5 rounded-2xl bg-accent/10 border border-accent/30 flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium text-text">
                            Planning with Friends ({travellersCount} people) — includes per-person cost split & group sharing!
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setTravellersCount(Math.max(2, travellersCount - 1))}
                              className="w-7 h-7 rounded-lg bg-surface border border-border font-bold text-text hover:bg-surface-2"
                            >
                              -
                            </button>
                            <span className="w-6 text-center font-bold text-primary">{travellersCount}</span>
                            <button
                              type="button"
                              onClick={() => setTravellersCount(Math.min(15, travellersCount + 1))}
                              className="w-7 h-7 rounded-lg bg-surface border border-border font-bold text-text hover:bg-surface-2"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="pt-1">
                        <span className="text-[15px] font-semibold text-text block mb-2">Daily Pace</span>
                        <div className="grid grid-cols-3 gap-2.5">
                          {(['relaxed', 'balanced', 'packed'] as const).map(p => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setPace(p)}
                              className={`py-2.5 rounded-2xl border-2 text-center font-bold text-[15px] capitalize transition-all flex items-center justify-center gap-1.5 ${
                                pace === p
                                  ? 'bg-primary border-primary text-on-primary shadow-glow-primary'
                                  : 'bg-surface dark:bg-surface-2 border-border text-text-secondary hover:border-border-strong hover:text-text'
                              }`}
                            >
                              {pace === p && <Check className="w-4 h-4 stroke-[2.75]" />}
                              <span>{p === 'packed' ? 'Active' : p}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Simple Experience Cards */}
                  <div className="space-y-3.5 pt-3 border-t border-border">
                    <div className="flex items-center justify-between">
                      <label className="text-xl font-bold font-display text-text">
                        What kind of experience do you prefer?
                      </label>
                      <span className="text-sm font-medium text-text-muted">Pick 1 or more</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {CORE_FOCUS_OPTIONS.map(opt => {
                        const Icon = opt.icon;
                        const isSelected = selectedFocuses.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleFocus(opt.id)}
                            className={`p-5 rounded-2xl border-2 text-left transition-all flex items-center gap-4 ${
                              isSelected
                                ? 'bg-primary/15 dark:bg-primary/20 border-primary shadow-glow-primary'
                                : 'bg-surface dark:bg-surface-2 border-border hover:border-border-strong hover:bg-surface-2 dark:hover:bg-surface-3'
                            }`}
                          >
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                              isSelected ? 'bg-primary text-on-primary shadow-1' : 'bg-surface-2 dark:bg-surface-3 text-primary'
                            }`}>
                              <Icon className="w-6 h-6" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <strong className="text-[17px] font-bold text-text block">{opt.label}</strong>
                              <span className="text-[15px] text-text-secondary block mt-0.5">{opt.subtitle}</span>
                            </div>
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border-2 transition-all ${
                              isSelected
                                ? 'bg-primary border-primary text-on-primary shadow-1'
                                : 'border-border-strong bg-transparent'
                            }`}>
                              {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Advanced Preferences Toggle (Collapsed by default) */}
                  <div className="pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => setShowAdvanced(prev => !prev)}
                      className="flex items-center gap-2 text-sm font-bold text-primary hover:underline"
                    >
                      {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      <span>More preferences (Departure city, Budget, Stay, Diet & Notes)</span>
                    </button>

                    {showAdvanced && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 p-4 rounded-2xl bg-surface-2 border border-border">
                        <Combobox
                          label="Starting City"
                          value={startingCity}
                          onChange={setStartingCity}
                          onSelect={(place) => setStartingCity(place.name)}
                          placeholder="e.g. New Delhi, Mumbai, Pune"
                          leftIcon={<Compass className="w-4 h-4 text-primary" />}
                        />
                        <Input
                          type="number"
                          step={500}
                          label="Target Budget (INR)"
                          value={totalBudget}
                          onChange={(e) => setTotalBudget(Number(e.target.value))}
                        />
                        <Select
                          label="Stay Tier"
                          value={accommodationTier}
                          onChange={(e) => setAccommodationTier(e.target.value as any)}
                        >
                          <option value="budget">Budget Stays (&lt; ₹1500/night)</option>
                          <option value="mid">Mid-Range Comfort (₹2500 - ₹5000/night)</option>
                          <option value="luxury">Heritage & Luxury Resorts (₹8000+/night)</option>
                        </Select>
                        <Select
                          label="Transport Preference"
                          value={transportPreference}
                          onChange={(e) => setTransportPreference(e.target.value as any)}
                        >
                          <option value="cab">Private Cab</option>
                          <option value="train">Train</option>
                          <option value="flight">Flight</option>
                          <option value="bus">Intercity Bus</option>
                          <option value="rental">Self-Drive / Scooter</option>
                        </Select>
                        <Select
                          label="Food Preference"
                          value={dietaryPreference}
                          onChange={(e) => setDietaryPreference(e.target.value as any)}
                        >
                          <option value="any">No Restrictions</option>
                          <option value="vegetarian">Vegetarian Friendly</option>
                          <option value="vegan">Vegan</option>
                          <option value="jain">Jain Diet</option>
                          <option value="non-veg">Non-Vegetarian / Local Seafood</option>
                        </Select>
                        <Input
                          label="Children (Count)"
                          type="number"
                          min={0}
                          max={Math.max(0, travellersCount - 1)}
                          value={childrenCount}
                          onChange={(e) => setChildrenCount(Math.max(0, parseInt(e.target.value, 10) || 0))}
                        />
                        <Input
                          label="Seniors (Count)"
                          type="number"
                          min={0}
                          max={Math.max(0, travellersCount - 1)}
                          value={seniorsCount}
                          onChange={(e) => setSeniorsCount(Math.max(0, parseInt(e.target.value, 10) || 0))}
                        />
                        <Input
                          label="Preferred Start Time"
                          type="time"
                          value={wakeTime}
                          onChange={(e) => setWakeTime(e.target.value || '08:30')}
                        />
                        <Input
                          label="Return to Stay By"
                          type="time"
                          value={returnTime}
                          onChange={(e) => setReturnTime(e.target.value || '20:30')}
                        />
                        <Input
                          label="Places or Types to Avoid"
                          value={avoidPlacesInput}
                          onChange={(e) => setAvoidPlacesInput(e.target.value)}
                          placeholder="e.g. crowded bazaars, steep climbs"
                        />
                        <Input
                          label="Special Needs or Accessibility Notes"
                          value={customNotes || accessibilityNotes}
                          onChange={(e) => {
                            setCustomNotes(e.target.value);
                            setAccessibilityNotes(e.target.value);
                          }}
                          placeholder="e.g. Seniors friendly, avoid steep climbs"
                        />
                      </div>
                    )}
                  </div>

                  {/* Clean Action Bar */}
                  <div className="pt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => {
                        setDirection(1);
                        setStep(2);
                      }}
                    >
                      <span>Pick Must-See Spots (Optional)</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>

                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      onClick={handleGenerate}
                      className="shadow-glow-primary"
                    >
                      <Sparkles className="w-5 h-5 text-accent" />
                      <span>Create 3 AI Plans ({isMultiDestination ? totalMultiDays : durationDays} Days)</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* ================= STEP 2: EXPLORE-GRADE SPOT DISCOVERY, PRE-SELECTION & GENERATE ================= */}
              {step === 2 && (() => {
                const filteredPlannerAttractions = discoveredAttractions
                  .filter(attr => {
                    if (selectionFilter === 'selected' && !attr.isSelected) return false;
                    if (selectionFilter === 'unselected' && attr.isSelected) return false;
                    if (verifiedOnly && attr.verificationStatus !== 'verified') return false;
                    if (selectedCityFilter !== 'all' && attr.cityName?.toLowerCase() !== selectedCityFilter.toLowerCase()) {
                      return false;
                    }
                    const text = `${attr.category || ''} ${attr.touristCategory || ''} ${attr.name || ''} ${attr.description || ''} ${attr.cityName || ''}`.toLowerCase();
                    const matchesSearch = !attractionSearch.trim() || text.includes(attractionSearch.toLowerCase());
                    let matchesCat = attractionCategory === 'all' || text.includes(attractionCategory);
                    if (!matchesCat && attractionCategory === 'spiritual') {
                      matchesCat = /temple|mandir|ghat|aarti|shrine|mosque|church|stupa|ashram/.test(text);
                    } else if (!matchesCat && attractionCategory === 'heritage') {
                      matchesCat = /fort|palace|museum|stupa|cave|monument|history|mahal|haveli/.test(text);
                    } else if (!matchesCat && attractionCategory === 'nature') {
                      matchesCat = /lake|park|garden|hill|valley|waterfall|point|beach|forest|river/.test(text);
                    } else if (!matchesCat && attractionCategory === 'adventure') {
                      matchesCat = /fort|trek|trail|hill|waterfall|safari|ridge|point|cave/.test(text);
                    } else if (!matchesCat && attractionCategory === 'viewpoint') {
                      matchesCat = /point|viewpoint|sunset|sunrise|peak|plateau|ridge|outlook/.test(text);
                    }
                    return matchesSearch && matchesCat;
                  })
                  .sort((a, b) => {
                    if (plannerSort === 'distance') {
                      return (a.distanceFromHubKm ?? 999) - (b.distanceFromHubKm ?? 999);
                    }
                    if (plannerSort === 'rating') {
                      return (b.rating ?? 0) - (a.rating ?? 0) || (b.weightedScore ?? 0) - (a.weightedScore ?? 0);
                    }
                    if (plannerSort === 'category') {
                      return (a.category || '').localeCompare(b.category || '');
                    }
                    if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
                    if (a.isSelected !== b.isSelected) return a.isSelected ? -1 : 1;
                    return (b.weightedScore ?? 0) - (a.weightedScore ?? 0);
                  });

                const plannerMapMarkers: MapMarkerItem[] = filteredPlannerAttractions
                  .filter(a => a.coordinates && Number.isFinite(a.coordinates.lat) && Number.isFinite(a.coordinates.lng) && (a.coordinates.lat !== 0 || a.coordinates.lng !== 0))
                  .map(a => ({
                    id: a.id,
                    title: `${a.name}${a.isSelected ? ' (Selected)' : ''}`,
                    lat: a.coordinates.lat,
                    lng: a.coordinates.lng,
                    category: a.touristCategory || a.category,
                    description: a.description,
                    whyVisit: a.whyVisit || a.rankReason,
                    address: a.address,
                    city: a.cityName || activeTargetCity,
                    district: a.district,
                    state: a.state,
                    country: a.country,
                    wikipediaUrl: a.wikipediaUrl,
                    wikidataId: a.wikidataId,
                    officialWebsite: a.officialWebsite,
                    openingHours: a.openingHours,
                    openingHoursVerified: a.openingHoursVerified,
                    entryFeeUnknown: a.entryFeeUnknown,
                    cost: a.entryFee,
                    distanceKm: a.distanceFromHubKm,
                    verificationStatus: a.verificationStatus,
                    visitDuration: a.duration,
                    isMustSee: a.isPriority,
                    image: a.image,
                    imageAttribution: a.imageAttribution,
                    sourceUrls: a.sourceUrls,
                    googleMapsUrl: buildGoogleMapsSearchUrl({ name: a.name, address: a.address, city: a.cityName || activeTargetCity, lat: a.coordinates.lat, lng: a.coordinates.lng }) || undefined,
                    markerKind: a.isSelected ? 'user_added' : 'unscheduled',
                  }));

                const unselectedCount = discoveredAttractions.length - selectedAttractionsCount;

                return (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
                    <div>
                      <h3 className="text-xl sm:text-2xl font-bold font-display text-text flex items-center gap-2">
                        <Star className="w-5 h-5 text-accent fill-accent" />
                        <span>Discover & Pick Must-See Spots in {activeTargetCity}</span>
                      </h3>
                      <p className="text-sm sm:text-base text-text-secondary mt-1">
                        Powered by Yatrio Regional Discovery — inspect photos, ratings, verification & distances, select your favorites, and generate 3 tailored routes.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {discoveredAttractions.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setDiscoveredAttractions(prev => prev.map(a => ({ ...a, isSelected: true })))}
                            className="px-3 py-1.5 rounded-xl border border-primary/30 bg-surface hover:bg-primary/10 text-xs font-bold text-primary transition-colors"
                          >
                            Select All ({discoveredAttractions.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setDiscoveredAttractions(prev => prev.map((a, idx) => ({
                              ...a,
                              isSelected: a.verificationStatus === 'verified' && idx < Math.max(durationDays * 4, 10)
                            })))}
                            className="px-3 py-1.5 rounded-xl border border-border bg-surface hover:bg-surface-2 text-xs font-bold text-text transition-colors"
                          >
                            Top Verified
                          </button>
                          {selectedAttractionsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setDiscoveredAttractions(prev => prev.map(a => ({ ...a, isSelected: false })))}
                              className="px-3 py-1.5 rounded-xl border border-border bg-surface hover:bg-surface-2 text-xs font-semibold text-text-secondary transition-colors"
                            >
                              Clear
                            </button>
                          )}
                        </>
                      )}
                      <Badge variant="primary">
                        {selectedAttractionsCount} Selected
                      </Badge>
                    </div>
                  </div>

                  {/* Regional Discovery Verification & Radius Strip */}
                  {regionalMeta?.report && (
                    <div className="p-3.5 rounded-2xl bg-surface-2/80 border border-border space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-bold text-text">
                            <ShieldCheck className="w-4 h-4 text-primary" />
                            <span>Discovery Summary ({regionalMeta.report.effectiveRadiusKm} km):</span>
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface border border-border font-semibold text-text">
                            {regionalMeta.report.uniqueCount} Unique
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#15966A]/15 text-[#15966A] font-bold">
                            {regionalMeta.report.verifiedCount} Verified
                          </span>
                          {regionalMeta.report.partiallyVerifiedCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold">
                              {regionalMeta.report.partiallyVerifiedCount} Partial
                            </span>
                          )}
                          {regionalMeta.report.rejectedCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-danger/10 text-danger font-semibold">
                              {regionalMeta.report.rejectedCount} Filtered Out
                            </span>
                          )}
                        </div>
                        {!isMultiDestination && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-text-muted font-semibold">Radius:</span>
                            {[60, 100, 250, 450].map(km => (
                              <button
                                key={km}
                                type="button"
                                disabled={isLoadingAttractions}
                                onClick={() => {
                                  setPlannerRadiusKm(km);
                                  loadAttractionsForPlanning(km);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                                  plannerRadiusKm === km
                                    ? 'bg-primary text-primary-on border-primary'
                                    : 'bg-surface border-border text-text-secondary hover:text-text'
                                }`}
                              >
                                {km === 450 ? 'Whole Region' : `${km} km`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {regionalMeta.report.citiesCovered?.length > 0 && (
                        <p className="text-[11px] text-text-muted">
                          Areas covered: <strong className="text-text-secondary">{regionalMeta.report.citiesCovered.slice(0, 8).join(', ')}</strong>
                        </p>
                      )}
                      {regionalMeta.report.rejectedDetails && regionalMeta.report.rejectedDetails.length > 0 && (
                        <details className="text-[11px] text-text-muted">
                          <summary className="cursor-pointer font-semibold text-text-secondary hover:text-text">
                            Inspect {regionalMeta.report.rejectedDetails.length} excluded non-tourist / out-of-scope places
                          </summary>
                          <ul className="mt-1.5 space-y-0.5 max-h-28 overflow-y-auto pl-2">
                            {regionalMeta.report.rejectedDetails.slice(0, 15).map((r, idx) => (
                              <li key={idx}><strong className="text-text">{r.name}:</strong> {r.reason}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  )}

                  {/* Search, Selection Filters, Sort, View Mode & Add Custom Spot */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="relative">
                        <Search className="w-4 h-4 text-primary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={attractionSearch}
                          onChange={(e) => setAttractionSearch(e.target.value)}
                          placeholder={`Filter discovered spots in ${activeTargetCity}...`}
                          className="w-full pl-10 pr-4 py-3 rounded-2xl border border-border bg-surface text-sm sm:text-base text-text focus:outline-none focus:ring-2 focus:ring-primary/25"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={customAttractionInput}
                          onChange={(e) => setCustomAttractionInput(e.target.value)}
                          placeholder="Add a specific place by name..."
                          className="flex-1 px-4 py-3 rounded-2xl border border-border bg-surface text-sm sm:text-base text-text focus:outline-none focus:ring-2 focus:ring-primary/25"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomAttraction();
                            }
                          }}
                        />
                        <Button variant="secondary" size="md" onClick={handleAddCustomAttraction}>
                          <Plus className="w-4 h-4" />
                          <span>Add Spot</span>
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {([
                          { id: 'all', label: `All (${discoveredAttractions.length})` },
                          { id: 'selected', label: `Selected (${selectedAttractionsCount})` },
                          { id: 'unselected', label: `Unselected (${unselectedCount})` },
                        ] as const).map(tab => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSelectionFilter(tab.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                              selectionFilter === tab.id
                                ? 'bg-primary text-on-primary border-primary'
                                : 'bg-surface border-border text-text-secondary hover:text-text'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setVerifiedOnly(v => !v)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 transition-colors ${
                            verifiedOnly
                              ? 'bg-[#15966A] text-white border-[#15966A]'
                              : 'bg-surface border-border text-text-secondary hover:text-text'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verified Only</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border bg-surface text-xs">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
                          <select
                            aria-label="Sort discovered attractions"
                            value={plannerSort}
                            onChange={(e) => setPlannerSort(e.target.value as any)}
                            className="bg-transparent font-bold text-text focus:outline-none"
                          >
                            <option value="relevance">Sort: Best Match</option>
                            <option value="distance">Sort: Nearest First</option>
                            <option value="rating">Sort: Highest Rated</option>
                            <option value="category">Sort: Category</option>
                          </select>
                        </div>

                        <div className="inline-flex rounded-xl border border-border bg-surface p-0.5 text-xs font-bold">
                          <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition-colors ${
                              viewMode === 'grid' ? 'bg-primary text-on-primary' : 'text-text-secondary hover:text-text'
                            }`}
                          >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span>Cards</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode('map')}
                            className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition-colors ${
                              viewMode === 'map' ? 'bg-primary text-on-primary' : 'text-text-secondary hover:text-text'
                            }`}
                          >
                            <MapIcon className="w-3.5 h-3.5" />
                            <span>Map ({plannerMapMarkers.length})</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {['all', 'heritage', 'nature', 'spiritual', 'adventure', 'culture', 'viewpoint'].map(cat => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setAttractionCategory(cat)}
                          className={`px-4 py-2 rounded-full text-sm font-bold capitalize border-2 transition-all ${
                            attractionCategory === cat
                              ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                              : 'bg-surface dark:bg-surface-2 text-text-secondary border-border hover:border-border-strong hover:text-text'
                          }`}
                        >
                          {cat === 'all' ? 'All Categories' : cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Attractions Map or Cards */}
                  {isLoadingAttractions ? (
                    <div className="space-y-4 py-4">
                      <p className="text-base font-semibold text-primary text-center animate-pulse">
                        Discovering verified places & photographs near {activeTargetCity}...
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[1, 2, 3, 4, 5, 6].map(i => (
                          <Skeleton key={i} className="h-44 rounded-2xl" />
                        ))}
                      </div>
                    </div>
                  ) : viewMode === 'map' ? (
                    <div className="space-y-3">
                      {plannerMapMarkers.length > 0 ? (
                        <LeafletMap
                          center={(() => {
                            const c = destinationCoords || regionalMeta?.destination?.coordinates || plannerMapMarkers[0];
                            return c ? [c.lat, c.lng] : [25.3176, 82.9739];
                          })()}
                          zoom={plannerRadiusKm >= 200 ? 7 : 11}
                          markers={plannerMapMarkers}
                          selectedMarkerId={selectedMapMarkerId || undefined}
                          onMarkerClick={(m) => setSelectedMapMarkerId(m.id)}
                          onOpenDetails={(m) => {
                            const matched = discoveredAttractions.find(a => a.id === m.id);
                            if (matched) setDetailPlace(toPlaceDetailSeed(matched));
                          }}
                          className="h-[460px] w-full rounded-2xl border border-border overflow-hidden"
                        />
                      ) : (
                        <p className="py-10 text-center text-sm text-text-muted">
                          No mapped coordinates match the current filter. Try switching to Cards view or clearing filters.
                        </p>
                      )}
                      {selectedMapMarkerId && (() => {
                        const sel = discoveredAttractions.find(a => a.id === selectedMapMarkerId);
                        if (!sel) return null;
                        return (
                          <div className="p-3.5 rounded-2xl bg-surface-2 border border-border flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <strong className="text-sm font-bold text-text">{sel.name}</strong>
                              <p className="text-xs text-text-secondary line-clamp-1">{sel.whyVisit || sel.description || sel.address}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setDetailPlace(toPlaceDetailSeed(sel))}
                              >
                                Details
                              </Button>
                              <Button
                                type="button"
                                variant={sel.isSelected ? 'secondary' : 'primary'}
                                size="sm"
                                onClick={() => toggleAttractionSelection(sel.id)}
                              >
                                {sel.isSelected ? 'Selected ✓' : '+ Include Spot'}
                              </Button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[600px] overflow-y-auto pr-1">
                      {isMultiDestination && multiDestinations.length > 1 && (
                        <div className="col-span-full flex flex-wrap items-center gap-2 pb-1">
                          <span className="text-xs font-bold uppercase tracking-wider text-text-muted mr-1">Filter by City:</span>
                          <button
                            type="button"
                            onClick={() => setSelectedCityFilter('all')}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                              selectedCityFilter === 'all'
                                ? 'bg-primary text-primary-on border-primary'
                                : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                            }`}
                          >
                            All Cities ({discoveredAttractions.length})
                          </button>
                          {multiDestinations.map((stop, idx) => {
                            const count = discoveredAttractions.filter(a => a.cityName?.toLowerCase() === stop.name.trim().toLowerCase()).length;
                            return (
                              <button
                                key={`${stop.name}-${idx}`}
                                type="button"
                                onClick={() => setSelectedCityFilter(stop.name.trim())}
                                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                  selectedCityFilter.toLowerCase() === stop.name.trim().toLowerCase()
                                    ? 'bg-primary text-primary-on border-primary'
                                    : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                                }`}
                              >
                                {stop.name || `City ${idx + 1}`} ({count})
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {!isMultiDestination && (() => {
                        const hubNames = Array.from(new Set(discoveredAttractions.map(a => a.cityName).filter(Boolean) as string[])).slice(0, 10);
                        if (hubNames.length <= 1) return null;
                        return (
                          <div className="col-span-full flex flex-wrap items-center gap-2 pb-1">
                            <span className="text-xs font-bold uppercase tracking-wider text-text-muted mr-1">Filter by Hub:</span>
                            <button
                              type="button"
                              onClick={() => setSelectedCityFilter('all')}
                              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                selectedCityFilter === 'all'
                                  ? 'bg-primary text-primary-on border-primary'
                                  : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                              }`}
                            >
                              All Hubs ({discoveredAttractions.length})
                            </button>
                            {hubNames.map((hub) => {
                              const count = discoveredAttractions.filter(a => a.cityName?.toLowerCase() === hub.toLowerCase()).length;
                              return (
                                <button
                                  key={hub}
                                  type="button"
                                  onClick={() => setSelectedCityFilter(hub)}
                                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                    selectedCityFilter.toLowerCase() === hub.toLowerCase()
                                      ? 'bg-primary text-primary-on border-primary'
                                      : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                                  }`}
                                >
                                  {hub} ({count})
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {filteredPlannerAttractions.length === 0 && (
                        <p className="col-span-full py-6 text-center text-base text-text-secondary">
                          No spots match your current filters. Adjust filters or click Generate and regional AI discovery will still craft your full itinerary.
                        </p>
                      )}
                      {filteredPlannerAttractions.slice(0, plannerVisibleCount).map(attr => {
                        const gMapsHref = buildGoogleMapsSearchUrl({
                          name: attr.name,
                          address: attr.address,
                          city: attr.cityName || activeTargetCity,
                          lat: attr.coordinates?.lat,
                          lng: attr.coordinates?.lng,
                        });
                        return (
                        <Card
                          key={attr.id}
                          variant={attr.isSelected ? 'interactive' : 'surface'}
                          padding="none"
                          onClick={() => toggleAttractionSelection(attr.id)}
                          className={`cursor-pointer overflow-hidden transition-all flex flex-col justify-between border-2 ${
                            attr.isSelected
                              ? 'border-primary bg-primary/10 dark:bg-primary/20 shadow-glow-primary'
                              : 'border-border opacity-90 hover:opacity-100'
                          }`}
                        >
                          <div className="h-36 w-full overflow-hidden bg-surface-2 relative flex items-center justify-center">
                            {attr.image ? (
                              <img
                                src={attr.image}
                                alt={attr.name}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div className="flex flex-col items-center justify-center gap-1.5 text-text-muted">
                                <MapPin className="w-6 h-6 text-primary/60" />
                                <span className="text-[11px] font-medium capitalize">{attr.category || 'Attraction'}</span>
                              </div>
                            )}
                            {attr.imageAttribution?.licenseName && (
                              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-medium">
                                {attr.imageAttribution.licenseName}
                              </span>
                            )}
                            <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
                              {attr.cityName && (
                                <span className="px-2 py-0.5 rounded-full bg-black/70 text-white text-[11px] font-bold">
                                  {attr.cityName}
                                </span>
                              )}
                              {attr.matchesPreference && (
                                <span className="px-2 py-0.5 rounded-full bg-[#15966A] text-white text-[11px] font-bold">
                                  Matches Vibe
                                </span>
                              )}
                              {attr.verificationStatus === 'verified' && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-700/90 text-white text-[10px] font-bold">
                                  Verified
                                </span>
                              )}
                            </div>
                            <div className="absolute top-2 right-2 flex items-center gap-1">
                              {attr.distanceFromHubKm !== undefined && (
                                <span className="px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-semibold">
                                  {attr.distanceFromHubKm} km
                                </span>
                              )}
                              {attr.rating !== undefined && attr.rating > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                                  ★ {attr.rating.toFixed(1)}
                                </span>
                              )}
                            </div>
                            {attr.entryFee !== undefined && attr.entryFee > 0 && (
                              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-bold">
                                Entry ~₹{attr.entryFee}
                              </span>
                            )}
                          </div>

                          <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <strong className="text-base font-bold text-text block leading-snug">
                                  {attr.name}
                                </strong>
                                <p className="text-xs sm:text-sm text-text-secondary line-clamp-2 leading-relaxed">
                                  {attr.description || attr.whyVisit || attr.address || 'Worth-visiting regional landmark.'}
                                </p>
                              </div>

                              <motion.button
                                type="button"
                                variants={starBurstVariants}
                                animate={attr.isPriority ? 'active' : 'inactive'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleAttractionPriority(attr.id);
                                }}
                                className={`p-2 rounded-lg shrink-0 ${
                                  attr.isPriority ? 'text-accent bg-accent/15' : 'text-text-muted hover:text-accent'
                                }`}
                                title="Mark as Must-See"
                              >
                                <Star className={`w-4 h-4 ${attr.isPriority ? 'fill-accent' : ''}`} />
                              </motion.button>
                            </div>

                            {/* Quick Inspect / Map / G-Maps Actions */}
                            <div className="flex items-center gap-1.5 flex-wrap pt-0.5" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => setDetailPlace(toPlaceDetailSeed(attr))}
                                className="px-2.5 py-1 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-[11px] font-bold text-text inline-flex items-center gap-1"
                              >
                                <BookOpen className="w-3 h-3 text-primary" />
                                <span>Details</span>
                              </button>
                              {attr.coordinates && (attr.coordinates.lat !== 0 || attr.coordinates.lng !== 0) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMapMarkerId(attr.id);
                                    setViewMode('map');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-[11px] font-bold text-text inline-flex items-center gap-1"
                                >
                                  <Navigation className="w-3 h-3 text-primary" />
                                  <span>On Map</span>
                                </button>
                              )}
                              {gMapsHref && (
                                <a
                                  href={gMapsHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-[11px] font-bold text-[#2594DC] inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>G-Maps</span>
                                </a>
                              )}
                            </div>

                            <div className="flex items-center justify-between text-xs pt-2 border-t border-border-subtle">
                              <span className="px-2.5 py-0.5 rounded-full bg-surface-2 capitalize font-semibold text-text-secondary">
                                {attr.category} • {attr.duration}
                              </span>
                              <span className={`font-bold text-[13.5px] inline-flex items-center gap-1 ${attr.isSelected ? 'text-primary' : 'text-text-muted'}`}>
                                {attr.isSelected && <Check className="w-4 h-4 stroke-[2.75]" />}
                                <span>{attr.isSelected ? 'Included' : 'Tap to include'}</span>
                              </span>
                            </div>
                          </div>
                        </Card>
                        );
                      })}
                      {filteredPlannerAttractions.length > plannerVisibleCount && (
                        <div className="col-span-full flex items-center justify-center gap-3 pt-2 pb-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPlannerVisibleCount(c => c + 24)}
                          >
                            Show More ({filteredPlannerAttractions.length - plannerVisibleCount} remaining)
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setPlannerVisibleCount(filteredPlannerAttractions.length)}
                          >
                            Show All ({filteredPlannerAttractions.length})
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => {
                        setDirection(-1);
                        setStep(1);
                      }}
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back to Basics</span>
                    </Button>

                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      onClick={handleGenerate}
                      className="shadow-glow-primary"
                    >
                      <Sparkles className="w-5 h-5 text-accent" />
                      <span>Generate My 3 Plans ({selectedAttractionsCount} selected)</span>
                    </Button>
                  </div>
                </div>
                );
              })()}
            </motion.div>
          </AnimatePresence>
        </Card>
      </div>

      {/* Generation Loading Modal */}
      <AnimatePresence>
        {loading && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg/90 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-surface border border-border rounded-3xl p-8 shadow-elevation-lg text-center space-y-6"
            >
              <div className="relative w-48 h-24 mx-auto">
                <svg viewBox="0 0 200 100" fill="none" className="w-full h-full">
                  <path d="M20 80 Q60 20 100 60 T180 30" stroke="rgb(var(--border))" strokeWidth="3" strokeDasharray="6 6" />
                  <motion.path
                    d="M20 80 Q60 20 100 60 T180 30"
                    stroke="rgb(var(--primary))"
                    strokeWidth="4"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <circle cx="20" cy="80" r="5" fill="rgb(var(--primary))" />
                  <circle cx="100" cy="60" r="4" fill="rgb(var(--accent))" />
                  <circle cx="180" cy="30" r="6" fill="rgb(var(--primary))" />
                </svg>
              </div>

              <div className="space-y-2">
                <h3 className="text-2xl font-bold font-display text-text">
                  Organizing Your Trip
                </h3>
                <motion.p
                  key={loadingStepIndex}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="text-base text-primary font-semibold min-h-[28px]"
                >
                  {loadingMessages[loadingStepIndex]}
                </motion.p>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2">
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Full Place Detail Drawer/Modal (Reused from Explore) */}
      <PlaceDetailPanel
        place={detailPlace}
        destination={activeTargetCity}
        isAddedToTrip={detailPlace ? discoveredAttractions.some(a => a.id === detailPlace.id && a.isSelected) : false}
        onClose={() => setDetailPlace(null)}
        onFocusOnMap={(_coords, id) => {
          setDetailPlace(null);
          setSelectedMapMarkerId(id);
          setViewMode('map');
        }}
        onAddToTrip={(place) => {
          toggleAttractionSelection(place.id);
        }}
      />
    </div>
  );
};
