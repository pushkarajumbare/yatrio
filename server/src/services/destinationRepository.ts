import fs from 'node:fs';
import path from 'node:path';
import { Poi, Archetype } from '../types/index.js';
import { normalizeDestinationName } from '../utils/destinationAliases.js';
import { logger } from '../utils/logger.js';
import { classifyNonTouristEntity } from './planner/touristRelevanceClassifier.js';

export interface DestinationKnowledgeRecord {
  canonicalId: string; // Normalized slug, e.g., "dharashiv", "mumbai"
  canonicalName: string;
  localNames?: string[];
  formerNames?: string[];
  country?: string;
  countryCode?: string;
  adminArea?: string;
  coordinates: { lat: number; lng: number };
  bbox?: [number, number, number, number];
  timezone?: string;
  currency?: { currency: string; symbol: string };
  drivingSide?: 'left' | 'right';
  language?: string;
  archetype?: Archetype | string;
  transitNorms?: string[];
  verifiedPlaces: Poi[];
  stayAreas?: Array<{
    name: string;
    description?: string;
    suitableFor?: string;
    coordinates?: { lat: number; lng: number };
  }>;
  meals?: Array<{
    dishOrCuisine: string;
    restaurantName?: string;
    areaName?: string;
    estimatedCost?: number;
  }>;
  candidatePool?: any[];
  dataVersion: string;
  updatedAt: string;
  ttl?: number;
  // Legacy compatibility fields
  names?: { original: string[]; aliases: string[] };
  restaurants?: unknown[];
  hotels?: unknown[];
}

export const DATA_VERSION = '2026-12';
export const FRESH_FOR_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function normalizedKey(value: string): string {
  return normalizeDestinationName(value)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function resolveDataDir(): string {
  if (fs.existsSync(path.resolve(process.cwd(), 'data'))) {
    return path.resolve(process.cwd(), 'data');
  }
  if (fs.existsSync(path.resolve(process.cwd(), 'server', 'data'))) {
    return path.resolve(process.cwd(), 'server', 'data');
  }
  return path.resolve(process.cwd(), 'data');
}

function readLegacyRecords(filePath: string): DestinationKnowledgeRecord[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * File-backed JSON store for destination knowledge:
 * Primary store: data/destinations/<slug>.json
 * Legacy compatibility: data/destination_knowledge.json
 */
export class DestinationRepository {
  private readonly dataDir: string;
  private readonly destinationsDir: string;
  private readonly legacyFilePath: string;

  constructor(baseDataDir?: string) {
    this.dataDir = baseDataDir || resolveDataDir();
    this.destinationsDir = path.resolve(this.dataDir, 'destinations');
    this.legacyFilePath = path.resolve(this.dataDir, 'destination_knowledge.json');

    try {
      fs.mkdirSync(this.destinationsDir, { recursive: true });
    } catch {
      // directory creation handled gracefully
    }
  }

  getDestinationFilePath(slug: string): string {
    return path.resolve(this.destinationsDir, `${slug}.json`);
  }

  getFresh(name: string, now = Date.now()): DestinationKnowledgeRecord | undefined {
    const key = normalizedKey(name);
    const destFile = this.getDestinationFilePath(key);

    // 1. Check primary per-destination slug store: data/destinations/<slug>.json
    if (fs.existsSync(destFile)) {
      try {
        const record = JSON.parse(fs.readFileSync(destFile, 'utf8')) as DestinationKnowledgeRecord;
        const recordAge = now - new Date(record.updatedAt).getTime();
        const maxAge = record.ttl || FRESH_FOR_MS;

        if (record.dataVersion === DATA_VERSION && recordAge <= maxAge) {
          return {
            ...record,
            verifiedPlaces: (record.verifiedPlaces || []).filter(
              (place) => place.provenance?.verified === true && !classifyNonTouristEntity(place.name, place.category, place.description).excluded
            )
          };
        }
      } catch (err) {
        logger.debug('Failed to read destination file, checking legacy store', { slug: key });
      }
    }

    // 2. Check legacy file: data/destination_knowledge.json
    const legacyRecords = readLegacyRecords(this.legacyFilePath);
    const legacyRecord = legacyRecords.find(item =>
      item.canonicalId === key ||
      item.names?.original?.some(n => normalizedKey(n) === key) ||
      item.names?.aliases?.some(n => normalizedKey(n) === key)
    );

    if (legacyRecord) {
      const recordAge = now - new Date(legacyRecord.updatedAt).getTime();
      const maxAge = legacyRecord.ttl || FRESH_FOR_MS;

      if (legacyRecord.dataVersion === DATA_VERSION && recordAge <= maxAge) {
        const verifiedPlaces = (legacyRecord.verifiedPlaces || []).filter(place => place.provenance?.verified === true);
        const canonicalName = legacyRecord.canonicalName || legacyRecord.names?.original?.[0] || name;

        const completeRecord: DestinationKnowledgeRecord = {
          canonicalId: legacyRecord.canonicalId || key,
          canonicalName,
          localNames: legacyRecord.localNames || [],
          formerNames: legacyRecord.formerNames || legacyRecord.names?.aliases || [],
          country: legacyRecord.country,
          countryCode: legacyRecord.countryCode,
          adminArea: legacyRecord.adminArea,
          coordinates: legacyRecord.coordinates,
          bbox: legacyRecord.bbox,
          timezone: legacyRecord.timezone,
          currency: legacyRecord.currency,
          drivingSide: legacyRecord.drivingSide,
          language: legacyRecord.language,
          archetype: legacyRecord.archetype,
          transitNorms: legacyRecord.transitNorms,
          verifiedPlaces,
          stayAreas: legacyRecord.stayAreas,
          meals: legacyRecord.meals,
          candidatePool: legacyRecord.candidatePool,
          dataVersion: legacyRecord.dataVersion,
          updatedAt: legacyRecord.updatedAt,
          ttl: legacyRecord.ttl,
          names: legacyRecord.names,
          restaurants: legacyRecord.restaurants || [],
          hotels: legacyRecord.hotels || []
        };

        // Migrate to per-destination file for subsequent instant hits
        try {
          this.writeAtomic(destFile, completeRecord);
        } catch {
          // ignore migration write errors
        }

        return completeRecord;
      }
    }

    return undefined;
  }

  save(record: DestinationKnowledgeRecord, now = new Date()): DestinationKnowledgeRecord {
    const verifiedPlaces = (record.verifiedPlaces || []).filter(place => place.provenance?.verified === true);
    const key = record.canonicalId || normalizedKey(record.canonicalName);
    const canonicalName = record.canonicalName || normalizeDestinationName(key);
    const destFile = this.getDestinationFilePath(key);

    const completeRecord: DestinationKnowledgeRecord = {
      canonicalId: key,
      canonicalName,
      localNames: record.localNames || [],
      formerNames: record.formerNames || [],
      country: record.country,
      countryCode: record.countryCode,
      adminArea: record.adminArea,
      coordinates: record.coordinates,
      bbox: record.bbox,
      timezone: record.timezone,
      currency: record.currency,
      drivingSide: record.drivingSide,
      language: record.language,
      archetype: record.archetype,
      transitNorms: record.transitNorms,
      verifiedPlaces,
      stayAreas: record.stayAreas || [],
      meals: record.meals || [],
      candidatePool: record.candidatePool || [],
      dataVersion: DATA_VERSION,
      updatedAt: record.updatedAt || now.toISOString(),
      ttl: record.ttl || FRESH_FOR_MS,
      names: {
        original: [canonicalName],
        aliases: Array.from(new Set([...(record.formerNames || []), ...(record.localNames || []), canonicalName]))
      },
      restaurants: record.restaurants || [],
      hotels: record.hotels || []
    };

    // 1. Write to per-destination file: data/destinations/<slug>.json
    this.writeAtomic(destFile, completeRecord);

    // 2. Synchronize legacy file: data/destination_knowledge.json
    try {
      const records = readLegacyRecords(this.legacyFilePath).filter(item => item.canonicalId !== key);
      records.push(completeRecord);
      this.writeAtomic(this.legacyFilePath, records);
    } catch (err) {
      logger.debug('Failed to sync legacy destination knowledge file', { error: err });
    }

    return completeRecord;
  }

  saveVerified(input: {
    name: string;
    aliases?: string[];
    localNames?: string[];
    country?: string;
    countryCode?: string;
    adminArea?: string;
    coordinates: { lat: number; lng: number };
    bbox?: [number, number, number, number];
    timezone?: string;
    currency?: { currency: string; symbol: string };
    drivingSide?: 'left' | 'right';
    language?: string;
    archetype?: Archetype | string;
    transitNorms?: string[];
    verifiedPlaces: Poi[];
    stayAreas?: any[];
    meals?: any[];
    candidatePool?: any[];
  }, now = new Date()): void {
    const verifiedPlaces = input.verifiedPlaces.filter(place => place.provenance?.verified === true);
    if (verifiedPlaces.length === 0) return;

    const key = normalizedKey(input.name);
    this.save({
      canonicalId: key,
      canonicalName: input.name,
      localNames: input.localNames || [],
      formerNames: input.aliases || [],
      country: input.country,
      countryCode: input.countryCode,
      adminArea: input.adminArea,
      coordinates: input.coordinates,
      bbox: input.bbox,
      timezone: input.timezone,
      currency: input.currency,
      drivingSide: input.drivingSide,
      language: input.language,
      archetype: input.archetype,
      transitNorms: input.transitNorms,
      verifiedPlaces,
      stayAreas: input.stayAreas,
      meals: input.meals,
      candidatePool: input.candidatePool,
      dataVersion: DATA_VERSION,
      updatedAt: now.toISOString(),
      ttl: FRESH_FOR_MS
    }, now);
  }

  hasFresh(name: string, now = Date.now()): boolean {
    return this.getFresh(name, now) !== undefined;
  }

  listAll(now = Date.now()): DestinationKnowledgeRecord[] {
    const results = new Map<string, DestinationKnowledgeRecord>();

    // 1. Read all files from destinationsDir
    try {
      if (fs.existsSync(this.destinationsDir)) {
        const files = fs.readdirSync(this.destinationsDir);
        for (const file of files) {
          if (file.endsWith('.json')) {
            try {
              const content = JSON.parse(fs.readFileSync(path.join(this.destinationsDir, file), 'utf8'));
              if (content.canonicalId && content.dataVersion === DATA_VERSION) {
                const recordAge = now - new Date(content.updatedAt).getTime();
                if (recordAge <= (content.ttl || FRESH_FOR_MS)) {
                  results.set(content.canonicalId, content);
                }
              }
            } catch {
              // skip malformed files
            }
          }
        }
      }
    } catch {
      // directory read handled
    }

    // 2. Supplement from legacy file
    const legacyRecords = readLegacyRecords(this.legacyFilePath);
    for (const rec of legacyRecords) {
      if (rec.canonicalId && !results.has(rec.canonicalId) && rec.dataVersion === DATA_VERSION) {
        const recordAge = now - new Date(rec.updatedAt).getTime();
        if (recordAge <= (rec.ttl || FRESH_FOR_MS)) {
          results.set(rec.canonicalId, rec);
        }
      }
    }

    return Array.from(results.values());
  }

  private writeAtomic(filePath: string, data: any): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp.${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempPath, filePath);
  }
}

export const destinationRepository = new DestinationRepository();

