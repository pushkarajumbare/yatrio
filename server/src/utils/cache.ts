import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { logger } from './logger.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  lastAccessed: number;
}

export class LruTtlCache {
  private store: Map<string, CacheEntry<any>> = new Map();
  private maxCapacity: number;
  private diskPath?: string;
  private hits = 0;
  private misses = 0;
  private inFlightRequests: Map<string, Promise<any>> = new Map();
  private flushTimer?: ReturnType<typeof setTimeout>;

  constructor(maxCapacity = 2000, diskPath?: string) {
    this.maxCapacity = maxCapacity;
    this.diskPath = diskPath;
    if (this.diskPath) {
      this.hydrateFromDisk();
    }
  }

  public static TTL = {
    WEATHER: 3600,             // 1 hour
    ROUTES: 86400,            // 24 hours
    PLACES: 7 * 86400,        // 7 days
    ELEVATION: 30 * 86400,    // 30 days
    PLANS: 7 * 86400          // 7 days
  };

  /**
   * Generates a deterministic hash key from prefix and arguments
   */
  public static hashKey(prefix: string, payload: any): string {
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
    return `${prefix}:${hash}`;
  }

  public get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return undefined;
    }

    const now = Date.now();
    if (now > entry.expiresAt) {
      this.store.delete(key);
      this.misses++;
      return undefined;
    }

    // Refresh access order (LRU)
    entry.lastAccessed = now;
    this.store.delete(key);
    this.store.set(key, entry);

    this.hits++;
    return entry.value as T;
  }

  public set<T>(key: string, value: T, ttlSeconds: number = LruTtlCache.TTL.PLACES): void {
    const now = Date.now();
    const expiresAt = now + ttlSeconds * 1000;

    // Evict oldest if at capacity
    if (this.store.size >= this.maxCapacity && !this.store.has(key)) {
      this.evictLru();
    }

    this.store.set(key, {
      value,
      expiresAt,
      lastAccessed: now
    });

    if (this.diskPath) {
      this.scheduleFlush();
    }
  }

  public has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  public delete(key: string): boolean {
    const deleted = this.store.delete(key);
    if (deleted && this.diskPath) {
      this.scheduleFlush();
    }
    return deleted;
  }

  public clear(): void {
    this.store.clear();
    this.inFlightRequests.clear();
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = undefined;
    }
    if (this.diskPath) {
      this.flushToDisk();
    }
  }

  /**
   * Cleans up expired entries from the store
   */
  public cleanupExpired(): number {
    const now = Date.now();
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
        removed++;
      }
    }
    if (removed > 0 && this.diskPath) {
      this.scheduleFlush();
    }
    return removed;
  }

  /**
   * Deduplicates concurrent inflight requests for the same key.
   */
  public async dedup<T>(
    key: string,
    ttlSeconds: number,
    fetcher: () => Promise<T>,
    shouldCache?: (value: T) => boolean
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }

    if (this.inFlightRequests.has(key)) {
      return this.inFlightRequests.get(key) as Promise<T>;
    }

    const promise = (async () => {
      try {
        const result = await fetcher();
        if (result !== undefined && result !== null && (!shouldCache || shouldCache(result))) {
          this.set(key, result, ttlSeconds);
        }
        return result;
      } finally {
        this.inFlightRequests.delete(key);
      }
    })();

    this.inFlightRequests.set(key, promise);
    return promise;
  }

  private evictLru(): void {
    let oldestKey: string | null = null;
    let oldestAccess = Infinity;

    for (const [key, entry] of this.store.entries()) {
      if (entry.lastAccessed < oldestAccess) {
        oldestAccess = entry.lastAccessed;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.store.delete(oldestKey);
    }
  }

  private hydrateFromDisk(): void {
    if (!this.diskPath) return;
    try {
      if (fs.existsSync(this.diskPath)) {
        const raw = fs.readFileSync(this.diskPath, 'utf8');
        const parsed = JSON.parse(raw);
        const now = Date.now();
        for (const [key, entry] of Object.entries(parsed)) {
          const typedEntry = entry as CacheEntry<any>;
          if (typedEntry && typedEntry.expiresAt > now) {
            this.store.set(key, typedEntry);
          }
        }
      }
    } catch (err) {
      logger.debug('Failed to hydrate disk cache', { diskPath: this.diskPath, error: (err as any)?.message });
    }
  }

  private scheduleFlush(): void {
    if (!this.diskPath || this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      this.flushToDisk();
    }, 800);
    // Do not keep Node event loop alive solely for background cache persistence
    if (typeof this.flushTimer.unref === 'function') {
      this.flushTimer.unref();
    }
  }

  private flushToDisk(): void {
    if (!this.diskPath) return;
    try {
      const now = Date.now();
      const exportData: Record<string, CacheEntry<any>> = {};
      for (const [key, entry] of this.store.entries()) {
        if (entry.expiresAt > now) {
          exportData[key] = entry;
        }
      }
      fs.mkdirSync(path.dirname(this.diskPath), { recursive: true });
      const tmpPath = `${this.diskPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(exportData), 'utf8');
      fs.renameSync(tmpPath, this.diskPath);
    } catch (err) {
      logger.debug('Failed to flush disk cache', { diskPath: this.diskPath, error: (err as any)?.message });
    }
  }

  public getStats() {
    const total = this.hits + this.misses;
    return {
      size: this.store.size,
      maxCapacity: this.maxCapacity,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? Number((this.hits / total).toFixed(4)) : 0,
      persistent: !!this.diskPath
    };
  }
}

const isTestProcess =
  process.env.NODE_ENV === 'test' ||
  Boolean(process.env.NODE_TEST_CONTEXT) ||
  process.argv.some(arg => arg.includes('--test') || arg.includes('.test.'));

const resolvedDiskCachePath = isTestProcess
  ? undefined
  : path.resolve(
      fs.existsSync(path.resolve(process.cwd(), 'server'))
        ? path.resolve(process.cwd(), 'server', '.cache')
        : path.resolve(process.cwd(), '.cache'),
      'yatrio-app-cache.json'
    );

export const appCache = new LruTtlCache(5000, resolvedDiskCachePath);
