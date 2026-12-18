import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  resolveDestinationGeography,
  isAdministrativeOrBannedEntity,
  verifyPlaceCandidate,
  scheduleVerifiedPoisIntoDays,
  generateVerifiedThreePlans
} from '../services/planner/index.js';
import { validateItinerary } from '../utils/planValidator.js';
import { Poi, NormalizedTripRequest, ItineraryGenerationRequest } from '../types/index.js';

describe('Phase 2 - AI-First Planner with Verification', () => {

  describe('2.1: Destination Geography Resolution', () => {
    it('resolves former/alternate names (Osmanabad -> Dharashiv, Bombay -> Mumbai)', async () => {
      const dharashiv = await resolveDestinationGeography('Osmanabad');
      assert.equal(dharashiv.canonicalName, 'Dharashiv');
      assert.ok(dharashiv.formerOrAlternateNames.includes('Osmanabad'));
      assert.equal(dharashiv.countryCode, 'IN');
      assert.equal(dharashiv.currency.currency, 'INR');
      assert.equal(dharashiv.drivingSide, 'left');
      assert.ok(dharashiv.transitNorms.includes('Auto-Rickshaw'));

      const mumbai = await resolveDestinationGeography('Bombay');
      assert.equal(mumbai.canonicalName, 'Mumbai');
      assert.ok(mumbai.formerOrAlternateNames.includes('Bombay'));
      assert.equal(mumbai.countryCode, 'IN');
    });

    it('resolves international destinations with correct currency, driving side, and transit norms', async () => {
      const tokyo = await resolveDestinationGeography('Tokyo', 'en');
      assert.equal(tokyo.currency.currency, 'JPY');
      assert.equal(tokyo.currency.symbol, '¥');
      assert.equal(tokyo.drivingSide, 'left');
      assert.ok(tokyo.transitNorms.includes('Subway / Train'));

      const paris = await resolveDestinationGeography('Paris', 'en');
      assert.equal(paris.currency.currency, 'EUR');
      assert.equal(paris.drivingSide, 'right');
    });
  });

  describe('2.3: Hard Administrative, Political & Spam Entity Filter', () => {
    const badEntities = [
      'Osmanabad Assembly constituency',
      'Osmanabad Lok Sabha constituency',
      'Haveli Taluka Vidhan Sabha',
      'Pune District Collectorate',
      'Bhoom Police Station',
      'Dharashiv Head Post Office',
      'Ward No 12 Municipal Corporation',
      'Mandir',
      'Fort',
      'Garden',
      'Nisarga Agro Tourism-Nearyouu.com',
      'Hotel Shivneri.com'
    ];

    for (const badName of badEntities) {
      it(`explicitly bans: "${badName}"`, () => {
        const check = isAdministrativeOrBannedEntity(badName);
        assert.equal(check.isBanned, true, `Expected "${badName}" to be banned`);
        assert.ok(check.reason, 'Must provide an explicit rejection reason');
      });
    }

    const legitimateAttractions = [
      'Sinhagad Fort',
      'Dharashiv Caves',
      'Kailash Temple',
      'Lodhi Garden',
      'Shaniwar Wada',
      'Aga Khan Palace',
      'Eiffel Tower',
      'Senso-ji Temple'
    ];

    for (const goodName of legitimateAttractions) {
      it(`allows legitimate attraction: "${goodName}"`, () => {
        const check = isAdministrativeOrBannedEntity(goodName);
        assert.equal(check.isBanned, false, `Expected "${goodName}" to be allowed`);
      });
    }
  });

  describe('2.3: Place Verification & Coordinate Tolerance', () => {
    it('rejects candidate if geocoded coordinates exceed tolerance from proposed point', async () => {
      const fakeCandidate = {
        name: 'Dharashiv Caves',
        category: 'heritage',
        lat: 19.5000, // Deliberately far off (~150 km away)
        lng: 74.0000,
        whyVisit: 'Ancient rock-cut caves',
        typicalDurationMin: 120,
        confidence: 0.9
      };

      const dest = await resolveDestinationGeography('Dharashiv');
      const res = await verifyPlaceCandidate(fakeCandidate, dest);
      assert.equal(res.accepted, false, 'Candidate with coordinates far beyond tolerance must be rejected');
      assert.ok(res.rejectionReason?.includes('tolerance'));
    });

    it('requires >= 2 independent sources or curated record for verified: true', async () => {
      const curatedCandidate = {
        name: 'Sinhagad Fort',
        category: 'adventure',
        lat: 18.3664,
        lng: 73.7558,
        whyVisit: 'Iconic mountain fort near Pune',
        typicalDurationMin: 180,
        confidence: 1.0
      };

      const dest = await resolveDestinationGeography('Pune');
      const res = await verifyPlaceCandidate(curatedCandidate, dest);
      assert.equal(res.accepted, true);
      assert.equal(res.verified, true);
      assert.ok(res.sources.includes('curated'));
    });
  });

  describe('2.5: Deterministic Scheduler & Zero Town Trailheads', () => {
    it('schedules stops into exact requested day count with daylight bounds and meal windows', async () => {
      const mockPois: Poi[] = [
        {
          id: 'poi-caves',
          name: 'Dharashiv Caves',
          category: 'heritage',
          coordinates: { lat: 18.1856, lng: 76.0419 },
          description: '6th century rock-cut Buddhist & Jain caves',
          estimatedDurationMinutes: 120,
          entryFeeINR: 25,
          score: 95,
          provenance: { source: 'curated', verified: true, confidence: 1.0, retrievedAt: new Date().toISOString() }
        },
        {
          id: 'poi-temple',
          name: 'Ghat Shila Temple',
          category: 'spiritual',
          coordinates: { lat: 18.1890, lng: 76.0450 },
          description: 'Historic temple with panoramic valley views',
          estimatedDurationMinutes: 90,
          entryFeeINR: 0,
          score: 85,
          provenance: { source: 'curated', verified: true, confidence: 1.0, retrievedAt: new Date().toISOString() }
        }
      ];

      const req: NormalizedTripRequest = {
        destination: 'Dharashiv',
        startingCity: 'Pune',
        startDate: '2026-11-01',
        endDate: '2026-11-03',
        totalDays: 2,
        travelers: { adults: 2, children: 0, seniors: 0 },
        travellersCount: 2,
        fitnessLevel: 'moderate',
        budgetTier: 'moderate',
        dietaryPreference: 'vegetarian',
        interests: ['culture'],
        pace: 'balanced',
        transportPreference: 'cab',
        nationality: 'Indian',
        language: 'en'
      };

      const dest = await resolveDestinationGeography('Dharashiv');
      const result = await scheduleVerifiedPoisIntoDays(req, mockPois, dest, 'recommended');

      assert.equal(result.days.length, 2, 'Must produce exactly 2 days');
      assert.ok(result.days[0].mealRecommendations.breakfast);
      assert.ok(result.days[0].mealRecommendations.lunch);
      assert.ok(result.days[0].mealRecommendations.dinner);

      // Verify daylight bounds (activities start in morning, finish before late night)
      for (const act of result.days[0].activities) {
        const hour = act.startTime ? parseInt(act.startTime.split(':')[0], 10) : 9;
        assert.ok(hour >= 8 && hour <= 19, `Activity start hour ${hour} should be within sensible daytime bounds`);
      }
    });

    it('NEVER creates synthesized "Trailhead & Forest Checkpost" for ordinary towns like Bhoom', async () => {
      const req: NormalizedTripRequest = {
        destination: 'Bhoom',
        startingCity: 'Pune',
        startDate: '2026-11-01',
        endDate: '2026-11-03',
        totalDays: 2,
        travelers: { adults: 2, children: 0, seniors: 0 },
        travellersCount: 2,
        fitnessLevel: 'moderate',
        budgetTier: 'moderate',
        dietaryPreference: 'any',
        interests: ['trekking'], // Even with trekking interest!
        pace: 'balanced',
        transportPreference: 'cab',
        nationality: 'Indian',
        language: 'en'
      };

      const dest = await resolveDestinationGeography('Bhoom');
      assert.equal(dest.archetype !== 'alpine_trek' || !dest.canonicalName.toLowerCase().includes('base camp'), true);

      const result = await scheduleVerifiedPoisIntoDays(req, [], dest, 'recommended');
      assert.equal(result.days.length, 2);

      const allActivityTitles = result.days.flatMap(d => d.activities).map(a => a.title);
      assert.ok(
        allActivityTitles.every(t => !/trailhead|forest checkpost|ridge viewpoint/i.test(t)),
        `Found synthesized trail stop in ordinary town: ${allActivityTitles.join(', ')}`
      );
    });
  });

  describe('2.6: Quality Gate & Validator', () => {
    it('validator rejects itinerary containing administrative entities or duplicate stops', () => {
      const badItin: any = {
        id: 'bad-itin-1',
        title: 'Test Itinerary',
        destination: 'Dharashiv',
        totalDays: 2,
        days: [
          {
            dayNumber: 1,
            date: '2026-11-01',
            theme: 'Day 1',
            activities: [
              {
                id: 'act-1',
                title: 'Osmanabad Lok Sabha constituency',
                locationName: 'Osmanabad Lok Sabha constituency',
                coordinates: { lat: 18.18, lng: 76.04 },
                duration: '2 hours',
                provenance: { source: 'osm', verified: true }
              }
            ],
            mealRecommendations: { breakfast: 'b', lunch: 'l', dinner: 'd' }
          },
          {
            dayNumber: 2,
            date: '2026-11-02',
            theme: 'Day 2',
            activities: [
              {
                id: 'act-2',
                title: 'Osmanabad Lok Sabha constituency', // duplicate!
                locationName: 'Osmanabad Lok Sabha constituency',
                coordinates: { lat: 18.18, lng: 76.04 },
                duration: '2 hours',
                provenance: { source: 'osm', verified: true }
              }
            ],
            mealRecommendations: { breakfast: 'b', lunch: 'l', dinner: 'd' }
          }
        ],
        budgetBreakdown: { transport: 100, accommodation: 100, food: 100, activities: 100, shopping: 0, emergencyBuffer: 0 },
        estimatedTotalBudget: 400
      };

      const report = validateItinerary(badItin, 'heritage_cultural');
      assert.equal(report.isValid, false, 'Itinerary with constituency must fail validator');
      assert.ok(report.hardRuleViolations >= 2, 'Must catch administrative stop and duplicate visit');
    });

    it('validator passes clean verified itinerary with exact day count', () => {
      const cleanItin: any = {
        id: 'clean-itin-1',
        title: 'Clean Itinerary',
        destination: 'Dharashiv',
        totalDays: 1,
        days: [
          {
            dayNumber: 1,
            date: '2026-11-01',
            theme: 'Day 1',
            activities: [
              {
                id: 'act-clean-1',
                title: 'Dharashiv Caves',
                locationName: 'Dharashiv Caves',
                coordinates: { lat: 18.1856, lng: 76.0419 },
                duration: '2 hours',
                provenance: { source: 'curated', verified: true, reason: 'Curated' }
              }
            ],
            mealRecommendations: { breakfast: 'b', lunch: 'l', dinner: 'd' }
          }
        ],
        budgetBreakdown: { transport: 500, accommodation: 1500, food: 800, activities: 200, shopping: 0, emergencyBuffer: 0 },
        estimatedTotalBudget: 3000
      };

      const report = validateItinerary(cleanItin, 'heritage_cultural');
      assert.equal(report.isValid, true, 'Clean verified itinerary must pass');
      assert.equal(report.hardRuleViolations, 0);
    });
  });

  describe('End-to-End: generateVerifiedThreePlans', () => {
    it('generates 3 complete plans with exact day counts and verified currency', async () => {
      const req: ItineraryGenerationRequest = {
        destination: 'Varanasi',
        startingCity: 'Delhi',
        travellersCount: 2,
        travelStyle: 'Cultural & Spiritual',
        pace: 'balanced',
        startDate: '2026-11-10',
        endDate: '2026-11-11',
        interests: ['culture', 'spiritual']
      };

      const result = await generateVerifiedThreePlans(req);
      assert.ok(result.recommended);
      assert.ok(result.budgetSmart);
      assert.ok(result.comfortExperience);
      assert.equal(result.recommended.days.length, 2, 'Recommended plan must have exactly 2 days');
      assert.equal(result.budgetSmart.days.length, 2, 'BudgetSmart plan must have exactly 2 days');
      assert.equal(result.comfortExperience.days.length, 2, 'ComfortExperience plan must have exactly 2 days');
      assert.ok(result.currency.includes('INR'));

      // Ensure zero administrative stops across all 3 plans
      for (const plan of [result.recommended, result.budgetSmart, result.comfortExperience]) {
        for (const day of plan.days) {
          for (const act of day.activities) {
            const check = isAdministrativeOrBannedEntity(act.locationName);
            assert.equal(check.isBanned, false, `Found banned entity in plan: ${act.locationName}`);
          }
        }
      }
    });
  });

});
