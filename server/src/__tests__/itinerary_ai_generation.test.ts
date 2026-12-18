import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { aiUserStatus, aiHealthState, resetBreakerStateForTest } from '../services/ai/aiClient.js';
import { normalizeTripRequest } from '../utils/requestParser.js';
import { generateVerifiedThreePlans } from '../services/planner/index.js';

describe('AI Trip-Planning & Itinerary Generation Tests', () => {

  it('1. aiUserStatus correctly reports available: true when AI is operational without error', () => {
    resetBreakerStateForTest();
    process.env.GEMINI_API_KEY = 'test-key';
    const status = aiUserStatus();
    assert.equal(status.available, true, 'aiUserStatus() without errors must report available: true');
    assert.equal(status.reason, null);

    // Error state tests
    const quotaStatus = aiUserStatus({ kind: 'QUOTA_DAILY', resetsAt: new Date(Date.now() + 10 * 3600000).toISOString() });
    assert.equal(quotaStatus.available, false);
    assert.equal(quotaStatus.reason, 'quota_daily');

    const overloadedStatus = aiUserStatus({ kind: 'OVERLOADED' });
    assert.equal(overloadedStatus.available, false);
    assert.equal(overloadedStatus.reason, 'overloaded');
    assert.match(overloadedStatus.message, /AI is busy; retrying/);

    const configStatus = aiUserStatus({ kind: 'CONFIG' });
    assert.equal(configStatus.available, false);
    assert.equal(configStatus.reason, 'config');
  });

  it('2. normalizeTripRequest sanitizes synonyms for budgetTier and pace without crashing Zod', () => {
    const parsed1 = normalizeTripRequest({
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      budgetTier: 'mid-range' as any,
      pace: 'chill' as any
    });
    assert.equal(parsed1.budgetTier, 'moderate');
    assert.equal(parsed1.pace, 'relaxed');

    const parsed2 = normalizeTripRequest({
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      budgetTier: 'cheap / backpacker' as any,
      pace: 'fast-paced' as any
    });
    assert.equal(parsed2.budgetTier, 'budget');
    assert.equal(parsed2.pace, 'packed');
  });

  it('3. generateVerifiedThreePlans gracefully falls back with clearly labeled warnings when AI key is missing', async () => {
    const originalKey = process.env.GEMINI_API_KEY;
    try {
      delete process.env.GEMINI_API_KEY;
      const res = await generateVerifiedThreePlans({
        destination: 'Dharashiv',
        startingCity: 'Pune',
        travelStyle: 'Cultural',
        startDate: '2026-11-01',
        endDate: '2026-11-02',
        travellersCount: 2,
        pace: 'balanced'
      });

      assert.equal(res.ai?.available, false, 'Must report ai.available: false');
      assert.equal(res.ai?.reason, 'config');
      assert.equal(res.recommended.isAiGenerated, false);
      assert.equal(res.recommended.generation?.usedFallback, true);
      assert.ok(
        res.recommended.generation?.warnings?.includes('AI unavailable: basic verified plan'),
        'Must include explicit fallback warning'
      );
      assert.equal(res.recommended.days.length, 2);
    } finally {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

});
