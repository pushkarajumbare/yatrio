import axios from 'axios';
import { z } from 'zod';
import { logger } from '../utils/logger.js';

/**
 * Official supported Geoapify Places API v2 categories whitelist
 */
export const GEOAPIFY_VALID_CATEGORIES = new Set([
  'accommodation',
  'accommodation.hotel',
  'accommodation.hostel',
  'accommodation.guest_house',
  'accommodation.motel',
  'accommodation.apartment',
  'accommodation.chalet',
  'activity',
  'activity.sport_club',
  'activity.community_center',
  'amenity',
  'amenity.toilet',
  'amenity.drinking_water',
  'beach',
  'beach.beach_resort',
  'camping',
  'camping.camp_site',
  'catering',
  'catering.restaurant',
  'catering.fast_food',
  'catering.cafe',
  'catering.bar',
  'catering.pub',
  'commercial',
  'commercial.supermarket',
  'commercial.shopping_mall',
  'commercial.marketplace',
  'entertainment',
  'entertainment.cinema',
  'entertainment.theme_park',
  'entertainment.museum',
  'entertainment.zoo',
  'entertainment.aquarium',
  'heritage',
  'heritage.unesco',
  'leisure',
  'leisure.park',
  'leisure.playground',
  'leisure.picnic',
  'leisure.spa',
  'national_park',
  'natural',
  'natural.mountain',
  'natural.water',
  'natural.sand',
  'natural.forest',
  'tourism',
  'tourism.attraction',
  'tourism.sights',
  'religion',
  'religion.place_of_worship',
  'building',
  'building.historic',
  'building.place_of_worship'
]);

/**
 * Validates category strings against Geoapify supported categories.
 * Replaces invalid/unsupported categories with 'tourism.attraction'.
 */
export function sanitizeGeoapifyCategories(rawCategories: string): string {
  const parts = rawCategories.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const validParts: string[] = [];

  for (const part of parts) {
    if (GEOAPIFY_VALID_CATEGORIES.has(part)) {
      validParts.push(part);
    } else {
      // Check top-level prefix
      const topLevel = part.split('.')[0];
      if (GEOAPIFY_VALID_CATEGORIES.has(topLevel)) {
        validParts.push(topLevel);
      }
    }
  }

  if (validParts.length === 0) {
    return 'tourism.attraction';
  }
  return Array.from(new Set(validParts)).join(',');
}

/**
 * Zod Schema to validate outgoing Geoapify Places queries
 */
export const GeoapifyPlacesQuerySchema = z.object({
  categories: z.string().min(1).refine(cats => {
    return cats.split(',').every(c => GEOAPIFY_VALID_CATEGORIES.has(c.trim()));
  }, { message: 'All categories must be in the Geoapify supported categories whitelist' }),
  filter: z.string().regex(
    /^circle:(-?\d+(\.\d+)?),(-?\d+(\.\d+)?),(\d+)$/,
    'Filter must be circle:lon,lat,radius with valid numbers'
  ).refine(filterStr => {
    const match = filterStr.match(/^circle:(-?\d+(\.\d+)?),(-?\d+(\.\d+)?),(\d+)$/);
    if (!match) return false;
    const lon = parseFloat(match[1]);
    const lat = parseFloat(match[3]);
    const radius = parseInt(match[5], 10);
    return lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90 && radius > 0 && radius <= 100000;
  }, { message: 'Filter coordinates must be valid: lon in [-180, 180], lat in [-90, 90], radius > 0' }),
  bias: z.string().regex(
    /^proximity:(-?\d+(\.\d+)?),(-?\d+(\.\d+)?)$/,
    'Bias must be proximity:lon,lat with valid numbers'
  ).refine(biasStr => {
    const match = biasStr.match(/^proximity:(-?\d+(\.\d+)?),(-?\d+(\.\d+)?)$/);
    if (!match) return false;
    const lon = parseFloat(match[1]);
    const lat = parseFloat(match[3]);
    return lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;
  }, { message: 'Bias coordinates must be valid: lon in [-180, 180], lat in [-90, 90]' }).optional(),
  limit: z.number().int().min(1).max(50),
  lang: z.string().optional(),
  apiKey: z.string().min(1)
});

export type GeoapifyPlacesQueryParams = z.infer<typeof GeoapifyPlacesQuerySchema>;

export interface GeoapifyDiagnostic {
  configured: boolean;
  validFormat: boolean;
  live: boolean;
  status: 'valid' | 'invalid_key' | 'api_restricted' | 'unconfigured' | 'network_error';
  message: string;
}

let cachedDiagnostic: GeoapifyDiagnostic | null = null;
let lastCheckTime = 0;
const DIAGNOSTIC_CACHE_TTL_MS = 60 * 1000; // 1 minute

/**
 * Reads and normalizes GEOAPIFY_API_KEY by trimming whitespace and accidental wrapping quotes.
 */
export function getCleanGeoapifyKey(explicitKey?: string): string {
  const raw = explicitKey !== undefined ? explicitKey : process.env.GEOAPIFY_API_KEY || '';
  return raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

export function isGeoapifyKeyFormatValid(key?: string): boolean {
  const clean = getCleanGeoapifyKey(key);
  if (!clean) return false;
  // Allow mock test keys in test suites
  if (clean.startsWith('test-') || clean === 'mock-key') return true;
  // Standard Geoapify project API keys are 32-character hexadecimal tokens
  return /^[a-f0-9]{32}$/i.test(clean);
}

export async function checkGeoapifyHealth(forceProbe = false): Promise<GeoapifyDiagnostic> {
  const apiKey = getCleanGeoapifyKey();
  if (!apiKey) {
    return {
      configured: false,
      validFormat: false,
      live: false,
      status: 'unconfigured',
      message: 'GEOAPIFY_API_KEY is not set. Intelligent fallbacks (Nominatim/OSM/Wikipedia/Curated) are active.'
    };
  }

  const validFormat = isGeoapifyKeyFormatValid(apiKey);
  if (!validFormat) {
    return {
      configured: true,
      validFormat: false,
      live: false,
      status: 'invalid_key',
      message: 'GEOAPIFY_API_KEY is not a valid 32-character hexadecimal Geoapify project key. Intelligent fallbacks are active.'
    };
  }

  if (!forceProbe && cachedDiagnostic && (Date.now() - lastCheckTime < DIAGNOSTIC_CACHE_TTL_MS)) {
    return cachedDiagnostic;
  }

  try {
    const probeUrl = `https://api.geoapify.com/v1/geocode/search?text=test&limit=1&apiKey=${apiKey}`;
    const res = await axios.get(probeUrl, { timeout: 3500 });
    const isOk = res.status === 200;
    cachedDiagnostic = {
      configured: true,
      validFormat: true,
      live: isOk,
      status: isOk ? 'valid' : 'invalid_key',
      message: isOk ? 'Geoapify API key authenticated successfully.' : 'Geoapify returned an error.'
    };
    lastCheckTime = Date.now();
    return cachedDiagnostic;
  } catch (err: any) {
    const status = err.response?.status;
    const diagStatus: GeoapifyDiagnostic['status'] =
      status === 401
        ? 'invalid_key'
        : status === 403
        ? 'api_restricted'
        : 'network_error';
    cachedDiagnostic = {
      configured: true,
      validFormat: true,
      live: false,
      status: diagStatus,
      message:
        status === 401
          ? 'Geoapify returned HTTP 401 Unauthorized (invalid or revoked key).'
          : status === 403
          ? 'Geoapify returned HTTP 403 Forbidden (API restriction or quota limit on key).'
          : `Geoapify network probe failed: ${err.message}`
    };
    lastCheckTime = Date.now();
    return cachedDiagnostic;
  }
}

export function isGeoapifyAvailable(): boolean {
  const key = getCleanGeoapifyKey();
  if (!key) return false;
  if (!isGeoapifyKeyFormatValid(key)) return false;
  if (
    cachedDiagnostic &&
    !cachedDiagnostic.live &&
    (cachedDiagnostic.status === 'invalid_key' || cachedDiagnostic.status === 'api_restricted')
  ) {
    return false;
  }
  return true;
}

/**
 * Builds and strictly validates a Geoapify Places request, logs parameters (without secrets),
 * executes the HTTP request, and handles error details cleanly.
 */
export async function executeGeoapifyPlacesQuery(params: {
  categories: string;
  lon: number;
  lat: number;
  radiusM: number;
  limit?: number;
  apiKey?: string;
  timeoutMs?: number;
  language?: string;
}): Promise<any> {
  const apiKey = getCleanGeoapifyKey(params.apiKey);
  if (!apiKey || !isGeoapifyAvailable()) {
    throw new Error('Geoapify is not available or key is invalid');
  }

  // Ensure lon, lat order: circle:lon,lat,radius
  const sanitizedCategories = sanitizeGeoapifyCategories(params.categories);
  const filter = `circle:${params.lon},${params.lat},${Math.round(params.radiusM)}`;
  const bias = `proximity:${params.lon},${params.lat}`;
  const limit = Math.min(50, Math.max(1, params.limit || 20));

  const queryPayload: GeoapifyPlacesQueryParams = {
    categories: sanitizedCategories,
    filter,
    bias,
    limit,
    lang: params.language,
    apiKey
  };

  // 1. Validate outgoing query against strict schema
  const validationResult = GeoapifyPlacesQuerySchema.safeParse(queryPayload);
  if (!validationResult.success) {
    const issues = validationResult.error.format();
    logger.error('Geoapify Places outgoing query failed schema validation', {
      provider: 'geoapify',
      endpoint: '/v2/places',
      issues
    });
    throw new Error(`Invalid Geoapify Places query parameters: ${JSON.stringify(issues)}`);
  }

  // 2. Sanitize params for logging (redact apiKey)
  const sanitizedParamsForLog = {
    categories: sanitizedCategories,
    filter,
    bias,
    limit,
    language: params.language
  };

  logger.debug('Executing Geoapify Places API request', {
    provider: 'geoapify',
    endpoint: '/v2/places',
    params: sanitizedParamsForLog
  });

  const langParam = params.language ? `&lang=${encodeURIComponent(params.language)}` : '';
  const url = `https://api.geoapify.com/v2/places?categories=${encodeURIComponent(sanitizedCategories)}&filter=${encodeURIComponent(filter)}&bias=${encodeURIComponent(bias)}&limit=${limit}${langParam}&apiKey=${apiKey}`;

  try {
    const response = await axios.get(url, { timeout: params.timeoutMs || 5000 });
    return response.data;
  } catch (err: any) {
    const status = err.response?.status;
    const errorBody = err.response?.data;

    logger.warn('Geoapify Places API request failed', {
      provider: 'geoapify',
      endpoint: '/v2/places',
      params: sanitizedParamsForLog,
      status,
      errorCode: errorBody?.code || err.code
    });

    throw err;
  }
}
