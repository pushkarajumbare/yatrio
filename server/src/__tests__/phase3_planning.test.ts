import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';

import { generateDeterministicPlans } from '../services/deterministicPlanner.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { validateItinerary } from '../utils/planValidator.js';
import { calculateTripBudget } from '../utils/costModel.js';
import { checkOperatingSchedule } from '../data/operatingCalendars.js';
import {
  insertStopIntoDay,
  removeStopFromDay,
  lockStopInPlan
} from '../utils/scheduler.js';

describe('Phase 3 Planning - Alpine Trek Engine Verification (ABC & Kedarkantha)', () => {
  it('should generate Annapurna Base Camp trek with ZERO vehicle legs on trail days and ZERO poha leaks', async () => {
    const req = normalizeTripRequest({
      destination: 'Annapurna Base Camp',
      startDate: '2026-10-15',
      totalDays: 10,
      travelers: { adults: 2, children: 0, seniors: 0 },
      pace: 'balanced'
    });

    const result = await generateDeterministicPlans(req);
    assert.ok(result.plans.recommended);

    const recPlan = result.plans.recommended;
    assert.equal(recPlan.days.length, 10);

    // Run plan validator
    const validation = validateItinerary(recPlan, 'alpine_trek');
    assert.equal(validation.hardRuleViolations, 0, `Hard rule violations found: ${validation.warnings.join(', ')}`);
    assert.equal(validation.isValid, true);

    // Verify trail days (Days 2 to 9) have ZERO vehicle legs
    for (let d = 1; d < recPlan.days.length - 1; d++) {
      const day = recPlan.days[d];
      for (const act of day.activities) {
        const text = `${act.title} ${act.description} ${act.travelDistanceToNext || ''}`.toLowerCase();
        assert.ok(!text.includes('cab'), `Day ${day.dayNumber} must not contain cab ride`);
        assert.ok(!text.includes('taxi'), `Day ${day.dayNumber} must not contain taxi`);
        assert.ok(!text.includes('metro'), `Day ${day.dayNumber} must not contain metro`);
        assert.ok(!text.includes('auto-rickshaw'), `Day ${day.dayNumber} must not contain auto`);

        // Check meals
        const mealText = `${day.mealRecommendations.breakfast} ${day.mealRecommendations.lunch} ${day.mealRecommendations.dinner}`.toLowerCase();
        assert.ok(!mealText.includes('poha'), `Trek meals must not include poha`);
        assert.ok(!mealText.includes('kachori'), `Trek meals must not include kachori`);
        assert.ok(!mealText.includes('chaat'), `Trek meals must not include chaat`);
      }
    }
  });

  it('should generate Kedarkantha trek with exact budget sums and budgetSmart ~35% lower', async () => {
    const req = normalizeTripRequest({
      destination: 'Kedarkantha',
      startDate: '2026-12-10',
      totalDays: 5,
      travellersCount: 2,
      budgetTier: 'moderate'
    });

    const result = await generateDeterministicPlans(req);
    const { recommended, budgetSmart, comfortExperience } = result.plans;

    // Check exact cost sum on all 3 plans
    for (const plan of [recommended, budgetSmart, comfortExperience]) {
      const b = plan.budgetBreakdown;
      const sum = b.transport + b.accommodation + b.food + b.activities + b.shopping + b.emergencyBuffer;
      assert.equal(plan.estimatedTotalBudget, sum, `Sum mismatch: budget=${plan.estimatedTotalBudget}, sum=${sum}`);
    }

    // budgetSmart must be substantially lower than recommended
    assert.ok(
      budgetSmart.estimatedTotalBudget < recommended.estimatedTotalBudget * 0.80,
      `budgetSmart (${budgetSmart.estimatedTotalBudget}) should be ~35% lower than recommended (${recommended.estimatedTotalBudget})`
    );

    // comfortExperience must be higher than recommended
    assert.ok(
      comfortExperience.estimatedTotalBudget > recommended.estimatedTotalBudget,
      `comfortExperience (${comfortExperience.estimatedTotalBudget}) should be higher than recommended (${recommended.estimatedTotalBudget})`
    );
  });
});

describe('Phase 3 Planning - Cultural & Coastal Destinations (Varanasi & Goa)', () => {
  it('should plan Varanasi with valid transit modes and 0 hard violations', async () => {
    const req = normalizeTripRequest({
      destination: 'Varanasi',
      startDate: '2026-11-12',
      totalDays: 3,
      travellersCount: 2
    });

    const result = await generateDeterministicPlans(req);
    const plan = result.plans.recommended;
    assert.equal(plan.days.length, 3);

    const validation = validateItinerary(plan, 'heritage_cultural');
    assert.equal(validation.hardRuleViolations, 0, `Violations: ${validation.warnings.join(', ')}`);
    assert.equal(validation.isValid, true);
    const minExpectedScore = plan.generation?.usedFallback ? 50 : 85;
    assert.ok(validation.quality.score >= minExpectedScore, `Expected score >= ${minExpectedScore}, got ${validation.quality.score}`);
  });

  it('should plan Goa with coastal transit and exact cost sum', async () => {
    const req = normalizeTripRequest({
      destination: 'Goa',
      startDate: '2026-12-01',
      totalDays: 4,
      travellersCount: 2
    });

    const result = await generateDeterministicPlans(req);
    const plan = result.plans.recommended;
    const validation = validateItinerary(plan, 'coastal_beach');

    assert.equal(validation.hardRuleViolations, 0);
    assert.equal(validation.isValid, true);

    const b = plan.budgetBreakdown;
    const sum = b.transport + b.accommodation + b.food + b.activities + b.shopping + b.emergencyBuffer;
    assert.equal(plan.estimatedTotalBudget, sum);
  });
});

describe('Phase 3 Planning - Operating Calendars & Closures', () => {
  it('should flag Taj Mahal as closed on Fridays', () => {
    // 2026-10-23 is a Friday
    const friday = new Date('2026-10-23T10:00:00Z');
    const schedule = checkOperatingSchedule('Taj Mahal', friday);
    assert.equal(schedule.isOpen, false);
    assert.ok(schedule.reason?.includes('Friday'));

    // 2026-10-24 is a Saturday
    const saturday = new Date('2026-10-24T10:00:00Z');
    const satSchedule = checkOperatingSchedule('Taj Mahal', saturday);
    assert.equal(satSchedule.isOpen, true);
  });

  it('should flag Red Fort as closed on Mondays', () => {
    // 2026-10-19 is a Monday
    const monday = new Date('2026-10-19T10:00:00Z');
    const schedule = checkOperatingSchedule('Red Fort Delhi', monday);
    assert.equal(schedule.isOpen, false);
    assert.ok(schedule.reason?.includes('Monday'));
  });
});

describe('Phase 3 Planning - Replan Hooks', () => {
  it('should insert, remove, and lock stops without corrupting itinerary', async () => {
    const req = normalizeTripRequest({
      destination: 'Varanasi',
      startDate: '2026-11-12',
      totalDays: 3
    });
    const result = await generateDeterministicPlans(req);
    const itin = result.plans.recommended;

    const initialDay2Count = itin.days[1].activities.length;

    // 1. Insert stop
    insertStopIntoDay(itin, {
      id: 'custom-spot-1',
      name: 'Manikarnika Ghat Heritage Walk',
      category: 'heritage',
      coordinates: { lat: 25.3108, lng: 83.0142 },
      description: 'Historic crematorium ghat with sacred eternal fire tradition.',
      estimatedDurationMinutes: 60,
      entryFeeINR: 0,
      provenance: { source: 'curated', verified: true, confidence: 1.0 }
    }, 2);

    assert.equal(itin.days[1].activities.length, initialDay2Count + 1);
    const insertedAct = itin.days[1].activities[itin.days[1].activities.length - 1];
    assert.equal(insertedAct.title, 'Manikarnika Ghat Heritage Walk');

    // 2. Lock stop
    lockStopInPlan(itin, insertedAct.id);
    assert.equal(insertedAct.isMustSee, true);

    // 3. Remove stop
    removeStopFromDay(itin, insertedAct.id);
    assert.equal(itin.days[1].activities.length, initialDay2Count);
  });
});

describe('Phase 3 Planning - Property-Based Financial Invariant (fast-check)', () => {
  it('should maintain exact mathematical sum invariant across 100 arbitrary travel configurations', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('alpine_trek', 'coastal_beach', 'wildlife_nature', 'urban_metro', 'heritage_cultural'),
        fc.integer({ min: 1, max: 21 }),
        fc.integer({ min: 1, max: 12 }),
        fc.constantFrom('budget', 'moderate', 'luxury'),
        fc.constantFrom('recommended', 'budgetSmart', 'comfortExperience'),
        (archetype, totalDays, travellersCount, budgetTier, planType) => {
          const cost = calculateTripBudget({
            archetype: archetype as any,
            totalDays,
            travellersCount,
            budgetTier: budgetTier as any,
            days: [],
            planType: planType as any
          });

          const b = cost.breakdown;
          const sum = b.transport + b.accommodation + b.food + b.activities + b.shopping + b.emergencyBuffer;

          // Hard invariant: total must equal exact sum of components
          return cost.totalEstimatedBudget === sum && cost.costPerPerson === Math.round(sum / travellersCount);
        }
      ),
      { numRuns: 100 }
    );
  });
});
