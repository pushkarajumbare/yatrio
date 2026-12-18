import axios from 'axios';
import {
  FoodItem,
  FoodSearchRequest,
  FoodSearchResponse,
  HotelItem,
  HotelSearchRequest,
  HotelSearchResponse,
  Itinerary,
  PhotoAssetAttribution,
  PlaceItem,
} from '../../types/index.js';
import { appCache, LruTtlCache } from '../../utils/cache.js';
import { logger } from '../../utils/logger.js';
import { executeGeoapifyPlacesQuery, isGeoapifyAvailable } from '../geoapifyClient.js';
import { OVERPASS_MIRRORS } from '../osmService.js';
import { CURATED_STAYS_BY_CITY, CURATED_FOOD_BY_CITY } from '../../data/curatedStaysAndFood.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { CURATED_PLACES } from '../../data/curatedPlaces.js';
import { resolveDestinationGeography } from './destinationResolver.js';
import { isAdministrativeOrBannedEntity } from './placeVerifier.js';
import { enrichPoisWithImages, fetchEntityGallery } from './poiImageService.js';
import {
  generateBookingPartnerLinks,
  haversineKm,
  resolveSearchAnchor,
  unifiedSearchPlaces,
} from './diningAndStays.js';

export interface DateValidationResult {
  valid: boolean;
  error?: string;
  field?: 'checkIn' | 'checkOut';
  checkIn: string;
  checkOut: string;
  nights: number;
}

export function getLocalTodayIsoDate(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function validateStayDates(checkIn?: string, checkOut?: string): DateValidationResult {
  const todayStr = getLocalTodayIsoDate();
  const defaultCheckIn = todayStr;
  const defaultCheckOut = new Date(Date.now() + 2 * 86400000).toLocaleDateString('en-CA');

  const resolvedIn = (checkIn || '').trim() || defaultCheckIn;
  const resolvedOut = (checkOut || '').trim() || defaultCheckOut;

  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoRegex.test(resolvedIn) || isNaN(Date.parse(`${resolvedIn}T00:00:00`))) {
    return {
      valid: false,
      error: 'Please enter a valid check-in date (YYYY-MM-DD).',
      field: 'checkIn',
      checkIn: resolvedIn,
      checkOut: resolvedOut,
      nights: 1,
    };
  }
  if (!isoRegex.test(resolvedOut) || isNaN(Date.parse(`${resolvedOut}T00:00:00`))) {
    return {
      valid: false,
      error: 'Please enter a valid check-out date (YYYY-MM-DD).',
      field: 'checkOut',
      checkIn: resolvedIn,
      checkOut: resolvedOut,
      nights: 1,
    };
  }

  // Strictly reject past dates without silently modifying them
  if (resolvedIn < todayStr) {
    return {
      valid: false,
      error: `Check-in date (${resolvedIn}) cannot be in the past.`,
      field: 'checkIn',
      checkIn: resolvedIn,
      checkOut: resolvedOut,
      nights: 1,
    };
  }

  if (resolvedOut <= resolvedIn) {
    return {
      valid: false,
      error: 'Check-out date must be after the check-in date.',
      field: 'checkOut',
      checkIn: resolvedIn,
      checkOut: resolvedOut,
      nights: 1,
    };
  }

  const diffMs = Date.parse(`${resolvedOut}T00:00:00`) - Date.parse(`${resolvedIn}T00:00:00`);
  const nights = Math.max(1, Math.round(diffMs / 86400000));

  return {
    valid: true,
    checkIn: resolvedIn,
    checkOut: resolvedOut,
    nights,
  };
}

function normalizeNameForDedup(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’"`.,()-]/g, ' ')
    .replace(/\b(hotel|resort|the|and|new delhi|mumbai|pune|goa|jaipur|varanasi|london|paris|tokyo|lonavala|matheran)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function determineCurrencyForDestination(dest: string, resolvedCurrency?: { currency: string; symbol: string }): { currency: string; symbol: string } {
  if (resolvedCurrency?.currency) return resolvedCurrency;
  const d = dest.toLowerCase();
  if (d.includes('tokyo') || d.includes('japan') || d.includes('kyoto') || d.includes('osaka')) {
    return { currency: 'JPY', symbol: '¥' };
  }
  if (d.includes('london') || d.includes('uk') || d.includes('england') || d.includes('edinburgh')) {
    return { currency: 'GBP', symbol: '£' };
  }
  if (d.includes('paris') || d.includes('france') || d.includes('italy') || d.includes('spain') || d.includes('germany')) {
    return { currency: 'EUR', symbol: '€' };
  }
  if (d.includes('new york') || d.includes('usa') || d.includes('united states')) {
    return { currency: 'USD', symbol: '$' };
  }
  return { currency: 'INR', symbol: '₹' };
}

function estimateNightlyAmountInCurrency(
  currency: string,
  tier: 'budget' | 'mid' | 'luxury',
  propertyType: HotelItem['propertyType'],
  stars?: number
): number {
  let effectiveTier = tier;
  if (stars && stars >= 5) effectiveTier = 'luxury';
  else if (stars && stars === 4) effectiveTier = 'mid';
  else if (stars && stars <= 2) effectiveTier = 'budget';
  else if (propertyType === 'hostel' || propertyType === 'homestay') effectiveTier = 'budget';
  else if (propertyType === 'resort' || propertyType === 'boutique') {
    if (effectiveTier === 'budget') effectiveTier = 'mid';
  }

  const baseInr =
    effectiveTier === 'luxury' ? 14500 : effectiveTier === 'mid' ? 5200 : 1850;

  switch (currency) {
    case 'GBP':
      return effectiveTier === 'luxury' ? 320 : effectiveTier === 'mid' ? 135 : 48;
    case 'EUR':
      return effectiveTier === 'luxury' ? 360 : effectiveTier === 'mid' ? 145 : 52;
    case 'USD':
      return effectiveTier === 'luxury' ? 340 : effectiveTier === 'mid' ? 150 : 55;
    case 'JPY':
      return effectiveTier === 'luxury' ? 48000 : effectiveTier === 'mid' ? 18500 : 6200;
    default:
      return baseInr;
  }
}

function estimateMealAmountInCurrency(currency: string, priceLevel?: string): number {
  const level = (priceLevel || '₹₹').length;
  if (currency === 'GBP') return level >= 4 ? 65 : level === 3 ? 35 : level === 2 ? 18 : 9;
  if (currency === 'EUR') return level >= 4 ? 70 : level === 3 ? 38 : level === 2 ? 20 : 10;
  if (currency === 'USD') return level >= 4 ? 75 : level === 3 ? 40 : level === 2 ? 22 : 11;
  if (currency === 'JPY') return level >= 4 ? 9500 : level === 3 ? 4200 : level === 2 ? 1800 : 850;
  return level >= 4 ? 2200 : level === 3 ? 1100 : level === 2 ? 450 : 180;
}

function buildComparisonLinks(
  propertyName: string,
  destination: string,
  checkIn: string,
  checkOut: string,
  guests: number,
  rooms: number
) {
  const { bookingCom, googleHotels } = generateBookingPartnerLinks(
    propertyName,
    destination,
    checkIn,
    checkOut,
    guests,
    rooms
  );
  return { bookingCom, googleHotels };
}

function extractOsmAmenities(tags: Record<string, string>): string[] {
  const list: string[] = [];
  if (tags.internet_access && tags.internet_access !== 'no') list.push('Wi-Fi');
  if (tags.air_conditioning === 'yes') list.push('AC');
  if (tags.swimming_pool === 'yes') list.push('Swimming Pool');
  if (tags.parking && tags.parking !== 'no') list.push('Parking');
  if (tags.wheelchair === 'yes' || tags.wheelchair === 'limited') list.push('Wheelchair Access');
  if (tags.breakfast === 'yes' || tags.breakfast === 'included') list.push('Breakfast Included');
  if (tags.restaurant === 'yes') list.push('On-site Dining');
  if (tags.bar === 'yes') list.push('Lounge / Bar');
  if (tags.spa === 'yes') list.push('Spa');
  if (tags.elevator === 'yes') list.push('Elevator');
  return list;
}

function formatOsmAddress(tags: Record<string, string>, fallbackCity: string): string {
  if (tags['addr:full']) return tags['addr:full'];
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || fallbackCity,
    tags['addr:postcode'],
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : `${fallbackCity}`;
}

function classifyOsmStayType(
  tourismTag: string,
  name: string
): 'hotel' | 'guesthouse' | 'resort' | 'boutique' | 'homestay' | 'hostel' {
  const lower = name.toLowerCase();
  if (lower.includes('homestay') || lower.includes('home stay') || tourismTag === 'apartment' || tourismTag === 'chalet') {
    return 'homestay';
  }
  if (tourismTag === 'hostel' || lower.includes('hostel') || lower.includes('zostel') || lower.includes('pods')) {
    return 'hostel';
  }
  if (tourismTag === 'resort' || lower.includes('resort')) {
    return 'resort';
  }
  if (lower.includes('boutique') || lower.includes('haveli') || lower.includes('palace') || lower.includes('heritage')) {
    return 'boutique';
  }
  if (tourismTag === 'guest_house' || lower.includes('guest house') || lower.includes('guesthouse') || lower.includes('b&b')) {
    return 'guesthouse';
  }
  return 'hotel';
}

function classifyOsmFoodType(
  amenity: string,
  shop: string,
  cuisineStr: string,
  name: string
): FoodItem['category'] {
  const lower = `${amenity} ${shop} ${cuisineStr} ${name}`.toLowerCase();
  if (shop === 'bakery' || shop === 'confectionery' || amenity === 'bakery' || lower.includes('bakery') || lower.includes('boulangerie')) {
    return 'bakery';
  }
  if (amenity === 'cafe' || amenity === 'ice_cream' || lower.includes('cafe') || lower.includes('coffee')) {
    return 'cafe';
  }
  if (amenity === 'food_court' || amenity === 'marketplace' || lower.includes('market') || lower.includes('chowk')) {
    return 'food_market';
  }
  if (
    amenity === 'fast_food' ||
    amenity === 'street_vendor' ||
    lower.includes('chaat') ||
    lower.includes('kachori') ||
    lower.includes('vada pav') ||
    lower.includes('lassi') ||
    lower.includes('street')
  ) {
    return 'street_food';
  }
  return 'restaurant';
}

export function evaluateSimpleOpeningHoursOpenNow(
  openingHours: string | undefined,
  timezone?: string
): boolean | null {
  if (!openingHours) return null;
  const raw = openingHours.trim();
  if (!raw) return null;
  if (raw === '24/7') return true;

  // Determine current local day & minutes-since-midnight at destination timezone
  let dayIdx = new Date().getDay(); // 0=Sun .. 6=Sat
  let currentMinutes = new Date().getHours() * 60 + new Date().getMinutes();

  if (timezone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date());
      const wd = parts.find((p) => p.type === 'weekday')?.value;
      const hr = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
      const min = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
      const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      if (wd && dayMap[wd] !== undefined && !isNaN(hr) && !isNaN(min)) {
        dayIdx = dayMap[wd];
        currentMinutes = hr * 60 + min;
      }
    } catch {
      // keep fallback time
    }
  }

  const osmDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const todayToken = osmDays[dayIdx];

  const segments = raw.split(';').map((s) => s.trim()).filter(Boolean);
  let parsedAny = false;

  for (const seg of segments) {
    const match = seg.match(
      /^(?:([A-Za-z]{2})(?:-([A-Za-z]{2}))?\s+)?(\d{2}):(\d{2})-(\d{2}):(\d{2})(?:,\s*(\d{2}):(\d{2})-(\d{2}):(\d{2}))?$/
    );
    if (!match) continue;
    parsedAny = true;

    const [, startDay, endDay, h1, m1, h2, m2, h3, m3, h4, m4] = match;
    if (startDay) {
      const sIdx = osmDays.indexOf(startDay);
      const eIdx = endDay ? osmDays.indexOf(endDay) : sIdx;
      if (sIdx === -1 || eIdx === -1) continue;
      const inDayRange =
        sIdx <= eIdx ? dayIdx >= sIdx && dayIdx <= eIdx : dayIdx >= sIdx || dayIdx <= eIdx;
      if (!inDayRange) continue;
    }

    const windows: Array<[number, number]> = [
      [parseInt(h1, 10) * 60 + parseInt(m1, 10), parseInt(h2, 10) * 60 + parseInt(m2, 10)],
    ];
    if (h3 && m3 && h4 && m4) {
      windows.push([parseInt(h3, 10) * 60 + parseInt(m3, 10), parseInt(h4, 10) * 60 + parseInt(m4, 10)]);
    }

    for (const [openMin, rawCloseMin] of windows) {
      const closeMin = rawCloseMin <= openMin ? rawCloseMin + 1440 : rawCloseMin;
      const checkMin = currentMinutes < openMin && rawCloseMin <= openMin ? currentMinutes + 1440 : currentMinutes;
      if (checkMin >= openMin && checkMin <= closeMin) {
        return true;
      }
    }
    if (!startDay || startDay === todayToken || endDay) {
      // Matched today's rule but outside window
      return false;
    }
  }

  return parsedAny ? false : null;
}

async function runOverpassQuery(query: string, cacheKey: string, ttlSeconds = 900): Promise<any[]> {
  return appCache.dedup(cacheKey, ttlSeconds, async () => {
    const mirrorRequests = OVERPASS_MIRRORS.map(async (endpoint) => {
      try {
        const res = await axios.post(endpoint, `data=${encodeURIComponent(query)}`, {
          headers: {
            'User-Agent': 'YatrioTravelPlatform/1.0 (https://yatrio.travel)',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          timeout: 5200,
        });
        if (Array.isArray(res.data?.elements) && res.data.elements.length > 0) {
          return res.data.elements as any[];
        }
      } catch {
        // try next mirror
      }
      throw new Error('No Overpass elements');
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<any[]>((resolve) => {
        timer = setTimeout(() => resolve([]), 5500);
      });
      const result = await Promise.race([Promise.any(mirrorRequests).catch(() => []), timeoutPromise]);
      return Array.isArray(result) ? result : [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  });
}

const isGenericOsmPlaceholder = (name: string): boolean =>
  /^(hotel|hotels|hostel|resort|guest\s*house|guesthouse|restaurant|restaurante|cafe|café|bakery|bar|food|dhaba|canteen)\s*\d*$/i.test(
    name.trim()
  );

async function fetchPhotonHospitality(
  kind: 'hotel' | 'restaurant',
  lat: number,
  lng: number,
  maxRadiusKm: number
): Promise<any[]> {
  const cacheKey = LruTtlCache.hashKey('photon_hosp_v1', {
    lat: lat.toFixed(2),
    lng: lng.toFixed(2),
    kind,
    maxRadiusKm,
  });
  return appCache.dedup(cacheKey, 900, async () => {
    const latDelta = Math.max(0.08, Math.min(0.45, maxRadiusKm / 111));
    const lngDelta = Math.max(
      0.08,
      Math.min(0.45, maxRadiusKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180))))
    );
    const bbox = `${(lng - lngDelta).toFixed(4)},${(lat - latDelta).toFixed(4)},${(
      lng + lngDelta
    ).toFixed(4)},${(lat + latDelta).toFixed(4)}`;

    const urls =
      kind === 'hotel'
        ? [
            `https://photon.komoot.io/api/?q=hotel&lat=${lat}&lon=${lng}&bbox=${bbox}&limit=18&osm_tag=tourism:hotel&osm_tag=tourism:guest_house&osm_tag=tourism:hostel`,
            `https://photon.komoot.io/api/?q=resort&lat=${lat}&lon=${lng}&bbox=${bbox}&limit=12&osm_tag=tourism:resort&osm_tag=tourism:guest_house`,
          ]
        : [
            `https://photon.komoot.io/api/?q=restaurant&lat=${lat}&lon=${lng}&bbox=${bbox}&limit=18&osm_tag=amenity:restaurant&osm_tag=amenity:fast_food`,
            `https://photon.komoot.io/api/?q=cafe&lat=${lat}&lon=${lng}&bbox=${bbox}&limit=15&osm_tag=amenity:cafe&osm_tag=amenity:bakery&osm_tag=shop:bakery`,
          ];

    const responses = await Promise.all(
      urls.map((u) =>
        axios
          .get(u, {
            headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (https://yatrio.travel)' },
            timeout: 4500,
          })
          .then((r) => (Array.isArray(r.data?.features) ? r.data.features : []))
          .catch(() => [])
      )
    );

    const merged: any[] = [];
    const seenIds = new Set<string>();
    for (const list of responses) {
      for (const f of list) {
        const coords = f?.geometry?.coordinates;
        const p = f?.properties;
        if (!p?.name || !Array.isArray(coords) || coords.length < 2) continue;
        if (isGenericOsmPlaceholder(p.name)) continue;
        const fLng = Number(coords[0]);
        const fLat = Number(coords[1]);
        if (!Number.isFinite(fLat) || !Number.isFinite(fLng)) continue;
        if (haversineKm(lat, lng, fLat, fLng) > maxRadiusKm) continue;

        const key = `${p.osm_type || 'N'}-${p.osm_id || p.name.toLowerCase()}`;
        if (seenIds.has(key)) continue;
        seenIds.add(key);

        const addrParts = [p.housenumber, p.street, p.district || p.locality, p.city || p.county, p.postcode].filter(Boolean);
        merged.push({
          osm_id: p.osm_id,
          name: p.name,
          type: p.osm_value || kind,
          lat: fLat,
          lon: fLng,
          display_name: addrParts.length > 0 ? addrParts.join(', ') : `${p.name}, ${p.city || p.state || ''}`.trim(),
          address: {
            suburb: p.district || p.locality,
            city: p.city || p.county,
            country: p.country,
          },
          extratags: {},
          _viaPhoton: true,
        });
      }
    }
    return merged;
  });
}

async function fetchNominatimFallback(
  destination: string,
  kind: 'hotel' | 'restaurant',
  lat: number,
  lng: number,
  maxRadiusKm: number
): Promise<any[]> {
  // Prefer Komoot Photon (official OpenStreetMap search API) first, then Nominatim if empty
  const photonHits = await fetchPhotonHospitality(kind, lat, lng, maxRadiusKm);
  if (photonHits.length > 0) return photonHits;

  const cacheKey = LruTtlCache.hashKey('nominatim_hosp_v2', {
    destination: destination.toLowerCase(),
    kind,
  });
  return appCache.dedup(cacheKey, 900, async () => {
    try {
      const query = `${kind} in ${destination}`;
      const viewbox = `${(lng - 0.35).toFixed(3)},${(lat + 0.35).toFixed(3)},${(lng + 0.35).toFixed(3)},${(lat - 0.35).toFixed(3)}`;
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&extratags=1&limit=18&bounded=1&viewbox=${viewbox}`;
      const res = await axios.get(url, {
        headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (https://yatrio.travel)' },
        timeout: 3500,
      });
      if (!Array.isArray(res.data)) return [];
      return res.data.filter((item: any) => {
        const iLat = parseFloat(item.lat);
        const iLng = parseFloat(item.lon);
        const iName = item.name || (item.display_name || '').split(',')[0] || '';
        return (
          iName &&
          !isGenericOsmPlaceholder(iName) &&
          Number.isFinite(iLat) &&
          Number.isFinite(iLng) &&
          haversineKm(lat, lng, iLat, iLng) <= Math.max(maxRadiusKm, 35)
        );
      });
    } catch {
      return [];
    }
  });
}

function findMatchingCuratedCityKey(
  destination: string,
  lat: number,
  lng: number
): string | undefined {
  const q = destination.toLowerCase().trim();
  const keys = Object.keys(CURATED_STAYS_BY_CITY);
  const direct = keys.find((k) => q === k || q.includes(k) || k.includes(q));
  if (direct) return direct;

  // Match geographically only if genuinely inside that city (< 35 km from curated hub)
  for (const dest of DESTINATIONS) {
    const destKey = dest.id.toLowerCase();
    if (CURATED_STAYS_BY_CITY[destKey] && haversineKm(lat, lng, dest.coordinates.lat, dest.coordinates.lng) <= 35) {
      return destKey;
    }
  }
  return undefined;
}

export async function searchUnifiedStays(
  req: HotelSearchRequest & { clientItinerary?: Itinerary; language?: string }
): Promise<HotelSearchResponse> {
  const dateValidation = validateStayDates(req.checkIn, req.checkOut);
  if (!dateValidation.valid) {
    const err: any = new Error(dateValidation.error || 'Invalid stay dates');
    err.status = 400;
    err.field = dateValidation.field;
    throw err;
  }

  const destination = (req.destination || '').trim() || 'Delhi';
  const guests = Math.max(1, Number(req.guests || 2));
  const rooms = Math.max(1, Number(req.rooms || 1));
  const budgetTier = req.budgetTier || 'all';
  const propertyTypeFilter = req.propertyType || 'all';
  const radiusKm = Math.max(2, Math.min(50, Number(req.radiusKm || 15)));
  const radiusM = Math.min(20000, Math.round(radiusKm * 1000));

  const [rawAnchor, geoResolved] = await Promise.all([
    resolveSearchAnchor({ ...req, destination }),
    resolveDestinationGeography(destination, req.language || 'en').catch(() => null),
  ]);
  const anchor =
    rawAnchor.source === 'default' && geoResolved?.coordinates
      ? {
          lat: geoResolved.coordinates.lat,
          lng: geoResolved.coordinates.lng,
          source: 'geo_resolved',
          label: geoResolved.canonicalName || destination,
        }
      : rawAnchor;

  const currencyInfo = determineCurrencyForDestination(destination, geoResolved?.currency);
  const cacheKey = LruTtlCache.hashKey('unified_stays_v2', {
    lat: anchor.lat.toFixed(3),
    lng: anchor.lng.toFixed(3),
    dest: destination.toLowerCase(),
    radiusM,
  });

  const cachedStaysData = await appCache.dedup(cacheKey, 600, async () => {
    let overpassStatus: 'ok' | 'degraded' | 'skipped' = 'ok';
    let geoapifyStatus: 'ok' | 'degraded' | 'skipped' = isGeoapifyAvailable() ? 'ok' : 'skipped';
    let nominatimStatus: 'ok' | 'degraded' | 'skipped' = 'skipped';

    const overpassQl = `[out:json][timeout:18];
(
  node["tourism"~"hotel|guest_house|resort|hostel|motel|apartment|chalet"](around:${radiusM},${anchor.lat},${anchor.lng});
  way["tourism"~"hotel|guest_house|resort|hostel|motel|apartment|chalet"](around:${radiusM},${anchor.lat},${anchor.lng});
);
out center tags 35;`;

    const [geoapifyRes, osmElements, nomElements] = await Promise.all([
      isGeoapifyAvailable()
        ? executeGeoapifyPlacesQuery({
            categories: 'accommodation.hotel,accommodation.hostel,accommodation.guest_house,accommodation.motel',
            lon: anchor.lng,
            lat: anchor.lat,
            radiusM,
            limit: 20,
            timeoutMs: 5000,
            language: req.language,
          }).catch(() => {
            geoapifyStatus = 'degraded';
            return null;
          })
        : Promise.resolve(null),
      runOverpassQuery(overpassQl, `osm_stays_${anchor.lat.toFixed(2)}_${anchor.lng.toFixed(2)}_${radiusM}`),
      anchor.source !== 'default'
        ? fetchNominatimFallback(destination, 'hotel', anchor.lat, anchor.lng, radiusKm)
        : Promise.resolve([] as any[]),
    ]);

    if (osmElements.length === 0) overpassStatus = 'degraded';

    const rawList: Array<{
      id: string;
      name: string;
      propertyType: 'hotel' | 'guesthouse' | 'resort' | 'boutique' | 'homestay' | 'hostel';
      address: string;
      city: string;
      country?: string;
      coordinates: { lat: number; lng: number };
      distanceKm: number;
      description: string;
      priceTier: 'budget' | 'mid' | 'luxury';
      stars?: number;
      rating?: number;
      reviewCount?: number;
      amenities: string[];
      checkInTime?: string;
      checkOutTime?: string;
      roomInfo?: string;
      guestCapacity?: number;
      phone?: string;
      directWebsite?: string;
      wikipediaSlug?: string;
      source: string;
      provenanceLabel: string;
      verificationStatus: HotelItem['verificationStatus'];
      image?: string;
    }> = [];

    // 1. Parse Geoapify features if available
    if (geoapifyRes?.features?.length) {
      for (const f of geoapifyRes.features) {
        const p = f.properties || {};
        if (!p.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
        if (isAdministrativeOrBannedEntity(p.name, (p.categories || []).join(' '), p.formatted || '').isBanned) continue;
        const cats = (p.categories || []).join(' ');
        const propType = classifyOsmStayType(
          cats.includes('hostel') ? 'hostel' : cats.includes('guest_house') ? 'guest_house' : 'hotel',
          p.name
        );
        rawList.push({
          id: `geo-stay-${p.place_id || `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`}`,
          name: p.name,
          propertyType: propType,
          address: p.formatted || p.address_line2 || destination,
          city: p.city || destination,
          country: p.country || geoResolved?.country,
          coordinates: { lat: p.lat, lng: p.lon },
          distanceKm: p.distance ? Math.round((p.distance / 1000) * 10) / 10 : haversineKm(anchor.lat, anchor.lng, p.lat, p.lon),
          description: `${propType.charAt(0).toUpperCase() + propType.slice(1)} located in ${p.city || destination}.`,
          priceTier: p.datasource?.raw?.price_level === 'luxury' ? 'luxury' : p.datasource?.raw?.price_level === 'budget' ? 'budget' : 'mid',
          rating: typeof p.datasource?.raw?.rating === 'number' ? p.datasource.raw.rating : undefined,
          amenities: Array.isArray(p.facilities) ? p.facilities : [],
          directWebsite: p.datasource?.raw?.website || p.website,
          source: 'geoapify_listing',
          provenanceLabel: 'Geoapify Verified Listing',
          verificationStatus: 'verified_geoapify',
          image: p.datasource?.raw?.image,
        });
      }
    }

    // 2. Parse OpenStreetMap Overpass properties
    for (const el of osmElements) {
      const tags = el.tags || {};
      const name = (tags['name:en'] || tags.name || '').trim();
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      if (!name || !Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
      if (isAdministrativeOrBannedEntity(name, tags.tourism || '', formatOsmAddress(tags, destination)).isBanned) continue;

      const propType = classifyOsmStayType(tags.tourism || 'hotel', name);
      const starsNum = tags.stars ? parseInt(tags.stars, 10) : undefined;
      const stars = starsNum && !isNaN(starsNum) && starsNum >= 1 && starsNum <= 5 ? starsNum : undefined;
      const amenities = extractOsmAmenities(tags);
      const roomsNum = tags.rooms ? parseInt(tags.rooms, 10) : undefined;
      const bedsNum = tags.beds ? parseInt(tags.beds, 10) : undefined;
      const wikipediaTag = typeof tags.wikipedia === 'string' && tags.wikipedia.startsWith('en:')
        ? tags.wikipedia.slice(3).replace(/\s+/g, '_')
        : undefined;

      rawList.push({
        id: `osm-stay-${el.type}-${el.id}`,
        name,
        propertyType: propType,
        address: formatOsmAddress(tags, destination),
        city: tags['addr:city'] || destination,
        country: tags['addr:country'] || geoResolved?.country,
        coordinates: { lat: pLat, lng: pLng },
        distanceKm: haversineKm(anchor.lat, anchor.lng, pLat, pLng),
        description:
          tags.description ||
          `Real ${propType} property mapped on OpenStreetMap in ${tags['addr:suburb'] || tags['addr:city'] || destination}.`,
        priceTier: stars && stars >= 5 ? 'luxury' : propType === 'hostel' || (stars && stars <= 2) ? 'budget' : 'mid',
        stars,
        amenities,
        checkInTime: tags.check_in,
        checkOutTime: tags.check_out,
        roomInfo: roomsNum && !isNaN(roomsNum) ? `${roomsNum} rooms (OSM tagged)` : undefined,
        guestCapacity: bedsNum && !isNaN(bedsNum) ? bedsNum : undefined,
        phone: tags.phone || tags['contact:phone'],
        directWebsite: tags.website || tags['contact:website'],
        wikipediaSlug: wikipediaTag,
        source: 'osm',
        provenanceLabel: 'OpenStreetMap Property',
        verificationStatus: 'verified_osm',
      });
    }

    // 3. Merge OpenStreetMap Nominatim real property listings (obtained concurrently)
    const curatedKey = findMatchingCuratedCityKey(destination, anchor.lat, anchor.lng);
    if (nomElements.length > 0) {
      nominatimStatus = 'ok';
      for (const n of nomElements) {
        const nLat = parseFloat(n.lat);
        const nLng = parseFloat(n.lon);
        const nName = n.name || (n.display_name || '').split(',')[0];
        if (!nName || !Number.isFinite(nLat) || !Number.isFinite(nLng)) continue;
        if (isAdministrativeOrBannedEntity(nName, n.type || '', n.display_name || '').isBanned) continue;

        const tags = n.extratags || {};
        const propType = classifyOsmStayType(n.type || 'hotel', nName);
        const starsNum = tags.stars ? parseInt(tags.stars, 10) : undefined;
        rawList.push({
          id: `nom-stay-${n.osm_id || n.place_id}`,
          name: nName,
          propertyType: propType,
          address: n.display_name || destination,
          city: destination,
          country: n.address?.country || geoResolved?.country,
          coordinates: { lat: nLat, lng: nLng },
          distanceKm: haversineKm(anchor.lat, anchor.lng, nLat, nLng),
          description: `Mapped ${propType} property near ${n.address?.suburb || destination}.`,
          priceTier: starsNum && starsNum >= 5 ? 'luxury' : propType === 'hostel' ? 'budget' : 'mid',
          stars: starsNum && !isNaN(starsNum) ? starsNum : undefined,
          amenities: extractOsmAmenities(tags),
          directWebsite: tags.website || tags['contact:website'],
          phone: tags.phone || tags['contact:phone'],
          source: 'osm',
          provenanceLabel: n._viaPhoton ? 'OpenStreetMap (Photon)' : 'OpenStreetMap Nominatim',
          verificationStatus: 'verified_osm',
        });
      }
    }

    // 4. Merge curated regional reference stays ONLY for matching destination / hub proximity
    if (curatedKey && CURATED_STAYS_BY_CITY[curatedKey]) {
      for (const seed of CURATED_STAYS_BY_CITY[curatedKey]) {
        rawList.push({
          id: seed.id,
          name: seed.name,
          propertyType: seed.propertyType,
          address: seed.address,
          city: seed.city,
          country: seed.country,
          coordinates: seed.coordinates,
          distanceKm: haversineKm(anchor.lat, anchor.lng, seed.coordinates.lat, seed.coordinates.lng),
          description: seed.description,
          priceTier: seed.priceTier,
          stars: seed.stars,
          amenities: seed.amenities,
          directWebsite: seed.directWebsite,
          wikipediaSlug: seed.wikipediaSlug,
          source: 'curated',
          provenanceLabel: 'Yatrio Curated Property',
          verificationStatus: seed.wikipediaSlug ? 'wikipedia_landmark' : 'curated_reference',
        });
      }
    }

    // Deduplicate across sources keeping the richest verified record first
    const priorityScore = (s: typeof rawList[number]) =>
      (s.source === 'curated' ? 1 : 2) + (s.amenities.length > 0 ? 1 : 0) + (s.directWebsite ? 0.5 : 0);
    const deduped: typeof rawList = [];
    for (const cand of rawList) {
      const norm = normalizeNameForDedup(cand.name);
      const existingIdx = deduped.findIndex((ex) => {
        const exNorm = normalizeNameForDedup(ex.name);
        const sameName = norm && exNorm && (exNorm === norm || exNorm.includes(norm) || norm.includes(exNorm));
        const closeCoords = haversineKm(ex.coordinates.lat, ex.coordinates.lng, cand.coordinates.lat, cand.coordinates.lng) <= 0.12;
        return (sameName && closeCoords) || (sameName && ex.city.toLowerCase() === cand.city.toLowerCase());
      });
      if (existingIdx === -1) {
        deduped.push(cand);
      } else if (priorityScore(cand) > priorityScore(deduped[existingIdx])) {
        const prev = deduped[existingIdx];
        deduped[existingIdx] = {
          ...cand,
          amenities: Array.from(new Set([...(cand.amenities || []), ...(prev.amenities || [])])),
          description: cand.description.length > prev.description.length ? cand.description : prev.description,
          wikipediaSlug: cand.wikipediaSlug || prev.wikipediaSlug,
          directWebsite: cand.directWebsite || prev.directWebsite,
          stars: cand.stars || prev.stars,
        };
      }
    }

    deduped.sort((a, b) => a.distanceKm - b.distanceKm);
    const capped = deduped.slice(0, 32);

    // Enrich top 12 stays cleanly with real licensed Wikimedia Commons / Openverse photos (6s overall cap)
    const enrichedWithImages = await enrichPoisWithImages(
      capped.map((s) => ({
        ...s,
        category: s.propertyType,
        state: geoResolved?.adminArea,
      })),
      destination,
      12,
      6000
    );

    return {
      items: enrichedWithImages,
      sourceHealth: {
        overpass: overpassStatus,
        nominatim: nominatimStatus,
        geoapify: geoapifyStatus,
        curated: 'ok' as const,
      },
    };
  });

  // Dynamically hydrate dates/nights/pricing/links per request without stale date caching
  let hotels: HotelItem[] = cachedStaysData.items.map((raw) => {
    const links = buildComparisonLinks(
      raw.name,
      destination,
      dateValidation.checkIn,
      dateValidation.checkOut,
      guests,
      rooms
    );
    const nightlyAmt = estimateNightlyAmountInCurrency(
      currencyInfo.currency,
      raw.priceTier,
      raw.propertyType,
      raw.stars
    );
    const totalStayAmt = nightlyAmt * dateValidation.nights * rooms;

    return {
      id: raw.id,
      name: raw.name,
      category: raw.propertyType,
      propertyType: raw.propertyType,
      address: raw.address,
      city: raw.city,
      country: raw.country,
      coordinates: raw.coordinates,
      distanceKmFromCenter: raw.distanceKm,
      description: raw.description,
      stars: raw.stars,
      rating: raw.rating,
      reviewCount: raw.reviewCount,
      priceLevel: raw.priceTier,
      estNightly: nightlyAmt,
      estimatedNightlyRate: {
        amount: nightlyAmt,
        totalStayAmount: totalStayAmt,
        nights: dateValidation.nights,
        rooms,
        currency: currencyInfo.currency,
        symbol: currencyInfo.symbol,
        isEstimate: true,
        basis: `Estimated ${currencyInfo.currency} rate for ${raw.propertyType} tier in ${destination}. Confirm live rate & room availability with booking partner.`,
        verificationStatus: 'estimated',
      },
      amenities: raw.amenities,
      checkInTime: raw.checkInTime,
      checkOutTime: raw.checkOutTime,
      roomInfo: raw.roomInfo,
      guestCapacity: raw.guestCapacity,
      phone: raw.phone,
      directWebsite: raw.directWebsite,
      wikipediaUrl: raw.wikipediaSlug
        ? `https://en.wikipedia.org/wiki/${encodeURIComponent(raw.wikipediaSlug)}`
        : undefined,
      image: raw.image,
      imageAttribution: (raw as any).imageAttribution as PhotoAssetAttribution | undefined,
      source: raw.source,
      provenanceLabel: raw.provenanceLabel,
      verificationStatus: raw.verificationStatus,
      bookingUrl: links.bookingCom,
      googleHotelsUrl: links.googleHotels,
      availabilityStatus: 'check_partner_availability',
      priceRetrievedAt: new Date().toISOString(),
      disclaimer:
        'Property metadata sourced from OpenStreetMap / Geoapify / Curated Reference. Final room vacancies and rates must be confirmed with partner.',
    };
  });

  if (budgetTier !== 'all') {
    hotels = hotels.filter((h) => h.priceLevel === budgetTier);
  }
  if (propertyTypeFilter !== 'all') {
    hotels = hotels.filter((h) => h.propertyType === propertyTypeFilter || h.category === propertyTypeFilter);
  }

  const generalPartnerLinks = {
    bookingCom: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(destination)}&checkin=${dateValidation.checkIn}&checkout=${dateValidation.checkOut}&group_adults=${guests}&no_rooms=${rooms}`,
    googleHotels: `https://www.google.com/travel/hotels/${encodeURIComponent(destination)}?dates=${dateValidation.checkIn},${dateValidation.checkOut}&num_guests=${guests}`,
  };

  return {
    destination,
    checkIn: dateValidation.checkIn,
    checkOut: dateValidation.checkOut,
    nights: dateValidation.nights,
    guests,
    rooms,
    radiusKm,
    currency: currencyInfo,
    count: hotels.length,
    hotels,
    sourceHealth: cachedStaysData.sourceHealth,
    partnerSearchLinks: generalPartnerLinks,
    disclosure:
      'Yatrio displays verified physical property records from OpenStreetMap, Geoapify, and curated references. Live vacancies, final room rates, and instant booking are handled by optional external comparison partners (Booking.com & Google Hotels).',
  };
}

export async function searchUnifiedFood(
  req: FoodSearchRequest & { clientItinerary?: Itinerary; language?: string }
): Promise<FoodSearchResponse> {
  const destination = (req.destination || '').trim() || 'Delhi';
  const radiusKm = Math.max(1, Math.min(50, Number(req.radiusKm || 10)));
  const radiusM = Math.min(18000, Math.round(radiusKm * 1000));

  const [rawAnchor, geoResolved] = await Promise.all([
    resolveSearchAnchor({ ...req, destination }),
    resolveDestinationGeography(destination, req.language || 'en').catch(() => null),
  ]);
  const anchor =
    rawAnchor.source === 'default' && geoResolved?.coordinates
      ? {
          lat: geoResolved.coordinates.lat,
          lng: geoResolved.coordinates.lng,
          source: 'geo_resolved',
          label: geoResolved.canonicalName || destination,
        }
      : rawAnchor;

  const currencyInfo = determineCurrencyForDestination(destination, geoResolved?.currency);
  const timezone = geoResolved?.timezone;

  const cacheKey = LruTtlCache.hashKey('unified_food_v2', {
    lat: anchor.lat.toFixed(3),
    lng: anchor.lng.toFixed(3),
    dest: destination.toLowerCase(),
    radiusM,
  });

  const cachedFoodData = await appCache.dedup(cacheKey, 600, async () => {
    let overpassStatus: 'ok' | 'degraded' | 'skipped' = 'ok';
    let geoapifyStatus: 'ok' | 'degraded' | 'skipped' = isGeoapifyAvailable() ? 'ok' : 'skipped';
    let nominatimStatus: 'ok' | 'degraded' | 'skipped' = 'skipped';

    const overpassQl = `[out:json][timeout:18];
(
  node["amenity"~"restaurant|cafe|fast_food|food_court|bakery|ice_cream"](around:${radiusM},${anchor.lat},${anchor.lng});
  way["amenity"~"restaurant|cafe|fast_food|food_court|bakery|ice_cream"](around:${radiusM},${anchor.lat},${anchor.lng});
  node["shop"~"bakery|confectionery"](around:${radiusM},${anchor.lat},${anchor.lng});
);
out center tags 45;`;

    const [geoapifyRes, osmElements, nomElements] = await Promise.all([
      isGeoapifyAvailable()
        ? executeGeoapifyPlacesQuery({
            categories: 'catering.restaurant,catering.cafe,catering.fast_food',
            lon: anchor.lng,
            lat: anchor.lat,
            radiusM,
            limit: 25,
            timeoutMs: 5000,
            language: req.language,
          }).catch(() => {
            geoapifyStatus = 'degraded';
            return null;
          })
        : Promise.resolve(null),
      runOverpassQuery(overpassQl, `osm_food_${anchor.lat.toFixed(2)}_${anchor.lng.toFixed(2)}_${radiusM}`),
      anchor.source !== 'default'
        ? fetchNominatimFallback(destination, 'restaurant', anchor.lat, anchor.lng, radiusKm)
        : Promise.resolve([] as any[]),
    ]);

    if (osmElements.length === 0) overpassStatus = 'degraded';

    const rawList: FoodItem[] = [];

    // 1. Geoapify catering
    if (geoapifyRes?.features?.length) {
      for (const f of geoapifyRes.features) {
        const p = f.properties || {};
        if (!p.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
        if (isAdministrativeOrBannedEntity(p.name, (p.categories || []).join(' '), p.formatted || '').isBanned) continue;

        const raw = p.datasource?.raw || {};
        const cats = (p.categories || []).join(' ');
        const cuisineRaw = String(raw.cuisine || '');
        const cuisines = cuisineRaw
          .split(';')
          .map((c: string) => c.trim().replace(/_/g, ' '))
          .filter(Boolean)
          .map((c: string) => c.charAt(0).toUpperCase() + c.slice(1));

        const pureVeg = raw['diet:vegetarian'] === 'only' || raw['diet:vegan'] === 'only';
        const vegOpt =
          raw['diet:vegetarian'] === 'yes' || pureVeg
            ? true
            : raw['diet:vegetarian'] === 'no'
            ? false
            : null;
        const veganOpt =
          raw['diet:vegan'] === 'yes' || raw['diet:vegan'] === 'only' ? true : null;
        const nonVegOpt = pureVeg ? false : raw['diet:vegetarian'] === 'no' ? true : null;

        const foodCat = classifyOsmFoodType(
          cats.includes('cafe') ? 'cafe' : cats.includes('fast_food') ? 'fast_food' : 'restaurant',
          '',
          cuisineRaw,
          p.name
        );

        const priceLevel = raw.price_level || '₹₹';
        const openHours = p.opening_hours;

        rawList.push({
          id: `geo-food-${p.place_id || `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`}`,
          name: p.name,
          category: foodCat,
          cuisines: cuisines.length > 0 ? cuisines : [foodCat.replace('_', ' ')],
          address: p.formatted || p.address_line2 || destination,
          city: p.city || destination,
          country: p.country || geoResolved?.country,
          coordinates: { lat: p.lat, lng: p.lon },
          distanceKm: p.distance ? Math.round((p.distance / 1000) * 10) / 10 : haversineKm(anchor.lat, anchor.lng, p.lat, p.lon),
          description: `${foodCat.replace('_', ' ')} located in ${p.city || destination}.`,
          openingHours: openHours,
          isOpenNow: evaluateSimpleOpeningHoursOpenNow(openHours, timezone),
          rating: typeof raw.rating === 'number' ? raw.rating : undefined,
          priceLevel,
          estimatedMealCost: {
            amount: estimateMealAmountInCurrency(currencyInfo.currency, priceLevel),
            currency: currencyInfo.currency,
            symbol: currencyInfo.symbol,
            isEstimate: true,
            label: 'Estimated per person (verify menu locally)',
          },
          dietary: {
            vegetarianOptions: vegOpt,
            pureVegVerified: pureVeg,
            veganOptions: veganOpt,
            nonVegAvailable: nonVegOpt,
            label: pureVeg
              ? 'Verified Pure Veg'
              : veganOpt
              ? 'Vegan & Veg Options'
              : vegOpt
              ? 'Vegetarian Options'
              : 'Dietary info unverified',
          },
          website: raw.website || p.website,
          phone: raw.phone || p.phone,
          image: raw.image,
          source: 'geoapify',
          sourceLabel: 'Geoapify Catering Listing',
          verificationStatus: 'verified_geoapify',
        });
      }
    }

    // 2. OSM Overpass food venues
    for (const el of osmElements) {
      const tags = el.tags || {};
      const name = (tags['name:en'] || tags.name || '').trim();
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      if (!name || !Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
      if (isAdministrativeOrBannedEntity(name, tags.amenity || tags.shop || '', formatOsmAddress(tags, destination)).isBanned) continue;

      const cuisineRaw = String(tags.cuisine || '');
      const cuisines = cuisineRaw
        .split(';')
        .map((c: string) => c.trim().replace(/_/g, ' '))
        .filter(Boolean)
        .map((c: string) => c.charAt(0).toUpperCase() + c.slice(1));

      const foodCat = classifyOsmFoodType(tags.amenity || '', tags.shop || '', cuisineRaw, name);
      const pureVeg = tags['diet:vegetarian'] === 'only' || tags['diet:vegan'] === 'only';
      const vegOpt =
        tags['diet:vegetarian'] === 'yes' || pureVeg
          ? true
          : tags['diet:vegetarian'] === 'no'
          ? false
          : null;
      const veganOpt =
        tags['diet:vegan'] === 'yes' || tags['diet:vegan'] === 'only'
          ? true
          : tags['diet:vegan'] === 'no'
          ? false
          : null;
      const nonVegOpt = pureVeg
        ? false
        : tags['diet:vegetarian'] === 'no' ||
          /\b(steak|bbq|seafood|chicken|fish|kebab|burger|pork|beef|ramen)\b/i.test(cuisineRaw)
        ? true
        : null;
      const halal = tags['diet:halal'] === 'yes' || tags['diet:halal'] === 'only' ? true : null;

      const openHours = tags.opening_hours;

      rawList.push({
        id: `osm-food-${el.type}-${el.id}`,
        name,
        category: foodCat,
        cuisines: cuisines.length > 0 ? cuisines : [foodCat === 'cafe' ? 'Cafe & Beverages' : 'Local Cuisine'],
        address: formatOsmAddress(tags, destination),
        city: tags['addr:city'] || destination,
        country: tags['addr:country'] || geoResolved?.country,
        coordinates: { lat: pLat, lng: pLng },
        distanceKm: haversineKm(anchor.lat, anchor.lng, pLat, pLng),
        description:
          tags.description ||
          `${foodCat.replace('_', ' ')} mapped on OpenStreetMap in ${tags['addr:suburb'] || tags['addr:city'] || destination}${
            cuisines.length > 0 ? ` serving ${cuisines.slice(0, 3).join(', ')}.` : '.'
          }`,
        openingHours: openHours,
        isOpenNow: evaluateSimpleOpeningHoursOpenNow(openHours, timezone),
        website: tags.website || tags['contact:website'],
        menuUrl: tags['menu:url'] || tags.menu,
        phone: tags.phone || tags['contact:phone'],
        dietary: {
          vegetarianOptions: vegOpt,
          pureVegVerified: pureVeg,
          veganOptions: veganOpt,
          nonVegAvailable: nonVegOpt,
          halal,
          label: pureVeg
            ? 'Verified Pure Veg'
            : veganOpt
            ? 'Vegan Options'
            : vegOpt
            ? 'Vegetarian Options'
            : nonVegOpt
            ? 'Non-Veg Menu Tagged'
            : 'Check Dietary Options Locally',
        },
        source: 'osm',
        sourceLabel: 'OpenStreetMap Place',
        verificationStatus: 'verified_osm',
      });
    }

    // 3. Merge OpenStreetMap Nominatim dining listings (obtained concurrently)
    const curatedKey = findMatchingCuratedCityKey(destination, anchor.lat, anchor.lng);
    if (nomElements.length > 0) {
      nominatimStatus = 'ok';
      for (const n of nomElements) {
        const nLat = parseFloat(n.lat);
        const nLng = parseFloat(n.lon);
        const nName = n.name || (n.display_name || '').split(',')[0];
        if (!nName || !Number.isFinite(nLat) || !Number.isFinite(nLng)) continue;
        if (isAdministrativeOrBannedEntity(nName, n.type || '', n.display_name || '').isBanned) continue;
        const tags = n.extratags || {};
        const cuisineRaw = String(tags.cuisine || '');
        const cuisines = cuisineRaw
          .split(';')
          .map((c: string) => c.trim().replace(/_/g, ' '))
          .filter(Boolean);
        const foodCat = classifyOsmFoodType(n.type || 'restaurant', '', cuisineRaw, nName);
        const openHours = tags.opening_hours;
        rawList.push({
          id: `nom-food-${n.osm_id || n.place_id}`,
          name: nName,
          category: foodCat,
          cuisines: cuisines.length > 0 ? cuisines : ['Local Dining'],
          address: n.display_name || destination,
          city: destination,
          country: n.address?.country || geoResolved?.country,
          coordinates: { lat: nLat, lng: nLng },
          distanceKm: haversineKm(anchor.lat, anchor.lng, nLat, nLng),
          description: `Mapped ${foodCat.replace('_', ' ')} near ${n.address?.suburb || destination}.`,
          openingHours: openHours,
          isOpenNow: evaluateSimpleOpeningHoursOpenNow(openHours, timezone),
          website: tags.website || tags['contact:website'],
          phone: tags.phone || tags['contact:phone'],
          dietary: {
            vegetarianOptions: null,
            pureVegVerified: false,
            veganOptions: null,
            nonVegAvailable: null,
            label: 'Check Dietary Options Locally',
          },
          source: n._viaPhoton ? 'osm' : 'nominatim',
          sourceLabel: n._viaPhoton ? 'OpenStreetMap (Photon)' : 'OpenStreetMap Nominatim',
          verificationStatus: 'verified_osm',
        });
      }
    }

    // 4. Merge curated regional food spots when city matches
    if (curatedKey && CURATED_FOOD_BY_CITY[curatedKey]) {
      for (const seed of CURATED_FOOD_BY_CITY[curatedKey]) {
        rawList.push({
          id: seed.id,
          name: seed.name,
          category: seed.category,
          cuisines: seed.cuisines,
          address: seed.address,
          city: seed.city,
          country: seed.country,
          coordinates: seed.coordinates,
          distanceKm: haversineKm(anchor.lat, anchor.lng, seed.coordinates.lat, seed.coordinates.lng),
          description: seed.description,
          openingHours: seed.openingHours,
          isOpenNow: evaluateSimpleOpeningHoursOpenNow(seed.openingHours, timezone),
          priceLevel: seed.priceLevel,
          estimatedMealCost: {
            amount: estimateMealAmountInCurrency(currencyInfo.currency, seed.priceLevel),
            currency: currencyInfo.currency,
            symbol: currencyInfo.symbol,
            isEstimate: true,
            label: 'Estimated per person (verify menu locally)',
          },
          dietary: {
            vegetarianOptions: seed.vegetarianOptions,
            pureVegVerified: seed.pureVegVerified,
            veganOptions: seed.veganOptions ?? null,
            nonVegAvailable: seed.nonVegAvailable ?? null,
            label: seed.pureVegVerified
              ? 'Verified Pure Veg'
              : seed.veganOptions
              ? 'Vegan & Veg Options'
              : seed.vegetarianOptions
              ? 'Vegetarian Options Available'
              : 'Non-Veg Specialty (check veg options)',
          },
          website: seed.website,
          source: 'curated',
          sourceLabel: 'Yatrio Curated Dining Guide',
          verificationStatus: 'curated_reference',
        });
      }
    } else if (curatedKey && CURATED_PLACES[curatedKey]) {
      for (const cp of CURATED_PLACES[curatedKey].filter((p) => p.category === 'restaurant' || p.category === 'cafe')) {
        rawList.push({
          id: cp.id,
          name: cp.name,
          category: cp.category === 'cafe' ? 'cafe' : 'restaurant',
          cuisines: [cp.category === 'cafe' ? 'Cafe' : 'Regional'],
          address: cp.address,
          city: destination,
          coordinates: cp.coordinates,
          distanceKm: haversineKm(anchor.lat, anchor.lng, cp.coordinates.lat, cp.coordinates.lng),
          description: cp.description || `Notable dining spot in ${destination}.`,
          priceLevel: cp.priceLevel,
          dietary: {
            vegetarianOptions: cp.isVegetarianFriendly ?? null,
            pureVegVerified: false,
            veganOptions: null,
            nonVegAvailable: null,
            label: cp.isVegetarianFriendly ? 'Vegetarian Friendly' : 'Check Dietary Options Locally',
          },
          source: 'curated',
          sourceLabel: 'Yatrio Curated Dining Guide',
          verificationStatus: 'curated_reference',
        });
      }
    }

    // Deduplicate across sources
    const deduped: FoodItem[] = [];
    for (const cand of rawList) {
      const norm = normalizeNameForDedup(cand.name);
      const idx = deduped.findIndex((ex) => {
        const exNorm = normalizeNameForDedup(ex.name);
        const sameName = norm && exNorm && (exNorm === norm || exNorm.includes(norm) || norm.includes(exNorm));
        const closeCoords = haversineKm(ex.coordinates.lat, ex.coordinates.lng, cand.coordinates.lat, cand.coordinates.lng) <= 0.12;
        return sameName && closeCoords;
      });
      if (idx === -1) {
        deduped.push(cand);
      }
    }

    deduped.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
    const capped = deduped.slice(0, 36);

    const enriched = await enrichPoisWithImages(
      capped.map((item) => ({
        ...item,
        category: item.category,
        state: geoResolved?.adminArea,
      })),
      destination,
      12,
      6000
    );

    return {
      items: enriched as FoodItem[],
      sourceHealth: {
        overpass: overpassStatus,
        nominatim: nominatimStatus,
        geoapify: geoapifyStatus,
        curated: 'ok' as const,
      },
    };
  });

  // Apply interactive search & dietary/hours filters dynamically
  let places = [...cachedFoodData.items];

  if (req.query) {
    const qLower = req.query.toLowerCase().trim();
    places = places.filter(
      (p) =>
        p.name.toLowerCase().includes(qLower) ||
        p.cuisines.some((c) => c.toLowerCase().includes(qLower)) ||
        (p.description || '').toLowerCase().includes(qLower) ||
        p.address.toLowerCase().includes(qLower)
    );
  }
  if (req.category && req.category !== 'all') {
    places = places.filter((p) => p.category === req.category);
  }
  if (req.cuisine) {
    const cLower = req.cuisine.toLowerCase().trim();
    places = places.filter((p) => p.cuisines.some((c) => c.toLowerCase().includes(cLower)));
  }
  if (req.pureVegOnly) {
    places = places.filter((p) => p.dietary.pureVegVerified === true);
  } else if (req.vegetarianOnly) {
    places = places.filter((p) => p.dietary.vegetarianOptions === true || p.dietary.pureVegVerified === true);
  }
  if (req.nonVegOnly) {
    places = places.filter((p) => p.dietary.nonVegAvailable === true);
  }
  if (req.budgetFriendlyOnly) {
    places = places.filter((p) => p.priceLevel === '₹' || p.priceLevel === '₹₹' || !p.priceLevel);
  }
  if (req.openNowOnly) {
    places = places.filter((p) => p.isOpenNow === true);
  }

  return {
    destination,
    coordinates: { lat: anchor.lat, lng: anchor.lng },
    radiusKm,
    currency: currencyInfo,
    count: places.length,
    places,
    sourceHealth: cachedFoodData.sourceHealth,
    disclosure:
      'Dining places are sourced from OpenStreetMap, Geoapify, and curated references. Pure Veg, opening hours, and menu details are displayed only when confirmed by source tags.',
  };
}

export async function getStayFoodEntityDetails(params: {
  id: string;
  name: string;
  destination: string;
  lat: number;
  lng: number;
  kind: 'hotel' | 'food';
  wikipediaUrl?: string;
}): Promise<{
  gallery: PhotoAssetAttribution[];
  wikiSummary?: string;
  wikiUrl?: string;
  nearbyAttractions: PlaceItem[];
}> {
  const wikiTitleFromUrl = params.wikipediaUrl
    ? params.wikipediaUrl.split('/wiki/')[1]
    : undefined;
  const wikiSlug = wikiTitleFromUrl || encodeURIComponent(params.name.replace(/\s+/g, '_'));

  const [galleryMeta, nearbyRaw, wikiExtract] = await Promise.all([
    fetchEntityGallery(params.id, params.name, params.destination, {
      coordinates: { lat: params.lat, lng: params.lng },
    }, 4).catch(() => []),
    unifiedSearchPlaces({
      query: params.destination,
      category: 'attraction',
      lat: params.lat,
      lng: params.lng,
      limit: 6,
    }).catch(() => [] as PlaceItem[]),
    axios
      .get(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${wikiSlug}`,
        { timeout: 3000, headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' } }
      )
      .then((res) => {
        const extract = typeof res.data?.extract === 'string' ? res.data.extract : '';
        const lower = extract.toLowerCase();
        const cityLower = params.destination.toLowerCase();
        if (extract && (lower.includes(cityLower) || lower.includes('hotel') || lower.includes('restaurant') || lower.includes('palace'))) {
          return {
            summary: extract,
            url: res.data?.content_urls?.desktop?.page as string | undefined,
          };
        }
        return null;
      })
      .catch(() => null),
  ]);

  const gallery: PhotoAssetAttribution[] = galleryMeta.map((g) => ({
    url: g.imageUrl,
    thumbnailUrl: g.thumbnailUrl,
    sourceProvider: g.sourceProvider,
    sourcePageUrl: g.sourcePageUrl,
    author: g.author,
    licenseName: g.licenseName,
    licenseUrl: g.licenseUrl,
    attributionText: g.attributionText,
    uploadedAt: g.uploadedAt,
    matchConfidence: g.matchConfidence,
  }));

  const nearbyAttractions = nearbyRaw
    .map((p) => ({
      ...p,
      distanceKm:
        p.distanceKm ??
        (p.coordinates
          ? haversineKm(params.lat, params.lng, p.coordinates.lat, p.coordinates.lng)
          : undefined),
    }))
    .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
    .slice(0, 6);

  return {
    gallery,
    wikiSummary: wikiExtract?.summary,
    wikiUrl: wikiExtract?.url,
    nearbyAttractions,
  };
}
