import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { telemetry, traceSpan } from '../utils/telemetry.js';
import { LruTtlCache, appCache } from '../utils/cache.js';
import { geocodeLocation } from '../services/placesService.js';
import { generateVerifiedThreePlans } from '../services/planner/index.js';

describe('Phase 8.1 - Observability & Latency Tracing (Telemetry)', () => {
  beforeEach(() => {
    telemetry.reset();
  });

  it('measures duration and records success span correctly', async () => {
    const result = await traceSpan('test.span.success', { testAttr: 'yes' }, async () => {
      await new Promise(resolve => setTimeout(resolve, 30));
      return 'completed_value';
    });

    assert.equal(result, 'completed_value');

    const report = telemetry.getReport();
    assert.ok(report.spans['test.span.success']);
    const summary = report.spans['test.span.success'];
    assert.equal(summary.count, 1);
    assert.equal(summary.errors, 0);
    assert.equal(summary.errorRate, 0);
    assert.ok(summary.avgMs >= 25, `Expected avgMs >= 25, got ${summary.avgMs}`);
    assert.equal(summary.minMs, summary.avgMs);
    assert.equal(summary.maxMs, summary.avgMs);
  });

  it('captures errors in failed spans, increments error count, and rethrows', async () => {
    await assert.rejects(
      async () => {
        await traceSpan('test.span.failure', { tripId: 'trip_123' }, async () => {
          throw new Error('Database connection timed out');
        });
      },
      { message: 'Database connection timed out' }
    );

    const report = telemetry.getReport();
    assert.ok(report.spans['test.span.failure']);
    const summary = report.spans['test.span.failure'];
    assert.equal(summary.count, 1);
    assert.equal(summary.errors, 1);
    assert.equal(summary.errorRate, 1.0);
  });

  it('accurately computes percentiles (p50, p95, p99) and averages', () => {
    // Record 100 durations from 1ms to 100ms
    for (let i = 1; i <= 100; i++) {
      telemetry.recordSpanDuration('test.percentiles', i);
    }

    const report = telemetry.getReport();
    const summary = report.spans['test.percentiles'];

    assert.equal(summary.count, 100);
    assert.equal(summary.minMs, 1);
    assert.equal(summary.maxMs, 100);
    assert.equal(summary.avgMs, 50.5); // Sum(1..100) / 100 = 5050 / 100 = 50.5
    assert.equal(summary.p50Ms, 51);
    assert.equal(summary.p95Ms, 96);
    assert.equal(summary.p99Ms, 100);
  });

  it('resets telemetry data cleanly', () => {
    telemetry.recordSpanDuration('test.to_reset', 42);
    assert.equal(telemetry.getReport().spans['test.to_reset'].count, 1);

    telemetry.reset();
    assert.equal(Object.keys(telemetry.getReport().spans).length, 0);
  });
});

describe('Phase 8.2 - LRU TTL Cache with Concurrency Deduplication & Disk Persistence', () => {
  let tempDiskFile: string;

  beforeEach(() => {
    tempDiskFile = path.join(os.tmpdir(), `yatrio-cache-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  });

  afterEach(() => {
    if (fs.existsSync(tempDiskFile)) {
      try {
        fs.unlinkSync(tempDiskFile);
      } catch {
        // ignore
      }
    }
  });

  it('performs basic set, get, has, delete, and clear operations', () => {
    const cache = new LruTtlCache(100);

    assert.equal(cache.has('key1'), false);
    assert.equal(cache.get('key1'), undefined);

    cache.set('key1', { name: 'Eiffel Tower' }, 3600);
    assert.equal(cache.has('key1'), true);
    assert.deepEqual(cache.get('key1'), { name: 'Eiffel Tower' });

    assert.equal(cache.delete('key1'), true);
    assert.equal(cache.has('key1'), false);

    cache.set('a', 1);
    cache.set('b', 2);
    assert.equal(cache.getStats().size, 2);
    cache.clear();
    assert.equal(cache.getStats().size, 0);
  });

  it('expires entries after TTL elapsed and cleans up expired keys', async () => {
    const cache = new LruTtlCache(100);
    // 0.05 seconds = 50ms TTL
    cache.set('short_lived', 'temporary_data', 0.05);

    assert.equal(cache.get('short_lived'), 'temporary_data');

    // Wait 70ms
    await new Promise(resolve => setTimeout(resolve, 70));

    assert.equal(cache.has('short_lived'), false);
    assert.equal(cache.get('short_lived'), undefined);

    // Test cleanupExpired
    cache.set('exp1', 'val1', 0.02);
    cache.set('exp2', 'val2', 0.02);
    cache.set('alive', 'val3', 300);

    await new Promise(resolve => setTimeout(resolve, 40));
    const removedCount = cache.cleanupExpired();
    assert.equal(removedCount, 2);
    assert.equal(cache.has('alive'), true);
    assert.equal(cache.getStats().size, 1);
  });

  it('evicts least recently used (LRU) entry when max capacity is reached', () => {
    const cache = new LruTtlCache(3);

    cache.set('k1', 'val1');
    cache.set('k2', 'val2');
    cache.set('k3', 'val3');

    // Access k1 so k2 becomes the oldest accessed item
    cache.get('k1');

    // Insert 4th item -> should evict k2
    cache.set('k4', 'val4');

    assert.equal(cache.has('k1'), true);
    assert.equal(cache.has('k2'), false, 'Expected k2 to be evicted via LRU');
    assert.equal(cache.has('k3'), true);
    assert.equal(cache.has('k4'), true);
  });

  it('deduplicates concurrent inflight requests for the same key to exactly 1 execution', async () => {
    const cache = new LruTtlCache(100);
    let executionCount = 0;

    const mockExpensiveFetcher = async () => {
      executionCount++;
      await new Promise(resolve => setTimeout(resolve, 50));
      return { data: 'geocoded_result', execution: executionCount };
    };

    // Launch 10 concurrent requests for the exact same key
    const promises = Array.from({ length: 10 }).map(() =>
      cache.dedup('geo:tokyo', 60, mockExpensiveFetcher)
    );

    const results = await Promise.all(promises);

    // All 10 requests should receive the exact same result
    assert.equal(results.length, 10);
    for (const res of results) {
      assert.deepEqual(res, { data: 'geocoded_result', execution: 1 });
    }

    // Crucially: The fetcher was executed exactly ONCE
    assert.equal(executionCount, 1);

    // Subsequent call after completion should hit cache directly with 0 additional executions
    const subsequent = await cache.dedup('geo:tokyo', 60, mockExpensiveFetcher);
    assert.deepEqual(subsequent, { data: 'geocoded_result', execution: 1 });
    assert.equal(executionCount, 1);
  });

  it('hydrates from and flushes to disk properly', () => {
    const cache1 = new LruTtlCache(100, tempDiskFile);

    cache1.set('dest:varanasi', { canonical: 'Varanasi', lat: 25.3176, lng: 82.9739 }, 3600);
    cache1.set('dest:kyoto', { canonical: 'Kyoto', lat: 35.0116, lng: 135.7681 }, 3600);

    assert.ok(fs.existsSync(tempDiskFile), 'Expected cache disk file to be created');

    // Create a new independent cache instance pointing to the same disk file
    const cache2 = new LruTtlCache(100, tempDiskFile);

    assert.equal(cache2.has('dest:varanasi'), true);
    assert.equal(cache2.has('dest:kyoto'), true);
    assert.deepEqual(cache2.get('dest:varanasi'), { canonical: 'Varanasi', lat: 25.3176, lng: 82.9739 });
  });

  it('tracks cache hit and miss statistics accurately', () => {
    const cache = new LruTtlCache(100);

    cache.get('nonexistent'); // miss
    cache.get('nonexistent'); // miss

    cache.set('present', 123);
    cache.get('present'); // hit
    cache.get('present'); // hit

    const stats = cache.getStats();
    assert.equal(stats.hits, 2);
    assert.equal(stats.misses, 2);
    assert.equal(stats.hitRate, 0.5);
  });
});

describe('Phase 8.3 - System Telemetry & Caching Integration', () => {
  beforeEach(() => {
    telemetry.reset();
  });

  it('caches geocodeLocation calls and traces the operation', async () => {
    const firstCall = await geocodeLocation('Dharashiv, Maharashtra');
    assert.ok(firstCall);
    assert.equal(typeof firstCall?.lat, 'number');
    assert.equal(typeof firstCall?.lng, 'number');

    const reportAfterFirst = telemetry.getReport();
    assert.ok(reportAfterFirst.spans['geocode.location']);
    const initialSpanCount = reportAfterFirst.spans['geocode.location'].count;

    // Second call should return immediately from cache
    const secondCall = await geocodeLocation('Dharashiv, Maharashtra');
    assert.deepEqual(secondCall, firstCall);

    // Because appCache deduplicates and caches at the outer level, the second call didn't re-execute the fetcher
    const stats = appCache.getStats();
    assert.ok(stats.hits > 0, 'Expected cache hit for second geocode call');
  });

  it('traces planner pipeline stages end-to-end for single destination', async () => {
    const result = await generateVerifiedThreePlans({
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-10',
      endDate: '2026-11-11',
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced'
    });

    assert.ok(result.recommended);
    assert.equal(result.recommended.days.length, 2);

    const report = telemetry.getReport();
    // Destination resolution span should be captured
    assert.ok(report.spans['planner.destination_resolution'], 'Expected planner.destination_resolution span');
    assert.ok(report.spans['planner.destination_resolution'].count >= 1);

    // Deterministic scheduling span should be captured
    assert.ok(report.spans['planner.deterministic_scheduling'], 'Expected planner.deterministic_scheduling span');
    assert.ok(report.spans['planner.deterministic_scheduling'].count >= 1);

    // Validation span should be captured
    assert.ok(report.spans['planner.validation'], 'Expected planner.validation span');
    assert.ok(report.spans['planner.validation'].count >= 1);
  });

  it('traces multi-destination scheduling span when multi-city trip requested', async () => {
    telemetry.reset();
    const result = await generateVerifiedThreePlans({
      startingCity: 'Mumbai',
      destination: 'Pune, Mahabaleshwar',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced'
    });

    assert.ok(result.recommended);
    const report = telemetry.getReport();
    assert.ok(report.spans['planner.destination_resolution'], 'Expected planner.destination_resolution span');
    assert.ok(report.spans['planner.multi_destination_scheduling'], 'Expected planner.multi_destination_scheduling span');
  });
});
