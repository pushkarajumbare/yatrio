import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveDestinationGeography,
  discoverNearbyRegionalExcursions,
  generateVerifiedThreePlans,
  scheduleVerifiedPoisIntoDays
} from '../services/planner/index.js';
import { modifyItinerary } from '../services/geminiService.js';
import { NormalizedTripRequest, Poi } from '../types/index.js';

describe('Graceful Planning, Nearby Regional Extension & Direct Customizer Suite', () => {
  it('1. 4-day trip for small 1-day destination discovers nearby worth-visiting attractions and keeps 0 blank days', async () => {
    const dest = await resolveDestinationGeography('Bhoom');
    const localPoi: Poi = {
      id: 'poi-bhoom-local',
      name: 'Ramlingeshwar Temple (Bhoom)',
      category: 'spiritual',
      archetype: 'heritage_cultural',
      coordinates: dest.coordinates,
      description: 'Historic local Shiva temple in Bhoom town.',
      estimatedDurationMinutes: 120,
      entryFeeINR: 0,
      score: 90,
      provenance: { source: 'curated', verified: true, confidence: 1.0 }
    };

    const discovered = await discoverNearbyRegionalExcursions(dest, [localPoi], 6, 4);
    assert.ok(discovered.excursions.length >= 3, 'Must discover >= 3 real nearby excursions for a 4-day trip');
    assert.ok(discovered.explanation, 'Must explain why nearby regional attractions were added');

    const allPois = [localPoi, ...discovered.excursions];
    const req: NormalizedTripRequest = {
      destination: 'Bhoom',
      startingCity: 'Pune',
      startDate: '2026-12-10',
      endDate: '2026-12-13',
      totalDays: 4,
      pace: 'balanced',
      budgetTier: 'moderate',
      travellersCount: 2,
      travelers: { adults: 2, children: 0, seniors: 0 },
      dietaryPreference: 'vegetarian',
      fitnessLevel: 'moderate',
      transportPreference: 'cab',
      nationality: 'Indian',
      interests: ['Spiritual', 'Nature'],
      language: 'en'
    };

    const scheduled = await scheduleVerifiedPoisIntoDays(req, allPois, dest, 'recommended', []);
    assert.equal(scheduled.days.length, 4, 'Must schedule all 4 days');

    // Day 1 completes the local Bhoom spot first
    assert.ok(
      scheduled.days[0].activities.some(a => a.title.includes('Bhoom')),
      'Day 1 must complete the local destination sight first'
    );

    // Every day has >= 1 stop and every stop explains purpose (whyVisit) & importance
    const seenTitles = new Set<string>();
    for (const day of scheduled.days) {
      assert.ok(day.activities.length >= 1, `Day ${day.dayNumber} must not be blank`);
      for (const act of day.activities) {
        assert.ok(act.whyVisit && act.whyVisit.length > 10, `Activity ${act.title} must explain whyVisit`);
        assert.ok(act.importance && act.importance.length > 10, `Activity ${act.title} must explain importance`);
        assert.equal(seenTitles.has(act.title), false, `Stop "${act.title}" should not be blindly repeated`);
        seenTitles.add(act.title);
      }
    }
  });

  it('2. 4-day Matheran trip extends seamlessly into nearby Sahyadri spots with distinct 3 plans', async () => {
    const plans = await generateVerifiedThreePlans({
      startingCity: 'Mumbai',
      destination: 'Matheran',
      startDate: '2026-12-10',
      endDate: '2026-12-13',
      travellersCount: 2,
      travelStyle: 'Nature & Spiritual',
      pace: 'balanced',
      interests: ['Nature', 'Spiritual']
    });

    assert.equal(plans.recommended.days.length, 4);
    assert.equal(plans.budgetSmart.days.length, 4);
    assert.equal(plans.comfortExperience.days.length, 4);

    for (const plan of [plans.recommended, plans.budgetSmart, plans.comfortExperience]) {
      for (const day of plan.days) {
        assert.ok(day.activities.length >= 1, `${plan.planType} Day ${day.dayNumber} must have activities`);
        for (const act of day.activities) {
          assert.ok(act.whyVisit, `Activity ${act.title} must have whyVisit`);
          assert.ok(act.importance, `Activity ${act.title} must have importance`);
        }
      }
    }
  });

  it('3. Direct plan customizer can extend a 2-day plan to 3 days and focus on spiritual/nature directly', async () => {
    const twoDayPlans = await generateVerifiedThreePlans({
      startingCity: 'Mumbai',
      destination: 'Matheran',
      startDate: '2026-12-10',
      endDate: '2026-12-11',
      travellersCount: 2,
      travelStyle: 'Nature',
      pace: 'balanced',
      interests: ['Nature']
    });

    const base = twoDayPlans.recommended;
    assert.equal(base.days.length, 2);

    // Direct +1 Day extension
    const extended = await modifyItinerary(base, 'add_day');
    assert.equal(extended.days.length, 3, 'Direct add_day must extend 2-day plan to 3 days');
    assert.equal(extended.totalDays, 3);
    assert.ok(extended.days[2].activities.length >= 1, 'Newly added Day 3 must have a verified spot');
    assert.ok(extended.versionHistory && extended.versionHistory.length >= 1, 'Must save undo snapshot');

    // Direct focus_spiritual refinement
    const spiritualFocused = await modifyItinerary(extended, 'focus_spiritual', 2);
    assert.equal(spiritualFocused.travelStyle, 'Spiritual & Heritage');
    assert.ok(spiritualFocused.days[1].activities.length >= extended.days[1].activities.length);

    // Direct remove_day back to 2 days
    const trimmed = await modifyItinerary(spiritualFocused, 'remove_day');
    assert.equal(trimmed.days.length, 2);
    assert.equal(trimmed.totalDays, 2);
  });
});
