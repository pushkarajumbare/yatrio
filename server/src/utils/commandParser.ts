import { z } from 'zod';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';
export type TargetPosition = 'start' | 'end' | 'after_lunch' | 'before_sunset';

export const AddPlaceCommandSchema = z.object({
  action: z.literal('add_place'),
  placeQuery: z.string().min(1),
  city: z.string().optional(),
  day: z.number().int().optional(),
  timeOfDay: z.enum(['morning', 'afternoon', 'evening']).optional(),
  targetPosition: z.enum(['start', 'end', 'after_lunch', 'before_sunset']).optional(),
  notes: z.string().optional()
});

export const RemovePlaceCommandSchema = z.object({
  action: z.literal('remove_place'),
  placeQuery: z.string().min(1),
  day: z.number().int().optional()
});

export const ReplacePlaceCommandSchema = z.object({
  action: z.literal('replace_place'),
  oldPlaceQuery: z.string().min(1),
  newPlaceQuery: z.string().min(1),
  day: z.number().int().optional()
});

export const MovePlaceCommandSchema = z.object({
  action: z.literal('move_place'),
  placeQuery: z.string().min(1),
  fromDay: z.number().int().optional(),
  toDay: z.number().int(),
  timeOfDay: z.enum(['morning', 'afternoon', 'evening']).optional()
});

export const SetPaceCommandSchema = z.object({
  action: z.literal('set_pace'),
  pace: z.enum(['relaxed', 'balanced', 'packed'])
});

export const SetBudgetCommandSchema = z.object({
  action: z.literal('set_budget'),
  budget: z.number().positive()
});

export const AddDayCommandSchema = z.object({
  action: z.literal('add_day'),
  count: z.number().int().positive().default(1)
});

export const RemoveDayCommandSchema = z.object({
  action: z.literal('remove_day'),
  day: z.number().int().positive().optional()
});

export const ChangeHotelAreaCommandSchema = z.object({
  action: z.literal('change_hotel_area'),
  area: z.string().min(1),
  day: z.number().int().optional()
});

export const AddFoodStopCommandSchema = z.object({
  action: z.literal('add_food_stop'),
  cuisineOrPlace: z.string().optional(),
  day: z.number().int().optional(),
  mealType: z.enum(['breakfast', 'lunch', 'dinner']).optional()
});

export const ReduceCrowdingCommandSchema = z.object({
  action: z.literal('reduce_crowding'),
  day: z.number().int().optional()
});

export const AddNearbyCategoryCommandSchema = z.object({
  action: z.literal('add_nearby_category'),
  category: z.string().min(2),
  city: z.string().optional(),
  count: z.number().int().min(1).max(5).default(2),
  day: z.number().int().optional()
});

export const OptimizeRoutesCommandSchema = z.object({
  action: z.literal('optimize_routes'),
  mode: z.enum(['minimize_travel', 'group_category', 'replace_low_rated', 'budget_friendly']),
  category: z.string().optional(),
  day: z.number().int().optional()
});

export const TripCommandSchema = z.discriminatedUnion('action', [
  AddPlaceCommandSchema,
  RemovePlaceCommandSchema,
  ReplacePlaceCommandSchema,
  MovePlaceCommandSchema,
  SetPaceCommandSchema,
  SetBudgetCommandSchema,
  AddDayCommandSchema,
  RemoveDayCommandSchema,
  ChangeHotelAreaCommandSchema,
  AddFoodStopCommandSchema,
  ReduceCrowdingCommandSchema,
  AddNearbyCategoryCommandSchema,
  OptimizeRoutesCommandSchema
]);

export type TripCommand = z.infer<typeof TripCommandSchema>;

export interface CommandParseResult {
  commands: TripCommand[];
  rawText: string;
  detectedLanguage: 'English' | 'Hindi' | 'Marathi' | 'Hinglish' | 'Spanish' | 'French' | 'German' | 'Japanese';
  summary: string;
}

/**
 * Maps day words across English, Hindi, and Marathi to 1-based day numbers.
 * Supports special relative references like -1 for last day.
 */
function extractDayReference(text: string, tomorrowDayNumber = 2): { day?: number; cleaned: string } {
  let working = text;
  let day: number | undefined;

  // Relative date expressions: "day after tomorrow", "tomorrow"
  if (/\bday\s+after\s+tomorrow\b/i.test(working)) {
    day = tomorrowDayNumber + 1;
    working = working.replace(/\b(?:for|on|to)\s+day\s+after\s+tomorrow\b|\bday\s+after\s+tomorrow\b/gi, ' ');
    return { day, cleaned: working.trim() };
  }
  if (/\btomorrow\b/i.test(working)) {
    day = tomorrowDayNumber;
    working = working.replace(/\b(?:for|on|to)\s+tomorrow\b|\btomorrow\b/gi, ' ');
    return { day, cleaned: working.trim() };
  }

  // 1. English patterns
  const lastDayMatch = working.match(/\b(?:on\s+)?(?:the\s+)?last\s+day\b/i);
  if (lastDayMatch) {
    day = -1;
    working = working.replace(lastDayMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  const engDayMatch = working.match(/\b(?:on\s+|in\s+|from\s+|to\s+)?(?:day|d)\s*(\d+)\b/i);
  if (engDayMatch) {
    day = parseInt(engDayMatch[1], 10);
    working = working.replace(engDayMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  // 2. Hindi patterns
  const hinLastDay = working.match(/(?:आखिरी|अंतिम)\s+दिन/i);
  if (hinLastDay) {
    day = -1;
    working = working.replace(hinLastDay[0], ' ');
    return { day, cleaned: working.trim() };
  }

  const hinOrdinalMap: Record<string, number> = {
    'पहले': 1, 'पहला': 1, 'दूसरे': 2, 'दूसरा': 2, 'तीसरे': 3, 'तीसरा': 3,
    'चौथे': 4, 'चौथा': 4, 'पांचवे': 5, 'पांचवा': 5, 'छठे': 6, 'छठा': 6
  };
  const hinOrdMatch = working.match(/(पहले|पहला|दूसरे|दूसरा|तीसरे|तीसरा|चौथे|चौथा|पांचवे|पांचवा|छठे|छठा)\s+दिन/i);
  if (hinOrdMatch) {
    day = hinOrdinalMap[hinOrdMatch[1]];
    working = working.replace(hinOrdMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  const hinNumMatch = working.match(/(?:दिन|रोज़)\s*(\d+)/i);
  if (hinNumMatch) {
    day = parseInt(hinNumMatch[1], 10);
    working = working.replace(hinNumMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  // 3. Marathi patterns
  const mar1Match = working.match(/(?:पहिल्या|पहिला|pahilya)\s+(?:दिवशी|divshi)/i);
  if (mar1Match) {
    day = 1;
    working = working.replace(mar1Match[0], ' ');
    return { day, cleaned: working.trim() };
  }
  const mar2Match = working.match(/(?:दुसऱ्या|dusrya)\s+(?:दिवशी|divshi)/i);
  if (mar2Match) {
    day = 2;
    working = working.replace(mar2Match[0], ' ');
    return { day, cleaned: working.trim() };
  }
  const mar3Match = working.match(/(?:तिसऱ्या|tisrya)\s+(?:दिवशी|divshi)/i);
  if (mar3Match) {
    day = 3;
    working = working.replace(mar3Match[0], ' ');
    return { day, cleaned: working.trim() };
  }

  const marLastDay = working.match(/शेवटच्या\s+दिवशी/i);
  if (marLastDay) {
    day = -1;
    working = working.replace(marLastDay[0], ' ');
    return { day, cleaned: working.trim() };
  }

  const marOrdinalMap: Record<string, number> = {
    'पहिल्या': 1, 'पहिला': 1, 'दुसऱ्या': 2, 'दुसरा': 2, 'तिसऱ्या': 3, 'तिसरा': 3,
    'चौथ्या': 4, 'चौथा': 4, 'पाचव्या': 5, 'पाचवा': 5, 'सहाव्या': 6, 'सहावा': 6
  };
  const marOrdMatch = working.match(/(पहिल्या|पहिला|दुसऱ्या|दुसरा|तिसऱ्या|तिसरा|चौथ्या|चौथा|पाचव्या|पाचवा|सहाव्या|सहावा)\s+दिवशी/i);
  if (marOrdMatch) {
    day = marOrdinalMap[marOrdMatch[1]];
    working = working.replace(marOrdMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  const marNumMatch = working.match(/दिवस\s*(\d+)/i);
  if (marNumMatch) {
    day = parseInt(marNumMatch[1], 10);
    working = working.replace(marNumMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  // 4. Spanish / French / German / Japanese patterns
  const multiLastMatch = working.match(/\b(?:el\s+último\s+día|le\s+dernier\s+jour|am\s+letzten\s+tag|最終日)\b/i);
  if (multiLastMatch) {
    day = -1;
    working = working.replace(multiLastMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  const multiDayMatch = working.match(/\b(?:en\s+el\s+día|en\s+día|día|dans\s+le\s+jour|au\s+jour|jour|an\s+tag|am\s+tag|tag)\s*(\d+)\b/i) || working.match(/(\d+)\s*日目(?:に)?/);
  if (multiDayMatch) {
    day = parseInt(multiDayMatch[1], 10);
    working = working.replace(multiDayMatch[0], ' ');
    return { day, cleaned: working.trim() };
  }

  return { day: undefined, cleaned: working };
}

/**
 * Maps time of day keywords (morning 7-12, afternoon 12-17, evening 17-21)
 * across English, Hindi, and Marathi.
 */
function extractTimeOfDayReference(text: string): {
  timeOfDay?: TimeOfDay;
  targetPosition?: TargetPosition;
  cleaned: string;
} {
  let working = text;
  let timeOfDay: TimeOfDay | undefined;
  let targetPosition: TargetPosition | undefined;

  // Specific positional anchors
  if (/(?:\bafter\s+lunch\b|दुपारच्या\s+जेवणानंतर|लंच\s+के\s+बाद)/i.test(working)) {
    timeOfDay = 'afternoon';
    targetPosition = 'after_lunch';
    working = working.replace(/(?:\bafter\s+lunch\b|दुपारच्या\s+जेवणानंतर|लंच\s+के\s+बाद)/gi, ' ');
  } else if (/(?:\bbefore\s+sunset\b|सूर्यास्तापूर्वी|सूर्यास्त\s+से\s+पहले)/i.test(working)) {
    timeOfDay = 'evening';
    targetPosition = 'before_sunset';
    working = working.replace(/(?:\bbefore\s+sunset\b|सूर्यास्तापूर्वी|सूर्यास्त\s+से\s+पहले)/gi, ' ');
  } else if (/(?:\b(?:at\s+sunset|sunset)\b|सूर्यास्त\s+के\s+समय|सूर्यास्त)/i.test(working)) {
    timeOfDay = 'evening';
    targetPosition = 'before_sunset';
    working = working.replace(/(?:\b(?:at\s+sunset|sunset)\b|सूर्यास्त\s+के\s+समय|सूर्यास्त)/gi, ' ');
  }

  // General time of day windows
  if (!timeOfDay) {
    if (/(?:\b(?:morning|early\s+morning|mañana|matin|morgen|vormittag)\b|सकाळी|सुबह|朝|午前)/i.test(working)) {
      timeOfDay = 'morning';
      working = working.replace(/(?:\b(?:morning|early\s+morning|mañana|matin|morgen|vormittag)\b|सकाळी|सुबह|朝|午前)/gi, ' ');
    } else if (/(?:\b(?:afternoon|noon|midday|tarde|après-midi|nachmittag)\b|दुपारी|दोपहर(?:\s+में)?|昼|午後)/i.test(working)) {
      timeOfDay = 'afternoon';
      working = working.replace(/(?:\b(?:afternoon|noon|midday|tarde|après-midi|nachmittag)\b|दुपारी|दोपहर(?:\s+में)?|昼|午後)/gi, ' ');
    } else if (/(?:\b(?:evening|night|noche|soir|abend)\b|संध्याकाळी|शाम|रात|夕方|夜)/i.test(working)) {
      timeOfDay = 'evening';
      working = working.replace(/(?:\b(?:evening|night|noche|soir|abend)\b|संध्याकाळी|शाम|रात|夕方|夜)/gi, ' ');
    }
  }

  return { timeOfDay, targetPosition, cleaned: working.trim() };
}

/**
 * Cleans extracted place name by stripping residual prepositions, particles, and connector words.
 */
function cleanPlaceName(rawName: string): string {
  let clean = rawName.trim();

  // Strip connector phrases like "on day 2", "to day 2", "in day 3", "from day 1", etc.
  clean = clean.replace(/\b(?:on|in|to|at|for|from|en|au|dans|am|an)\s+(?:day|d|día|jour|tag)\s*\d+\b/gi, '');
  clean = clean.replace(/\b(?:from|in|of|on|to)\s+(?:the\s+|my\s+)?(?:itinerary|trip|schedule|plan)\b/gi, '');
  clean = clean.replace(/\b(?:on|in|at|por|en|dans|am)\s+(?:morning|afternoon|evening|night|mañana|tarde|noche|matin|soir|morgen|abend)\b/gi, '');
  clean = clean.replace(/\b(?:to\s+my\s+plan|to\s+itinerary|please|also|can\s+you|por\s+favor|s'il\s+vous\s+plaît|bitte)\b/gi, '');

  // Strip Hindi/Marathi particles (must be separated by whitespace to avoid clipping words like किला or किल्ला)
  clean = clean.replace(/\s+(?:में|को|पर|के\s+लिए|मध्ये|ला|वर|साठी)\s*$/gi, '');
  clean = clean.replace(/^\s*(?:में|को|पर|के\s+लिए|मध्ये|ला|वर|साठी)\s+/gi, '');
  clean = clean.replace(/(?:を|に|へ)\s*$/gi, '');

  // Strip leading action/inquiry/search helper phrases and trailing Hindi/Marathi/English verbs
  clean = clean.replace(/^\s*(?:please\s+|can\s+you\s+)?(?:check\s+for|search\s+for|look\s+for|find\s+and\s+add|find|search|check)\s+/gi, '');
  clean = clean.replace(/\s+(?:and\s+)?(?:add|put|include|schedule)(?:\s+it|\s+this|\s+that)?\s*$/gi, '');
  clean = clean.replace(/\s+(?:add\s+karo|add\s+karein|add\s+kardo|jodo|daalo|taka|karo|kara)\s*$/gi, '');
  clean = clean.replace(/^\s*(?:add|insert|include|visit|put|remove|drop|delete|añadir|agregar|eliminar|quitar|ajouter|supprimer|hinzufügen|entfernen|löschen|visitar|visiter|besuchen|जोड़ो|जोड़ें|डालो|समाविष्ट करा|टाका|जोडा|काढा|हटाओ)\s+/gi, '');
  clean = clean.replace(/^(?:this|that|the)\s+/i, '');
  clean = clean.replace(/\s*(?:を追加|を削除|hinzufügen|entfernen)$/gi, '');

  // Strip punctuation and normalize whitespace
  clean = clean.replace(/[.,:;!?|।、]/g, ' ').replace(/\s+/g, ' ').trim();

  // Strip trailing Japanese particles that might have preceded punctuation or spaces
  clean = clean.replace(/(?:[をにへ]\s*)+$/gi, '').trim();

  return clean;
}

/**
 * Detects the predominant language of the instruction text.
 */
export function detectInstructionLanguage(text: string): 'English' | 'Hindi' | 'Marathi' | 'Hinglish' | 'Spanish' | 'French' | 'German' | 'Japanese' {
  if (/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(text)) {
    return 'Japanese';
  }
  if (/[\u0900-\u097F]/.test(text)) {
    if (/दुसऱ्या|दिवशी|किल्ला|टाका|करा|नाही|आहे|सकाळी|दुपारी|संध्याकाळी|वगळा|काढा|भेट/.test(text)) {
      return 'Marathi';
    }
    return 'Hindi';
  }
  if (/\b(?:karo|kardo|karein|daalo|jodo|hatao|theek|hai|haan|yaha|idhar|pichla|wapas|me|ko|pe|bhi|ka|ki|ke|dopahar|subah|shaam|chalega|accha)\b/i.test(text)) {
    return 'Hinglish';
  }
  if (/[¿¡]/.test(text) || /\b(?:añadir|agregar|eliminar|quitar|día|días|por\s+favor|último|mañana|tarde|noche|reemplazar)\b/i.test(text)) {
    return 'Spanish';
  }
  if (/\b(?:ajouter|supprimer|jour|jours|matin|après-midi|soir|dernier|remplacer|s'il\s+vous\s+plaît)\b/i.test(text)) {
    return 'French';
  }
  if (/\b(?:hinzufügen|entfernen|löschen|tag|tage|morgen|nachmittag|abend|letzten|bitte|ersetzen)\b/i.test(text)) {
    return 'German';
  }
  return 'English';
}

/**
 * Parses a single clause or sentence into a typed TripCommand.
 */
function parseSingleCommandClause(clause: string, tomorrowDayNumber = 2): TripCommand | null {
  const text = clause.trim();
  if (!text) return null;

  // Normalize compound "Find X and add it to Y" or "check for X add" before clause parsing
  let preNormalized = text
    .replace(
      /^(?:please\s+|can\s+you\s+)?(?:check\s+for|find|search\s+for|look\s+up)\s+(.+?)\s+(?:and\s+)?(?:add|put|include|schedule)(?:\s+it|\s+this|\s+that)?\b(.*)$/i,
      'add $1$2'
    )
    .replace(
      /^(?:please\s+|can\s+you\s+)?(?:check\s+for|search\s+for|find)\s+(.+?)\s+add\s*$/i,
      'add $1'
    )
    .trim();

  // Extract explicit city target if stated ("in Varanasi", "to Ayodhya", "Ayodhya mein")
  let explicitCity: string | undefined;
  const cityPrepMatch =
    preNormalized.match(/\b(?:in|to|for)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)(?=\s+(?:day\s*\d+|plan|itinerary)\b|\s*$)/i) ||
    preNormalized.match(/^([A-Za-z][a-zA-Z]+)\s+(?:mein|me|ke|madhe|madhye)\s+/i);
  if (cityPrepMatch) {
    const candidateCity = cityPrepMatch[1].trim();
    if (!/^(?:day|the|my|this|that|it|plan|trip|schedule|itinerary|morning|afternoon|evening|last|first|all|more|nearby)$/i.test(candidateCity)) {
      explicitCity = candidateCity;
    }
  }

  // 0. Natural-language organizer commands (reduce crowding, optimize routes, group category, add category, replace low-rated, budget-friendly)
  if (/\b(?:less\s+crowded|fewer\s+stops|reduce\s+(?:the\s+)?crowding|lighten\s+(?:day|the\s+schedule)|keep\s+day\s*\d*\s*light)\b/i.test(preNormalized) ||
      /\bmake\s+(?:day|d)\s*\d+\s+(?:more\s+)?relaxed\b/i.test(preNormalized) ||
      /\bday\s*\d+\s+thoda\s+relaxed\s+kara?\b/i.test(preNormalized)) {
    const dayRef = extractDayReference(preNormalized, tomorrowDayNumber);
    return { action: 'reduce_crowding', day: dayRef.day };
  }
  if (/\b(?:reduce\s+(?:unnecessary\s+)?travel(?:\s+time)?|minimi[sz]e\s+travel|optimi[sz]e\s+(?:the\s+|day\s*\d+\s*)?(?:routes?|day\s*\d+)|less\s+driving|keep\s+all\s+my\s+selected\s+places)\b/i.test(preNormalized)) {
    const dayRef = extractDayReference(preNormalized, tomorrowDayNumber);
    return { action: 'optimize_routes', mode: 'minimize_travel', day: dayRef.day };
  }
  if (/\b(?:keep|group)\s+(?:all\s+)?(historical|heritage|spiritual|temple|beach|nature|fort|museum)s?\b.*?\btogether\b/i.test(preNormalized) ||
      /\bgive\s+more\s+time\s+to\s+(temples?|spiritual|heritage|nature|museums?|forts?|beaches?)\b/i.test(preNormalized)) {
    const catMatch = preNormalized.match(/\b(historical|heritage|spiritual|temple|beach|nature|fort|museum)/i);
    const normCat = catMatch?.[1]?.toLowerCase() === 'temple' ? 'spiritual' : (catMatch?.[1]?.toLowerCase() || 'historical');
    return { action: 'optimize_routes', mode: 'group_category', category: normCat };
  }
  if (/\b(?:replace\s+low[- ]?rated|swap\s+weak|upgrade\s+low[- ]?rated)\b/i.test(preNormalized)) {
    return { action: 'optimize_routes', mode: 'replace_low_rated' };
  }
  if (/\b(?:more\s+budget[- ]?friendly|cheaper\s+(?:trip|plan)|save\s+money|lower\s+budget)\b/i.test(preNormalized)) {
    return { action: 'optimize_routes', mode: 'budget_friendly' };
  }
  const addCategoryMatch =
    preNormalized.match(
      /(?:add|find\s+and\s+add)\s+(?:(?:(\d+|one|two|three|four|five)\s+)?(?:more|nearby|another|some|local|famous|popular|best|top)\s+(historical|heritage|spiritual|cultural|nature|adventure|religious|forts?|beaches?|temples?|lakes?|waterfalls?|museums?|viewpoints?|attractions?|places?|sites?|spots?|experiences?)|(\d+|one|two|three|four|five)\s+(historical|heritage|spiritual|cultural|nature|adventure|religious|forts?|beaches?|temples?|lakes?|waterfalls?|museums?|viewpoints?|attractions?|places?|sites?|spots?|experiences?)|(historical|heritage|spiritual|cultural|nature|adventure|religious)?\s*(forts|beaches|temples|lakes|waterfalls|museums|viewpoints|attractions|places|sites|spots|experiences))(?:\s+(?:spots?|places?|sites?|attractions?|experiences?))?\b/i
    ) ||
    preNormalized.match(
      /(?:add|find\s+and\s+add)\s+(?:(\d+|one|two|three|four|five)\s+)?(historical|heritage|spiritual|cultural|nature|adventure|religious)\s+(?:spots?|places?|sites?|attractions?|experiences?)\b/i
    ) ||
    preNormalized.match(/^([A-Za-z]+)\s+ke\s+aur\s+(mandir|temple|temples|ghats?|spots?|places?)\s+dikhao/i);
  if (addCategoryMatch && !/\b(?:find\s+more\s+highly|what|which|how)\b/i.test(preNormalized)) {
    const dayRef = extractDayReference(preNormalized, tomorrowDayNumber);
    const wordToNum: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
    const isHindiShow = /\bke\s+aur\b.*\bdikhao\b/i.test(preNormalized);
    if (isHindiShow) {
      return {
        action: 'add_nearby_category',
        category: /mandir|temple/i.test(addCategoryMatch[2]) ? 'spiritual' : addCategoryMatch[2].toLowerCase(),
        city: addCategoryMatch[1],
        count: 2,
        day: dayRef.day,
      };
    }
    const isBranch1 = addCategoryMatch.length >= 7;
    const rawCnt = ((isBranch1 ? addCategoryMatch[1] || addCategoryMatch[3] : addCategoryMatch[1]) || '2').toLowerCase();
    const rawCategory = (isBranch1 ? addCategoryMatch[2] || addCategoryMatch[4] || addCategoryMatch[6] || addCategoryMatch[5] : addCategoryMatch[2]) || 'attractions';
    const count = Math.min(5, Math.max(1, Number(rawCnt) || wordToNum[rawCnt] || 2));
    return { action: 'add_nearby_category', category: rawCategory.toLowerCase(), city: explicitCity, count, day: dayRef.day };
  }

  // Do not misparse questions, queries, code, math, or thematic redesigns as add_place
  if (/(?:food\s+trail|relaxed\s+lake|heritage\s+walk|theme|redesign|plan\s+(?:day|d\d)|viewpoint|sunset\s+(?:spot|point)|weather|hotel|stay|what\s+is|what\s+are|what\s+stops|show\s+(?:me\s+)?all\s+stops|where\s+is|when\s+do|how\s+much|compare|which\s+is\s+better|story|quicksort|binary\s+search|calculate)/i.test(preNormalized)) {
    return null;
  }

  // 1. Pace change
  if (/\b(?:relaxed|chill|slow|relajado|tranquilo|détendu|calme|entspannt|ruhig)\b|आरामदायक|शांत|हळू|ゆっくり|のんびり/i.test(text)) {
    return { action: 'set_pace', pace: 'relaxed' };
  }
  if (/\b(?:packed|fast|intense|rápido|intenso|rapide|schnell)\b|जलद|फास्ट|忙しい|ハード/i.test(text)) {
    return { action: 'set_pace', pace: 'packed' };
  }
  if (/\b(?:balanced|moderate|equilibrado|modéré|ausgewogen)\b|संतुलित|समतोल|標準|バランス/i.test(text)) {
    return { action: 'set_pace', pace: 'balanced' };
  }

  // 2. Budget change
  const budgetMatch = text.match(/(?:budget|बजट|presupuesto|予算)\s*(?:of|to|is|₹|inr|rs\.?|€|\$|¥|£)?\s*(\d+)/i) ||
    text.match(/(?:₹|rs\.?|inr|€|\$|¥|£)\s*(\d+)/i);
  if (budgetMatch && (text.includes('budget') || text.includes('बजट') || text.includes('presupuesto') || text.includes('予算') || text.includes('set') || text.includes('करो') || text.includes('करा'))) {
    const budgetVal = parseInt(budgetMatch[1], 10);
    if (!isNaN(budgetVal) && budgetVal > 0) {
      return { action: 'set_budget', budget: budgetVal };
    }
  }

  // 3. Add Day / Remove Day
  if (/\b(?:add\s+(?:an?\s+|\d+\s+)?days?|extend\s+(?:trip\s+)?(?:by\s+)?(?:\d+\s+)?days?|एक\s+दिन\s+बढ़ाओ|एक\s+दिवस\s+वाढवा|añadir\s+(?:un\s+|\d+\s+)?días?|agregar\s+(?:un\s+|\d+\s+)?días?|ajouter\s+(?:un\s+|\d+\s+)?jours?|einen\s+tag\s+hinzufügen|(\d+)\s*tage\s+hinzufügen|(\d+)\s*日追加|1日追加)\b/i.test(text)) {
    const countMatch = text.match(/(\d+)\s*(?:days?|दिन|दिवस|días?|jours?|tage?|日)/i);
    const count = countMatch ? parseInt(countMatch[1], 10) : 1;
    return { action: 'add_day', count: isNaN(count) ? 1 : count };
  }
  if (/\b(?:remove|delete|drop|eliminar|quitar|supprimer|entfernen|löschen)\s+(?:day|d|día|jour|tag)\s*(\d+)\b/i.test(text) ||
      /(\d+)\s*日目を削除/i.test(text) ||
      /\b(?:remove\s+(?:a\s+|an\s+|1\s+)?day|delete\s+(?:a\s+|an\s+|1\s+)?day|drop\s+day|दिन\s+हटाओ|दिवस\s+कमी\s+करा|eliminar\s+día|supprimer\s+un\s+jour|einen\s+tag\s+entfernen|1日削除)\b/i.test(text)) {
    const matchNum = text.match(/\b(?:remove|delete|drop|eliminar|quitar|supprimer|entfernen|löschen)\s+(?:day|d|día|jour|tag)\s*(\d+)\b/i) || text.match(/(\d+)\s*日目を削除/i);
    const dayRef = extractDayReference(text, tomorrowDayNumber);
    const day = matchNum ? parseInt(matchNum[1], 10) : dayRef.day;
    return { action: 'remove_day', day };
  }

  // 4. Change Hotel Area
  const hotelMatch = text.match(/(?:change\s+hotel(?:\s+area)?\s+to|stay\s+(?:in|at)|hotel\s+in|alojamiento\s+en|hôtel\s+à|hotel\s+in|होटल\s+|हॉटेल\s+)(.+)/i) ||
    text.match(/(.+?)\s*のホテルに変更/i);
  if (hotelMatch && (text.includes('hotel') || text.includes('stay') || text.includes('alojamiento') || text.includes('hôtel') || text.includes('होटल') || text.includes('हॉटेल') || text.includes('ホテル'))) {
    const dayRef = extractDayReference(text, tomorrowDayNumber);
    const area = cleanPlaceName(hotelMatch[1]);
    if (area.length > 2) {
      return { action: 'change_hotel_area', area, day: dayRef.day };
    }
  }

  // 5. Replace Place: "replace X with Y", "X की जगह Y डालो", "X ऐवजी Y टाका"
  const replaceMatch = text.match(/(?:replace|swap)\s+(.+?)\s+with\s+(.+)/i) ||
    text.match(/(?:reemplazar|cambiar)\s+(.+?)\s+por\s+(.+)/i) ||
    text.match(/(?:remplacer)\s+(.+?)\s+par\s+(.+)/i) ||
    text.match(/(?:ersetzen)\s+(.+?)\s+durch\s+(.+)/i) ||
    text.match(/(.+?)\s*を\s*(.+?)\s*(?:に変更|に置き換え)/i) ||
    text.match(/(.+?)\s*की\s*जगह\s*(.+?)\s*(?:डालो|जोड़ो|रखो|करें)/i) ||
    text.match(/(.+?)\s*ऐवजी\s*(.+?)\s*(?:टाका|घ्या|जोडा)/i);
  if (replaceMatch) {
    const dayRef = extractDayReference(text, tomorrowDayNumber);
    const oldPlace = cleanPlaceName(replaceMatch[1]);
    const newPlace = cleanPlaceName(replaceMatch[2]);
    if (oldPlace.length >= 2 && newPlace.length >= 2) {
      return { action: 'replace_place', oldPlaceQuery: oldPlace, newPlaceQuery: newPlace, day: dayRef.day };
    }
  }

  // 6. Move Place: "move X to day N", "X को दिन N में ले जाओ", "Ha spot dusrya divshi taka"
  const moveMatch = preNormalized.match(/(?:move|shift)\s+(.+?)\s+to\s+(?:day|d)\s*(\d+)/i) ||
    preNormalized.match(/(?:move|shift)\s+(.+?)\s+to\s+(morning|afternoon|evening)\b/i) ||
    preNormalized.match(/(?:mover|cambiar)\s+(.+?)\s+al?\s+día\s*(\d+)/i) ||
    preNormalized.match(/(?:déplacer)\s+(.+?)\s+au\s+jour\s*(\d+)/i) ||
    preNormalized.match(/(?:verschieben)\s+(.+?)\s+auf\s+tag\s*(\d+)/i) ||
    preNormalized.match(/(.+?)\s*を\s*(\d+)\s*日目に移動/i) ||
    preNormalized.match(/(.+?)\s*को\s*दिन\s*(\d+)\s*(?:में)?\s*(?:ले जाओ|शिफ्ट करो)/i) ||
    preNormalized.match(/(?:ha|this)\s+spot\s+(?:dusrya|pahilya|tisrya)\s+divshi\s+(?:taka|shift\s*kara|move\s*kara)/i);
  if (moveMatch) {
    const dayRef = extractDayReference(preNormalized, tomorrowDayNumber);
    const place = cleanPlaceName(moveMatch[1] || 'this attraction');
    const numericTarget = moveMatch[2] && /^\d+$/.test(moveMatch[2]) ? parseInt(moveMatch[2], 10) : NaN;
    const targetDay = !isNaN(numericTarget) ? numericTarget : (dayRef.day || 1);
    const timeRef = extractTimeOfDayReference(preNormalized);
    if (place.length >= 2 && !isNaN(targetDay)) {
      return { action: 'move_place', placeQuery: place, toDay: targetDay, timeOfDay: timeRef.timeOfDay };
    }
  }

  // 7. Remove Place: "remove the last stop from Day 2", "Day 2 se ye place hatao", "drop temples"
  const removeMatch = preNormalized.match(/(?:remove|drop|delete|exclude|skip|eliminar|quitar|supprimer|entfernen|löschen)\s+([^,.]+)/i) ||
    preNormalized.match(/day\s*\d+\s+(?:se|madhun)\s+(.+?)\s+(?:hatao|hata|kadha)/i) ||
    preNormalized.match(/(.+?)\s*(?:entfernen|löschen)/i) ||
    preNormalized.match(/(.+?)\s*(?:を削除|を外す)/i) ||
    preNormalized.match(/(.+?)\s*(?:हटाओ|हटाएं|काढ़ा|वगळा|hatao|kadha)/i);
  if (removeMatch && /(?:remove|drop|delete|skip|eliminar|quitar|supprimer|entfernen|löschen|削除|外す|हटाओ|हटाएं|वगळा|काढ़ा|hatao|kadha)/i.test(preNormalized)) {
    const dayRef = extractDayReference(preNormalized, tomorrowDayNumber);
    const place = cleanPlaceName(removeMatch[1]);
    if (place.length >= 2) {
      return { action: 'remove_place', placeQuery: place, day: dayRef.day };
    }
  }

  // 8. Add Food Stop: "food stop at X", "lunch at X", "dinner at X", "add lunch"
  // Must NOT trigger on positional anchors like "after lunch" or when visiting a place
  const isPositionalLunch = /\b(?:after|before)\s+lunch\b/i.test(preNormalized);
  const isExplicitFoodStop = /\b(?:food\s+stop|restaurant|cafe|restaurante|dîner|déjeuner|mittagessen|abendessen|ढाबा|हॉटेल|भोजनालय|レストラン)\b/i.test(preNormalized) ||
    /\b(?:have\s+lunch|have\s+dinner|have\s+breakfast|lunch\s+at|dinner\s+at|breakfast\s+at|add\s+lunch|add\s+dinner|add\s+breakfast)\b/i.test(preNormalized);

  if (!isPositionalLunch && isExplicitFoodStop) {
    const dayRef = extractDayReference(preNormalized, tomorrowDayNumber);
    let mealType: 'breakfast' | 'lunch' | 'dinner' | undefined;
    if (/\b(?:breakfast|desayuno|petit-déjeuner|frühstück|नाश्ता|朝食)\b/i.test(preNormalized)) mealType = 'breakfast';
    else if (/\b(?:lunch|almuerzo|déjeuner|mittagessen|दोपहर\s+का\s+खाना|दुपारचे\s+जेवण|昼食)\b/i.test(preNormalized)) mealType = 'lunch';
    else if (/\b(?:dinner|cena|dîner|abendessen|रात\s+का\s+खाना|रात्रीचे\s+जेवण|夕食)\b/i.test(preNormalized)) mealType = 'dinner';

    const foodMatch = preNormalized.match(/\b(?:at|in|for|of|en|à|in|bei)\s+([^,.]+)/i);
    const cuisineOrPlace = foodMatch ? cleanPlaceName(foodMatch[1]) : undefined;
    return { action: 'add_food_stop', cuisineOrPlace, day: dayRef.day, mealType };
  }

  // 9. Add Place (Core flow — supports leading OR trailing add verbs, "check for X add", Hindi/Marathi Romanized)
  const isQuestion = /^(?:what|where|when|which|how|why|who|is|are|can\s+you\s+show|tell\s+me|show\s+me|qué|dónde|cuándo|comment|où|quand|wo|wann|wie|何|どこ|いつ|काय|कुठे|केव्हा|किती|क्या|कहाँ|कब|कितना)\b/i.test(preNormalized) || preNormalized.endsWith('?');
  if (isQuestion) {
    return null;
  }

  const dayExtraction = extractDayReference(preNormalized);
  const timeExtraction = extractTimeOfDayReference(dayExtraction.cleaned);

  const hasExplicitAddVerb =
    /\b(?:add|put|include|insert|visit|schedule|añadir|agregar|visitar|ajouter|visiter|hinzufügen|besuchen)\b/i.test(preNormalized) ||
    /\b(?:add\s+karo|add\s+karein|add\s+kardo|jodo|daalo|taka)\b/i.test(preNormalized) ||
    /(?:を追加|を入れる)/.test(preNormalized) ||
    /(?:जोड़ो|जोड़ें|डालो|शामिल\s+करें|शामिल\s+करो|जाना\s+है)/i.test(preNormalized) ||
    /(?:समाविष्ट\s+करा|जोडा|टाका|घ्या|भेट\s+द्या)/i.test(preNormalized);

  const hasPlacementTarget = dayExtraction.day !== undefined || timeExtraction.targetPosition !== undefined || timeExtraction.timeOfDay !== undefined;

  if (!hasExplicitAddVerb && !hasPlacementTarget) {
    return null;
  }

  let rawPlace = timeExtraction.cleaned;

  // Strip city prefix like "Ayodhya mein " / "in Varanasi " when isolated from place name
  if (explicitCity) {
    rawPlace = rawPlace
      .replace(new RegExp(`^${explicitCity}\\s+(?:mein|me|ke|madhe|madhye)\\s+`, 'i'), ' ')
      .replace(new RegExp(`\\b(?:in|to|for)\\s+${explicitCity}\\b(?:\\s+(?:plan|itinerary|trip))?`, 'i'), ' ')
      .trim();
  }
  rawPlace = rawPlace.replace(/\bto\s+my\s+plan\b/gi, ' ');

  // Strip English add / search-and-add verbs (leading or trailing)
  rawPlace = rawPlace.replace(/^(?:please\s+|can\s+you\s+)?(?:check\s+for|find|search\s+for|add|put|include|insert|visit)\s+/i, '');
  rawPlace = rawPlace.replace(/\s+(?:add|add\s+karo|add\s+karein|jodo|daalo|taka)\s*$/i, '');

  // Strip Spanish/French/German add verbs
  rawPlace = rawPlace.replace(/^(?:por\s+favor\s+)?(?:añadir|agregar|visitar)\s+/i, '');
  rawPlace = rawPlace.replace(/^(?:s'il\s+vous\s+plaît\s+)?(?:ajouter|visiter)\s+/i, '');
  rawPlace = rawPlace.replace(/^(?:bitte\s+)?(?:hinzufügen|besuchen)\s+/i, '');
  rawPlace = rawPlace.replace(/\s*(?:hinzufügen)\s*$/i, '');

  // Strip Japanese, Hindi, and Marathi add verbs / suffixes
  rawPlace = rawPlace.replace(/\s*(?:[をにへ]\s*)?(?:追加|入れて|入れる)\s*$/i, '');
  rawPlace = rawPlace.replace(/\s*(?:को\s*)?(?:जोड़ो|जोड़ें|डालो|शामिल\s+करें|शामिल\s+करो)\s*$/i, '');
  rawPlace = rawPlace.replace(/^(?:कृपया\s+)?(?:जोड़ो|डालो|शामिल\s+करें)\s+/i, '');
  rawPlace = rawPlace.replace(/\s*(?:समाविष्ट\s+करा|जोडा|टाका|घ्या)\s*$/i, '');
  rawPlace = rawPlace.replace(/^(?:कृपया\s+)?(?:जोडा|टाका|समाविष्ट\s+करा)\s+/i, '');

  const cleanPlace = cleanPlaceName(rawPlace);

  if (cleanPlace.length >= 2) {
    return {
      action: 'add_place',
      placeQuery: cleanPlace,
      city: explicitCity,
      day: dayExtraction.day,
      timeOfDay: timeExtraction.timeOfDay,
      targetPosition: timeExtraction.targetPosition
    };
  }

  return null;
}

/**
 * Main command parser: splits multi-command instructions and parses them into typed commands.
 * Deterministic rules run first; results are validated against Zod.
 */
export function parseTripCommands(instruction: string, tomorrowDayNumber = 2): CommandParseResult {
  const lang = detectInstructionLanguage(instruction);

  // Normalize compound single-sentence "Find X and add it to Y" before splitting clauses on 'and'
  const preparedInstruction = instruction.replace(
    /\b(check\s+for|find|search\s+for)\s+([^,\n]+?)\s+and\s+(add|put|include|schedule)(?:\s+it|\s+this|\s+that)?\b/gi,
    'add $2'
  );

  // Split multiple commands separated by commas, semicolons, 'and', 'y', 'et', 'und', 'और', 'आणि', or newlines
  const clauses = preparedInstruction
    .split(/(?:,|\band\b|\by\b|\bet\b|\bund\b|\bऔर\b|\bआणि\b|;|\n|।|、)/gi)
    .map(c => c.trim())
    .filter(c => c.length > 0);

  const commands: TripCommand[] = [];

  for (const clause of clauses) {
    const cmd = parseSingleCommandClause(clause, tomorrowDayNumber);
    if (cmd) {
      // Validate with Zod
      const parsed = TripCommandSchema.safeParse(cmd);
      if (parsed.success) {
        commands.push(parsed.data);
      }
    }
  }

  // If multi-clause split didn't yield anything, try the entire instruction as a single clause
  if (commands.length === 0) {
    const single = parseSingleCommandClause(instruction, tomorrowDayNumber);
    if (single) {
      const parsed = TripCommandSchema.safeParse(single);
      if (parsed.success) {
        commands.push(parsed.data);
      }
    }
  }

  // Construct readable summary
  const summaryParts: string[] = [];
  for (const cmd of commands) {
    if (cmd.action === 'add_place') {
      const dayStr = cmd.day ? (cmd.day === -1 ? 'the last day' : `Day ${cmd.day}`) : 'the optimal day';
      const timeStr = cmd.timeOfDay ? ` in the ${cmd.timeOfDay}` : '';
      summaryParts.push(`Add "${cmd.placeQuery}" on ${dayStr}${timeStr}`);
    } else if (cmd.action === 'remove_place') {
      summaryParts.push(`Remove "${cmd.placeQuery}"`);
    } else if (cmd.action === 'replace_place') {
      summaryParts.push(`Replace "${cmd.oldPlaceQuery}" with "${cmd.newPlaceQuery}"`);
    } else if (cmd.action === 'move_place') {
      summaryParts.push(`Move "${cmd.placeQuery}" to Day ${cmd.toDay}`);
    } else if (cmd.action === 'set_pace') {
      summaryParts.push(`Set trip pace to ${cmd.pace}`);
    } else if (cmd.action === 'set_budget') {
      summaryParts.push(`Set total budget to ₹${cmd.budget}`);
    } else if (cmd.action === 'add_day') {
      summaryParts.push(`Extend trip by ${cmd.count} day(s)`);
    } else if (cmd.action === 'remove_day') {
      summaryParts.push(`Remove Day ${cmd.day || 'last'}`);
    } else if (cmd.action === 'change_hotel_area') {
      summaryParts.push(`Change hotel base to "${cmd.area}"`);
    } else if (cmd.action === 'add_food_stop') {
      summaryParts.push(`Add ${cmd.mealType || 'food'} stop`);
    } else if (cmd.action === 'reduce_crowding') {
      summaryParts.push(`Make Day ${cmd.day || 1} less crowded`);
    } else if (cmd.action === 'add_nearby_category') {
      summaryParts.push(`Add ${cmd.count} nearby ${cmd.category} to Day ${cmd.day || 1}`);
    } else if (cmd.action === 'optimize_routes') {
      summaryParts.push(`Optimize route (${cmd.mode.replace(/_/g, ' ')})`);
    }
  }

  const summary = summaryParts.length > 0
    ? summaryParts.join('; ')
    : `Understood instruction: "${instruction}"`;

  return {
    commands,
    rawText: instruction,
    detectedLanguage: lang,
    summary
  };
}
