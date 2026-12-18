import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { generateDeterministicPlans } from '../services/deterministicPlanner.js';
import { generateVerifiedThreePlans } from '../services/planner/index.js';
import { liveSearchAttractions } from '../services/planner/liveSearchService.js';

describe('Multi-City City-Wise Planning & Live Attraction Search', () => {
  it('plans Varanasi (2d), Prayagraj (2d), Ayodhya (1d) with exact 5 days, zero empty days, and intercity transitions', async () => {
    const req = normalizeTripRequest({
      destination: 'Varanasi → Prayagraj → Ayodhya',
      isMultiDestination: true,
      destinations: [
        { name: 'Varanasi', stayDays: 2 },
        { name: 'Prayagraj', stayDays: 2 },
        { name: 'Ayodhya', stayDays: 1 },
      ],
      startDate: '2026-12-20',
      endDate: '2026-12-24',
      travellersCount: 2,
      pace: 'balanced',
      interests: ['Spiritual', 'Heritage'],
    });

    const res = await generateDeterministicPlans(req);
    const plan = res.plans.recommended;

    assert.equal(plan.days.length, 5, 'Combined itinerary must have exactly 5 days');
    assert.equal(plan.totalDays, 5);

    const vDays = plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'varanasi');
    const pDays = plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'prayagraj');
    const aDays = plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'ayodhya');

    assert.equal(vDays.length, 2, 'Varanasi must keep 2 allocated days');
    assert.equal(pDays.length, 2, 'Prayagraj must keep 2 allocated days');
    assert.equal(aDays.length, 1, 'Ayodhya must keep 1 allocated day');

    for (const day of plan.days) {
      const sightseeing = day.activities.filter((a) => a.category !== 'transit');
      assert.ok(sightseeing.length >= 1, `Day ${day.dayNumber} (${day.destinationCity}) must not be empty`);
      assert.ok(
        day.planningStatus === 'complete' || day.planningStatus === 'partially_filled',
        `Day ${day.dayNumber} must include valid planningStatus`
      );
    }

    assert.ok(pDays[0].intercityTransition, 'First Prayagraj day must include transition from Varanasi');
    assert.ok(aDays[0].intercityTransition, 'First Ayodhya day must include transition from Prayagraj');
    assert.ok(Array.isArray((res as any).discoveredPois) && (res as any).discoveredPois.length > 0);
  });

  it('plans Bhopal (2d), Indore (2d), Ujjain (2d) with exact 6 days and no empty days', async () => {
    const req = normalizeTripRequest({
      destination: 'Bhopal → Indore → Ujjain',
      isMultiDestination: true,
      destinations: [
        { name: 'Bhopal', stayDays: 2 },
        { name: 'Indore', stayDays: 2 },
        { name: 'Ujjain', stayDays: 2 },
      ],
      startDate: '2026-12-20',
      endDate: '2026-12-25',
      travellersCount: 2,
      pace: 'balanced',
    });

    const res = await generateDeterministicPlans(req);
    const plan = res.plans.recommended;
    assert.equal(plan.days.length, 6);
    assert.equal(plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'bhopal').length, 2);
    assert.equal(plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'indore').length, 2);
    assert.equal(plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'ujjain').length, 2);
    for (const day of plan.days) {
      assert.ok(day.activities.filter((a) => a.category !== 'transit').length >= 1);
    }
  });

  it('plans Jaipur (2d), Jodhpur (2d) with exact 4 days and city transitions', async () => {
    const req = normalizeTripRequest({
      destination: 'Jaipur → Jodhpur',
      isMultiDestination: true,
      destinations: [
        { name: 'Jaipur', stayDays: 2 },
        { name: 'Jodhpur', stayDays: 2 },
      ],
      startDate: '2026-12-20',
      endDate: '2026-12-23',
      travellersCount: 2,
      pace: 'balanced',
    });

    const res = await generateDeterministicPlans(req);
    const plan = res.plans.recommended;
    assert.equal(plan.days.length, 4);
    assert.equal(plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'jaipur').length, 2);
    assert.equal(plan.days.filter((d) => (d.destinationCity || '').toLowerCase() === 'jodhpur').length, 2);
    for (const day of plan.days) {
      assert.ok(day.activities.filter((a) => a.category !== 'transit').length >= 1);
    }
  });

  it('preserves single-city planning without regression (Varanasi 2 days)', async () => {
    const res = await generateVerifiedThreePlans({
      startingCity: 'New Delhi',
      destination: 'Varanasi',
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      travellersCount: 2,
      travelStyle: 'Spiritual',
      pace: 'balanced',
      interests: ['Spiritual', 'Heritage'],
    });
    assert.equal(res.recommended.days.length, 2);
    assert.ok(res.recommended.days[0].activities.length >= 1);
  });

  it('searches live providers for Kal Bhairav Temple in Varanasi beyond preloaded lists', async () => {
    const res = await liveSearchAttractions({
      query: 'Kal Bhairav Temple',
      city: 'Varanasi',
      lat: 25.3176,
      lng: 82.9739,
      excludeNames: ['Kashi Vishwanath Temple', 'Dashashwamedh Ghat'],
    });
    assert.ok(res.results.length >= 1, 'Expected at least 1 live match for Kal Bhairav Temple in Varanasi');
    assert.ok(
      res.results.some((r) => r.name.toLowerCase().includes('bhairav')),
      'Result should match Kal/Kaal Bhairav Temple'
    );
    const first = res.results[0];
    assert.ok(Number.isFinite(first.coordinates.lat) && Number.isFinite(first.coordinates.lng));
    assert.ok(first.distanceFromHubKm <= 110);
  });
});
