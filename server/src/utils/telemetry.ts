/**
 * Yatrio Observability, Latency Tracing & Telemetry Engine
 * Tracks end-to-end stage latencies, percentiles (p50, p95, p99), errors, and provider performance.
 */

import { logger } from './logger.js';

export interface SpanRecord {
  count: number;
  errors: number;
  totalMs: number;
  minMs: number;
  maxMs: number;
  durations: number[];
}

export interface SpanSummary {
  count: number;
  errors: number;
  errorRate: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

export interface TelemetryReport {
  timestamp: string;
  uptimeSeconds: number;
  spans: Record<string, SpanSummary>;
}

class TelemetryRegistry {
  private spans: Map<string, SpanRecord> = new Map();
  private startTime = Date.now();

  /**
   * Traces an asynchronous operation with high-resolution timing, error capture, and structured logging.
   */
  public async traceSpan<T>(
    name: string,
    attributes: Record<string, any> = {},
    fn: () => Promise<T>
  ): Promise<T> {
    const start = performance.now();
    let isError = false;
    let errorObj: any = null;

    try {
      const result = await fn();
      return result;
    } catch (err: any) {
      isError = true;
      errorObj = err;
      throw err;
    } finally {
      const durationMs = Number((performance.now() - start).toFixed(2));
      this.recordSpanDuration(name, durationMs, isError);

      if (isError) {
        logger.warn(`Span failed: ${name}`, {
          stage: name,
          durationMs,
          status: 'error',
          error: errorObj?.message || String(errorObj),
          ...attributes
        });
      } else {
        if (durationMs > 1500) {
          logger.warn(`Slow span detected: ${name} took ${durationMs}ms`, {
            stage: name,
            durationMs,
            status: 'slow',
            ...attributes
          });
        } else {
          logger.debug(`Span completed: ${name} in ${durationMs}ms`, {
            stage: name,
            durationMs,
            status: 'ok',
            ...attributes
          });
        }
      }
    }
  }

  /**
   * Directly records a numeric duration for a named span.
   */
  public recordSpanDuration(name: string, durationMs: number, isError = false): void {
    let record = this.spans.get(name);
    if (!record) {
      record = {
        count: 0,
        errors: 0,
        totalMs: 0,
        minMs: Infinity,
        maxMs: 0,
        durations: []
      };
      this.spans.set(name, record);
    }

    record.count++;
    if (isError) record.errors++;
    record.totalMs = Number((record.totalMs + durationMs).toFixed(2));
    if (durationMs < record.minMs) record.minMs = durationMs;
    if (durationMs > record.maxMs) record.maxMs = durationMs;

    // Retain up to 1,000 most recent samples for accurate percentile calculation
    if (record.durations.length >= 1000) {
      record.durations.shift();
    }
    record.durations.push(durationMs);
  }

  /**
   * Computes summary metrics and percentiles across all recorded spans.
   */
  public getReport(): TelemetryReport {
    const spansSummary: Record<string, SpanSummary> = {};

    for (const [name, rec] of this.spans.entries()) {
      if (rec.count === 0) continue;

      const sorted = [...rec.durations].sort((a, b) => a - b);
      const avg = Number((rec.totalMs / rec.count).toFixed(2));
      const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
      const p95 = sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1] || 0;
      const p99 = sorted[Math.floor(sorted.length * 0.99)] || sorted[sorted.length - 1] || 0;
      const errorRate = Number((rec.errors / rec.count).toFixed(4));

      spansSummary[name] = {
        count: rec.count,
        errors: rec.errors,
        errorRate,
        avgMs: avg,
        minMs: rec.minMs === Infinity ? 0 : rec.minMs,
        maxMs: rec.maxMs,
        p50Ms: p50,
        p95Ms: p95,
        p99Ms: p99
      };
    }

    return {
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - this.startTime) / 1000),
      spans: spansSummary
    };
  }

  /**
   * Resets all collected telemetry metrics (for testing isolation).
   */
  public reset(): void {
    this.spans.clear();
    this.startTime = Date.now();
  }
}

export const telemetry = new TelemetryRegistry();

/**
 * Functional wrapper for tracing a span
 */
export async function traceSpan<T>(
  name: string,
  attributes: Record<string, any> = {},
  fn: () => Promise<T>
): Promise<T> {
  return telemetry.traceSpan(name, attributes, fn);
}
