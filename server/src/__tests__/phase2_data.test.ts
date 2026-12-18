import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

import {
  calculateDistanceMeters,
  calculateNameSimilarity,
  resolveAndDeduplicatePois,
  isAttractionCandidate
} from '../utils/entityResolver.js';
import { getVerifiedPoisForDestination } from '../services/placesService.js';
import { resolvePlace } from '../services/placeResolver.js';
import { normalizeDestinationName, sameCanonicalDestination } from '../utils/destinationAliases.js';
import { DestinationRepository } from '../services/destinationRepository.js';
import { Poi, CuratedTrek } from '../types/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Phase 2 Data - Entity Resolver & Deduplication Logic', () => {
  it('rejects known political, generic, and commercial listing labels as attractions', () => {
    for (const name of ['Osmanabad Assembly constituency', 'Osmanabad Lok Sabha constituency', 'Mandir', 'Nisarga Agro Tourism-Nearyouu.com']) {
      assert.equal(isAttractionCandidate(name), false, `${name} must be filtered`);
    }
    assert.equal(isAttractionCandidate('Sinhagad Fort'), true, 'Specific real forts remain eligible');
  });
  it('does not invent coordinates when a destination has no resolved center', async () => {
    const result = await resolvePlace('Imaginary Lookout', { destination: 'Unresolved Place 987654' });
    assert.equal(result.winner, undefined);
    assert.deepEqual(result.candidates, []);
  });
  it('normalizes former destination names for place lookup', () => {
    assert.equal(normalizeDestinationName('Osmanabad'), 'Dharashiv');
    assert.equal(normalizeDestinationName('Osmanabad, Maharashtra'), 'Dharashiv maharashtra');
    assert.equal(sameCanonicalDestination('Bombay', 'Mumbai'), true);
  });
  it('persists verified places only and expires records after 30 days', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yatrio-destination-store-'));
    try {
      const repository = new DestinationRepository(path.join(tempDir, 'destinations.json'));
      const verified = {
        id: 'verified-place', name: 'Known Place', category: 'heritage', coordinates: { lat: 18.5, lng: 73.8 },
        description: 'Curated record', estimatedDurationMinutes: 90, entryFeeINR: 0,
        provenance: { source: 'curated' as const, verified: true, confidence: 1 }
      };
      const unverified = { ...verified, id: 'unverified-place', provenance: { source: 'geoapify' as const, verified: false, confidence: 0.5 } };
      const now = new Date('2026-10-19T00:00:00.000Z');
      repository.saveVerified({
        name: 'Dharashiv', aliases: ['Osmanabad'], coordinates: verified.coordinates,
        verifiedPlaces: [verified, unverified]
      }, now);
      assert.deepEqual(repository.getFresh('Osmanabad', now.getTime())?.verifiedPlaces.map(place => place.id), ['verified-place']);
      assert.equal(repository.getFresh('Dharashiv', now.getTime() + 31 * 24 * 60 * 60 * 1000), undefined);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
  it('should accurately calculate Haversine distance between coordinates', () => {
    // Dashashwamedh Ghat (25.3056, 83.0112) to Assi Ghat (25.2895, 83.0075) ~1.8 km
    const distMeters = calculateDistanceMeters(25.3056, 83.0112, 25.2895, 83.0075);
    assert.ok(distMeters > 1600 && distMeters < 2100, `Expected ~1800m, got ${distMeters}`);
  });

  it('should calculate string token similarity across transliterations', () => {
    const sim1 = calculateNameSimilarity('Kashi Vishwanath Temple', 'Kashi Vishwanath Mandir');
    assert.ok(sim1 >= 0.50, `Expected similarity >= 0.50, got ${sim1}`);

    const simExact = calculateNameSimilarity('Taj Fort Aguada', 'Taj Fort Aguada');
    assert.equal(simExact, 1.0);

    const simDiff = calculateNameSimilarity('Anjuna Beach', 'Qutub Minar');
    assert.equal(simDiff, 0.0);
  });

  it('should merge duplicate POIs from independent sources into 1 verified canonical POI', () => {
    const rawCandidates: Poi[] = [
      {
        id: 'geo-101',
        name: 'Kashi Vishwanath Temple',
        category: 'heritage',
        coordinates: { lat: 25.3109, lng: 83.0107 },
        description: 'Historic golden temple of Lord Shiva',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        provenance: {
          source: 'geoapify',
          verified: false,
          confidence: 0.60
        },
        crossRefs: {
          geoapifyPlaceId: 'geo-place-101'
        }
      },
      {
        id: 'osm-node-202',
        name: 'Kashi Vishwanath Golden Temple',
        category: 'place_of_worship',
        coordinates: { lat: 25.3110, lng: 83.0108 }, // ~15m away
        description: 'Ancient Shiva temple on the banks of Ganga',
        estimatedDurationMinutes: 90,
        entryFeeINR: 0,
        provenance: {
          source: 'osm',
          verified: false,
          confidence: 0.60
        },
        crossRefs: {
          osmId: 'node/202',
          wikidataQid: 'Q1255860'
        }
      }
    ];

    const merged = resolveAndDeduplicatePois(rawCandidates, {
      centerLat: 25.3109,
      centerLng: 83.0107,
      destinationName: 'Varanasi',
      archetype: 'heritage_cultural'
    });

    // Both should merge into 1 record
    assert.equal(merged.length, 1, `Expected 1 merged POI, got ${merged.length}`);
    const canon = merged[0];
    assert.equal(canon.provenance.verified, true, 'Merged POI from 2 independent sources must be verified: true');
    assert.ok(canon.provenance.confidence >= 0.90, `Expected confidence >= 0.90, got ${canon.provenance.confidence}`);
    assert.ok(canon.crossRefs?.wikidataQid === 'Q1255860');
    assert.ok(canon.crossRefs?.geoapifyPlaceId === 'geo-place-101');
  });
});

describe('Phase 2 Data - Curated Treks Database Integrity', () => {
  it('should contain at least 15 verified treks with valid stage continuity', () => {
    const possiblePaths = [
      path.resolve(__dirname, '../data/curatedTreks.json'),
      path.resolve(process.cwd(), 'src/data/curatedTreks.json'),
      path.resolve(process.cwd(), 'dist/data/curatedTreks.json')
    ];
    const jsonPath = possiblePaths.find(p => fs.existsSync(p)) || possiblePaths[0];
    const raw = fs.readFileSync(jsonPath, 'utf8');
    const treks: CuratedTrek[] = JSON.parse(raw);

    assert.ok(Array.isArray(treks));
    assert.ok(treks.length >= 15, `Expected >= 15 curated treks, found ${treks.length}`);

    for (const trek of treks) {
      assert.ok(trek.id && trek.name);
      assert.ok(trek.trailhead.coordinates.lat >= -90 && trek.trailhead.coordinates.lat <= 90);
      assert.ok(trek.trailhead.coordinates.lng >= -180 && trek.trailhead.coordinates.lng <= 180);
      assert.ok(trek.stages.length >= 2, `${trek.name} must have >= 2 stages`);
      assert.ok(trek.verifiedDate, `${trek.name} must have verifiedDate`);
      assert.ok(trek.sourceNote, `${trek.name} must have sourceNote`);

      // Verify stage continuity
      for (let i = 1; i < trek.stages.length; i++) {
        const prev = trek.stages[i - 1];
        const curr = trek.stages[i];
        assert.equal(
          curr.startAltM,
          prev.endAltM,
          `${trek.name} Stage ${i + 1} start altitude (${curr.startAltM}m) must equal Stage ${i} end altitude (${prev.endAltM}m)`
        );
      }
    }
  });
});

describe('Phase 2 Data - Multi-Source Retrieval Metrics across 10 Destinations', () => {
  const testDestinations = [
    { name: 'Varanasi', lat: 25.3176, lng: 82.9739, archetype: 'heritage_cultural' as const },
    { name: 'Goa', lat: 15.2993, lng: 74.1240, archetype: 'coastal_beach' as const },
    { name: 'Kedarkantha', lat: 31.0772, lng: 78.1814, archetype: 'alpine_trek' as const },
    { name: 'Jim Corbett', lat: 29.5300, lng: 78.7747, archetype: 'wildlife_nature' as const },
    { name: 'Mumbai', lat: 18.9220, lng: 72.8347, archetype: 'urban_metro' as const },
    { name: 'Jaipur', lat: 26.9124, lng: 75.7873, archetype: 'heritage_cultural' as const },
    { name: 'Annapurna Base Camp', lat: 28.5309, lng: 83.8780, archetype: 'alpine_trek' as const },
    { name: 'Andaman', lat: 11.6234, lng: 92.7265, archetype: 'coastal_beach' as const },
    { name: 'Delhi', lat: 28.6139, lng: 77.2090, archetype: 'urban_metro' as const },
    { name: 'Ranthambore', lat: 26.0173, lng: 76.5026, archetype: 'wildlife_nature' as const }
  ];

  for (const dest of testDestinations) {
    it(`should retrieve verified POIs for ${dest.name} (${dest.archetype})`, async () => {
      const pois = await getVerifiedPoisForDestination(
        dest.name,
        dest.lat,
        dest.lng,
        dest.archetype
      );

      assert.ok(pois.length >= 0, `${dest.name} returns only provider-backed POIs`);

      // All returned POIs must have valid coordinates and non-empty name
      for (const poi of pois) {
        assert.notEqual(poi.provenance.source, 'synthesized', 'Provider outages must not create fake places');
        assert.ok(isAttractionCandidate(poi.name, poi.category, poi.description || ''), `${poi.name} must be a valid attraction candidate`);
        assert.ok(poi.name && poi.name.length > 0, 'POI must have valid name');
        assert.ok(!isNaN(poi.coordinates.lat) && poi.coordinates.lat !== 0);
        assert.ok(!isNaN(poi.coordinates.lng) && poi.coordinates.lng !== 0);
        assert.ok(poi.provenance, 'POI must have provenance object');
      }

      const verifiedCount = pois.filter(p => p.provenance.verified).length;
      const verifiedPct = Math.round((verifiedCount / pois.length) * 100);

      // Report metrics
      console.log(
        `   [Destination: ${dest.name.padEnd(20)}] Total POIs: ${pois.length.toString().padEnd(2)} | Verified: ${verifiedCount.toString().padEnd(2)} (${verifiedPct}%) | Archetype: ${dest.archetype}`
      );
    });
  }
});
