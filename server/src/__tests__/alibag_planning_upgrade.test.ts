import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyNonTouristEntity,
  evaluatePoiAvailability,
} from '../services/planner/touristRelevanceClassifier.js';
import { resolveAndDeduplicatePois } from '../utils/entityResolver.js';
import { resolveCityMetadata, allocateDaysForMultiCity } from '../utils/dayAllocator.js';
import { scheduleVerifiedPoisIntoDays } from '../services/planner/deterministicScheduler.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { Poi } from '../types/index.js';

describe('Advanced Itinerary Planning Improvements (Alibag & Multi-City)', () => {
  it('excludes disaster incidents and census villages while retaining coastal beaches, forts, and temples', () => {
    const tragedy = classifyNonTouristEntity(
      'Tariq Garden collapse',
      'historic',
      'Residential building collapse incident in Mahad, Maharashtra'
    );
    assert.equal(tragedy.excluded, true);

    const censusVillage = classifyNonTouristEntity(
      'Veshvi',
      'place',
      'Veshvi is a small village in Raigad district per the 2011 census of India'
    );
    assert.equal(censusVillage.excluded, true);

    const beach = classifyNonTouristEntity(
      'Nagaon Beach',
      'beach',
      'Popular coastal sandy beach and water sports destination near Alibag'
    );
    assert.equal(beach.excluded, false);

    const seaFort = classifyNonTouristEntity(
      'Kolaba Fort',
      'fort',
      '17th-century coastal sea fortification built by Shivaji Maharaj'
    );
    assert.equal(seaFort.excluded, false);
  });

  it('merges nearby transliteration duplicates (Kulaba Fort vs Kolaba Fort)', () => {
    const now = new Date().toISOString();
    const input: Poi[] = [
      {
        id: 'osm-kulaba',
        name: 'Kulaba Fort',
        category: 'fort',
        coordinates: { lat: 18.6341, lng: 72.8642 },
        description: 'Coastal fort in Alibag.',
        estimatedDurationMinutes: 120,
        entryFeeINR: 0,
        score: 85,
        provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now },
      },
      {
        id: 'wiki-kolaba',
        name: 'Kolaba Fort',
        category: 'heritage',
        coordinates: { lat: 18.6344, lng: 72.8645 },
        description: 'Historic Maratha sea fort off Alibag Beach.',
        estimatedDurationMinutes: 120,
        entryFeeINR: 0,
        score: 92,
        provenance: { source: 'wikipedia', verified: true, confidence: 0.95, retrievedAt: now },
      },
    ];

    const deduped = resolveAndDeduplicatePois(input, {
      centerLat: 18.6414,
      centerLng: 72.8722,
      destinationName: 'Alibag',
      maxRadiusM: 35000,
    });
    assert.equal(deduped.length, 1);
  });

  it('evaluates practical POI availability honestly without inventing live hours', () => {
    const seaFortAvail = evaluatePoiAvailability({
      name: 'Kolaba Fort',
      category: 'fort',
      description: 'Offshore island fort accessible at low tide or boat crossing',
      openingHours: undefined,
      provenance: { source: 'wikipedia', verified: true, confidence: 0.9, retrievedAt: new Date().toISOString() },
    });
    assert.equal(seaFortAvail.status, 'seasonal_or_restricted');

    const friday = new Date('2026-10-23T10:00:00Z');
    const closedFriday = evaluatePoiAvailability(
      {
        name: 'Sarnath Archaeological Museum',
        category: 'museum',
        description: 'Archaeological museum',
        openingHours: 'Closed on Friday',
        openingHoursVerified: true,
        provenance: { source: 'curated', verified: true, confidence: 0.95, retrievedAt: new Date().toISOString() },
      },
      friday
    );
    assert.equal(closedFriday.status, 'temporarily_closed');
  });

  it('resolves Alibag and Matheran to their actual coordinates instead of Pune and honors fixed order', () => {
    const alibag = resolveCityMetadata('Alibag');
    const matheran = resolveCityMetadata('Matheran');
    assert.ok(Math.abs(alibag.lat - 18.6414) < 0.05);
    assert.ok(Math.abs(matheran.lat - 18.9888) < 0.05);

    const allocation = allocateDaysForMultiCity(
      [
        { name: 'Alibag', pinnedDays: 2 },
        { name: 'Matheran', pinnedDays: 2 },
      ],
      4,
      { userFixedOrder: true }
    );
    assert.deepEqual(allocation.orderedCities, ['Alibag', 'Matheran']);
    assert.equal(allocation.totalCityDays, 4);
  });

  it('prioritizes user-selected Alibag stops, blocks unrequested external hubs, and preserves unscheduled picks', async () => {
    const now = new Date().toISOString();
    const coastalPool: Poi[] = [
      { id: 'c1', name: 'Alibag Beach', category: 'beach', coordinates: { lat: 18.6448, lng: 72.8691 }, description: 'Main sandy shoreline facing Kolaba Fort', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 92, isUserSelected: true, selectionSource: 'user_selected', provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now } },
      { id: 'c2', name: 'Kolaba Fort', category: 'fort', coordinates: { lat: 18.6341, lng: 72.8642 }, description: '17th-century coastal sea fort reachable during low tide', estimatedDurationMinutes: 105, entryFeeINR: 0, score: 95, isUserSelected: true, selectionSource: 'user_selected', provenance: { source: 'wikipedia', verified: true, confidence: 0.95, retrievedAt: now } },
      { id: 'c3', name: 'Varsoli Beach', category: 'beach', coordinates: { lat: 18.6654, lng: 72.8641 }, description: 'Quiet palm-lined coastal beach north of Alibag', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 86, isUserSelected: true, selectionSource: 'user_selected', provenance: { source: 'osm', verified: true, confidence: 0.88, retrievedAt: now } },
      { id: 'c4', name: 'Nagaon Beach', category: 'beach', coordinates: { lat: 18.6001, lng: 72.8998 }, description: 'Lively Konkan bay known for water sports', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 90, isUserSelected: true, selectionSource: 'user_selected', provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now } },
      { id: 'c5', name: 'Akshi Beach', category: 'beach', coordinates: { lat: 18.6224, lng: 72.8856 }, description: 'Scenic migratory shorebird coastal strip', estimatedDurationMinutes: 75, entryFeeINR: 0, score: 85, provenance: { source: 'osm', verified: true, confidence: 0.88, retrievedAt: now } },
      { id: 'c6', name: 'Kihim Beach', category: 'beach', coordinates: { lat: 18.7254, lng: 72.8647 }, description: 'Pine-fringed serene beach north of Alibag', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 88, provenance: { source: 'osm', verified: true, confidence: 0.89, retrievedAt: now } },
      { id: 'c7', name: 'Kankeshwar Temple', category: 'temple', coordinates: { lat: 18.7512, lng: 72.9125 }, description: 'Ancient hill shrine dedicated to Shiva with stone steps', estimatedDurationMinutes: 120, entryFeeINR: 0, score: 91, provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now } },
      { id: 'c8', name: 'Revdanda Fort', category: 'fort', coordinates: { lat: 18.5458, lng: 72.9279 }, description: 'Portuguese sea fort ruins beside Revdanda creek', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 88, provenance: { source: 'wikipedia', verified: true, confidence: 0.9, retrievedAt: now } },
      { id: 'c9', name: 'Korlai Fort', category: 'fort', coordinates: { lat: 18.5322, lng: 72.9114 }, description: 'Lighthouse and Portuguese fortress overlooking Kundalika estuary', estimatedDurationMinutes: 105, entryFeeINR: 0, score: 90, provenance: { source: 'wikipedia', verified: true, confidence: 0.92, retrievedAt: now } },
      { id: 'c10', name: 'Kashid Beach', category: 'beach', coordinates: { lat: 18.4368, lng: 72.9056 }, description: 'White-sand Konkan cove surrounded by casuarina trees', estimatedDurationMinutes: 105, entryFeeINR: 0, score: 93, isUserSelected: true, selectionSource: 'user_selected', provenance: { source: 'osm', verified: true, confidence: 0.9, retrievedAt: now } },
      { id: 'c11', name: 'Karmarkar Museum', category: 'museum', coordinates: { lat: 18.7745, lng: 72.8712 }, description: 'Sculpture museum in Sasawane', estimatedDurationMinutes: 75, entryFeeINR: 50, score: 84, provenance: { source: 'osm', verified: true, confidence: 0.86, retrievedAt: now } },
      { id: 'c12', name: 'Sagargad Fort', category: 'fort', coordinates: { lat: 18.6725, lng: 72.9875 }, description: 'Sahyadri hill fort trek east of Alibag', estimatedDurationMinutes: 135, entryFeeINR: 0, score: 89, provenance: { source: 'wikipedia', verified: true, confidence: 0.9, retrievedAt: now } },
      // External hub stop that MUST NOT hijack single-destination Alibag when unrequested
      { id: 'ext1', name: 'Louisa Point (Matheran)', category: 'viewpoint', coordinates: { lat: 18.983, lng: 73.255 }, description: 'Hill viewpoint in Matheran', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 96, isExternalMajorHub: true, isNearbyExcursion: true, distanceFromHubKm: 56, roadDistanceFromHubKm: 90, provenance: { source: 'curated', verified: true, confidence: 1.0, retrievedAt: now } },
    ];

    const req = normalizeTripRequest({
      destination: 'Alibag',
      startDate: '2026-12-20',
      totalDays: 3,
      travellersCount: 2,
      selectedAttractions: ['Alibag Beach', 'Kolaba Fort', 'Varsoli Beach', 'Nagaon Beach', 'Kashid Beach'],
    });

    const destMeta = {
      canonicalName: 'Alibag',
      country: 'India',
      countryCode: 'IN',
      adminArea: 'Maharashtra',
      coordinates: { lat: 18.6414, lng: 72.8722 },
      archetype: 'coastal_beach' as const,
      currency: { currency: 'INR', symbol: '₹' },
      source: 'test',
    };

    const res = await scheduleVerifiedPoisIntoDays(req, coastalPool, destMeta as any, 'recommended');
    assert.equal(res.days.length, 3);
    const allScheduled = res.days.flatMap((d) => d.activities);
    assert.ok(allScheduled.length >= 10, `Expected rich 3-day Alibag schedule (>=10 stops), got ${allScheduled.length}`);
    assert.ok(!allScheduled.some((a) => /matheran/i.test(a.title)), 'Unrequested Matheran hub must not hijack Alibag');
    assert.ok(allScheduled.some((a) => a.selectionSource === 'user_selected'), 'Must preserve selectionSource user_selected');
    assert.ok(allScheduled.some((a) => /kolaba/i.test(a.title)), 'Selected Kolaba Fort must be scheduled');
  });
});
