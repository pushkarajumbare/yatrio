import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseTripCommands } from '../utils/commandParser.js';
import { resolvePlace } from '../services/placeResolver.js';
import { evaluateAndPlaceSpot } from '../services/placementEngine.js';
import { tripsStore } from '../services/tripsStore.js';
import { customizeTrip } from '../services/customizationService.js';
import { Itinerary } from '../types/index.js';

describe('Part 1.1 - Command Parsing (Multilingual & Clean Name Extraction)', () => {
  it('should parse "add Sinhagad Fort on day 2 afternoon" without day/time words leaking into place name', () => {
    const res = parseTripCommands('add Sinhagad Fort on day 2 afternoon');
    assert.equal(res.commands.length, 1);
    const cmd = res.commands[0];
    assert.equal(cmd.action, 'add_place');
    if (cmd.action === 'add_place') {
      assert.equal(cmd.placeQuery, 'Sinhagad Fort');
      assert.equal(cmd.day, 2);
      assert.equal(cmd.timeOfDay, 'afternoon');
      // Assert that day/time words NEVER leak into placeQuery
      assert.ok(!cmd.placeQuery.toLowerCase().includes('day 2'));
      assert.ok(!cmd.placeQuery.toLowerCase().includes('afternoon'));
      assert.ok(!cmd.placeQuery.toLowerCase().includes('on'));
    }
  });

  it('should parse positional anchors "on the last day", "after lunch on day 1", "before sunset"', () => {
    // 1. Last day
    const lastDayRes = parseTripCommands('put Aga Khan Palace on the last day');
    assert.equal(lastDayRes.commands[0].action, 'add_place');
    if (lastDayRes.commands[0].action === 'add_place') {
      assert.equal(lastDayRes.commands[0].placeQuery, 'Aga Khan Palace');
      assert.equal(lastDayRes.commands[0].day, -1);
    }

    // 2. After lunch on day 1
    const lunchRes = parseTripCommands('visit Pataleshwar Caves after lunch on day 1');
    assert.equal(lunchRes.commands[0].action, 'add_place');
    if (lunchRes.commands[0].action === 'add_place') {
      assert.equal(lunchRes.commands[0].placeQuery, 'Pataleshwar Caves');
      assert.equal(lunchRes.commands[0].day, 1);
      assert.equal(lunchRes.commands[0].timeOfDay, 'afternoon');
      assert.equal(lunchRes.commands[0].targetPosition, 'after_lunch');
    }

    // 3. Before sunset
    const sunsetRes = parseTripCommands('add Shaniwar Wada before sunset');
    assert.equal(sunsetRes.commands[0].action, 'add_place');
    if (sunsetRes.commands[0].action === 'add_place') {
      assert.equal(sunsetRes.commands[0].placeQuery, 'Shaniwar Wada');
      assert.equal(sunsetRes.commands[0].timeOfDay, 'evening');
      assert.equal(sunsetRes.commands[0].targetPosition, 'before_sunset');
    }
  });

  it('should parse Hindi command: "दूसरे दिन दोपहर में सिंहगढ़ किला जोड़ो"', () => {
    const res = parseTripCommands('दूसरे दिन दोपहर में सिंहगढ़ किला जोड़ो');
    assert.equal(res.detectedLanguage, 'Hindi');
    assert.equal(res.commands.length, 1);
    const cmd = res.commands[0];
    assert.equal(cmd.action, 'add_place');
    if (cmd.action === 'add_place') {
      assert.equal(cmd.placeQuery, 'सिंहगढ़ किला');
      assert.equal(cmd.day, 2);
      assert.equal(cmd.timeOfDay, 'afternoon');
      assert.ok(!cmd.placeQuery.includes('दोपहर'));
      assert.ok(!cmd.placeQuery.includes('दूसरे दिन'));
    }
  });

  it('should parse Marathi command: "दुसऱ्या दिवशी दुपारी सिंहगड किल्ला जोडा"', () => {
    const res = parseTripCommands('दुसऱ्या दिवशी दुपारी सिंहगड किल्ला जोडा');
    assert.equal(res.detectedLanguage, 'Marathi');
    assert.equal(res.commands.length, 1);
    const cmd = res.commands[0];
    assert.equal(cmd.action, 'add_place');
    if (cmd.action === 'add_place') {
      assert.equal(cmd.placeQuery, 'सिंहगड किल्ला');
      assert.equal(cmd.day, 2);
      assert.equal(cmd.timeOfDay, 'afternoon');
      assert.ok(!cmd.placeQuery.includes('दुपारी'));
      assert.ok(!cmd.placeQuery.includes('दुसऱ्या दिवशी'));
    }
  });

  it('should parse multi-command instruction into typed list', () => {
    const multi = 'add Sinhagad Fort on day 2, remove shopping, set pace to relaxed';
    const res = parseTripCommands(multi);
    assert.equal(res.commands.length, 3);
    assert.equal(res.commands[0].action, 'add_place');
    assert.equal(res.commands[1].action, 'remove_place');
    assert.equal(res.commands[2].action, 'set_pace');
    if (res.commands[2].action === 'set_pace') {
      assert.equal(res.commands[2].pace, 'relaxed');
    }
  });
});

describe('Part 1.2 - Place Resolution & Regression Verification', () => {
  it('Regression Test: "Sinhagad Fort" must resolve to ~18.37N, 73.76E (~25 km from central Pune, NOT central-Pune coordinates) with verified: true', async () => {
    const res = await resolvePlace('Sinhagad Fort', {
      destination: 'Pune',
      coordinates: { lat: 18.5204, lng: 73.8567 }
    });

    assert.equal(res.isAmbiguous, false);
    assert.ok(res.winner, 'Winner place must be found');
    const winner = res.winner!;

    // Coordinates check: ~18.37N, 73.76E
    assert.ok(
      Math.abs(winner.coordinates.lat - 18.3664) < 0.05,
      `Expected lat ~18.37, got ${winner.coordinates.lat}`
    );
    assert.ok(
      Math.abs(winner.coordinates.lng - 73.7558) < 0.05,
      `Expected lng ~73.76, got ${winner.coordinates.lng}`
    );

    // Distance from central Pune check (~20-25 km, NOT 0-3 km)
    assert.ok(
      winner.distanceFromCenterKm >= 18 && winner.distanceFromCenterKm <= 26,
      `Expected ~20-25 km from center, got ${winner.distanceFromCenterKm} km`
    );

    // Verification check: >=2 sources or curated
    assert.equal(winner.verified, true);
    assert.ok(winner.sourceCount >= 1);
  });

  it('should return ambiguous candidate cards when query is ambiguous (e.g. "Fort")', async () => {
    const res = await resolvePlace('Fort', {
      destination: 'Pune',
      coordinates: { lat: 18.5204, lng: 73.8567 }
    });

    assert.equal(res.isAmbiguous, true);
    assert.ok(res.candidates.length >= 2, 'Must return 2-3 candidate cards for user to pick');
    assert.equal(res.winner, undefined, 'Ambiguous query must not arbitrarily guess a winner');
    // Candidates contain name, coordinates, distance, and source info
    res.candidates.forEach(cand => {
      assert.ok(cand.name.length > 0);
      assert.ok(cand.coordinates.lat > 0);
      assert.ok(cand.distanceFromCenterKm >= 0);
    });
  });
});

describe('Part 1.3 & 1.5 & 1.6 - Placement Engine, Feasibility, Follow-up, Locking', () => {
  const basePuneItinerary: Itinerary = {
    id: 'test-pune-placement',
    title: 'Pune 3-Day Heritage Tour',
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
        theme: 'Historic Peshwa Core',
        description: 'Central Pune exploration',
        hotelAreaSuggestion: 'Shivajinagar, Central Pune',
        dayBudgetEstimate: 4000,
        activities: [
          {
            id: 'shaniwar-wada',
            title: 'Shaniwar Wada',
            description: 'Historic fortress',
            locationName: 'Shaniwar Wada',
            coordinates: { lat: 18.5196, lng: 73.8553 },
            duration: '2 hours',
            estimatedCost: 50,
            category: 'sightseeing',
            timeSlot: 'morning'
          }
        ],
        mealRecommendations: {}
      },
      {
        dayNumber: 2,
        theme: 'Packed Day 2',
        description: 'Multiple long visits',
        hotelAreaSuggestion: 'Shivajinagar, Central Pune',
        dayBudgetEstimate: 5000,
        activities: [
          {
            id: 'stop-long-1',
            title: 'Aga Khan Palace Extensive Visit',
            description: 'Memorial grounds',
            locationName: 'Aga Khan Palace',
            coordinates: { lat: 18.5528, lng: 73.9015 },
            duration: '3.5 hours',
            estimatedCost: 100,
            category: 'sightseeing',
            timeSlot: 'morning'
          },
          {
            id: 'stop-long-2',
            title: 'Raja Dinkar Kelkar Museum Collection',
            description: 'Rare artifacts',
            locationName: 'Kelkar Museum',
            coordinates: { lat: 18.5108, lng: 73.8540 },
            duration: '3 hours',
            estimatedCost: 100,
            category: 'sightseeing',
            timeSlot: 'afternoon'
          },
          {
            id: 'stop-locked',
            title: 'Evening Cultural Classical Concert',
            description: 'Pre-booked locked seat',
            locationName: 'Bal Gandharva Ranga Mandir',
            coordinates: { lat: 18.5220, lng: 73.8470 },
            duration: '2.5 hours',
            estimatedCost: 500,
            category: 'cultural',
            timeSlot: 'evening',
            locked: true
          } as any
        ],
        mealRecommendations: {}
      },
      {
        dayNumber: 3,
        theme: 'Light Day 3',
        description: 'Light morning visit',
        hotelAreaSuggestion: 'Shivajinagar, Central Pune',
        dayBudgetEstimate: 3000,
        activities: [
          {
            id: 'pataleshwar',
            title: 'Pataleshwar Cave Temple',
            description: 'Rock cut temple',
            locationName: 'Pataleshwar Caves',
            coordinates: { lat: 18.5273, lng: 73.8512 },
            duration: '1.5 hours',
            estimatedCost: 20,
            category: 'spiritual',
            timeSlot: 'morning'
          }
        ],
        mealRecommendations: {}
      }
    ]
  };

  it('should insert into Day 1 when feasible with cheapest detour and follow-up food advice for Sinhagad', async () => {
    const sinhagadCard = {
      id: 'place-sinhagad',
      name: 'Sinhagad Fort Mountain Fortress',
      adminArea: 'Pune',
      coordinates: { lat: 18.3664, lng: 73.7558 },
      distanceFromCenterKm: 20.3,
      category: 'adventure',
      description: 'Sahyadri mountain fortress',
      sourceCount: 2,
      sources: ['curated', 'osm'],
      verified: true,
      confidence: 1.0,
      estimatedDuration: '4 hours',
      entryFee: 50
    };

    const placement = evaluateAndPlaceSpot(basePuneItinerary, sinhagadCard, 1, 'afternoon');
    assert.equal(placement.fits, true);
    assert.ok(placement.draftItinerary);
    const day1 = placement.draftItinerary.days.find(d => d.dayNumber === 1)!;
    assert.equal(day1.activities.length, 2);
    assert.equal(day1.activities[1].locationName, 'Sinhagad Fort Mountain Fortress');

    // Follow-up suggestions present
    assert.ok(placement.followUpSuggestions && placement.followUpSuggestions.length >= 1);
    assert.ok(placement.followUpSuggestions.some(f => f.title.includes('Pitla-Bhakri')));
  });

  it('should reject insertion into overcrowded Day 2 and provide 2-3 concrete options (without silent moving)', async () => {
    const sinhagadCard = {
      id: 'place-sinhagad',
      name: 'Sinhagad Fort Mountain Fortress',
      adminArea: 'Pune',
      coordinates: { lat: 18.3664, lng: 73.7558 },
      distanceFromCenterKm: 20.3,
      category: 'adventure',
      description: 'Sahyadri mountain fortress',
      sourceCount: 2,
      sources: ['curated', 'osm'],
      verified: true,
      confidence: 1.0,
      estimatedDuration: '4 hours',
      entryFee: 50
    };

    // Day 2 already has 9+ hours of activities; adding Sinhagad (~5-6h block) overflows capacity
    const placement = evaluateAndPlaceSpot(basePuneItinerary, sinhagadCard, 2, 'morning');
    assert.equal(placement.fits, false, 'Must NOT fit overcrowded day');
    assert.ok(placement.reasons.length > 0);
    assert.ok(placement.options && placement.options.length >= 2, 'Must provide 2-3 concrete alternative options');

    // Options must include deltaKm, deltaTime, deltaCost
    placement.options.forEach(opt => {
      assert.ok(opt.title.length > 0);
      assert.ok(typeof opt.deltaKm === 'number');
      assert.ok(typeof opt.deltaTimeMinutes === 'number');
      assert.ok(typeof opt.deltaCostINR === 'number');
    });

    // Check locking integrity: locked stop must not be replaced in options
    const replaceOpt = placement.options.find(o => o.actionType === 'replace_stop');
    if (replaceOpt) {
      assert.notEqual(replaceOpt.replacedStopId, 'stop-locked', 'Locked stop must NEVER be replaced');
    }
  });
});

describe('Part 1.4 - Draft -> Finalize Flow & Undo (Non-destructive Customization)', () => {
  it('should create a non-destructive DRAFT without mutating current trip until finalized', async () => {
    const tripId = `test-trip-${Date.now()}`;
    const initialItin: Itinerary = {
      id: tripId,
      title: 'Initial Pune Trip',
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
          theme: 'Day 1 Core',
          description: 'Exploring central Pune',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 4000,
          activities: [
            {
              id: 'shaniwar-wada',
              title: 'Shaniwar Wada',
              description: 'Peshwa fort',
              locationName: 'Shaniwar Wada',
              coordinates: { lat: 18.5196, lng: 73.8553 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              timeSlot: 'morning'
            }
          ],
          mealRecommendations: {}
        }
      ]
    };

    // Save initial trip
    tripsStore.saveTrip(initialItin);

    // 1. Customize creates DRAFT
    const customRes = await customizeTrip(tripId, {
      instruction: 'add Sinhagad Fort on day 1 afternoon',
      itinerary: initialItin
    });

    assert.ok(customRes.draftId, 'Must return draftId');
    assert.equal(customRes.fits, true);

    // Verify current trip in store is UNCHANGED (non-destructive)
    const tripRecord = tripsStore.getTrip(tripId)!;
    assert.equal(
      tripRecord.current.days[0].activities.length,
      1,
      'Current trip must remain unchanged before finalize'
    );

    // 2. Finalize commits the draft
    const finalRes = tripsStore.finalizeDraft(tripId, customRes.draftId);
    assert.equal(finalRes.success, true);
    assert.ok(finalRes.versionId);

    // Now current trip has 2 activities
    const updatedTrip = tripsStore.getTrip(tripId)!;
    assert.equal(updatedTrip.current.days[0].activities.length, 2);
    assert.ok(updatedTrip.current.days[0].activities[1].locationName.includes('Sinhagad Fort'));

    // 3. Undo reverts the trip to initial version
    const undoRes = tripsStore.undoTrip(tripId);
    assert.equal(undoRes.success, true);
    const revertedTrip = tripsStore.getTrip(tripId)!;
    assert.equal(revertedTrip.current.days[0].activities.length, 1);
  });

  it('should discard draft without modifying trip', async () => {
    const tripId = `test-discard-${Date.now()}`;
    const initialItin: Itinerary = {
      id: tripId,
      title: 'Discard Test Trip',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-01',
      totalDays: 1,
      travellersCount: 1,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 5000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: { transport: 1000, accommodation: 2000, food: 1000, activities: 500, shopping: 250, emergencyBuffer: 250 },
      days: [
        {
          dayNumber: 1,
          theme: 'Single Day',
          description: 'Single day',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 2000,
          activities: [],
          mealRecommendations: {}
        }
      ]
    };

    tripsStore.saveTrip(initialItin);

    const customRes = await customizeTrip(tripId, {
      instruction: 'add Shaniwar Wada',
      itinerary: initialItin
    });

    assert.ok(customRes.draftId);
    const discarded = tripsStore.discardDraft(tripId, customRes.draftId);
    assert.equal(discarded, true);

    const draftAfterDiscard = tripsStore.getDraft(tripId, customRes.draftId);
    assert.equal(draftAfterDiscard, undefined, 'Draft must be cleared after discard');
  });
});
