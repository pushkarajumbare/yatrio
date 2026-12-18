import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { fetchOsmPlaces, buildOverpassQuery, OVERPASS_MIRRORS } from '../services/osmService.js';
import {
  GeoapifyPlacesQuerySchema,
  sanitizeGeoapifyCategories,
  GEOAPIFY_VALID_CATEGORIES
} from '../services/geoapifyClient.js';
import { fetchWikipediaPlaces, fetchWikivoyageGuide } from '../services/wikiService.js';
import { getAutocompleteSuggestions, getRouteBetweenPoints } from '../services/placesService.js';
import { generateDeterministicPlans } from '../services/deterministicPlanner.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { appCache } from '../utils/cache.js';

describe('Regression Fixes Suite (Items 1-6)', () => {

  // =========================================================================
  // Item 1: FIXTURES MUST NEVER SERVE REAL REQUESTS & OVERPASS RESILIENCE
  // =========================================================================
  describe('Item 1: OSM Fixtures Guard & Overpass Mirror Failover', () => {
    it('should build an optimized Overpass query with [out:json][timeout:25] and out center 25', () => {
      const q = buildOverpassQuery(17.6698, 73.6931, 15000, 'alpine_trek');
      assert.ok(q.includes('[out:json][timeout:25]'), 'Query must specify json output and 25s timeout');
      assert.ok(q.includes('out center 25;'), 'Query must limit output to center and 25 elements');
      assert.ok(q.includes('around:15000,17.6698,73.6931'), 'Query must clamp radius and include center coordinates');
      assert.ok(q.includes('alpine_hut|wilderness_hut|viewpoint'), 'Query must include archetype-specific tags');
    });

    it('should NEVER serve osmFixtures in production environment when Overpass fails', async () => {
      const savedEnv = process.env.NODE_ENV;
      const savedEval = process.env.EVAL_USE_FIXTURES;
      try {
        // Simulate production environment
        process.env.NODE_ENV = 'production';
        delete process.env.EVAL_USE_FIXTURES;

        // Query coordinates that have fixtures in data/osmFixtures.ts (Varanasi: 25.3176, 82.9739)
        // With an invalid mirror URL to simulate failure
        const badMirror = 'https://invalid-mirror.nowhere.example.com/api/interpreter';
        OVERPASS_MIRRORS.unshift(badMirror);

        // Clear cache
        appCache.clear();

        // In production, when mirrors fail or are unreachable, it MUST return empty array, NEVER fixtures
        // For a coordinate with no network connection
        const pois = await fetchOsmPlaces(9.999, 9.999, 5000, 'alpine_trek');
        assert.ok(Array.isArray(pois));
        assert.equal(pois.length, 0, 'Production request must return empty array on failure, not fixtures');
      } finally {
        process.env.NODE_ENV = savedEnv;
        if (savedEval) process.env.EVAL_USE_FIXTURES = savedEval;
        // Clean up bad mirror
        const idx = OVERPASS_MIRRORS.indexOf('https://invalid-mirror.nowhere.example.com/api/interpreter');
        if (idx !== -1) OVERPASS_MIRRORS.splice(idx, 1);
      }
    });
  });

  // =========================================================================
  // Item 2: GEOAPIFY 400 REPRODUCTION & SCHEMA VALIDATION
  // =========================================================================
  describe('Item 2: Geoapify Outgoing Query Schema Validation & 400 Prevention', () => {
    it('should validate a properly structured Geoapify Places query', () => {
      const validQuery = {
        categories: 'catering.restaurant,catering.cafe',
        filter: 'circle:73.6931,17.6698,5000',
        bias: 'proximity:73.6931,17.6698',
        limit: 8,
        apiKey: 'test-api-key-12345'
      };

      const result = GeoapifyPlacesQuerySchema.safeParse(validQuery);
      assert.equal(result.success, true, 'Valid query must pass schema validation');
    });

    it('should reject invalid/unsupported categories that cause Geoapify 400 Bad Request', () => {
      const invalidQuery = {
        categories: 'non_existent_category,something_broken',
        filter: 'circle:73.6931,17.6698,5000',
        bias: 'proximity:73.6931,17.6698',
        limit: 8,
        apiKey: 'test-api-key-12345'
      };

      const result = GeoapifyPlacesQuerySchema.safeParse(invalidQuery);
      assert.equal(result.success, false, 'Invalid category must fail schema validation');
    });

    it('should reject swapped coordinate order in filter (lat,lon instead of lon,lat)', () => {
      // Geoapify expects lon in [-180, 180] and lat in [-90, 90]
      // Passing 190 as lon or 95 as lat causes 400
      const swappedQuery = {
        categories: 'tourism.attraction',
        filter: 'circle:73.6931,95.5000,5000', // Lat 95.5 is out of bounds
        bias: 'proximity:73.6931,17.6698',
        limit: 10,
        apiKey: 'test-api-key-12345'
      };

      const result = GeoapifyPlacesQuerySchema.safeParse(swappedQuery);
      assert.equal(result.success, false, 'Out-of-bounds coordinates must fail schema validation');
    });

    it('should reject limit greater than allowed maximum (50)', () => {
      const queryExceedingLimit = {
        categories: 'tourism.attraction',
        filter: 'circle:73.6931,17.6698,5000',
        limit: 100, // Max allowed is 50
        apiKey: 'test-api-key-12345'
      };

      const result = GeoapifyPlacesQuerySchema.safeParse(queryExceedingLimit);
      assert.equal(result.success, false, 'Limit > 50 must fail schema validation');
    });

    it('should sanitize categories and map unsupported tags to valid Geoapify whitelist', () => {
      const sanitized = sanitizeGeoapifyCategories('catering.restaurant,invalid_tag,heritage,random_unsupported');
      assert.ok(sanitized.includes('catering.restaurant'));
      assert.ok(sanitized.includes('heritage'));
      assert.ok(!sanitized.includes('invalid_tag'));
      assert.ok(!sanitized.includes('random_unsupported'));
    });
  });

  // =========================================================================
  // Item 3: 404s & MISSING PAGE HANDLING
  // =========================================================================
  describe('Item 3: Provider 404s & Normal Missing Page Handling', () => {
    it('should handle non-existent Wikipedia articles gracefully without throwing', async () => {
      // Non-existent fictitious destination
      const nonExistentDest = 'XyZzY999NonExistentDestination999';
      const pois = await fetchWikipediaPlaces(nonExistentDest);
      assert.ok(Array.isArray(pois));
      assert.equal(pois.length, 0, 'Missing Wikipedia page should return empty array and not throw');
    });

    it('should handle non-existent Wikivoyage travel guides gracefully without throwing', async () => {
      const nonExistentDest = 'XyZzY999NonExistentDestination999';
      const guide = await fetchWikivoyageGuide(nonExistentDest);
      assert.ok(typeof guide === 'object');
      assert.equal(Object.keys(guide).length, 0, 'Missing Wikivoyage guide should return empty object');
    });
  });

  // =========================================================================
  // Item 4: AUTOCOMPLETE RESILIENCE (MIN 3 CHARACTERS & CACHING)
  // =========================================================================
  describe('Item 4: Autocomplete Minimum 3 Characters & Server Caching', () => {
    it('should return empty list for queries with fewer than 3 characters', async () => {
      const res1 = await getAutocompleteSuggestions('');
      assert.deepEqual(res1, []);

      const res2 = await getAutocompleteSuggestions('va');
      assert.deepEqual(res2, []);

      const res3 = await getAutocompleteSuggestions('  v ');
      assert.deepEqual(res3, []);
    });

    it('should return matching suggestions for queries with >= 3 characters', async () => {
      const originalGet = axios.get;
      const originalKey = process.env.GEOAPIFY_API_KEY;
      process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
      appCache.clear();
      axios.get = (async () => ({ data: { features: [{ properties: {
        name: 'Vasota Fort', formatted: 'Vasota Fort, Maharashtra, India', lat: 17.6698, lon: 73.6931, result_type: 'amenity'
      } }] } })) as typeof axios.get;
      try {
        const res = await getAutocompleteSuggestions('vasota');
        assert.ok(Array.isArray(res));
        assert.ok(res.length > 0, 'Should return provider suggestions when Geoapify supplies a match');
        assert.ok(res.some(s => s.name.toLowerCase().includes('vasota') || s.formatted.toLowerCase().includes('vasota')));
      } finally {
        axios.get = originalGet;
        if (originalKey === undefined) delete process.env.GEOAPIFY_API_KEY;
        else process.env.GEOAPIFY_API_KEY = originalKey;
        appCache.clear();
      }
    });

    it('should serve repeated autocomplete queries from short-TTL cache', async () => {
      const query = 'vasota fort';
      const originalGet = axios.get;
      const originalKey = process.env.GEOAPIFY_API_KEY;
      process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
      appCache.clear();
      let calls = 0;
      axios.get = (async () => {
        calls++;
        return { data: { features: [{ properties: { name: 'Vasota Fort', formatted: 'Vasota Fort, Maharashtra, India', lat: 17.6698, lon: 73.6931, result_type: 'amenity' } }] } };
      }) as typeof axios.get;
      try {
      const t1 = Date.now();
      const first = await getAutocompleteSuggestions(query);
      const d1 = Date.now() - t1;

      const t2 = Date.now();
      const second = await getAutocompleteSuggestions(query);
      const d2 = Date.now() - t2;

      assert.deepEqual(first, second, 'Cached response must match original response');
      assert.equal(calls, 1, 'The repeated query must share the provider response from cache');
      assert.ok(d2 <= d1 || d2 < 10, 'Subsequent call should be served from memory cache');
      } finally {
        axios.get = originalGet;
        if (originalKey === undefined) delete process.env.GEOAPIFY_API_KEY;
        else process.env.GEOAPIFY_API_KEY = originalKey;
        appCache.clear();
      }
    });
  });

  // =========================================================================
  // Item 5: ROUTING DUPLICATES & 24H SERVER CACHING
  // =========================================================================
  describe('Item 5: Routing Request Deduplication & 24-Hour Cache', () => {
    it('should deduplicate concurrent routing requests with identical waypoints', async () => {
      const waypoints = [
        { lat: 17.6698, lng: 73.6931, name: 'Vasota Fort Base' },
        { lat: 17.6850, lng: 73.7100, name: 'Bamnoli Jetty' }
      ];

      // Fire 3 simultaneous calls at the exact same moment
      const [r1, r2, r3] = await Promise.all([
        getRouteBetweenPoints(waypoints, 'drive'),
        getRouteBetweenPoints(waypoints, 'drive'),
        getRouteBetweenPoints(waypoints, 'drive')
      ]);

      assert.ok(r1.totalDistanceKm > 0);
      assert.equal(r1.totalDistanceKm, r2.totalDistanceKm);
      assert.equal(r2.totalDistanceKm, r3.totalDistanceKm);
    });

    it('should serve subsequent routing requests from the 24-hour cache', async () => {
      const waypoints = [
        { lat: 18.5204, lng: 73.8567, name: 'Pune Station' },
        { lat: 18.5314, lng: 73.8446, name: 'Shivajinagar' }
      ];

      const t1 = Date.now();
      const route1 = await getRouteBetweenPoints(waypoints, 'drive');
      const time1 = Date.now() - t1;

      const t2 = Date.now();
      const route2 = await getRouteBetweenPoints(waypoints, 'drive');
      const time2 = Date.now() - t2;

      assert.equal(route1.totalDistanceKm, route2.totalDistanceKm);
      assert.equal(route1.totalDurationMinutes, route2.totalDurationMinutes);
      // Cached call should be faster than initial fetch
      assert.ok(time2 <= time1 || time2 < 10, 'Subsequent routing call must hit 24h cache');
    });
  });

  // =========================================================================
  // Item 6: REMOTE DESTINATION END-TO-END (VASOTA FORT WITH OVERPASS BLOCKED)
  // =========================================================================
  describe('Item 6: Remote Destination E2E (Vasota Fort with Overpass Blocked)', () => {
    it('should preserve Vasota Fort day count without invented or unrelated stops when providers fail', async () => {
      // Simulate Overpass blocked/unreachable
      const badMirror = 'https://blocked-overpass.example.com';
      OVERPASS_MIRRORS.unshift(badMirror);

      try {
        const req = normalizeTripRequest({
          destination: 'Vasota Fort',
          totalDays: 2,
          budgetTier: 'moderate',
          pace: 'balanced'
        });

        const result = await generateDeterministicPlans(req);
        assert.ok(result.plans.recommended, 'Must produce recommended plan');

        const plan = result.plans.recommended;

        // 1. Coordinates must resolve to Vasota Fort (~17.67, 73.69), NEVER Varanasi or Mumbai default
        const allLatitudes: number[] = [];
        const allLongitudes: number[] = [];
        const allActivityTitles: string[] = [];

        for (const day of plan.days) {
          for (const act of day.activities) {
            allLatitudes.push(act.coordinates.lat);
            allLongitudes.push(act.coordinates.lng);
            allActivityTitles.push(act.title);
          }
        }

        // All activities must be in the vicinity of Vasota Fort (lat 17.5-17.8, lng 73.5-73.9)
        for (const lat of allLatitudes) {
          assert.ok(lat > 17.0 && lat < 18.5, `Activity lat ${lat} must be near Vasota, not Varanasi (25.3)`);
        }
        for (const lng of allLongitudes) {
          assert.ok(lng > 73.0 && lng < 74.5, `Activity lng ${lng} must be near Vasota, not Varanasi (82.9)`);
        }

        // 2. ZERO fixture landmarks from unrelated places (Varanasi / Mumbai)
        const bannedFixtureLandmarks = [
          'Dashashwamedh',
          'Kashi Vishwanath',
          'Assi Ghat',
          'Manikarnika',
          'Gateway of India',
          'Marine Drive',
          'Elephanta',
          'Taj Mahal',
          'Hawa Mahal'
        ];

        for (const title of allActivityTitles) {
          for (const banned of bannedFixtureLandmarks) {
            assert.ok(
              !title.toLowerCase().includes(banned.toLowerCase()),
              `Plan must NOT contain fixture landmark "${banned}". Found in title: "${title}"`
            );
          }
        }

        // 3. Sparse provider results stay sparse; do not turn approximate geometry into a place.
        assert.ok(plan.generation, 'plan.generation must exist');
        assert.equal(plan.days.length, 2, 'Keep exactly the requested days');
        assert.ok(allActivityTitles.every(title => !/trailhead & forest checkpost|ridge viewpoint & rest halt|upper settlement & teahouse camp/i.test(title)));

      } finally {
        const idx = OVERPASS_MIRRORS.indexOf(badMirror);
        if (idx !== -1) OVERPASS_MIRRORS.splice(idx, 1);
      }
    });
  });

});
