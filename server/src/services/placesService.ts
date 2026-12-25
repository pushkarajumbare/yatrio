import axios from 'axios';
import { PlaceItem, RouteDetails, RouteLeg, SpotPreview, Poi, Archetype } from '../types/index.js';
import { DESTINATIONS } from '../data/destinations.js';
import { fetchOsmPlaces, fetchPhotonPlaces } from './osmService.js';
import { fetchWikipediaPlaces, fetchWikidataAroundPois } from './wikiService.js';
import { isAttractionCandidate, resolveAndDeduplicatePois } from '../utils/entityResolver.js';
import { logger } from '../utils/logger.js';
import { appCache, LruTtlCache } from '../utils/cache.js';
import { traceSpan } from '../utils/telemetry.js';
import { executeGeoapifyPlacesQuery, getCleanGeoapifyKey, isGeoapifyAvailable } from './geoapifyClient.js';
import { destinationRepository } from './destinationRepository.js';
import { normalizeDestinationName } from '../utils/destinationAliases.js';
import { CURATED_PLACES } from '../data/curatedPlaces.js';
import { unifiedSearchPlaces, unifiedFindNearbyPlaces } from './planner/diningAndStays.js';

export { CURATED_PLACES };

export function searchPlaces(
  query: string,
  category: 'hotel' | 'restaurant' | 'attraction' | 'all' = 'all',
  lat?: number,
  lng?: number,
  language = 'en',
  options?: {
    tripId?: string;
    stopId?: string;
    dayNumber?: number;
    around?: string;
    clientItinerary?: any;
    limit?: number;
  }
): Promise<PlaceItem[]> {
  return unifiedSearchPlaces({
    query,
    category,
    lat,
    lng,
    language,
    ...options
  });
}

/**
 * Section 15: Discover Nearby While Travelling with Smart Decision Rules
 */
export function findNearbyPlaces(
  lat: number,
  lng: number,
  category: string = 'all',
  remainingMinutes: number = 60,
  options?: {
    tripId?: string;
    stopId?: string;
    dayNumber?: number;
    around?: string;
    language?: string;
    clientItinerary?: any;
    excludeNames?: string[];
  }
): Promise<any[]> {
  return unifiedFindNearbyPlaces({
    lat,
    lng,
    category,
    remainingMinutes,
    ...options
  });
}

export async function geocodeLocation(query: string, language = 'en'): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const cacheKey = LruTtlCache.hashKey('geocode', { query: query.toLowerCase().trim(), language });

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    return traceSpan('geocode.location', { query, language }, async () => {
      const apiKey = getCleanGeoapifyKey();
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
          logger.debug('Geoapify geocode failed; trying Nominatim', { provider: 'geoapify', endpoint: '/v1/geocode/search', status: (e as any)?.response?.status, code: (e as any)?.code });
        }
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

      // Open-Meteo Free Geocoder fallback (avoids Nominatim rate-limit drops)
      try {
        const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&format=json`;
        const omRes = await axios.get(omUrl, { timeout: 3500 });
        const top = omRes.data?.results?.[0];
        if (top && typeof top.latitude === 'number' && typeof top.longitude === 'number') {
          return {
            lat: top.latitude,
            lng: top.longitude,
            displayName: [top.name, top.admin1, top.country].filter(Boolean).join(', ')
          };
        }
      } catch {
        // continue to curated fallback
      }

      // Curated Destination / Known Metadata Fallback
      const qClean = query.toLowerCase().trim();
      const matchedDest = DESTINATIONS.find(d => qClean.includes(d.name.toLowerCase()) || d.name.toLowerCase().includes(qClean));
      if (matchedDest) {
        return {
          lat: matchedDest.coordinates.lat,
          lng: matchedDest.coordinates.lng,
          displayName: `${matchedDest.name}, ${matchedDest.state}, India`
        };
      }

      if (qClean.includes('alibag')) {
        return { lat: 18.6414, lng: 72.8722, displayName: 'Alibag, Maharashtra, India' };
      }
      if (qClean.includes('vasota')) {
        return { lat: 17.6642, lng: 73.6944, displayName: 'Vasota Fort, Satara, Maharashtra, India' };
      }

      if (qClean.includes('dharashiv')) {
        return { lat: 18.1856, lng: 76.0419, displayName: 'Dharashiv, Maharashtra, India' };
      }
      if (qClean.includes('bhoom')) {
        return { lat: 18.4687, lng: 75.6669, displayName: 'Bhoom, Maharashtra, India' };
      }
      if (qClean.includes('barcelona')) {
        return { lat: 41.3879, lng: 2.1699, displayName: 'Barcelona, Catalonia, Spain' };
      }
      if (qClean.includes('kyoto')) {
        return { lat: 35.0116, lng: 135.7681, displayName: 'Kyoto, Japan' };
      }

      return null;
    });
  });
}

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

export async function getRouteBetweenPoints(
  waypoints: Array<{ lat: number; lng: number; name?: string }>,
  mode: 'drive' | 'walk' | 'bicycle' = 'drive'
): Promise<RouteDetails> {
  if (waypoints.length < 2) {
    return {
      totalDistanceKm: 0,
      totalDurationMinutes: 0,
      legs: [],
      coordinates: waypoints.map(w => [w.lat, w.lng]),
      source: 'fallback'
    };
  }

  const cacheKey = LruTtlCache.hashKey('route_leg', {
    mode,
    waypoints: waypoints.map(w => `${w.lat.toFixed(4)},${w.lng.toFixed(4)}`)
  });

  return appCache.dedup(cacheKey, LruTtlCache.TTL.ROUTES, async () => {
    const originName = waypoints[0]?.name || `${waypoints[0]?.lat.toFixed(3)},${waypoints[0]?.lng.toFixed(3)}`;
    const destinationName = waypoints[waypoints.length - 1]?.name || `${waypoints[waypoints.length - 1]?.lat.toFixed(3)},${waypoints[waypoints.length - 1]?.lng.toFixed(3)}`;

    logger.info('Calculating route leg', {
      provider: 'geoapify',
      endpoint: '/v1/routing',
      mode,
      legsCount: waypoints.length - 1,
      origin: originName,
      destination: destinationName
    });

    const apiKey = getCleanGeoapifyKey();
    if (apiKey && isGeoapifyAvailable()) {
      try {
        const waypointsParam = waypoints.map(w => `${w.lat},${w.lng}`).join('|');
        const url = `https://api.geoapify.com/v1/routing?waypoints=${waypointsParam}&mode=${mode}&apiKey=${apiKey}`;
        const res = await axios.get(url, { timeout: 6000 });

        if (res.data?.features?.length > 0) {
          const feature = res.data.features[0];
          const props = feature.properties || {};
          const totalDistanceMeters = props.distance || 0;
          const totalTimeSeconds = props.time || 0;
          const totalDistanceKm = Math.round((totalDistanceMeters / 1000) * 10) / 10;
          const totalDurationMinutes = Math.round(totalTimeSeconds / 60);

          // Extract legs
          const legs: RouteLeg[] = [];
          if (props.legs && Array.isArray(props.legs)) {
            props.legs.forEach((leg: any, idx: number) => {
              legs.push({
                distanceKm: Math.round(((leg.distance || 0) / 1000) * 10) / 10,
                durationMinutes: Math.round((leg.time || 0) / 60),
                fromName: waypoints[idx]?.name,
                toName: waypoints[idx + 1]?.name
              });
            });
          }

          // Coordinates from geometry
          let coordinates: [number, number][] = [];
          if (feature.geometry?.coordinates) {
            const rawCoords = feature.geometry.coordinates;
            // In GeoJSON MultiLineString or LineString
            if (Array.isArray(rawCoords[0]) && typeof rawCoords[0][0] === 'number') {
              coordinates = rawCoords.map((pt: any) => [pt[1], pt[0]]);
            } else if (Array.isArray(rawCoords[0]) && Array.isArray(rawCoords[0][0])) {
              coordinates = rawCoords.flatMap((line: any) => line.map((pt: any) => [pt[1], pt[0]]));
            }
          }

          return {
            totalDistanceKm,
            totalDurationMinutes,
            legs,
            coordinates,
            source: 'geoapify'
          };
        }
      } catch (err: any) {
        logger.debug('Geoapify routing request failed, falling back to Haversine', {
          provider: 'geoapify',
          endpoint: '/v1/routing',
          mode,
          status: err?.response?.status,
          code: err?.code
        });
      }
    }

    // Fallback 1: Free OSRM public road router (skipped inside isolated unit test runs)
    const isTestEnv =
      process.env.NODE_ENV === 'test' ||
      Boolean(process.env.NODE_TEST_CONTEXT) ||
      process.argv.some((a) => a.includes('--test') || a.includes('.test.'));
    if (!isTestEnv && waypoints.length <= 12) {
      try {
        const osrmProfile = mode === 'walk' ? 'foot' : mode === 'bicycle' ? 'bike' : 'driving';
        const coordsStr = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
        const osrmUrl = `https://router.project-osrm.org/route/v1/${osrmProfile}/${coordsStr}?overview=simplified&geometries=geojson`;
        const osrmRes = await axios.get(osrmUrl, {
          headers: { 'User-Agent': 'YatrioTravelPlanner/1.0' },
          timeout: 3500,
        });
        const osrmRoute = osrmRes.data?.routes?.[0];
        if (osrmRoute && Number.isFinite(osrmRoute.distance) && osrmRoute.distance > 0) {
          const legs: RouteLeg[] = [];
          if (Array.isArray(osrmRoute.legs)) {
            osrmRoute.legs.forEach((leg: any, idx: number) => {
              legs.push({
                distanceKm: Math.round(((leg.distance || 0) / 1000) * 10) / 10,
                durationMinutes: Math.max(3, Math.round((leg.duration || 0) / 60)),
                fromName: waypoints[idx]?.name,
                toName: waypoints[idx + 1]?.name,
              });
            });
          }
          const rawGeoCoords = Array.isArray(osrmRoute.geometry?.coordinates)
            ? osrmRoute.geometry.coordinates
            : [];
          const coordinates: [number, number][] =
            rawGeoCoords.length > 0
              ? rawGeoCoords.map((pt: [number, number]) => [pt[1], pt[0]])
              : waypoints.map((w) => [w.lat, w.lng]);

          return {
            totalDistanceKm: Math.round((osrmRoute.distance / 1000) * 10) / 10,
            totalDurationMinutes: Math.max(5, Math.round((osrmRoute.duration || 0) / 60)),
            legs,
            coordinates,
            source: 'osrm',
          };
        }
      } catch (err: any) {
        logger.debug('OSRM routing fallback skipped, using Haversine', {
          mode,
          error: err?.message,
        });
      }
    }

    // Fallback 2: Haversine road-winding estimate
    let totalKm = 0;
    const legs: RouteLeg[] = [];
    const coords: [number, number][] = waypoints.map(w => [w.lat, w.lng]);

    for (let i = 0; i < waypoints.length - 1; i++) {
      const p1 = waypoints[i];
      const p2 = waypoints[i + 1];
      const dist = haversineKm(p1.lat, p1.lng, p2.lat, p2.lng);
      totalKm += dist;
      // Estimate speed: 25 km/h in city traffic, walking 4.5 km/h
      const speed = mode === 'walk' ? 4.5 : 25;
      const dur = Math.max(5, Math.round((dist / speed) * 60));
      legs.push({
        distanceKm: dist,
        durationMinutes: dur,
        fromName: p1.name,
        toName: p2.name
      });
    }

    const speed = mode === 'walk' ? 4.5 : 25;
    const totalMins = Math.max(5, Math.round((totalKm / speed) * 60));

    return {
      totalDistanceKm: Math.round(totalKm * 10) / 10,
      totalDurationMinutes: totalMins,
      legs,
      coordinates: coords,
      source: 'fallback'
    };
  });
}

export async function getAutocompleteSuggestions(query: string, language = 'en'): Promise<Array<{
  name: string;
  formatted: string;
  lat: number;
  lng: number;
  category?: string;
}>> {
  const qClean = query.trim();
  if (qClean.length < 3) {
    return [];
  }

  const cacheKey = LruTtlCache.hashKey('autocomplete_v2', { query: qClean.toLowerCase(), language });

  // 10-minute short TTL cache
  return appCache.dedup(cacheKey, 600, async () => {
    logger.debug('Executing autocomplete query', {
      provider: 'geoapify',
      endpoint: '/v1/geocode/autocomplete',
      query: qClean
    });

    const apiKey = getCleanGeoapifyKey();
    if (apiKey && isGeoapifyAvailable()) {
      try {
        const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(qClean)}&lang=${encodeURIComponent(language)}&limit=8&apiKey=${apiKey}`;
        const res = await axios.get(url, { timeout: 4000 });

        if (res.data?.features?.length > 0) {
          const valid = res.data.features.filter((f: any) => (f.properties.name || f.properties.city || f.properties.street) && Number.isFinite(f.properties.lat) && Number.isFinite(f.properties.lon)).map((f: any) => ({
            name: f.properties.name || f.properties.city || f.properties.street,
            formatted: f.properties.formatted || '',
            lat: f.properties.lat,
            lng: f.properties.lon,
            category: f.properties.result_type
          }));
          if (valid.length > 0) return valid;
        }
      } catch (e: any) {
        logger.debug('Geoapify autocomplete fetch bypassed', {
          provider: 'geoapify',
          endpoint: '/v1/geocode/autocomplete',
          query: qClean,
          status: e?.response?.status,
          code: e?.code
        });
      }
    }

    // Fallback 1: Curated destinations / known places
    const curatedMatches: Array<{
      name: string;
      formatted: string;
      lat: number;
      lng: number;
      category?: string;
    }> = [];

    const COUNTRY_BY_CITY: Record<string, string> = {
      london: 'United Kingdom',
      paris: 'France',
      tokyo: 'Japan',
      kathmandu: 'Nepal',
      pokhara: 'Nepal',
      bangkok: 'Thailand',
      dubai: 'United Arab Emirates',
      singapore: 'Singapore',
    };
    const qLower = qClean.toLowerCase();
    for (const d of DESTINATIONS) {
      if (d.name.toLowerCase().includes(qLower) || d.state.toLowerCase().includes(qLower)) {
        const inferredCountry =
          (d as any).country ||
          COUNTRY_BY_CITY[d.name.toLowerCase()] ||
          (/international/i.test(d.region || '') ? '' : 'India');
        curatedMatches.push({
          name: d.name,
          formatted: [d.name, d.state, inferredCountry].filter(Boolean).join(', '),
          lat: d.coordinates.lat,
          lng: d.coordinates.lng,
          category: 'city'
        });
      }
    }

    // Fallback 2: OpenStreetMap Nominatim Free Search
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(qClean)}&format=json&limit=8&accept-language=${encodeURIComponent(language)}`;
      const res = await axios.get(url, {
        headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (travel-planner; contact@yatrio.com)' },
        timeout: 4500
      });
      if (res.data && Array.isArray(res.data) && res.data.length > 0) {
        const osmResults = res.data.map((item: any) => ({
          name: item.name || item.display_name.split(',')[0],
          formatted: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          category: item.type || item.class || 'locality'
        }));

        const combined = [...curatedMatches];
        for (const osm of osmResults) {
          if (!combined.some(c => c.name.toLowerCase() === osm.name.toLowerCase() || (Math.abs(c.lat - osm.lat) < 0.05 && Math.abs(c.lng - osm.lng) < 0.05))) {
            combined.push(osm);
          }
        }
        if (combined.length > 0) {
          return combined.slice(0, 8);
        }
      }
    } catch (err: any) {
      logger.debug('Nominatim autocomplete fallback bypassed', {
        status: err?.response?.status,
        code: err?.code
      });
    }

    return curatedMatches.slice(0, 8);
  });
}

interface CacheEntry {
  timestamp: number;
  data: PlaceItem[];
}
const destinationPlacesCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export async function getComprehensiveDestinationPlaces(
  destination: string,
  lat?: number,
  lng?: number,
  language = 'en'
): Promise<PlaceItem[]> {
  const normKey = `${destination.toLowerCase().trim()}:${language.toLowerCase()}`;
  const cached = destinationPlacesCache.get(normKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  let activeLat = lat;
  let activeLng = lng;
  if (!activeLat || !activeLng) {
    const geo = await geocodeLocation(destination, language);
    if (geo) {
      activeLat = geo.lat;
      activeLng = geo.lng;
    }
  }

  const apiKey = getCleanGeoapifyKey();
  const places: PlaceItem[] = [];

  if (apiKey && isGeoapifyAvailable() && activeLat && activeLng) {
    try {
      // Tier 1: Core city attractions, heritage, religious sites, nature, dining (15km radius)
      const categories = [
        'tourism.sights',
        'tourism.attraction',
        'heritage',
        'religion.place_of_worship',
        'natural',
        'catering.restaurant',
        'catering.cafe',
        'leisure.park'
      ].join(',');

      const data = await executeGeoapifyPlacesQuery({
        categories,
        lon: activeLng,
        lat: activeLat,
        radiusM: 15000,
        limit: 30,
        timeoutMs: 5000,
        language
      });

      if (data?.features?.length > 0) {
        for (const f of data.features) {
          const p = f.properties;
          if (!p.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || !isAttractionCandidate(p.name, (p.categories || []).join(' '))) continue;
          
          let cat: PlaceItem['category'] = 'attraction';
          if (p.categories?.some((c: string) => c.includes('religion'))) cat = 'spiritual';
          else if (p.categories?.some((c: string) => c.includes('heritage') || c.includes('historic'))) cat = 'heritage';
          else if (p.categories?.some((c: string) => c.includes('natural') || c.includes('beach') || c.includes('mountain'))) cat = 'natural';
          else if (p.categories?.some((c: string) => c.includes('restaurant'))) cat = 'restaurant';
          else if (p.categories?.some((c: string) => c.includes('cafe'))) cat = 'cafe';

          const dist = p.distance ? Math.round(p.distance / 100) / 10 : haversineKm(activeLat, activeLng, p.lat, p.lon);

          places.push({
            id: `geo-${p.place_id || LruTtlCache.hashKey('place', { name: p.name, lat: p.lat, lng: p.lon }).slice(0, 10)}`,
            name: p.name,
            category: cat,
            address: p.formatted || p.address_line2 || '',
            coordinates: { lat: p.lat, lng: p.lon },
            source: 'geoapify',
            distanceKm: dist,
            openingHours: p.opening_hours
          });
        }
      }
    } catch (e: any) {
      logger.debug('Comprehensive place search bypassed', { provider: 'geoapify', endpoint: '/v2/places', status: e?.response?.status, code: e?.code });
    }
  }

  // Supplement provider listings only with records from the curated place store.
  if (places.length < 5) {
    const existing = await searchPlaces(destination, 'all', activeLat, activeLng, language);
    for (const ep of existing) {
      if (!places.some(p => p.name.toLowerCase() === ep.name.toLowerCase())) {
        places.push(ep);
      }
    }
  }

  destinationPlacesCache.set(normKey, { timestamp: Date.now(), data: places });
  return places;
}

export async function searchSpotByName(
  spotName: string,
  destination: string,
  destCoords?: { lat: number; lng: number }
): Promise<SpotPreview | null> {
  const apiKey = getCleanGeoapifyKey();
  const cleanSpot = spotName.trim();
  const query = `${cleanSpot}, ${destination}`;

  let lat = destCoords?.lat;
  let lng = destCoords?.lng;
  if (!lat || !lng) {
    const geo = await geocodeLocation(destination);
    if (geo) {
      lat = geo.lat;
      lng = geo.lng;
    }
  }

  // 1. Try Geoapify if available
  if (apiKey && isGeoapifyAvailable()) {
    try {
      const biasParam = lat && lng ? `&bias=proximity:${lng},${lat}` : '';
      const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(query)}${biasParam}&limit=1&apiKey=${apiKey}`;
      const res = await axios.get(url, { timeout: 5000 });

      if (res.data?.features?.length > 0) {
        const f = res.data.features[0];
        const p = f.properties;
        const spotLat = p.lat;
        const spotLng = p.lon;

        let category = 'sightseeing';
        const lowerName = (p.name || cleanSpot).toLowerCase();
        if (lowerName.includes('temple') || lowerName.includes('mandir') || lowerName.includes('ghat') || lowerName.includes('church') || lowerName.includes('mosque')) {
          category = 'spiritual';
        } else if (lowerName.includes('fort') || lowerName.includes('palace') || lowerName.includes('haveli') || lowerName.includes('museum')) {
          category = 'heritage';
        } else if (lowerName.includes('beach') || lowerName.includes('lake') || lowerName.includes('waterfall') || lowerName.includes('peak') || lowerName.includes('hill')) {
          category = 'natural';
        } else if (lowerName.includes('cafe') || lowerName.includes('restaurant') || lowerName.includes('bhandar') || lowerName.includes('dhaba')) {
          category = 'food';
        }

        return {
          name: p.name || cleanSpot,
          category,
          address: p.formatted || `${cleanSpot}, ${destination}`,
          coordinates: { lat: spotLat, lng: spotLng },
          duration: '2 - 3 hours (estimate)',
          recommendedDay: 1,
          timeSlot: 'afternoon'
        };
      }
    } catch (e) {
      logger.debug('searchSpotByName provider lookup failed', { provider: 'geoapify', endpoint: '/v2/places', status: (e as any)?.response?.status, code: (e as any)?.code });
    }
  }

  // 2. Check Curated Destinations & Places
  const cleanLower = cleanSpot.toLowerCase();
  for (const d of DESTINATIONS) {
    if (d.name.toLowerCase().includes(destination.toLowerCase()) || destination.toLowerCase().includes(d.name.toLowerCase())) {
      for (const attr of d.attractions || []) {
        if (attr.name.toLowerCase().includes(cleanLower) || cleanLower.includes(attr.name.toLowerCase())) {
          return {
            name: attr.name,
            category: attr.category || 'sightseeing',
            address: `${attr.name}, ${d.name}, ${d.state}`,
            coordinates: attr.coordinates,
            duration: attr.estimatedDuration || '2 - 3 hours (estimate)',
            recommendedDay: 1,
            timeSlot: 'morning'
          };
        }
      }
    }
  }

  // 3. Fallback to OpenStreetMap Nominatim
  try {
    const viewboxParam = lat && lng ? `&viewbox=${(lng - 0.25).toFixed(4)},${(lat + 0.25).toFixed(4)},${(lng + 0.25).toFixed(4)},${(lat - 0.25).toFixed(4)}&bounded=0` : '';
    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${cleanSpot}, ${destination}`)}&format=json&limit=1${viewboxParam}&accept-language=en`;
    const res = await axios.get(nomUrl, {
      headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (travel-planner; contact@yatrio.com)' },
      timeout: 4000
    });

    if (res.data && res.data.length > 0) {
      const hit = res.data[0];
      const spotLat = parseFloat(hit.lat);
      const spotLng = parseFloat(hit.lon);

      if (Number.isFinite(spotLat) && Number.isFinite(spotLng)) {
        if (!lat || !lng || haversineKm(lat, lng, spotLat, spotLng) <= 35) {
          let category = 'sightseeing';
          const lowerName = (hit.display_name || cleanSpot).toLowerCase();
          if (lowerName.includes('temple') || lowerName.includes('mandir') || lowerName.includes('ghat')) {
            category = 'spiritual';
          } else if (lowerName.includes('fort') || lowerName.includes('palace') || lowerName.includes('monument')) {
            category = 'heritage';
          } else if (lowerName.includes('lake') || lowerName.includes('waterfall') || lowerName.includes('point') || lowerName.includes('peak')) {
            category = 'natural';
          }

          return {
            name: cleanSpot,
            category,
            address: hit.display_name || `${cleanSpot}, ${destination}`,
            coordinates: { lat: spotLat, lng: spotLng },
            duration: '2 - 3 hours (estimate)',
            recommendedDay: 1,
            timeSlot: 'afternoon'
          };
        }
      }
    }
  } catch (err: any) {
    logger.debug('searchSpotByName Nominatim fallback failed', { error: err?.message });
  }

  // No provider match means no resolved place. Never synthesize coordinates,
  // a rating, a fee, or a business/attraction result.
  return null;
}

/**
 * Multi-Source POI Retrieval & Verification Pipeline (Stage 3)
 * Integrates Curated, Geoapify, OSM Overpass, and Wikipedia data with 150m deduplication
 */
export async function getVerifiedPoisForDestination(
  destination: string,
  centerLat: number,
  centerLng: number,
  archetype?: Archetype,
  userInterests: string[] = [],
  language = 'en'
): Promise<Poi[]> {
  const canonicalDestination = normalizeDestinationName(destination);
  const maxRadiusM = archetype === 'alpine_trek' ? 50000 : 35000;
  const cachedDestination = destinationRepository.getFresh(destination);
  const candidatePois: Poi[] = [];
  if (cachedDestination && haversineKm(centerLat, centerLng, cachedDestination.coordinates.lat, cachedDestination.coordinates.lng) <= 10) {
    const cachedPlaces = cachedDestination.verifiedPlaces.filter(place =>
      place.provenance.verified && haversineKm(centerLat, centerLng, place.coordinates.lat, place.coordinates.lng) <= maxRadiusM / 1000
    );
    // Only short-circuit when the cached repository already holds a rich set (>= 18 sights);
    // smaller caches (e.g. 2-8 items saved during degraded runs) still seed candidates and query live providers.
    if (cachedPlaces.length >= 18) return cachedPlaces;
    candidatePois.push(...cachedPlaces);
  }

  // 1. Curated Attractions from DESTINATIONS
  const matchedDest = DESTINATIONS.find(d => 
    d.name.toLowerCase().includes(canonicalDestination.toLowerCase()) || 
    canonicalDestination.toLowerCase().includes(d.name.toLowerCase())
  );

  if (matchedDest && matchedDest.attractions) {
    for (const attr of matchedDest.attractions) {
      candidatePois.push({
        id: `curated-${attr.id}`,
        name: attr.name,
        category: attr.category || 'heritage',
        archetype,
        coordinates: attr.coordinates,
        description: attr.description,
        estimatedDurationMinutes: attr.estimatedDuration.includes('3') ? 180 : 120,
        entryFeeINR: attr.entryFee ?? 0,
        openingHours: attr.openingHours,
        estimatedFields: [
          ...(attr.openingHours ? [] : ['openingHours']),
          ...(attr.entryFee !== undefined ? [] : ['entryFeeINR']),
        ],
        image: attr.image,
        rating: attr.rating || 4.7,
        isMustSee: attr.isMustSee ?? true,
        tips: attr.tips,
        provenance: {
          source: 'curated',
          verified: true,
          confidence: 1.0,
          lastVerified: '2026-10-15',
          reason: 'Authoritative curated destination attraction'
        }
      });
    }
  }

  // 2. Fetch independent place sources concurrently; Overpass remains optional enrichment.
  const fetchGeoapifyPois = async (): Promise<Poi[]> => {
    const apiKey = getCleanGeoapifyKey();
    if (!apiKey || !isGeoapifyAvailable()) return [];
    try {
      let geoCategories = 'tourism.sights,tourism.attraction,heritage,natural';
      if (archetype === 'alpine_trek') {
        geoCategories = 'natural.mountain,tourism.attraction,natural';
      } else if (archetype === 'coastal_beach') {
        geoCategories = 'natural.water,beach,tourism.attraction,leisure';
      } else if (archetype === 'wildlife_nature') {
        geoCategories = 'leisure.park,tourism.attraction,natural';
      }

      const responseData = await executeGeoapifyPlacesQuery({
        categories: geoCategories,
        lon: centerLng,
        lat: centerLat,
        radiusM: 25000,
        limit: 20,
        timeoutMs: 4500,
        language
      });
      return (responseData?.features || []).flatMap((f: any): Poi[] => {
          const p = f.properties;
          if (!p.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return [];
          return [{
            id: `geo-${p.place_id || LruTtlCache.hashKey('place', { name: p.name, lat: p.lat, lng: p.lon }).slice(0, 10)}`,
            name: p.name,
            category: p.categories?.[0] || 'attraction',
            archetype,
            coordinates: { lat: p.lat, lng: p.lon },
            description: p.formatted || '',
            estimatedDurationMinutes: 60,
            entryFeeINR: 0,
            provenance: {
              source: 'geoapify',
              verified: false,
              confidence: 0.60,
              lastVerified: new Date().toISOString()
            },
            crossRefs: {
              geoapifyPlaceId: p.place_id
            }
          }];
      });
    } catch (err: any) {
      logger.debug('Geoapify places fetch bypassed in multi-source pipeline', { provider: 'geoapify', endpoint: '/v2/places', status: err?.response?.status, code: err?.code });
      return [];
    }
  };

  const [geoapifyPlaces, osmPlaces, photonPlaces, wikidataAroundPlaces, wikiGeoPlaces, wikiTextPlaces] = await Promise.all([
    fetchGeoapifyPois(),
    fetchOsmPlaces(centerLat, centerLng, 20000, archetype).catch((err: any) => {
      logger.debug('OSM fetch bypassed', { provider: 'osm', endpoint: '/api/interpreter', status: err?.response?.status, code: err?.code });
      return [] as Poi[];
    }),
    fetchPhotonPlaces(canonicalDestination, centerLat, centerLng, 32, archetype).catch(() => [] as Poi[]),
    fetchWikidataAroundPois(centerLat, centerLng, 24, archetype).catch(() => [] as Poi[]),
    fetchWikipediaPlaces(canonicalDestination, centerLat, centerLng, archetype).catch((err: any) => {
      logger.debug('Wikipedia geosearch bypassed', { provider: 'wikipedia', endpoint: '/w/api.php', status: err?.response?.status, code: err?.code });
      return [] as Poi[];
    }),
    fetchWikipediaPlaces(canonicalDestination, undefined, undefined, archetype).catch((err: any) => {
      logger.debug('Wikipedia text search bypassed', { provider: 'wikipedia', endpoint: '/w/api.php', status: err?.response?.status, code: err?.code });
      return [] as Poi[];
    })
  ]);
  candidatePois.push(...geoapifyPlaces, ...osmPlaces, ...photonPlaces, ...wikidataAroundPlaces, ...wikiGeoPlaces, ...wikiTextPlaces);

  // 5. Entity resolution & deduplication (<150m merge, multi-source verification)
  const resolvedPlaces = resolveAndDeduplicatePois(candidatePois, {
    centerLat,
    centerLng,
    maxRadiusM,
    destinationName: canonicalDestination,
    archetype,
    userInterests
  });
  if (resolvedPlaces.some(place => place.provenance?.verified)) {
    destinationRepository.saveVerified({
      name: canonicalDestination,
      aliases: canonicalDestination === destination ? [] : [destination],
      country: matchedDest?.state ? 'India' : undefined,
      adminArea: matchedDest?.state,
      coordinates: { lat: centerLat, lng: centerLng },
      archetype,
      verifiedPlaces: resolvedPlaces
    });
  }
  return resolvedPlaces;
}



