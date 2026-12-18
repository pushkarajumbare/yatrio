import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAllowedEntitiesList,
  applyHallucinationGuard,
  enrichItineraryWithGemini
} from '../services/aiEnricher.js';
import { generateDeterministicPlans } from '../services/deterministicPlanner.js';
import { normalizeTripRequest } from '../utils/requestParser.js';

describe('Phase 4 AI + Guards - Hallucination Guard & Entity Allowlist', () => {
  it('should intercept unrecognized / invented places and fallback cleanly', async () => {
    const req = normalizeTripRequest({
      destination: 'Kedarkantha',
      startDate: '2026-12-10',
      totalDays: 5
    });

    const deterministic = await generateDeterministicPlans(req);
    const allowlist = buildAllowedEntitiesList(deterministic.plans.recommended);

    const hallucinatedText = 'Stop at the newly opened Grand Luxury Resort & Spa for a gourmet buffet before heading to the Crystal Cave Viewpoint.';
    const fallbackText = 'Continue along the scenic snow trail surrounded by pine forests.';

    const result = applyHallucinationGuard(hallucinatedText, allowlist, fallbackText);

    assert.equal(result.hadHallucination, true, 'Must detect hallucinated places');
    assert.equal(result.cleanText, fallbackText, 'Must revert to safe fallback text');
    assert.ok(result.rejectedSpans.length > 0);
  });

  it('should allow legitimate descriptions containing only allowed entities', async () => {
    const req = normalizeTripRequest({
      destination: 'Varanasi',
      startDate: '2026-11-12',
      totalDays: 3
    });

    const deterministic = await generateDeterministicPlans(req);
    const allowlist = buildAllowedEntitiesList(deterministic.plans.recommended);

    const validText = 'Experience the evening spiritual atmosphere along the sacred ghats with river breezes and peaceful chanting.';
    const fallbackText = 'Default ghat walk.';

    const result = applyHallucinationGuard(validText, allowlist, fallbackText);

    assert.equal(result.hadHallucination, false);
    assert.equal(result.cleanText, validText);
    assert.equal(result.rejectedSpans.length, 0);
  });
});

describe('Phase 4 AI + Guards - Deterministic Fallback & Zero AI-Lie Integrity', () => {
  it('should return 100% deterministic plan marked source="deterministic" when Gemini is offline', async () => {
    // Temporarily unset GEMINI_API_KEY to simulate offline / rate-limited scenario
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const req = normalizeTripRequest({
        destination: 'Kedarkantha',
        startDate: '2026-12-10',
        totalDays: 5
      });

      const deterministic = await generateDeterministicPlans(req);
      const enrichment = await enrichItineraryWithGemini(deterministic.plans.recommended, 'alpine_trek');

      assert.equal(enrichment.usedFallback, true);
      assert.equal(enrichment.source, 'deterministic');
      assert.equal(enrichment.enrichedItinerary.isAiGenerated, false, 'Fallback plan must NEVER be labeled AI-generated');
      assert.equal(enrichment.enrichedItinerary.generation?.source, 'deterministic');
    } finally {
      if (prevKey) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
