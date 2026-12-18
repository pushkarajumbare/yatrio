import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { classifyNonTouristEntity } from '../services/planner/touristRelevanceClassifier.js';
import { resolveAndDeduplicatePois } from '../utils/entityResolver.js';
import { detectMacroRegionContext } from '../services/planner/earthDiscoveryService.js';
import { scheduleVerifiedPoisIntoDays } from '../services/planner/deterministicScheduler.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { calculateTripBudget } from '../utils/costModel.js';
import { parseTripCommands } from '../utils/commandParser.js';
import { runAgentConversation } from '../services/agent/agentLoop.js';
import { tripsStore } from '../services/tripsStore.js';
import { Itinerary, Poi } from '../types/index.js';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

describe('Madhya Pradesh Planning, Deduplication, Budget & Chatbot Direct Control', () => {
  beforeEach(() => {
    tripsStore.clearAll();
  });

  it('rejects airports, unnamed fort walls, and bare ordinary settlements while retaining genuine MP landmarks', () => {
    assert.equal(
      classifyNonTouristEntity('Raja Bhoj Airport', 'airport', 'International airport serving Bhopal').excluded,
      true
    );
    assert.equal(
      classifyNonTouristEntity('Fort Wall', 'historic', 'Perimeter stone wall segment').excluded,
      true
    );
    assert.equal(
      classifyNonTouristEntity('Narsinghgarh, Madhya Pradesh', 'place', 'Municipality and census town in Rajgarh district').excluded,
      true
    );
    assert.equal(
      classifyNonTouristEntity('Parason, Bhopal', 'village', 'Settlement in Bhopal district').excluded,
      true
    );
    assert.equal(
      classifyNonTouristEntity('Tiware dam failure', 'incident', '2019 reservoir dam breach in Ratnagiri district').excluded,
      true
    );
    assert.equal(
      classifyNonTouristEntity('Devi Ahilya Vishwavidyalaya', 'education', 'State university campus in Indore').excluded,
      true
    );
    assert.equal(
      classifyNonTouristEntity('Ancient Site', 'historic', 'Archaeological remains').excluded,
      true
    );

    assert.equal(
      classifyNonTouristEntity('Remember Bhopal Museum', 'museum', 'Memorial museum documenting the 1984 tragedy in Bhopal').excluded,
      false
    );
    assert.equal(
      classifyNonTouristEntity('Sanchi Stupa', 'heritage', 'UNESCO World Heritage Buddhist monument complex').excluded,
      false
    );
    assert.equal(
      classifyNonTouristEntity('Bhojtal', 'lake', 'Scenic historic upper lake of Bhopal with Boat Club').excluded,
      false
    );
  });

  it('merges diacritic variants (Halali Reservoir vs Halāli Reservoir) during deduplication', () => {
    const now = new Date().toISOString();
    const pool: Poi[] = [
      {
        id: 'osm-halali',
        name: 'Halali Reservoir',
        category: 'lake',
        coordinates: { lat: 23.5131, lng: 77.5234 },
        description: 'Scenic reservoir near Bhopal and Raisen.',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        score: 82,
        provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now },
      },
      {
        id: 'wiki-halali',
        name: 'Halāli Reservoir',
        category: 'lake',
        coordinates: { lat: 23.5142, lng: 77.5245 },
        description: 'Dam reservoir popular for weekend birding and nature views.',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        score: 86,
        provenance: { source: 'wikipedia', verified: true, confidence: 0.94, retrievedAt: now },
      },
    ];

    const deduped = resolveAndDeduplicatePois(pool, {
      centerLat: 23.47,
      centerLng: 77.94,
      destinationName: 'Madhya Pradesh',
      maxRadiusM: 450000,
    });
    assert.equal(deduped.length, 1);
  });

  it('detects Madhya Pradesh as a broad macro-region with multiple hubs', async () => {
    const ctx = await detectMacroRegionContext({
      destination: 'Madhya Pradesh',
      coordinates: { lat: 23.4733, lng: 77.9479 },
    });
    assert.ok(ctx, 'Expected macro-region context for Madhya Pradesh');
    assert.equal(ctx!.isBroadRegion, true);
    assert.ok(ctx!.effectiveRadiusKm >= 300, `Expected macro radius >= 300km, got ${ctx!.effectiveRadiusKm}`);
    assert.ok(ctx!.subHubs.length >= 6, `Expected >=6 hubs, got ${ctx!.subHubs.length}`);
  });

  it('clusters 4-day and 7-day Madhya Pradesh itineraries geographically with localized stays and realistic routes', async () => {
    const now = new Date().toISOString();
    const mpPool: Poi[] = [
      { id: 'b1', name: 'Bhojtal Upper Lake', category: 'lake', city: 'Bhopal', coordinates: { lat: 23.2537, lng: 77.3389 }, description: 'Historic sprawling lake of Bhopal', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 92, provenance: { source: 'wikipedia', verified: true, confidence: 0.95, retrievedAt: now } },
      { id: 'b2', name: 'Tribal Museum Bhopal', category: 'museum', city: 'Bhopal', coordinates: { lat: 23.2356, lng: 77.3821 }, description: 'Celebrated indigenous art and cultural museum', estimatedDurationMinutes: 105, entryFeeINR: 20, score: 95, provenance: { source: 'wikipedia', verified: true, confidence: 0.95, retrievedAt: now } },
      { id: 'b3', name: 'Remember Bhopal Museum', category: 'museum', city: 'Bhopal', coordinates: { lat: 23.2921, lng: 77.4125 }, description: 'Community heritage museum in Bhopal', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 87, provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now } },
      { id: 'b4', name: 'State Museum Bhopal', category: 'museum', city: 'Bhopal', coordinates: { lat: 23.2392, lng: 77.3863 }, description: 'Archaeology and sculptural gallery of Madhya Pradesh', estimatedDurationMinutes: 90, entryFeeINR: 20, score: 89, provenance: { source: 'wikipedia', verified: true, confidence: 0.92, retrievedAt: now } },
      { id: 's1', name: 'Sanchi Stupa', category: 'heritage', city: 'Sanchi', coordinates: { lat: 23.4793, lng: 77.7397 }, description: 'UNESCO Buddhist monument complex from the Mauryan period', estimatedDurationMinutes: 150, entryFeeINR: 40, score: 98, provenance: { source: 'wikipedia', verified: true, confidence: 0.98, retrievedAt: now } },
      { id: 's2', name: 'Udayagiri Caves', category: 'heritage', city: 'Sanchi', coordinates: { lat: 23.5372, lng: 77.7726 }, description: 'Gupta-era rock-cut caves near Vidisha', estimatedDurationMinutes: 90, entryFeeINR: 25, score: 90, provenance: { source: 'wikipedia', verified: true, confidence: 0.94, retrievedAt: now } },
      { id: 's3', name: 'Raisen Fort', category: 'fort', city: 'Raisen', coordinates: { lat: 23.3324, lng: 77.7867 }, description: 'Hilltop sandstone fort with palaces and temples', estimatedDurationMinutes: 120, entryFeeINR: 0, score: 88, provenance: { source: 'wikipedia', verified: true, confidence: 0.92, retrievedAt: now } },
      { id: 'k1', name: 'Khajuraho Group of Monuments', category: 'heritage', city: 'Khajuraho', coordinates: { lat: 24.8529, lng: 79.9199 }, description: 'UNESCO sandstone temples with intricate carvings', estimatedDurationMinutes: 180, entryFeeINR: 40, score: 99, provenance: { source: 'wikipedia', verified: true, confidence: 0.98, retrievedAt: now } },
      { id: 'k2', name: 'Kandariya Mahadeva Temple', category: 'temple', city: 'Khajuraho', coordinates: { lat: 24.8531, lng: 79.9194 }, description: 'Largest and most ornate western-group temple in Khajuraho', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 96, provenance: { source: 'wikipedia', verified: true, confidence: 0.96, retrievedAt: now } },
      { id: 'k3', name: 'Raneh Falls', category: 'waterfall', city: 'Khajuraho', coordinates: { lat: 24.8722, lng: 80.0645 }, description: 'Crystalline canyon and seasonal Ken River falls', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 91, provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now } },
      { id: 'o1', name: 'Orchha Fort Complex', category: 'fort', city: 'Orchha', coordinates: { lat: 25.3519, lng: 78.6408 }, description: 'Bundela dynasty island fort with Jahangir Mahal', estimatedDurationMinutes: 150, entryFeeINR: 0, score: 95, provenance: { source: 'wikipedia', verified: true, confidence: 0.96, retrievedAt: now } },
      { id: 'o2', name: 'Chaturbhuj Temple Orchha', category: 'temple', city: 'Orchha', coordinates: { lat: 25.3502, lng: 78.6401 }, description: 'Towering spire temple in Orchha', estimatedDurationMinutes: 75, entryFeeINR: 0, score: 91, provenance: { source: 'wikipedia', verified: true, confidence: 0.94, retrievedAt: now } },
      { id: 'g1', name: 'Gwalior Fort', category: 'fort', city: 'Gwalior', coordinates: { lat: 26.2313, lng: 78.1695 }, description: 'Hilltop sandstone fortress overlooking Gwalior', estimatedDurationMinutes: 165, entryFeeINR: 0, score: 97, provenance: { source: 'wikipedia', verified: true, confidence: 0.97, retrievedAt: now } },
      { id: 'g2', name: 'Jai Vilas Palace Museum', category: 'palace', city: 'Gwalior', coordinates: { lat: 26.2055, lng: 78.1743 }, description: '19th-century European-style Scindia palace', estimatedDurationMinutes: 120, entryFeeINR: 0, score: 92, provenance: { source: 'wikipedia', verified: true, confidence: 0.95, retrievedAt: now } },
    ];

    const destMeta = {
      canonicalName: 'Madhya Pradesh',
      country: 'India',
      countryCode: 'IN',
      adminArea: 'Madhya Pradesh',
      coordinates: { lat: 23.4733, lng: 77.9479 },
      archetype: 'heritage_cultural' as const,
      currency: { currency: 'INR', symbol: '₹' },
      isRegionalArea: true,
      source: 'test',
    };

    const req4 = normalizeTripRequest({
      destination: 'Madhya Pradesh',
      startDate: '2026-12-20',
      totalDays: 4,
      travellersCount: 2,
      travelStyle: 'Heritage & Cultural',
    });

    const plan4 = await scheduleVerifiedPoisIntoDays(req4, mpPool, destMeta as any, 'recommended');
    assert.equal(plan4.days.length, 4);

    for (const day of plan4.days) {
      assert.ok(
        !/^madhya pradesh(\s*\(|$)/i.test((day.hotelAreaSuggestion || '').trim()),
        `Day ${day.dayNumber} stay area must be a localized hub, got "${day.hotelAreaSuggestion}"`
      );
      for (const act of day.activities) {
        assert.ok(
          !/depart\s+madhya pradesh/i.test(act.tips || ''),
          `Tips must not generate "Depart Madhya Pradesh...", got "${act.tips}"`
        );
      }
      for (let i = 1; i < day.activities.length; i++) {
        const a = day.activities[i - 1].coordinates;
        const b = day.activities[i].coordinates;
        const gapKm = haversineKm(a.lat, a.lng, b.lat, b.lng);
        assert.ok(
          gapKm <= 95,
          `Day ${day.dayNumber} intra-day jump too large (${gapKm.toFixed(1)}km) between ${day.activities[i - 1].title} and ${day.activities[i].title}`
        );
      }
    }

    const req7 = normalizeTripRequest({
      destination: 'Madhya Pradesh',
      startDate: '2026-12-20',
      totalDays: 7,
      travellersCount: 2,
      travelStyle: 'Heritage & Cultural',
    });
    const plan7 = await scheduleVerifiedPoisIntoDays(req7, mpPool, destMeta as any, 'recommended');
    assert.equal(plan7.days.length, 7);
    const hubs7 = new Set(plan7.days.map((d) => (d.hotelAreaSuggestion || '').split(' ')[0]));
    assert.ok(hubs7.size >= 2, `Expected 7-day MP circuit to span >=2 distinct regional hubs, got ${Array.from(hubs7).join(', ')}`);
  });

  it('distinguishes unknown entry fees from confirmed free entries in budget calculation', () => {
    const budgetRes = calculateTripBudget({
      archetype: 'heritage_cultural',
      totalDays: 2,
      travellersCount: 2,
      budgetTier: 'moderate',
      currency: 'INR',
      days: [
        {
          dayNumber: 1,
          date: '2026-12-20',
          theme: 'Heritage',
          description: 'Day 1',
          hotelAreaSuggestion: 'Bhopal Lakefront',
          mealRecommendations: { breakfast: 'B', lunch: 'L', dinner: 'D' },
          dayBudgetEstimate: 4000,
          activities: [
            {
              id: 'a1',
              title: 'Remember Bhopal Museum',
              description: 'Museum',
              locationName: 'Bhopal',
              timeSlot: 'morning',
              coordinates: { lat: 23.29, lng: 77.41 },
              duration: '1.5 hours',
              estimatedCost: undefined as unknown as number,
              category: 'cultural',
              verified: true,
              status: 'pending',
            },
            {
              id: 'a2',
              title: 'Bhojtal',
              description: 'Public lake promenade',
              locationName: 'Bhopal',
              timeSlot: 'evening',
              coordinates: { lat: 23.25, lng: 77.34 },
              duration: '1 hour',
              estimatedCost: 0,
              category: 'relaxation',
              verified: true,
              status: 'pending',
            },
          ],
        },
      ],
    });

    assert.match(budgetRes.rateBasis, /unverified|free/i);
  });

  it('parses direct optimization, crowding, nearby category and relative tomorrow commands', () => {
    const crowd = parseTripCommands('make Day 2 less crowded');
    assert.ok(crowd.commands.some((c) => c.action === 'reduce_crowding' && c.day === 2));

    const nearby = parseTripCommands('add nearby spiritual spots to Day 1');
    assert.ok(nearby.commands.some((c) => c.action === 'add_nearby_category' && c.day === 1));

    const opt = parseTripCommands('reduce unnecessary travel and keep all historical attractions together');
    assert.ok(opt.commands.some((c) => c.action === 'optimize_routes'));

    const tomorrow = parseTripCommands('add Sanchi Stupa tomorrow', 2);
    assert.ok(tomorrow.commands.some((c) => c.action === 'add_place' && c.day === 2));
  });

  it('executes direct chatbot edits, undo, and redo cleanly when autoApplyDirect is enabled', async () => {
    const itinerary: Itinerary = {
      id: 'trip-mp-chat-undo',
      title: 'Bhopal & Sanchi Plan',
      startingCity: 'Indore',
      destination: 'Madhya Pradesh',
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      totalDays: 2,
      travellersCount: 2,
      travelStyle: 'Heritage & Cultural',
      pace: 'balanced',
      estimatedTotalBudget: 12000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: true,
      packingList: [],
      budgetBreakdown: { transport: 3000, accommodation: 4000, food: 3000, activities: 1000, shopping: 500, emergencyBuffer: 500 },
      days: [
        {
          dayNumber: 1,
          date: '2026-12-20',
          theme: 'Bhopal Heritage & Lakes',
          description: 'Lakes and museums',
          hotelAreaSuggestion: 'Bhopal (Central / Lakefront)',
          mealRecommendations: { breakfast: 'Poha', lunch: 'Bhopal Thali', dinner: 'Lakeview' },
          dayBudgetEstimate: 5000,
          activities: [
            {
              id: 'stop-airport',
              title: 'Raja Bhoj Airport',
              description: 'Airport',
              locationName: 'Bhopal',
              timeSlot: 'morning',
              coordinates: { lat: 23.2875, lng: 77.3374 },
              duration: '1 hour',
              estimatedCost: 0,
              category: 'transit',
              verified: false,
              status: 'pending',
            },
            {
              id: 'stop-bhojtal',
              title: 'Bhojtal',
              description: 'Upper Lake promenade',
              locationName: 'Bhopal',
              timeSlot: 'afternoon',
              coordinates: { lat: 23.2537, lng: 77.3389 },
              duration: '1.5 hours',
              estimatedCost: 0,
              category: 'sightseeing',
              verified: true,
              status: 'pending',
            },
          ],
        },
        {
          dayNumber: 2,
          date: '2026-12-21',
          theme: 'Sanchi Buddhist Monuments',
          description: 'Day 2 Heritage',
          hotelAreaSuggestion: 'Sanchi',
          mealRecommendations: { breakfast: 'B', lunch: 'L', dinner: 'D' },
          dayBudgetEstimate: 5000,
          activities: [
            {
              id: 'stop-sanchi',
              title: 'Sanchi Stupa',
              description: 'Great Stupa at Sanchi',
              locationName: 'Sanchi',
              timeSlot: 'morning',
              coordinates: { lat: 23.4793, lng: 77.7397 },
              duration: '2.5 hours',
              estimatedCost: 40,
              category: 'cultural',
              verified: true,
              status: 'pending',
            },
          ],
        },
      ],
    };
    tripsStore.saveTrip(itinerary);

    const removeRes = await runAgentConversation({
      tripId: itinerary.id,
      message: 'remove airport from my itinerary',
      tripContext: { activeDayNumber: 1, autoApplyDirect: true },
    });
    assert.ok(removeRes.updatedItinerary, 'Direct edit should immediately return updatedItinerary');
    assert.equal(removeRes.updatedItinerary!.days[0].activities.length, 1);
    assert.equal(removeRes.updatedItinerary!.days[0].activities[0].title, 'Bhojtal');

    const undoRes = await runAgentConversation({
      tripId: itinerary.id,
      message: 'undo',
      tripContext: { activeDayNumber: 1, autoApplyDirect: true },
    });
    assert.ok(undoRes.updatedItinerary);
    assert.equal(undoRes.updatedItinerary!.days[0].activities.length, 2);

    const redoRes = await runAgentConversation({
      tripId: itinerary.id,
      message: 'redo',
      tripContext: { activeDayNumber: 1, autoApplyDirect: true },
    });
    assert.ok(redoRes.updatedItinerary);
    assert.equal(redoRes.updatedItinerary!.days[0].activities.length, 1);
    assert.equal(redoRes.updatedItinerary!.days[0].activities[0].title, 'Bhojtal');
  });

  it('backfills missing POI ids cleanly when many preselected POIs lack explicit ids', async () => {
    const req = normalizeTripRequest({
      destination: 'Alibag',
      startDate: '2026-12-20',
      totalDays: 3,
      travellersCount: 2,
      selectedAttractions: ['Alibag Beach', 'Kolaba Fort', 'Varsoli Beach', 'Nagaon Beach', 'Korlai Fort', 'Kashid Beach', 'Revdanda Fort', 'Kihim Beach', 'Kankeshwar Temple'],
    });
    const noIdPois = [
      { name: 'Alibag Beach', category: 'beach', coordinates: { lat: 18.6448, lng: 72.8691 }, description: 'Sandy coast', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 92, provenance: { source: 'osm' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Kolaba Fort', category: 'fort', coordinates: { lat: 18.6341, lng: 72.8642 }, description: 'Sea fort', estimatedDurationMinutes: 105, entryFeeINR: 0, score: 95, provenance: { source: 'wikipedia' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Varsoli Beach', category: 'beach', coordinates: { lat: 18.6654, lng: 72.8641 }, description: 'Quiet shoreline', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 86, provenance: { source: 'osm' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Nagaon Beach', category: 'beach', coordinates: { lat: 18.6001, lng: 72.8998 }, description: 'Konkan beach', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 90, provenance: { source: 'osm' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Korlai Fort', category: 'fort', coordinates: { lat: 18.5322, lng: 72.9114 }, description: 'Portuguese sea fort', estimatedDurationMinutes: 105, entryFeeINR: 0, score: 90, provenance: { source: 'wikipedia' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Kashid Beach', category: 'beach', coordinates: { lat: 18.4368, lng: 72.9056 }, description: 'White-sand bay', estimatedDurationMinutes: 105, entryFeeINR: 0, score: 93, provenance: { source: 'osm' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Revdanda Fort', category: 'fort', coordinates: { lat: 18.5458, lng: 72.9279 }, description: 'Coastal fort', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 88, provenance: { source: 'wikipedia' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Kihim Beach', category: 'beach', coordinates: { lat: 18.7254, lng: 72.8647 }, description: 'Pine-lined shore', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 88, provenance: { source: 'osm' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
      { name: 'Kankeshwar Temple', category: 'temple', coordinates: { lat: 18.7512, lng: 72.9125 }, description: 'Hill shrine', estimatedDurationMinutes: 120, entryFeeINR: 0, score: 91, provenance: { source: 'osm' as const, verified: true, confidence: 0.9, retrievedAt: '' } },
    ] as any as Poi[];

    const res = await scheduleVerifiedPoisIntoDays(
      req,
      noIdPois,
      { canonicalName: 'Alibag', country: 'India', countryCode: 'IN', coordinates: { lat: 18.6414, lng: 72.8722 }, archetype: 'coastal_beach', currency: { currency: 'INR', symbol: '₹' }, source: 'test' } as any,
      'recommended'
    );
    assert.equal(res.days.length, 3);
    const totalSched = res.days.reduce((sum, d) => sum + d.activities.length, 0);
    assert.ok(totalSched >= 8, `Expected >=8 scheduled stops across 3 days even without explicit POI ids, got ${totalSched}`);
    assert.ok(res.days.every((d) => d.activities.length >= 2), 'Every Alibag day should contain >=2 stops');
  });

  it('merges Yashwant Sagar vs Yeshwant Sāgar and Raisen Fort vs Raisin despite 1-1.5km centroid offsets', () => {
    const now = new Date().toISOString();
    const pool: Poi[] = [
      {
        id: 'osm-yashwant',
        name: 'Yashwant Sagar',
        category: 'lake',
        coordinates: { lat: 22.796, lng: 75.676 },
        description: 'Bird sanctuary reservoir west of Indore.',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        score: 84,
        provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now },
      },
      {
        id: 'wiki-yeshwant',
        name: 'Yeshwant Sāgar',
        category: 'lake',
        coordinates: { lat: 22.805, lng: 75.676 },
        description: 'Important Bird Area reservoir near Indore.',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        score: 87,
        provenance: { source: 'wikipedia', verified: true, confidence: 0.94, retrievedAt: now },
      },
      {
        id: 'osm-raisen',
        name: 'Raisen Fort',
        category: 'fort',
        coordinates: { lat: 23.332, lng: 77.787 },
        description: 'Hilltop sandstone fortress overlooking Raisen.',
        estimatedDurationMinutes: 120,
        entryFeeINR: 0,
        score: 88,
        provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now },
      },
      {
        id: 'wikidata-raisin',
        name: 'Raisin',
        category: 'heritage',
        coordinates: { lat: 23.344, lng: 77.787 },
        description: 'Fortress in Raisen district near Bhopal, Madhya Pradesh, India.',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        score: 79,
        provenance: { source: 'wikidata', verified: true, confidence: 0.85, retrievedAt: now },
      },
    ];

    const deduped = resolveAndDeduplicatePois(pool, {
      centerLat: 23.2599,
      centerLng: 77.4126,
      destinationName: 'Madhya Pradesh',
      maxRadiusM: 450000,
    });
    assert.equal(deduped.length, 2, `Expected 2 unique merged places, got ${deduped.map(d => d.name).join(', ')}`);
    assert.ok(deduped.some(d => d.name.toLowerCase().includes('raisen')), 'Canonical Raisen Fort name should win over Raisin');
  });

  it('prevents Bundelkhand/Chandela theme bleed on Indore hubs and reconciles 1-day accommodation & free activity costs', async () => {
    const req = normalizeTripRequest({
      destination: 'Madhya Pradesh',
      startDate: '2026-12-20',
      totalDays: 1,
      travellersCount: 2,
      interests: ['Heritage', 'Spiritual', 'Adventure', 'Cultural'],
    });
    const indorePoi: Poi[] = [
      {
        id: 'indore-rajwada',
        name: 'Rajwada Palace',
        city: 'Indore',
        category: 'palace',
        coordinates: { lat: 22.7185, lng: 75.8544 },
        description: 'Historic Holkar palace in central Indore.',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        score: 92,
        provenance: { source: 'osm', verified: true, confidence: 0.92, retrievedAt: '' },
      },
      {
        id: 'indore-lalbagh',
        name: 'Lal Bagh Palace',
        city: 'Indore',
        category: 'palace',
        coordinates: { lat: 22.7007, lng: 75.847 },
        description: 'Holkar riverside mansion in Indore.',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        score: 90,
        provenance: { source: 'wikipedia', verified: true, confidence: 0.92, retrievedAt: '' },
      },
    ] as any as Poi[];

    const scheduled = await scheduleVerifiedPoisIntoDays(
      req,
      indorePoi,
      { canonicalName: 'Indore', country: 'India', countryCode: 'IN', coordinates: { lat: 22.7196, lng: 75.8577 }, archetype: 'heritage_cultural', currency: { currency: 'INR', symbol: '₹' }, source: 'test' } as any,
      'recommended'
    );
    assert.equal(scheduled.days.length, 1);
    assert.ok(!/bundelkhand|chandela|chambal/i.test(scheduled.days[0].theme), `Indore theme must not contain wrong region: ${scheduled.days[0].theme}`);

    const budget = calculateTripBudget({
      archetype: 'heritage_cultural',
      totalDays: 1,
      travellersCount: 2,
      budgetTier: 'moderate',
      days: scheduled.days,
      planType: 'recommended',
    });
    assert.equal(budget.breakdown.accommodation, 0, '1-day trip should charge 0 hotel nights');
    assert.equal(budget.breakdown.activities, 0, 'Scheduled free attractions should not inject synthetic activity charges');
  });
});
