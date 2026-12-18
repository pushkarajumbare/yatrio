import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleMapsSearchUrl,
  buildGoogleMapsDirectionsUrl,
  hasUsableCoordinates,
  mapTransitLabelToGoogleMode,
} from './googleMaps.js';
import {
  inferMapCategoryBucket,
  buildCustomMarkerHtml,
  getDayRouteColor,
  DAY_ROUTE_COLORS,
  MapMarkerItem,
} from '../components/map/mapMarkers.js';
import {
  buildGoogleMapsScriptUrl,
  shouldUseGoogleMaps,
  buildSvgMarkerDataUri,
} from '../components/map/googleMapsHelpers.js';

describe('Google Maps URL Builder & Map Marker Helpers', () => {
  it('constructs valid encoded Google Maps search URL with name and address', () => {
    const url = buildGoogleMapsSearchUrl({
      name: 'Udaipur City Palace Complex',
      address: 'Old City, Udaipur, Rajasthan',
      lat: 24.5764,
      lng: 73.6835,
    });
    assert.ok(url);
    assert.ok(url.startsWith('https://www.google.com/maps/search/?api=1&query='));
    assert.ok(url.includes('Udaipur%20City%20Palace%20Complex%2COld%20City'));
  });

  it('includes query_place_id when googlePlaceId is supplied', () => {
    const url = buildGoogleMapsSearchUrl({
      name: 'Jagdish Temple',
      city: 'Udaipur',
      googlePlaceId: 'ChIJ_TEST_PLACE_ID',
    });
    assert.ok(url?.includes('query_place_id=ChIJ_TEST_PLACE_ID'));
  });

  it('refuses to generate URLs for empty inputs or 0,0 coordinates', () => {
    assert.equal(hasUsableCoordinates(0, 0), false);
    assert.equal(buildGoogleMapsSearchUrl({ lat: 0, lng: 0 }), null);
    assert.equal(buildGoogleMapsDirectionsUrl({ name: '   ', address: '' }), null);
  });

  it('constructs Google Maps directions URLs for all travel modes', () => {
    const modes = ['driving', 'walking', 'bicycling', 'two-wheeler', 'transit'] as const;
    for (const mode of modes) {
      const dir = buildGoogleMapsDirectionsUrl({
        name: 'Charlotte Lake',
        city: 'Matheran',
        state: 'Maharashtra',
        lat: 18.9901,
        lng: 73.2702,
        travelMode: mode,
      });
      assert.ok(dir?.startsWith('https://www.google.com/maps/dir/?api=1&destination='));
      assert.ok(dir?.includes(`travelmode=${mode}`));
    }
    assert.equal(mapTransitLabelToGoogleMode('Walking trail'), 'walking');
    assert.equal(mapTransitLabelToGoogleMode('Local Metro / Train'), 'transit');
  });

  it('renders custom category marker HTML distinguishing scheduled, unscheduled & stays cleanly', () => {
    const scheduled: MapMarkerItem = {
      id: 's1',
      title: 'Jagdish Temple',
      category: 'spiritual temple',
      lat: 24.5795,
      lng: 73.6838,
      orderNumber: 1,
      markerKind: 'scheduled',
      isMustSee: true,
    };
    const unscheduled: MapMarkerItem = {
      id: 'u1',
      title: 'Sajjangarh Monsoon Palace',
      category: 'heritage fort',
      lat: 24.5934,
      lng: 73.6388,
      markerKind: 'unscheduled',
    };
    const hotel: MapMarkerItem = {
      id: 'h1',
      title: 'The Imperial New Delhi',
      category: 'hotel',
      lat: 28.6254,
      lng: 77.2189,
      markerKind: 'hotel',
    };

    assert.equal(inferMapCategoryBucket(scheduled), 'spiritual');
    assert.equal(inferMapCategoryBucket(unscheduled), 'heritage');
    assert.equal(inferMapCategoryBucket(hotel), 'stay_food');

    const sHtml = buildCustomMarkerHtml(scheduled, { isSelected: true });
    assert.ok(sHtml.includes('>1</span>'));
    assert.ok(sHtml.includes('#FBBF24'));
    const uHtml = buildCustomMarkerHtml(unscheduled);
    assert.ok(uHtml.includes('dashed #ffffff'));
  });

  it('builds Google Maps JS API URL strictly for rendering without extra paid API libraries and honors fallback', () => {
    const url = buildGoogleMapsScriptUrl('TEST_KEY_123');
    assert.ok(url.startsWith('https://maps.googleapis.com/maps/api/js?key=TEST_KEY_123'));
    assert.equal(url.includes('libraries='), false, 'Must not load Places or Routes libraries');
    assert.equal(shouldUseGoogleMaps('', false), false, 'Empty key must trigger existing fallback map');
    assert.equal(shouldUseGoogleMaps('  ', false), false);
    assert.equal(shouldUseGoogleMaps('VALID_KEY', true), false, 'Auth/runtime failure must fall back cleanly');
    assert.equal(shouldUseGoogleMaps('VALID_KEY', false), true);
  });

  it('generates distinct day route colors and SVG numbered pin URIs for Google Maps rendering', () => {
    const dayColors = [1, 2, 3, 4].map((d) => getDayRouteColor(d));
    assert.equal(new Set(dayColors).size, 4, 'Days 1-4 must have distinguishable route colors');
    assert.equal(DAY_ROUTE_COLORS.length >= 7, true);

    const stopPin = buildSvgMarkerDataUri({
      id: 'stop-1',
      title: 'Hawa Mahal',
      lat: 26.9239,
      lng: 75.8267,
      orderNumber: 2,
      badgeLabel: 'D2·2',
      dayNumber: 2,
      dayColor: getDayRouteColor(2),
      markerKind: 'scheduled',
    }, { isSelected: true });
    assert.ok(stopPin.url.startsWith('data:image/svg+xml;charset=UTF-8,'));
    const decodedStop = decodeURIComponent(stopPin.url);
    assert.ok(decodedStop.includes('D2·2'), 'SVG pin must display stop badge label');
    assert.ok(decodedStop.includes(getDayRouteColor(2)), 'SVG pin must use the Day 2 route color');
    assert.ok(decodedStop.includes('#FBBF24'), 'Selected pin must show highlight stroke');

    const unschedPin = buildSvgMarkerDataUri({
      id: 'unsched-1',
      title: 'Nahargarh Fort',
      lat: 26.9373,
      lng: 75.8155,
      markerKind: 'unscheduled',
    });
    assert.ok(decodeURIComponent(unschedPin.url).includes('stroke-dasharray="3 2"'));
  });
});
