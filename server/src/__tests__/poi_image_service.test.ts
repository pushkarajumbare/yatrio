import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeImageMatchConfidence } from '../services/planner/poiImageService.js';

describe('PoiImageService', () => {
  it('scores exact attraction + city matches above threshold', () => {
    const score = computeImageMatchConfidence(
      'Charlotte Lake',
      'Matheran',
      'Charlotte Lake, Matheran, Maharashtra',
      'View of Charlotte Lake in Matheran hill station'
    );
    assert.ok(score >= 0.7);
  });

  it('rejects unrelated images with low confidence', () => {
    const score = computeImageMatchConfidence(
      'Shaniwar Wada',
      'Pune',
      'Eiffel Tower Paris Sunset',
      'Paris landmark'
    );
    assert.ok(score < 0.45);
  });
});
