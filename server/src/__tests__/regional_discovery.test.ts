import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePoiName,
  computeEffectiveRadiusKm,
  discoverRegionalPois,
  finalizeResearchReport,
} from '../services/planner/regionalDiscoveryService.js';

describe('RegionalDiscoveryService', () => {
  it('normalizes POI names consistently for deduplication', () => {
    assert.equal(normalizePoiName('Panorama Point (Matheran)'), 'panorama point');
    assert.equal(normalizePoiName('  Louisa  Point! '), 'louisa point');
  });

  it('computes dynamic regional radius based on range and trip duration', () => {
    const mainOnly = computeEffectiveRadiusKm({
      destination: 'Matheran',
      coordinates: { lat: 18.99, lng: 73.27 },
      totalDays: 4,
      explorationRange: 'main_only',
    });
    const regional = computeEffectiveRadiusKm({
      destination: 'Matheran',
      coordinates: { lat: 18.99, lng: 73.27 },
      totalDays: 4,
      explorationRange: 'regional_circuit',
    });
    assert.ok(mainOnly <= 12);
    assert.ok(regional >= 45 && regional <= 95);
  });

  it('enforces verification count invariant uniqueCount === acceptedCount + rejectedCount', async () => {
    const result = await discoverRegionalPois({
      destination: 'Matheran',
      coordinates: { lat: 18.9902, lng: 73.27 },
      totalDays: 3,
      interests: ['Nature', 'Scenic'],
      existingPois: [
        {
          id: 'p1',
          name: 'Panorama Point',
          category: 'nature',
          description: 'Scenic sunrise viewpoint in Matheran.',
          coordinates: { lat: 19.015, lng: 73.276 },
          estimatedDurationMinutes: 90,
          entryFeeINR: 0,
          score: 90,
          provenance: {
            source: 'curated',
            verified: true,
            confidence: 0.95,
            retrievedAt: new Date().toISOString(),
            reason: 'Test',
          },
        },
        {
          id: 'p2',
          name: 'Invalid Zero Coords',
          category: 'nature',
          description: 'Invalid test POI.',
          coordinates: { lat: 0, lng: 0 },
          estimatedDurationMinutes: 60,
          entryFeeINR: 0,
          score: 50,
          provenance: {
            source: 'curated',
            verified: false,
            confidence: 0.1,
            retrievedAt: new Date().toISOString(),
            reason: 'Test',
          },
        },
      ],
    });

    assert.equal(
      result.report.uniqueCount,
      result.report.acceptedCount + result.report.rejectedCount
    );
    assert.ok(result.report.rejectedCount >= 1);
    assert.ok(result.pois.length >= 1);
    assert.ok(result.pois[0].weightedScore > 0);

    const finalized = finalizeResearchReport(result.report, 1);
    assert.equal(
      finalized.acceptedCount,
      finalized.scheduledCount + finalized.acceptedUnscheduledCount
    );
  });
});
