import {
  Activity,
  DayPlan,
  HotelItem,
  HotelSearchRequest,
  HotelSearchResponse,
  NearbyPlaceItem,
  PlaceItem,
  Itinerary
} from '../../types/index.js';
import axios from 'axios';
import { executeGeoapifyPlacesQuery, isGeoapifyAvailable } from '../geoapifyClient.js';
import { isAdministrativeOrBannedEntity } from './placeVerifier.js';
import { tripsStore } from '../tripsStore.js';
import { logger } from '../../utils/logger.js';
import { appCache, LruTtlCache } from '../../utils/cache.js';
import { CURATED_PLACES } from '../../data/curatedPlaces.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { fetchWikipediaPlaces, fetchWikidataAroundPois } from '../wikiService.js';
import { fetchPhotonPlaces } from '../osmService.js';
import { destinationRepository } from '../destinationRepository.js';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function generateBookingPartnerLinks(hotelName: string, destination: string, checkIn: string, checkOut: string, guests: number, rooms: number = 1) {
  const query = `${hotelName}, ${destination}`;
  const bookingCom = `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(query)}&checkin=${checkIn}&checkout=${checkOut}&group_adults=${guests}&no_rooms=${rooms}`;
  const googleHotels = `https://www.google.com/travel/hotels/${encodeURIComponent(destination)}?q=${encodeURIComponent(query)}&dates=${checkIn},${checkOut}&num_guests=${guests}`;
  return { bookingCom, googleHotels };
}

export async function geocodeLocation(query: string, language = 'en'): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const qClean = query.toLowerCase().trim();
  const curatedDest = DESTINATIONS.find(
    d => d.name.toLowerCase() === qClean || qClean.includes(d.name.toLowerCase()) || d.name.toLowerCase().includes(qClean)
  );
  if (curatedDest) {
    return {
      lat: curatedDest.coordinates.lat,
      lng: curatedDest.coordinates.lng,
      displayName: `${curatedDest.name}, ${curatedDest.state}`
    };
  }

  const apiKey = process.env.GEOAPIFY_API_KEY;
  if (apiKey && isGeoapifyAvailable()) {
    try {
      const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(query)}&lang=${encodeURIComponent(language)}&apiKey=${apiKey}`;
      const res = await axios.get(url, { timeout: 4000 });
      if (res.data?.features?.length > 0) {
        const item = res.data.features[0];
        return {
          lat: item.properties.lat,
          lng: item.properties.lon,
          displayName: item.properties.formatted
        };
      }
    } catch (e) {
      logger.debug('Geoapify geocode failed; trying Photon/Nominatim', { provider: 'geoapify', endpoint: '/v1/geocode/search', status: (e as any)?.response?.status, code: (e as any)?.code });
    }
  }

  // Komoot Photon Free OSM Geocoder
  try {
    const pUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1`;
    const pRes = await axios.get(pUrl, {
      headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
      timeout: 3500
    });
    const feat = pRes.data?.features?.[0];
    if (feat?.geometry?.coordinates?.length >= 2) {
      const p = feat.properties || {};
      return {
        lat: Number(feat.geometry.coordinates[1]),
        lng: Number(feat.geometry.coordinates[0]),
        displayName: [p.name, p.city, p.state, p.country].filter(Boolean).join(', ') || query
      };
    }
  } catch {
    // Fallback to Nominatim below
  }

  // OpenStreetMap Nominatim Free Geocoder fallback
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&accept-language=${encodeURIComponent(language)}`;
    const res = await axios.get(url, {
      headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
      timeout: 4000
    });
    if (res.data && res.data.length > 0) {
      return {
        lat: parseFloat(res.data[0].lat),
        lng: parseFloat(res.data[0].lon),
        displayName: res.data[0].display_name
      };
    }
  } catch (err) {
    logger.debug('Nominatim geocode failed', { provider: 'nominatim', endpoint: '/search', status: (err as any)?.response?.status, code: (err as any)?.code });
  }

  return null;
}

export interface ProposedMeal {
  dishOrCuisine: string;
  restaurantName?: string;
  areaName?: string;
  estimatedCost?: number;
}

export interface DayMealInput {
  dayNumber: number;
  activities: Activity[];
  destination: {
    canonicalName: string;
    coordinates: { lat: number; lng: number };
    adminArea?: string;
  };
  proposedMeals?: {
    breakfast?: ProposedMeal;
    lunch?: ProposedMeal;
    dinner?: ProposedMeal;
  };
  dietaryPreference?: string;
  language?: string;
}

export interface MealDetail {
  mealType: 'breakfast' | 'lunch' | 'dinner';
  dish: string;
  restaurantName?: string;
  area: string;
  address?: string;
  distanceKm?: number;
  verified: boolean;
  formattedText: string;
}

export interface DayMealsResult {
  breakfast: string;
  lunch: string;
  dinner: string;
  details: {
    breakfast: MealDetail;
    lunch: MealDetail;
    dinner: MealDetail;
  };
}

export interface StayResolutionInput {
  dayNumber: number;
  activities: Activity[];
  destination: {
    canonicalName: string;
    coordinates: { lat: number; lng: number };
    adminArea?: string;
  };
  budgetTier?: 'all' | 'budget' | 'mid' | 'luxury' | 'moderate';
  language?: string;
  proposedStayArea?: string;
}

export interface StayResolutionResult {
  hotelAreaSuggestion: string;
  centroid: { lat: number; lng: number };
  verifiedHotels: HotelItem[];
  isApproximate: boolean;
}

export interface VerifiedCateringCandidate {
  id: string;
  name: string;
  address: string;
  coordinates: { lat: number; lng: number };
  distanceKm: number;
  isVegetarianFriendly?: boolean;
  isHalalFriendly?: boolean;
  isKosherFriendly?: boolean;
  priceLevel?: string;
  source: 'geoapify' | 'curated';
}

/**
 * Searches real-world catering places around a coordinate using Geoapify Places API.
 * Applies the hard administrative/political entity filter and respects dietary preferences.
 */
export async function fetchNearbyCatering(
  lat: number,
  lng: number,
  radiusM = 3500,
  dietaryPreference = 'any',
  language = 'en'
): Promise<VerifiedCateringCandidate[]> {
  const cacheKey = LruTtlCache.hashKey('catering_search', {
    lat: lat.toFixed(3),
    lng: lng.toFixed(3),
    radiusM,
    dietaryPreference,
    language
  });

  return appCache.dedup(cacheKey, 300, async () => {
    const apiKey = process.env.GEOAPIFY_API_KEY;
    if (!apiKey || !isGeoapifyAvailable() || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return [];
    }

    try {
      const data = await executeGeoapifyPlacesQuery({
        categories: 'catering.restaurant,catering.cafe',
        lon: lng,
        lat,
        radiusM,
        limit: 15,
        timeoutMs: 4000,
        language
      });

      if (!data?.features || data.features.length === 0) {
        return [];
      }

      const candidates: VerifiedCateringCandidate[] = [];

      for (const f of data.features) {
        const p = f.properties;
        if (!p?.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;

        // Hard filter: drop administrative entities, spam, or generic labels
        const filterCheck = isAdministrativeOrBannedEntity(p.name, (p.categories || []).join(' '), p.formatted || '');
        if (filterCheck.isBanned) continue;

        const lowerName = p.name.toLowerCase();
        const lowerCats = (p.categories || []).join(' ').toLowerCase();
        const raw = p.datasource?.raw || {};

        const isVeg =
          lowerCats.includes('vegetarian') ||
          lowerCats.includes('vegan') ||
          lowerName.includes('veg') ||
          lowerName.includes('shakahari') ||
          lowerName.includes('bhojanalaya') ||
          lowerName.includes('bhandar') ||
          lowerName.includes('thali') ||
          lowerName.includes('prasadam') ||
          lowerName.includes('swad') ||
          lowerName.includes('anand') ||
          raw['diet:vegetarian'] === 'yes' ||
          raw.vegetarian === 'yes';

        const isHalal =
          lowerCats.includes('halal') ||
          lowerName.includes('halal') ||
          raw['diet:halal'] === 'yes';

        const isKosher =
          lowerCats.includes('kosher') ||
          lowerName.includes('kosher') ||
          raw['diet:kosher'] === 'yes';

        const distKm = p.distance
          ? Math.round((p.distance / 1000) * 10) / 10
          : haversineKm(lat, lng, p.lat, p.lon);

        candidates.push({
          id: `cat-${p.place_id || `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`}`,
          name: p.name,
          address: p.formatted || p.address_line2 || '',
          coordinates: { lat: p.lat, lng: p.lon },
          distanceKm: distKm,
          isVegetarianFriendly: isVeg,
          isHalalFriendly: isHalal,
          isKosherFriendly: isKosher,
          priceLevel: raw.price_level,
          source: 'geoapify'
        });
      }

      // Prioritize candidates based on dietary preferences
      const normalizedDiet = dietaryPreference.toLowerCase().trim();
      if (['vegetarian', 'vegan', 'jain'].includes(normalizedDiet)) {
        candidates.sort((a, b) => {
          if (a.isVegetarianFriendly && !b.isVegetarianFriendly) return -1;
          if (!a.isVegetarianFriendly && b.isVegetarianFriendly) return 1;
          return a.distanceKm - b.distanceKm;
        });
      } else if (normalizedDiet === 'halal') {
        candidates.sort((a, b) => {
          if (a.isHalalFriendly && !b.isHalalFriendly) return -1;
          if (!a.isHalalFriendly && b.isHalalFriendly) return 1;
          return a.distanceKm - b.distanceKm;
        });
      } else if (normalizedDiet === 'kosher') {
        candidates.sort((a, b) => {
          if (a.isKosherFriendly && !b.isKosherFriendly) return -1;
          if (!a.isKosherFriendly && b.isKosherFriendly) return 1;
          return a.distanceKm - b.distanceKm;
        });
      } else {
        candidates.sort((a, b) => a.distanceKm - b.distanceKm);
      }

      return candidates;
    } catch (err: any) {
      logger.debug('Nearby catering fetch bypassed', {
        provider: 'geoapify',
        endpoint: '/v2/places',
        status: err?.response?.status,
        code: err?.code
      });
      return [];
    }
  });
}

/**
 * Normalizes dish descriptions according to dietary preferences.
 */
function sanitizeDishForDiet(dish: string, dietaryPreference = 'any'): string {
  const d = dish.trim();
  const lower = d.toLowerCase();
  const diet = dietaryPreference.toLowerCase().trim();

  if (['vegetarian', 'vegan', 'jain'].includes(diet)) {
    const nonVegKeywords = ['chicken', 'mutton', 'fish', 'prawn', 'meat', 'beef', 'pork', 'seafood', 'egg'];
    const hasNonVeg = nonVegKeywords.some(k => lower.includes(k));
    if (hasNonVeg) {
      if (diet === 'jain') {
        return 'Authentic Jain-friendly pure vegetarian specialties';
      }
      return 'Authentic regional vegetarian thali & seasonal specialties';
    }
    if (diet === 'jain' && (lower.includes('onion') || lower.includes('garlic') || lower.includes('potato'))) {
      return 'Pure Jain preparation (without root vegetables)';
    }
  }

  if (diet === 'halal' && !lower.includes('halal')) {
    return `${d} (Halal-compliant preparation)`;
  }

  if (diet === 'kosher' && !lower.includes('kosher')) {
    return `${d} (Kosher preparation)`;
  }

  return d;
}

/**
 * 3.1 Meals Verification:
 * Meals come from the planner (dish, cuisine, restaurant when known) and are verified
 * through Geoapify catering search around THAT day's stops (lunch near midday stop, dinner near last stop).
 * - Verified restaurants appear with address and distance: "${dish} at ${restaurant} (${address}, ${dist} km; verified)"
 * - Unverified ones appear strictly as: "${dish} in ${area} (Check locally)"
 * - Respects diet preferences (veg, vegan, jain, halal, kosher, allergies).
 */
export async function verifyMealsForDay(input: DayMealInput): Promise<DayMealsResult> {
  const { activities, destination, proposedMeals, dietaryPreference = 'any', language = 'en' } = input;
  const canonicalDest = destination.canonicalName;

  // 1. Identify anchor points for each meal
  // Lunch anchor: midday stop (middle activity of the day)
  const middayIdx = activities.length > 0 ? Math.floor((activities.length - 1) / 2) : 0;
  const lunchStop = activities[middayIdx];
  const lunchCoords = lunchStop?.coordinates || destination.coordinates;
  const lunchArea = lunchStop?.locationName || destination.adminArea || canonicalDest;

  // Dinner anchor: last stop of the day
  const lastIdx = activities.length > 0 ? activities.length - 1 : 0;
  const dinnerStop = activities[lastIdx];
  const dinnerCoords = dinnerStop?.coordinates || destination.coordinates;
  const dinnerArea = dinnerStop?.locationName || destination.adminArea || canonicalDest;

  // Breakfast anchor: first stop or destination center
  const firstStop = activities[0];
  const breakfastCoords = firstStop?.coordinates || destination.coordinates;
  const breakfastArea = firstStop?.locationName || destination.adminArea || canonicalDest;

  // 2. Fetch verified catering candidates around the meal anchors concurrently
  const [breakfastCatering, lunchCatering, dinnerCatering] = await Promise.all([
    fetchNearbyCatering(breakfastCoords.lat, breakfastCoords.lng, 3500, dietaryPreference, language),
    fetchNearbyCatering(lunchCoords.lat, lunchCoords.lng, 3500, dietaryPreference, language),
    fetchNearbyCatering(dinnerCoords.lat, dinnerCoords.lng, 3500, dietaryPreference, language)
  ]);

  // Helper to verify a single meal item
  const processMeal = (
    mealType: 'breakfast' | 'lunch' | 'dinner',
    proposed: ProposedMeal | undefined,
    defaultDish: string,
    anchorArea: string,
    candidates: VerifiedCateringCandidate[]
  ): MealDetail => {
    const rawDish = proposed?.dishOrCuisine || defaultDish;
    const dish = sanitizeDishForDiet(rawDish, dietaryPreference);
    const area = proposed?.areaName || anchorArea;
    const requestedRestaurant = proposed?.restaurantName?.trim();

    if (requestedRestaurant) {
      // Check if requested restaurant matches any verified catering spot in the area
      const matched = candidates.find(c => {
        const cName = c.name.toLowerCase();
        const rName = requestedRestaurant.toLowerCase();
        return cName.includes(rName) || rName.includes(cName);
      });

      if (matched) {
        return {
          mealType,
          dish,
          restaurantName: matched.name,
          area,
          address: matched.address,
          distanceKm: matched.distanceKm,
          verified: true,
          formattedText: `${dish} at ${matched.name} (${matched.address}, ${matched.distanceKm} km; verified)`
        };
      }

      // If requested restaurant could not be verified by provider data:
      // Show ONLY as "dish + area" with "Check locally"
      return {
        mealType,
        dish,
        area,
        verified: false,
        formattedText: `${dish} in ${area} (Check locally)`
      };
    }

    // No specific restaurant requested by planner:
    // If real verified catering candidates exist near the stop, attach the top verified one!
    if (candidates.length > 0) {
      const topSpot = candidates[0];
      return {
        mealType,
        dish,
        restaurantName: topSpot.name,
        area,
        address: topSpot.address,
        distanceKm: topSpot.distanceKm,
        verified: true,
        formattedText: `${dish} at ${topSpot.name} (${topSpot.address}, ${topSpot.distanceKm} km; verified)`
      };
    }

    // Otherwise, unverified honest fallback
    return {
      mealType,
      dish,
      area,
      verified: false,
      formattedText: `${dish} in ${area} (Check locally)`
    };
  };

  const defaultBreakfast = ['vegetarian', 'vegan', 'jain'].includes(dietaryPreference.toLowerCase())
    ? `Traditional vegetarian morning breakfast`
    : `Authentic regional morning breakfast`;

  const defaultLunch = ['vegetarian', 'vegan', 'jain'].includes(dietaryPreference.toLowerCase())
    ? `Authentic vegetarian regional thali`
    : `Traditional lunch specialties`;

  const defaultDinner = ['vegetarian', 'vegan', 'jain'].includes(dietaryPreference.toLowerCase())
    ? `Regional vegetarian dinner delicacies`
    : `Relaxed regional evening dinner`;

  const breakfastDetail = processMeal('breakfast', proposedMeals?.breakfast, defaultBreakfast, breakfastArea, breakfastCatering);
  const lunchDetail = processMeal('lunch', proposedMeals?.lunch, defaultLunch, lunchArea, lunchCatering);
  const dinnerDetail = processMeal('dinner', proposedMeals?.dinner, defaultDinner, dinnerArea, dinnerCatering);

  return {
    breakfast: breakfastDetail.formattedText,
    lunch: lunchDetail.formattedText,
    dinner: dinnerDetail.formattedText,
    details: {
      breakfast: breakfastDetail,
      lunch: lunchDetail,
      dinner: dinnerDetail
    }
  };
}

/**
 * 3.2 Stays Resolution:
 * Suggests an area near the day's centroid and verified hotels via Geoapify accommodation search.
 * - Never invents business names.
 * - When verified hotels exist, returns the verified property and area.
 * - When nothing verified exists, returns: "${destination} (approximate stay area; verify locally)".
 */
export async function resolveStayForDay(input: StayResolutionInput): Promise<StayResolutionResult> {
  const { activities, destination, budgetTier = 'all', language = 'en' } = input;
  const canonicalDest = destination.canonicalName;

  // 1. Calculate day's centroid coordinates from activities
  let centroid = destination.coordinates;
  if (activities.length > 0) {
    const sumLat = activities.reduce((acc, a) => acc + a.coordinates.lat, 0);
    const sumLng = activities.reduce((acc, a) => acc + a.coordinates.lng, 0);
    centroid = {
      lat: Math.round((sumLat / activities.length) * 10000) / 10000,
      lng: Math.round((sumLng / activities.length) * 10000) / 10000
    };
  }

  const cacheKey = LruTtlCache.hashKey('stay_resolution', {
    lat: centroid.lat.toFixed(3),
    lng: centroid.lng.toFixed(3),
    budgetTier,
    language
  });

  return appCache.dedup(cacheKey, 300, async () => {
    const apiKey = process.env.GEOAPIFY_API_KEY;
    const verifiedHotels: HotelItem[] = [];

    if (apiKey && isGeoapifyAvailable() && Number.isFinite(centroid.lat) && Number.isFinite(centroid.lng)) {
      try {
        const data = await executeGeoapifyPlacesQuery({
          categories: 'accommodation.hotel,accommodation.hostel,accommodation.guest_house,accommodation.motel',
          lon: centroid.lng,
          lat: centroid.lat,
          radiusM: 10000,
          limit: 10,
          timeoutMs: 4500,
          language
        });

        if (data?.features?.length > 0) {
          const nowStr = new Date().toISOString();
          const checkIn = new Date().toISOString().split('T')[0];
          const checkOut = new Date(Date.now() + 86400000).toISOString().split('T')[0];

          for (const f of data.features) {
            const p = f.properties;
            if (!p?.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;

            // Hard filter: drop administrative, spam, or generic labels
            const filterCheck = isAdministrativeOrBannedEntity(p.name, (p.categories || []).join(' '), p.formatted || '');
            if (filterCheck.isBanned) continue;

            const distKm = p.distance
              ? Math.round((p.distance / 100) / 10)
              : haversineKm(centroid.lat, centroid.lng, p.lat, p.lon);

            const isHostel = (p.categories || []).some((c: string) => c.includes('hostel'));
            const isGuesthouse = (p.categories || []).some((c: string) => c.includes('guest_house'));
            const category = isHostel ? 'hostel' : isGuesthouse ? 'guesthouse' : 'hotel';

            const links = generateBookingPartnerLinks(p.name, canonicalDest, checkIn, checkOut, 2, 1);

            verifiedHotels.push({
              id: `geo-hotel-${p.place_id || `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`}`,
              name: p.name,
              category,
              address: p.formatted || p.address_line2 || '',
              city: p.city || canonicalDest,
              country: p.country,
              coordinates: { lat: p.lat, lng: p.lon },
              distanceKmFromCenter: distKm,
              priceLevel: p.datasource?.raw?.price_level || 'moderate',
              rating: typeof p.datasource?.raw?.rating === 'number' ? p.datasource.raw.rating : undefined,
              amenities: Array.isArray(p.facilities) ? p.facilities : undefined,
              source: 'geoapify_listing',
              bookingUrl: links.bookingCom,
              directWebsite: p.datasource?.raw?.website || p.website,
              availabilityStatus: 'check_partner_availability',
              priceRetrievedAt: nowStr
            });
          }
        }
      } catch (err: any) {
        logger.debug('Stay resolution Geoapify search bypassed', {
          provider: 'geoapify',
          endpoint: '/v2/places',
          status: err?.response?.status,
          code: err?.code
        });
      }
    }

    // Filter by budget tier if requested
    let matchedHotels = verifiedHotels;
    if (budgetTier !== 'all') {
      const normalizedTier = budgetTier === 'moderate' ? 'mid' : budgetTier;
      const filtered = verifiedHotels.filter(h => h.priceLevel === normalizedTier || (normalizedTier === 'mid' && (h.priceLevel === 'moderate' || h.priceLevel === 'mid')));
      if (filtered.length > 0) {
        matchedHotels = filtered;
      }
    }

    // Sort by proximity to centroid
    matchedHotels.sort((a, b) => (a.distanceKmFromCenter || 0) - (b.distanceKmFromCenter || 0));

    if (matchedHotels.length > 0) {
      const topHotel = matchedHotels[0];
      const areaDesc = topHotel.address
        ? `${topHotel.name} area (${topHotel.address}) — suggested stay area`
        : `${topHotel.name} area, ${topHotel.city || canonicalDest} — suggested stay area`;

      return {
        hotelAreaSuggestion: areaDesc,
        centroid,
        verifiedHotels: matchedHotels,
        isApproximate: false
      };
    }

    // Derive the specific day hub/city from today's activities instead of showing a whole state name
    const macroDestLow = canonicalDest.toLowerCase().trim();
    const stateLow = (destination.adminArea || '').toLowerCase().trim();
    const specificCityCounts = new Map<string, number>();
    for (const act of activities) {
      const c = (act.city || '').trim();
      const cLow = c.toLowerCase();
      if (c && cLow !== macroDestLow && cLow !== stateLow && c.length >= 3) {
        specificCityCounts.set(c, (specificCityCounts.get(c) || 0) + 1);
      }
    }
    const topSpecificCity = Array.from(specificCityCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    const stayLocalityLabel =
      topSpecificCity ||
      (activities[0]?.title ? `Near ${activities[0].title}` : `${canonicalDest} central hub`);

    // When nothing verified exists, show an honest localized suggested area label
    return {
      hotelAreaSuggestion: `${stayLocalityLabel} (suggested stay area; confirm property locally)`,
      centroid,
      verifiedHotels: [],
      isApproximate: true
    };
  });
}

/**
 * 3.3 Unified Search Layer:
 * Resolves search center from trip's current locations (including customized stops)
 * or explicit coordinates / queries.
 */
export async function resolveSearchAnchor(params: {
  tripId?: string;
  stopId?: string;
  dayNumber?: number;
  lat?: number;
  lng?: number;
  around?: string;
  destination?: string;
  query?: string;
  clientItinerary?: Itinerary;
  language?: string;
}): Promise<{ lat: number; lng: number; source: string; label: string }> {
  // 1. Explicit finite coordinates
  if (typeof params.lat === 'number' && Number.isFinite(params.lat) &&
      typeof params.lng === 'number' && Number.isFinite(params.lng)) {
    return {
      lat: params.lat,
      lng: params.lng,
      source: 'coordinates',
      label: `${params.lat.toFixed(4)}, ${params.lng.toFixed(4)}`
    };
  }

  // 2. Active Trip Itinerary resolution (including customized stops)
  let itinerary: Itinerary | undefined = params.clientItinerary;
  if (!itinerary && params.tripId) {
    const tripRecord = tripsStore.getTrip(params.tripId);
    itinerary = tripRecord?.current;
  }

  if (itinerary) {
    // If stopId is provided, search for the exact stop
    if (params.stopId) {
      for (const day of itinerary.days || []) {
        for (const act of day.activities || []) {
          if (act.id === params.stopId || act.title.toLowerCase() === params.stopId.toLowerCase()) {
            return {
              lat: act.coordinates.lat,
              lng: act.coordinates.lng,
              source: 'trip_stop',
              label: act.title
            };
          }
        }
      }
    }

    // If "around" matches an existing stop name in the itinerary
    if (params.around) {
      const q = params.around.toLowerCase().trim();
      for (const day of itinerary.days || []) {
        for (const act of day.activities || []) {
          const actTitle = act.title.toLowerCase();
          const locName = (act.locationName || '').toLowerCase();
          if (actTitle.includes(q) || q.includes(actTitle) || locName.includes(q) || q.includes(locName)) {
            return {
              lat: act.coordinates.lat,
              lng: act.coordinates.lng,
              source: 'trip_stop_around',
              label: act.title
            };
          }
        }
      }
    }

    // If dayNumber is provided, compute that day's centroid
    if (params.dayNumber && Array.isArray(itinerary.days)) {
      const targetDay = itinerary.days.find(d => d.dayNumber === params.dayNumber);
      if (targetDay && targetDay.activities.length > 0) {
        const sumLat = targetDay.activities.reduce((s, a) => s + a.coordinates.lat, 0);
        const sumLng = targetDay.activities.reduce((s, a) => s + a.coordinates.lng, 0);
        return {
          lat: sumLat / targetDay.activities.length,
          lng: sumLng / targetDay.activities.length,
          source: 'trip_day_centroid',
          label: `Day ${targetDay.dayNumber} centroid`
        };
      }
    }

    // Fall back to itinerary destination coordinates if available
    if (itinerary.destinationDetails?.coordinates) {
      return {
        lat: itinerary.destinationDetails.coordinates.lat,
        lng: itinerary.destinationDetails.coordinates.lng,
        source: 'trip_destination',
        label: itinerary.destination
      };
    }
  }

  // 3. Geocode query string (around / destination / query)
  const queryStr = params.around || params.destination || params.query || 'Varanasi';
  const geocoded = await geocodeLocation(queryStr, params.language || 'en');
  if (geocoded) {
    return {
      lat: geocoded.lat,
      lng: geocoded.lng,
      source: 'geocoded_query',
      label: geocoded.displayName
    };
  }

  // Fallback default coordinates (central India)
  return {
    lat: 25.3176,
    lng: 82.9739,
    source: 'default',
    label: 'Default center'
  };
}

/**
 * Unified Place Search:
 * Used across /api/places/search, /api/places/nearby, and chat tools.
 * Centered on trip locations (including customized stops) with hard administrative filtering.
 */
export async function unifiedSearchPlaces(params: {
  query?: string;
  category?: 'hotel' | 'restaurant' | 'attraction' | 'all';
  lat?: number;
  lng?: number;
  tripId?: string;
  stopId?: string;
  dayNumber?: number;
  around?: string;
  language?: string;
  clientItinerary?: Itinerary;
  limit?: number;
}): Promise<PlaceItem[]> {
  const category = params.category || 'all';
  const language = params.language || 'en';
  const limit = params.limit || 16;

  const anchor = await resolveSearchAnchor(params);

  const cacheKey = LruTtlCache.hashKey('unified_places_search', {
    lat: anchor.lat.toFixed(3),
    lng: anchor.lng.toFixed(3),
    category,
    limit,
    language
  });

  return appCache.dedup(cacheKey, 180, async () => {
    const apiKey = process.env.GEOAPIFY_API_KEY;
    if (apiKey && isGeoapifyAvailable()) {
      const geoCategories =
        category === 'hotel'
          ? 'accommodation.hotel,accommodation.hostel,accommodation.guest_house'
          : category === 'restaurant'
          ? 'catering.restaurant,catering.cafe'
          : category === 'attraction'
          ? 'tourism.sights,tourism.attraction,heritage,natural'
          : 'tourism.sights,tourism.attraction,catering.restaurant,accommodation.hotel';

      try {
        const data = await executeGeoapifyPlacesQuery({
          categories: geoCategories,
          lon: anchor.lng,
          lat: anchor.lat,
          radiusM: 12000,
          limit,
          timeoutMs: 5000,
          language
        });

        if (data?.features && data.features.length > 0) {
          const results: PlaceItem[] = [];

          for (const f of data.features) {
            const p = f.properties;
            if (!p?.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;

            // Hard filter: drop administrative entities, spam, generic labels
            const filterCheck = isAdministrativeOrBannedEntity(p.name, (p.categories || []).join(' '), p.formatted || '');
            if (filterCheck.isBanned) continue;

            const distKm = p.distance
              ? Math.round((p.distance / 1000) * 10) / 10
              : haversineKm(anchor.lat, anchor.lng, p.lat, p.lon);

            let placeCat: PlaceItem['category'] = 'attraction';
            const cats = p.categories || [];
            if (cats.some((c: string) => c.includes('catering.restaurant'))) placeCat = 'restaurant';
            else if (cats.some((c: string) => c.includes('catering.cafe'))) placeCat = 'cafe';
            else if (cats.some((c: string) => c.includes('accommodation'))) placeCat = 'hotel';
            else if (cats.some((c: string) => c.includes('heritage'))) placeCat = 'heritage';
            else if (cats.some((c: string) => c.includes('natural'))) placeCat = 'natural';
            else if (cats.some((c: string) => c.includes('religion'))) placeCat = 'spiritual';

            results.push({
              id: `geo-${p.place_id || `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`}`,
              name: p.name,
              category: placeCat,
              address: p.formatted || p.address_line2 || '',
              coordinates: { lat: p.lat, lng: p.lon },
              distanceKm: distKm,
              rating: typeof p.datasource?.raw?.rating === 'number' ? p.datasource.raw.rating : undefined,
              priceLevel: p.datasource?.raw?.price_level,
              openingHours: p.opening_hours,
              source: 'geoapify'
            });
          }

          if (results.length > 0) {
            return results;
          }
        }
      } catch (err: any) {
        logger.debug('Unified places query bypassed', {
          provider: 'geoapify',
          endpoint: '/v2/places',
          status: err?.response?.status,
          code: err?.code
        });
      }
    }

    // Comprehensive Multi-Source Fallback (Curated, Destination Knowledge, Wikipedia, Curated Places)
    const q = (params.query || params.around || anchor.label || '').toLowerCase().trim();
    const fallbackResults: PlaceItem[] = [];

    // 1. Curated places lookup
    const matchedKey = Object.keys(CURATED_PLACES).find(k => q.includes(k) || k.includes(q));
    if (matchedKey && CURATED_PLACES[matchedKey]) {
      let places = CURATED_PLACES[matchedKey];
      if (category !== 'all') {
        places = places.filter(p => p.category === category || (category === 'restaurant' && p.category === 'cafe'));
      }
      for (const p of places) {
        fallbackResults.push(p);
      }
    }

    // 2. Curated Destinations attractions lookup (e.g. Varanasi, Goa, Jaipur, etc.)
    const matchedDest = DESTINATIONS.find(d => 
      d.name.toLowerCase().includes(q) || 
      q.includes(d.name.toLowerCase()) ||
      (Number.isFinite(anchor.lat) && Number.isFinite(anchor.lng) && haversineKm(anchor.lat, anchor.lng, d.coordinates.lat, d.coordinates.lng) < 35)
    );

    if (matchedDest && matchedDest.attractions && (category === 'all' || category === 'attraction')) {
      for (const attr of matchedDest.attractions) {
        if (!fallbackResults.some(r => r.name.toLowerCase() === attr.name.toLowerCase())) {
          fallbackResults.push({
            id: `curated-${attr.id}`,
            name: attr.name,
            category: 'attraction',
            address: `${attr.name}, ${matchedDest.name}, ${matchedDest.state}`,
            coordinates: attr.coordinates,
            rating: attr.rating || 4.7,
            image: attr.image,
            typicalDuration: attr.estimatedDuration || '2 hours',
            entryFee: attr.entryFee || 0,
            openingHours: attr.openingHours,
            source: 'curated',
            description: attr.description
          });
        }
      }
    }

    // 3. Destination Knowledge Repository verified places
    const destRecord = destinationRepository.getFresh(q);
    if (destRecord?.verifiedPlaces && (category === 'all' || category === 'attraction')) {
      for (const vp of destRecord.verifiedPlaces) {
        if (!fallbackResults.some(r => r.name.toLowerCase() === vp.name.toLowerCase())) {
          fallbackResults.push({
            id: vp.id,
            name: vp.name,
            category: (vp.category as any) || 'attraction',
            address: vp.address || matchedDest?.name || q,
            coordinates: vp.coordinates,
            rating: vp.score ? Math.min(5, Math.max(3, vp.score / 20)) : 4.6,
            typicalDuration: vp.estimatedDurationMinutes ? `${Math.round(vp.estimatedDurationMinutes / 60)} hours` : '2 hours',
            entryFee: vp.entryFeeINR || 0,
            openingHours: vp.openingHours,
            source: 'curated',
            description: vp.description
          });
        }
      }
    }

    // 4. Live Wikipedia geotagged sights for the destination coordinates
    if (Number.isFinite(anchor.lat) && Number.isFinite(anchor.lng) && (category === 'all' || category === 'attraction')) {
      try {
        const wikiPois = await fetchWikipediaPlaces(q || anchor.label || '', anchor.lat, anchor.lng);
        for (const poi of wikiPois) {
          if (!fallbackResults.some(r => r.name.toLowerCase() === poi.name.toLowerCase() || (Math.abs(r.coordinates.lat - poi.coordinates.lat) < 0.002 && Math.abs(r.coordinates.lng - poi.coordinates.lng) < 0.002))) {
            fallbackResults.push({
              id: poi.id,
              name: poi.name,
              category: 'attraction',
              address: poi.address || anchor.label || q,
              coordinates: poi.coordinates,
              rating: 4.6,
              typicalDuration: poi.estimatedDurationMinutes ? `${Math.round(poi.estimatedDurationMinutes / 60)} hours` : '2 hours',
              entryFee: poi.entryFeeINR || 0,
              externalUrl: poi.provenance?.externalUrl,
              source: 'osm',
              description: poi.description
            });
          }
        }
      } catch (err) {
        logger.debug('Wikipedia places fallback bypassed', { q });
      }
    }

    if ((category === 'restaurant' || category === 'all') && fallbackResults.length < 4) {
      try {
        const { searchUnifiedFood } = await import('./stayFoodService.js');
        const foodRes = await searchUnifiedFood({
          destination: params.around || params.query || anchor.label || 'Delhi',
          lat: anchor.lat,
          lng: anchor.lng,
          radiusKm: 10,
        });
        for (const f of foodRes.places) {
          if (!fallbackResults.some((r) => r.name.toLowerCase() === f.name.toLowerCase())) {
            fallbackResults.push({
              id: f.id,
              name: f.name,
              category: f.category === 'cafe' ? 'cafe' : 'restaurant',
              address: f.address,
              coordinates: f.coordinates,
              distanceKm: f.distanceKm,
              rating: f.rating,
              priceLevel: f.priceLevel,
              isVegetarianFriendly: f.dietary.vegetarianOptions ?? undefined,
              openingHours: f.openingHours,
              image: f.image,
              source: f.source === 'curated' ? 'curated' : 'osm',
              externalUrl: f.website,
              description: f.description,
            });
          }
        }
      } catch {
        // stay resilient
      }
    }

    if ((category === 'hotel' || category === 'all') && fallbackResults.length < 4) {
      try {
        const { searchUnifiedStays } = await import('./stayFoodService.js');
        const stayRes = await searchUnifiedStays({
          destination: params.around || params.query || anchor.label || 'Delhi',
          lat: anchor.lat,
          lng: anchor.lng,
          radiusKm: 12,
        });
        for (const h of stayRes.hotels) {
          if (!fallbackResults.some((r) => r.name.toLowerCase() === h.name.toLowerCase())) {
            fallbackResults.push({
              id: h.id,
              name: h.name,
              category: 'hotel',
              address: h.address,
              coordinates: h.coordinates,
              distanceKm: h.distanceKmFromCenter,
              rating: h.rating,
              priceLevel: h.priceLevel,
              image: h.image,
              source: h.source === 'curated' ? 'curated' : 'osm',
              externalUrl: h.bookingUrl || h.directWebsite,
              description: h.description,
            });
          }
        }
      } catch {
        // stay resilient
      }
    }

    if (fallbackResults.length > 0) {
      return fallbackResults.slice(0, limit);
    }

    return [];
  });
}

/**
 * Unified Hotel Search:
 * Used by /api/hotels/search and agent tools.
 * Centered on trip locations (including customized stops) with multi-source discovery and comparison links.
 */
export async function unifiedSearchHotels(req: HotelSearchRequest & {
  tripId?: string;
  stopId?: string;
  dayNumber?: number;
  around?: string;
  clientItinerary?: Itinerary;
  language?: string;
}): Promise<HotelSearchResponse> {
  const { searchUnifiedStays } = await import('./stayFoodService.js');
  return searchUnifiedStays(req);
}

/**
 * Unified Discover Nearby Places:
 * Used across /api/places/nearby and chat assistant.
 * Centered on trip locations (including customized stops) with proximity metrics and smart decision rules.
 */
export async function unifiedFindNearbyPlaces(params: {
  lat?: number;
  lng?: number;
  tripId?: string;
  stopId?: string;
  dayNumber?: number;
  around?: string;
  category?: string;
  remainingMinutes?: number;
  language?: string;
  clientItinerary?: Itinerary;
  excludeNames?: string[];
}): Promise<NearbyPlaceItem[]> {
  const category = params.category || 'all';
  const remainingMinutes = params.remainingMinutes ?? 60;
  const language = params.language || 'en';

  const anchor = await resolveSearchAnchor(params);

  // Exclude stops already scheduled in the trip or previously shown on another day
  const tripRec = params.tripId ? tripsStore.getTrip(params.tripId)?.current : undefined;
  const refItin = params.clientItinerary || tripRec;
  const excludeSet = new Set<string>(
    (params.excludeNames || []).map((n) => n.toLowerCase().trim()).filter(Boolean)
  );
  if (refItin?.days) {
    for (const d of refItin.days) {
      for (const a of d.activities || []) {
        if (a.title) excludeSet.add(a.title.toLowerCase().trim());
      }
    }
  }

  const cacheKey = LruTtlCache.hashKey('unified_nearby_places_v2', {
    lat: anchor.lat.toFixed(3),
    lng: anchor.lng.toFixed(3),
    category,
    remainingMinutes,
    language,
    ex: Array.from(excludeSet).slice(0, 20).sort()
  });

  return appCache.dedup(cacheKey, 120, async () => {
    const apiKey = process.env.GEOAPIFY_API_KEY;
    const places: NearbyPlaceItem[] = [];
    const seenNames = new Set<string>(excludeSet);

    const pushCandidate = (cand: {
      id: string;
      name: string;
      category: PlaceItem['category'];
      address?: string;
      coordinates: { lat: number; lng: number };
      source: PlaceItem['source'];
      verified: boolean;
      verificationReason: string;
      description?: string;
    }) => {
      const cleanLow = (cand.name || '').toLowerCase().trim();
      if (!cleanLow || cleanLow.length < 3 || seenNames.has(cleanLow)) return;
      const filterCheck = isAdministrativeOrBannedEntity(cand.name, cand.category, `${cand.description || ''} ${cand.address || ''}`);
      if (filterCheck.isBanned) return;
      seenNames.add(cleanLow);

      const distKm = haversineKm(anchor.lat, anchor.lng, cand.coordinates.lat, cand.coordinates.lng);
      const estimatedSpeedKmh = distKm <= 1.8 ? 4.5 : 24;
      const travelMins = Math.max(5, Math.round((distKm / estimatedSpeedKmh) * 60));
      const estimatedVisitMins = 40;
      const totalRequiredMins = travelMins + estimatedVisitMins;

      let smartStatus: NearbyPlaceItem['smartStatus'] = 'visit_now';
      let rationale = '';

      if (distKm <= 1.8 && totalRequiredMins <= remainingMinutes + 15) {
        smartStatus = 'visit_now';
        rationale = `Only ${distKm} km away (~${travelMins} min walk). Easy zero-detour stop near today's route.`;
      } else if (distKm <= 12 && totalRequiredMins <= remainingMinutes + 60) {
        smartStatus = 'visit_next';
        rationale = `${distKm} km (~${travelMins} min detour) from today's stop. Fits smoothly next on the same day.`;
      } else {
        smartStatus = 'move_to_another_day';
        rationale = `${distKm} km (~${travelMins} min transit; allow ~${totalRequiredMins} mins). Best added to a lighter day.`;
      }

      places.push({
        id: cand.id,
        name: cand.name,
        category: cand.category,
        address: cand.address || `${Math.round(distKm * 10) / 10} km from current stop`,
        coordinates: cand.coordinates,
        source: cand.source,
        distanceKm: distKm,
        travelTimeMinutes: travelMins,
        smartStatus,
        recommendationRationale: rationale,
        verified: cand.verified,
        verificationReason: cand.verificationReason,
      });
    };

    if (apiKey && isGeoapifyAvailable()) {
      try {
        const geoCategory =
          category === 'restaurant' || category === 'food'
            ? 'catering.restaurant,catering.cafe'
            : category === 'hotel'
            ? 'accommodation.hotel,accommodation.hostel'
            : 'tourism.sights,tourism.attraction,leisure';

        const data = await executeGeoapifyPlacesQuery({
          categories: geoCategory,
          lon: anchor.lng,
          lat: anchor.lat,
          radiusM: 8000,
          limit: 14,
          timeoutMs: 4500,
          language
        });

        if (data?.features?.length > 0) {
          for (const f of data.features) {
            const p = f.properties;
            if (!p?.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
            const isCatering = (p.categories || []).some((c: string) => c.includes('catering'));
            const isAcc = (p.categories || []).some((c: string) => c.includes('accommodation'));
            pushCandidate({
              id: `nearby-${p.place_id || `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`}`,
              name: p.name,
              category: isCatering ? 'restaurant' : isAcc ? 'hotel' : 'attraction',
              address: p.formatted || p.address_line2 || '',
              coordinates: { lat: p.lat, lng: p.lon },
              source: 'geoapify',
              verified: true,
              verificationReason: 'Verified Geoapify listing',
            });
          }
        }
      } catch (err: any) {
        logger.debug('Nearby places Geoapify fetch bypassed; using free Wikidata/Photon fallback', {
          status: err?.response?.status,
          code: err?.code
        });
      }
    }

    // Free multi-source discovery fallback whenever Geoapify is unavailable or returns few attractions
    if (places.length < 6 && category !== 'restaurant' && category !== 'food' && category !== 'hotel') {
      try {
        const [wdList, photonList, wikiList] = await Promise.all([
          fetchWikidataAroundPois(anchor.lat, anchor.lng, 16, 'heritage_cultural').catch(() => []),
          fetchPhotonPlaces(params.around || anchor.label || 'Attraction', anchor.lat, anchor.lng, 14, 'heritage_cultural').catch(() => []),
          fetchWikipediaPlaces(params.around || '', anchor.lat, anchor.lng).catch(() => []),
        ]);

        for (const p of [...wdList, ...photonList, ...wikiList]) {
          if (!p?.name || !p?.coordinates) continue;
          pushCandidate({
            id: p.id || `nearby-free-${p.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
            name: p.name,
            category: 'attraction',
            address: p.address || p.description?.slice(0, 90),
            coordinates: p.coordinates,
            source: (p.provenance?.source as any) || 'osm',
            verified: Boolean(p.provenance?.verified),
            verificationReason: p.provenance?.reason || 'Discovered via Wikidata / OpenStreetMap / Wikipedia',
            description: p.description,
          });
        }
      } catch {
        // Fallback silently continues to curated
      }
    }

    if (places.length === 0) {
      const q = (params.around || anchor.label || '').toLowerCase().trim();
      const matchedKey = Object.keys(CURATED_PLACES).find(k => q.includes(k) || k.includes(q));
      if (matchedKey && CURATED_PLACES[matchedKey]) {
        for (const p of CURATED_PLACES[matchedKey].slice(0, 8)) {
          pushCandidate({
            id: `nearby-${p.id}`,
            name: p.name,
            category: p.category,
            address: p.address,
            coordinates: p.coordinates,
            source: 'curated',
            verified: true,
            verificationReason: 'Verified Yatrio Curated Highlight',
          });
        }
      }
    }

    return places.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 14);
  });
}
