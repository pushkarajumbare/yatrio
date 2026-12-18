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
  rating?: number;
  isMustSee?: boolean;
  isAiEstimated?: boolean;
  verified?: boolean;
  locked?: boolean;
  startTime?: string;
  endTime?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  accessibility?: string;
  wikipediaUrl?: string;
  wikidataId?: string;
  officialWebsite?: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  provenance?: Provenance;
  selectionSource?: 'user_selected' | 'ai_recommended' | 'nearby_fallback';
  isUserSelected?: boolean;
  availabilityStatus?: 'verified_accessible' | 'access_info_unavailable' | 'temporarily_closed' | 'seasonal_or_restricted' | 'not_suitable';
  availabilityNote?: string;
  roadDistanceFromHubKm?: number;
  roadDurationFromHubMinutes?: number;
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
  hotelTransitLegs?: {
    toFirstStop?: {
      mode: string;
      distanceKm: number;
      durationMinutes: number;
      from?: string;
      to?: string;
    };
    fromLastStop?: {
      mode: string;
      distanceKm: number;
      durationMinutes: number;
      from?: string;
      to?: string;
    };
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
  generatedAt?: string;
  warnings?: string[];
  generation?: GenerationMetadata;
  quality?: PlanQuality;
  suggestedExtras?: any[];
  discoveredPois?: any[];
  researchReport?: any;
  selectedAttractions?: string[];
  budgetRateBasis?: string;
  permits?: string[];
  seasonWarning?: string;
  classification?: ClassificationResult;
  feasibility?: FeasibilityResult;
  savedHotels?: HotelItem[];
  savedRestaurants?: FoodItem[];
  foodNotes?: string[];
}


export interface ItineraryGenerationRequest {
  startingCity: string;
  destination: string;
  destinations?: DestinationStop[];
  isMultiDestination?: boolean;
  selectedAttractions?: string[];
  startDate: string;
  endDate: string;
  travellersCount: number;
  travelStyle: string;
  pace: 'relaxed' | 'balanced' | 'packed';
  totalBudget?: number;
  accommodationTier?: 'budget' | 'mid' | 'luxury';
  transportPreference?: 'train' | 'flight' | 'bus' | 'cab' | 'rental';
  dietaryPreference?: 'any' | 'vegetarian' | 'vegan' | 'jain' | 'non-veg';
  language?: string;
  accessibilityNotes?: string;
  interests?: string[];
  notes?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  isRegionalArea?: boolean;
  regionRadiusKm?: number;
  bbox?: [number, number, number, number];
  earthLevel?: 'country' | 'region' | 'city';
  preselectedPois?: Poi[];
}

export type PlanType = 'recommended' | 'budgetSmart' | 'comfortExperience';

export interface ThreePlansResult {
  recommended: Itinerary;
  budgetSmart: Itinerary;
  comfortExperience: Itinerary;
  destination: string;
  generatedAt: string;
  currency: string;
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
  source: 'geoapify' | 'osrm' | 'fallback';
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

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  suggestedActions?: string[];
  spotCards?: PlaceItem[];
  weatherCard?: WeatherData;
  itinerarySnippet?: DayPlan;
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

// ==========================================
// V3 BACKEND PLANNING ENGINE TYPES
// ==========================================

export type Archetype = 
  | 'alpine_trek' 
  | 'coastal_beach' 
  | 'wildlife_nature' 
  | 'urban_metro' 
  | 'heritage_cultural';

export interface ClassificationResult {
  primary: Archetype;
  secondary?: Archetype;
  confidence: number;
  signals: string[];
  trekMode: boolean;
  uncertain?: boolean;
  elevationM?: number;
  nearestPeakOrHut?: string;
  source?: 'curated_gazetteer' | 'osm_wikidata' | 'elevation_heuristic' | 'keyword_rule' | 'gemini_fallback';
}

export interface FeasibilityResult {
  ok: boolean;
  severity: 'ok' | 'warning' | 'infeasible';
  reasons: string[];
  alternatives: string[];
  maxAltitudeM?: number;
  minDaysRecommended?: number;
  seasonNotes?: string;
}

export type ProvenanceSource = 
  | 'curated' 
  | 'osm' 
  | 'geoapify' 
  | 'wikidata' 
  | 'wikipedia' 
  | 'wikivoyage' 
  | 'opentripmap' 
  | 'synthesized';

export interface Provenance {
  source: ProvenanceSource;
  verified: boolean;
  confidence: number;
  lastVerified?: string;
  estimated?: boolean;
  reason?: string;
  retrievedAt?: string;
  license?: string;
  notes?: string;
  externalUrl?: string;
}

export interface Poi {
  id: string;
  name: string;
  category: string;
  archetype?: Archetype;
  coordinates: {
    lat: number;
    lng: number;
  };
  elevationM?: number;
  address?: string;
  description: string;
  whyVisit?: string;
  importance?: string;
  isNearbyExcursion?: boolean;
  distanceFromHubKm?: number;
  travelTimeFromHubText?: string;
  bestTimeOfDay?: 'morning' | 'afternoon' | 'evening' | 'anytime';
  estimatedDurationMinutes: number;
  openingHours?: string;
  closingDays?: string[];
  entryFeeINR: number;
  entryFeeUnknown?: boolean;
  openingHoursVerified?: boolean;
  accessibility?: string;
  officialWebsite?: string;
  wikipediaUrl?: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  provenance: Provenance;
  crossRefs?: {
    wikidataQid?: string;
    osmId?: string;
    geoapifyPlaceId?: string;
    wikipediaTitle?: string;
  };
  estimatedFields?: string[];
  score?: number;
  scoreBreakdown?: {
    interestMatch: number;
    notability: number;
    verificationConfidence: number;
    clusterProximity: number;
    timeWindowFit: number;
    diversity: number;
  };
  rating?: number;
  isMustSee?: boolean;
  isLocked?: boolean;
  isUserSelected?: boolean;
  selectionSource?: 'user_selected' | 'ai_recommended';
  availabilityStatus?: 'verified_accessible' | 'access_info_unavailable' | 'temporarily_closed' | 'seasonal_or_restricted' | 'not_suitable';
  availabilityNote?: string;
  roadDistanceFromHubKm?: number;
  roadDurationFromHubMinutes?: number;
  isExternalMajorHub?: boolean;
  tips?: string[];
  dressCode?: string;
  crowdPattern?: string;
  photographyAllowed?: boolean;
  sourceUrl?: string;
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
}

export interface TrailStage {
  from: string;
  to: string;
  distanceKm: number;
  ascentM: number;
  descentM: number;
  startAltM: number;
  endAltM: number;
  typicalHours: number;
  overnight: string;
  hazards?: string[];
  notes?: string;
}

export interface CuratedTrek {
  id: string;
  name: string;
  aliases: string[];
  region: string;
  country: string;
  state?: string;
  trailhead: {
    name: string;
    coordinates: { lat: number; lng: number };
  };
  minDays: number;
  typicalDays: number;
  difficulty: 'Easy' | 'Moderate' | 'Challenging' | 'Strenuous' | 'Extreme';
  maxAltitudeM: number;
  stages: TrailStage[];
  bestSeasons: string[];
  closures?: string[];
  permits: string[];
  typicalFeesINR: number;
  variants?: string[];
  nearestEvacuationPoints: string[];
  verifiedDate: string;
  sourceNote: string;
}

export interface TransitLeg {
  mode: 'Walking' | 'Trail hike' | 'E-Rickshaw' | 'Auto' | 'Metro' | 'Bus' | 'Cab' | 'Ferry' | 'Safari Vehicle' | 'Train' | 'Flight' | string;
  distanceKm: number;
  durationMin: number;
  fromName?: string;
  toName?: string;
  source: 'geoapify' | 'haversine' | 'curated' | 'estimated';
  estimated?: boolean;
}

export interface ScheduledStop {
  placeId: string;
  name: string;
  category: string;
  coordinates: { lat: number; lng: number };
  arrivalTime: string; // "HH:MM"
  departureTime: string; // "HH:MM"
  durationMin: number;
  transitToNext?: TransitLeg;
  costINR: number;
  altitudeM?: number;
  isMustSee?: boolean;
  isLocked?: boolean;
  provenance: Provenance;
  notes?: string;
}

export interface GenerationMetadata {
  source: 'deterministic' | 'ai_enriched' | 'curated';
  confidence: number;
  usedFallback: boolean;
  dataSources: string[];
  attributions: string[];
  generatedAt: string;
  warnings: string[];
}

export interface DisambiguationCandidate {
  id: string;
  name: string;
  adminHierarchy: string;
  country: string;
  state?: string;
  coordinates: { lat: number; lng: number };
  archetype: Archetype;
  description: string;
  wikidataQid?: string;
  osmId?: string;
  matchScore?: number;
}

export interface PlanGenerationResult {
  plans: {
    recommended: Itinerary;
    budgetSmart: Itinerary;
    comfortExperience: Itinerary;
  };
  classification: ClassificationResult;
  feasibility: FeasibilityResult;
  needsDisambiguation?: boolean;
  disambiguationOptions?: DisambiguationCandidate[];
  warnings?: string[];
  generation: GenerationMetadata;
}

export interface NormalizedTripRequest {
  destination: string;
  destinations?: DestinationStop[];
  isMultiDestination?: boolean;
  startingCity: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  travelers: {
    adults: number;
    children: number;
    seniors: number;
  };
  travellersCount: number;
  fitnessLevel: 'beginner' | 'moderate' | 'fit' | 'extreme';
  mobilityNotes?: string;
  budgetTier: 'budget' | 'moderate' | 'luxury';
  totalBudget?: number;
  dietaryPreference: 'any' | 'vegetarian' | 'vegan' | 'jain' | 'non-veg';
  travelStyle?: string;
  interests: string[];
  pace: 'relaxed' | 'balanced' | 'packed';
  transportPreference: 'train' | 'flight' | 'bus' | 'cab' | 'rental' | 'public';
  wakeTime?: string;
  returnTime?: string;
  avoidPlaces?: string[];
  nationality: string;
  language: string;
  selectedAttractions?: string[];
  notes?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  isRegionalArea?: boolean;
  regionRadiusKm?: number;
  bbox?: [number, number, number, number];
  earthLevel?: 'country' | 'region' | 'city';
  preselectedPois?: Poi[];
}

export interface PlanQualityMetrics {
  score: number; // 0-100
  verifiedStopPct: number;
  coveragePct: number;
  backtrackingKm: number;
  backtrackRatio: number;
  totalTransitMin: number;
  totalTravelKm?: number;
  budgetFit: 'Under Budget' | 'Optimal' | 'Over Budget';
  hardRuleViolations: number;
  warnings: string[];
  repairs: string[];
}

