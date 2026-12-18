import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { liveSearchAttractions, expandPlaceQueryAliases } from '../services/planner/liveSearchService.js';
import { parseTripCommands } from '../utils/commandParser.js';
import { runAgentConversation, resetCircuitBreakerForTest } from '../services/agent/index.js';
import { tripsStore } from '../services/tripsStore.js';
import { generateVerifiedThreePlans } from '../services/planner/index.js';
import { generateDeterministicPlans } from '../services/deterministicPlanner.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { Itinerary } from '../types/index.js';

function createMultiCityTestItinerary(id: string): Itinerary {
  return {
    id,
    title: 'Varanasi & Ayodhya Sacred Circuit',
    startingCity: 'Lucknow',
    destination: 'Varanasi → Ayodhya',
    startDate: '2026-12-20',
    endDate: '2026-12-22',
    totalDays: 3,
    travellersCount: 2,
    travelStyle: 'Spiritual',
    pace: 'balanced',
    isMultiDestination: true,
    destinations: [
      { name: 'Varanasi', stayDays: 1, lat: 25.3176, lng: 82.9739 },
      { name: 'Ayodhya', stayDays: 2, lat: 26.7922, lng: 82.1998 },
    ],
    estimatedTotalBudget: 18000,
    currency: 'INR',
    createdAt: new Date().toISOString(),
    packingList: [],
    budgetBreakdown: { transport: 4000, accommodation: 8000, food: 3500, activities: 1500, shopping: 500, emergencyBuffer: 500 },
    days: [
      {
        dayNumber: 1,
        date: '2026-12-20',
        theme: 'Sacred Ghats of Varanasi',
        description: 'Varanasi temples and riverfront',
        destinationCity: 'Varanasi',
        cityLat: 25.3176,
        cityLng: 82.9739,
        hotelAreaSuggestion: 'Dashashwamedh Ghat',
        dayBudgetEstimate: 6000,
        activities: [
          {
            id: 'v-1',
            timeSlot: 'morning',
            title: 'Kashi Vishwanath Temple',
            locationName: 'Kashi Vishwanath Temple',
            description: 'Iconic Jyotirlinga temple in Varanasi',
            coordinates: { lat: 25.3109, lng: 83.0107 },
            duration: '2 hours',
            estimatedCost: 0,
            category: 'spiritual',
            verified: true,
            isMustSee: true,
          },
          {
            id: 'v-2',
            timeSlot: 'afternoon',
            title: 'Sarnath Museum',
            locationName: 'Sarnath Museum',
            description: 'Buddhist heritage complex near Varanasi',
            coordinates: { lat: 25.3811, lng: 83.0214 },
            duration: '2 hours',
            estimatedCost: 50,
            category: 'heritage',
            verified: true,
          },
          {
            id: 'v-3',
            timeSlot: 'evening',
            title: 'Dashashwamedh Ghat',
            locationName: 'Dashashwamedh Ghat',
            description: 'Main ghat famous for Ganga Aarti',
            coordinates: { lat: 25.3069, lng: 83.0104 },
            duration: '1.5 hours',
            estimatedCost: 0,
            category: 'cultural',
            verified: true,
            isMustSee: true,
          },
        ],
      },
      {
        dayNumber: 2,
        date: '2026-12-21',
        theme: 'Ayodhya Spiritual Core',
        description: 'Ayodhya sacred landmarks',
        destinationCity: 'Ayodhya',
        cityLat: 26.7922,
        cityLng: 82.1998,
        hotelAreaSuggestion: 'Ram Ki Paidi',
        dayBudgetEstimate: 6000,
        activities: [
          {
            id: 'a-1',
            timeSlot: 'morning',
            title: 'Hanuman Garhi',
            locationName: 'Hanuman Garhi',
            description: 'Historic hilltop Hanuman temple in Ayodhya',
            coordinates: { lat: 26.7959, lng: 82.2036 },
            duration: '1.5 hours',
            estimatedCost: 0,
            category: 'spiritual',
            verified: true,
            isMustSee: true,
          },
          {
            id: 'a-2',
            timeSlot: 'afternoon',
            title: 'Kanak Bhawan',
            locationName: 'Kanak Bhawan',
            description: 'Renowned temple complex in Ayodhya',
            coordinates: { lat: 26.7975, lng: 82.2007 },
            duration: '1.5 hours',
            estimatedCost: 0,
            category: 'spiritual',
            verified: true,
          },
        ],
      },
      {
        dayNumber: 3,
        date: '2026-12-22',
        theme: 'Ayodhya Riverside & Heritage',
        description: 'Saryu Ghats and heritage monuments',
        destinationCity: 'Ayodhya',
        cityLat: 26.7922,
        cityLng: 82.1998,
        hotelAreaSuggestion: 'Naya Ghat',
        dayBudgetEstimate: 6000,
        activities: [
          {
            id: 'a-3',
            timeSlot: 'morning',
            title: 'Nageshwarnath Temple',
            locationName: 'Nageshwarnath Temple',
            description: 'Ancient temple near Ram Ki Paidi',
            coordinates: { lat: 26.8091, lng: 82.2044 },
            duration: '1 hour',
            estimatedCost: 0,
            category: 'spiritual',
            verified: true,
          },
        ],
      },
    ],
    discoveredPois: [
      {
        id: 'poi-1',
        name: 'Sarnath Museum',
        city: 'Varanasi',
        coordinates: { lat: 25.3811, lng: 83.0214 },
        category: 'heritage',
        description: 'Archaeological museum',
        provenance: { source: 'curated', verified: true },
      },
    ],
    versionHistory: [],
  } as unknown as Itinerary;
}

describe('Automatic Live Attraction Search, Alias Resolution, Chatbot Editing & Iconic Prioritization', () => {
  beforeEach(() => {
    resetCircuitBreakerForTest();
  });

  describe('1. Attraction Identity Alias Expansion & City-Scoped Live Search', () => {
    it('expands Ram Mandir <-> Ram Janmabhoomi aliases and Kal Bhairav aliases properly', () => {
      const ramAliases = expandPlaceQueryAliases('Ram Mandir');
      assert.ok(ramAliases.some((a) => /ram janmabhoomi/i.test(a)), 'Ram Mandir must expand to Ram Janmabhoomi');

      const bhairavAliases = expandPlaceQueryAliases('Kal Bhairav Temple');
      assert.ok(bhairavAliases.some((a) => /kaal bhairav/i.test(a)), 'Kal Bhairav must expand to Kaal Bhairav');
    });

    it('discovers Ram Mandir / Ram Janmabhoomi, Hanuman Garhi, Kanak Bhawan & Dashrath Mahal in Ayodhya', async () => {
      for (const query of ['Ram Mandir', 'Ram Janmabhoomi', 'Hanuman Garhi', 'Kanak Bhawan', 'Dashrath Mahal']) {
        const res = await liveSearchAttractions({
          query,
          city: 'Ayodhya',
          lat: 26.7922,
          lng: 82.1998,
        });
        assert.ok(res.results.length >= 1, `Expected verified result for "${query}" in Ayodhya`);
        assert.ok(Array.isArray(res.providerStatus), 'Must report structured providerStatus');
        assert.ok(Array.isArray(res.failedProviders), 'Must report structured failedProviders');
        assert.equal(typeof res.hasProviderFailures, 'boolean');
        const first = res.results[0];
        assert.ok(Number.isFinite(first.coordinates.lat) && Number.isFinite(first.coordinates.lng));
        assert.ok(first.distanceFromHubKm <= 95, `Expected ${first.name} within Ayodhya region`);
      }
    });

    it('handles multi-city search (All Cities) and excludes already-added place names', async () => {
      const res = await liveSearchAttractions({
        query: 'Kal Bhairav',
        city: 'Varanasi',
        cities: [
          { name: 'Varanasi', lat: 25.3176, lng: 82.9739 },
          { name: 'Ayodhya', lat: 26.7922, lng: 82.1998 },
        ],
        excludeNames: ['Kashi Vishwanath Temple', 'Hanuman Garhi'],
      });
      assert.ok(res.results.some((r) => /bhairav/i.test(r.name)), 'Expected Kal Bhairav match in Varanasi+Ayodhya scope');
      assert.ok(!res.results.some((r) => r.name.toLowerCase() === 'hanuman garhi'), 'Excluded names must not return as new additions');
    });
  });

  describe('2. Chatbot Multilingual Intent Extraction & Reliable Itinerary Mutation', () => {
    it('extracts clean place queries from noisy compound user prompts (EN/HI/MR)', () => {
      const q1 = parseTripCommands('check for ram mandir ram janmabhumi temple add');
      assert.equal(q1.commands[0]?.action, 'add_place');
      if (q1.commands[0]?.action === 'add_place') {
        assert.match(q1.commands[0].placeQuery, /ram/i);
        assert.ok(!/^check\b/i.test(q1.commands[0].placeQuery), 'Must strip "check for" wrapper');
        assert.ok(!/\badd$/i.test(q1.commands[0].placeQuery), 'Must strip trailing "add" verb');
      }

      const q2 = parseTripCommands('Find Ram Mandir and add it to Ayodhya Day 2.');
      assert.equal(q2.commands[0]?.action, 'add_place');
      if (q2.commands[0]?.action === 'add_place') {
        assert.match(q2.commands[0].placeQuery, /ram mandir/i);
        assert.equal(q2.commands[0].city?.toLowerCase(), 'ayodhya');
        assert.equal(q2.commands[0].day, 2);
      }

      const q3 = parseTripCommands('Remove the last stop from Day 2.');
      assert.equal(q3.commands[0]?.action, 'remove_place');
      if (q3.commands[0]?.action === 'remove_place') {
        assert.equal(q3.commands[0].day, 2);
        assert.match(q3.commands[0].placeQuery, /last stop/i);
      }

      const q4 = parseTripCommands('Replace the last stop on Day 1 with a nearby temple.');
      assert.equal(q4.commands[0]?.action, 'replace_place');
      if (q4.commands[0]?.action === 'replace_place') {
        assert.equal(q4.commands[0].day, 1);
        assert.match(q4.commands[0].newPlaceQuery, /temple/i);
      }

      const q5 = parseTripCommands('Shift the afternoon attractions to Day 3.');
      assert.equal(q5.commands[0]?.action, 'move_place');
      if (q5.commands[0]?.action === 'move_place') {
        assert.equal(q5.commands[0].toDay, 3);
      }

      const q6 = parseTripCommands('Optimize Day 2 without changing other days.');
      assert.equal(q6.commands[0]?.action, 'optimize_routes');
      if (q6.commands[0]?.action === 'optimize_routes') {
        assert.equal(q6.commands[0].day, 2);
      }

      const qHiAdd = parseTripCommands('Ayodhya mein Ram Mandir add karo.');
      assert.equal(qHiAdd.commands[0]?.action, 'add_place');
      if (qHiAdd.commands[0]?.action === 'add_place') {
        assert.equal(qHiAdd.commands[0].city?.toLowerCase(), 'ayodhya');
        assert.match(qHiAdd.commands[0].placeQuery, /ram mandir/i);
      }

      const qHiRm = parseTripCommands('Day 2 se ye place hatao.');
      assert.equal(qHiRm.commands[0]?.action, 'remove_place');
      if (qHiRm.commands[0]?.action === 'remove_place') {
        assert.equal(qHiRm.commands[0].day, 2);
      }

      const qHiRec = parseTripCommands('Varanasi ke aur mandir dikhao.');
      assert.equal(qHiRec.commands[0]?.action, 'add_nearby_category');

      const qMrMove = parseTripCommands('Ha spot dusrya divshi taka.');
      assert.equal(qMrMove.commands[0]?.action, 'move_place');
      if (qMrMove.commands[0]?.action === 'move_place') {
        assert.equal(qMrMove.commands[0].toDay, 2);
      }

      const qMrPace = parseTripCommands('Day 1 thoda relaxed kara.');
      assert.ok(
        qMrPace.commands[0]?.action === 'set_pace' || qMrPace.commands[0]?.action === 'reduce_crowding',
        `Expected set_pace or reduce_crowding, got ${qMrPace.commands[0]?.action}`
      );
    });

    it('adds Ram Mandir to Ayodhya Day 2, preserves Day 1, and supports Undo/Redo in store', async () => {
      const tripId = `trip-chat-multi-${Date.now()}`;
      const baseTrip = createMultiCityTestItinerary(tripId);
      tripsStore.saveTrip(baseTrip);

      const res1 = await runAgentConversation({
        tripId,
        message: 'Find Ram Mandir and add it to Ayodhya Day 2.',
        clientItinerary: baseTrip,
        tripContext: { autoApplyDirect: true },
      });

      assert.ok(res1.updatedItinerary || res1.draftCard, 'Expected updated itinerary or draft card for Ram Mandir addition');
      const finalTrip = res1.updatedItinerary || tripsStore.getTrip(tripId)?.current;
      assert.ok(finalTrip, 'Itinerary must exist');
      const ayodhyaDay2 = finalTrip.days.find((d) => d.dayNumber === 2);
      const varanasiDay1 = finalTrip.days.find((d) => d.dayNumber === 1);
      assert.ok(
        ayodhyaDay2?.activities.some((a) => /ram\s*(mandir|janmabhoomi|temple)/i.test(a.title)),
        'Ayodhya Day 2 must contain Ram Mandir / Ram Janmabhoomi after direct edit'
      );
      assert.equal(varanasiDay1?.activities.length, 3, 'Varanasi Day 1 must remain untouched');

      const undoRes = await runAgentConversation({
        tripId,
        message: 'undo',
      });
      assert.ok(undoRes.updatedItinerary, 'Undo must return restored itinerary');
      const restoredDay2 = undoRes.updatedItinerary.days.find((d) => d.dayNumber === 2);
      assert.equal(restoredDay2?.activities.length, 2, 'Undo must revert Ayodhya Day 2 back to 2 stops');

      const redoRes = await runAgentConversation({
        tripId,
        message: 'redo',
      });
      assert.ok(redoRes.updatedItinerary, 'Redo must return re-applied itinerary');
      const redoneDay2 = redoRes.updatedItinerary.days.find((d) => d.dayNumber === 2);
      assert.equal(redoneDay2?.activities.length, 3, 'Redo must re-apply Ram Mandir back into Ayodhya Day 2');
    });

    it('supports Remove last stop & preserves discoveredPois when modifying itinerary', async () => {
      const tripId = `trip-chat-rm-${Date.now()}`;
      const baseTrip = createMultiCityTestItinerary(tripId);
      tripsStore.saveTrip(baseTrip);

      const res = await runAgentConversation({
        tripId,
        message: 'Remove the last stop from Day 2.',
        clientItinerary: baseTrip,
        tripContext: { autoApplyDirect: true },
      });

      const updated = res.updatedItinerary;
      assert.ok(updated, 'Direct remove last stop must update itinerary');
      const day2 = updated.days.find((d) => d.dayNumber === 2);
      assert.equal(day2?.activities.length, 1, 'Day 2 must have 1 remaining stop after removing last stop');
      assert.ok(
        (updated as any).discoveredPois?.some((p: any) => /kanak bhawan/i.test(p.name)),
        'Removed stop must remain visible in discoveredPois / Additional Attractions'
      );
    });
  });

  describe('3. Iconic Attraction Prioritization Across Single-City & Multi-City Plans', () => {
    it('prioritizes iconic attractions in Varanasi and keeps remaining POIs in suggestedExtras', async () => {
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
      const scheduledTitles = res.recommended.days.flatMap((d) => d.activities.map((a) => a.title.toLowerCase()));
      assert.ok(
        scheduledTitles.some((t) => t.includes('kashi') || t.includes('dashashwamedh') || t.includes('sarnath') || t.includes('assi')),
        `Expected iconic Varanasi landmark in scheduled activities, got: ${scheduledTitles.join(', ')}`
      );
      assert.ok(res.recommended.days.every((d) => d.activities.length >= 2), 'Each Varanasi day should have multiple realistic stops');
    });

    it('prioritizes Mahakaleshwar in Ujjain and Ram Janmabhoomi/Hanuman Garhi in multi-city Ayodhya', async () => {
      const ujjain = await generateVerifiedThreePlans({
        startingCity: 'Indore',
        destination: 'Ujjain',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        travellersCount: 2,
        travelStyle: 'Spiritual',
        pace: 'balanced',
        interests: ['Spiritual', 'Heritage'],
      });
      const ujjainTitles = ujjain.recommended.days.flatMap((d) => d.activities.map((a) => a.title.toLowerCase()));
      assert.ok(
        ujjainTitles.some((t) => t.includes('mahakal') || t.includes('ram ghat') || t.includes('harsiddhi') || t.includes('kal bhairav')),
        `Expected iconic Ujjain temple in schedule, got: ${ujjainTitles.join(', ')}`
      );

      const multiReq = normalizeTripRequest({
        destination: 'Varanasi → Ayodhya',
        isMultiDestination: true,
        destinations: [
          { name: 'Varanasi', stayDays: 2 },
          { name: 'Ayodhya', stayDays: 2 },
        ],
        startDate: '2026-12-20',
        endDate: '2026-12-23',
        travellersCount: 2,
        pace: 'balanced',
        interests: ['Spiritual', 'Heritage'],
      });
      const multi = await generateDeterministicPlans(multiReq);
      const ayodhyaTitles = multi.plans.recommended.days
        .filter((d) => (d.destinationCity || '').toLowerCase() === 'ayodhya')
        .flatMap((d) => d.activities.map((a) => a.title.toLowerCase()));

      assert.ok(
        ayodhyaTitles.some((t) => t.includes('ram') || t.includes('hanuman') || t.includes('kanak')),
        `Expected iconic Ayodhya landmark in multi-city plan, got: ${ayodhyaTitles.join(', ')}`
      );
    });
  });
});
