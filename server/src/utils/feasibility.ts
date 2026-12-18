import { FeasibilityResult, NormalizedTripRequest, ClassificationResult } from '../types/index.js';
import { classifyDestination } from './geoClassifier.js';

interface CuratedFeasibilityRule {
  destinationKeywords: string[];
  minDays: number;
  maxAltitudeM: number;
  openMonths: number[]; // 1-12
  closedSeasonWarning?: string;
  minFitness: 'beginner' | 'moderate' | 'fit' | 'extreme';
  unsuitableForYoungChildren?: boolean;
  unsuitableForSeniors?: boolean;
  alternativesForShortDays: string[];
  alternativesForOffSeason: string[];
}

const CURATED_FEASIBILITY_RULES: CuratedFeasibilityRule[] = [
  {
    destinationKeywords: ['annapurna base camp', 'abc trek', 'abc'],
    minDays: 7,
    maxAltitudeM: 4130,
    openMonths: [3, 4, 5, 9, 10, 11, 12],
    closedSeasonWarning: 'Monsoon (June-August) brings severe leeches, landslides, and obscured mountain vistas. Winter (Jan-Feb) can experience heavy snow.',
    minFitness: 'moderate',
    unsuitableForYoungChildren: true,
    alternativesForShortDays: ['Poon Hill Trek (4-5 days)', 'Australian Camp & Dhampus Day Hike (2 days)'],
    alternativesForOffSeason: ['Mustang Valley Trek (Rain-shadow)', 'Pokhara Lakeside & Sarangkot (All-season)']
  },
  {
    destinationKeywords: ['everest base camp', 'ebc trek', 'ebc'],
    minDays: 11,
    maxAltitudeM: 5364,
    openMonths: [3, 4, 5, 9, 10, 11],
    closedSeasonWarning: 'Monsoon brings flight cancellations to Lukla. Deep winter (Dec-Feb) temperatures drop below -20°C with severe ice.',
    minFitness: 'fit',
    unsuitableForYoungChildren: true,
    unsuitableForSeniors: true,
    alternativesForShortDays: ['Namche Bazaar Panorama Trek (5-6 days)', 'Everest View Hotel Helitrek (3 days)'],
    alternativesForOffSeason: ['Kathmandu Valley Heritage Circuit (All-season)']
  },
  {
    destinationKeywords: ['kedarkantha', 'kedar kantha'],
    minDays: 4,
    maxAltitudeM: 3800,
    openMonths: [1, 2, 3, 4, 5, 10, 11, 12],
    closedSeasonWarning: 'July-August monsoon causes road washouts and landslide risk along the Tons River approach.',
    minFitness: 'beginner',
    unsuitableForSeniors: true,
    alternativesForShortDays: ['Juda Ka Talab Lake Camp (3 days)', 'Sankri Heritage Hamlet & Forest Walk (2 days)'],
    alternativesForOffSeason: ['Mussoorie & George Everest Hill Walk (Monsoon-friendly)']
  },
  {
    destinationKeywords: ['roopkund', 'roop kund'],
    minDays: 7,
    maxAltitudeM: 4800,
    openMonths: [5, 6, 9, 10],
    closedSeasonWarning: 'Strictly closed from November to April due to impenetrable snow and sub-zero blizzard hazards.',
    minFitness: 'fit',
    unsuitableForYoungChildren: true,
    unsuitableForSeniors: true,
    alternativesForShortDays: ['Ali Bedni Bugyal Meadow Hike (4-5 days)'],
    alternativesForOffSeason: ['Auli Meadows & Gorson Bugyal (Winter-accessible)']
  },
  {
    destinationKeywords: ['hampta pass', 'hamta pass'],
    minDays: 5,
    maxAltitudeM: 4287,
    openMonths: [6, 7, 8, 9, 10],
    closedSeasonWarning: 'Closed from November to May due to heavy snow blocking the pass crossover into Spiti.',
    minFitness: 'moderate',
    unsuitableForYoungChildren: true,
    alternativesForShortDays: ['Bhrigu Lake Trek (3-4 days)', 'Chikka Valley Day Walk from Jobra (2 days)'],
    alternativesForOffSeason: ['Solang Valley & Old Manali Trails (Winter-friendly)']
  },
  {
    destinationKeywords: ['valley of flowers', 'hemkund sahib'],
    minDays: 5,
    maxAltitudeM: 4329,
    openMonths: [7, 8, 9], // July - September only!
    closedSeasonWarning: 'The National Park is strictly closed from October to June. The valley floor remains buried under 10-15 feet of winter snow.',
    minFitness: 'moderate',
    alternativesForShortDays: ['Ghangaria Base Day Walk (3 days)'],
    alternativesForOffSeason: ['Chopta - Tungnath - Chandrashila (Open spring & autumn)', 'Rishikesh & Dehradun Valley (Year-round)']
  },
  {
    destinationKeywords: ['chadar', 'chadar trek', 'zanskar frozen river'],
    minDays: 8,
    maxAltitudeM: 3390,
    openMonths: [1, 2], // January - mid February ONLY!
    closedSeasonWarning: 'The Chadar frozen river trek exists ONLY in peak winter (January - mid-February) when the river freezes solid. During other months the river is swift running open water.',
    minFitness: 'fit',
    unsuitableForYoungChildren: true,
    unsuitableForSeniors: true,
    alternativesForShortDays: ['Leh Winter Heritage & Indus Valley monasteries (4 days)'],
    alternativesForOffSeason: ['Markha Valley Trek (Summer: June-Sept)', 'Nubra Valley & Pangong Lake (Summer)']
  }
];

/**
 * Validates travel request feasibility against physical safety rules, seasonal closures, and group mobility limits.
 */
export function checkTripFeasibility(
  request: NormalizedTripRequest | any,
  classification?: ClassificationResult
): FeasibilityResult {
  const resolvedClass = classification || classifyDestination(request.destination || 'India');
  const destLower = (request.destination || '').toLowerCase().trim();
  const reasons: string[] = [];
  const alternatives: string[] = [];
  let severity: 'ok' | 'warning' | 'infeasible' = 'ok';

  // Determine trip start month (1-12)
  let tripMonth: number | undefined;
  if (request.startDate) {
    const d = new Date(request.startDate);
    if (!isNaN(d.getTime())) {
      tripMonth = d.getMonth() + 1; // 1-indexed
    }
  }

  // 1. Check against curated trek / destination safety rules
  for (const rule of CURATED_FEASIBILITY_RULES) {
    const matched = rule.destinationKeywords.some(kw => 
      destLower === kw || destLower.includes(kw) || kw.includes(destLower)
    );

    if (matched) {
      // Days check
      if (request.totalDays < rule.minDays) {
        severity = 'infeasible';
        reasons.push(
          `Requested duration of ${request.totalDays} day(s) is insufficient for safe completion of ${request.destination}. Minimum required: ${rule.minDays} days (including mandatory high-altitude acclimatization).`
        );
        alternatives.push(...rule.alternativesForShortDays);
      }

      // Season check
      if (tripMonth && !rule.openMonths.includes(tripMonth)) {
        severity = 'infeasible';
        const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        reasons.push(
          `${request.destination} is not safely accessible in ${monthNames[tripMonth]}. ${rule.closedSeasonWarning}`
        );
        alternatives.push(...rule.alternativesForOffSeason);
      }

      // Group fitness & vulnerability check
      const hasChildren = (request.travelers?.children ?? 0) > 0 || request.groupType === 'family';
      const hasSeniors = (request.travelers?.seniors ?? 0) > 0 || request.groupType === 'seniors' || (request.travelerAges?.some((a: number) => a >= 65) ?? false);

      if (rule.unsuitableForYoungChildren && hasChildren) {
        if (severity !== 'infeasible') severity = 'warning';
        reasons.push(
          `Extreme altitude (>3,800m) and sub-zero temperatures at ${request.destination} present medical hazards for young children.`
        );
      }

      if (rule.unsuitableForSeniors && hasSeniors && request.fitnessLevel !== 'extreme') {
        if (severity !== 'infeasible') severity = 'warning';
        reasons.push(
          `Strenuous multi-day ascent above 4,000m at ${request.destination} requires certified medical clearance for senior travelers.`
        );
      }

      if (rule.minFitness === 'fit' && request.fitnessLevel === 'beginner') {
        if (severity !== 'infeasible') severity = 'warning';
        reasons.push(
          `${request.destination} requires prior high-altitude endurance. For beginner fitness, a guided porter/support setup and pre-trek training are mandatory.`
        );
      }

      return {
        ok: severity === 'ok',
        severity,
        reasons,
        alternatives: Array.from(new Set(alternatives)),
        maxAltitudeM: rule.maxAltitudeM,
        minDaysRecommended: rule.minDays
      };
    }
  }

  // 2. Generic high-altitude checks if classified as alpine_trek
  if (resolvedClass.primary === 'alpine_trek') {
    if (request.totalDays < 3) {
      severity = 'warning';
      reasons.push(
        `Multi-day alpine trekking generally requires at least 3-4 days to include safe approach, trail stages, and return transit.`
      );
      alternatives.push('Scenic mountain day-hike with town base', 'Hill station viewpoints circuit');
    }

    if ((request.travelers?.seniors ?? 0) > 0 && request.fitnessLevel === 'beginner') {
      if (severity === 'ok') severity = 'warning';
      reasons.push('Alpine trails include steep rocky terrain and altitude changes; easy walking routes or vehicle-assisted viewpoints recommended.');
    }
  }

  // 3. Multi-city pacing check
  if (request.destinations && request.destinations.length > request.totalDays) {
    severity = 'infeasible';
    reasons.push(
      `Request contains ${request.destinations.length} destination stops for only ${request.totalDays} day(s). Minimum 1 day per destination is required.`
    );
    alternatives.push(`Reduce destination count to max ${request.totalDays} stops or increase total trip days.`);
  }

  return {
    ok: severity === 'ok',
    severity,
    reasons,
    alternatives: Array.from(new Set(alternatives))
  };
}
