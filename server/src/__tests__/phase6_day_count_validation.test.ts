import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateLegDistanceAndDuration } from '../services/planner/deterministicScheduler.js';
import { calculateTripBudget } from '../utils/costModel.js';
import { validateItinerary } from '../utils/planValidator.js';
import { allocateDaysForMultiCity } from '../utils/dayAllocator.js';
import { generateVerifiedThreePlans } from '../services/planner/index.js';
import { Itinerary, DayPlan, Activity } from '../types/index.js';

function makeActivity(act: Partial<Activity> & { id: string; title: string; locationName: string; coordinates: { lat: number; lng: number } }): Activity {
  return {
    description: act.description || 'Detailed sight exploration',
    timeSlot: act.timeSlot || 'morning',
    duration: act.duration || '2 hours',
    estimatedCost: act.estimatedCost || 0,
    category: act.category || 'sightseeing',
    ...act
  };
}

describe('Phase 6.1 - Exact Day-Count Invariant', () => {
  it('guarantees single-city itineraries have EXACTLY N days numbered 1..N', async () => {
    for (const totalDays of [1, 2, 4]) {
      const start = new Date('2026-11-01');
      const end = new Date(start.getTime() + (totalDays - 1) * 86400000);
      const result = await generateVerifiedThreePlans({
        startingCity: 'Mumbai',
        destination: 'Pune',
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
        travellersCount: 2,
        travelStyle: 'cultural',
        pace: 'balanced'
      });

      for (const plan of [result.recommended, result.budgetSmart, result.comfortExperience]) {
        assert.equal(plan.days.length, totalDays, `Plan must have exactly ${totalDays} days`);
        assert.equal(plan.totalDays, totalDays);
        plan.days.forEach((day, idx) => {
          assert.equal(day.dayNumber, idx + 1, `Day at index ${idx} must be numbered ${idx + 1}`);
        });
      }
    }
  });

  it('multi-city allocation preserves exact sum invariant: sum(stay days) + travel days == N', () => {
    const cases = [
      { cities: ['pune', 'mahabaleshwar'], days: 5 },
      { cities: ['mumbai', 'pune', 'lonavala'], days: 6 },
      { cities: ['delhi', 'agra', 'jaipur'], days: 7 }
    ];

    for (const testCase of cases) {
      const plan = allocateDaysForMultiCity(
        testCase.cities,
        testCase.days
      );

      assert.equal(plan.isInfeasible, false);
      const stayDays = plan.cityAllocations.reduce((sum: number, c: { allocatedDays: number }) => sum + c.allocatedDays, 0);
      assert.equal(
        stayDays + plan.totalTravelDays,
        testCase.days,
        `Allocated stay days (${stayDays}) + travel days (${plan.totalTravelDays}) must exactly equal requested days (${testCase.days})`
      );
      assert.equal(plan.dayByDaySchedule.length, testCase.days);
    }
  });

  it('rejects raw plan with fewer days than requested', () => {
    const rawItin: Itinerary = {
      id: 'test-short-itin',
      title: 'Short Plan',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      totalDays: 3,
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 15000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: { transport: 3000, accommodation: 6000, food: 3000, activities: 1500, shopping: 750, emergencyBuffer: 750 },
      days: [
        {
          dayNumber: 1,
          theme: 'D1',
          description: 'Desc',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 5000,
          activities: [makeActivity({ id: 's1', title: 'Shaniwar Wada', locationName: 'Shaniwar Wada', coordinates: { lat: 18.5196, lng: 73.8553 }, estimatedCost: 50 })],
          mealRecommendations: {}
        },
        {
          dayNumber: 2,
          theme: 'D2',
          description: 'Desc',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 5000,
          activities: [makeActivity({ id: 's2', title: 'Aga Khan Palace', locationName: 'Aga Khan Palace', coordinates: { lat: 18.5528, lng: 73.9015 }, estimatedCost: 100 })],
          mealRecommendations: {}
        }
      ]
    };

    const report = validateItinerary(rawItin, 'heritage_cultural');
    assert.equal(report.isValid, false);
    assert.ok(report.hardRuleViolations > 0);
    assert.ok(report.warnings.some(w => w.includes('Day-count integrity violation')));
  });

  it('auto-trims extraneous days when raw plan produces more days than requested', () => {
    const longItin: Itinerary = {
      id: 'test-long-itin',
      title: 'Long Plan',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-02',
      totalDays: 2,
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 15000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: { transport: 3000, accommodation: 6000, food: 3000, activities: 1500, shopping: 750, emergencyBuffer: 750 },
      days: [
        { dayNumber: 1, theme: 'D1', description: 'Desc', hotelAreaSuggestion: 'Shivajinagar', dayBudgetEstimate: 5000, activities: [makeActivity({ id: 's1', title: 'Shaniwar Wada', locationName: 'Shaniwar Wada', coordinates: { lat: 18.5196, lng: 73.8553 } })], mealRecommendations: {} },
        { dayNumber: 2, theme: 'D2', description: 'Desc', hotelAreaSuggestion: 'Shivajinagar', dayBudgetEstimate: 5000, activities: [makeActivity({ id: 's2', title: 'Aga Khan Palace', locationName: 'Aga Khan Palace', coordinates: { lat: 18.5528, lng: 73.9015 } })], mealRecommendations: {} },
        { dayNumber: 3, theme: 'D3', description: 'Desc', hotelAreaSuggestion: 'Shivajinagar', dayBudgetEstimate: 5000, activities: [makeActivity({ id: 's3', title: 'Pataleshwar Caves', locationName: 'Pataleshwar Caves', coordinates: { lat: 18.5273, lng: 73.8512 } })], mealRecommendations: {} }
      ]
    };

    const report = validateItinerary(longItin, 'heritage_cultural');
    assert.equal(longItin.days.length, 2);
    assert.ok(report.repairs.some(r => r.includes('Auto-trimmed extraneous days')));
  });
});

describe('Phase 6.2 - Transit & Routing Completeness', () => {
  it('selects Walking for distance <= 1.2 km', async () => {
    // 0.5 km apart in central Pune
    const leg = await calculateLegDistanceAndDuration(18.5196, 73.8553, 18.5220, 73.8560, 'heritage_cultural');
    assert.equal(leg.mode, 'Walking');
    assert.ok(leg.distanceKm <= 1.2);
    assert.ok(leg.durationMinutes >= 5);
  });

  it('selects Auto-Rickshaw for heritage destinations <= 4.0 km', async () => {
    // Shaniwar Wada to Pune Railway Station area (~2.4 km direct)
    const leg = await calculateLegDistanceAndDuration(18.5196, 73.8553, 18.5300, 73.8750, 'heritage_cultural');
    assert.equal(leg.mode, 'Auto-Rickshaw');
    assert.ok(leg.distanceKm > 1.2 && leg.distanceKm <= 4.0);
  });

  it('selects Public Transit / Metro for urban metro > 5.0 km', async () => {
    // South Mumbai to Bandra (~15 km)
    const leg = await calculateLegDistanceAndDuration(18.9220, 72.8347, 19.0596, 72.8295, 'urban_metro');
    assert.equal(leg.mode, 'Public Transit / Metro');
    assert.ok(leg.distanceKm > 5.0);
  });

  it('selects Cab otherwise', async () => {
    // Wildlife destination or long heritage route
    const leg = await calculateLegDistanceAndDuration(18.5196, 73.8553, 18.3660, 73.7558, 'heritage_cultural');
    assert.equal(leg.mode, 'Cab');
    assert.ok(leg.distanceKm > 4.0);
  });

  it('applies 1.35 road winding factor on fallback routes (never raw straight line)', async () => {
    // Direct Haversine between 18.0, 73.0 and 18.1, 73.1 is ~15.2 km
    const leg = await calculateLegDistanceAndDuration(18.0, 73.0, 18.1, 73.1, 'heritage_cultural');
    assert.ok(leg.distanceKm >= 15.2 * 1.2, `Distance ${leg.distanceKm} must reflect road winding factor >= 1.2x`);
  });

  it('attaches hotelTransitLegs with toFirstStop and fromLastStop on scheduled days', async () => {
    const result = await generateVerifiedThreePlans({
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-02',
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced'
    });

    const day1 = result.recommended.days[0];
    assert.ok(day1.hotelTransitLegs, 'Day 1 must have hotelTransitLegs attached');
    assert.ok(day1.hotelTransitLegs.toFirstStop, 'hotelTransitLegs must have toFirstStop');
    assert.ok(day1.hotelTransitLegs.fromLastStop, 'hotelTransitLegs must have fromLastStop');
    assert.ok(day1.hotelTransitLegs.toFirstStop.distanceKm > 0);
    assert.ok(day1.hotelTransitLegs.fromLastStop.distanceKm > 0);
    assert.ok(day1.hotelTransitLegs.toFirstStop.mode);
    assert.ok(day1.hotelTransitLegs.fromLastStop.mode);
  });
});

describe('Phase 6.3 - Cost Model & Local Currency Scaling', () => {
  const dummyDays: DayPlan[] = [
    {
      dayNumber: 1,
      theme: 'Day 1',
      description: 'Test day',
      hotelAreaSuggestion: 'Central',
      dayBudgetEstimate: 5000,
      activities: [
        makeActivity({ id: 'a1', title: 'Museum', locationName: 'Museum', coordinates: { lat: 48.8566, lng: 2.3522 }, estimatedCost: 15 }),
        makeActivity({ id: 'a2', title: 'Tower', locationName: 'Tower', coordinates: { lat: 48.8584, lng: 2.2945 }, estimatedCost: 25 })
      ],
      mealRecommendations: {}
    }
  ];

  it('guarantees exact mathematical sum invariant: sum(breakdown) == estimatedTotalBudget across worldwide currencies', () => {
    const currencies = ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'VND', 'TRY'];

    for (const currency of currencies) {
      const budget = calculateTripBudget({
        archetype: 'urban_metro',
        totalDays: 4,
        travellersCount: 2,
        budgetTier: 'moderate',
        days: dummyDays,
        currency
      });

      const b = budget.breakdown;
      const sum = b.transport + b.accommodation + b.food + b.activities + b.shopping + b.emergencyBuffer;
      assert.equal(
        budget.totalEstimatedBudget,
        sum,
        `For currency ${currency}, total (${budget.totalEstimatedBudget}) must equal breakdown sum (${sum})`
      );
      assert.equal(budget.currency, currency);
      assert.ok(b.emergencyBuffer > 0, `Emergency buffer should be non-zero for ${currency}`);
    }
  });

  it('scales budgetSmart ~35% lower and comfortExperience higher than recommended', () => {
    const rec = calculateTripBudget({ archetype: 'heritage_cultural', totalDays: 3, travellersCount: 2, budgetTier: 'moderate', days: dummyDays, planType: 'recommended' });
    const budgetSmart = calculateTripBudget({ archetype: 'heritage_cultural', totalDays: 3, travellersCount: 2, budgetTier: 'moderate', days: dummyDays, planType: 'budgetSmart' });
    const comfort = calculateTripBudget({ archetype: 'heritage_cultural', totalDays: 3, travellersCount: 2, budgetTier: 'moderate', days: dummyDays, planType: 'comfortExperience' });

    assert.ok(
      budgetSmart.totalEstimatedBudget < rec.totalEstimatedBudget * 0.75,
      `budgetSmart (${budgetSmart.totalEstimatedBudget}) should be ~35% lower than recommended (${rec.totalEstimatedBudget})`
    );
    assert.ok(
      comfort.totalEstimatedBudget > rec.totalEstimatedBudget * 1.20,
      `comfortExperience (${comfort.totalEstimatedBudget}) should be higher than recommended (${rec.totalEstimatedBudget})`
    );
  });
});

describe('Phase 6.4 - Hard Validation & Quality Gate', () => {
  function createBasePlan(): Itinerary {
    return {
      id: 'test-validation-base',
      title: 'Validation Base Plan',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      totalDays: 3,
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 15000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: { transport: 3000, accommodation: 6000, food: 3000, activities: 1500, shopping: 750, emergencyBuffer: 750 },
      days: [
        {
          dayNumber: 1,
          theme: 'D1',
          description: 'Desc',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 5000,
          activities: [
            makeActivity({ id: 's1', title: 'Shaniwar Wada', locationName: 'Shaniwar Wada', coordinates: { lat: 18.5196, lng: 73.8553 }, estimatedCost: 50, startTime: '09:30', endTime: '11:30' }),
            makeActivity({ id: 's2', title: 'Dagdusheth Ganpati', locationName: 'Dagdusheth Ganpati', coordinates: { lat: 18.5164, lng: 73.8561 }, estimatedCost: 0, category: 'spiritual', startTime: '12:00', endTime: '13:00' })
          ],
          mealRecommendations: {}
        },
        {
          dayNumber: 2,
          theme: 'D2',
          description: 'Desc',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 5000,
          activities: [
            makeActivity({ id: 's3', title: 'Aga Khan Palace', locationName: 'Aga Khan Palace', coordinates: { lat: 18.5528, lng: 73.9015 }, estimatedCost: 100, startTime: '10:00', endTime: '12:00' })
          ],
          mealRecommendations: {}
        },
        {
          dayNumber: 3,
          theme: 'D3',
          description: 'Desc',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 5000,
          activities: [
            makeActivity({ id: 's4', title: 'Pataleshwar Cave Temple', locationName: 'Pataleshwar Caves', coordinates: { lat: 18.5273, lng: 73.8512 }, estimatedCost: 20, category: 'spiritual', startTime: '10:00', endTime: '11:30' })
          ],
          mealRecommendations: {}
        }
      ]
    };
  }

  it('passes clean verified plan with 0 hard violations', () => {
    const plan = createBasePlan();
    const report = validateItinerary(plan, 'heritage_cultural');
    assert.equal(report.hardRuleViolations, 0, `Violations: ${report.warnings.join(', ')}`);
    assert.equal(report.isValid, true);
  });

  it('rejects administrative / banned entities (constituencies, wards, synthetic trailheads)', () => {
    const plan = createBasePlan();
    plan.days[0].activities.push(
      makeActivity({
        id: 'bad-admin',
        title: 'Bhoom Constituency Office',
        locationName: 'Bhoom Legislative Assembly Constituency',
        coordinates: { lat: 18.47, lng: 75.66 },
        estimatedCost: 0
      })
    );

    const report = validateItinerary(plan, 'heritage_cultural');
    assert.ok(report.hardRuleViolations > 0);
    assert.equal(report.isValid, false);
    assert.ok(report.warnings.some(w => w.includes('administrative, banned, or generic entity')));
  });

  it('rejects duplicate stops across days (cross-day tracking)', () => {
    const plan = createBasePlan();
    // Add Shaniwar Wada to Day 3 as well
    plan.days[2].activities.push(
      makeActivity({
        id: 'dup-shaniwar',
        title: 'Shaniwar Wada Palace Tour',
        locationName: 'Shaniwar Wada',
        coordinates: { lat: 18.5196, lng: 73.8553 },
        estimatedCost: 50
      })
    );

    const report = validateItinerary(plan, 'heritage_cultural');
    assert.ok(report.hardRuleViolations > 0);
    assert.equal(report.isValid, false);
    assert.ok(report.warnings.some(w => w.includes('Duplicate stop')));
  });

  it('rejects excessive single-city daily transit (> 300 mins)', () => {
    const plan = createBasePlan();
    plan.days[0].activities[0].transitToNext = {
      mode: 'Cab',
      distanceKm: 250,
      durationMinutes: 320
    };

    const report = validateItinerary(plan, 'heritage_cultural');
    assert.ok(report.hardRuleViolations > 0);
    assert.equal(report.isValid, false);
    assert.ok(report.warnings.some(w => w.includes('exceeds 5 hours')));
  });

  it('flags operating schedule closures (e.g. Taj Mahal on Friday)', () => {
    const plan = createBasePlan();
    // 2026-11-06 is a Friday!
    plan.days[0].date = '2026-11-06';
    plan.days[0].activities = [
      makeActivity({
        id: 'taj-friday',
        title: 'Taj Mahal Monument',
        locationName: 'Taj Mahal',
        coordinates: { lat: 27.1751, lng: 78.0421 },
        estimatedCost: 250,
        startTime: '10:00',
        endTime: '12:30'
      })
    ];

    const report = validateItinerary(plan, 'heritage_cultural');
    assert.ok(report.hardRuleViolations > 0);
    assert.equal(report.isValid, false);
    assert.ok(report.warnings.some(w => w.includes('closed every Friday')));
  });

  it('flags outdoor activities scheduled outside daylight bounds', () => {
    const plan = createBasePlan();
    // Schedule outdoor fort visit at 23:00 (11 PM)
    plan.days[0].activities = [
      makeActivity({
        id: 'night-fort',
        title: 'Sinhagad Fort Mountain Trek',
        locationName: 'Sinhagad Fort',
        coordinates: { lat: 18.3660, lng: 73.7558 },
        estimatedCost: 50,
        category: 'adventure',
        startTime: '23:00',
        endTime: '02:00'
      })
    ];

    const report = validateItinerary(plan, 'heritage_cultural');
    assert.ok(report.hardRuleViolations > 0);
    assert.equal(report.isValid, false);
    assert.ok(report.warnings.some(w => w.includes('scheduled outside daylight bounds')));
  });

  it('auto-repairs budget breakdown sum mismatches', () => {
    const plan = createBasePlan();
    plan.estimatedTotalBudget = 99999; // Mismatched!

    const report = validateItinerary(plan, 'heritage_cultural');
    const b = plan.budgetBreakdown;
    const actualSum = b.transport + b.accommodation + b.food + b.activities + b.shopping + b.emergencyBuffer;
    assert.equal(plan.estimatedTotalBudget, actualSum);
    assert.ok(report.repairs.some(r => r.includes('Auto-repaired budget sum mismatch')));
  });
});
