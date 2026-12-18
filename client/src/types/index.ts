export interface Attraction {
  id: string;
  name: string;
  category: 'heritage' | 'nature' | 'adventure' | 'spiritual' | 'culture' | 'leisure';
  description: string;
  estimatedDuration: string; // e.g. "2-3 hours"
  bestTimeToVisit: string;
  image?: string;
  imageAttribution?: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  tips: string[];
  openingHours?: string;
  openingHoursVerified?: boolean;
  entryFee?: number;
  entryFeeUnknown?: boolean;
  separateTicketNote?: string;
  alternatives?: {
    rainyDay?: string;
    ifClosed?: string;
    lowWalking?: string;
  };
  touristRelevanceScore?: number;
  touristCategory?: string;
  selectionSource?: 'user_selected' | 'ai_recommended' | 'nearby_fallback';
  isUserSelected?: boolean;
  availabilityStatus?: 'verified_accessible' | 'access_info_unavailable' | 'temporarily_closed' | 'seasonal_or_restricted' | 'not_suitable';
  availabilityNote?: string;
  roadDistanceFromHubKm?: number;
  roadDurationFromHubMinutes?: number;
  rating?: number;
  isMustSee?: boolean;
}

export interface Destination {
  id: string;
  name: string;
  state: string;
  region: 'North' | 'South' | 'East' | 'West' | 'Central' | 'North-East';
  tagline: string;
  description: string;
  heroImage: string;
  imageAttribution?: string;
  gallery: string[];
  coordinates: {
    lat: number;
    lng: number;
  };
  bestSeason: string;
  idealDurationDays: string;
  budgetTier: 'budget' | 'moderate' | 'luxury';
  estimatedCostPerDay: {
    budget: number;
    moderate: number;
    luxury: number;
  };
  tags: string[];
  attractions: Attraction[];
  aiSummary?: string;
  practicalTips: string[];
}

export interface Activity {
  id: string;
  timeSlot: 'morning' | 'afternoon' | 'evening';
  title: string;
  description: string;
  whyVisit?: string;
  importance?: string;
  isNearbyExcursion?: boolean;
  distanceFromHubKm?: number;
  attractionId?: string;
  locationName: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  duration: string;
  estimatedCost: number; // in INR
  category: 'sightseeing' | 'food' | 'adventure' | 'relaxation' | 'cultural' | 'transit' | 'spiritual';
  travelTimeToNext?: string;
  travelDistanceToNext?: string;
  tips?: string;
  status?: 'pending' | 'completed' | 'skipped';
  openingHours?: string;
  openingHoursVerified?: boolean;
  entryFee?: number;
  entryFeeUnknown?: boolean;
  separateTicketNote?: string;
  alternatives?: {
    rainyDay?: string;
    ifClosed?: string;
    lowWalking?: string;
  };
  touristRelevanceScore?: number;
  touristCategory?: string;
  selectionSource?: 'user_selected' | 'ai_recommended' | 'nearby_fallback';
  isUserSelected?: boolean;
  availabilityStatus?: 'verified_accessible' | 'access_info_unavailable' | 'temporarily_closed' | 'seasonal_or_restricted' | 'not_suitable';
  availabilityNote?: string;
  roadDistanceFromHubKm?: number;
  roadDurationFromHubMinutes?: number;
  rating?: number;
  isMustSee?: boolean;
  isAiEstimated?: boolean;
  verified?: boolean;
  provenance?: {
    source: string;
    verified: boolean;
    confidence?: number;
    retrievedAt?: string;
    reason?: string;
  };
  locked?: boolean;
  startTime?: string;
  endTime?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  accessibility?: string;
  wikipediaUrl?: string;
  wikidataId?: string;
  officialWebsite?: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  image?: string;
  imageAttribution?: {
    sourceProvider?: string;
    sourcePageUrl?: string;
    author?: string;
    licenseName?: string;
    licenseUrl?: string;
    attributionText?: string;
    matchConfidence?: number;
  };
  transitToNext?: {
    mode: string;
    distanceKm: number;
    durationMinutes: number;
  };
}

export interface DayPlan {
  dayNumber: number;
  date?: string;
  theme: string;
  description: string;
  activities: Activity[];
  mealRecommendations: {
    breakfast?: string;
    lunch?: string;
    dinner?: string;
  };
  hotelAreaSuggestion: string;
  dayBudgetEstimate: number;
  destinationCity?: string;
  planningStatus?: 'complete' | 'partially_filled' | 'insufficient_verified_attractions';
  planningStatusNote?: string;
  intercityTransition?: {
    fromCity: string;
    toCity: string;
    distanceKm: number;
    durationHours: number;
    recommendedMode: string;
    estimatedCostINR?: number;
  };
}

export interface TransitTransition {
  fromCity: string;
  toCity: string;
  transferDay: number;
  distanceKm: number;
  durationMinutes: number;
  recommendedMode: string;
  departureTiming: string;
  arrivalSchedule: string;
}

export interface DestinationStop {
  name: string;
  stayDays: number;
  coordinates?: {
    lat: number;
    lng: number;
  };
}

export interface PlanQuality {
  mustSeeCoverage: number;
  totalTravelKm: number;
  totalTravelMinutes: number;
  backtrackingKm: number;
  budgetFit: 'Under Budget' | 'Optimal' | 'Over Budget';
  confidenceScore: number;
}

export interface ItineraryVersion {
  versionId: string;
  timestamp: string;
  action: string;
  itinerary: Itinerary;
}

export interface Itinerary {
  id: string;
  title: string;
  startingCity: string;
  destination: string;
  destinations?: DestinationStop[];
  isMultiDestination?: boolean;
  destinationDetails?: Destination;
  startDate: string;
  endDate: string;
  totalDays: number;
  travellersCount: number;
  travelStyle: string;
  pace: 'relaxed' | 'balanced' | 'packed';
  estimatedTotalBudget: number;
  currency: string;
  budgetBreakdown: {
    transport: number;
    accommodation: number;
    food: number;
    activities: number;
    shopping: number;
    emergencyBuffer: number;
    intercityTravel?: number;
    localTransport?: number;
    fuelTollsParking?: number;
    entryTickets?: number;
    guidedActivities?: number;
    permits?: number;
    miscellaneous?: number;
    lowEstimate?: number;
    recommendedEstimate?: number;
    comfortableEstimate?: number;
  };
  days: DayPlan[];
  transitTransitions?: TransitTransition[];
  weatherForecastSummary?: string;
  packingList: string[];
  aiExplanation?: string;
  createdAt: string;
  isAiGenerated: boolean;
  planType?: PlanType;
  planTag?: string;
  routeDetails?: RouteDetails;
  isSaved?: boolean;
  planQuality?: PlanQuality;
  versionHistory?: ItineraryVersion[];
  customBudget?: any;
  savedHotels?: HotelItem[];
  savedRestaurants?: FoodItem[];
  foodNotes?: string[];
  suggestedExtras?: any[];
  discoveredPois?: DiscoveredPoiItem[];
  researchReport?: RegionalResearchReport;
  selectedAttractions?: string[];
  budgetRateBasis?: string;
}

export interface ItineraryGenerationRequest {
  startingCity: string;
  destination: string;
  destinations?: DestinationStop[];
  isMultiDestination?: boolean;
  isRegionalArea?: boolean;
  discoveryRadiusKm?: number;
  selectedAttractions?: string[];
  preselectedPois?: Array<{
    id?: string;
    name: string;
    category?: string;
    city?: string;
    coordinates: { lat: number; lng: number };
    description?: string;
    address?: string;
    image?: string;
    rating?: number;
    reviewCount?: number;
    imageAttribution?: any;
  }>;
  startDate: string;
  endDate: string;
  travellersCount: number;
  travelStyle: string;
  pace: 'relaxed' | 'balanced' | 'packed';
  totalBudget?: number;
  accommodationTier?: 'budget' | 'mid' | 'luxury';
  transportPreference?: 'train' | 'flight' | 'bus' | 'cab' | 'rental';
  dietaryPreference?: 'any' | 'vegetarian' | 'vegan' | 'jain' | 'non-veg';
  accessibilityNotes?: string;
  interests?: string[];
  wakeTime?: string;
  returnTime?: string;
  avoidPlaces?: string[];
  travelers?: {
    adults: number;
    children: number;
    seniors: number;
  };
  notes?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
}

export type PlanType = 'recommended' | 'budgetSmart' | 'comfortExperience';

export interface RegionalResearchReport {
  proposedCount: number;
  uniqueCount: number;
  duplicateRemovedCount: number;
  verifiedCount: number;
  partiallyVerifiedCount: number;
  unverifiedCount: number;
  rejectedCount: number;
  acceptedCount: number;
  scheduledCount: number;
  acceptedUnscheduledCount: number;
  unknownOpeningHoursCount: number;
  unknownEntryFeesCount: number;
  relevanceScoreDistribution?: {
    high: number;
    moderate: number;
    low: number;
  };
  openingHoursCoveragePercent?: number;
  routeFeasibility?: 'verified' | 'estimated' | 'unfeasible';
  geographicCoverage?: string;
  userSelectionStats?: {
    userSelectedCount: number;
    validatedSelectedCount: number;
    scheduledSelectedCount: number;
    unscheduledSelectedNames: string[];
  };
  rejectedDetails?: Array<{
    name: string;
    reason: string;
    sources?: string[];
  }>;
  rejectionReasons: Record<string, number>;
  citiesCovered: string[];
  effectiveRadiusKm: number;
  providersQueried: string[];
  successfulProviders: string[];
  failedProviders: string[];
  sourceHealth: {
    placesService: 'ok' | 'degraded';
    regionalExcursions: 'ok' | 'degraded';
  };
}

export interface PoiDetailInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  historicalBackground?: string;
  culturalSignificance?: string;
  whyVisit?: string;
  highlights: string[];
  tips: string[];
  latitude: number;
  longitude: number;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  distanceFromDestinationKm?: number;
  wikipediaUrl?: string;
  wikipediaTitle?: string;
  wikipediaAttribution?: string;
  wikidataId?: string;
  wikidataFacts?: {
    architecturalStyle?: string;
    heritageDesignation?: string;
    inception?: string;
    administrativeArea?: string;
    country?: string;
    instanceOf?: string;
  };
  officialWebsite?: string;
  tourismBoardUrl?: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  imageUrl?: string;
  imageAttribution?: PhotoAssetAttribution;
  imageLicense?: string;
  photos: PhotoAssetAttribution[];
  openingHours?: string;
  openingHoursStatus: 'verified' | 'unknown' | 'temporarily_unavailable';
  entryFee?: number;
  entryFeeText?: string;
  entryFeeStatus: 'verified' | 'unknown' | 'temporarily_unavailable';
  visitDuration?: string;
  bestTimeToVisit?: string;
  accessibility?: string;
  nearbyAttractions: Array<{
    id: string;
    name: string;
    category: string;
    distanceKm: number;
    coordinates: { lat: number; lng: number };
    googleMapsUrl?: string;
  }>;
  aiSummary?: {
    text: string;
    isAiAssisted: true;
    groundedInSources: string[];
  };
  sourceUrls: string[];
  verificationStatus: 'verified' | 'partially_verified' | 'unverified' | 'unknown' | 'temporarily_unavailable';
  lastVerifiedAt: string;
}

export interface DiscoveredPoiItem {
  id: string;
  name: string;
  category: string;
  description: string;
  coordinates: { lat: number; lng: number };
  estimatedDurationMinutes: number;
  entryFeeINR?: number;
  distanceFromHubKm?: number;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  wikipediaUrl?: string;
  wikidataId?: string;
  officialWebsite?: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  openingHours?: string;
  accessibility?: string;
  whyVisit?: string;
  importance?: string;
  tips?: string[] | string;
  sourceUrls?: string[];
  retrievedAt?: string;
  verificationStatus: 'verified' | 'partially_verified' | 'unverified' | 'unknown' | 'temporarily_unavailable';
  ring: 'local' | 'nearby' | 'regional';
  weightedScore: number;
  touristRelevanceScore?: number;
  touristCategory?: string;
  entryFeeUnknown?: boolean;
  openingHoursVerified?: boolean;
  rankReason: string;
  rating?: number;
  reviewCount?: number;
  isUserSelected?: boolean;
  image?: string;
  imageAttribution?: {
    sourceProvider?: string;
    author?: string;
    licenseName?: string;
    licenseUrl?: string;
    sourcePageUrl?: string;
    attributionText?: string;
    uploadedAt?: string;
  };
}

export interface ThreePlansResult {
  recommended: Itinerary;
  budgetSmart: Itinerary;
  comfortExperience: Itinerary;
  destination: string;
  generatedAt: string;
  currency: string;
  discoveredPois?: DiscoveredPoiItem[];
  researchReport?: RegionalResearchReport;
  ai?: { available: boolean; reason: 'quota_daily' | 'overloaded' | 'config' | null; resetsAt?: string };
}

export interface WeatherData {
  current: {
    temperature: number;
    humidity: number;
    condition: string;
    weatherCode: number;
    windSpeed: number;
  };
  daily: Array<{
    date: string;
    tempMax: number;
    tempMin: number;
    condition: string;
    precipitationProbability: number;
  }>;
  packingAdvice: string[];
  activityAdvice: string;
  source: string;
}

export interface PlaceItem {
  id: string;
  name: string;
  category: 'attraction' | 'restaurant' | 'cafe' | 'hotel' | 'shopping' | 'natural' | 'heritage' | 'spiritual';
  address: string;
  rating?: number;
  priceLevel?: string;
  isVegetarianFriendly?: boolean;
  coordinates: {
    lat: number;
    lng: number;
  };
  image?: string;
  source: 'geoapify' | 'curated' | 'osm';
  externalUrl?: string;
  openingHours?: string;
  typicalDuration?: string;
  entryFee?: number;
  distanceKm?: number;
  isAiEstimated?: boolean;
  description?: string;
}

export interface NearbyPlaceItem extends PlaceItem {
  distanceKm: number;
  travelTimeMinutes: number;
  smartStatus: 'visit_now' | 'visit_next' | 'move_to_another_day';
  recommendationRationale: string;
  verified?: boolean;
  verificationReason?: string;
}

export interface RouteLeg {
  distanceKm: number;
  durationMinutes: number;
  fromName?: string;
  toName?: string;
}

export interface RouteDetails {
  totalDistanceKm: number;
  totalDurationMinutes: number;
  legs: RouteLeg[];
  coordinates: [number, number][];
  source: 'geoapify' | 'fallback';
}

export interface PhotoAssetAttribution {
  url: string;
  thumbnailUrl?: string;
  sourceProvider?: string;
  sourcePageUrl?: string;
  author?: string;
  licenseName?: string;
  licenseUrl?: string;
  attributionText?: string;
  uploadedAt?: string;
  matchConfidence?: number;
}

export interface HotelSearchRequest {
  destination: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  rooms?: number;
  budgetTier?: 'all' | 'budget' | 'mid' | 'luxury';
  propertyType?: 'all' | 'hotel' | 'guesthouse' | 'resort' | 'boutique' | 'homestay' | 'hostel';
  radiusKm?: number;
  lat?: number;
  lng?: number;
  around?: string;
  tripId?: string;
  stopId?: string;
  dayNumber?: number;
}

export interface HotelItem extends Omit<PlaceItem, 'category' | 'source'> {
  category: string;
  propertyType?: 'hotel' | 'guesthouse' | 'resort' | 'boutique' | 'homestay' | 'hostel';
  source: string;
  provenanceLabel?: string;
  verificationStatus?: 'verified_osm' | 'verified_geoapify' | 'curated_reference' | 'wikipedia_landmark' | 'unverified';
  city?: string;
  country?: string;
  distanceKmFromCenter?: number;
  stars?: number;
  estimatedNightlyRate?: {
    amount: number;
    totalStayAmount?: number;
    nights?: number;
    rooms?: number;
    currency: string;
    symbol?: string;
    isEstimate: boolean;
    basis: string;
    verificationStatus?: 'estimated' | 'partner_verified' | 'unavailable';
  };
  reviewCount?: number;
  estNightly?: number;
  amenities?: string[];
  checkInTime?: string;
  checkOutTime?: string;
  roomInfo?: string;
  guestCapacity?: number;
  phone?: string;
  wikipediaUrl?: string;
  bookingUrl?: string;
  googleHotelsUrl?: string;
  partnerBookingUrl?: string;
  partnerDeepLink?: any;
  imageAttribution?: PhotoAssetAttribution;
  photos?: PhotoAssetAttribution[];
  [key: string]: any;
}

export interface HotelSearchResponse {
  destination: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  guests?: number;
  rooms?: number;
  radiusKm?: number;
  currency?: { currency: string; symbol: string };
  count: number;
  hotels: HotelItem[];
  sourceHealth?: {
    overpass: 'ok' | 'degraded' | 'skipped';
    nominatim: 'ok' | 'degraded' | 'skipped';
    geoapify: 'ok' | 'degraded' | 'skipped';
    curated: 'ok' | 'degraded';
  };
  bookingPartner?: {
    name: string;
    url: string;
  };
  partnerSearchLinks?: {
    bookingCom: string;
    googleHotels: string;
  };
  disclosure?: string;
}

export interface FoodItem {
  id: string;
  name: string;
  category: 'restaurant' | 'cafe' | 'street_food' | 'bakery' | 'food_market' | 'regional_experience';
  cuisines: string[];
  address: string;
  city?: string;
  country?: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  distanceKm?: number;
  description?: string;
  openingHours?: string;
  isOpenNow?: boolean | null;
  rating?: number;
  reviewCount?: number;
  priceLevel?: string;
  estimatedMealCost?: {
    amount: number;
    currency: string;
    symbol: string;
    isEstimate: boolean;
    label: string;
  };
  dietary: {
    vegetarianOptions: boolean | null;
    pureVegVerified: boolean;
    veganOptions: boolean | null;
    nonVegAvailable: boolean | null;
    halal?: boolean | null;
    label: string;
  };
  menuInfo?: string;
  menuUrl?: string;
  website?: string;
  phone?: string;
  image?: string;
  imageAttribution?: PhotoAssetAttribution;
  photos?: PhotoAssetAttribution[];
  source: 'osm' | 'geoapify' | 'nominatim' | 'curated' | 'wikipedia';
  sourceLabel: string;
  verificationStatus: 'verified_osm' | 'verified_geoapify' | 'curated_reference' | 'unverified';
}

export interface FoodSearchRequest {
  destination: string;
  query?: string;
  category?: 'all' | 'restaurant' | 'cafe' | 'street_food' | 'bakery' | 'food_market' | 'regional_experience';
  cuisine?: string;
  radiusKm?: number;
  lat?: number;
  lng?: number;
  around?: string;
  tripId?: string;
  stopId?: string;
  dayNumber?: number;
  vegetarianOnly?: boolean;
  pureVegOnly?: boolean;
  nonVegOnly?: boolean;
  budgetFriendlyOnly?: boolean;
  openNowOnly?: boolean;
}

export interface FoodSearchResponse {
  destination: string;
  coordinates: { lat: number; lng: number };
  radiusKm: number;
  currency: { currency: string; symbol: string };
  count: number;
  places: FoodItem[];
  sourceHealth?: {
    overpass: 'ok' | 'degraded' | 'skipped';
    nominatim: 'ok' | 'degraded' | 'skipped';
    geoapify: 'ok' | 'degraded' | 'skipped';
    curated: 'ok' | 'degraded';
  };
  disclosure: string;
}

export interface SpotPreview {
  name: string;
  category: string;
  address: string;
  coordinates: { lat: number; lng: number };
  image?: string;
  rating?: number;
  duration?: string;
  entryFee?: number;
  bestTime?: string;
  recommendedDay: number;
  timeSlot: 'morning' | 'afternoon' | 'evening';
}

export interface CustomizationResponse {
  updatedItinerary: Itinerary;
  modificationSummary: string;
  changesApplied: string[];
  spotPreview?: SpotPreview;
  languageDetected?: string;
  previousVersionId?: string;
}

export interface ChatCard {
  type: 'place' | 'candidates' | 'draft' | 'options' | 'undo' | string;
  payload: any;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  suggestedActions?: string[];
  spotCards?: PlaceItem[];
  weatherCard?: WeatherData;
  itinerarySnippet?: DayPlan;
  draftCard?: any;
  cards?: ChatCard[];
  isOffline?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string;
  photoURL?: string | null;
  isGuest?: boolean;
}

export interface TravellerExperience {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  destination: string;
  attractionVisited: string;
  tripMonth: string;
  tripYear: number;
  spendingInINR: number;
  transportMode: string;
  crowdingLevel: 'Low' | 'Moderate' | 'High' | 'Overcrowded' | string;
  originalText: string;
  whatWentWell?: string;
  whatToDoDifferently?: string;
  personalTips?: string;
  createdAt: string;
  isAiStructured?: boolean;
  aiStructured?: {
    summary: string;
    keyTakeaways: string[];
    expenseCategory?: string;
    tags: string[];
    suggestedAudience?: string;
  };
  helpfulCount: number;
}

export type EarthGeoLevel = 'country' | 'region' | 'city';

export interface EarthSubArea {
  name: string;
  level: 'region' | 'city';
  tagline: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
}

export interface GeoHierarchyNode {
  id: string;
  level: EarthGeoLevel;
  name: string;
  country: string;
  countryCode: string;
  region?: string;
  city?: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
  boundaryGeoJson?: any;
  subtitle: string;
  description: string;
  recommendedDays: string;
  source: string;
  oceanOrUnresolved?: boolean;
  suggestedSubAreas: EarthSubArea[];
}

export interface FeaturedEarthPin {
  id: string;
  name: string;
  country: string;
  level: EarthGeoLevel;
  tagline: string;
  regionBadge: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
}

export interface EarthSearchCandidate {
  id: string;
  name: string;
  level: EarthGeoLevel;
  country: string;
  countryCode: string;
  region?: string;
  city?: string;
  displayLabel: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
  source: string;
}

export interface EarthDiscoveryResponse {
  area: {
    name: string;
    level: EarthGeoLevel;
    country: string;
    countryCode: string;
    region?: string;
    city?: string;
    coordinates: { lat: number; lng: number };
    bbox?: [number, number, number, number];
    intro: string;
    isBroadRegion: boolean;
    effectiveRadiusKm: number;
    subAreasCovered: string[];
  };
  pois: Array<
    DiscoveredPoiItem & {
      distanceFromCenterKm?: number;
      verificationWarnings?: string[];
      touristCategory?: string;
      touristRelevanceScore?: number;
      weightedScore?: number;
      rankReason?: string;
      wikipediaUrl?: string;
      officialWebsite?: string;
    }
  >;
  summary: {
    totalDiscovered: number;
    verifiedCount: number;
    partiallyVerifiedCount: number;
    rejectedCount: number;
    citiesCovered: string[];
    categories: Array<{ id: string; label: string; count: number }>;
    providersQueried: string[];
    successfulProviders: string[];
    failedProviders: string[];
  };
}
