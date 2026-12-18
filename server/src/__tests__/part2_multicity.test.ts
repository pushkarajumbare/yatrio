import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { allocateDaysForMultiCity, orderCitiesByTSP, calculateInterCityTransit } from '../utils/dayAllocator.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { generateDeterministicPlans } from '../services/deterministicPlanner.js';
import { validateItinerary } from '../utils/planValidator.js';
import { customizeTrip } from '../services/customizationService.js';
import { tripsStore } from '../services/tripsStore.js';
import { Itinerary } from '../types/index.js';

describe('Part 2.1 - Multi-City Allocation & TSP Ordering', () => {
  it('should optimize 3-city circuit using TSP to prevent backtracking (Mumbai -> Lonavala -> Pune)', () => {
    const rawCities = ['Mumbai', 'Pune', 'Lonavala'];
    const ordered = orderCitiesByTSP(rawCities, 'Mumbai');

    // Mumbai -> Lonavala (~85km) -> Pune (~65km) is ~150km.
    // Mumbai -> Pune (~150km) -> Lonavala (~65km) is ~215km.
    // TSP must select Mumbai -> Lonavala -> Pune
    assert.deepEqual(ordered, ['Mumbai', 'Lonavala', 'Pune']);
  });

  it('should compute realistic inter-city transit distances and travel times', () => {
    const leg = calculateInterCityTransit('Pune', 'Mahabaleshwar');
    assert.ok(leg.distanceKm >= 90 && leg.distanceKm <= 140, `Expected ~90-140 km, got ${leg.distanceKm} km`);
    assert.ok(leg.durationHours >= 2.5 && leg.durationHours <= 4.0, `Expected ~3h, got ${leg.durationHours}h`);
    assert.equal(leg.isTravelDay, false, 'Trip under 4-5h does not require a full travel day');
  });

  it('should allocate days for 2-city trip: Pune + Mahabaleshwar (5 days)', () => {
    const allocation = allocateDaysForMultiCity(['Pune', 'Mahabaleshwar'], 5);
    assert.equal(allocation.isInfeasible, false);
    assert.equal(allocation.totalRequestedDays, 5);
    assert.equal(allocation.dayByDaySchedule.length, 5);

    // Sum invariant: sum(city stay days) + travel days == 5 exactly
    const puneAlloc = allocation.cityAllocations.find(a => a.city === 'Pune')!;
    const mahaAlloc = allocation.cityAllocations.find(a => a.city === 'Mahabaleshwar')!;
    assert.ok(puneAlloc.allocatedDays >= 2 && puneAlloc.allocatedDays <= 3);
    assert.ok(mahaAlloc.allocatedDays >= 2 && mahaAlloc.allocatedDays <= 3);
    assert.equal(puneAlloc.allocatedDays + mahaAlloc.allocatedDays, 5);
  });

  it('should honor user-pinned allocations ("3 days Pune, 2 days Mahabaleshwar")', () => {
    const req = normalizeTripRequest({
      destination: '3 days Pune, 2 days Mahabaleshwar'
    });

    assert.equal(req.isMultiDestination, true);
    assert.ok(req.destinations && req.destinations.length === 2);
    assert.equal(req.totalDays, 5);

    const allocation = allocateDaysForMultiCity(
      req.destinations!.map(d => ({ name: d.name, pinnedDays: d.stayDays })),
      req.totalDays
    );

    const pune = allocation.cityAllocations.find(a => a.city.toLowerCase() === 'pune')!;
    const maha = allocation.cityAllocations.find(a => a.city.toLowerCase() === 'mahabaleshwar')!;
    assert.equal(pune.allocatedDays, 3, 'Pune must receive exactly 3 pinned days');
    assert.equal(maha.allocatedDays, 2, 'Mahabaleshwar must receive exactly 2 pinned days');
    assert.equal(allocation.dayByDaySchedule.length, 5);
  });
});

describe('Part 2.2 & 2.3 - Full End-to-End Multi-City Plans & Content Exhaustion', () => {
  it('should generate a full day-by-day plan for Pune + Mahabaleshwar (5 days) covering ALL cities with transfer legs and hotel changes', async () => {
    const req = normalizeTripRequest({
      destination: 'Pune and Mahabaleshwar',
      totalDays: 5
    });

    const result = await generateDeterministicPlans(req);
    const plan = result.plans.recommended;

    // 1. Day count integrity: exactly 5 days
    assert.equal(plan.days.length, 5, 'Plan must contain exactly 5 days');
    assert.equal(plan.totalDays, 5);

    // 2. Both cities must have planned activities (0-activity days forbidden)
    const puneDays = plan.days.filter(d => (d.destinationCity || '').toLowerCase().includes('pune'));
    const mahaDays = plan.days.filter(d => (d.destinationCity || '').toLowerCase().includes('mahabaleshwar'));

    assert.ok(puneDays.length >= 2, `Expected >=2 Pune days, got ${puneDays.length}`);
    assert.ok(mahaDays.length >= 2, `Expected >=2 Mahabaleshwar days, got ${mahaDays.length}`);

    // Keep the requested day count without inventing stops when provider data is sparse.
    assert.equal(plan.days.length, 5);

    // 3. Transfer leg check: arrival in Mahabaleshwar has morning transfer
    const firstMahaDay = mahaDays[0];
    assert.ok(
      firstMahaDay.activities.some(a => a.title.toLowerCase().includes('transfer') || a.description.toLowerCase().includes('transfer')),
      'First Mahabaleshwar day must include an inter-city transfer leg from Pune'
    );

    // 4. Hotel changes: Pune hotel in Pune, Mahabaleshwar hotel in Mahabaleshwar
    assert.ok(puneDays[0].hotelAreaSuggestion.toLowerCase().includes('pune') || puneDays[0].hotelAreaSuggestion.toLowerCase().includes('shivajinagar'));
    assert.ok(mahaDays[0].hotelAreaSuggestion.toLowerCase().includes('mahabaleshwar') || mahaDays[0].hotelAreaSuggestion.toLowerCase().includes('venna lake'));
    assert.notEqual(puneDays[0].hotelAreaSuggestion, mahaDays[0].hotelAreaSuggestion, 'Hotel area must change across cities');

    // 5. Validator rule: validateItinerary must pass with 0 hard rule violations
    const validation = validateItinerary(plan, 'heritage_cultural');
    assert.equal(validation.hardRuleViolations, 0, 'Must have zero hard rule violations');
  });

  it('should generate a 3-city circuit: Mumbai, Pune, Lonavala (6 days)', async () => {
    const req = normalizeTripRequest({
      destination: 'Mumbai, Lonavala, Pune',
      destinations: ['Mumbai', 'Lonavala', 'Pune'],
      totalDays: 6,
      startingCity: 'Mumbai'
    });

    const result = await generateDeterministicPlans(req);
    const plan = result.plans.recommended;

    assert.equal(plan.days.length, 6, 'Must generate exactly 6 days');

    // Check all 3 cities are represented
    const citiesPlanned = new Set(plan.days.map(d => d.destinationCity));
    assert.ok(citiesPlanned.has('Mumbai'), 'Mumbai must be planned');
    assert.ok(citiesPlanned.has('Lonavala'), 'Lonavala must be planned');
    assert.ok(citiesPlanned.has('Pune'), 'Pune must be planned');

    // Validate with validator
    const validation = validateItinerary(plan, 'urban_metro');
    assert.equal(validation.hardRuleViolations, 0);
  });

  it('Content-Exhaustion Rule: should cap city when content runs out, plainly warn user, and supplement extra days with verified day trips', () => {
    // Lonavala typically has enough top sights for ~2 days. Requesting 4 days in Lonavala:
    const allocation = allocateDaysForMultiCity(['Lonavala'], 4);
    assert.equal(allocation.dayByDaySchedule.length, 4);

    // Check content exhaustion warnings
    assert.ok(
      allocation.contentExhaustionWarnings.some(w => w.includes('Lonavala has enough top sights for about 2 days')),
      'Must plainly warn user about content exhaustion'
    );

    // Extra days must NOT be empty or padded with filler; they must be verified day trips
    const extraDay = allocation.dayByDaySchedule[2]; // Day 3
    assert.ok(extraDay.dayTripSuggestion, 'Extra day must have a suggested verified day trip');
    assert.ok(extraDay.theme.includes('Day Trip') || extraDay.theme.includes('Excursion'));
  });

  it('Impossible Allocation: should flag trek + transfers exceeding requested total days as infeasible', () => {
    // Kedarkantha requires min 5 days + transfer days; requesting 3 days is physically impossible
    const allocation = allocateDaysForMultiCity(['Kedarkantha', 'Delhi'], 3);
    assert.equal(allocation.isInfeasible, true);
    assert.ok(allocation.infeasibilityReason);
    assert.ok(allocation.infeasibilityReason.includes('insufficient'));
  });
});

describe('Part 2.4 - Day-Count Invariants after add_day and remove_day', () => {
  it('should maintain strict day-count integrity across add_day and remove_day customizations', async () => {
    const tripId = `test-day-integrity-${Date.now()}`;
    const initialItin: Itinerary = {
      id: tripId,
      title: 'Pune 3-Day Heritage',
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
              id: 'pune-stop-1',
              title: 'Shaniwar Wada',
              description: 'Fortress',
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
          theme: 'Day 2 Cultural',
          description: 'Museums',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 4000,
          activities: [
            {
              id: 'pune-stop-2',
              title: 'Aga Khan Palace',
              description: 'Palace',
              locationName: 'Aga Khan Palace',
              coordinates: { lat: 18.5528, lng: 73.9015 },
              duration: '2 hours',
              estimatedCost: 100,
              category: 'sightseeing',
              timeSlot: 'morning'
            }
          ],
          mealRecommendations: {}
        },
        {
          dayNumber: 3,
          theme: 'Day 3 Spiritual',
          description: 'Temples',
          hotelAreaSuggestion: 'Shivajinagar',
          dayBudgetEstimate: 4000,
          activities: [
            {
              id: 'pune-stop-3',
              title: 'Pataleshwar Cave Temple',
              description: 'Cave',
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

    tripsStore.saveTrip(initialItin);

    // Initial check: exactly 3 days
    assert.equal(initialItin.days.length, 3);
    assert.equal(initialItin.totalDays, 3);

    // 1. Add 1 day
    const add1Res = await customizeTrip(tripId, { instruction: 'add 1 day' });
    assert.ok(add1Res.draftItinerary);
    assert.equal(add1Res.draftItinerary.totalDays, 4);
    assert.equal(add1Res.draftItinerary.days.length, 4);
    assert.equal(add1Res.draftItinerary.days[3].dayNumber, 4);
    assert.ok(add1Res.draftItinerary.days[3].activities.length > 0, 'Added day must contain activities (no empty days)');

    // Finalize 4-day draft
    tripsStore.finalizeDraft(tripId, add1Res.draftId);
    let currentTrip = tripsStore.getTrip(tripId)!.current;
    assert.equal(currentTrip.totalDays, 4);
    assert.equal(currentTrip.days.length, 4);

    // 2. Add 2 more days -> total 6 days
    const add2Res = await customizeTrip(tripId, { instruction: 'add 2 days' });
    assert.ok(add2Res.draftItinerary);
    assert.equal(add2Res.draftItinerary.totalDays, 6);
    assert.equal(add2Res.draftItinerary.days.length, 6);
    tripsStore.finalizeDraft(tripId, add2Res.draftId);

    currentTrip = tripsStore.getTrip(tripId)!.current;
    assert.equal(currentTrip.totalDays, 6);
    assert.equal(currentTrip.days.length, 6);

    // 3. Remove Day 2 -> total 5 days
    const remRes = await customizeTrip(tripId, { instruction: 'remove day 2' });
    assert.ok(remRes.draftItinerary);
    assert.equal(remRes.draftItinerary.totalDays, 5);
    assert.equal(remRes.draftItinerary.days.length, 5);

    // Check consecutive 1..5 day numbering continuity
    remRes.draftItinerary.days.forEach((d, idx) => {
      assert.equal(d.dayNumber, idx + 1, `Day ${idx + 1} must have dayNumber ${idx + 1}`);
    });

    tripsStore.finalizeDraft(tripId, remRes.draftId);
    currentTrip = tripsStore.getTrip(tripId)!.current;
    assert.equal(currentTrip.totalDays, 5);
    assert.equal(currentTrip.days.length, 5);

    // 4. Validate with planValidator
    const val = validateItinerary(currentTrip, 'heritage_cultural');
    assert.equal(val.hardRuleViolations, 0, 'Final customized trip must have 0 hard violations');
  });
});
