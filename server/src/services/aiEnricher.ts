import { Itinerary, Archetype, DayPlan } from '../types/index.js';
import { logger } from '../utils/logger.js';
import { checkBannedKeywords } from '../data/archetypeProfiles.js';
import { GeminiEnrichmentOutputSchema, GeminiEnrichmentOutput } from '../schemas/planSchema.js';
import { callGemini } from './ai/aiClient.js';

/**
 * Extracts all verified place names, dishes, and geographical features into an allowlist
 */
export function buildAllowedEntitiesList(itinerary: Itinerary): Set<string> {
  const allowlist = new Set<string>();

  // Add destination and starting city
  allowlist.add(itinerary.destination.toLowerCase());
  if (itinerary.startingCity) allowlist.add(itinerary.startingCity.toLowerCase());

  // Add all scheduled activity names and locations
  for (const day of itinerary.days) {
    for (const act of day.activities) {
      if (act.title) allowlist.add(act.title.toLowerCase());
      if (act.locationName) allowlist.add(act.locationName.toLowerCase());
    }
  }

  // Add common regional geography and generic landscape terms
  const commonTerms = [
    'himalaya', 'himalayas', 'ganga', 'ganges', 'yamuna', 'ghat', 'temple', 'mandir',
    'fort', 'palace', 'bazaar', 'pass', 'ridge', 'valley', 'campsite', 'teahouse',
    'sanctuary', 'lake', 'waterfall', 'beach', 'coast', 'forest', 'national park',
    'dal bhat', 'porridge', 'tibetan bread', 'garlic soup', 'thukpa', 'momos', 'chai'
  ];
  for (const term of commonTerms) {
    allowlist.add(term);
  }

  return allowlist;
}

/**
 * Hallucination Guard: verifies that proper nouns in generated text are present in the allowlist
 */
export function applyHallucinationGuard(
  text: string,
  allowlist: Set<string>,
  fallbackText: string
): { cleanText: string; hadHallucination: boolean; rejectedSpans: string[] } {
  if (!text) return { cleanText: fallbackText, hadHallucination: false, rejectedSpans: [] };

  const rejectedSpans: string[] = [];

  // Extract capitalized phrases (potential place names)
  const properNouns = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];

  for (const pn of properNouns) {
    const lower = pn.toLowerCase();
    // Ignore common English words that may be capitalized at sentence start
    const ignoredWords = new Set([
      'the', 'this', 'after', 'before', 'enjoy', 'explore', 'visit', 'arrive',
      'morning', 'afternoon', 'evening', 'today', 'tomorrow', 'immerse', 'experience',
      'take', 'walk', 'climb', 'relax', 'savor', 'taste', 'discover', 'witness'
    ]);

    if (ignoredWords.has(lower)) continue;

    // Check if phrase or any significant sub-token is in allowlist
    let found = false;
    for (const allowed of allowlist) {
      if (allowed.includes(lower) || lower.includes(allowed)) {
        found = true;
        break;
      }
    }

    if (!found && lower.length > 3) {
      // Check if it's a known invented or out-of-context proper place name
      if (/\b(?:resort|hotel|museum|fort|temple|palace|cafe|peak|pass)\b/i.test(pn)) {
        rejectedSpans.push(pn);
      }
    }
  }

  if (rejectedSpans.length > 0) {
    logger.info('Hallucination guard intercepted unrecognized place name', {
      rejectedSpans
    });
    return {
      cleanText: fallbackText,
      hadHallucination: true,
      rejectedSpans
    };
  }

  return {
    cleanText: text,
    hadHallucination: false,
    rejectedSpans: []
  };
}

/**
 * Secure Gemini API Client for Text Enrichment with strict headers and redaction
 */
export async function enrichItineraryWithGemini(
  itinerary: Itinerary,
  archetype: Archetype,
  language = 'en',
  options: { allowRepair?: boolean } = {}
): Promise<{ enrichedItinerary: Itinerary; usedFallback: boolean; source: 'ai_enriched' | 'deterministic' }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { enrichedItinerary: itinerary, usedFallback: true, source: 'deterministic' };
  }

  const allowlist = buildAllowedEntitiesList(itinerary);

  // Construct compact skeleton payload
  const skeletonDays = itinerary.days.map(d => ({
    dayNumber: d.dayNumber,
    theme: d.theme,
    destination: d.destinationCity,
    stops: d.activities.map(a => ({
      id: a.id,
      name: a.title,
      timeSlot: a.timeSlot,
      startTime: a.startTime,
      endTime: a.endTime,
      category: a.category
    }))
  }));

  const systemPrompt = `You are Yatrio's Master Travel Architect and local guide.
Destination: "${itinerary.destination}" | Archetype: ${archetype} | Output language: ${language}
Write strictly JSON adhering to the schema. You receive a VERIFIED skeleton (stops, order, times, transit, altitudes, costs) and an ALLOWED_ENTITIES list.
RULES:
1. Mention ONLY places and landmarks present in the provided stops. Do NOT invent new places, hotels, or trails.
2. ${archetype === 'alpine_trek' ? 'alpine_trek: trek days are foot stages; mention hours, ascent/descent, altitude; teahouse meals only (Dal Bhat, porridge, Tibetan bread, garlic soup, ginger tea); NEVER city street food (poha, kachori, chaat).' : 'Use authentic local regional cuisine and etiquette tied to the provided stops.'}
3. Write all descriptive text in ${language}; keep proper place names recognizable.
4. If unsure, say "Check locally".
Return JSON with { dayThemes: [{ dayNumber, theme, description, breakfastNote, lunchNote, dinnerNote, hotelAreaSuggestion }], stopEnrichments: [{ placeId, description, localTip }] }`;

  const userPrompt = JSON.stringify({
    destination: itinerary.destination,
    archetype,
    skeletonDays,
    allowedEntities: Array.from(allowlist)
  });

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      dayThemes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        dayNumber: { type: 'INTEGER' }, theme: { type: 'STRING' }, description: { type: 'STRING' },
        breakfastNote: { type: 'STRING' }, lunchNote: { type: 'STRING' }, dinnerNote: { type: 'STRING' }, hotelAreaSuggestion: { type: 'STRING' }
      }, required: ['dayNumber', 'theme', 'description', 'breakfastNote', 'lunchNote', 'dinnerNote', 'hotelAreaSuggestion'] } },
      stopEnrichments: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        placeId: { type: 'STRING' }, description: { type: 'STRING' }, localTip: { type: 'STRING' }, bestTimeToVisit: { type: 'STRING' }
      }, required: ['placeId', 'description', 'localTip'] } },
      packingAdvice: { type: 'ARRAY', items: { type: 'STRING' } },
      safetyAdvice: { type: 'ARRAY', items: { type: 'STRING' } },
      culturalEtiquette: { type: 'ARRAY', items: { type: 'STRING' } },
      aiExplanation: { type: 'STRING' }
    },
    required: ['dayThemes', 'stopEnrichments', 'packingAdvice', 'safetyAdvice', 'culturalEtiquette']
  };

  let responseData: any = null;
  let attempts = 0;
  // callGemini owns retries and model fallback; do not replay the same whole chain here.
  const maxAttempts = 1;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const { data: responseDataFromAi } = await callGemini<any>({ purpose: 'enrichment', payload: {
          contents: [
            {
              role: 'user',
              parts: [{ text: `${systemPrompt}\n\nData:\n${userPrompt}` }]
            }
          ],
          generationConfig: {
            temperature: 0.3,
            responseMimeType: 'application/json',
            maxOutputTokens: 3000,
            responseSchema
          }
        }, timeoutMs: 45000 });
      const response = { data: responseDataFromAi };

      const rawText = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) {
        responseData = JSON.parse(rawText);
        break;
      }
    } catch (err: any) {
      const status = err.status || err.response?.status;
      const configurationError = [400, 401, 403, 404].includes(status) || err.kind === 'CONFIG' || err.kind === 'QUOTA_DAILY';
      logger.warn('Gemini enrichment call failed, retrying or falling back', {
        provider: 'gemini',
        endpoint: 'generateContent',
        model: err.model,
        status,
        kind: err.kind
      });

      if (configurationError) break;

      // Exponential backoff with jitter on 429 / 5xx
      if (!configurationError && attempts < maxAttempts && (status === 429 || status >= 500)) {
        const backoffMs = Math.pow(2, attempts) * 1000 + Math.random() * 500;
        await new Promise(r => setTimeout(r, backoffMs));
      }
    }
  }

  if (!responseData) {
    return { enrichedItinerary: itinerary, usedFallback: true, source: 'deterministic' };
  }

  // Parse and validate via Zod
  let parseResult = GeminiEnrichmentOutputSchema.safeParse(responseData);
  if (!parseResult.success) {
    if (options.allowRepair === false) {
      logger.warn('Gemini enrichment response was invalid; retaining deterministic skeleton', { purpose: 'enrichment', invalidFields: parseResult.error.issues.map(issue => issue.path.join('.')) });
      return { enrichedItinerary: itinerary, usedFallback: true, source: 'deterministic' };
    }
    try {
      const repair = await callGemini<any>({ purpose: 'enrichment', payload: {
        contents: [{ role: 'user', parts: [{ text: `Repair the previous JSON so it exactly matches the required schema. Return only JSON. Required fields: dayThemes with dayNumber, theme, description, breakfastNote, lunchNote, dinnerNote, hotelAreaSuggestion; stopEnrichments; packingAdvice; safetyAdvice; culturalEtiquette. Keep all place names from the input unchanged.\nValidation issue paths: ${parseResult.error.issues.map(issue => issue.path.join('.')).join(', ')}\n\nOriginal task:\n${systemPrompt}\n\nData:\n${userPrompt}` }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 3000, responseSchema }
      }, timeoutMs: 45000 });
      const repairedText = repair.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      responseData = JSON.parse(repairedText);
      parseResult = GeminiEnrichmentOutputSchema.safeParse(responseData);
    } catch {
      logger.warn('Gemini enrichment repair failed; retaining deterministic skeleton', { purpose: 'enrichment' });
      return { enrichedItinerary: itinerary, usedFallback: true, source: 'deterministic' };
    }
    if (!parseResult.success) {
      logger.warn('Gemini enrichment repair did not match schema; retaining deterministic skeleton', { purpose: 'enrichment', invalidFields: parseResult.error.issues.map(issue => issue.path.join('.')) });
      return { enrichedItinerary: itinerary, usedFallback: true, source: 'deterministic' };
    }
  }

  const enrichedData = parseResult.data;

  // Apply Hallucination Guard & Critic Pass to all text fields
  for (const dayTheme of enrichedData.dayThemes) {
    const day = itinerary.days.find(d => d.dayNumber === dayTheme.dayNumber);
    if (!day) continue;

    // Check theme
    const themeGuard = applyHallucinationGuard(dayTheme.theme, allowlist, day.theme);
    day.theme = themeGuard.cleanText;

    // Check description
    const descGuard = applyHallucinationGuard(dayTheme.description, allowlist, day.description);
    day.description = descGuard.cleanText;

    // Check banned keywords for archetype
    const leaks = checkBannedKeywords(archetype, `${day.theme} ${day.description} ${dayTheme.breakfastNote} ${dayTheme.lunchNote} ${dayTheme.dinnerNote}`);
    if (leaks.length === 0) {
      day.mealRecommendations = {
        breakfast: dayTheme.breakfastNote || day.mealRecommendations.breakfast,
        lunch: dayTheme.lunchNote || day.mealRecommendations.lunch,
        dinner: dayTheme.dinnerNote || day.mealRecommendations.dinner
      };
      if (dayTheme.hotelAreaSuggestion) {
        day.hotelAreaSuggestion = dayTheme.hotelAreaSuggestion;
      }
    }
  }

  // Enrich individual activities
  for (const stopEnrich of enrichedData.stopEnrichments) {
    for (const day of itinerary.days) {
      const act = day.activities.find(a => a.id === stopEnrich.placeId);
      if (act) {
        const descGuard = applyHallucinationGuard(stopEnrich.description, allowlist, act.description);
        act.description = descGuard.cleanText;
        if (stopEnrich.localTip) {
          const tipGuard = applyHallucinationGuard(stopEnrich.localTip, allowlist, act.tips || '');
          act.tips = tipGuard.cleanText;
        }
      }
    }
  }

  // Mark as AI-enriched with complete metadata, preserving existing fallback/warnings
  const hadFallback = itinerary.generation?.usedFallback || false;
  const existingWarnings = itinerary.generation?.warnings || [];

  itinerary.isAiGenerated = true;
  itinerary.generation = {
    source: 'ai_enriched',
    confidence: hadFallback ? 0.70 : 0.96,
    usedFallback: hadFallback,
    dataSources: ['Curated Gazetteer', 'OpenStreetMap', 'Wikipedia', 'Google Gemini API'],
    attributions: ['OpenStreetMap contributors (ODbL)', 'Wikipedia (CC BY-SA)', 'Google Generative AI'],
    generatedAt: new Date().toISOString(),
    warnings: [...existingWarnings]
  };

  return {
    enrichedItinerary: itinerary,
    usedFallback: false,
    source: 'ai_enriched'
  };
}
