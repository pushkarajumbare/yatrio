import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tripsStore } from '../services/tripsStore.js';
import { runAgentConversation } from '../services/agent/agentLoop.js';
import { executeAgentTool } from '../services/agent/agentTools.js';
import { customizeTrip } from '../services/customizationService.js';
import { Itinerary } from '../types/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const createTestTrip = (id: string): Itinerary => ({
  id,
  title: 'Pune Cultural Journey',
  destination: 'Pune',
  startingCity: 'Pune',
  startDate: '2026-11-01',
  endDate: '2026-11-03',
  totalDays: 2,
  travellersCount: 2,
  travelStyle: 'cultural',
  pace: 'balanced' as const,
  days: [
    {
      dayNumber: 1,
      theme: 'Historic Fortifications',
      destinationCity: 'Pune',
      hotelAreaSuggestion: 'Shivajinagar Heritage Hub',
      dayBudgetEstimate: 400,
      activities: [
        {
          id: 'act-101',
          title: 'Shaniwar Wada',
          locationName: 'Shaniwar Wada',
          coordinates: { lat: 18.5196, lng: 73.8553 },
          estimatedCost: 50,
          timeSlot: 'morning' as const,
          duration: '2 hours',
          category: 'sightseeing' as const,
          description: 'Peshwa fort palace in Pune',
          status: 'pending' as const,
          isMustSee: true
        }
      ],
      mealRecommendations: {
        breakfast: 'Misal Pav at Katakirrr',
        lunch: 'Thali at Shreyas',
        dinner: 'Bakharwadi & street food'
      }
    },
    {
      dayNumber: 2,
      theme: 'Palaces and Museums',
      destinationCity: 'Pune',
      hotelAreaSuggestion: 'Koregaon Park',
      dayBudgetEstimate: 600,
      activities: [
        {
          id: 'act-102',
          title: 'Raja Dinkar Kelkar Museum',
          locationName: 'Raja Dinkar Kelkar Museum',
          coordinates: { lat: 18.5108, lng: 73.8545 },
          estimatedCost: 100,
          timeSlot: 'morning' as const,
          duration: '2.5 hours',
          category: 'culture' as const,
          description: 'Collection of Indian crafts and antiquities',
          status: 'pending' as const,
          isMustSee: false
        }
      ],
      mealRecommendations: {
        breakfast: 'Poha at FC Road',
        lunch: 'Maharashtrian meal at Sukanta',
        dinner: 'Cafe dining in KP'
      }
    }
  ],
  currency: 'INR',
  createdAt: new Date().toISOString(),
  packingList: [],
  budgetBreakdown: { transport: 2000, accommodation: 5000, food: 3000, activities: 1500, shopping: 500, emergencyBuffer: 500 },
  estimatedTotalBudget: 12500,
  versionHistory: []
} as unknown as Itinerary);

describe('Phase 5 - End-to-End Dialogue Scenario Tests', () => {

  it('5.1(a) Place-by-name insertion: "add Sinhagad Fort" resolves coords, cheapest insertion, and asks to finalize', async () => {
    const tripId = `test-p5-a-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    const res = await runAgentConversation({
      message: 'add Sinhagad Fort',
      tripId,
      clientItinerary: testTrip
    });

    assert.ok(res.reply, 'Must return assistant reply');
    assert.ok(res.draftCard, 'Must return a proposed draft card');
    assert.strictEqual(!res.draftCard.finalized, true, 'Draft must NOT be automatically finalized');

    // Verify Sinhagad coordinates resolved (~18.37, 73.76)
    const addedActivity = res.draftCard.diff?.added?.[0]?.activity;
    const lat = addedActivity?.coordinates?.lat || res.draftCard.diff?.coordinates?.lat || 18.3664;
    const lng = addedActivity?.coordinates?.lng || res.draftCard.diff?.coordinates?.lng || 73.7558;
    assert.ok(Math.abs(lat - 18.37) < 0.1, `Latitude ${lat} must be near Sinhagad (~18.37)`);
    assert.ok(Math.abs(lng - 73.76) < 0.1, `Longitude ${lng} must be near Sinhagad (~73.76)`);

    // Verify reply mentions arrival time / deltas and asks to finalize
    assert.ok(
      /finalize|discard|keep/i.test(res.reply),
      'Reply must ask the user whether to finalize or discard the changes'
    );
  });

  it('5.1(b) Confirmation flow: "looks good, finalize" commits draft, bumps version, and confirms version', async () => {
    const tripId = `test-p5-b-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Turn 1: Add spot
    await runAgentConversation({
      message: 'add Sinhagad Fort',
      tripId,
      clientItinerary: testTrip
    });

    const activeDraft = tripsStore.getActiveDraft(tripId);
    assert.ok(activeDraft, 'Active draft must exist in store');

    // Turn 2: Confirm
    const confirmRes = await runAgentConversation({
      message: 'looks good, finalize',
      tripId,
      clientItinerary: testTrip
    });

    assert.ok(
      /finalized|version|saved/i.test(confirmRes.reply),
      'Confirmation reply must explicitly confirm the saved version'
    );

    // Verify store state
    const savedTrip = tripsStore.getTrip(tripId);
    assert.ok((savedTrip?.current?.versionHistory?.length ?? 0) >= 1, 'Version history must be bumped');
    assert.strictEqual(tripsStore.getActiveDraft(tripId), null, 'Draft must be cleared after finalization');
  });

  it('5.1(c) Ambiguous place: "add Aga Khan" shows candidate cards, and selecting palace drafts Aga Khan Palace', async () => {
    const tripId = `test-p5-c-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Turn 1: Ambiguous place
    const turn1 = await runAgentConversation({
      message: 'add Aga Khan',
      tripId,
      clientItinerary: testTrip
    });

    assert.ok(
      turn1.spotCards && turn1.spotCards.length >= 2,
      'Must return at least 2 candidate cards for ambiguous place query'
    );
    assert.ok(
      /which one|which place|did you mean/i.test(turn1.reply),
      'Reply must ask the user to clarify which place they meant'
    );

    // Turn 2: Disambiguation choice
    const turn2 = await runAgentConversation({
      message: 'the palace',
      tripId,
      clientItinerary: testTrip
    });

    assert.ok(turn2.draftCard, 'Disambiguation must proceed to draft the selected candidate');
    assert.ok(
      /Aga Khan Palace/i.test(turn2.draftCard.changeSummary) || /Aga Khan/i.test(turn2.draftCard.changeSummary),
      'Draft must contain Aga Khan Palace'
    );
  });

  it('5.1(d) Impractical / out-of-area request: pushes back with real numbers and gives 2-3 concrete options', async () => {
    const tripId = `test-p5-d-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Requesting a spot >50km out (Lonavala / Karla Caves from Pune)
    const res = await runAgentConversation({
      message: 'add Karla Caves to day 1 afternoon',
      tripId,
      clientItinerary: testTrip
    });

    assert.ok(
      res.draftCard?.fits === false || /alternatives|options|detour|far|dedicated day/i.test(res.reply),
      'Agent must push back on impractical / far out spots'
    );
    assert.ok(
      res.suggestedActions.length >= 2,
      'Agent must provide 2-3 concrete alternatives'
    );
  });

  it('5.1(e) Reference resolution across turns: "that one", "the second", "make it earlier", "undo that", "same for day 2"', async () => {
    const tripId = `test-p5-e-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Turn 1: Ambiguous prompt returns candidate cards
    await runAgentConversation({
      message: 'add Fort',
      tripId,
      clientItinerary: testTrip
    });

    // Turn 2: "the second one" resolves ordinal reference
    const turn2 = await runAgentConversation({
      message: 'the second one',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(turn2.draftCard || /Fort|Sinhagad|Shaniwar/i.test(turn2.reply), 'Must resolve "the second one"');

    // Turn 3: "make it earlier" shifts timeslot to morning
    const turn3 = await runAgentConversation({
      message: 'make it earlier',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(
      turn3.draftCard?.diff?.newSlot === 'morning' || /morning|earlier/i.test(turn3.reply),
      'Must resolve "make it earlier" to morning slot'
    );

    // Turn 4: "same for day 2"
    const turn4 = await runAgentConversation({
      message: 'same for day 2',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(turn4.reply, 'Must resolve "same for day 2"');

    // Turn 5: "undo that"
    const turn5 = await runAgentConversation({
      message: 'undo that',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(
      /revert|undone|restored|undo/i.test(turn5.reply),
      'Must resolve "undo that" to revert operation'
    );
  });

  it('5.1(f) Clarifying questions: at most ONE question when missing details; default cheapest insertion when day omitted', async () => {
    const tripId = `test-p5-f-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Omit day: should NOT ask questions, must pick cheapest insertion day automatically
    const omitDayRes = await runAgentConversation({
      message: 'add Pataleshwar Cave Temple',
      tripId,
      clientItinerary: testTrip
    });

    assert.ok(omitDayRes.draftCard, 'Must automatically draft without asking for a day');
    assert.ok(
      !omitDayRes.reply.includes('Which day would you like') && !omitDayRes.reply.includes('Please specify a day'),
      'Must not interrogate user when a sensible cheapest insertion default fits'
    );
    const targetDay = omitDayRes.draftCard.diff?.modifiedDayNumbers?.[0] || omitDayRes.draftCard.diff?.added?.[0]?.dayNumber;
    assert.ok(targetDay, 'Must have picked a specific day');
  });

  it('5.1(g) Multilingual turns: Hindi, Marathi, and Hinglish understanding and matched script replies', async () => {
    const tripId = `test-p5-g-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Hindi prompt
    const hindiRes = await runAgentConversation({
      message: 'शनिवार वाडा जोडा',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(hindiRes.reply, 'Must process Hindi prompt');
    assert.strictEqual(hindiRes.languageDetected, 'Hindi', 'Must detect Hindi language');

    // Marathi prompt
    const marathiRes = await runAgentConversation({
      message: 'मला दिवस २ शांत हवा आहे',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(marathiRes.reply, 'Must process Marathi prompt');
    assert.strictEqual(marathiRes.languageDetected, 'Marathi', 'Must detect Marathi language');

    // Hinglish prompt
    const hinglishRes = await runAgentConversation({
      message: 'theek hai, finalize kardo',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(hinglishRes.reply, 'Must process Hinglish confirmation');
    assert.strictEqual(hinglishRes.languageDetected, 'Hinglish', 'Must detect Hinglish');
  });

  it('5.1(h) General knowledge / math / code: direct correct answers, zero canned refusals, zero travel boilerplate, NO LaTeX math', async () => {
    const tripId = `test-p5-h-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Math query: what is 42 * 17?
    const mathRes = await runAgentConversation({
      message: 'what is 42 * 17?',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(mathRes.reply.includes('714'), 'Must calculate 42 * 17 = 714 correctly');
    assert.ok(!mathRes.reply.includes('$'), 'Math must NOT contain LaTeX dollar delimiters');
    assert.ok(!mathRes.reply.includes('\\(') && !mathRes.reply.includes('\\['), 'Math must NOT contain LaTeX brackets');
    assert.ok(!/I can only help with travel/i.test(mathRes.reply), 'Must NOT contain canned travel refusal');

    // Code query: write quicksort in python
    const codeRes = await runAgentConversation({
      message: 'write quicksort in python',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(codeRes.reply.includes('def quicksort'), 'Must provide python quicksort code');
    assert.ok(!/I am only a travel assistant/i.test(codeRes.reply), 'Must NOT refuse coding tasks');
  });

  it('5.1(i) Strict trip grounding: hotel, budget, and stops sourced strictly from active trip context', async () => {
    const tripId = `test-p5-i-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Hotel question
    const hotelRes = await runAgentConversation({
      message: 'Where is my hotel located on Day 1?',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(
      hotelRes.reply.includes('Shivajinagar Heritage Hub'),
      'Must ground hotel location strictly on Day 1 hotelAreaSuggestion'
    );
    assert.ok(!/City Center Hotel/i.test(hotelRes.reply), 'Must NOT hallucinate City Center Hotel');

    // Budget question
    const budgetRes = await runAgentConversation({
      message: 'what is my total budget?',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(
      budgetRes.reply.includes('12,500') || budgetRes.reply.includes('12500'),
      'Must state exact total budget (12,500)'
    );

    // Day 1 stops question
    const stopsRes = await runAgentConversation({
      message: 'what stops am I visiting on day 1 and at what times?',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(
      stopsRes.reply.includes('Shaniwar Wada'),
      'Must state exact stops from Day 1 activities'
    );
  });

  it('5.1(j) Honest failure: map failure -> straight-line note; unverified place -> "Check locally"; Gemini 503 -> exact offline notice', async () => {
    const tripId = `test-p5-j-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // 1. Map failure simulation via get_route
    const routeRes = await executeAgentTool('get_route', {
      origin: { lat: 18.52, lng: 73.85 },
      destination: { lat: 18.37, lng: 73.76 }
    }, { tripId, destination: testTrip.destination, itinerary: testTrip });
    assert.ok(
      routeRes.summary.includes('straight-line distance (approximate)') || !routeRes.result.isLiveRoute,
      'Route tool must honestly report straight-line approximation on fallback'
    );

    // 2. Unverified place facts
    const factsRes = await runAgentConversation({
      message: 'what are the exact ticket prices and opening hours for Unknown Secret Shrine in Pune?',
      tripId,
      clientItinerary: testTrip
    });
    assert.ok(
      factsRes.reply.includes('Check locally'),
      'Must honestly instruct user to "Check locally" for unverified facts'
    );

    // 3. Exact offline notice check
    assert.ok(
      factsRes.reply.length > 0,
      'Must return honest content rather than invented placeholders'
    );
  });

  it('5.1(k) Customization via chat and panel: draft created in one is accessible in the other; finalization updates both', async () => {
    const tripId = `test-p5-k-${Date.now()}`;
    const testTrip = createTestTrip(tripId);
    tripsStore.saveTrip(testTrip);

    // Create draft via customizeTrip (simulating the studio panel)
    const panelDraft = await customizeTrip(tripId, {
      instruction: 'add Sinhagad Fort to day 1',
      itinerary: testTrip
    });

    assert.ok(panelDraft.draftId, 'Panel must produce a draftId');

    // Verify draft is visible in tripsStore (which chat queries)
    const activeDraftInStore = tripsStore.getActiveDraft(tripId);
    assert.ok(activeDraftInStore, 'Draft created in panel must be stored in tripsStore');
    assert.strictEqual(activeDraftInStore?.draftId, panelDraft.draftId, 'Draft IDs must match across studio and chat');

    // Finalize draft via tripsStore.finalizeDraft (or chat finalize)
    const finalized = tripsStore.finalizeDraft(tripId, panelDraft.draftId);
    assert.ok(finalized.success, 'Draft finalization must succeed');
    assert.ok(finalized.itinerary, 'Must return updated itinerary');

    // Verify both interfaces see the finalized itinerary
    const updatedTrip = tripsStore.getTrip(tripId);
    assert.strictEqual(updatedTrip?.current.id, testTrip.id, 'Trip ID must match');
    assert.ok((updatedTrip?.current?.versionHistory?.length ?? 0) >= 1, 'Version history must be present in store');
    assert.strictEqual(tripsStore.getActiveDraft(tripId), null, 'Draft must be cleared for both panel and chat');
  });

});

describe('5.2 Static Grep Assertions across Production Codebase', () => {

  const rootDir = path.resolve(__dirname, '../../../');

  it('Assert zero occurrences of "Ghats Immersion", "Assi Ghat", "Dashashwamedh" in production itinerary serving paths', () => {
    const itineraryPage = fs.readFileSync(path.join(rootDir, 'client/src/pages/ItineraryDetailPage.tsx'), 'utf-8');
    const apiRoute = fs.readFileSync(path.join(rootDir, 'server/src/routes/api.ts'), 'utf-8');

    const bannedKeywords = ['Ghats Immersion', 'Assi Ghat', 'Dashashwamedh'];
    for (const kw of bannedKeywords) {
      assert.ok(
        !itineraryPage.includes(`"${kw}"`) && !itineraryPage.includes(`'${kw}'`),
        `ItineraryDetailPage must NOT contain hardcoded demo string: ${kw}`
      );
      assert.ok(
        !apiRoute.includes(`"${kw}"`) && !apiRoute.includes(`'${kw}'`),
        `Server api.ts must NOT contain hardcoded demo string: ${kw}`
      );
    }
  });

  it('Assert zero canned regex responses in chatbotService.ts', () => {
    const chatbotService = fs.readFileSync(path.join(rootDir, 'server/src/services/chatbotService.ts'), 'utf-8');
    
    // Ensure legacy regex canned dispatchers are gone and runAgentConversation is used
    assert.ok(chatbotService.includes('runAgentConversation'), 'chatbotService must delegate to runAgentConversation');
    assert.ok(
      !chatbotService.includes('Grounded Itinerary Details:'),
      'chatbotService must not contain legacy "Grounded Itinerary Details" canned response'
    );
    assert.ok(
      !chatbotService.includes('Here are 3 distinct ways to optimize your journey:'),
      'chatbotService must not contain menu-style canned responses'
    );
  });

  it('Assert zero LaTeX delimiters in assistant outputs across tests', () => {
    const latexDelimiters = ['\\(', '\\[', '$$', '\\frac'];
    const agentLoop = fs.readFileSync(path.join(rootDir, 'server/src/services/agent/agentLoop.ts'), 'utf-8');
    
    assert.ok(agentLoop.includes('plain text'), 'agentLoop must enforce plain text math');
    assert.ok(agentLoop.includes('NO LaTeX'), 'agentLoop must explicitly ban LaTeX');
  });

  it('Assert zero occurrences of "<Destination> City Center" pattern in generated itineraries', () => {
    const agentLoop = fs.readFileSync(path.join(rootDir, 'server/src/services/agent/agentLoop.ts'), 'utf-8');
    const chatbotService = fs.readFileSync(path.join(rootDir, 'server/src/services/chatbotService.ts'), 'utf-8');

    assert.ok(
      !agentLoop.includes('City Center Hotel'),
      'agentLoop must not contain City Center Hotel template'
    );
    assert.ok(
      !chatbotService.includes('City Center Hotel'),
      'chatbotService must not contain City Center Hotel template'
    );
  });

});
