import { TripRequestInputSchema, TripRequestInput } from '../schemas/planSchema.js';
import { NormalizedTripRequest } from '../types/index.js';
import { sanitizeInput } from './logger.js';
import { detectLanguage } from './i18n.js';

/**
 * Natural language parser for extracting trip intent from free text query
 */
export function parseFreeTextIntent(text: string): Partial<TripRequestInput> {
  const sanitized = sanitizeInput(text, 1000);
  const result: Partial<TripRequestInput> = {};

  // Detect query language
  const detectedLang = detectLanguage(sanitized);
  if (detectedLang !== 'en') {
    result.language = detectedLang;
  }

  // Extract duration: "3 days", "5-day", "a week", "weekend"
  const daysMatch = sanitized.match(/(\d+)\s*[- ]*(?:day|days|d)\b/i);
  if (daysMatch) {
    result.totalDays = Math.min(30, Math.max(1, parseInt(daysMatch[1], 10)));
  } else if (/\bweekend\b/i.test(sanitized)) {
    result.totalDays = 2;
  } else if (/\ba\s+week\b/i.test(sanitized)) {
    result.totalDays = 7;
  }

  // Devanagari duration & digits: "३ दिवस", "5 दिवस", "४ दिन"
  const devanagariDigits: Record<string, string> = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
  const devMatch = sanitized.match(/([०-९0-9]+)\s*(?:दिवस|दिन)/);
  if (devMatch) {
    const normalizedDigits = devMatch[1].replace(/[०-९]/g, d => devanagariDigits[d] || d);
    result.totalDays = Math.min(30, Math.max(1, parseInt(normalizedDigits, 10)));
  }

  // Multilingual duration: "3 días", "3 jours", "3 Tage", "3日間", "3日"
  const multiDaysMatch = sanitized.match(/(\d+)\s*(?:días?|jours?|tage?)\b/i) || sanitized.match(/(\d+)\s*(?:日間|日)/);
  if (multiDaysMatch && !result.totalDays) {
    result.totalDays = Math.min(30, Math.max(1, parseInt(multiDaysMatch[1], 10)));
  }

  // Extract multi-city pinned days: "3 days Pune, 2 days Mahabaleshwar"
  const pinnedRegex = /(\d+)\s*(?:days?|d|दिन|दिवस)\s*(?:in\s+)?([a-zA-Z\s]+?)(?=,|\band\b|;|\n|$)/gi;
  const pinnedMatches = Array.from(sanitized.matchAll(pinnedRegex));
  if (pinnedMatches.length >= 2) {
    const stops = pinnedMatches.map(m => ({
      name: m[2].trim(),
      stayDays: parseInt(m[1], 10)
    }));
    result.destinations = stops;
    result.destination = stops.map(s => s.name).join(' + ');
    result.totalDays = stops.reduce((sum, s) => sum + s.stayDays, 0);
    result.isMultiDestination = true;
  }

  // Extract starting/departure city: "from Mumbai", "starting Pune", "departing from Delhi"
  const fromMatch = sanitized.match(/(?:from|starting\s+(?:from\s+)?|departing\s+(?:from\s+)?)\s*([a-zA-Z\s]{3,20}?)(?=\s+(?:to|for|with|in|on|at|budget|\d|$))/i);
  if (fromMatch && fromMatch[1]) {
    const rawCity = fromMatch[1].trim();
    if (!/^(the|a|my|our)$/i.test(rawCity)) {
      result.startingCity = rawCity;
    }
  }

  // Extract destination: "to Goa", "for Kedarkantha", "trip to Varanasi", "en Barcelona", "à Paris", "in Berlin"
  const toMatch = sanitized.match(/(?:to|visit|visiting|explore|exploring|in|en|à|a|nach)\s+([a-zA-Z0-9\s]{3,30}?)(?=\s+(?:from|with|for\s+\d|para\s+\d|pour\s+\d|für\s+\d|in\s+(?:dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov)|budget|\d|$))/i);
  if (toMatch && toMatch[1]) {
    const candidateDest = toMatch[1].trim();
    if (!/^(india|travel|trip|holiday|vacation|voyage|reise|viaje)$/i.test(candidateDest)) {
      result.destination = candidateDest;
    }
  }

  // Devanagari Destination Match
  if (!result.destination) {
    if (sanitized.includes('वाराणसी') || sanitized.includes('काशी') || sanitized.includes('बनारस')) {
      result.destination = 'Varanasi';
    } else if (sanitized.includes('पुणे')) {
      result.destination = 'Pune';
    } else if (sanitized.includes('मनाली')) {
      result.destination = 'Manali';
    } else if (sanitized.includes('गोवा')) {
      result.destination = 'Goa';
    } else if (sanitized.includes('केदारकांठा')) {
      result.destination = 'Kedarkantha';
    } else if (sanitized.includes('अन्नपूर्णा')) {
      result.destination = 'Annapurna Base Camp';
    } else if (sanitized.includes('मुंबई')) {
      result.destination = 'Mumbai';
    } else if (sanitized.includes('दिल्ली')) {
      result.destination = 'Delhi';
    } else if (sanitized.includes('जयपुर')) {
      result.destination = 'Jaipur';
    } else if (sanitized.includes('लेह')) {
      result.destination = 'Leh';
    } else if (sanitized.includes('東京')) {
      result.destination = 'Tokyo';
    } else if (sanitized.includes('京都')) {
      result.destination = 'Kyoto';
    } else if (sanitized.includes('大阪')) {
      result.destination = 'Osaka';
    } else if (/\bparís\b/i.test(sanitized)) {
      result.destination = 'Paris';
    } else if (/\blondres\b/i.test(sanitized)) {
      result.destination = 'London';
    }
  }

  // Extract travelers: "2 people", "family of 4", "solo", "couple", "3 friends", "2 personas", "2人", "2 लोग"
  if (/\bsolo\b/i.test(sanitized)) {
    result.travellersCount = 1;
    result.travelers = { adults: 1, children: 0, seniors: 0 };
  } else if (/\bcouple\b/i.test(sanitized)) {
    result.travellersCount = 2;
    result.travelers = { adults: 2, children: 0, seniors: 0 };
  } else {
    const peopleMatch = sanitized.match(/(\d+)\s*(?:people|persons|adults|friends|travellers|travelers|pax|personas|personnes|personen)\b/i) ||
      sanitized.match(/(\d+)\s*(?:लोग|लोक|जण|人|名)/);
    if (peopleMatch) {
      const count = parseInt(peopleMatch[1], 10);
      result.travellersCount = count;
      result.travelers = { adults: count, children: 0, seniors: 0 };
    }
  }

  // Senior detection
  if (/\b(?:senior|seniors|elderly|parents|grandparents)\b/i.test(sanitized)) {
    result.fitnessLevel = 'beginner';
    if (result.travelers) {
      result.travelers.seniors = Math.max(1, Math.floor((result.travelers.adults || 2) / 2));
    }
  }

  // Children detection
  const childMatch = sanitized.match(/(\d+)\s*(?:kids?|children|child)\b/i);
  if (childMatch && result.travelers) {
    result.travelers.children = parseInt(childMatch[1], 10);
  }

  // Budget tier
  if (/\b(?:luxury|premium|5-star|lavish|comfort)\b/i.test(sanitized)) {
    result.budgetTier = 'luxury';
  } else if (/\b(?:budget|cheap|low-cost|student|hostel|backpacking)\b/i.test(sanitized)) {
    result.budgetTier = 'budget';
  }

  // Diet preference
  if (/\b(?:jain)\b/i.test(sanitized)) {
    result.dietaryPreference = 'jain';
  } else if (/\b(?:vegan)\b/i.test(sanitized)) {
    result.dietaryPreference = 'vegan';
  } else if (/\b(?:pure\s+veg|vegetarian|veg)\b/i.test(sanitized)) {
    result.dietaryPreference = 'vegetarian';
  } else if (/\b(?:non-veg|nonveg|meat|seafood)\b/i.test(sanitized)) {
    result.dietaryPreference = 'non-veg';
  }

  // Pace
  if (/\b(?:relaxed|chill|slow|peaceful|lazy|easy)\b/i.test(sanitized)) {
    result.pace = 'relaxed';
  } else if (/\b(?:packed|fast|intense|cover everything|see all)\b/i.test(sanitized)) {
    result.pace = 'packed';
  }

  // Fitness
  if (/\b(?:extreme|strenuous|high-altitude|hardcore)\b/i.test(sanitized)) {
    result.fitnessLevel = 'extreme';
  } else if (/\b(?:fit|athletic|regular trekker)\b/i.test(sanitized)) {
    result.fitnessLevel = 'fit';
  } else if (/\b(?:beginner|easy walk|no trekking experience)\b/i.test(sanitized)) {
    result.fitnessLevel = 'beginner';
  }

  // Interests
  const interests: string[] = [];
  if (/\b(?:trek|trekking|hike|hiking|mountain|peak)\b|ट्रेक|हिक/i.test(sanitized)) interests.push('trekking');
  if (/\b(?:beach|beaches|sea|ocean|scuba|snorkeling)\b|समुद्रकिनारा/i.test(sanitized)) interests.push('beach');
  if (/\b(?:temple|temples|ghat|spiritual|sacred|heritage|history|fort|palace)\b|मंदिर|घाट|संस्कृती|प्रवास/i.test(sanitized)) interests.push('heritage');
  if (/\b(?:wildlife|tiger|safari|national park|birds|jungle)\b/i.test(sanitized)) interests.push('wildlife');
  if (/\b(?:food|cuisine|culinary|street food|tasting|cafe)\b/i.test(sanitized)) interests.push('culinary');
  if (/\b(?:photography|scenic|sunset|views)\b/i.test(sanitized)) interests.push('photography');
  if (interests.length > 0) result.interests = interests;

  return result;
}

/**
 * Normalizes any incoming trip request into a validated, deterministic NormalizedTripRequest
 */
export function normalizeTripRequest(input: any): NormalizedTripRequest {
  let combinedInput: Partial<TripRequestInput> = {};

  // If free-text query or prompt is supplied, parse intent first
  if (typeof input === 'string') {
    combinedInput = parseFreeTextIntent(input);
  } else if (input && typeof input === 'object') {
    if (input.prompt || input.freeText || input.query) {
      const parsed = parseFreeTextIntent(input.prompt || input.freeText || input.query);
      combinedInput = { ...parsed, ...input };
    } else {
      combinedInput = { ...input };
    }
  }

  // Fallback destination if none specified
  if (!combinedInput.destination) {
    combinedInput.destination = 'Varanasi';
  }

  // Sanitize text fields
  combinedInput.destination = sanitizeInput(combinedInput.destination, 120);
  if (combinedInput.startingCity) {
    combinedInput.startingCity = sanitizeInput(combinedInput.startingCity, 100);
  }

  // Detect multi-city in destination string if destinations array is not explicitly given
  if (!combinedInput.destinations && combinedInput.destination) {
    const rawDest = combinedInput.destination;
    // Check for user-pinned allocations e.g. "3 days Pune, 2 days Mahabaleshwar"
    const pinnedMatches = Array.from(rawDest.matchAll(/(\d+)\s*(?:days?|d|दिन|दिवस)\s*(?:in\s+)?([a-zA-Z\s]+?)(?=,|\band\b|;|\n|$)/gi));
    if (pinnedMatches.length >= 2) {
      combinedInput.destinations = pinnedMatches.map(m => ({
        name: m[2].trim(),
        stayDays: parseInt(m[1], 10)
      }));
      combinedInput.isMultiDestination = true;
      if (!combinedInput.totalDays && !combinedInput.days) {
        combinedInput.totalDays = combinedInput.destinations.reduce((sum: number, d: any) => sum + (d.stayDays || 1), 0);
      }
    } else if (!/\b(?:jammu\s+and\s+kashmir|andaman\s+and\s+nicobar|daman\s+and\s+diu|dadra\s+and\s+nagar\s+haveli|trinidad\s+and\s+tobago|antigua\s+and\s+barbuda|bosnia\s+and\s+herzegovina|saint\s+vincent\s+and\s+the\s+grenadines)\b/i.test(rawDest) && !combinedInput.isRegionalArea && /(?:\band\b|\+|,|-|&)/i.test(rawDest)) {
      // Split by multi-city separators unless it's a known single region with "and" (e.g. Jammu and Kashmir)
      const parts = rawDest
        .split(/(?:,|\band\b|\+|&|-)+/gi)
        .map(p => p.replace(/circuit|tour|trip/gi, '').trim())
        .filter(p => p.length >= 3 && !/^(the|a|an|in|at|days?)$/i.test(p));

      if (parts.length >= 2) {
        combinedInput.destinations = parts.map(name => ({ name, stayDays: 1 }));
        combinedInput.isMultiDestination = true;
      }
    }
  }

  if (combinedInput.destinations && combinedInput.destinations.length > 1) {
    combinedInput.isMultiDestination = true;
  }

  // Normalize budgetTier and pace before Zod parse
  if (combinedInput.budgetTier) {
    const b = String(combinedInput.budgetTier).toLowerCase();
    if (b.includes('budg') || b.includes('cheap') || b.includes('low') || b.includes('backpacker')) {
      combinedInput.budgetTier = 'budget';
    } else if (b.includes('lux') || b.includes('high') || b.includes('prem')) {
      combinedInput.budgetTier = 'luxury';
    } else {
      combinedInput.budgetTier = 'moderate';
    }
  }

  if (combinedInput.pace) {
    const p = String(combinedInput.pace).toLowerCase();
    if (p.includes('relax') || p.includes('slow') || p.includes('chill')) {
      combinedInput.pace = 'relaxed';
    } else if (p.includes('pack') || p.includes('fast') || p.includes('rush') || p.includes('active')) {
      combinedInput.pace = 'packed';
    } else {
      combinedInput.pace = 'balanced';
    }
  }

  // Parse through Zod
  const validated = TripRequestInputSchema.parse(combinedInput);

  // Compute dates and days
  let totalDays = validated.days || validated.totalDays;
  let startDate = validated.startDate;
  let endDate = validated.endDate;

  if (startDate && endDate) {
    const startMs = new Date(startDate).getTime();
    const endMs = new Date(endDate).getTime();
    if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
      const diffDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
      totalDays = Math.min(30, Math.max(1, diffDays));
    }
  }

  if (!totalDays) {
    totalDays = 3; // sensible default
  }

  if (!startDate) {
    // Default to a date 14 days in the future
    const defaultStart = new Date();
    defaultStart.setDate(defaultStart.getDate() + 14);
    startDate = defaultStart.toISOString().split('T')[0];
  }

  if (!endDate) {
    const end = new Date(startDate);
    end.setDate(end.getDate() + (totalDays - 1));
    endDate = end.toISOString().split('T')[0];
  }

  // Normalize travelers
  const adults = validated.travelers?.adults ?? (validated.travellersCount || 1);
  const children = validated.travelers?.children ?? 0;
  const seniors = validated.travelers?.seniors ?? 0;
  const travelers = { adults, children, seniors };
  const travellersCount = adults + children + seniors;

  return {
    destination: validated.destination,
    destinations: validated.destinations,
    isMultiDestination: validated.isMultiDestination || (validated.destinations && validated.destinations.length > 1),
    startingCity: validated.startingCity,
    startDate,
    endDate,
    totalDays,
    travelers,
    travellersCount,
    fitnessLevel: validated.fitnessLevel,
    mobilityNotes: validated.mobilityNotes || validated.accessibilityNotes,
    budgetTier: validated.budgetTier,
    totalBudget: validated.totalBudget,
    dietaryPreference: validated.dietaryPreference,
    travelStyle: validated.travelStyle,
    interests: validated.interests || [],
    pace: validated.pace,
    transportPreference: validated.transportPreference,
    wakeTime: validated.wakeTime,
    returnTime: validated.returnTime,
    avoidPlaces: validated.avoidPlaces || [],
    nationality: validated.nationality || 'IN',
    language: validated.language || 'en',
    selectedAttractions: validated.selectedAttractions,
    notes: validated.notes ? sanitizeInput(validated.notes, 500) : undefined,
    coordinates: validated.coordinates,
    isRegionalArea: validated.isRegionalArea,
    regionRadiusKm: validated.regionRadiusKm,
    bbox: validated.bbox as [number, number, number, number] | undefined,
    earthLevel: validated.earthLevel,
    preselectedPois: Array.isArray(validated.preselectedPois) ? validated.preselectedPois : undefined
  };
}
