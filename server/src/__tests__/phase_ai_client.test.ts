import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import axios from 'axios';
import {
  callGemini,
  classifyAiError,
  aiHealthState,
  aiUserStatus,
  isModelBlocked,
  resetBreakerStateForTest
} from '../services/ai/aiClient.js';
import { runAgentConversation } from '../services/agent/agentLoop.js';
import { tripsStore } from '../services/tripsStore.js';
import { Itinerary } from '../types/index.js';

const breakerPath = path.resolve(process.cwd(), 'data', 'ai_breaker_state.json');
let originalBreaker: string | undefined;
let originalModel: string | undefined;
let originalFallbacks: string | undefined;
let originalApiKey: string | undefined;
let originalPost: typeof axios.post;

beforeEach(() => {
  originalBreaker = fs.existsSync(breakerPath) ? fs.readFileSync(breakerPath, 'utf8') : undefined;
  originalModel = process.env.GEMINI_MODEL;
  originalFallbacks = process.env.GEMINI_FALLBACK_MODELS;
  originalApiKey = process.env.GEMINI_API_KEY;
  originalPost = axios.post;
  resetBreakerStateForTest();
});

afterEach(() => {
  (axios as any).post = originalPost;
  if (originalModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = originalModel;
  if (originalFallbacks === undefined) delete process.env.GEMINI_FALLBACK_MODELS; else process.env.GEMINI_FALLBACK_MODELS = originalFallbacks;
  if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalApiKey;
  if (originalBreaker === undefined) {
    try { fs.unlinkSync(breakerPath); } catch { /* Nothing to restore. */ }
  } else {
    fs.mkdirSync(path.dirname(breakerPath), { recursive: true });
    fs.writeFileSync(breakerPath, originalBreaker, 'utf8');
  }
  resetBreakerStateForTest();
});

describe('Phase 1 - AI Reliability and Quota Budget (aiClient)', () => {
  it('1.1 & 1.2: classifies daily quota from Google RPC details and persists breaker until resetsAt', () => {
    const rpcError = {
      response: {
        status: 429,
        data: {
          error: {
            code: 429,
            message: 'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests\nPlease retry in 19h19m28s.',
            status: 'RESOURCE_EXHAUSTED',
            details: [
              {
                '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
                violations: [
                  {
                    quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
                    quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'
                  }
                ]
              },
              {
                '@type': 'type.googleapis.com/google.rpc.RetryInfo',
                retryDelay: '69568s'
              }
            ]
          }
        }
      }
    };

    const error = classifyAiError(rpcError, 'gemini-3.8-flash');
    assert.equal(error.kind, 'QUOTA_DAILY');
    assert.equal(error.retryAfterSec, 69568);
    assert.ok(error.resetsAt);
    assert.equal(isModelBlocked('gemini-3.8-flash'), true);

    // Verify breaker persistence
    assert.ok(fs.existsSync(breakerPath));
    const saved = JSON.parse(fs.readFileSync(breakerPath, 'utf8'));
    assert.ok(saved['gemini-3.8-flash'] > Date.now());
  });

  it('1.2: distinguishes rate limit minute, overloaded, config, and safety blocks', () => {
    assert.equal(classifyAiError({ response: { status: 429, data: { error: { message: 'retry in 10s' } } } }, 'minute-test').kind, 'RATE_LIMIT_MINUTE');
    assert.equal(classifyAiError({ response: { status: 503, data: { error: { message: 'high demand' } } } }, 'busy-test').kind, 'OVERLOADED');
    assert.equal(classifyAiError({ response: { status: 500, data: { error: { message: 'internal error' } } } }, 'server-err').kind, 'OVERLOADED');
    assert.equal(classifyAiError({ response: { status: 401, data: { error: { message: 'API_KEY_INVALID' } } } }, 'config-test').kind, 'CONFIG');
    assert.equal(classifyAiError({ response: { status: 400, data: { error: { message: 'SAFETY: blocked by filter' } } } }, 'safety-test').kind, 'BLOCKED');
  });

  it('1.1 & 1.2: tries configured models in fallback order and skips quota-exhausted models', async () => {
    const primary = `primary-${Date.now()}`;
    const fallback1 = `fallback-1-${Date.now()}`;
    const fallback2 = `fallback-2-${Date.now()}`;

    process.env.GEMINI_MODEL = primary;
    process.env.GEMINI_FALLBACK_MODELS = `${fallback1},${fallback2}`;
    process.env.GEMINI_API_KEY = 'test-key';

    const attempted: string[] = [];
    (axios as any).post = async (url: string) => {
      attempted.push(url);
      if (url.includes(primary)) {
        // Daily quota exhaustion on primary
        throw {
          response: {
            status: 429,
            data: { error: { message: 'free_tier_requests daily limit exceeded; retry in ~16h' } }
          }
        };
      }
      if (url.includes(fallback1)) {
        // 503 overloaded on fallback1
        throw {
          response: {
            status: 503,
            data: { error: { message: 'High demand; overloaded' } }
          }
        };
      }
      // fallback2 succeeds
      return { status: 200, data: { candidates: [{ content: { parts: [{ text: 'SUCCESS_FALLBACK_2' }] } }] } };
    };

    const res = await callGemini<{ candidates: any[] }>({ purpose: 'chat', payload: {} });
    assert.equal(res.model, fallback2);
    assert.equal(isModelBlocked(primary), true, 'Primary must be locked in breaker');

    // On subsequent call, primary should be skipped immediately without network request
    const secondAttempted: string[] = [];
    (axios as any).post = async (url: string) => {
      secondAttempted.push(url);
      return { status: 200, data: { candidates: [{ content: { parts: [{ text: 'QUICK_SUCCESS' }] } }] } };
    };

    const res2 = await callGemini<{ candidates: any[] }>({ purpose: 'chat', payload: {} });
    assert.ok(!secondAttempted.some(u => u.includes(primary)), 'Must skip blocked primary model');
  });

  it('1.1 & 1.3: automatically injects schema into generationConfig when provided', async () => {
    process.env.GEMINI_MODEL = 'test-schema-model';
    process.env.GEMINI_API_KEY = 'test-key';

    let capturedPayload: any = null;
    (axios as any).post = async (_url: string, payload: any) => {
      capturedPayload = payload;
      return { status: 200, data: { candidates: [{ content: { parts: [{ text: '{"places":[]}' }] } }] } };
    };

    const dummySchema = { type: 'OBJECT', properties: { places: { type: 'ARRAY' } } };
    await callGemini({ purpose: 'planner', payload: { contents: [] }, schema: dummySchema, parseJson: true });

    assert.ok(capturedPayload);
    assert.deepEqual(capturedPayload.generationConfig.responseSchema, dummySchema);
    assert.equal(capturedPayload.generationConfig.responseMimeType, 'application/json');
  });

  it('1.3: prioritizes lite models for classification and parsing purposes', async () => {
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
    process.env.GEMINI_FALLBACK_MODELS = 'gemini-2.5-flash-lite,gemini-2.0-flash';
    process.env.GEMINI_API_KEY = 'test-key';

    let calledModelUrl = '';
    (axios as any).post = async (url: string) => {
      calledModelUrl = url;
      return { status: 200, data: { candidates: [{ content: { parts: [{ text: 'OK' }] } }] } };
    };

    await callGemini({ purpose: 'classification', payload: {} });
    assert.ok(calledModelUrl.includes('gemini-2.5-flash-lite'), 'Must pick lite model first for classification');
  });

  it('1.4: reports cause-specific user status and health diagnostics', () => {
    process.env.GEMINI_API_KEY = 'test-key';
    const dailyStatus = aiUserStatus({ kind: 'QUOTA_DAILY', resetsAt: new Date(Date.now() + 15 * 3600000).toISOString() });
    assert.equal(dailyStatus.available, false);
    assert.equal(dailyStatus.reason, 'quota_daily');
    assert.match(dailyStatus.message, /Daily AI limit reached; it resets in about 15 h/);

    const overloadedStatus = aiUserStatus({ kind: 'OVERLOADED' });
    assert.equal(overloadedStatus.available, false);
    assert.equal(overloadedStatus.reason, 'overloaded');
    assert.match(overloadedStatus.message, /AI is busy; retrying/);

    const health = aiHealthState();
    assert.ok(health.primaryModel);
    assert.ok(health.perModelState);
    assert.ok(health.resetsAt);
    assert.ok(health.callsToday);
  });

  it('1.5: degraded mode executes deterministic edits and returns structured summary when AI is offline', async () => {
    const testTripId = `trip-p1-degraded-${Date.now()}`;
    const sampleTrip: Itinerary = {
      id: testTripId,
      title: 'Pune Tour',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      totalDays: 2,
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 12000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: { transport: 2000, accommodation: 5000, food: 3000, activities: 1500, shopping: 500, emergencyBuffer: 500 },
      days: [
        {
          dayNumber: 1,
          date: '2026-11-01',
          theme: 'Historical Heritage',
          description: 'Exploring central sights',
          hotelAreaSuggestion: 'Shivajinagar Heritage Hub',
          mealRecommendations: { breakfast: 'Misal Pav', lunch: 'Thali', dinner: 'Local Dining' },
          dayBudgetEstimate: 4000,
          activities: [
            {
              id: 'p1-act-1',
              timeSlot: 'morning',
              title: 'Shaniwar Wada',
              description: 'Historical Peshwa fortification',
              locationName: 'Shaniwar Wada',
              coordinates: { lat: 18.5196, lng: 73.8553 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              verified: true
            }
          ]
        },
        {
          dayNumber: 2,
          date: '2026-11-02',
          theme: 'Culture & Nature',
          description: 'Relaxed day',
          hotelAreaSuggestion: 'Shivajinagar Heritage Hub',
          mealRecommendations: { breakfast: 'Poha', lunch: 'South Indian', dinner: 'Maharashtrian' },
          dayBudgetEstimate: 4000,
          activities: []
        }
      ]
    };

    tripsStore.saveTrip(sampleTrip);

    // Simulate all models blocked by quota
    process.env.GEMINI_API_KEY = 'unit-test-key';
    process.env.GEMINI_MODEL = 'quota-exhausted-model';
    process.env.GEMINI_FALLBACK_MODELS = '';
    classifyAiError({
      response: {
        status: 429,
        data: { error: { message: 'free_tier_requests daily quota reached; retry in ~15h' } }
      }
    }, 'quota-exhausted-model');

    // Deterministic edit command: "add Sinhagad Fort to day 2"
    const editRes = await runAgentConversation({
      message: 'add Sinhagad Fort to day 2 afternoon',
      tripId: testTripId
    });

    assert.equal(editRes.isOffline, true);
    assert.ok(editRes.draftCard, 'Must produce pending draft card via deterministic tool');
    assert.match(editRes.reply, /Sinhagad Fort/i, 'Reply must contain structured tool summary');
    assert.match(editRes.reply, /Day 2/i, 'Must specify Day 2 placement');
    assert.match(editRes.reply, /detour/i, 'Must explain detour metrics');

    // Free-form conversation: "hello what is the history of the world?"
    const chatRes = await runAgentConversation({
      message: 'tell me a long story about ancient civilizations',
      tripId: testTripId
    });

    assert.equal(chatRes.isOffline, true);
    assert.match(chatRes.reply, /^Daily AI limit reached; it resets in about \d+ h/, 'Must return cause-specific notice without hallucinating');
  });
});
