import 'dotenv/config';
import { generateThreePlans } from '../dist/services/geminiService.js';
import { aiHealthState } from '../dist/services/ai/aiClient.js';

const [destination, dayArg, language = 'en'] = process.argv.slice(2);
const days = Number(dayArg);
if (!destination || !Number.isInteger(days) || days < 1 || days > 30) {
  console.error('Usage: npm run audit:plan -- "<destination>" <days> <lang>');
  process.exit(2);
}
const before = aiHealthState().successfulCallsToday.enrichment || 0;
const result = await generateThreePlans({ destination, totalDays: days, startDate: new Date().toISOString().slice(0, 10), travellersCount: 2, pace: 'balanced', interests: [], language } as any);
const aiCallSucceeded = (aiHealthState().successfulCallsToday.enrichment || 0) > before;
const aiUsed = result.ai?.available === true;
const note = aiUsed
  ? 'Gemini enrichment passed validation; plan stops remain deterministically scheduled.'
  : aiCallSucceeded
    ? 'A Gemini model responded, but its content was rejected by validation; the plan ran without AI output.'
    : process.env.GEMINI_API_KEY
      ? 'Ran without AI output because every configured model request failed.'
      : 'Ran without AI because GEMINI_API_KEY is not configured.';
console.log(JSON.stringify({ destination, requestedDays: days, language, aiConfigured: Boolean(process.env.GEMINI_API_KEY), aiCallSucceeded, aiUsed, aiStatus: result.ai, note, droppedItems: 'Not exposed by the current planner service.', plans: Object.fromEntries(Object.entries(result).filter(([key]) => ['recommended', 'budgetSmart', 'comfortExperience'].includes(key)).map(([key, plan]: any) => [key, { days: plan.days.map((day: any) => ({ dayNumber: day.dayNumber, stops: day.activities.map((stop: any) => ({ name: stop.title, sources: stop.provenance?.source ? [stop.provenance.source] : [], verified: Boolean(stop.provenance?.verified), coordinates: stop.coordinates })), meals: Object.values(day.mealRecommendations || {}).map((recommendation: any) => ({ recommendation, sources: [], verified: false, reason: 'No dining verification is currently supplied by the planner.' })), hotelArea: { suggestion: day.hotelAreaSuggestion, sources: [], verified: false, approximate: true } })), quality: plan.planQuality }])) }, null, 2));
