import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeDestinationName } from '../utils/destinationAliases.js';
import { resolveDestination } from '../services/disambiguationService.js';
import { resolveDestinationGeography } from '../services/planner/destinationResolver.js';
import {
  destinationRepository,
  DestinationKnowledgeRecord,
  normalizedKey,
  DATA_VERSION
} from '../services/destinationRepository.js';
import { isAdministrativeOrBannedEntity } from '../services/planner/placeVerifier.js';
import { getSmallDestinationPolicy } from '../services/planner/smallDestinationPolicy.js';
import { generateVerifiedThreePlans } from '../services/planner/index.js';
import { Poi } from '../types/index.js';

describe('Phase 5 - Destination Knowledge Store, Disambiguation & Worldwide Coverage', () => {

  describe('5.1: Worldwide Renamed Cities & Historical Aliases', () => {
    const historicalRenamings = [
      { input: 'Osmanabad', expectedCanonical: 'Dharashiv' },
      { input: 'dharashiv', expectedCanonical: 'Dharashiv' },
      { input: 'Bombay', expectedCanonical: 'Mumbai' },
      { input: 'mumbai', expectedCanonical: 'Mumbai' },
      { input: 'Madras', expectedCanonical: 'Chennai' },
      { input: 'chennai', expectedCanonical: 'Chennai' },
      { input: 'Calcutta', expectedCanonical: 'Kolkata' },
      { input: 'kolkata', expectedCanonical: 'Kolkata' },
      { input: 'Bangalore', expectedCanonical: 'Bengaluru' },
      { input: 'bengaluru', expectedCanonical: 'Bengaluru' },
      { input: 'Banaras', expectedCanonical: 'Varanasi' },
      { input: 'Kashi', expectedCanonical: 'Varanasi' },
      { input: 'Benares', expectedCanonical: 'Varanasi' },
      { input: 'Poona', expectedCanonical: 'Pune' },
      { input: 'pune', expectedCanonical: 'Pune' },
      { input: 'Cochin', expectedCanonical: 'Kochi' },
      { input: 'kochi', expectedCanonical: 'Kochi' },
      { input: 'Peking', expectedCanonical: 'Beijing' },
      { input: 'beijing', expectedCanonical: 'Beijing' },
      { input: 'Saigon', expectedCanonical: 'Ho Chi Minh City' },
      { input: 'ho chi minh', expectedCanonical: 'Ho Chi Minh City' },
      { input: 'Canton', expectedCanonical: 'Guangzhou' },
      { input: 'guangzhou', expectedCanonical: 'Guangzhou' },
      { input: 'Rangoon', expectedCanonical: 'Yangon' },
      { input: 'yangon', expectedCanonical: 'Yangon' },
      { input: 'Constantinople', expectedCanonical: 'Istanbul' },
      { input: 'byzantium', expectedCanonical: 'Istanbul' },
      { input: 'Baroda', expectedCanonical: 'Vadodara' },
      { input: 'vadodara', expectedCanonical: 'Vadodara' },
      { input: 'Trivandrum', expectedCanonical: 'Thiruvananthapuram' },
      { input: 'thiruvananthapuram', expectedCanonical: 'Thiruvananthapuram' },
      { input: 'Aurangabad', expectedCanonical: 'Chhatrapati Sambhajinagar' }
    ];

    for (const { input, expectedCanonical } of historicalRenamings) {
      it(`normalizes historical/alternate alias "${input}" -> "${expectedCanonical}"`, () => {
        const canonical = normalizeDestinationName(input);
        assert.equal(canonical, expectedCanonical, `Expected "${input}" to normalize to "${expectedCanonical}"`);
      });
    }

    it('resolves historical destination geography with former names, currency, and driving side', async () => {
      const peking = await resolveDestinationGeography('Peking');
      assert.equal(peking.canonicalName, 'Beijing');
      assert.ok(peking.formerOrAlternateNames.includes('Peking'));
      assert.equal(peking.countryCode, 'CN');
      assert.equal(peking.currency.currency, 'CNY');
      assert.equal(peking.drivingSide, 'right');
      assert.ok(peking.transitNorms.includes('High-Speed Rail') || peking.transitNorms.includes('Subway / Metro'));

      const saigon = await resolveDestinationGeography('Saigon');
      assert.equal(saigon.canonicalName, 'Ho Chi Minh City');
      assert.ok(saigon.formerOrAlternateNames.includes('Saigon'));
      assert.equal(saigon.countryCode, 'VN');
      assert.equal(saigon.currency.currency, 'VND');

      const dharashiv = await resolveDestinationGeography('Osmanabad');
      assert.equal(dharashiv.canonicalName, 'Dharashiv');
      assert.ok(dharashiv.formerOrAlternateNames.includes('Osmanabad'));
      assert.equal(dharashiv.countryCode, 'IN');
    });
  });

  describe('5.1: Same-Named Disambiguation (Return Candidates when Ambiguous, Default to Canonical when Obvious)', () => {
    it('returns candidates when ambiguous: "Hyderabad"', () => {
      const res = resolveDestination('Hyderabad');
      assert.equal(res.needsDisambiguation, true);
      assert.ok(res.options && res.options.length >= 2);
      assert.ok(res.options.some(o => o.country === 'India' && o.state === 'Telangana'));
      assert.ok(res.options.some(o => o.country === 'Pakistan' && o.state === 'Sindh'));
    });

    it('defaults to canonical when obvious: "Hyderabad, India" and "Hyderabad, Pakistan"', () => {
      const resIndia = resolveDestination('Hyderabad, India');
      assert.equal(resIndia.needsDisambiguation, false);
      assert.ok(resIndia.canonicalName.toLowerCase().includes('hyderabad'));

      const resPak = resolveDestination('Hyderabad, Pakistan');
      assert.equal(resPak.needsDisambiguation, false);
      assert.ok(resPak.canonicalName.toLowerCase().includes('hyderabad'));
    });

    it('returns candidates when ambiguous: "Paris"', () => {
      const res = resolveDestination('Paris');
      assert.equal(res.needsDisambiguation, true);
      assert.ok(res.options && res.options.length >= 2);
      assert.ok(res.options.some(o => o.country === 'France'));
      assert.ok(res.options.some(o => o.country === 'United States' && o.state === 'Texas'));
    });

    it('defaults to canonical when obvious: "Paris, France" and "Paris, Texas"', () => {
      const resFrance = resolveDestination('Paris, France');
      assert.equal(resFrance.needsDisambiguation, false);
      assert.equal(resFrance.canonicalName, 'Paris');

      const resTexas = resolveDestination('Paris, Texas');
      assert.equal(resTexas.needsDisambiguation, false);
      assert.ok(resTexas.canonicalName.includes('Texas'));
    });

    it('returns candidates when ambiguous: "London"', () => {
      const res = resolveDestination('London');
      assert.equal(res.needsDisambiguation, true);
      assert.ok(res.options && res.options.length >= 2);
      assert.ok(res.options.some(o => o.country === 'United Kingdom'));
      assert.ok(res.options.some(o => o.country === 'Canada' && o.state === 'Ontario'));
    });

    it('defaults to canonical when obvious: "London, UK" and "London, Ontario"', () => {
      const resUK = resolveDestination('London, UK');
      assert.equal(resUK.needsDisambiguation, false);
      assert.equal(resUK.canonicalName, 'London');

      const resCanada = resolveDestination('London, Ontario');
      assert.equal(resCanada.needsDisambiguation, false);
      assert.ok(resCanada.canonicalName.includes('Ontario'));
    });

    it('returns candidates for ambiguous "Aurangabad" and resolves obvious "Aurangabad, Maharashtra"', () => {
      const ambiguous = resolveDestination('Aurangabad');
      assert.equal(ambiguous.needsDisambiguation, true);

      const obvious = resolveDestination('Aurangabad, Maharashtra');
      assert.equal(obvious.needsDisambiguation, false);
      assert.ok(obvious.canonicalName.includes('Chhatrapati Sambhajinagar'));
    });
  });

  describe('5.2: Destination Knowledge Store (Per-Destination File Store at data/destinations/<slug>.json)', () => {
    const testSlug = `test-dest-${Date.now()}`;
    const testRecord: DestinationKnowledgeRecord = {
      canonicalId: testSlug,
      canonicalName: 'Test Destination City',
      localNames: ['Test Nagar', 'परीक्षण नगर'],
      formerNames: ['Old Test Town'],
      country: 'India',
      countryCode: 'IN',
      adminArea: 'Maharashtra',
      coordinates: { lat: 18.5204, lng: 73.8567 },
      bbox: [73.7, 18.4, 74.0, 18.7],
      timezone: 'Asia/Kolkata',
      currency: { currency: 'INR', symbol: '₹' },
      drivingSide: 'left',
      language: 'en',
      archetype: 'heritage_cultural',
      transitNorms: ['Metro', 'Cab', 'Auto-Rickshaw', 'Walking'],
      verifiedPlaces: [
        {
          id: `test-poi-1-${Date.now()}`,
          name: 'Historic Heritage Palace',
          category: 'heritage',
          archetype: 'heritage_cultural',
          coordinates: { lat: 18.5196, lng: 73.8553 },
          description: 'Verified historic monument with preserved royal courts.',
          estimatedDurationMinutes: 120,
          entryFeeINR: 50,
          provenance: {
            source: 'curated',
            verified: true,
            confidence: 1.0,
            lastVerified: new Date().toISOString()
          }
        },
        {
          id: `test-poi-unverified-${Date.now()}`,
          name: 'Unverified Rumor Spot',
          category: 'attraction',
          archetype: 'heritage_cultural',
          coordinates: { lat: 18.5250, lng: 73.8500 },
          description: 'A rumored scenic viewpoint not yet verified.',
          estimatedDurationMinutes: 60,
          entryFeeINR: 0,
          provenance: {
            source: 'synthesized',
            verified: false,
            confidence: 0.30,
            lastVerified: new Date().toISOString()
          }
        }
      ],
      stayAreas: [
        { name: 'Old Town Quarter', description: 'Central historic district', suitableFor: 'heritage' }
      ],
      meals: [
        { dishOrCuisine: 'Authentic Maharashtrian Thali', restaurantName: 'Shreyas', areaName: 'Deccan', estimatedCost: 350 }
      ],
      dataVersion: DATA_VERSION,
      updatedAt: new Date().toISOString(),
      ttl: 30 * 24 * 60 * 60 * 1000
    };

    it('persists destination record to data/destinations/<slug>.json with complete schema', () => {
      destinationRepository.save(testRecord);
      const filePath = destinationRepository.getDestinationFilePath(testSlug);
      assert.ok(fs.existsSync(filePath), `Expected file to exist at ${filePath}`);

      const savedJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      assert.equal(savedJson.canonicalId, testSlug);
      assert.equal(savedJson.canonicalName, 'Test Destination City');
      assert.equal(savedJson.countryCode, 'IN');
      assert.equal(savedJson.currency.currency, 'INR');
      assert.equal(savedJson.drivingSide, 'left');
      assert.equal(savedJson.dataVersion, DATA_VERSION);
    });

    it('retrieves fresh record from getFresh() and strictly filters out unverified places', () => {
      const fresh = destinationRepository.getFresh(testSlug);
      assert.ok(fresh, 'Must return fresh record from per-destination slug file');
      assert.equal(fresh.canonicalId, testSlug);
      assert.equal(fresh.verifiedPlaces.length, 1, 'Must strictly exclude unverified place');
      assert.equal(fresh.verifiedPlaces[0].name, 'Historic Heritage Palace');
      assert.equal(fresh.verifiedPlaces[0].provenance?.verified, true);
    });

    it('rejects stale records where age exceeds TTL', () => {
      const staleSlug = `stale-dest-${Date.now()}`;
      const staleRecord: DestinationKnowledgeRecord = {
        ...testRecord,
        canonicalId: staleSlug,
        canonicalName: 'Stale City',
        updatedAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(), // 40 days ago
        ttl: 10 * 24 * 60 * 60 * 1000 // 10 days TTL
      };
      destinationRepository.save(staleRecord);

      const retrieved = destinationRepository.getFresh(staleSlug);
      assert.equal(retrieved, undefined, 'Must reject stale record that exceeds TTL');
    });

    it('listAll() includes records from destinations directory', () => {
      const all = destinationRepository.listAll();
      assert.ok(Array.isArray(all), 'listAll() must return an array');
      assert.ok(all.some(r => r.canonicalId === testSlug), 'Must include saved test record');
    });
  });

  describe('5.3: Small / Remote Destination Policy', () => {
    it('strictly forbids synthesized trek-filler waypoints in ordinary towns', () => {
      const fakeWaypoints = [
        'Bhoom Trailhead & Forest Checkpost',
        'Trailhead & Forest Checkpost',
        'Ridge Viewpoint & Rest Halt',
        'Upper Settlement & Teahouse Camp'
      ];

      for (const fakeName of fakeWaypoints) {
        const check = isAdministrativeOrBannedEntity(fakeName);
        assert.equal(check.isBanned, true, `Expected fake waypoint "${fakeName}" to be banned`);
        assert.ok(check.reason?.includes('Synthesized trek waypoint filler'), `Expected explicit reason, got: ${check.reason}`);
      }
    });

    it('enforces small destination policy for Dharashiv: provides real nearby excursions (Tuljapur, Solapur) and exact capacity explanation', () => {
      const policy = getSmallDestinationPolicy('Dharashiv', 3, 2);
      assert.equal(policy.isSmallDestination, true);
      assert.equal(policy.capacityDays, 2);
      assert.ok(policy.nearbyDayTrips.length >= 2, 'Must provide real nearby verified excursions');

      // Verify excursions are real places with explicit travel distances
      const tuljapur = policy.nearbyDayTrips.find(t => t.name.includes('Tuljapur'));
      assert.ok(tuljapur, 'Must include Tuljapur excursion');
      assert.ok(tuljapur.description.includes('42 km') || tuljapur.tips?.[0]?.includes('42 km'));

      const solapur = policy.nearbyDayTrips.find(t => t.name.includes('Solapur'));
      assert.ok(solapur, 'Must include Solapur excursion');

      // Exact user-facing explanation required by specification
      assert.equal(
        policy.explanation,
        'Dharashiv has enough sights for 1-2 days; for a 3-day trip, we recommend adding nearby Solapur or Tuljapur (45 km away).'
      );
    });

    it('enforces small destination policy for Bhoom: provides real nearby day trips (Paranda Fort, Yedshi Ramling Ghat)', () => {
      const policy = getSmallDestinationPolicy('Bhoom', 2, 1);
      assert.equal(policy.isSmallDestination, true);
      assert.equal(policy.capacityDays, 1);
      assert.ok(policy.nearbyDayTrips.length >= 2);

      const paranda = policy.nearbyDayTrips.find(t => t.name.includes('Paranda Fort'));
      assert.ok(paranda, 'Must include Paranda Fort excursion (25 km)');
      assert.equal(paranda.provenance?.verified, true);

      const yedshi = policy.nearbyDayTrips.find(t => t.name.includes('Yedshi Ramling Ghat'));
      assert.ok(yedshi, 'Must include Yedshi Ramling Ghat Wildlife Sanctuary excursion');

      assert.ok(policy.explanation?.includes('Paranda Fort') || policy.explanation?.includes('Yedshi Ramling Ghat'));
    });

    it('enforces small destination policy for Bamnoli: provides real excursions (Kaas, Tapola, Vasota)', () => {
      const policy = getSmallDestinationPolicy('Bamnoli', 2, 1);
      assert.equal(policy.isSmallDestination, true);
      assert.ok(policy.nearbyDayTrips.some(t => t.name.includes('Kaas Plateau')));
      assert.ok(policy.nearbyDayTrips.some(t => t.name.includes('Tapola')));
      assert.ok(policy.nearbyDayTrips.some(t => t.name.includes('Vasota Fort')));
    });

    it('end-to-end plan generation in degraded mode contains "AI unavailable: basic verified plan" and honest small destination notes', async () => {
      // Temporarily unset GEMINI_API_KEY to test honest degraded mode
      const origKey = process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      try {
        const result = await generateVerifiedThreePlans({
          startingCity: 'Pune',
          destination: 'Dharashiv',
          startDate: '2026-11-01',
          endDate: '2026-11-03',
          travellersCount: 2,
          travelStyle: 'Cultural',
          pace: 'balanced',
          accommodationTier: 'budget'
        });

        assert.equal(result.ai?.available, false);
        assert.ok(
          result.recommended.generation?.warnings?.includes('AI unavailable: basic verified plan'),
          'Must display "AI unavailable: basic verified plan" badge in degraded mode'
        );

        // Verify zero fake waypoints anywhere in recommended plan activities
        const allTitles = result.recommended.days.flatMap(d => d.activities.map(a => a.title));
        assert.ok(
          allTitles.every(t => !/trailhead|forest checkpost|ridge viewpoint/i.test(t)),
          'Zero synthesized waypoints allowed in plan'
        );

        // Check user explanation present in warnings or sparseDayNotice
        const hasExplanation = result.recommended.generation?.warnings?.some(w =>
          w.includes('Dharashiv has enough sights') || w.includes('Solapur or Tuljapur')
        );
        assert.ok(hasExplanation, 'Plan warnings must explain Dharashiv capacity and suggest Solapur/Tuljapur');
      } finally {
        if (origKey) process.env.GEMINI_API_KEY = origKey;
      }
    });
  });

});
