import axios from 'axios';
import { appCache, LruTtlCache } from '../../utils/cache.js';
import { logger } from '../../utils/logger.js';
import { Poi } from '../../types/index.js';
import { haversineKm } from '../placesService.js';
import { isGeoapifyAvailable } from '../geoapifyClient.js';
import { PoiImageMetadata } from './poiImageService.js';
import {
  discoverRegionalPois,
  PoiVerificationStatus,
  RegionalDiscoveryReport,
  SubHubAnchor,
} from './regionalDiscoveryService.js';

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
  bbox?: [number, number, number, number]; // [westLng, southLat, eastLng, northLat]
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

export interface EarthDiscoveredPoi extends Poi {
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  verificationStatus: PoiVerificationStatus;
  verificationWarnings: string[];
  sourceUrls: string[];
  touristCategory: string;
  touristRelevanceScore: number;
  weightedScore: number;
  distanceFromCenterKm: number;
  rankReason: string;
  image?: string;
  imageAttribution?: PoiImageMetadata | Poi['imageAttribution'];
}

export interface EarthDiscoveryResult {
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
  pois: EarthDiscoveredPoi[];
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
  report?: RegionalDiscoveryReport;
}

// Respect Nominatim 1 req/s rate limit across concurrent discovery requests
let lastNominatimCallAt = 0;
let nominatimQueue: Promise<void> = Promise.resolve();

async function fetchNominatimThrottled<T>(url: string, timeoutMs = 5500): Promise<T | null> {
  let result: T | null = null;
  const run = nominatimQueue.then(async () => {
    const elapsed = Date.now() - lastNominatimCallAt;
    if (elapsed < 1050) {
      await new Promise((r) => setTimeout(r, 1050 - elapsed));
    }
    lastNominatimCallAt = Date.now();
    try {
      const res = await axios.get<T>(url, {
        headers: { 'User-Agent': 'YatrioTravelPlatform/1.0 (earth-discovery; contact@yatrio.com)' },
        timeout: timeoutMs,
      });
      result = res.data;
    } catch (err: any) {
      logger.debug('Nominatim request failed cleanly', {
        url: url.split('?')[0],
        status: err?.response?.status,
        message: err?.message,
      });
      result = null;
    }
  });
  nominatimQueue = run.catch(() => {});
  await run;
  return result;
}

/**
 * Downsamples large GeoJSON polygons/multipolygons to keep wire payloads fast
 * while maintaining recognizable borders on the MapLibre globe.
 */
function simplifyRing(ring: number[][], maxPoints = 180): number[][] {
  if (!Array.isArray(ring) || ring.length <= maxPoints) return ring;
  const step = Math.ceil(ring.length / maxPoints);
  const out: number[][] = [];
  for (let i = 0; i < ring.length; i += step) {
    out.push(ring[i]);
  }
  const first = ring[0];
  const lastOut = out[out.length - 1];
  if (first && lastOut && (first[0] !== lastOut[0] || first[1] !== lastOut[1])) {
    out.push(first);
  }
  return out;
}

function simplifyGeoJson(geom: any): any | undefined {
  if (!geom || !geom.type || !geom.coordinates) return undefined;
  if (geom.type === 'Polygon') {
    return {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: geom.coordinates.slice(0, 6).map((r: number[][]) => simplifyRing(r, 180)),
      },
    };
  }
  if (geom.type === 'MultiPolygon') {
    return {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiPolygon',
        coordinates: geom.coordinates
          .slice(0, 14)
          .map((poly: number[][][]) => poly.slice(0, 3).map((r) => simplifyRing(r, 120))),
      },
    };
  }
  return undefined;
}

function parseNominatimBbox(boundingbox?: [string, string, string, string]): [number, number, number, number] | undefined {
  if (!Array.isArray(boundingbox) || boundingbox.length !== 4) return undefined;
  const south = parseFloat(boundingbox[0]);
  const north = parseFloat(boundingbox[1]);
  const west = parseFloat(boundingbox[2]);
  const east = parseFloat(boundingbox[3]);
  if ([south, north, west, east].every(Number.isFinite)) {
    return [west, south, east, north];
  }
  return undefined;
}

/**
 * Verified global starter atlas — real coordinates & regional structure used as instant navigation
 * hints while dynamic OSM Nominatim / Overpass / Wikipedia handle ANY destination worldwide.
 */
const ATLAS_NODES: Record<string, GeoHierarchyNode> = {
  india: {
    id: 'country-india',
    level: 'country',
    name: 'India',
    country: 'India',
    countryCode: 'IN',
    coordinates: { lat: 22.5937, lng: 78.9629 },
    bbox: [68.1, 6.7, 97.4, 35.5],
    subtitle: 'South Asia • Diverse Himalayas, Backwaters, Heritage Forts & Sacred Rivers',
    description: 'Explore northern alpine valleys, verdant southern lagoons, historic western forts, sacred riverfront cities, and tropical islands.',
    recommendedDays: '4 – 14 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Jammu and Kashmir', level: 'region', tagline: 'Kashmir Valley, alpine meadows, Dal Lake & glaciers', coordinates: { lat: 34.0837, lng: 74.7973 }, bbox: [73.6, 32.5, 76.0, 34.8] },
      { name: 'Kerala', level: 'region', tagline: 'Emerald backwaters, Munnar tea hills & spice forests', coordinates: { lat: 10.1632, lng: 76.6413 }, bbox: [74.8, 8.2, 77.4, 12.8] },
      { name: 'Maharashtra', level: 'region', tagline: 'Sahyadri hill stations, ancient caves, forts & Pune', coordinates: { lat: 18.85, lng: 73.65 }, bbox: [72.6, 15.6, 80.9, 22.0] },
      { name: 'Himachal Pradesh', level: 'region', tagline: 'Manali, cedar valleys, mountain passes & monasteries', coordinates: { lat: 32.1, lng: 77.2 }, bbox: [75.5, 30.3, 79.0, 33.2] },
      { name: 'Rajasthan', level: 'region', tagline: 'Royal forts, desert dunes, lakes & pink stone palaces', coordinates: { lat: 26.2, lng: 74.0 }, bbox: [69.5, 23.0, 78.3, 30.2] },
      { name: 'Madhya Pradesh', level: 'region', tagline: 'Sanchi, Khajuraho, Orchha, Gwalior, Bhopal & Bhimbetka heritage circuits', coordinates: { lat: 23.2599, lng: 77.4126 }, bbox: [74.0, 21.1, 82.8, 26.9] },
      { name: 'Goa', level: 'region', tagline: 'Arabian Sea beaches, Konkan forts & heritage churches', coordinates: { lat: 15.35, lng: 74.0 }, bbox: [73.65, 14.88, 74.35, 15.82] },
      { name: 'Uttar Pradesh', level: 'region', tagline: 'Varanasi ghats, Sarnath heritage & Taj Mahal corridor', coordinates: { lat: 26.85, lng: 80.95 }, bbox: [77.1, 23.9, 84.6, 30.4] },
      { name: 'Uttarakhand', level: 'region', tagline: 'Himalayan rivers, Rishikesh & scenic mountain ridges', coordinates: { lat: 30.15, lng: 79.0 }, bbox: [77.5, 28.7, 81.0, 31.4] },
    ],
  },
  'jammu and kashmir': {
    id: 'region-jk',
    level: 'region',
    name: 'Jammu and Kashmir',
    country: 'India',
    countryCode: 'IN',
    region: 'Jammu and Kashmir',
    coordinates: { lat: 34.0837, lng: 74.7973 },
    bbox: [73.6, 32.5, 76.0, 34.8],
    subtitle: 'Northern Himalayas • Srinagar, Gulmarg, Pahalgam & Sonamarg',
    description: 'Home to the glacial Kashmir Valley, shimmering Dal Lake houseboats, terraced Mughal gardens, pine-lined meadow valleys, and high mountain passes.',
    recommendedDays: '4 – 7 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Kashmir Valley', level: 'region', tagline: 'Central valley spanning Srinagar, Gulmarg, Pahalgam & Sonamarg', coordinates: { lat: 34.0837, lng: 74.7973 }, bbox: [74.1, 33.4, 75.7, 34.5] },
      { name: 'Srinagar', level: 'city', tagline: 'Dal Lake, Nigeen Lake, Mughal Gardens & Old City heritage', coordinates: { lat: 34.0837, lng: 74.7973 }, bbox: [74.65, 33.98, 74.98, 34.22] },
      { name: 'Gulmarg', level: 'city', tagline: 'High-altitude Gondola ridge, pine meadows & Apharwat Peak', coordinates: { lat: 34.0484, lng: 74.3805 }, bbox: [74.30, 33.98, 74.46, 34.12] },
      { name: 'Pahalgam', level: 'city', tagline: 'Lidder River valley, Betaab Valley, Aru & pine trails', coordinates: { lat: 34.0161, lng: 75.3150 }, bbox: [75.15, 33.92, 75.46, 34.16] },
      { name: 'Sonamarg', level: 'city', tagline: 'Golden meadow gateway, Thajiwas Glacier & Sindh Valley', coordinates: { lat: 34.2996, lng: 75.2930 }, bbox: [75.20, 34.22, 75.42, 34.36] },
    ],
  },
  'kashmir valley': {
    id: 'region-kashmir-valley',
    level: 'region',
    name: 'Kashmir Valley',
    country: 'India',
    countryCode: 'IN',
    region: 'Jammu and Kashmir',
    coordinates: { lat: 34.0837, lng: 74.7973 },
    bbox: [74.1, 33.4, 75.7, 34.5],
    subtitle: 'Kashmir Valley • Dal Lake, Mughal Gardens, Gulmarg, Pahalgam & Sonamarg',
    description: 'An iconic intermontane Himalayan valley connecting lakeside gardens in Srinagar with meadow resorts in Gulmarg, riverside trails in Pahalgam, and glaciers in Sonamarg.',
    recommendedDays: '4 – 6 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Srinagar', level: 'city', tagline: 'Dal Lake, Shalimar Bagh, Nishat Bagh & Hazratbal', coordinates: { lat: 34.0837, lng: 74.7973 }, bbox: [74.65, 33.98, 74.98, 34.22] },
      { name: 'Gulmarg', level: 'city', tagline: 'Gondola cable car, meadow slopes & St. Mary’s Church', coordinates: { lat: 34.0484, lng: 74.3805 }, bbox: [74.30, 33.98, 74.46, 34.12] },
      { name: 'Pahalgam', level: 'city', tagline: 'Betaab Valley, Aru Valley & Baisaran alpine meadows', coordinates: { lat: 34.0161, lng: 75.3150 }, bbox: [75.15, 33.92, 75.46, 34.16] },
      { name: 'Sonamarg', level: 'city', tagline: 'Thajiwas Glacier & Sindh alpine gorge', coordinates: { lat: 34.2996, lng: 75.2930 }, bbox: [75.20, 34.22, 75.42, 34.36] },
    ],
  },
  kerala: {
    id: 'region-kerala',
    level: 'region',
    name: 'Kerala',
    country: 'India',
    countryCode: 'IN',
    region: 'Kerala',
    coordinates: { lat: 10.1632, lng: 76.6413 },
    bbox: [74.85, 8.25, 77.38, 12.78],
    subtitle: 'South India • Munnar Tea Hills, Alleppey Backwaters, Kochi & Wayanad',
    description: 'A lush tropical state pairing misty Western Ghats plantations and waterfalls in Munnar & Wayanad with houseboat canals in Alleppey and historic Fort Kochi.',
    recommendedDays: '4 – 8 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Munnar', level: 'city', tagline: 'High-elevation tea estates, Eravikulam & Anamudi hills', coordinates: { lat: 10.0889, lng: 77.0595 }, bbox: [76.90, 9.95, 77.22, 10.24] },
      { name: 'Alleppey', level: 'city', tagline: 'Alappuzha backwater canals, Vembanad Lake & Marari coast', coordinates: { lat: 9.4981, lng: 76.3388 }, bbox: [76.26, 9.35, 76.48, 9.65] },
      { name: 'Kochi', level: 'city', tagline: 'Fort Kochi heritage, Chinese fishing nets & Mattancherry', coordinates: { lat: 9.9312, lng: 76.2673 }, bbox: [76.18, 9.88, 76.40, 10.06] },
      { name: 'Thekkady', level: 'city', tagline: 'Periyar wildlife reserve, spice plantations & forest lake', coordinates: { lat: 9.6031, lng: 77.1615 }, bbox: [77.08, 9.45, 77.32, 9.72] },
      { name: 'Wayanad', level: 'city', tagline: 'Edakkal caves, Chembra peak, waterfalls & misty forests', coordinates: { lat: 11.6854, lng: 76.1320 }, bbox: [75.82, 11.45, 76.45, 11.95] },
    ],
  },
  maharashtra: {
    id: 'region-maharashtra',
    level: 'region',
    name: 'Maharashtra',
    country: 'India',
    countryCode: 'IN',
    region: 'Maharashtra',
    coordinates: { lat: 18.8500, lng: 73.6500 },
    bbox: [72.6, 15.6, 80.9, 22.0],
    subtitle: 'Western India • Sahyadri Forts, Pune, Matheran, Lonavala & Coast',
    description: 'Explore ancient rock-cut Buddhist caves, Maratha hill fortresses across the Western Ghats, misty plateau escapes, and coastal Konkan beaches.',
    recommendedDays: '2 – 6 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Pune', level: 'city', tagline: 'Shaniwar Wada, Sinhagad Fort, Pashan & Sahyadri trails', coordinates: { lat: 18.5204, lng: 73.8567 }, bbox: [73.65, 18.35, 74.05, 18.70] },
      { name: 'Matheran', level: 'city', tagline: 'Vehicle-free red-soil ridge, Charlotte Lake & Panorama Point', coordinates: { lat: 18.9902, lng: 73.2700 }, bbox: [73.22, 18.95, 73.33, 19.03] },
      { name: 'Lonavala', level: 'city', tagline: 'Karla & Bhaja Caves, Tiger Point & Sahyadri waterfalls', coordinates: { lat: 18.7557, lng: 73.4091 }, bbox: [73.32, 18.65, 73.55, 18.85] },
      { name: 'Mahabaleshwar', level: 'city', tagline: 'Strawberry valleys, Pratapgad Fort & Arthur’s Seat overlooks', coordinates: { lat: 17.9307, lng: 73.6477 }, bbox: [73.50, 17.85, 73.85, 18.05] },
      { name: 'Mumbai', level: 'city', tagline: 'Gateway of India, Elephanta Caves & Marine Drive promenade', coordinates: { lat: 18.9220, lng: 72.8347 }, bbox: [72.75, 18.88, 73.02, 19.25] },
    ],
  },
  'madhya pradesh': {
    id: 'region-madhya-pradesh',
    level: 'region',
    name: 'Madhya Pradesh',
    country: 'India',
    countryCode: 'IN',
    region: 'Madhya Pradesh',
    coordinates: { lat: 23.2599, lng: 77.4126 },
    bbox: [74.0, 21.1, 82.8, 26.9],
    subtitle: 'Central India • Bhopal, Sanchi, Bhimbetka, Khajuraho, Orchha, Gwalior & Indore',
    description: 'India’s heartland of UNESCO rock shelters and Buddhist stupas, Chandela sandstone temples in Khajuraho, Bundela river palaces in Orchha, Gwalior hill citadels, Mandu fortresses, and Pachmarhi hills.',
    recommendedDays: '4 – 10 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Bhopal', level: 'city', tagline: 'Bhojtal Upper Lake, Tribal Museum, Taj-ul-Masajid & cultural heritage', coordinates: { lat: 23.2599, lng: 77.4126 }, bbox: [77.28, 23.16, 77.52, 23.34] },
      { name: 'Sanchi', level: 'city', tagline: 'Great Sanchi Stupa, Ashoka Pillar, Raisen Fort & Udayagiri Caves', coordinates: { lat: 23.4800, lng: 77.7400 }, bbox: [77.65, 23.38, 77.88, 23.56] },
      { name: 'Bhimbetka', level: 'city', tagline: 'UNESCO Prehistoric Rock Shelters & Bhojpur Bhojeshwar Temple', coordinates: { lat: 22.9372, lng: 77.6125 }, bbox: [77.50, 22.85, 77.72, 23.15] },
      { name: 'Khajuraho', level: 'city', tagline: 'UNESCO Western Group of Temples, Kandariya Mahadeva & Panna sanctuary', coordinates: { lat: 24.8318, lng: 79.9199 }, bbox: [79.82, 24.75, 80.10, 24.92] },
      { name: 'Orchha', level: 'city', tagline: 'Jahangir Mahal, Raja Mahal, Chaturbhuj Temple & Betwa River chhatris', coordinates: { lat: 25.3519, lng: 78.6409 }, bbox: [78.55, 25.28, 78.74, 25.42] },
      { name: 'Gwalior', level: 'city', tagline: 'Gwalior Hill Fort, Jai Vilas Palace, Sas-Bahu Temples & Tansen Tomb', coordinates: { lat: 26.2183, lng: 78.1828 }, bbox: [78.08, 26.15, 78.28, 26.30] },
      { name: 'Ujjain', level: 'city', tagline: 'Mahakaleshwar corridor, Ram Ghat & Ved Shala observatory', coordinates: { lat: 23.1765, lng: 75.7885 }, bbox: [75.70, 23.10, 75.88, 23.25] },
      { name: 'Indore', level: 'city', tagline: 'Rajwada Palace, Lal Bagh Palace, Mandu fortress & Maheshwar riverfront', coordinates: { lat: 22.7196, lng: 75.8577 }, bbox: [75.35, 22.15, 76.00, 22.82] },
      { name: 'Pachmarhi', level: 'city', tagline: 'Satpura Queen plateau, Bee Falls, Dhupgarh sunset & Pandav Caves', coordinates: { lat: 22.4674, lng: 78.4346 }, bbox: [78.32, 22.38, 78.55, 22.55] },
    ],
  },
  rajasthan: {
    id: 'region-rajasthan',
    level: 'region',
    name: 'Rajasthan',
    country: 'India',
    countryCode: 'IN',
    region: 'Rajasthan',
    coordinates: { lat: 26.9124, lng: 75.7873 },
    bbox: [69.5, 23.0, 78.3, 30.2],
    subtitle: 'Western India • Jaipur, Udaipur, Jodhpur, Jaisalmer & Pushkar',
    description: 'Royal Rajput citadels, marble palaces overlooking Pichola Lake, blue-city lanes in Jodhpur, Thar desert dunes in Jaisalmer, and pink-stone astronomical heritage.',
    recommendedDays: '4 – 10 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Jaipur', level: 'city', tagline: 'Amber Fort, Hawa Mahal, City Palace & Jantar Mantar', coordinates: { lat: 26.9124, lng: 75.7873 }, bbox: [75.65, 26.78, 75.95, 27.05] },
      { name: 'Udaipur', level: 'city', tagline: 'City Palace, Lake Pichola, Saheliyon Ki Bari & Kumbhalgarh', coordinates: { lat: 24.5854, lng: 73.7125 }, bbox: [73.55, 24.48, 73.82, 24.70] },
      { name: 'Jodhpur', level: 'city', tagline: 'Mehrangarh Fort, Jaswant Thada & Umaid Bhawan Palace', coordinates: { lat: 26.2389, lng: 73.0243 }, bbox: [72.90, 26.15, 73.15, 26.35] },
      { name: 'Jaisalmer', level: 'city', tagline: 'Sonar Qila Golden Fort, Patwon Ki Haveli & Sam dunes', coordinates: { lat: 26.9157, lng: 70.9083 }, bbox: [70.75, 26.80, 71.05, 27.02] },
      { name: 'Pushkar', level: 'city', tagline: 'Pushkar Lake ghats, Brahma Temple & Savitri hilltop ropeway', coordinates: { lat: 26.4897, lng: 74.5511 }, bbox: [74.50, 26.44, 74.62, 26.55] },
    ],
  },
  'uttar pradesh': {
    id: 'region-up',
    level: 'region',
    name: 'Uttar Pradesh',
    country: 'India',
    countryCode: 'IN',
    region: 'Uttar Pradesh',
    coordinates: { lat: 26.8467, lng: 80.9462 },
    bbox: [77.1, 23.9, 84.6, 30.4],
    subtitle: 'Northern India • Varanasi, Agra, Ayodhya & Lucknow',
    description: 'Ancient river ghats of Kashi, Mughal marble monuments in Agra & Fatehpur Sikri, Nawab-era heritage in Lucknow, and Buddhist stupas at Sarnath.',
    recommendedDays: '4 – 8 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Varanasi', level: 'city', tagline: 'Dashashwamedh Ghat, Kashi Vishwanath & Sarnath', coordinates: { lat: 25.3176, lng: 82.9739 } },
      { name: 'Agra', level: 'city', tagline: 'Taj Mahal, Agra Fort, Mehtab Bagh & Fatehpur Sikri', coordinates: { lat: 27.1767, lng: 78.0081 } },
      { name: 'Lucknow', level: 'city', tagline: 'Bara Imambara, Rumi Darwaza & British Residency', coordinates: { lat: 26.8467, lng: 80.9462 } },
      { name: 'Ayodhya', level: 'city', tagline: 'Ram Mandir, Hanuman Garhi & Saryu River ghats', coordinates: { lat: 26.7922, lng: 82.1998 } },
    ],
  },
  'himachal pradesh': {
    id: 'region-hp',
    level: 'region',
    name: 'Himachal Pradesh',
    country: 'India',
    countryCode: 'IN',
    region: 'Himachal Pradesh',
    coordinates: { lat: 31.78, lng: 77.17 },
    bbox: [75.5, 30.3, 79.0, 33.2],
    subtitle: 'Western Himalayas • Shimla, Manali, Dharamshala & Spiti',
    description: 'High Himalayan mountain valleys, Tibetan monasteries, colonial hill ridges, deodar forests, and scenic passes.',
    recommendedDays: '4 – 9 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Manali', level: 'city', tagline: 'Hadimba Temple, Solang Valley & Rohtang corridor', coordinates: { lat: 32.2432, lng: 77.1892 } },
      { name: 'Shimla', level: 'city', tagline: 'The Ridge, Jakhu Temple & Kalka-Shimla heritage rail', coordinates: { lat: 31.1048, lng: 77.1734 } },
      { name: 'Dharamshala', level: 'city', tagline: 'McLeod Ganj, Dalai Lama Temple, Bhagsu Waterfall & Triund', coordinates: { lat: 32.2190, lng: 76.3234 } },
    ],
  },
  uttarakhand: {
    id: 'region-uk',
    level: 'region',
    name: 'Uttarakhand',
    country: 'India',
    countryCode: 'IN',
    region: 'Uttarakhand',
    coordinates: { lat: 30.0668, lng: 79.0193 },
    bbox: [77.5, 28.7, 81.0, 31.4],
    subtitle: 'Garhwal & Kumaon • Rishikesh, Nainital, Mussoorie & Haridwar',
    description: 'Sacred Ganga ghats in Haridwar & Rishikesh, Kumaon lakes in Nainital, alpine meadows, and Jim Corbett wildlife.',
    recommendedDays: '4 – 8 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Rishikesh', level: 'city', tagline: 'Lakshman Jhula, Triveni Ghat Ganga Aarti & Beatles Ashram', coordinates: { lat: 30.0869, lng: 78.2676 } },
      { name: 'Nainital', level: 'city', tagline: 'Naini Lake, Naina Peak & Snow View Point', coordinates: { lat: 29.3919, lng: 79.4542 } },
      { name: 'Mussoorie', level: 'city', tagline: 'Kempty Falls, Lal Tibba & Camel’s Back Road', coordinates: { lat: 30.4598, lng: 78.0644 } },
    ],
  },
  france: {
    id: 'country-france',
    level: 'country',
    name: 'France',
    country: 'France',
    countryCode: 'FR',
    coordinates: { lat: 46.6034, lng: 2.2137 },
    bbox: [-4.8, 41.3, 9.6, 51.1],
    subtitle: 'Western Europe • Paris Boulevards, Provence Lavender, Côte d’Azur & Alps',
    description: 'From riverside Parisian landmarks and Loire Valley châteaux to Mediterranean coastal promenades in Nice and Provençal hilltop villages.',
    recommendedDays: '4 – 10 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Paris', level: 'city', tagline: 'Seine banks, Louvre, Eiffel Tower, Montmartre & Île de la Cité', coordinates: { lat: 48.8566, lng: 2.3522 }, bbox: [2.22, 48.80, 2.47, 48.92] },
      { name: 'Provence', level: 'region', tagline: 'Nice coastline, Avignon, Marseille & sunlit hilltop towns', coordinates: { lat: 43.9352, lng: 6.0679 }, bbox: [4.6, 43.1, 7.6, 44.6] },
      { name: 'Nice', level: 'city', tagline: 'Promenade des Anglais, Castle Hill & Old Town markets', coordinates: { lat: 43.7102, lng: 7.2620 }, bbox: [7.18, 43.65, 7.34, 43.76] },
      { name: 'Lyon', level: 'city', tagline: 'Traboules, Fourvière basilica & Rhône riverfront gastronomy', coordinates: { lat: 45.7640, lng: 4.8357 }, bbox: [4.75, 45.70, 4.92, 45.82] },
    ],
  },
  provence: {
    id: 'region-provence',
    level: 'region',
    name: 'Provence',
    country: 'France',
    countryCode: 'FR',
    region: 'Provence-Alpes-Côte d’Azur',
    coordinates: { lat: 43.8352, lng: 5.9500 },
    bbox: [4.6, 43.1, 7.6, 44.5],
    subtitle: 'Southern France • Nice, Marseille, Avignon & French Riviera',
    description: 'Mediterranean coves along the Côte d’Azur, Roman heritage in Avignon, cliffside coastal overlooks, and vibrant southern markets.',
    recommendedDays: '3 – 6 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Nice', level: 'city', tagline: 'Promenade des Anglais, Vieux Nice & Côte d’Azur headland', coordinates: { lat: 43.7102, lng: 7.2620 } },
      { name: 'Marseille', level: 'city', tagline: 'Vieux-Port, Notre-Dame de la Garde & Calanques national coast', coordinates: { lat: 43.2965, lng: 5.3698 } },
      { name: 'Avignon', level: 'city', tagline: 'Palais des Papes, Pont d’Avignon & historic ramparts', coordinates: { lat: 43.9493, lng: 4.8055 } },
      { name: 'Aix-en-Provence', level: 'city', tagline: 'Cours Mirabeau fountains & Cézanne countryside heritage', coordinates: { lat: 43.5297, lng: 5.4474 } },
    ],
  },
  japan: {
    id: 'country-japan',
    level: 'country',
    name: 'Japan',
    country: 'Japan',
    countryCode: 'JP',
    coordinates: { lat: 36.2048, lng: 138.2529 },
    bbox: [129.4, 30.9, 145.6, 45.5],
    subtitle: 'East Asia • Tokyo Districts, Kyoto Shrines, Osaka & Mount Fuji',
    description: 'Seamless bullet-rail connections link serene wooden shrines in Kyoto, futuristic neon neighbourhoods in Tokyo, volcanic hot-spring valleys, and coastal ports.',
    recommendedDays: '5 – 12 Days',
    source: 'Yatrio Verified Atlas',
    suggestedSubAreas: [
      { name: 'Tokyo', level: 'city', tagline: 'Senso-ji, Meiji Shrine, Shibuya, Shinjuku & Tsukiji Outer Market', coordinates: { lat: 35.6762, lng: 139.6503 }, bbox: [139.50, 35.53, 139.92, 35.82] },
      { name: 'Kyoto', level: 'city', tagline: 'Fushimi Inari, Arashiyama bamboo grove & historic Higashiyama', coordinates: { lat: 35.0116, lng: 135.7681 }, bbox: [135.63, 34.92, 135.88, 35.12] },
      { name: 'Osaka', level: 'city', tagline: 'Osaka Castle, Dotonbori canal & Kuromon street kitchens', coordinates: { lat: 34.6937, lng: 135.5023 }, bbox: [135.40, 34.60, 135.60, 34.77] },
      { name: 'Hakone & Mount Fuji', level: 'region', tagline: 'Lake Ashi volcanic viewpoints & mountain ropeways', coordinates: { lat: 35.2324, lng: 139.1069 }, bbox: [138.65, 35.15, 139.20, 35.55] },
    ],
  },
};

export const FEATURED_EARTH_PINS: FeaturedEarthPin[] = [
  { id: 'pin-india', name: 'India', country: 'India', level: 'country', tagline: 'Kashmir Valley, Kerala Backwaters & Heritage Forts', regionBadge: 'South Asia', coordinates: { lat: 21.5, lng: 78.9 } },
  { id: 'pin-kashmir', name: 'Kashmir Valley', country: 'India', level: 'region', tagline: 'Dal Lake, Gulmarg Meadows & Pahalgam', regionBadge: 'Himalayas', coordinates: { lat: 34.0837, lng: 74.7973 } },
  { id: 'pin-kerala', name: 'Kerala', country: 'India', level: 'region', tagline: 'Munnar Tea Hills, Alleppey Canals & Kochi', regionBadge: 'Tropical Coast', coordinates: { lat: 10.1632, lng: 76.6413 } },
  { id: 'pin-france', name: 'France', country: 'France', level: 'country', tagline: 'Paris Heritage, Provence & Riviera Coast', regionBadge: 'Western Europe', coordinates: { lat: 46.6034, lng: 2.2137 } },
  { id: 'pin-japan', name: 'Japan', country: 'Japan', level: 'country', tagline: 'Tokyo Neon Districts, Kyoto Shrines & Alps', regionBadge: 'East Asia', coordinates: { lat: 36.2048, lng: 138.2529 } },
  { id: 'pin-italy', name: 'Italy', country: 'Italy', level: 'country', tagline: 'Rome Antiquities, Tuscany Hills & Amalfi Coast', regionBadge: 'Mediterranean', coordinates: { lat: 42.5, lng: 12.5 } },
  { id: 'pin-switzerland', name: 'Switzerland', country: 'Switzerland', level: 'country', tagline: 'Interlaken Lakes, Zermatt Peaks & Scenic Trains', regionBadge: 'Alpine Europe', coordinates: { lat: 46.8182, lng: 8.2275 } },
  { id: 'pin-nepal', name: 'Nepal', country: 'Nepal', level: 'country', tagline: 'Kathmandu Valley, Pokhara Lakes & Annapurna Foothills', regionBadge: 'Himalayas', coordinates: { lat: 28.3949, lng: 84.1240 } },
  { id: 'pin-thailand', name: 'Thailand', country: 'Thailand', level: 'country', tagline: 'Bangkok Temples, Chiang Mai Hills & Andaman Bays', regionBadge: 'Southeast Asia', coordinates: { lat: 14.5, lng: 100.8 } },
  { id: 'pin-indonesia', name: 'Bali, Indonesia', country: 'Indonesia', level: 'region', tagline: 'Ubud Rice Terraces, Volcanic Peaks & Sea Temples', regionBadge: 'Island Archipelago', coordinates: { lat: -8.3405, lng: 115.0920 } },
  { id: 'pin-uk', name: 'United Kingdom', country: 'United Kingdom', level: 'country', tagline: 'London Landmarks, Scottish Highlands & Cotswolds', regionBadge: 'Northern Europe', coordinates: { lat: 54.0, lng: -2.0 } },
  { id: 'pin-spain', name: 'Spain', country: 'Spain', level: 'country', tagline: 'Barcelona Architecture, Seville Courtyards & Coast', regionBadge: 'Iberia', coordinates: { lat: 40.4, lng: -3.7 } },
  { id: 'pin-peru', name: 'Peru', country: 'Peru', level: 'country', tagline: 'Cusco Stone Citadels, Sacred Valley & Andes', regionBadge: 'South America', coordinates: { lat: -12.0, lng: -75.0 } },
  { id: 'pin-usa', name: 'United States', country: 'United States', level: 'country', tagline: 'New York, National Canyon Parks & Pacific Coast', regionBadge: 'North America', coordinates: { lat: 39.8, lng: -98.5 } },
];

export function getFeaturedEarthPins(): FeaturedEarthPin[] {
  return FEATURED_EARTH_PINS;
}

function classifyOsmAddressLevel(item: any, requestedLevel?: EarthGeoLevel): EarthGeoLevel {
  const at = String(item?.addresstype || item?.type || '').toLowerCase();
  const cat = String(item?.category || item?.class || '').toLowerCase();
  if (at === 'country' || cat === 'boundary' && item?.type === 'administrative' && !item?.address?.state && !item?.address?.city) {
    return 'country';
  }
  if (['state', 'province', 'region', 'county', 'state_district', 'valley', 'archipelago', 'island'].includes(at)) {
    return 'region';
  }
  if (['city', 'town', 'village', 'municipality', 'hamlet', 'suburb'].includes(at)) {
    return 'city';
  }
  return requestedLevel || 'city';
}

/**
 * Fetches prominent sub-areas (states inside a country or tourist towns inside a state/region)
 * dynamically via OpenStreetMap Overpass when not already present in the curated starter atlas.
 */
async function fetchDynamicSubAreas(
  name: string,
  level: EarthGeoLevel,
  bbox?: [number, number, number, number],
  center?: { lat: number; lng: number }
): Promise<EarthSubArea[]> {
  const key = LruTtlCache.hashKey('earth_subareas_v1', {
    name: name.toLowerCase(),
    level,
    lat: center?.lat.toFixed(2),
    lng: center?.lng.toFixed(2),
  });
  return appCache.dedup(key, LruTtlCache.TTL.PLACES, async () => {
    if (!bbox) return [];
    const [west, south, east, north] = bbox;
    const spanLat = Math.abs(north - south);
    const spanLng = Math.abs(east - west);
    // Guard bbox query from exceeding global scale
    if (spanLat > 45 || spanLng > 55) return [];

    // Sample up to ~8°x8° core slice around center if country is huge so Overpass stays responsive
    const halfBox = Math.min(4.0, Math.max(0.45, Math.min(spanLat, spanLng) * 0.45));
    const qSouth = center ? Math.max(south, center.lat - halfBox) : south;
    const qNorth = center ? Math.min(north, center.lat + halfBox) : north;
    const qWest = center ? Math.max(west, center.lng - halfBox) : west;
    const qEast = center ? Math.min(east, center.lng + halfBox) : east;

    const query =
      level === 'country'
        ? `[out:json][timeout:12];(rel["boundary"="administrative"]["admin_level"~"4|6"](${qSouth.toFixed(3)},${qWest.toFixed(3)},${qNorth.toFixed(3)},${qEast.toFixed(3)});node["place"~"city|town"](${qSouth.toFixed(3)},${qWest.toFixed(3)},${qNorth.toFixed(3)},${qEast.toFixed(3)}););out center 16;`
        : `[out:json][timeout:12];(node["place"~"city|town"](${qSouth.toFixed(3)},${qWest.toFixed(3)},${qNorth.toFixed(3)},${qEast.toFixed(3)}););out 18;`;

    try {
      const res = await axios.post(
        'https://overpass-api.de/api/interpreter',
        `data=${encodeURIComponent(query)}`,
        {
          headers: {
            'User-Agent': 'YatrioTravelPlatform/1.0',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          timeout: 8000,
        }
      );
      const elements = Array.isArray(res.data?.elements) ? res.data.elements : [];
      const seen = new Set<string>([name.toLowerCase()]);
      const out: EarthSubArea[] = [];
      for (const el of elements) {
        const subName = el.tags?.['name:en'] || el.tags?.name;
        const pLat = el.lat ?? el.center?.lat;
        const pLng = el.lon ?? el.center?.lon;
        if (!subName || !Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
        const low = String(subName).toLowerCase().trim();
        if (seen.has(low) || low.length < 2) continue;
        seen.add(low);
        const subLevel: 'region' | 'city' = el.type === 'relation' || el.tags?.boundary === 'administrative' ? 'region' : 'city';
        out.push({
          name: subName,
          level: subLevel,
          tagline: subLevel === 'region' ? `Region inside ${name}` : `Destination hub in ${name}`,
          coordinates: { lat: pLat, lng: pLng },
        });
        if (out.length >= 8) break;
      }
      return out;
    } catch {
      return [];
    }
  });
}

/**
 * Search any country, state, province, valley, island or city worldwide.
 */
export async function searchEarthLocations(query: string): Promise<EarthSearchCandidate[]> {
  const clean = (query || '').trim();
  if (clean.length < 2) return [];
  const low = clean.toLowerCase();

  const atlasMatches: EarthSearchCandidate[] = [];
  for (const node of Object.values(ATLAS_NODES)) {
    const matchesNode =
      node.name.toLowerCase().includes(low) ||
      node.country.toLowerCase().includes(low) ||
      (node.region && node.region.toLowerCase().includes(low));
    if (matchesNode) {
      atlasMatches.push({
        id: node.id,
        name: node.name,
        level: node.level,
        country: node.country,
        countryCode: node.countryCode,
        region: node.region,
        city: node.city,
        displayLabel:
          node.level === 'country'
            ? `${node.name} (Country)`
            : node.region && node.region !== node.name
            ? `${node.name}, ${node.region}, ${node.country}`
            : `${node.name}, ${node.country}`,
        coordinates: node.coordinates,
        bbox: node.bbox,
        source: 'atlas',
      });
    }
    for (const sub of node.suggestedSubAreas) {
      if (sub.name.toLowerCase().includes(low)) {
        atlasMatches.push({
          id: `sub-${sub.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          name: sub.name,
          level: sub.level,
          country: node.country,
          countryCode: node.countryCode,
          region: sub.level === 'region' ? sub.name : node.region || node.name,
          city: sub.level === 'city' ? sub.name : undefined,
          displayLabel:
            node.region && node.region !== sub.name && node.level !== 'country'
              ? `${sub.name}, ${node.name}, ${node.country}`
              : `${sub.name}, ${node.country}`,
          coordinates: sub.coordinates,
          bbox: sub.bbox,
          source: 'atlas',
        });
      }
    }
  }

  const cacheKey = LruTtlCache.hashKey('earth_search_v1', low);
  const remoteResults = await appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    // Prefer fast Geoapify geocode autocomplete if live, otherwise Nominatim
    const apiKey = process.env.GEOAPIFY_API_KEY;
    if (apiKey && isGeoapifyAvailable()) {
      try {
        const gRes = await axios.get<any>(
          `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(clean)}&limit=7&lang=en&apiKey=${apiKey}`,
          { timeout: 3500 }
        );
        const features = gRes.data?.features;
        if (Array.isArray(features) && features.length > 0) {
          const geoOut: EarthSearchCandidate[] = [];
          for (const f of features) {
            const p = f.properties || {};
            if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
            const rt = String(p.result_type || '').toLowerCase();
            if (rt === 'street' || rt === 'building') continue;
            const level: EarthGeoLevel =
              rt === 'country' ? 'country' : ['state', 'county', 'district'].includes(rt) ? 'region' : 'city';
            const country = p.country || clean;
            const countryCode = String(p.country_code || 'XX').toUpperCase();
            const region = p.state || p.county || undefined;
            const primaryName =
              level === 'country' ? country : level === 'region' ? region || p.city || clean : p.city || p.name || p.formatted?.split(',')[0] || clean;
            geoOut.push({
              id: `geoapify-${p.place_id || Math.round(p.lat * 1000)}`,
              name: primaryName,
              level,
              country,
              countryCode,
              region,
              city: level === 'city' ? primaryName : undefined,
              displayLabel: p.formatted || primaryName,
              coordinates: { lat: p.lat, lng: p.lon },
              bbox: Array.isArray(f.bbox) && f.bbox.length === 4 ? (f.bbox as [number, number, number, number]) : undefined,
              source: 'geoapify',
            });
          }
          if (geoOut.length > 0) return geoOut;
        }
      } catch {
        // Fallback smoothly to Nominatim
      }
    }

    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=jsonv2&limit=7&accept-language=en&addressdetails=1`;
    const data = await fetchNominatimThrottled<any[]>(nomUrl, 5000);
    if (!Array.isArray(data)) return [];
    const list: EarthSearchCandidate[] = [];
    for (const item of data) {
      const pLat = parseFloat(item.lat);
      const pLng = parseFloat(item.lon);
      if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
      const addr = item.address || {};
      const country = addr.country || item.name || clean;
      const countryCode = String(addr.country_code || 'IN').toUpperCase();
      const region = addr.state || addr.region || addr.county || undefined;
      const city = addr.city || addr.town || addr.village || undefined;
      const level = classifyOsmAddressLevel(item);
      // Exclude irrelevant street/house hits
      if (item.category === 'highway' || item.category === 'building' || item.addresstype === 'road') continue;

      const primaryName =
        level === 'country'
          ? country
          : level === 'region'
          ? region || item.name
          : city || item.name || String(item.display_name || '').split(',')[0].trim();

      if (!primaryName) continue;
      list.push({
        id: `osm-${item.osm_type || 'n'}-${item.osm_id || Math.round(pLat * 1000)}`,
        name: primaryName,
        level,
        country,
        countryCode,
        region,
        city: level === 'city' ? primaryName : undefined,
        displayLabel:
          level === 'country'
            ? `${country} (Country)`
            : region && primaryName !== region
            ? `${primaryName}, ${region}, ${country}`
            : primaryName !== country
            ? `${primaryName}, ${country}`
            : primaryName,
        coordinates: { lat: pLat, lng: pLng },
        bbox: parseNominatimBbox(item.boundingbox),
        source: 'openstreetmap',
      });
    }
    return list;
  });

  const combined = new Map<string, EarthSearchCandidate>();
  for (const item of [...atlasMatches, ...remoteResults]) {
    const k = `${item.name.toLowerCase()}::${item.country.toLowerCase()}`;
    if (!combined.has(k)) combined.set(k, item);
  }
  return Array.from(combined.values()).slice(0, 10);
}

export function normalizeGlobeCoordinates(lat: number, lng: number): { lat: number; lng: number } {
  const clampedLat = Number(Math.max(-90, Math.min(90, lat)).toFixed(6));
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  const normalizedLng = Number((wrapped === -180 && lng > 0 ? 180 : wrapped).toFixed(6));
  return { lat: clampedLat, lng: normalizedLng };
}

export interface ReverseGeocodeHit {
  country: string;
  countryCode: string;
  region?: string;
  city?: string;
  name?: string;
  lat: number;
  lng: number;
  bbox?: [number, number, number, number];
  geojson?: any;
  source: string;
}

export interface EarthReverseProviders {
  geoapifyReverse?: (lat: number, lng: number) => Promise<{ hit: ReverseGeocodeHit | null; responded: boolean }>;
  nominatimReverse?: (lat: number, lng: number, zoom: number, withPolygon: boolean) => Promise<{ hit: ReverseGeocodeHit | null; responded: boolean }>;
  photonReverse?: (lat: number, lng: number) => Promise<{ hit: ReverseGeocodeHit | null; responded: boolean }>;
}

function findNearestAtlasSubAreas(lat: number, lng: number, maxCount = 3): EarthSubArea[] {
  const candidates: Array<{ distKm: number; area: EarthSubArea }> = [];
  const seen = new Set<string>();

  for (const node of Object.values(ATLAS_NODES)) {
    for (const sub of node.suggestedSubAreas) {
      const key = sub.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const distKm = Math.round(haversineKm(lat, lng, sub.coordinates.lat, sub.coordinates.lng));
      candidates.push({
        distKm,
        area: {
          ...sub,
          tagline: `${distKm.toLocaleString('en-IN')} km away • ${sub.tagline}`,
        },
      });
    }
  }

  for (const pin of FEATURED_EARTH_PINS) {
    const key = pin.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const distKm = Math.round(haversineKm(lat, lng, pin.coordinates.lat, pin.coordinates.lng));
    candidates.push({
      distKm,
      area: {
        name: pin.name,
        level: pin.level === 'city' ? 'city' : 'region',
        tagline: `${distKm.toLocaleString('en-IN')} km away • ${pin.tagline}`,
        coordinates: pin.coordinates,
      },
    });
  }

  candidates.sort((a, b) => a.distKm - b.distKm);
  return candidates.slice(0, maxCount).map((c) => c.area);
}

const defaultReverseProviders: Required<EarthReverseProviders> = {
  async geoapifyReverse(lat, lng) {
    const apiKey = process.env.GEOAPIFY_API_KEY;
    if (!apiKey || !isGeoapifyAvailable()) {
      return { hit: null, responded: false };
    }
    try {
      const url = `https://api.geoapify.com/v1/geocode/reverse?lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&lang=en&apiKey=${apiKey}`;
      const res = await axios.get<any>(url, { timeout: 4000 });
      const feat = Array.isArray(res.data?.features) ? res.data.features[0] : null;
      const p = feat?.properties;
      if (!p) return { hit: null, responded: true };
      const rt = String(p.result_type || '').toLowerCase();
      if (rt === 'ocean' || (!p.country && !p.state && !p.city && !p.name)) {
        return { hit: null, responded: true };
      }
      const country = p.country || p.state || p.name || '';
      if (!country) return { hit: null, responded: true };
      const bbox =
        Array.isArray(feat.bbox) && feat.bbox.length === 4
          ? (feat.bbox as [number, number, number, number])
          : undefined;
      return {
        responded: true,
        hit: {
          country,
          countryCode: String(p.country_code || 'XX').toUpperCase(),
          region: p.state || p.region || p.county || undefined,
          city: p.city || p.town || p.village || undefined,
          name: p.name || p.city || p.state || country,
          lat: Number.isFinite(p.lat) ? p.lat : lat,
          lng: Number.isFinite(p.lon) ? p.lon : lng,
          bbox,
          source: 'Geoapify',
        },
      };
    } catch {
      return { hit: null, responded: false };
    }
  },

  async nominatimReverse(lat, lng, zoom, withPolygon) {
    const revUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}&zoom=${zoom}&format=jsonv2&addressdetails=1${withPolygon ? '&polygon_geojson=1' : ''}&accept-language=en`;
    const rev = await fetchNominatimThrottled<any>(revUrl, 5500);
    if (!rev) return { hit: null, responded: false };
    if (rev.error || !rev.address) return { hit: null, responded: true };
    const addr = rev.address || {};
    const country = addr.country || rev.name || '';
    if (!country && !addr.state && !addr.city) return { hit: null, responded: true };
    return {
      responded: true,
      hit: {
        country: country || addr.state || 'World',
        countryCode: String(addr.country_code || 'XX').toUpperCase(),
        region: addr.state || addr.region || addr.province || addr.county || undefined,
        city: addr.city || addr.town || addr.village || addr.municipality || undefined,
        name: rev.name || undefined,
        lat: parseFloat(rev.lat) || lat,
        lng: parseFloat(rev.lon) || lng,
        bbox: parseNominatimBbox(rev.boundingbox),
        geojson: simplifyGeoJson(rev.geojson),
        source: 'OpenStreetMap Nominatim',
      },
    };
  },

  async photonReverse(lat, lng) {
    try {
      const url = `https://photon.komoot.io/reverse?lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}&lang=en`;
      const res = await axios.get<any>(url, {
        timeout: 4500,
        headers: { 'User-Agent': 'YatrioTravelPlanner/1.0 (https://yatrio-zeta.vercel.app)' },
      });
      const feat = Array.isArray(res.data?.features) ? res.data.features[0] : null;
      const p = feat?.properties;
      if (!p) return { hit: null, responded: true };
      const country = p.country || '';
      const region = p.state || p.county || undefined;
      const city = p.city || p.town || p.village || undefined;
      if (!country && !region && !city && !p.name) {
        return { hit: null, responded: true };
      }
      const ext = Array.isArray(p.extent) && p.extent.length === 4 ? p.extent : null;
      const coords = Array.isArray(feat?.geometry?.coordinates) ? feat.geometry.coordinates : null;
      return {
        responded: true,
        hit: {
          country: country || region || p.name || 'World',
          countryCode: String(p.countrycode || 'XX').toUpperCase(),
          region,
          city,
          name: p.name || city || region || country,
          lat: coords && Number.isFinite(coords[1]) ? coords[1] : lat,
          lng: coords && Number.isFinite(coords[0]) ? coords[0] : lng,
          bbox: ext ? [ext[0], ext[3], ext[2], ext[1]] : undefined,
          source: 'Photon OpenStreetMap',
        },
      };
    } catch {
      return { hit: null, responded: false };
    }
  },
};

/**
 * Resolves any country, state, valley, city or globe coordinates into a real
 * hierarchical node with boundary GeoJSON, bounding box, and discoverable sub-areas.
 */
export async function resolveEarthLocation(params: {
  query?: string;
  lat?: number;
  lng?: number;
  level?: EarthGeoLevel;
  providers?: EarthReverseProviders;
}): Promise<GeoHierarchyNode> {
  const cleanQuery = (params.query || '').trim();
  const hasRawCoords =
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lng);
  const normCoords = hasRawCoords ? normalizeGlobeCoordinates(params.lat!, params.lng!) : undefined;

  const cacheKey = LruTtlCache.hashKey('earth_resolve_v3', {
    q: cleanQuery.toLowerCase(),
    lat: normCoords ? normCoords.lat.toFixed(2) : undefined,
    lng: normCoords ? normCoords.lng.toFixed(2) : undefined,
    level: params.level,
  });

  if (!params.providers) {
    const cached = appCache.get<GeoHierarchyNode>(cacheKey);
    if (cached) return cached;
  }

  const resolveTask = async (): Promise<GeoHierarchyNode> => {
    // 1. Check starter atlas when query is explicitly supplied (supporting both "Kashmir Valley" and "Kashmir Valley, India")
    const normQ = cleanQuery.toLowerCase().replace(/^earth\s*›\s*/i, '');
    const qParts = normQ.split(',').map((s) => s.trim()).filter(Boolean);
    const primaryToken = qParts[0] || normQ;
    const contextHint = qParts.slice(1).join(' ');
    const matchesContext = (country: string, region?: string) =>
      !contextHint ||
      contextHint.includes(country.toLowerCase()) ||
      (region ? contextHint.includes(region.toLowerCase()) : false);

    if (normQ) {
      const directAtlas =
        ATLAS_NODES[normQ] ||
        (ATLAS_NODES[primaryToken] && matchesContext(ATLAS_NODES[primaryToken].country, ATLAS_NODES[primaryToken].region)
          ? ATLAS_NODES[primaryToken]
          : undefined) ||
        Object.values(ATLAS_NODES).find(
          (n) =>
            (n.name.toLowerCase() === normQ || n.name.toLowerCase() === primaryToken) &&
            matchesContext(n.country, n.region)
        );
      if (directAtlas) {
        // Fetch live polygon GeoJSON quietly from Nominatim for map highlight border
        const polyNom = await fetchNominatimThrottled<any[]>(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(directAtlas.name + (directAtlas.level !== 'country' ? ', ' + directAtlas.country : ''))}&format=jsonv2&limit=1&polygon_geojson=1&accept-language=en`,
          4500
        );
        const first = Array.isArray(polyNom) ? polyNom[0] : null;
        return {
          ...directAtlas,
          bbox: parseNominatimBbox(first?.boundingbox) || directAtlas.bbox,
          boundaryGeoJson: simplifyGeoJson(first?.geojson),
        };
      }

      // Check if query matches a curated sub-area directly (e.g. "Srinagar", "Munnar", "Paris", "Tokyo")
      for (const parent of Object.values(ATLAS_NODES)) {
        const matchedSub = parent.suggestedSubAreas.find(
          (s) =>
            (s.name.toLowerCase() === normQ || s.name.toLowerCase() === primaryToken) &&
            matchesContext(parent.country, parent.region || parent.name)
        );
        if (matchedSub) {
          const polyNom = await fetchNominatimThrottled<any[]>(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${matchedSub.name}, ${parent.country}`)}&format=jsonv2&limit=1&polygon_geojson=1&accept-language=en`,
            4500
          );
          const first = Array.isArray(polyNom) ? polyNom[0] : null;
          const bbox = parseNominatimBbox(first?.boundingbox) || matchedSub.bbox;
          const node: GeoHierarchyNode = {
            id: `node-${matchedSub.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
            level: matchedSub.level,
            name: matchedSub.name,
            country: parent.country,
            countryCode: parent.countryCode,
            region: matchedSub.level === 'region' ? matchedSub.name : parent.region || parent.name,
            city: matchedSub.level === 'city' ? matchedSub.name : undefined,
            coordinates: matchedSub.coordinates,
            bbox,
            boundaryGeoJson: simplifyGeoJson(first?.geojson),
            subtitle: `${matchedSub.level === 'region' ? 'Region' : 'Destination'} • ${parent.country}`,
            description: matchedSub.tagline,
            recommendedDays: matchedSub.level === 'region' ? '3 – 6 Days' : '2 – 4 Days',
            source: 'Yatrio Atlas + OpenStreetMap',
            suggestedSubAreas:
              matchedSub.level === 'region'
                ? await fetchDynamicSubAreas(matchedSub.name, 'region', bbox, matchedSub.coordinates)
                : [],
          };
          return node;
        }
      }
    }

    // 2. Reverse-geocode dynamically via Geoapify -> OpenStreetMap Nominatim -> Photon -> Nearby Atlas Coast Snap
    if (normCoords && !cleanQuery) {
      const osmZoom = params.level === 'country' ? 3 : params.level === 'region' ? 6 : 10;
      const providers = { ...defaultReverseProviders, ...params.providers };
      let anyProviderResponded = false;
      let revHit: ReverseGeocodeHit | null = null;

      // 2a. Geoapify reverse geocode (when key is configured & valid)
      const geoapifyOut = await providers.geoapifyReverse(normCoords.lat, normCoords.lng);
      anyProviderResponded = anyProviderResponded || geoapifyOut.responded;
      revHit = geoapifyOut.hit;

      // 2b. Nominatim reverse geocode at requested zoom, then retry at zoom=10 if coarse zoom missed coastal/island/rural land
      if (!revHit) {
        const nomPrimary = await providers.nominatimReverse(normCoords.lat, normCoords.lng, osmZoom, true);
        anyProviderResponded = anyProviderResponded || nomPrimary.responded;
        revHit = nomPrimary.hit;
        if (!revHit && osmZoom < 10) {
          const nomFine = await providers.nominatimReverse(normCoords.lat, normCoords.lng, 10, false);
          anyProviderResponded = anyProviderResponded || nomFine.responded;
          revHit = nomFine.hit;
        }
      }

      // 2c. Free OSM Photon reverse geocode fallback
      if (!revHit) {
        const photonOut = await providers.photonReverse(normCoords.lat, normCoords.lng);
        anyProviderResponded = anyProviderResponded || photonOut.responded;
        revHit = photonOut.hit;
      }

      // 2d. Nearby land snap when providers failed/timed out (150km) or near coastal grid edge (35km)
      if (!revHit) {
        const nearest = findNearestAtlasSubAreas(normCoords.lat, normCoords.lng, 3);
        const topArea = nearest[0];
        const topDistKm = topArea
          ? Math.round(haversineKm(normCoords.lat, normCoords.lng, topArea.coordinates.lat, topArea.coordinates.lng))
          : Infinity;
        const maxSnapKm = anyProviderResponded ? 35 : 150;

        if (topArea && topDistKm <= maxSnapKm) {
          const parentCountry =
            Object.values(ATLAS_NODES).find((n) =>
              n.suggestedSubAreas.some((s) => s.name === topArea.name)
            )?.country ||
            FEATURED_EARTH_PINS.find((p) => p.name === topArea.name)?.country ||
            topArea.name;
          return {
            id: `snap-${topArea.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
            level: topArea.level,
            name: topArea.name,
            country: parentCountry,
            countryCode: 'XX',
            region: topArea.level === 'region' ? topArea.name : undefined,
            city: topArea.level === 'city' ? topArea.name : undefined,
            coordinates: topArea.coordinates,
            bbox: topArea.bbox,
            subtitle: `${topArea.level === 'region' ? 'Nearby Region' : 'Nearby Destination'} • ${parentCountry}`,
            description: `Resolved nearby destination ${topArea.name} (${topDistKm} km from clicked spot).`,
            recommendedDays: topArea.level === 'region' ? '3 – 6 Days' : '2 – 4 Days',
            source: 'Yatrio Coastal & Regional Fallback',
            suggestedSubAreas: [],
          };
        }

        return {
          id: 'earth-ocean',
          level: 'country',
          name: anyProviderResponded ? 'Open Ocean / Unpopulated Area' : 'Location Service Temporarily Busy',
          country: '',
          countryCode: '',
          coordinates: normCoords,
          subtitle: anyProviderResponded
            ? 'Open ocean or unmapped territory — try a nearby destination below'
            : 'Map reverse-geocoder timed out — click retry or pick a nearby region below',
          description: anyProviderResponded
            ? 'You clicked open ocean or an unpopulated area. Click any landmass, try a nearby suggested destination below, or search above.'
            : 'The map geocoding service took too long to respond for this spot. Try clicking again or choose one of the nearest destinations below.',
          recommendedDays: '3 – 5 Days',
          source: anyProviderResponded ? 'OpenStreetMap / Geoapify' : 'Fallback',
          oceanOrUnresolved: true,
          suggestedSubAreas: nearest,
        };
      }

      const country = revHit.country || 'World';
      const countryCode = revHit.countryCode || 'XX';
      const region = revHit.region;
      const city = revHit.city;
      const effectiveLevel: EarthGeoLevel =
        params.level || (city ? 'city' : region ? 'region' : 'country');

      const displayName =
        effectiveLevel === 'country'
          ? country
          : effectiveLevel === 'region'
          ? region || country
          : city || revHit.name || region || country;

      // Upgrade from ATLAS_NODES if clicked region/country matches an atlas hub!
      const atlasHit = ATLAS_NODES[displayName.toLowerCase()];
      if (atlasHit) {
        return {
          ...atlasHit,
          bbox: revHit.bbox || atlasHit.bbox,
          boundaryGeoJson: revHit.geojson,
        };
      }

      const bbox = revHit.bbox;
      const center = {
        lat: revHit.lat || normCoords.lat,
        lng: revHit.lng || normCoords.lng,
      };
      const subAreas =
        effectiveLevel !== 'city'
          ? await fetchDynamicSubAreas(displayName, effectiveLevel, bbox, center)
          : [];

      return {
        id: `osm-${effectiveLevel}-${displayName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        level: effectiveLevel,
        name: displayName,
        country,
        countryCode,
        region,
        city: effectiveLevel === 'city' ? displayName : undefined,
        coordinates: center,
        bbox,
        boundaryGeoJson: revHit.geojson,
        subtitle:
          effectiveLevel === 'country'
            ? `${country} • Click a region below or explore attractions directly`
            : `${effectiveLevel === 'region' ? 'State / Region' : 'City / Area'} • ${country}`,
        description: `Real geographical area in ${country}${region && displayName !== region ? ` (${region})` : ''} resolved via ${revHit.source}.`,
        recommendedDays: effectiveLevel === 'country' ? '5 – 10 Days' : effectiveLevel === 'region' ? '3 – 6 Days' : '2 – 4 Days',
        source: revHit.source,
        suggestedSubAreas: subAreas,
      };
    }

    // 3. Forward search resolution for arbitrary query worldwide
    const searchUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cleanQuery || 'India')}&format=jsonv2&limit=1&polygon_geojson=1&addressdetails=1&accept-language=en`;
    const results = await fetchNominatimThrottled<any[]>(searchUrl, 5500);
    const hit = Array.isArray(results) ? results[0] : null;
    if (hit) {
      const addr = hit.address || {};
      const country = addr.country || hit.name || cleanQuery;
      const countryCode = String(addr.country_code || 'XX').toUpperCase();
      const region = addr.state || addr.region || addr.province || addr.county || undefined;
      const city = addr.city || addr.town || addr.village || undefined;
      const level = classifyOsmAddressLevel(hit, params.level);
      const resolvedName =
        level === 'country'
          ? country
          : level === 'region'
          ? hit.name || region || cleanQuery
          : city || hit.name || cleanQuery;

      const bbox = parseNominatimBbox(hit.boundingbox);
      const center = {
        lat: parseFloat(hit.lat) || params.lat || 20.5937,
        lng: parseFloat(hit.lon) || params.lng || 78.9629,
      };
      const atlasFallback = ATLAS_NODES[resolvedName.toLowerCase()];
      const subAreas = atlasFallback?.suggestedSubAreas?.length
        ? atlasFallback.suggestedSubAreas
        : level !== 'city'
        ? await fetchDynamicSubAreas(resolvedName, level, bbox, center)
        : [];

      return {
        id: `osm-${level}-${resolvedName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        level,
        name: resolvedName,
        country,
        countryCode,
        region: region || (level === 'region' ? resolvedName : undefined),
        city: level === 'city' ? resolvedName : undefined,
        coordinates: center,
        bbox: bbox || atlasFallback?.bbox,
        boundaryGeoJson: simplifyGeoJson(hit.geojson),
        subtitle:
          level === 'country'
            ? `${country} • Interactive Country Exploration`
            : `${region && region !== resolvedName ? `${region}, ` : ''}${country}`,
        description: atlasFallback?.description || `Discover curated & verified landmarks, nature escapes, and cultural highlights across ${resolvedName}.`,
        recommendedDays: level === 'country' ? '5 – 10 Days' : level === 'region' ? '3 – 6 Days' : '2 – 4 Days',
        source: 'OpenStreetMap Nominatim',
        suggestedSubAreas: subAreas,
      };
    }

    // Fallback to India hub if query was completely unreachable
    return ATLAS_NODES.india;
  };

  const out = await resolveTask();
  if (!out.oceanOrUnresolved && !params.providers) {
    appCache.set(cacheKey, out, LruTtlCache.TTL.PLACES);
  }
  return out;
}

function mapCategoryLabel(cat: string): string {
  const map: Record<string, string> = {
    nature: 'Nature & Scenic',
    viewpoint: 'Viewpoints',
    lake: 'Lakes & Rivers',
    waterfall: 'Waterfalls',
    beach: 'Beaches & Coast',
    heritage: 'Historical & Forts',
    spiritual: 'Temples & Sacred',
    adventure: 'Adventure & Trails',
    museum: 'Museums & Culture',
    cultural: 'Cultural Hubs',
    wildlife: 'Wildlife & Parks',
    sightseeing: 'Landmarks',
  };
  return map[cat] || 'Landmarks';
}

function classifyFilterCategory(poi: Poi): string {
  const txt = `${poi.name} ${poi.category || ''} ${poi.description || ''}`.toLowerCase();
  if (/beach|coast|bay|promenade|cov(e|es)|seafront|marine drive/.test(txt)) return 'beach';
  if (/waterfall|falls|cascade|dudhsagar|athirappilly/.test(txt)) return 'waterfall';
  if (/lake|dal lake|nigeen|vembanad|backwater|lagoon|river|dam|ghat/.test(txt)) return 'lake';
  if (/glacier|trek|gondola|mountain|peak|pass|safari|national park|wildlife|sanctuary|valley/.test(txt)) return 'adventure';
  if (/temple|mandir|shrine|hazratbal|church|cathedral|mosque|stupa|ashram|aarti|monastery/.test(txt)) return 'spiritual';
  if (/fort|palace|mahal|bagh|garden|mughal|museum|monument|haveli|caves|château|tower|castle|ruins/.test(txt)) return 'heritage';
  if (/viewpoint|sunset point|panorama|point\b|overlook|hill|ridge|meadow/.test(txt)) return 'viewpoint';
  if (/tea estate|market|bazaar|chowk|culture|craft/.test(txt)) return 'cultural';
  return 'nature';
}

/**
 * Resolves the geographic envelope (bounding box, dynamic regional radius, and sub-hub anchors)
 * for an Earth selection so both the Earth UI and the planner delegate cleanly to Yatrio's
 * unified original regionalDiscoveryService without duplicating discovery pipelines.
 */
export async function getEarthRegionDiscoveryContext(params: {
  locationName: string;
  level: EarthGeoLevel;
  country?: string;
  region?: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
}): Promise<{
  cleanName: string;
  atlasNode?: GeoHierarchyNode;
  bbox?: [number, number, number, number];
  effectiveRadiusKm: number;
  isBroadRegion: boolean;
  subHubs: SubHubAnchor[];
}> {
  const cleanName = (params.locationName || params.region || params.country || '').trim();
  const atlasNode =
    ATLAS_NODES[cleanName.toLowerCase()] ||
    (params.region ? ATLAS_NODES[params.region.toLowerCase()] : undefined);

  const bbox = params.bbox || atlasNode?.bbox;
  const subAreas: EarthSubArea[] = atlasNode?.suggestedSubAreas || [];

  let spanKm = params.level === 'city' ? 35 : params.level === 'region' ? 160 : 320;
  if (bbox && bbox.length === 4) {
    const diagKm = haversineKm(bbox[1], bbox[0], bbox[3], bbox[2]);
    spanKm = Math.max(30, Math.min(480, Math.round(diagKm * 0.65)));
  }
  const effectiveRadiusKm =
    params.level === 'city'
      ? Math.max(85, Math.min(115, spanKm))
      : Math.max(95, Math.min(450, spanKm));
  const isBroadRegion = params.level !== 'city' || effectiveRadiusKm >= 85;

  const subHubs: SubHubAnchor[] = [];
  if (params.level !== 'city') {
    const subPool =
      subAreas.length > 0
        ? subAreas
        : await fetchDynamicSubAreas(cleanName, params.level, bbox, params.coordinates);
    for (const s of subPool.slice(0, 8)) {
      if (!subHubs.some((a) => haversineKm(a.lat, a.lng, s.coordinates.lat, s.coordinates.lng) < 8)) {
        subHubs.push({ name: s.name, lat: s.coordinates.lat, lng: s.coordinates.lng });
      }
    }
    for (const s of subPool.slice(0, 3)) {
      if (!subHubs.some((a) => a.name.toLowerCase() === s.name.toLowerCase())) {
        subHubs.push({ name: s.name, lat: s.coordinates.lat, lng: s.coordinates.lng });
      }
    }
  }

  return {
    cleanName,
    atlasNode,
    bbox,
    effectiveRadiusKm,
    isBroadRegion,
    subHubs,
  };
}

/**
 * Automatically detects whether a destination query (in Explore or Planner) represents a
 * large state, province, or macro-region rather than a single city, returning bounding-box
 * and sub-hub context for multi-cluster discovery.
 */
export async function detectMacroRegionContext(params: {
  destination: string;
  adminArea?: string;
  country?: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
}) {
  const clean = (params.destination || '').trim();
  const low = clean.toLowerCase();
  const atlasHit =
    ATLAS_NODES[low] ||
    Object.values(ATLAS_NODES).find((n) => n.name.toLowerCase() === low && n.level !== 'city');

  const bboxSpanKm =
    params.bbox && params.bbox.length === 4
      ? haversineKm(params.bbox[1], params.bbox[0], params.bbox[3], params.bbox[2])
      : 0;

  const isExplicitStateOrRegion =
    Boolean(atlasHit && atlasHit.level !== 'city') ||
    bboxSpanKm >= 130 ||
    (Boolean(params.adminArea) &&
      low === params.adminArea!.toLowerCase().trim() &&
      low !== (params.country || '').toLowerCase().trim());

  if (!isExplicitStateOrRegion) return null;

  const effectiveLevel: EarthGeoLevel = atlasHit?.level === 'country' ? 'country' : 'region';
  const ctx = await getEarthRegionDiscoveryContext({
    locationName: atlasHit?.name || clean,
    level: effectiveLevel,
    country: params.country || atlasHit?.country || 'India',
    region: atlasHit?.region || params.adminArea || clean,
    coordinates: atlasHit?.coordinates || params.coordinates,
    bbox: params.bbox || atlasHit?.bbox,
  });

  return {
    ...ctx,
    level: effectiveLevel,
    isBroadRegion: true,
  };
}

/**
 * Connected Earth Attraction Discovery backed directly by Yatrio's original
 * `discoverRegionalPois` engine (Curated, OSM Overpass, Wikipedia, Geoapify,
 * TouristRelevanceClassifier, PlaceVerifier, PoiImageService, and ResearchReport).
 */
export async function discoverEarthRegionAttractions(params: {
  locationName: string;
  level: EarthGeoLevel;
  country: string;
  countryCode?: string;
  region?: string;
  city?: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
  interests?: string[];
  travelStyle?: string;
}): Promise<EarthDiscoveryResult> {
  const ctx = await getEarthRegionDiscoveryContext(params);

  const cacheKey = LruTtlCache.hashKey('earth_discover_unified_v7', {
    name: ctx.cleanName.toLowerCase(),
    level: params.level,
    lat: params.coordinates.lat.toFixed(2),
    lng: params.coordinates.lng.toFixed(2),
    interests: (params.interests || []).slice().sort(),
    travelStyle: params.travelStyle || '',
  });

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    const regional = await discoverRegionalPois({
      destination: ctx.cleanName,
      coordinates: params.coordinates,
      totalDays: params.level === 'country' ? 7 : params.level === 'region' ? 5 : 3,
      state: params.region || ctx.atlasNode?.region,
      country: params.country,
      countryCode: params.countryCode || ctx.atlasNode?.countryCode,
      explorationRange: ctx.isBroadRegion ? 'regional_circuit' : 'nearby',
      travelStyle: params.travelStyle,
      interests: params.interests,
      isRegionalArea: true,
      regionRadiusKm: ctx.effectiveRadiusKm,
      bbox: ctx.bbox,
      subHubs: ctx.subHubs,
    });

    const catCounts = new Map<string, number>();
    const finalPois: EarthDiscoveredPoi[] = regional.pois.map((p) => {
      const filterCat = classifyFilterCategory(p);
      catCounts.set(filterCat, (catCounts.get(filterCat) || 0) + 1);
      const hasStockUrl = p.image && p.image.includes('unsplash.com');
      const distKm = p.distanceFromHubKm ?? Math.round(haversineKm(params.coordinates.lat, params.coordinates.lng, p.coordinates.lat, p.coordinates.lng) * 10) / 10;

      return {
        ...p,
        category: filterCat,
        touristCategory: filterCat,
        touristRelevanceScore: p.touristRelevanceScore ?? p.weightedScore,
        weightedScore: p.weightedScore,
        city: p.city || ctx.cleanName,
        state: p.state || params.region || ctx.atlasNode?.region,
        country: p.country || params.country,
        distanceFromCenterKm: distKm,
        verificationStatus: p.verificationStatus,
        verificationWarnings: p.verificationWarnings,
        sourceUrls: p.sourceUrls,
        rankReason: p.rankReason || `${mapCategoryLabel(filterCat)} • ${p.verificationStatus === 'verified' ? 'Verified' : 'Discovered'}${distKm <= 10 ? ' • Core area' : ` • ~${Math.round(distKm)} km`}`,
        image: hasStockUrl ? undefined : p.image,
      };
    });

    const categories = Array.from(catCounts.entries())
      .map(([id, count]) => ({ id, label: mapCategoryLabel(id), count }))
      .sort((a, b) => b.count - a.count);

    const citiesCovered = Array.from(
      new Set(finalPois.map((p) => p.city).filter(Boolean) as string[])
    );
    const subAreasCovered = Array.from(
      new Set([ctx.cleanName, ...ctx.subHubs.map((h) => h.name)])
    );

    return {
      area: {
        name: ctx.cleanName,
        level: params.level,
        country: params.country,
        countryCode: params.countryCode || ctx.atlasNode?.countryCode || 'XX',
        region: params.region || ctx.atlasNode?.region,
        city: params.city,
        coordinates: params.coordinates,
        bbox: ctx.bbox,
        intro:
          ctx.atlasNode?.description ||
          `Discovered ${finalPois.length} real visitor attractions across ${ctx.cleanName} (${params.country}) using Yatrio's verified regional discovery engine.`,
        isBroadRegion: ctx.isBroadRegion,
        effectiveRadiusKm: regional.report.effectiveRadiusKm || ctx.effectiveRadiusKm,
        subAreasCovered,
      },
      pois: finalPois,
      summary: {
        totalDiscovered: finalPois.length,
        verifiedCount: regional.report.verifiedCount,
        partiallyVerifiedCount: regional.report.partiallyVerifiedCount,
        rejectedCount: regional.report.rejectedCount,
        citiesCovered,
        categories,
        providersQueried: regional.report.providersQueried,
        successfulProviders: regional.report.successfulProviders,
        failedProviders: regional.report.failedProviders,
      },
      report: regional.report,
    };
  });
}
