import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface TrailStage {
  from: string;
  to: string;
  distanceKm: number;
  ascentM: number;
  descentM: number;
  startAltM: number;
  endAltM: number;
  typicalHours: number;
  overnight: string;
  hazards?: string[];
  notes?: string;
}

interface CuratedTrek {
  id: string;
  name: string;
  aliases: string[];
  region: string;
  country: string;
  state?: string;
  trailhead: {
    name: string;
    coordinates: { lat: number; lng: number };
  };
  minDays: number;
  typicalDays: number;
  difficulty: string;
  maxAltitudeM: number;
  stages: TrailStage[];
  bestSeasons: string[];
  closures?: string[];
  permits: string[];
  typicalFeesINR: number;
  nearestEvacuationPoints: string[];
  verifiedDate: string;
  sourceNote: string;
}

function validateCuratedTreks(): boolean {
  console.log('====================================================');
  console.log('   🏔️  VALIDATING CURATED TREK DATA (STAGE CONTINUITY)');
  console.log('====================================================');

  const jsonPath = path.resolve(__dirname, '../src/data/curatedTreks.json');
  if (!fs.existsSync(jsonPath)) {
    console.error(`❌ Curated treks file not found at: ${jsonPath}`);
    return false;
  }

  const raw = fs.readFileSync(jsonPath, 'utf8');
  let treks: CuratedTrek[];
  try {
    treks = JSON.parse(raw);
  } catch (err: any) {
    console.error(`❌ Failed to parse JSON: ${err.message}`);
    return false;
  }

  if (!Array.isArray(treks)) {
    console.error('❌ curatedTreks.json must be a JSON array of treks');
    return false;
  }

  console.log(`ℹ️ Found ${treks.length} treks in database. (Minimum required: 15)`);
  if (treks.length < 15) {
    console.error(`❌ Minimum 15 curated treks required, found ${treks.length}`);
    return false;
  }

  let errors = 0;
  let warnings = 0;

  for (let tIdx = 0; tIdx < treks.length; tIdx++) {
    const trek = treks[tIdx];
    const prefix = `[Trek ${tIdx + 1}: "${trek.name || trek.id}"]`;

    // 1. Core fields
    if (!trek.id || !trek.name) {
      console.error(`${prefix} Missing required id or name`);
      errors++;
    }

    if (!trek.trailhead || typeof trek.trailhead.coordinates?.lat !== 'number' || typeof trek.trailhead.coordinates?.lng !== 'number') {
      console.error(`${prefix} Invalid trailhead coordinates`);
      errors++;
    } else {
      const { lat, lng } = trek.trailhead.coordinates;
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        console.error(`${prefix} Trailhead coordinates out of range (${lat}, ${lng})`);
        errors++;
      }
    }

    if (!trek.minDays || trek.minDays <= 0 || !trek.typicalDays || trek.typicalDays < trek.minDays) {
      console.error(`${prefix} Invalid days: minDays (${trek.minDays}) > typicalDays (${trek.typicalDays})`);
      errors++;
    }

    if (!trek.maxAltitudeM || trek.maxAltitudeM < 2000) {
      console.error(`${prefix} Suspicious maxAltitude: ${trek.maxAltitudeM}m`);
      errors++;
    }

    if (!trek.verifiedDate || !trek.sourceNote) {
      console.error(`${prefix} Missing provenance: verifiedDate and sourceNote are mandatory`);
      errors++;
    }

    if (!Array.isArray(trek.permits) || trek.permits.length === 0) {
      console.warn(`${prefix} No permits listed`);
      warnings++;
    }

    if (!Array.isArray(trek.stages) || trek.stages.length < 2) {
      console.error(`${prefix} Minimum 2 trail stages required`);
      errors++;
      continue;
    }

    // 2. Stage-by-stage continuity & physics check
    for (let sIdx = 0; sIdx < trek.stages.length; sIdx++) {
      const stage = trek.stages[sIdx];
      const sPrefix = `${prefix} Stage ${sIdx + 1} ("${stage.from}" -> "${stage.to}")`;

      if (stage.distanceKm <= 0) {
        console.error(`${sPrefix} Distance must be positive, got ${stage.distanceKm} km`);
        errors++;
      }

      if (stage.typicalHours <= 0 || stage.typicalHours > 12) {
        console.error(`${sPrefix} Unrealistic typical hours: ${stage.typicalHours}`);
        errors++;
      }

      if (stage.startAltM <= 0 || stage.endAltM <= 0) {
        console.error(`${sPrefix} Invalid altitude: start=${stage.startAltM}m, end=${stage.endAltM}m`);
        errors++;
      }

      // Check stage continuity (stage N start must equal stage N-1 end)
      if (sIdx > 0) {
        const prev = trek.stages[sIdx - 1];

        // Name continuity
        const normFrom = stage.from.toLowerCase().replace(/[^a-z0-9]/g, '');
        const normPrevTo = prev.to.toLowerCase().replace(/[^a-z0-9]/g, '');
        const isAcclimatization = normFrom.includes('acclimatization') || normPrevTo.includes('acclimatization') || normFrom.includes('base') || normPrevTo.includes('base');

        if (!isAcclimatization && !normFrom.includes(normPrevTo) && !normPrevTo.includes(normFrom)) {
          // Allow loose match on major settlement names
          const wordsPrev = prev.to.toLowerCase().split(/\s+/);
          const hasCommonWord = wordsPrev.some(w => w.length > 3 && stage.from.toLowerCase().includes(w));
          if (!hasCommonWord) {
            console.error(`${sPrefix} Stage continuity break: from "${stage.from}" does not match previous to "${prev.to}"`);
            errors++;
          }
        }

        // Altitude continuity
        if (Math.abs(stage.startAltM - prev.endAltM) > 10) {
          console.error(`${sPrefix} Altitude continuity break: startAltM (${stage.startAltM}m) != prev endAltM (${prev.endAltM}m)`);
          errors++;
        }
      }
    }
  }

  console.log('----------------------------------------------------');
  if (errors === 0) {
    console.log(`✅ ALL ${treks.length} CURATED TREKS VALIDATED SUCCESSFULLY (0 errors, ${warnings} warnings).`);
    return true;
  } else {
    console.error(`❌ CURATED DATA VALIDATION FAILED with ${errors} error(s).`);
    return false;
  }
}

const success = validateCuratedTreks();
process.exit(success ? 0 : 1);
