import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getFeaturedEarthPins,
  searchEarthLocations,
  resolveEarthLocation,
  getEarthRegionDiscoveryContext,
  discoverEarthRegionAttractions,
  normalizeGlobeCoordinates,
} from '../services/planner/earthDiscoveryService.js';
import { computeEffectiveRadiusKm, discoverRegionalPois } from '../services/planner/regionalDiscoveryService.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { scheduleVerifiedPoisIntoDays } from '../services/planner/deterministicScheduler.js';
import { resolveDestinationGeography } from '../services/planner/destinationResolver.js';
import { Poi } from '../types/index.js';

describe('Explore & Plan — Earth Discovery & Regional Planning Engine', () => {
  it('provides global featured Earth pins spanning India, Europe, Asia, and Americas', () => {
    const pins = getFeaturedEarthPins();
    assert.ok(pins.length >= 10);
    assert.ok(pins.some((p) => p.name === 'India'));
    assert.ok(pins.some((p) => p.name === 'Kashmir Valley'));
    assert.ok(pins.some((p) => p.name === 'Kerala'));
    assert.ok(pins.some((p) => p.name === 'France'));
    assert.ok(pins.some((p) => p.name === 'Japan'));
  });

  it('finds hierarchical locations for Kashmir Valley, Kerala, Pune, Paris, and Tokyo', async () => {
    for (const q of ['Kashmir Valley', 'Kerala', 'Pune', 'Paris', 'Tokyo']) {
      const results = await searchEarthLocations(q);
      assert.ok(results.length >= 1, `Expected search candidates for ${q}`);
      assert.ok(
        results.some((r) => r.name.toLowerCase().includes(q.toLowerCase())),
        `Expected matching location name for ${q}`
      );
    }
  });

  it('resolves Kashmir Valley and Kerala with sub-areas without requiring a city selection', async () => {
    const kashmir = await resolveEarthLocation({ query: 'Kashmir Valley' });
    assert.equal(kashmir.level, 'region');
    assert.equal(kashmir.country, 'India');
    assert.ok(kashmir.suggestedSubAreas.some((s) => s.name === 'Srinagar'));
    assert.ok(kashmir.suggestedSubAreas.some((s) => s.name === 'Gulmarg'));

    const kerala = await resolveEarthLocation({ query: 'Kerala' });
    assert.equal(kerala.level, 'region');
    assert.ok(kerala.suggestedSubAreas.some((s) => s.name === 'Munnar'));
    assert.ok(kerala.suggestedSubAreas.some((s) => s.name === 'Alleppey'));
  });

  it('does not split single region names containing "and" into fake multi-city splits', () => {
    const req = normalizeTripRequest({
      destination: 'Jammu and Kashmir',
      startingCity: 'New Delhi',
      totalDays: 4,
      travellersCount: 2,
      pace: 'balanced',
      isRegionalArea: true,
      regionRadiusKm: 180,
    });
    assert.equal(req.destination, 'Jammu and Kashmir');
    assert.ok(!req.isMultiDestination, 'Jammu and Kashmir should remain a single regional destination');
    assert.equal(req.isRegionalArea, true);
    assert.equal(req.regionRadiusKm, 180);
  });

  it('honors custom regional radius up to 480 km when planning broad regions', () => {
    const radius = computeEffectiveRadiusKm({
      destination: 'Kerala',
      coordinates: { lat: 10.1632, lng: 76.6413 },
      totalDays: 5,
      isRegionalArea: true,
      regionRadiusKm: 260,
    });
    assert.equal(radius, 260);
  });

  it('clusters multi-hub user-selected attractions by geographic zone per day', async () => {
    const destination = await resolveDestinationGeography('Kashmir Valley');
    const req = normalizeTripRequest({
      destination: 'Kashmir Valley',
      startingCity: 'New Delhi',
      totalDays: 3,
      travellersCount: 2,
      pace: 'balanced',
      selectedAttractions: [
        'Dal Lake',
        'Shalimar Bagh Mughal Garden',
        'Gulmarg Gondola',
        'Apharwat Peak Viewpoint',
        'Betaab Valley',
        'Aru Valley',
      ],
    });

    const prov = { source: 'curated' as const, verified: true, confidence: 0.95, retrievedAt: new Date().toISOString() };
    const pois: Poi[] = [
      { id: 'dal', name: 'Dal Lake', category: 'nature', coordinates: { lat: 34.1106, lng: 74.8683 }, description: 'Iconic lake in Srinagar', estimatedDurationMinutes: 120, entryFeeINR: 0, score: 96, provenance: prov },
      { id: 'shalimar', name: 'Shalimar Bagh Mughal Garden', category: 'heritage', coordinates: { lat: 34.1492, lng: 74.8726 }, description: 'Terraced garden in Srinagar', estimatedDurationMinutes: 90, entryFeeINR: 30, score: 92, provenance: prov },
      { id: 'gondola', name: 'Gulmarg Gondola', category: 'adventure', coordinates: { lat: 34.0484, lng: 74.3805 }, description: 'Alpine cable car in Gulmarg', estimatedDurationMinutes: 150, entryFeeINR: 800, score: 95, provenance: prov },
      { id: 'apharwat', name: 'Apharwat Peak Viewpoint', category: 'nature', coordinates: { lat: 34.0185, lng: 74.3652 }, description: 'Snow ridge above Gulmarg', estimatedDurationMinutes: 90, entryFeeINR: 0, score: 90, provenance: prov },
      { id: 'betaab', name: 'Betaab Valley', category: 'nature', coordinates: { lat: 34.0453, lng: 75.3822 }, description: 'Pine river valley near Pahalgam', estimatedDurationMinutes: 120, entryFeeINR: 100, score: 94, provenance: prov },
      { id: 'aru', name: 'Aru Valley', category: 'nature', coordinates: { lat: 34.0928, lng: 75.2633 }, description: 'Scenic alpine meadow near Pahalgam', estimatedDurationMinutes: 120, entryFeeINR: 0, score: 91, provenance: prov },
    ];

    const scheduled = await scheduleVerifiedPoisIntoDays(req, pois, destination, 'recommended');
    assert.equal(scheduled.days.length, 3);
    const totalActs = scheduled.days.reduce((s, d) => s + d.activities.length, 0);
    assert.equal(totalActs, 6, 'All 6 selected stops across 3 regional hubs should schedule cleanly without drops');
  });

  it('delegates Earth regional discovery through the unified original discoverRegionalPois pipeline with multi-hub & research report invariants', async () => {
    const ctx = await getEarthRegionDiscoveryContext({
      locationName: 'Kashmir Valley',
      level: 'region',
      country: 'India',
      region: 'Jammu and Kashmir',
      coordinates: { lat: 34.0837, lng: 74.7973 },
    });
    assert.ok(ctx.subHubs.length >= 3, 'Kashmir Valley should supply multi-hub anchors into discoverRegionalPois');
    assert.ok(ctx.effectiveRadiusKm >= 90, 'Regional radius should scale beyond city center');

    const earthDiscovery = await discoverEarthRegionAttractions({
      locationName: 'Matheran',
      level: 'city',
      country: 'India',
      countryCode: 'IN',
      region: 'Maharashtra',
      coordinates: { lat: 18.9902, lng: 73.2700 },
    });
    assert.ok(earthDiscovery.pois.length >= 6, 'Expected unified discovery to preserve authentic Matheran POIs');
    assert.ok(earthDiscovery.report, 'Expected original RegionalDiscoveryReport to accompany Earth results');
    assert.equal(
      earthDiscovery.report!.uniqueCount,
      earthDiscovery.report!.acceptedCount + earthDiscovery.report!.rejectedCount,
      'Original verification count invariant must hold on Earth discovery results'
    );
    assert.ok(earthDiscovery.pois.every((p) => !p.image?.includes('unsplash.com')), 'Should never attach stock Unsplash URLs');

    const matheranDirect = await discoverRegionalPois({
      destination: 'Matheran',
      coordinates: { lat: 18.9902, lng: 73.2700 },
      totalDays: 1,
      interests: ['Nature', 'Scenic'],
    });
    assert.ok(matheranDirect.pois.length >= 6, 'Standard regional discovery for Matheran must remain intact');
  });

  it('normalizes out-of-range globe coordinates across the antimeridian and clamps latitude', () => {
    const wrappedPos = normalizeGlobeCoordinates(28.6139, 437.209); // 437.209 -> 77.209 (New Delhi)
    assert.equal(wrappedPos.lat, 28.6139);
    assert.ok(Math.abs(wrappedPos.lng - 77.209) < 0.001);

    const wrappedNeg = normalizeGlobeCoordinates(-95.5, -282.791); // -282.791 -> 77.209, lat clamped to -90
    assert.equal(wrappedNeg.lat, -90);
    assert.ok(Math.abs(wrappedNeg.lng - 77.209) < 0.001);
  });

  it('resolves valid land coordinates via fallback providers even if Geoapify & coarse Nominatim miss', async () => {
    let seenLng = 0;
    const node = await resolveEarthLocation({
      lat: 19.076,
      lng: 432.8777, // 432.8777 wraps to 72.8777 (Mumbai, India)
      level: 'city',
      providers: {
        geoapifyReverse: async () => ({ hit: null, responded: false }),
        nominatimReverse: async (_lat, lng) => {
          seenLng = lng;
          return { hit: null, responded: true };
        },
        photonReverse: async (lat, lng) => ({
          responded: true,
          hit: {
            country: 'India',
            countryCode: 'IN',
            region: 'Maharashtra',
            city: 'Mumbai',
            name: 'Mumbai',
            lat,
            lng,
            source: 'Photon OpenStreetMap',
          },
        }),
      },
    });
    assert.ok(Math.abs(seenLng - 72.8777) < 0.001, 'Nominatim should receive wrapped [-180, 180] longitude');
    assert.equal(node.oceanOrUnresolved, undefined);
    assert.equal(node.name, 'Mumbai');
    assert.equal(node.country, 'India');
  });

  it('flags genuine mid-ocean coordinates as oceanOrUnresolved and supplies nearest destination suggestions', async () => {
    const node = await resolveEarthLocation({
      lat: -20.5,
      lng: 72.0, // Mid-Indian Ocean far from coastal land hubs
      level: 'country',
      providers: {
        geoapifyReverse: async () => ({ hit: null, responded: true }),
        nominatimReverse: async () => ({ hit: null, responded: true }),
        photonReverse: async () => ({ hit: null, responded: true }),
      },
    });
    assert.equal(node.oceanOrUnresolved, true);
    assert.ok(Array.isArray(node.suggestedSubAreas) && node.suggestedSubAreas.length >= 1);
  });
});
