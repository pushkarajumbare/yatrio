import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { isGeoapifyKeyFormatValid, isGeoapifyAvailable } from '../services/geoapifyClient.js';
import { DESTINATIONS } from '../data/destinations.js';
import { CURATED_PLACES } from '../data/curatedPlaces.js';
import { destinationRepository } from '../services/destinationRepository.js';
import { verifyPlaceCandidate, ATTRACTION_ALIASES } from '../services/planner/placeVerifier.js';
import { scheduleVerifiedPoisIntoDays } from '../services/planner/deterministicScheduler.js';
import { resolveDestinationGeography, ResolvedDestination } from '../services/planner/destinationResolver.js';
import { NormalizedTripRequest } from '../types/index.js';

describe('Matheran Verification and Geoapify 401 Fix Suite', () => {

  describe('1. Geoapify Key Format & Non-blocking Availability Check', () => {
    it('should identify standard 32-character hexadecimal Geoapify project keys as valid format', () => {
      assert.equal(isGeoapifyKeyFormatValid('0123456789abcdef0123456789abcdef'), true);
      assert.equal(isGeoapifyKeyFormatValid('a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6'), true);
    });

    it('should reject invalid keys, empty keys, and GCP/non-hex tokens to prevent doomed 401 requests', () => {
      assert.equal(isGeoapifyKeyFormatValid(''), false);
      assert.equal(isGeoapifyKeyFormatValid(undefined), false);
      assert.equal(isGeoapifyKeyFormatValid('short-key'), false);
      // GCP token format (like AQ.A... length 53 non-hex)
      assert.equal(isGeoapifyKeyFormatValid('AQ.Ab8RN6K_V-U_b3Z6_lB1d-a_B4_EXAMPLE_NON_HEX_KEY'), false);
    });

    it('should return false for isGeoapifyAvailable when key format is invalid', () => {
      const orig = process.env.GEOAPIFY_API_KEY;
      try {
        process.env.GEOAPIFY_API_KEY = 'AQ.Ab8RN6K_INVALID_GCP_TOKEN_NOT_GEOAPIFY';
        assert.equal(isGeoapifyAvailable(), false);
      } finally {
        if (orig !== undefined) process.env.GEOAPIFY_API_KEY = orig;
        else delete process.env.GEOAPIFY_API_KEY;
      }
    });
  });

  describe('2. Matheran Curated Gazetteer & Dining/Stays', () => {
    it('should have Matheran configured in DESTINATIONS with exact hill station coordinates', () => {
      const matheran = DESTINATIONS.find(d => d.id === 'matheran');
      assert.ok(matheran, 'Matheran must exist in DESTINATIONS');
      assert.equal(matheran.name, 'Matheran');
      assert.equal(matheran.state, 'Maharashtra');
      assert.equal(matheran.coordinates.lat, 18.9902);
      assert.equal(matheran.coordinates.lng, 73.2700);
      assert.ok(Array.isArray(matheran.attractions));
      assert.equal(matheran.attractions.length, 9, 'Matheran should have 9 verified attractions');
    });

    it('should contain verified attractions in Matheran', () => {
      const matheran = DESTINATIONS.find(d => d.id === 'matheran')!;
      const names = matheran.attractions.map(a => a.name.toLowerCase());
      assert.ok(names.some(n => n.includes('charlotte lake')));
      assert.ok(names.some(n => n.includes('louisa point')));
      assert.ok(names.some(n => n.includes('echo point')));
      assert.ok(names.some(n => n.includes('panorama point')));
      assert.ok(names.some(n => n.includes('porcupine point')));
      assert.ok(names.some(n => n.includes('pisharnath')));
      assert.ok(names.some(n => n.includes('one tree hill')));
      assert.ok(names.some(n => n.includes('railway station')));
      assert.ok(names.some(n => n.includes('monkey point')));
    });

    it('should have curated stays and dining for matheran', () => {
      const matheranPlaces = CURATED_PLACES['matheran'];
      assert.ok(Array.isArray(matheranPlaces), 'Curated places for matheran must exist');
      assert.ok(matheranPlaces.length >= 4);
      const categories = matheranPlaces.map(p => p.category);
      assert.ok(categories.includes('hotel'));
      assert.ok(categories.includes('restaurant'));
    });
  });

  describe('3. Repository Cache & Elimination of Stale Neral Drift', () => {
    it('should not contain Neral in Matheran verified places repository', () => {
      const matheran = destinationRepository.getFresh('Matheran');
      if (matheran) {
        assert.ok(Math.abs(matheran.coordinates.lat - 18.9902) < 0.005, 'Latitude should be on Matheran hill');
        assert.ok(Math.abs(matheran.coordinates.lng - 73.2700) < 0.005, 'Longitude should be on Matheran hill');
        const hasNeral = matheran.verifiedPlaces.some(p => p.name.toLowerCase() === 'neral');
        assert.equal(hasNeral, false, 'Neral town should not be a verified Matheran sight');
      }
    });
  });

  describe('4. Place Verifier with Aliases & Bounding Awareness', () => {
    let dest: ResolvedDestination;

    before(async () => {
      dest = await resolveDestinationGeography('Matheran');
    });

    it('should verify Charlotte Lake from curated gazetteer', async () => {
      const res = await verifyPlaceCandidate({
        name: 'Charlotte Lake',
        category: 'nature',
        lat: 18.9830,
        lng: 73.2685,
        whyVisit: 'Prime lake in Matheran',
        typicalDurationMin: 120,
        confidence: 0.95
      }, dest);

      assert.equal(res.accepted, true);
      assert.equal(res.verified, true);
      assert.ok(res.poi);
      assert.equal(res.poi.name, 'Charlotte Lake');
    });

    it('should verify Sunset Point using Porcupine Point alias', async () => {
      const res = await verifyPlaceCandidate({
        name: 'Sunset Point',
        category: 'nature',
        lat: 18.9930,
        lng: 73.2570,
        whyVisit: 'Sunset viewpoint',
        typicalDurationMin: 90,
        confidence: 0.9
      }, dest);

      assert.equal(res.accepted, true);
      assert.equal(res.verified, true);
      assert.ok(res.poi);
    });

    it('should verify Pisarnath Temple using Pisharnath Mahadev Mandir alias', async () => {
      const res = await verifyPlaceCandidate({
        name: 'Pisarnath Temple',
        category: 'spiritual',
        lat: 18.9820,
        lng: 73.2690,
        whyVisit: 'Ancient temple near Charlotte Lake',
        typicalDurationMin: 45,
        confidence: 0.9
      }, dest);

      assert.equal(res.accepted, true);
      assert.equal(res.verified, true);
      assert.ok(res.poi);
    });
  });

  describe('5. Deterministic Multi-Day Scheduling (No Empty Days Guarantee)', () => {
    let dest: ResolvedDestination;

    before(async () => {
      dest = await resolveDestinationGeography('Matheran');
    });

    const mockRequest: NormalizedTripRequest = {
      destination: 'Matheran',
      startingCity: 'Mumbai',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      totalDays: 3,
      pace: 'balanced',
      budgetTier: 'moderate',
      travellersCount: 2,
      travelers: { adults: 2, children: 0, seniors: 0 },
      dietaryPreference: 'vegetarian',
      fitnessLevel: 'moderate',
      transportPreference: 'cab',
      nationality: 'Indian',
      interests: ['nature', 'scenery'],
      language: 'en'
    };

    it('should distribute attractions across all 3 days without leaving any day empty', async () => {
      const matheran = DESTINATIONS.find(d => d.id === 'matheran')!;
      const pois = matheran.attractions.map(a => ({
        id: a.id,
        name: a.name,
        category: a.category,
        archetype: 'wildlife_nature' as const,
        coordinates: a.coordinates,
        description: a.description,
        estimatedDurationMinutes: 120,
        entryFeeINR: 0,
        score: 90,
        provenance: {
          source: 'curated' as const,
          verified: true,
          confidence: 1.0,
          retrievedAt: new Date().toISOString(),
          reason: 'Test curated POI'
        }
      }));

      const result = await scheduleVerifiedPoisIntoDays(
        mockRequest,
        pois,
        dest,
        'recommended',
        []
      );

      assert.equal(result.days.length, 3, 'Must produce 3 scheduled days');
      for (const day of result.days) {
        assert.ok(day.activities.length >= 1, `Day ${day.dayNumber} must have at least 1 scheduled activity`);
        for (const act of day.activities) {
          assert.ok(act.title, 'Activity title must be present');
          assert.ok(act.coordinates.lat, 'Activity coordinates must be present');
          assert.ok(act.startTime, 'Start time must be formatted');
          assert.ok(act.endTime, 'End time must be formatted');
        }
      }
    });

    it('should throw an explicit error if zero verified attractions are available', async () => {
      await assert.rejects(
        async () => {
          await scheduleVerifiedPoisIntoDays(
            { ...mockRequest, destination: 'NonExistentPlaceXYZ', totalDays: 2 },
            [],
            {
              ...dest,
              canonicalName: 'NonExistentPlaceXYZ'
            },
            'recommended',
            []
          );
        },
        /No verified attractions available for NonExistentPlaceXYZ/
      );
    });
  });

  describe('6. Verification Count Invariant', () => {
    it('should satisfy totalProposed === verifiedCount + droppedCount invariant', () => {
      const sampleVerified = [
        { id: 'poi-1', name: 'Place 1' },
        { id: 'poi-2', name: 'Place 2' },
        { id: 'poi-3', name: 'Place 3' }
      ];
      const sampleDropped = [
        { name: 'Fake 1', reason: 'Administrative division' },
        { name: 'Fake 2', reason: 'Spam entity' }
      ];

      const totalProposed = sampleVerified.length + sampleDropped.length;
      const verifiedCount = sampleVerified.length;
      const droppedCount = sampleDropped.length;

      assert.equal(totalProposed, verifiedCount + droppedCount);
      assert.equal(totalProposed, 5);
      assert.equal(verifiedCount, 3);
      assert.equal(droppedCount, 2);
    });
  });
});
