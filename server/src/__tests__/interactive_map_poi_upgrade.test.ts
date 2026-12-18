import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildOverpassQuery } from '../services/osmService.js';
import { buildServerGoogleMapsUrls } from '../utils/googleMaps.js';
import { getRichPoiDetails } from '../services/planner/poiDetailService.js';
import { discoverRegionalPois } from '../services/planner/regionalDiscoveryService.js';

describe('Interactive Map, Google Maps Links & Rich POI Information Upgrade', () => {
  it('builds expanded nwr Overpass query across heritage, spiritual, museum & natural features', () => {
    const q = buildOverpassQuery(24.5854, 73.7125, 45000);
    assert.ok(q.includes('nwr["tourism"~'));
    assert.ok(q.includes('nwr["historic"~'));
    assert.ok(q.includes('nwr["amenity"~'));
    assert.ok(q.includes('out center 50;'));
    assert.ok(q.includes('45000'));
  });

  it('constructs valid Google Maps search and directions links cleanly', () => {
    const urls = buildServerGoogleMapsUrls({
      name: 'Shaniwar Wada',
      city: 'Pune',
      state: 'Maharashtra',
      country: 'India',
      lat: 18.5195,
      lng: 73.8553,
    });
    assert.ok(urls.googleMapsUrl?.startsWith('https://www.google.com/maps/search/?api=1&query='));
    assert.ok(urls.googleDirectionsUrl?.startsWith('https://www.google.com/maps/dir/?api=1&destination='));

    const empty = buildServerGoogleMapsUrls({ lat: 0, lng: 0 });
    assert.equal(empty.googleMapsUrl, undefined);
    assert.equal(empty.googleDirectionsUrl, undefined);
  });

  it('returns honest structured POI details separating verified vs unknown hours & fees', async () => {
    const details = await getRichPoiDetails({
      name: 'Charlotte Lake',
      destination: 'Matheran',
      state: 'Maharashtra',
      country: 'India',
      lat: 18.983,
      lng: 73.272,
      entryFeeUnknown: true,
      openingHoursVerified: false,
    });

    assert.equal(details.name, 'Charlotte Lake');
    assert.ok(details.googleMapsUrl?.includes('https://www.google.com/maps/search/'));
    assert.ok(details.googleDirectionsUrl?.includes('https://www.google.com/maps/dir/'));
    assert.ok(['verified', 'unknown', 'temporarily_unavailable'].includes(details.openingHoursStatus));
    assert.ok(['verified', 'unknown', 'temporarily_unavailable'].includes(details.entryFeeStatus));
    if (details.aiSummary) {
      assert.equal(details.aiSummary.isAiAssisted, true);
    }
  });

  it('preserves Google Maps URLs and geographic metadata across regional discovery POIs', async () => {
    const res = await discoverRegionalPois({
      destination: 'Udaipur',
      coordinates: { lat: 24.5854, lng: 73.7125 },
      totalDays: 3,
      state: 'Rajasthan',
      country: 'India',
      travelStyle: 'cultural',
    });

    assert.ok(res.pois.length >= 10, `Expected >=10 Udaipur POIs, got ${res.pois.length}`);
    for (const poi of res.pois) {
      assert.ok(poi.coordinates?.lat && poi.coordinates?.lng);
      assert.ok(poi.googleMapsUrl?.startsWith('https://www.google.com/maps/search/'));
      assert.ok(poi.googleDirectionsUrl?.startsWith('https://www.google.com/maps/dir/'));
    }
  });
});
