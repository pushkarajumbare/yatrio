import axios from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import { logger } from '../../utils/logger.js';
import { geminiModelChain } from '../../config/gemini.js';

export type AiErrorKind = 'QUOTA_DAILY' | 'RATE_LIMIT_MINUTE' | 'OVERLOADED' | 'CONFIG' | 'BLOCKED' | 'MALFORMED_JSON';

export interface AiError extends Error {
  kind: AiErrorKind;
  model: string;
  status?: number;
  retryAfterSec?: number;
  resetsAt?: string;
}

export type Purpose = 'planner' | 'enrichment' | 'chat' | 'customize' | 'classification' | 'parsing' | 'other';

export interface CallGeminiOptions {
  purpose: Purpose;
  payload: any;
  schema?: unknown;
  timeoutMs?: number;
  parseJson?: boolean;
}

const statePath = path.resolve(process.cwd(), 'data', 'ai_breaker_state.json');
const usagePath = path.resolve(process.cwd(), 'data', 'ai_usage_state.json');
const blockedUntil = new Map<string, number>();
const callsToday: Record<string, number> = {};
const successfulCallsToday: Record<string, number> = {};
let usageDate = new Date().toISOString().slice(0, 10);

try {
  const saved = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, number>;
  for (const [model, until] of Object.entries(saved)) {
    if (until > Date.now()) blockedUntil.set(model, until);
  }
} catch { /* No persisted breaker state yet. */ }

try {
  const saved = JSON.parse(fs.readFileSync(usagePath, 'utf8')) as {
    date?: string;
    callsToday?: Record<string, number>;
    successfulCallsToday?: Record<string, number>;
  };
  if (saved.date === usageDate) {
    Object.assign(callsToday, saved.callsToday || {});
    Object.assign(successfulCallsToday, saved.successfulCallsToday || {});
  }
} catch { /* No persisted usage state yet. */ }

export const isModelBlocked = (model: string) => (blockedUntil.get(model) || 0) > Date.now();
export const areAllModelsBlocked = () => geminiModelChain().every(isModelBlocked);

export function resetBreakerStateForTest() {
  blockedUntil.clear();
  persistBreakers();
}

export const primaryGeminiModel = () => geminiModelChain()[0];

export function aiHealthState() {
  const models = geminiModelChain();
  return {
    primaryModel: models[0],
    perModelState: Object.fromEntries(models.map(model => [
      model,
      (blockedUntil.get(model) || 0) > Date.now() ? 'quota_daily' : 'available'
    ])),
    resetsAt: Object.fromEntries(
      [...blockedUntil]
        .filter(([model, at]) => at > Date.now() && models.includes(model))
        .map(([model, at]) => [model, new Date(at).toISOString()])
    ),
    callsToday: { ...callsToday },
    successfulCallsToday: { ...successfulCallsToday }
  };
}

export function aiUserStatus(error?: { kind?: AiErrorKind; resetsAt?: string }) {
  const state = aiHealthState();
  const reset = error?.resetsAt || (areAllModelsBlocked() ? Object.values(state.resetsAt)[0] : undefined);
  if (reset || error?.kind === 'QUOTA_DAILY') {
    const hours = reset ? Math.max(1, Math.round((new Date(reset).getTime() - Date.now()) / 3600000)) : 16;
    return {
      available: false,
      reason: 'quota_daily' as const,
      resetsAt: reset,
      message: `Daily AI limit reached; it resets in about ${hours} h. Plan edits you type still work.`
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return { available: false, reason: 'config' as const, message: 'AI is not configured. Plan edits you type still work.' };
  }
  if (error?.kind === 'CONFIG' || error?.kind === 'BLOCKED') {
    return { available: false, reason: 'config' as const, message: 'AI is unavailable because its service configuration needs attention. Plan edits you type still work.' };
  }
  if (!error) {
    return { available: true, reason: null, message: 'AI is available.' };
  }
  return { available: false, reason: 'overloaded' as const, message: 'AI is busy; retrying. Your plan edits still work.' };
}

function persistBreakers() {
  try {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, JSON.stringify(Object.fromEntries(blockedUntil), null, 2));
  } catch { /* Breaker persistence is best effort. */ }
}

function resetUsageIfNeeded() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== usageDate) {
    usageDate = today;
    for (const key of Object.keys(callsToday)) delete callsToday[key];
    for (const key of Object.keys(successfulCallsToday)) delete successfulCallsToday[key];
  }
}

function persistUsage() {
  resetUsageIfNeeded();
  try {
    fs.mkdirSync(path.dirname(usagePath), { recursive: true });
    fs.writeFileSync(usagePath, JSON.stringify({ date: usageDate, callsToday, successfulCallsToday }, null, 2));
  } catch { /* Usage observability must never block an AI request. */ }
}

export function classifyAiError(err: any, model: string): AiError {
  const status = err?.response?.status;
  const errorObj = err?.response?.data?.error;
  const message = typeof errorObj === 'object' ? (errorObj?.message || '') : (err?.message || '');
  const errorStatus = errorObj?.status || '';
  const body = `${message} ${errorStatus} ${JSON.stringify(errorObj || '')}`;

  // 1. Check details array for RetryInfo and QuotaFailure
  let retryAfterSec: number | undefined;
  if (Array.isArray(errorObj?.details)) {
    const retryInfo = errorObj.details.find((d: any) => d?.['@type']?.includes('RetryInfo') || d?.retryDelay);
    if (retryInfo?.retryDelay) {
      const matchSeconds = String(retryInfo.retryDelay).match(/^(\d+(?:\.\d+)?)s?$/);
      if (matchSeconds) {
        retryAfterSec = parseFloat(matchSeconds[1]);
      }
    }
  }

  // 2. Fallback regex on message text for retry delay
  if (retryAfterSec === undefined) {
    const retryDelayMatch = String(body).match(/retry\s+(?:in|after)\s*~?\s*(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m)?\s*(?:(\d+(?:\.\d+)?)\s*s)?/i);
    if (retryDelayMatch) {
      const h = parseFloat(retryDelayMatch[1] || '0');
      const m = parseFloat(retryDelayMatch[2] || '0');
      const s = parseFloat(retryDelayMatch[3] || '0');
      retryAfterSec = h * 3600 + m * 60 + s;
    }
  }

  const hasDailyQuotaIndicator = /per.day|per_day|free.?tier.?requests|daily|generativelanguage\.googleapis\.com\/generate_content_free_tier_requests|GenerateRequestsPerDay/i.test(body);
  const hasQuotaViolationInDetails = Array.isArray(errorObj?.details) && errorObj.details.some((d: any) =>
    d?.['@type']?.includes('QuotaFailure') && Array.isArray(d?.violations) && d.violations.some((v: any) =>
      /per.day|per_day|free.?tier|daily/i.test(v?.quotaMetric || v?.quotaId || '')
    )
  );

  let kind: AiErrorKind = 'OVERLOADED';
  if (status === 429 && (hasDailyQuotaIndicator || hasQuotaViolationInDetails || (retryAfterSec !== undefined && retryAfterSec > 600))) {
    kind = 'QUOTA_DAILY';
  } else if (status === 429) {
    kind = 'RATE_LIMIT_MINUTE';
  } else if (status === 400 && /safety|blocked/i.test(body)) {
    kind = 'BLOCKED';
  } else if ([400, 401, 403, 404].includes(status)) {
    kind = 'CONFIG';
  }

  const e = new Error(String(message || 'Gemini request failed')) as AiError;
  e.kind = kind;
  e.model = model;
  e.status = status;
  e.retryAfterSec = retryAfterSec;

  if (kind === 'QUOTA_DAILY') {
    const until = Date.now() + (retryAfterSec || 24 * 3600) * 1000;
    e.resetsAt = new Date(until).toISOString();
    blockedUntil.set(model, until);
    persistBreakers();
  }
  return e;
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Shared Gemini entry point used across the entire application.
 * Retries transient model failures and falls back through configured model chain.
 * Never retries daily quota exhaustion on the same model.
 */
export async function callGemini<T = any>(
  options: CallGeminiOptions
): Promise<{ data: T; model: string; status: number }> {
  let models = geminiModelChain();

  // If purpose is lightweight classification or parsing, prefer a lite model if present in chain
  if (options.purpose === 'classification' || options.purpose === 'parsing') {
    const lite = models.find(m => m.includes('lite'));
    if (lite) {
      models = [lite, ...models.filter(m => m !== lite)];
    }
  }

  // Inject schema if provided
  const payload: any = options.payload && typeof options.payload === 'object'
    ? { ...options.payload }
    : {};

  if (options.schema) {
    payload.generationConfig = {
      ...(payload.generationConfig || {}),
      responseSchema: options.schema,
      responseMimeType: 'application/json'
    };
  }

  let lastError: AiError | undefined;

  for (const model of models) {
    if ((blockedUntil.get(model) || 0) > Date.now()) {
      continue;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const began = Date.now();

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        resetUsageIfNeeded();
        callsToday[options.purpose] = (callsToday[options.purpose] || 0) + 1;
        persistUsage();

        const response = await axios.post(url, payload, {
          timeout: options.timeoutMs || 30000,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': process.env.GEMINI_API_KEY || ''
          }
        });

        successfulCallsToday[options.purpose] = (successfulCallsToday[options.purpose] || 0) + 1;
        persistUsage();

        logger.info('Gemini call', {
          purpose: options.purpose,
          model,
          status: response.status,
          kind: 'OK',
          latencyMs: Date.now() - began,
          promptTokens: response.data?.usageMetadata?.promptTokenCount,
          outputTokens: response.data?.usageMetadata?.candidatesTokenCount
        });

        if (options.parseJson) {
          const raw = response.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
          try {
            return { data: JSON.parse(cleaned) as T, model, status: response.status };
          } catch (err) {
            if (attempt === 0) {
              logger.warn('Malformed JSON from Gemini; attempting retry', { purpose: options.purpose, model });
              continue;
            }
            const malformed = new Error('Malformed JSON from Gemini') as AiError;
            malformed.kind = 'MALFORMED_JSON';
            malformed.model = model;
            throw malformed;
          }
        }

        return { data: response.data as T, model, status: response.status };
      } catch (err: any) {
        if (err?.kind === 'MALFORMED_JSON') throw err;

        const classified = classifyAiError(err, model);
        lastError = classified;

        logger.warn('Gemini call failed', {
          purpose: options.purpose,
          model,
          status: classified.status,
          kind: classified.kind,
          latencyMs: Date.now() - began
        });

        // Daily quota exhausted: breaker already locked for this model; break to try next model in chain
        if (classified.kind === 'QUOTA_DAILY') break;

        // Model not found (404): try next model in chain
        if (classified.kind === 'CONFIG' && classified.status === 404) break;

        // Rate limit minute (short delay): wait and retry once
        if (classified.kind === 'RATE_LIMIT_MINUTE') {
          if (attempt === 0 && (classified.retryAfterSec || 0) <= 60) {
            await delay(Math.max(1, classified.retryAfterSec || 1) * 1000);
            continue;
          }
          break; // Try next model in chain
        }

        // Configuration errors (400, 401, 403) and safety blocks: fail immediately
        if (classified.kind === 'CONFIG' && classified.status !== 404) throw classified;
        if (classified.kind === 'BLOCKED') throw classified;

        // Overloaded (500, 503, timeout): retry with exponential backoff + jitter up to 2 times
        if (attempt < 2 && (classified.kind === 'OVERLOADED' || classified.status === 404)) {
          await delay(350 * (2 ** attempt) + Math.random() * 250);
          continue;
        }

        // Exhausted retries on this model; break to try next model in fallback chain
        break;
      }
    }
  }

  throw lastError || Object.assign(new Error('All configured Gemini models are unavailable'), {
    kind: 'QUOTA_DAILY',
    model: models[0]
  });
}
