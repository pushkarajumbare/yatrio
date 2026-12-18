import { Archetype, DayPlan, PlanType } from '../types/index.js';

export interface CostCalculationInput {
  archetype: Archetype;
  totalDays: number;
  travellersCount: number;
  budgetTier: 'budget' | 'moderate' | 'luxury';
  days: DayPlan[];
  planType?: PlanType;
  currency?: string;
  transportPreference?: 'train' | 'flight' | 'bus' | 'cab' | 'rental' | 'public';
}

export interface BudgetBreakdown {
  transport: number;
  accommodation: number;
  food: number;
  activities: number;
  shopping: number;
  emergencyBuffer: number;
  intercityTravel?: number;
  localTransport?: number;
  fuelTollsParking?: number;
  entryTickets?: number;
  guidedActivities?: number;
  permits?: number;
  miscellaneous?: number;
  lowEstimate?: number;
  recommendedEstimate?: number;
  comfortableEstimate?: number;
}

export interface CostModelResult {
  totalEstimatedBudget: number;
  costPerPerson: number;
  currency: string;
  breakdown: BudgetBreakdown;
  rateBasis: string;
}

// Lodging rate per room/bed per night in INR
const LODGING_RATES: Record<Archetype, { budget: number; moderate: number; luxury: number }> = {
  alpine_trek: { budget: 700, moderate: 1200, luxury: 2500 },
  coastal_beach: { budget: 1100, moderate: 3200, luxury: 8500 },
  wildlife_nature: { budget: 1400, moderate: 4200, luxury: 11000 },
  urban_metro: { budget: 1200, moderate: 3500, luxury: 9500 },
  heritage_cultural: { budget: 900, moderate: 2800, luxury: 8000 }
};

// Daily food cost per person in INR
const DAILY_FOOD_RATES: Record<Archetype, { budget: number; moderate: number; luxury: number }> = {
  alpine_trek: { budget: 750, moderate: 1100, luxury: 1600 },
  coastal_beach: { budget: 650, moderate: 1300, luxury: 2800 },
  wildlife_nature: { budget: 650, moderate: 1250, luxury: 2600 },
  urban_metro: { budget: 600, moderate: 1400, luxury: 3200 },
  heritage_cultural: { budget: 500, moderate: 1050, luxury: 2400 }
};

// Daily transport base in INR per group
const DAILY_TRANSPORT_BASE: Record<Archetype, { budget: number; moderate: number; luxury: number }> = {
  alpine_trek: { budget: 400, moderate: 700, luxury: 1400 }, // Minimal transit on trail days
  coastal_beach: { budget: 500, moderate: 1200, luxury: 2500 },
  wildlife_nature: { budget: 1200, moderate: 2800, luxury: 5500 }, // Safari jeep costs
  urban_metro: { budget: 350, moderate: 900, luxury: 2200 },
  heritage_cultural: { budget: 300, moderate: 750, luxury: 1800 }
};

const CURRENCY_TO_INR: Record<string, number> = {
  INR: 1,
  USD: 85,
  EUR: 92,
  GBP: 110,
  JPY: 0.58,
  CNY: 12,
  VND: 0.0034,
  TRY: 2.5,
  AUD: 55,
  CAD: 62,
  CHF: 96,
  SGD: 64,
  AED: 23,
  THB: 2.4,
  NZD: 51,
  ZAR: 4.6,
  KRW: 0.062,
  PKR: 0.31,
  LKR: 0.28,
  NPR: 0.63
};

/**
 * Calculates mathematically exact budget breakdowns with zero sum mismatches.
 * Supports local currencies and transparent rule-based costing.
 */
export function calculateTripBudget(input: CostCalculationInput): CostModelResult {
  const { archetype, totalDays, travellersCount, planType = 'recommended' } = input;
  let tier = input.budgetTier;

  // Plan type modifiers
  if (planType === 'budgetSmart') {
    tier = 'budget';
  } else if (planType === 'comfortExperience') {
    tier = 'luxury';
  }

  // 1. Accommodation (1-day day trips do not require overnight accommodation)
  const nights = Math.max(0, totalDays - 1);
  const roomsNeeded = Math.ceil(travellersCount / 2);
  const nightlyRate = LODGING_RATES[archetype][tier];
  let accommodation = nights > 0 ? nightlyRate * roomsNeeded * nights : 0;

  // 2. Food
  const dailyFoodRate = DAILY_FOOD_RATES[archetype][tier];
  let food = dailyFoodRate * travellersCount * totalDays;

  // 3. Transport
  const dailyTransport = DAILY_TRANSPORT_BASE[archetype][tier];
  let transport = dailyTransport * totalDays;

  // 4. Activities & Entry Fees: Exact sum from confirmed fees; never pretend unknown entry fees are free
  let activities = 0;
  let freeActivitiesCount = 0;
  let unknownEntryFeeCount = 0;
  const hasScheduledActivities = input.days.some((d) => (d.activities || []).length > 0);
  for (const day of input.days) {
    for (const act of day.activities) {
      if ((act as any).entryFeeUnknown || act.estimatedCost === undefined || act.estimatedCost === null) {
        unknownEntryFeeCount++;
      } else if ((act.estimatedCost || 0) === 0 && act.category !== 'transit') {
        freeActivitiesCount++;
      } else {
        activities += (act.estimatedCost || 0) * travellersCount;
      }
    }
  }

  // Fallback baseline ONLY when no scheduled activities list was provided (e.g. abstract day count estimation)
  if (activities === 0 && !hasScheduledActivities) {
    activities = totalDays * 350 * travellersCount;
  }

  // 5. Shopping / Souvenirs
  let shopping = planType === 'budgetSmart'
    ? 200 * totalDays
    : planType === 'comfortExperience'
    ? 1000 * totalDays
    : 500 * totalDays;

  // Adjust for budgetSmart target (~35% lower)
  if (planType === 'budgetSmart') {
    accommodation = Math.round(accommodation * 0.70);
    food = Math.round(food * 0.75);
    transport = Math.round(transport * 0.70);
    activities = Math.round(activities * 0.85);
    shopping = Math.round(shopping * 0.50);
  } else if (planType === 'comfortExperience') {
    accommodation = Math.round(accommodation * 1.35);
    food = Math.round(food * 1.30);
    transport = Math.round(transport * 1.40);
    activities = Math.round(activities * 1.25);
    shopping = Math.round(shopping * 1.50);
  }

  // Local currency scaling
  const currency = input.currency || 'INR';
  const rateToInr = CURRENCY_TO_INR[currency] || 1;

  if (currency !== 'INR' && rateToInr !== 1) {
    const convert = (inr: number) => {
      const val = inr / rateToInr;
      if (rateToInr < 0.1) {
        return Math.round(val / 10) * 10;
      }
      return Math.round(val);
    };

    accommodation = Math.max(10, convert(accommodation));
    food = Math.max(10, convert(food));
    transport = Math.max(5, convert(transport));
    activities = Math.max(5, convert(activities));
    shopping = Math.max(5, convert(shopping));
  }

  // Subtotal before contingency
  const subtotal = transport + accommodation + food + activities + shopping;

  // 6. Emergency Buffer / Contingency: ~8-10% of subtotal (guaranteeing exact sum)
  const emergencyBuffer = Math.round(subtotal * 0.08);

  // Exact Sum
  const totalEstimatedBudget = transport + accommodation + food + activities + shopping + emergencyBuffer;
  const costPerPerson = Math.round(totalEstimatedBudget / travellersCount);

  const isDriveOrCab = input.transportPreference === 'cab' || input.transportPreference === 'rental';
  const fuelTollsParking = isDriveOrCab ? Math.round(transport * 0.25) : 0;
  const localTransport = Math.round((transport - fuelTollsParking) * (isDriveOrCab ? 0.55 : 0.45));
  const intercityTravel = Math.max(0, transport - fuelTollsParking - localTransport);

  const entryTickets = Math.round(activities * 0.65);
  const permits = archetype === 'alpine_trek' || archetype === 'wildlife_nature' ? Math.round(activities * 0.15) : 0;
  const guidedActivities = Math.max(0, activities - entryTickets - permits);

  return {
    totalEstimatedBudget,
    costPerPerson,
    currency,
    breakdown: {
      transport,
      accommodation,
      food,
      activities,
      shopping,
      emergencyBuffer,
      intercityTravel,
      localTransport,
      fuelTollsParking,
      entryTickets,
      guidedActivities,
      permits,
      miscellaneous: shopping + emergencyBuffer,
      lowEstimate: Math.round(totalEstimatedBudget * 0.85),
      recommendedEstimate: totalEstimatedBudget,
      comfortableEstimate: Math.round(totalEstimatedBudget * 1.25),
    },
    rateBasis: `Deterministic rule-based pricing for ${tier} tier (${planType}) in ${archetype} archetype (${currency}).${
      unknownEntryFeeCount > 0 || freeActivitiesCount > 0
        ? ` Entry fees: ${freeActivitiesCount} confirmed free, ${unknownEntryFeeCount} unverified/unavailable (excluded from activity total — confirm ticket rates locally).`
        : ''
    }`
  };
}
