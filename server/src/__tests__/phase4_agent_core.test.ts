import 'dotenv/config';
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  runAgentConversation,
  geminiCircuitBreaker,
  resetCircuitBreakerForTest,
  SYSTEM_INSTRUCTION,
  buildCompactTripSnapshot,
  generateDynamicChips,
  detectConfirmationIntent,
  resolveConversationalReferences
} from '../services/agent/index.js';
import { tripsStore } from '../services/tripsStore.js';
import { Itinerary } from '../types/index.js';
import { aiUserStatus } from '../services/ai/aiClient.js';

describe('Phase 4 - Agent Core, Conversational Editing, and Degraded Modes', () => {
  let tripId: string;

  const createSampleItinerary = (id: string): Itinerary => ({
    id,
    title: 'Pune Heritage & Forts',
    startingCity: 'Mumbai',
    destination: 'Pune',
    startDate: '2026-11-01',
    endDate: '2026-11-03',
    totalDays: 2,
    travellersCount: 2,
    travelStyle: 'cultural',
    pace: 'balanced',
    estimatedTotalBudget: 12000,
    currency: 'INR',
    createdAt: new Date().toISOString(),
    isAiGenerated: false,
    packingList: [],
    budgetBreakdown: { transport: 2500, accommodation: 5000, food: 2500, activities: 1500, shopping: 500, emergencyBuffer: 0 },
    days: [
      {
        dayNumber: 1,
        date: '2026-11-01',
        theme: 'Historical Core',
        description: 'Exploring central heritage core',
        hotelAreaSuggestion: 'Shivajinagar Heritage Hub',
        mealRecommendations: { breakfast: 'Misal Pav', lunch: 'Thali', dinner: 'Local Dining' },
        dayBudgetEstimate: 5000,
        activities: [
          {
            id: 'act-101',
            timeSlot: 'morning',
            title: 'Shaniwar Wada',
            description: 'Historic Peshwa palace and fortification.',
            locationName: 'Shaniwar Wada',
            coordinates: { lat: 18.5196, lng: 73.8553 },
            duration: '2 hours',
            estimatedCost: 50,
            category: 'sightseeing',
            verified: true
          }
        ]
      },
      {
        dayNumber: 2,
        date: '2026-11-02',
        theme: 'Museums & Palaces',
        description: 'Exploring museums and palatial monuments',
        hotelAreaSuggestion: 'Koregaon Park',
        mealRecommendations: { breakfast: 'Poha', lunch: 'Maharashtrian meal', dinner: 'Cafe' },
        dayBudgetEstimate: 5000,
        activities: [
          {
            id: 'act-102',
            timeSlot: 'morning',
            title: 'Raja Dinkar Kelkar Museum',
            description: 'Historical museum of traditional arts.',
            locationName: 'Raja Dinkar Kelkar Museum',
            coordinates: { lat: 18.5108, lng: 73.8545 },
            duration: '2.5 hours',
            estimatedCost: 100,
            category: 'cultural',
            verified: true
          }
        ]
      }
    ]
  });

  beforeEach(() => {
    resetCircuitBreakerForTest();
    tripId = `trip-p4-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    tripsStore.saveTrip(createSampleItinerary(tripId));
  });

  describe('4.1 - Fast-Path Deterministic Command Execution (0 Gemini Calls)', () => {
    test('should execute "add Sinhagad Fort on Day 2 afternoon" deterministically into Day 2 draft', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'add Sinhagad Fort on Day 2 afternoon'
      });

      assert.ok(res.draftCard, 'Must create a draft card');
      assert.strictEqual(res.draftCard.fits, true, 'Draft must fit');
      assert.match(res.reply, /Sinhagad Fort/i, 'Reply must mention place name');
      assert.match(res.reply, /Day 2/i, 'Must place in Day 2');
      assert.match(res.reply, /detour/i, 'Must report route detour metrics');
      assert.match(res.reply, /finalize|discard/i, 'Must prompt to finalize or discard');
      assert.ok(res.toolCalls && res.toolCalls.length > 0, 'Must record deterministic tool call');
      assert.strictEqual(res.toolCalls[0].name, 'propose_add_stop');
    });

    test('should execute Hindi command "दूसरे दिन दोपहर में सिंहगढ़ किला जोड़ो" deterministically', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'दूसरे दिन दोपहर में सिंहगढ़ किला जोड़ो'
      });

      assert.ok(res.draftCard, 'Must create a draft card');
      assert.match(res.reply, /Sinhagad Fort|सिंहगढ़/i, 'Must match Sinhagad Fort');
      assert.match(res.reply, /Day 2/i, 'Must target Day 2');
    });

    test('should execute Marathi command "दुसऱ्या दिवशी दुपारी सिंहगड किल्ला जोडा" deterministically', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'दुसऱ्या दिवशी दुपारी सिंहगड किल्ला जोडा'
      });

      assert.ok(res.draftCard, 'Must create a draft card');
      assert.match(res.reply, /Sinhagad Fort|सिंहगड/i, 'Must match Sinhagad Fort');
      assert.match(res.reply, /Day 2/i, 'Must target Day 2');
    });

    test('should execute "remove Shaniwar Wada" deterministically without Gemini', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'remove Shaniwar Wada'
      });

      assert.ok(res.draftCard, 'Must create a removal draft');
      assert.match(res.reply, /removing \*\*Shaniwar Wada\*\*/i, 'Must report removal of Shaniwar Wada');
      assert.match(res.reply, /finalize|discard/i, 'Must prompt to finalize or discard');
      assert.strictEqual(res.toolCalls?.[0]?.name, 'propose_remove_stop');
    });

    test('should execute "move Shaniwar Wada to Day 2" deterministically', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'move Shaniwar Wada to Day 2'
      });

      assert.ok(res.draftCard, 'Must create a move draft');
      assert.match(res.reply, /moving \*\*Shaniwar Wada\*\* from Day 1 to Day 2/i);
      assert.strictEqual(res.toolCalls?.[0]?.name, 'propose_move_stop');
    });

    test('should execute "set pace to relaxed" deterministically', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'set pace to relaxed'
      });

      assert.ok(res.draftCard, 'Must create a pace draft');
      assert.match(res.reply, /pace to \*\*relaxed\*\*/i);
      assert.strictEqual(res.toolCalls?.[0]?.name, 'propose_set_pace');
    });

    test('should execute "set budget to 25000" deterministically', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'set budget to 25000'
      });

      assert.ok(res.draftCard, 'Must create a budget draft');
      assert.match(res.reply, /25,000/);
      assert.strictEqual(res.toolCalls?.[0]?.name, 'propose_set_budget');
    });

    test('should execute "add 1 day" deterministically', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'add 1 day'
      });

      assert.ok(res.draftCard, 'Must create an add-day draft');
      assert.match(res.reply, /adding 1 day/i);
      assert.strictEqual(res.toolCalls?.[0]?.name, 'propose_add_day');
    });

    test('should execute "remove Day 2" deterministically', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'remove Day 2'
      });

      assert.ok(res.draftCard, 'Must create a remove-day draft');
      assert.match(res.reply, /removing Day 2/i);
      assert.strictEqual(res.toolCalls?.[0]?.name, 'propose_remove_day');
    });
  });

  describe('4.2 - Confirmation Fast-Path (Finalize, Discard, Undo, Try Another)', () => {
    test('should finalize pending draft when user says "finalize" or "haan"', async () => {
      // Step 1: Create a draft
      await runAgentConversation({
        tripId,
        message: 'add Sinhagad Fort'
      });

      const draft = tripsStore.getActiveDraft(tripId);
      assert.ok(draft, 'Draft must be active');

      // Step 2: Finalize
      const confirmRes = await runAgentConversation({
        tripId,
        message: 'looks good, finalize'
      });

      assert.match(confirmRes.reply, /Saved as version/i);
      assert.strictEqual(confirmRes.draftCard.finalized, true);
      assert.ok(!tripsStore.getActiveDraft(tripId), 'Active draft must be cleared after finalization');
    });

    test('should discard draft when user says "discard" or "nako"', async () => {
      await runAgentConversation({
        tripId,
        message: 'add Sinhagad Fort'
      });

      const discardRes = await runAgentConversation({
        tripId,
        message: 'cancel and discard'
      });

      assert.match(discardRes.reply, /Draft discarded/i);
      assert.ok(!tripsStore.getActiveDraft(tripId));
    });

    test('should undo committed version when user says "undo"', async () => {
      // Commit a draft
      await runAgentConversation({ tripId, message: 'add Sinhagad Fort' });
      await runAgentConversation({ tripId, message: 'finalize' });

      // Undo
      const undoRes = await runAgentConversation({
        tripId,
        message: 'undo'
      });

      assert.match(undoRes.reply, /Reverted to previous committed itinerary version/i);
    });
  });

  describe('4.3 - Conversational Reference Resolution', () => {
    test('should resolve ordinals "the second one" against candidate cards', () => {
      const candidates = [
        { id: '1', name: 'Pune Cantonment', formatted: 'Pune', distanceFromCenterKm: 5, verified: true, sourceCount: 2, category: 'historic' },
        { id: '2', name: 'Aga Khan Palace', formatted: 'Pune', distanceFromCenterKm: 7, verified: true, sourceCount: 3, category: 'historic' }
      ];

      const resolved = resolveConversationalReferences('the second one', candidates as any);
      assert.strictEqual(resolved, 'add Aga Khan Palace');
    });

    test('should resolve "that one" or "pehle wala" to first candidate', () => {
      const candidates = [
        { id: '1', name: 'Sinhagad Fort', formatted: 'Pune', distanceFromCenterKm: 25, verified: true, sourceCount: 3, category: 'historic' }
      ];

      const resolved = resolveConversationalReferences('that one', candidates as any);
      assert.strictEqual(resolved, 'add Sinhagad Fort');
    });

    test('should resolve "make it earlier" to morning slot', () => {
      const draft = {
        draftId: 'd-1',
        diff: {
          added: [{ activity: { title: 'Sinhagad Fort' } }]
        }
      };

      const resolved = resolveConversationalReferences('make it earlier', undefined, draft as any);
      assert.strictEqual(resolved, 'move Sinhagad Fort to morning');
    });
  });

  describe('4.4 - Single-Reply Decision Support & Grounded Facts (0 AI Calls)', () => {
    test('should compare two options in a single turn with trade-offs and recommendation', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'compare Sinhagad Fort and Shaniwar Wada'
      });

      assert.match(res.reply, /Comparison:.*Sinhagad Fort.*vs.*Shaniwar Wada/is);
      assert.match(res.reply, /Recommendation:/i);
      assert.ok(res.suggestedActions.length > 0, 'Must include contextual chips');
    });

    test('should answer math without LaTeX math symbols', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'what is 25 * 14 + 10?'
      });

      assert.strictEqual(res.reply, '25 * 14 + 10 = 360');
      assert.ok(!res.reply.includes('$$'));
      assert.ok(!res.reply.includes('\\text'));
    });

    test('should answer grounded hotel location query from active itinerary', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'Where is my hotel located on Day 1?'
      });

      assert.match(res.reply, /Shivajinagar Heritage Hub/i);
    });

    test('should answer grounded budget query from active itinerary', async () => {
      const res = await runAgentConversation({
        tripId,
        message: 'What is my total budget?'
      });

      assert.match(res.reply, /12,000/);
    });
  });

  describe('4.5 - Degraded Mode Behavior (Offline & Daily Quota Reached)', () => {
    test('should fulfill deterministic edits even when AI is blocked', async () => {
      // Force breaker open
      geminiCircuitBreaker.isOpen = true;
      geminiCircuitBreaker.lastFailureTime = Date.now();

      const editRes = await runAgentConversation({
        tripId,
        message: 'add Sinhagad Fort to Day 1'
      });

      assert.strictEqual(editRes.isOffline, true);
      assert.ok(editRes.draftCard, 'Must produce draft card deterministically');
      assert.match(editRes.reply, /Sinhagad Fort/i);
      assert.match(editRes.reply, /detour/i);
    });

    test('should reply with specific status message on free-form chat when offline without fake answers', async () => {
      geminiCircuitBreaker.isOpen = true;
      geminiCircuitBreaker.lastFailureTime = Date.now();

      const chatRes = await runAgentConversation({
        tripId,
        message: 'tell me a story about ancient roman history'
      });

      assert.strictEqual(chatRes.isOffline, true);
      assert.match(chatRes.reply, /^Daily AI limit reached; it resets in about \d+ h|^AI is (not configured|busy)/);
      assert.ok(chatRes.suggestedActions.length > 0, 'Must return dynamic chips');
      assert.ok(!chatRes.reply.includes('Once upon a time'), 'Must never emit fake conversational hallucination');
    });
  });

  describe('4.6 - Modular Context Helpers Verification', () => {
    test('SYSTEM_INSTRUCTION should forbid hallucination, guessing, and LaTeX math', () => {
      assert.ok(SYSTEM_INSTRUCTION.includes('never guess places'));
      assert.ok(SYSTEM_INSTRUCTION.includes('plain text for math'));
      assert.ok(SYSTEM_INSTRUCTION.includes('no LaTeX'));
    });

    test('buildCompactTripSnapshot should include stops, stay areas, and draft metrics', () => {
      const itin = createSampleItinerary('test-itin');
      const snapshot = buildCompactTripSnapshot(itin);

      assert.ok(snapshot.includes('Pune'));
      assert.ok(snapshot.includes('Shaniwar Wada'));
      assert.ok(snapshot.includes('Shivajinagar Heritage Hub'));
    });

    test('generateDynamicChips should produce contextual actions based on trip state', () => {
      const itin = createSampleItinerary('test-itin');
      const chipsNoDraft = generateDynamicChips(itin);
      assert.ok(chipsNoDraft.some(c => c.includes('Day 1')));

      const chipsWithDraft = generateDynamicChips(itin, { fits: true } as any);
      assert.ok(chipsWithDraft.includes('Finalize Changes'));
      assert.ok(chipsWithDraft.includes('Discard Draft'));
    });

    test('detectConfirmationIntent should detect multi-lingual confirmations and cancellations', () => {
      assert.strictEqual(detectConfirmationIntent('finalize'), 'finalize');
      assert.strictEqual(detectConfirmationIntent('haan'), 'finalize');
      assert.strictEqual(detectConfirmationIntent('ho kara'), 'finalize');
      assert.strictEqual(detectConfirmationIntent('chalel'), 'finalize');

      assert.strictEqual(detectConfirmationIntent('discard'), 'discard');
      assert.strictEqual(detectConfirmationIntent('nako'), 'discard');
      assert.strictEqual(detectConfirmationIntent('cancel'), 'discard');

      assert.strictEqual(detectConfirmationIntent('undo'), 'undo');
      assert.strictEqual(detectConfirmationIntent('maage ghya'), 'undo');

      assert.strictEqual(detectConfirmationIntent('try another'), 'try_another');
      assert.strictEqual(detectConfirmationIntent('dusra dikhao'), 'try_another');
    });
  });
});
