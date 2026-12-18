import axios from 'axios';
import { Archetype, DisambiguationCandidate } from '../../types/index.js';
import { classifyDestination } from '../../utils/geoClassifier.js';
import { normalizeDestinationName } from '../../utils/destinationAliases.js';
import { resolveDestination as checkDisambiguation } from '../disambiguationService.js';
import { logger } from '../../utils/logger.js';
import { appCache, LruTtlCache } from '../../utils/cache.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { isGeoapifyAvailable } from '../geoapifyClient.js';

export interface ResolvedDestination {
  query: string;
  canonicalName: string;
  originalName: string;
  formerOrAlternateNames: string[];
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  country: string;
  countryCode: string;
  adminArea: string; // state/province/region
  timezone: string;
  currency: { currency: string; symbol: string };
  drivingSide: 'left' | 'right';
  transitNorms: string[];
  archetype: Archetype;
  disambiguationOptions?: DisambiguationCandidate[];
  isAmbiguous: boolean;
}

const COUNTRY_CURRENCIES: Record<string, { currency: string; symbol: string }> = {
  IN: { currency: 'INR', symbol: '₹' },
  US: { currency: 'USD', symbol: '$' },
  GB: { currency: 'GBP', symbol: '£' },
  UK: { currency: 'GBP', symbol: '£' },
  JP: { currency: 'JPY', symbol: '¥' },
  AU: { currency: 'AUD', symbol: 'A$' },
  CA: { currency: 'CAD', symbol: 'C$' },
  CH: { currency: 'CHF', symbol: 'CHF' },
  AE: { currency: 'AED', symbol: 'AED' },
  SG: { currency: 'SGD', symbol: 'S$' },
  TH: { currency: 'THB', symbol: '฿' },
  NZ: { currency: 'NZD', symbol: 'NZ$' },
  ZA: { currency: 'ZAR', symbol: 'R' },
  LK: { currency: 'LKR', symbol: 'Rs' },
  NP: { currency: 'NPR', symbol: 'Rs' },
  MY: { currency: 'MYR', symbol: 'RM' },
  ID: { currency: 'IDR', symbol: 'Rp' },
  FR: { currency: 'EUR', symbol: '€' },
  DE: { currency: 'EUR', symbol: '€' },
  IT: { currency: 'EUR', symbol: '€' },
  ES: { currency: 'EUR', symbol: '€' },
  NL: { currency: 'EUR', symbol: '€' },
  BE: { currency: 'EUR', symbol: '€' },
  AT: { currency: 'EUR', symbol: '€' },
  IE: { currency: 'EUR', symbol: '€' },
  PT: { currency: 'EUR', symbol: '€' },
  GR: { currency: 'EUR', symbol: '€' },
  FI: { currency: 'EUR', symbol: '€' },
  CN: { currency: 'CNY', symbol: '¥' },
  VN: { currency: 'VND', symbol: '₫' },
  TR: { currency: 'TRY', symbol: '₺' },
  MM: { currency: 'MMK', symbol: 'K' },
  PK: { currency: 'PKR', symbol: 'Rs' },
  KR: { currency: 'KRW', symbol: '₩' },
  SE: { currency: 'SEK', symbol: 'kr' },
  NO: { currency: 'NOK', symbol: 'kr' },
  DK: { currency: 'DKK', symbol: 'kr' },
  EG: { currency: 'EGP', symbol: 'E£' },
  BR: { currency: 'BRL', symbol: 'R$' },
  MX: { currency: 'MXN', symbol: '$' }
};

const LEFT_DRIVE_COUNTRIES = new Set([
  'IN', 'GB', 'UK', 'JP', 'AU', 'NZ', 'ZA', 'TH', 'MY', 'SG', 'IE', 'CY', 'MT', 'KE', 'NP', 'LK', 'ID', 'PK'
]);

// Known former and alternate names
const HISTORIC_NAME_MAPPINGS: Record<string, { canonical: string; former: string[] }> = {
  osmanabad: { canonical: 'Dharashiv', former: ['Osmanabad'] },
  dharashiv: { canonical: 'Dharashiv', former: ['Osmanabad'] },
  bombay: { canonical: 'Mumbai', former: ['Bombay'] },
  mumbai: { canonical: 'Mumbai', former: ['Bombay'] },
  aurangabad: { canonical: 'Chhatrapati Sambhajinagar', former: ['Aurangabad'] },
  madras: { canonical: 'Chennai', former: ['Madras'] },
  chennai: { canonical: 'Chennai', former: ['Madras'] },
  calcutta: { canonical: 'Kolkata', former: ['Calcutta'] },
  kolkata: { canonical: 'Kolkata', former: ['Calcutta'] },
  bangalore: { canonical: 'Bengaluru', former: ['Bangalore'] },
  bengaluru: { canonical: 'Bengaluru', former: ['Bangalore'] },
  varanasi: { canonical: 'Varanasi', former: ['Kashi', 'Banaras', 'Benares'] },
  kashi: { canonical: 'Varanasi', former: ['Kashi', 'Banaras', 'Benares'] },
  banaras: { canonical: 'Varanasi', former: ['Kashi', 'Banaras', 'Benares'] },
  benares: { canonical: 'Varanasi', former: ['Kashi', 'Banaras', 'Benares'] },
  poona: { canonical: 'Pune', former: ['Poona'] },
  pune: { canonical: 'Pune', former: ['Poona'] },
  cochin: { canonical: 'Kochi', former: ['Cochin'] },
  kochi: { canonical: 'Kochi', former: ['Cochin'] },
  peking: { canonical: 'Beijing', former: ['Peking'] },
  beijing: { canonical: 'Beijing', former: ['Peking'] },
  saigon: { canonical: 'Ho Chi Minh City', former: ['Saigon', 'Prey Nokor'] },
  'ho chi minh': { canonical: 'Ho Chi Minh City', former: ['Saigon'] },
  'ho chi minh city': { canonical: 'Ho Chi Minh City', former: ['Saigon'] },
  canton: { canonical: 'Guangzhou', former: ['Canton'] },
  guangzhou: { canonical: 'Guangzhou', former: ['Canton'] },
  rangoon: { canonical: 'Yangon', former: ['Rangoon'] },
  yangon: { canonical: 'Yangon', former: ['Rangoon'] },
  constantinople: { canonical: 'Istanbul', former: ['Constantinople', 'Byzantium'] },
  byzantium: { canonical: 'Istanbul', former: ['Constantinople', 'Byzantium'] },
  istanbul: { canonical: 'Istanbul', former: ['Constantinople', 'Byzantium'] },
  baroda: { canonical: 'Vadodara', former: ['Baroda'] },
  vadodara: { canonical: 'Vadodara', former: ['Baroda'] },
  trivandrum: { canonical: 'Thiruvananthapuram', former: ['Trivandrum'] },
  thiruvananthapuram: { canonical: 'Thiruvananthapuram', former: ['Trivandrum'] }
};

const DEFAULT_DESTINATION_METADATA: Record<string, { lat: number; lng: number; country: string; countryCode: string; timezone: string; adminArea?: string; bbox?: [number, number, number, number] }> = {
  barcelona: { lat: 41.3879, lng: 2.1699, country: 'Spain', countryCode: 'ES', timezone: 'Europe/Madrid', adminArea: 'Catalonia' },
  madrid: { lat: 40.4168, lng: -3.7038, country: 'Spain', countryCode: 'ES', timezone: 'Europe/Madrid', adminArea: 'Community of Madrid' },
  kyoto: { lat: 35.0116, lng: 135.7681, country: 'Japan', countryCode: 'JP', timezone: 'Asia/Tokyo', adminArea: 'Kansai' },
  beijing: { lat: 39.9042, lng: 116.4074, country: 'China', countryCode: 'CN', timezone: 'Asia/Shanghai', adminArea: 'Beijing' },
  'ho chi minh city': { lat: 10.8231, lng: 106.6297, country: 'Vietnam', countryCode: 'VN', timezone: 'Asia/Ho_Chi_Minh', adminArea: 'Southeast' },
  guangzhou: { lat: 23.1291, lng: 113.2644, country: 'China', countryCode: 'CN', timezone: 'Asia/Shanghai', adminArea: 'Guangdong' },
  paris: { lat: 48.8566, lng: 2.3522, country: 'France', countryCode: 'FR', timezone: 'Europe/Paris', adminArea: 'Île-de-France' },
  london: { lat: 51.5074, lng: -0.1278, country: 'United Kingdom', countryCode: 'GB', timezone: 'Europe/London', adminArea: 'England' },
  tokyo: { lat: 35.6762, lng: 139.6503, country: 'Japan', countryCode: 'JP', timezone: 'Asia/Tokyo', adminArea: 'Kantō' },
  'new york': { lat: 40.7128, lng: -74.0060, country: 'United States', countryCode: 'US', timezone: 'America/New_York', adminArea: 'New York' },
  istanbul: { lat: 41.0082, lng: 28.9784, country: 'Turkey', countryCode: 'TR', timezone: 'Europe/Istanbul', adminArea: 'Marmara' },
  yangon: { lat: 16.8661, lng: 96.1951, country: 'Myanmar', countryCode: 'MM', timezone: 'Asia/Yangon', adminArea: 'Yangon' },
  dharashiv: { lat: 18.1856, lng: 76.0419, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Maharashtra' },
  bhoom: { lat: 18.4687, lng: 75.6669, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Maharashtra' },
  bamnoli: { lat: 17.7289, lng: 73.7915, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Maharashtra' },
  'kashmir valley': { lat: 34.0837, lng: 74.7973, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Jammu and Kashmir' },
  'jammu and kashmir': { lat: 34.0837, lng: 74.7973, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Jammu and Kashmir' },
  srinagar: { lat: 34.0837, lng: 74.7973, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Jammu and Kashmir' },
  gulmarg: { lat: 34.0484, lng: 74.3805, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Jammu and Kashmir' },
  pahalgam: { lat: 34.0161, lng: 75.3150, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Jammu and Kashmir' },
  sonamarg: { lat: 34.2996, lng: 75.2930, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Jammu and Kashmir' },
  kerala: { lat: 10.1632, lng: 76.6413, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Kerala' },
  munnar: { lat: 10.0889, lng: 77.0595, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Kerala' },
  alleppey: { lat: 9.4981, lng: 76.3388, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Kerala' },
  kochi: { lat: 9.9312, lng: 76.2673, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Kerala' },
  wayanad: { lat: 11.6854, lng: 76.1320, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Kerala' },
  thekkady: { lat: 9.6031, lng: 77.1615, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Kerala' },
  maharashtra: { lat: 18.8500, lng: 73.6500, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Maharashtra' },
  'madhya pradesh': { lat: 23.2599, lng: 77.4126, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh', bbox: [74.0, 21.1, 82.8, 26.9] },
  rajasthan: { lat: 26.2000, lng: 74.0000, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Rajasthan', bbox: [69.5, 23.0, 78.3, 30.2] },
  alibag: { lat: 18.6414, lng: 72.8722, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Maharashtra' },
  vasota: { lat: 17.6642, lng: 73.6944, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Maharashtra' },
  bhopal: { lat: 23.2599, lng: 77.4126, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh' },
  indore: { lat: 22.7196, lng: 75.8577, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh' },
  ujjain: { lat: 23.1765, lng: 75.7885, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh' },
  gwalior: { lat: 26.2183, lng: 78.1828, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh' },
  khajuraho: { lat: 24.8318, lng: 79.9199, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh' },
  orchha: { lat: 25.3519, lng: 78.6409, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh' },
  sanchi: { lat: 23.4800, lng: 77.7400, country: 'India', countryCode: 'IN', timezone: 'Asia/Kolkata', adminArea: 'Madhya Pradesh' },
  provence: { lat: 43.8352, lng: 5.9500, country: 'France', countryCode: 'FR', timezone: 'Europe/Paris', adminArea: 'Provence-Alpes-Côte d’Azur' },
  nice: { lat: 43.7102, lng: 7.2620, country: 'France', countryCode: 'FR', timezone: 'Europe/Paris', adminArea: 'Provence-Alpes-Côte d’Azur' }
};

function determineTransitNorms(countryCode: string, archetype: Archetype): string[] {
  const cc = (countryCode || 'IN').toUpperCase();
  if (cc === 'IN') {
    if (archetype === 'urban_metro') return ['Metro', 'Cab', 'Auto-Rickshaw', 'Walking'];
    if (archetype === 'heritage_cultural') return ['E-Rickshaw', 'Auto-Rickshaw', 'Cab', 'Walking'];
    if (archetype === 'coastal_beach') return ['Cab', 'Scooter', 'Auto-Rickshaw', 'Walking'];
    if (archetype === 'wildlife_nature') return ['Safari Vehicle', 'Cab', 'Walking'];
    return ['Cab', 'Auto-Rickshaw', 'Walking'];
  }
  if (cc === 'JP') {
    return ['Subway / Train', 'Bus', 'Walking', 'Taxi'];
  }
  if (cc === 'CN') {
    return ['Subway / Metro', 'Cab / DiDi', 'High-Speed Rail', 'Walking'];
  }
  if (cc === 'VN') {
    return ['Rideshare (Grab)', 'Cab / Taxi', 'Walking', 'Scooter'];
  }
  if (cc === 'TR') {
    return ['Metro / Tram', 'Ferry', 'Walking', 'Taxi'];
  }
  if (cc === 'PK') {
    return ['Cab / Careem', 'Auto-Rickshaw', 'Walking'];
  }
  if (['FR', 'DE', 'IT', 'ES', 'NL', 'BE', 'AT', 'GB', 'UK'].includes(cc)) {
    return ['Metro / Tram', 'Suburban Rail', 'Walking', 'Taxi / Rideshare'];
  }
  if (cc === 'US' || cc === 'CA') {
    if (archetype === 'urban_metro') return ['Subway / Rail', 'Rideshare (Uber/Lyft)', 'Walking', 'Rental Car'];
    return ['Rental Car', 'Rideshare', 'Walking'];
  }
  return ['Cab / Taxi', 'Public Transit', 'Walking'];
}

export async function resolveDestinationGeography(
  rawQuery: string,
  language = 'en',
  userInterests: string[] = []
): Promise<ResolvedDestination> {
  const trimmed = (rawQuery || '').trim();
  const lower = trimmed.toLowerCase();

  const cacheKey = LruTtlCache.hashKey('dest_geography_v2', { query: lower, language });
  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    // 1. Check disambiguation
    const disambig = checkDisambiguation(trimmed);
    const isAmbiguous = disambig.needsDisambiguation;
    const disambiguationOptions = disambig.options;

    // 2. Resolve canonical name and former names
    let canonicalName = normalizeDestinationName(trimmed);
    const formerOrAlternateNames: string[] = [];

    const historicEntry = HISTORIC_NAME_MAPPINGS[lower] || HISTORIC_NAME_MAPPINGS[canonicalName.toLowerCase()];
    if (historicEntry) {
      canonicalName = historicEntry.canonical;
      formerOrAlternateNames.push(...historicEntry.former);
    }
    if (!formerOrAlternateNames.includes(trimmed) && trimmed.toLowerCase() !== canonicalName.toLowerCase()) {
      formerOrAlternateNames.push(trimmed);
    }

    // 3. Check curated destination catalog first for instant coordinates and details
    const matchedCurated = DESTINATIONS.find(d =>
      d.name.toLowerCase() === canonicalName.toLowerCase() ||
      d.name.toLowerCase() === lower ||
      d.id.toLowerCase() === lower.replace(/[^a-z0-9]/g, '-')
    );

    let lat = matchedCurated?.coordinates.lat;
    let lng = matchedCurated?.coordinates.lng;
    let country = matchedCurated ? 'India' : '';
    let countryCode = matchedCurated ? 'IN' : '';
    let adminArea = matchedCurated?.state || '';
    let timezone = matchedCurated ? 'Asia/Kolkata' : 'UTC';
    let bbox: [number, number, number, number] | undefined;

    // Pre-apply curated international metadata if matched (avoids defaulting international hubs to India)
    const lowerCanonPre = canonicalName.toLowerCase();
    const preDefaultMeta = DEFAULT_DESTINATION_METADATA[lowerCanonPre] || DEFAULT_DESTINATION_METADATA[lower];
    if (preDefaultMeta) {
      if (lat === undefined) lat = preDefaultMeta.lat;
      if (lng === undefined) lng = preDefaultMeta.lng;
      country = preDefaultMeta.country;
      countryCode = preDefaultMeta.countryCode;
      timezone = preDefaultMeta.timezone;
      if (!adminArea && preDefaultMeta.adminArea) adminArea = preDefaultMeta.adminArea;
      if (!bbox && preDefaultMeta.bbox) bbox = preDefaultMeta.bbox;
    }

    // 4. Geocode via Geoapify (with language) when active
    const apiKey = process.env.GEOAPIFY_API_KEY;
    const geocodeText = preDefaultMeta ? `${canonicalName}, ${preDefaultMeta.country}` : canonicalName;
    if (apiKey && isGeoapifyAvailable()) {
      try {
        const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(geocodeText)}&lang=${encodeURIComponent(language)}&limit=1&apiKey=${apiKey}`;
        const res = await axios.get(url, { timeout: 4500 });
        if (res.data?.features?.length > 0) {
          const feat = res.data.features[0];
          const p = feat.properties;
          if (!preDefaultMeta) {
            lat = p.lat ?? lat;
            lng = p.lon ?? lng;
            if (p.country) country = p.country;
            if (p.country_code) countryCode = p.country_code.toUpperCase();
            adminArea = p.state || p.county || p.region || adminArea;
            if (p.timezone?.name) timezone = p.timezone.name;
          }
          if (feat.bbox && Array.isArray(feat.bbox) && feat.bbox.length === 4) {
            bbox = feat.bbox as [number, number, number, number];
          }
        }
      } catch (err: any) {
        logger.debug('Geoapify geocode error in destinationResolver; using catalog / Nominatim fallback', {
          query: canonicalName,
          status: err?.response?.status
        });
      }
    }

    // 5. Nominatim fallback if coordinates still missing
    if (lat === undefined || lng === undefined) {
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(geocodeText)}&format=json&limit=1&accept-language=${encodeURIComponent(language)}&addressdetails=1`;
        const res = await axios.get(nomUrl, {
          headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
          timeout: 4000
        });
        if (res.data && res.data.length > 0) {
          const item = res.data[0];
          lat = parseFloat(item.lat);
          lng = parseFloat(item.lon);
          if (item.address?.country) country = item.address.country;
          if (item.address?.country_code) countryCode = item.address.country_code.toUpperCase();
          adminArea = item.address?.state || item.address?.county || adminArea;
          if (!bbox && Array.isArray(item.boundingbox) && item.boundingbox.length === 4) {
            const [sLat, nLat, wLng, eLng] = item.boundingbox.map(Number);
            if ([sLat, nLat, wLng, eLng].every(Number.isFinite)) {
              bbox = [wLng, sLat, eLng, nLat];
            }
          }
        }
      } catch (err: any) {
        logger.debug('Nominatim geocode error in destinationResolver', { query: canonicalName });
      }
    }

    // 5B. Free Open-Meteo & Wikipedia coordinate fallbacks before curated default (prevents wrong centroid on Nominatim 429)
    if (lat === undefined || lng === undefined) {
      try {
        const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(canonicalName)}&count=1&format=json`;
        const omRes = await axios.get(omUrl, { timeout: 3500 });
        const top = omRes.data?.results?.[0];
        if (top && typeof top.latitude === 'number' && typeof top.longitude === 'number') {
          lat = top.latitude;
          lng = top.longitude;
          if (top.country) country = top.country;
          if (top.country_code) countryCode = String(top.country_code).toUpperCase();
          if (top.admin1) adminArea = top.admin1;
          if (top.timezone) timezone = top.timezone;
        }
      } catch {
        // continue to Wikipedia geocoordinate lookup
      }
    }

    if (lat === undefined || lng === undefined) {
      try {
        const wikiGeoUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&titles=${encodeURIComponent(canonicalName)}&redirects=1&format=json`;
        const wRes = await axios.get(wikiGeoUrl, {
          headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
          timeout: 3500
        });
        const pages = Object.values(wRes.data?.query?.pages || {}) as any[];
        const coordPage = pages.find((p) => Array.isArray(p?.coordinates) && p.coordinates.length > 0);
        if (coordPage?.coordinates?.[0]) {
          lat = Number(coordPage.coordinates[0].lat);
          lng = Number(coordPage.coordinates[0].lon);
        }
      } catch {
        // continue to default metadata
      }
    }

    // Default fallback coordinates if all geocoding failed
    const lowerCanon = canonicalName.toLowerCase();
    const defaultMeta = DEFAULT_DESTINATION_METADATA[lowerCanon] || DEFAULT_DESTINATION_METADATA[lower];
    if (lat === undefined || lng === undefined) {
      if (defaultMeta) {
        lat = defaultMeta.lat;
        lng = defaultMeta.lng;
        country = defaultMeta.country;
        countryCode = defaultMeta.countryCode;
        timezone = defaultMeta.timezone;
        if (defaultMeta.adminArea) adminArea = defaultMeta.adminArea;
        if (!bbox && defaultMeta.bbox) bbox = defaultMeta.bbox;
      } else {
        lat = 18.1856;
        lng = 76.0419; // Default Dharashiv
      }
    }

    // 6. Currency, Driving side, Transit norms — ensure international areas never stay tagged India
    const adminLower = adminArea.toLowerCase();
    if (!countryCode || countryCode === 'IN' || country === 'India') {
      if (lowerCanon.includes('tokyo') || lowerCanon.includes('kyoto') || lowerCanon.includes('osaka') || lowerCanon.includes('japan')) {
        country = 'Japan';
        countryCode = 'JP';
        timezone = 'Asia/Tokyo';
      } else if (lowerCanon.includes('paris') || lowerCanon.includes('france') || adminLower.includes('île-de-france')) {
        country = 'France';
        countryCode = 'FR';
        timezone = 'Europe/Paris';
      } else if (lowerCanon.includes('london') || lowerCanon.includes('edinburgh') || adminLower.includes('greater london') || adminLower.includes('england') || adminLower.includes('scotland')) {
        country = 'United Kingdom';
        countryCode = 'GB';
        timezone = 'Europe/London';
      } else if (lowerCanon.includes('new york') || lowerCanon.includes('california') || adminLower.includes('new york')) {
        country = 'United States';
        countryCode = 'US';
        timezone = 'America/New_York';
      } else if (lowerCanon.includes('beijing') || lowerCanon.includes('peking') || lowerCanon.includes('guangzhou') || lowerCanon.includes('canton') || lowerCanon.includes('china')) {
        country = 'China';
        countryCode = 'CN';
        timezone = 'Asia/Shanghai';
      } else if (lowerCanon.includes('saigon') || lowerCanon.includes('ho chi minh') || lowerCanon.includes('vietnam')) {
        country = 'Vietnam';
        countryCode = 'VN';
        timezone = 'Asia/Ho_Chi_Minh';
      } else if (lowerCanon.includes('istanbul') || lowerCanon.includes('constantinople') || lowerCanon.includes('turkey')) {
        country = 'Turkey';
        countryCode = 'TR';
        timezone = 'Europe/Istanbul';
      } else if (lowerCanon.includes('yangon') || lowerCanon.includes('rangoon') || lowerCanon.includes('myanmar')) {
        country = 'Myanmar';
        countryCode = 'MM';
        timezone = 'Asia/Yangon';
      } else if (!countryCode) {
        country = 'India';
        countryCode = 'IN';
        timezone = 'Asia/Kolkata';
        if (!adminArea) adminArea = 'Maharashtra';
      }
    }

    const currency = COUNTRY_CURRENCIES[countryCode] || { currency: 'INR', symbol: '₹' };
    const drivingSide: 'left' | 'right' = LEFT_DRIVE_COUNTRIES.has(countryCode) ? 'left' : 'right';

    // 7. Archetype classification
    const classification = classifyDestination(canonicalName, userInterests);
    const transitNorms = determineTransitNorms(countryCode, classification.primary);

    return {
      query: trimmed,
      canonicalName,
      originalName: trimmed,
      formerOrAlternateNames,
      coordinates: { lat, lng },
      bbox,
      country,
      countryCode,
      adminArea,
      timezone,
      currency,
      drivingSide,
      transitNorms,
      archetype: classification.primary,
      disambiguationOptions,
      isAmbiguous
    };
  });
}
