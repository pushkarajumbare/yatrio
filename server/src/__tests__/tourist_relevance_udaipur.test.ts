import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyNonTouristEntity,
  classifyAndScoreTouristRelevance,
  MIN_TOURIST_RELEVANCE_SCORE,
} from '../services/planner/touristRelevanceClassifier.js';
import { isAttractionCandidate } from '../utils/entityResolver.js';
import { isAdministrativeOrBannedEntity } from '../services/planner/placeVerifier.js';
import { discoverRegionalPois } from '../services/planner/regionalDiscoveryService.js';
import { scheduleVerifiedPoisIntoDays } from '../services/planner/deterministicScheduler.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { DESTINATIONS } from '../data/destinations.js';

describe('Tourist Relevance & Udaipur Regression Suite', () => {
  it('excludes non-tourist institutions, accepts genuine Udaipur heritage sights, and honors custom schedule timing', async () => {

  // 1. All 5 reported irrelevant institutions + traffic/depot variants MUST be excluded
  const badEntities = [
    { name: 'Rabindranath Tagore Medical College', category: 'heritage', description: 'Medical college in Udaipur, Rajasthan' },
    { name: 'Diocese of Udaipur', category: 'heritage', description: 'Roman Catholic diocese based in Udaipur' },
    { name: 'Udaipur City Bus Depot', category: 'heritage', description: 'Central RSRTC bus stand and depot' },
    { name: 'Mohanlal Sukhadia University', category: 'heritage', description: 'State public university in Udaipur' },
    { name: 'Maharana Pratap University of Agriculture and Technology', category: 'heritage', description: 'Agricultural university campus' },
    { name: 'Udaipur City railway station', category: 'heritage', description: 'Main railway junction in Udaipur' },
    { name: 'Chetak Circle', category: 'heritage', description: 'Major traffic circle and intersection' },
    { name: 'Udaipur District Hospital', category: 'sightseeing', description: 'General government hospital' },
  ];

  for (const entity of badEntities) {
    const nonTourist = classifyNonTouristEntity(entity.name, entity.category, entity.description);
    assert.equal(nonTourist.excluded, true, `Expected ${entity.name} to be excluded by classifyNonTouristEntity`);
    assert.equal(isAttractionCandidate(entity.name, entity.category, entity.description), false, `Expected isAttractionCandidate(${entity.name}) = false`);
    assert.equal(isAdministrativeOrBannedEntity(entity.name, entity.category, entity.description).isBanned, true, `Expected placeVerifier ban for ${entity.name}`);

    const scored = classifyAndScoreTouristRelevance({
      name: entity.name,
      category: entity.category,
      description: entity.description,
      provenance: { source: 'wikipedia', verified: true, confidence: 0.92 },
    });
    assert.equal(scored.eligible, false, `Expected ${entity.name} to fail relevance threshold (${MIN_TOURIST_RELEVANCE_SCORE})`);
  }

  // 2. Nuanced exception rule: genuine museums/gardens/libraries on university or historic rail premises MUST pass!
  const nuanceValid = [
    {
      name: 'Ashmolean Museum of Art and Archaeology',
      category: 'museum',
      description: 'Historic public university museum of art and archaeology in Oxford open to visitors.',
    },
    {
      name: 'Ahar Royal Cenotaphs and Archaeological Museum',
      category: 'heritage',
      description: 'Cluster of carved marble Mewar chhatris and adjacent public museum housing 10th-century sculptures.',
    },
    {
      name: 'Chhatrapati Shivaji Maharaj Terminus Heritage Gallery',
      category: 'heritage',
      description: 'UNESCO World Heritage Victoria Gothic monument and railway museum.',
    },
  ];

  for (const item of nuanceValid) {
    const nonTourist = classifyNonTouristEntity(item.name, item.category, item.description);
    assert.equal(nonTourist.excluded, false, `Expected genuine museum/heritage site "${item.name}" NOT to be blindly excluded`);
    const scored = classifyAndScoreTouristRelevance({
      name: item.name,
      category: item.category,
      description: item.description,
      provenance: { source: 'curated', verified: true, confidence: 0.95 },
    }, { travelStyle: 'heritage_cultural' });
    assert.equal(scored.eligible, true, `Expected "${item.name}" to remain eligible (score=${scored.score})`);
  }

  // 3. Udaipur curated catalog & regional discovery should exclude injected institutional junk and surface real Mewar landmarks
  const udaipurDest = DESTINATIONS.find((d) => d.id === 'udaipur');
  assert.ok(udaipurDest, 'Udaipur must exist in curated destinations');
  assert.ok((udaipurDest.attractions?.length ?? 0) >= 14, `Udaipur should expose >= 14 curated real sights, found ${udaipurDest.attractions?.length}`);

  const injectedPois = [
    ...udaipurDest.attractions!.map((a) => ({
      id: `curated-${a.id}`,
      name: a.name,
      category: a.category,
      coordinates: a.coordinates,
      description: a.description,
      estimatedDurationMinutes: 120,
      entryFeeINR: a.entryFee ?? 0,
      openingHours: a.openingHours,
      estimatedFields: [
        ...(a.openingHours ? [] : ['openingHours']),
        ...(a.entryFee !== undefined ? [] : ['entryFeeINR']),
      ],
      tips: a.tips,
      provenance: { source: 'curated' as const, verified: true, confidence: 1.0 },
    })),
    ...badEntities.map((b, i) => ({
      id: `bad-wiki-${i}`,
      name: b.name,
      category: b.category,
      coordinates: { lat: 24.585 + i * 0.002, lng: 73.712 },
      description: b.description,
      estimatedDurationMinutes: 90,
      entryFeeINR: 0,
      provenance: { source: 'wikipedia' as const, verified: true, confidence: 0.92 },
    })),
  ];

  const discovery = await discoverRegionalPois({
    destination: 'Udaipur',
    coordinates: { lat: 24.5764, lng: 73.6835 },
    totalDays: 3,
    archetype: 'heritage_cultural',
    travelStyle: 'heritage_cultural',
    interests: ['Heritage', 'Cultural', 'Palaces', 'Lakes'],
    existingPois: injectedPois,
  });

  const acceptedNames = new Set(discovery.pois.map((p) => p.name));
  for (const bad of badEntities) {
    assert.equal(acceptedNames.has(bad.name), false, `Irrelevant POI "${bad.name}" slipped into accepted pool!`);
  }
  assert.ok(acceptedNames.has('Udaipur City Palace Complex'), 'City Palace must be accepted');
  assert.ok(acceptedNames.has('Lake Pichola'), 'Lake Pichola must be accepted');
  assert.ok(acceptedNames.has('Bagore Ki Haveli'), 'Bagore Ki Haveli must be accepted');
  assert.ok(acceptedNames.has('Sajjangarh Monsoon Palace'), 'Sajjangarh must be accepted');
  assert.ok(discovery.report.rejectedCount >= badEntities.length, 'Report must track excluded entities');
  assert.ok(discovery.report.rejectedDetails.length >= badEntities.length, 'Report must include rejected details');
  assert.ok(discovery.report.relevanceScoreDistribution && discovery.report.relevanceScoreDistribution.high > 0, 'Report must summarize relevance distribution');

  // 4. Schedule 3-day Udaipur Heritage & Cultural itinerary and inspect day quality
  const req = normalizeTripRequest({
    destination: 'Udaipur',
    startingCity: 'Mumbai',
    startDate: '2026-12-20',
    endDate: '2026-12-22',
    travellersCount: 2,
    interests: ['Heritage', 'Cultural', 'Palaces'],
    travelStyle: 'heritage_cultural',
    pace: 'balanced',
    wakeTime: '08:30',
    returnTime: '20:00',
  });

  const scheduled = await scheduleVerifiedPoisIntoDays(
    req,
    discovery.pois,
    {
      query: 'Udaipur',
      canonicalName: 'Udaipur',
      originalName: 'Udaipur',
      formerOrAlternateNames: [],
      country: 'India',
      countryCode: 'IN',
      adminArea: 'Rajasthan',
      timezone: 'Asia/Kolkata',
      drivingSide: 'left',
      transitNorms: ['Auto-rickshaw', 'Cab', 'Boat'],
      isAmbiguous: false,
      coordinates: { lat: 24.5764, lng: 73.6835 },
      archetype: 'heritage_cultural',
      currency: { currency: 'INR', symbol: '₹' },
    },
    'recommended'
  );

  assert.equal(scheduled.days.length, 3, 'Udaipur 3-day schedule should produce exactly 3 days');
  const allScheduledActivities = scheduled.days.flatMap((d) => d.activities);
  assert.ok(allScheduledActivities.length >= 6, `3-day Udaipur itinerary should schedule >= 6 authentic spots, got ${allScheduledActivities.length}`);

  // No duplicates & no banned institutions
  const titleSet = new Set<string>();
  const tipSet = new Set<string>();
  for (const act of allScheduledActivities) {
    assert.equal(titleSet.has(act.title), false, `Duplicate activity scheduled: ${act.title}`);
    titleSet.add(act.title);
    for (const bad of badEntities) {
      assert.equal(act.title.includes(bad.name), false, `Banned institution scheduled: ${act.title}`);
    }
    assert.ok(act.tips && act.tips.length > 20, `Expected meaningful tip on ${act.title}`);
    assert.notEqual(act.tips, 'Arrive early to experience the site in comfortable daylight.', `Generic template tip detected on ${act.title}`);
    assert.ok(act.entryFeeUnknown === true || act.entryFee !== undefined, 'Fee verification flag must be explicit');
    if (act.tips) tipSet.add(act.tips);
  }
  assert.ok(tipSet.size >= 3, 'Place-specific tips must vary rather than repeating identically across stops');

  // Ensure honorific wakeTime '08:30' reflected cleanly on Day 1
  assert.equal(scheduled.days[0].activities[0].startTime, '08:30', 'Day 1 first stop should honor custom wakeTime 08:30');
  });
});
