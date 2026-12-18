import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { runAgentConversation } from '../services/agent/agentLoop.js';
import { executeAgentTool, AGENT_TOOL_DECLARATIONS } from '../services/agent/agentTools.js';
import { tripsStore } from '../services/tripsStore.js';
import { Itinerary } from '../types/index.js';

describe('Phase 1 - Conversational AI Agent Core Tests', () => {
  const testTripId = 'trip-agent-test-101';
  let sampleItinerary: Itinerary;

  beforeEach(() => {
    tripsStore.clearAll();
    sampleItinerary = {
      id: testTripId,
      title: 'Pune Cultural Exploration',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      totalDays: 2,
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 15000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: { transport: 3000, accommodation: 6000, food: 3000, activities: 2000, shopping: 500, emergencyBuffer: 500 },
      days: [
        {
          dayNumber: 1,
          date: '2026-11-10',
          theme: 'Historic Core',
          description: 'Exploring central monuments',
          hotelAreaSuggestion: 'Shivajinagar Heritage Hub',
          mealRecommendations: { breakfast: 'Misal', lunch: 'Thali', dinner: 'Cafe' },
          dayBudgetEstimate: 3500,
          activities: [
            {
              id: 'sw',
              title: 'Shaniwar Wada',
              description: 'Historic fortification and seat of Peshwas',
              locationName: 'Shaniwar Wada',
              timeSlot: 'morning',
              coordinates: { lat: 18.5196, lng: 73.8553 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              verified: true,
              status: 'pending'
            },
            {
              id: 'ak',
              title: 'Aga Khan Palace',
              description: 'Historic Italianate palace and memorial',
              locationName: 'Aga Khan Palace',
              timeSlot: 'afternoon',
              coordinates: { lat: 18.5524, lng: 73.9015 },
              duration: '2 hours',
              estimatedCost: 100,
              category: 'sightseeing',
              verified: true,
              status: 'pending'
            }
          ]
        },
        {
          dayNumber: 2,
          date: '2026-11-11',
          theme: 'Caves & Gardens',
          description: 'Relaxed sight visits',
          hotelAreaSuggestion: 'Shivajinagar Heritage Hub',
          mealRecommendations: { breakfast: 'Poha', lunch: 'Thali', dinner: 'FC Road' },
          dayBudgetEstimate: 3000,
          activities: [
            {
              id: 'pc',
              title: 'Pataleshwar Cave Temple',
              description: '8th-century monolithic rock-cut cave temple',
              locationName: 'Pataleshwar Cave Temple',
              timeSlot: 'morning',
              coordinates: { lat: 18.5284, lng: 73.8504 },
              duration: '1.5 hours',
              estimatedCost: 20,
              category: 'sightseeing',
              verified: true,
              status: 'pending'
            }
          ]
        }
      ]
    };
    tripsStore.saveTrip(sampleItinerary);
  });

  it('1.1 should declare all required agent tools with valid schema', () => {
    const requiredTools = [
      'search_place',
      'get_place_details',
      'get_route',
      'get_weather',
      'nearby_search',
      'compare_options',
      'propose_add_stop',
      'propose_remove_stop',
      'propose_move_stop',
      'propose_replace_stop',
      'propose_set_pace',
      'propose_set_budget',
      'propose_add_day',
      'propose_remove_day',
      'propose_regenerate_day',
      'finalize_draft',
      'discard_draft',
      'undo_last',
      'explain_plan'
    ];

    const declaredNames = AGENT_TOOL_DECLARATIONS.map(t => t.name);
    for (const reqTool of requiredTools) {
      assert.ok(declaredNames.includes(reqTool), `Missing required agent tool: ${reqTool}`);
      const decl = AGENT_TOOL_DECLARATIONS.find(t => t.name === reqTool)!;
      assert.strictEqual(decl.parameters.type, 'OBJECT');
      assert.ok(decl.description.length > 10);
    }
  });

  it('1.2 (a) Place-by-name flow with no day specified chooses nearest feasible day via cheapest insertion', async () => {
    const res = await runAgentConversation({
      message: 'add Sinhagad Fort',
      tripId: testTripId
    });

    assert.ok(res.reply.includes('Sinhagad Fort'), 'Reply must mention Sinhagad Fort');
    assert.ok(res.draftCard, 'Must create a draft card');
    assert.strictEqual(res.draftCard.fits, true, 'Draft must fit');
    assert.ok(res.draftCard.diff?.kmDelta !== undefined, 'Must calculate km delta');
    assert.ok(res.draftCard.diff.kmDelta > 15, 'Sinhagad detour must be realistic (> 15 km)');
    
    // Check that active trip in store remains UNMUTATED until finalize
    const activeTrip = tripsStore.getTrip(testTripId)!;
    assert.strictEqual(activeTrip.current.days[0].activities.length, 2, 'Day 1 activities must not change');
    assert.strictEqual(activeTrip.current.days[1].activities.length, 1, 'Day 2 activities must not change');
  });

  it('1.3 (b) Honoring explicit day and window request ("on day 2 afternoon")', async () => {
    const res = await runAgentConversation({
      message: 'add Sinhagad Fort on day 2 afternoon',
      tripId: testTripId
    });

    assert.ok(res.reply.includes('Day 2'), 'Must schedule on Day 2');
    assert.ok(res.draftCard, 'Must return draft card');
    assert.strictEqual(res.draftCard.fits, true);
    assert.ok(res.reply.includes('afternoon') || res.draftCard.changeSummary.includes('afternoon'));
  });

  it('1.4 Confirmation flow: "yes" finalizes the pending draft, "undo" reverts it', async () => {
    // 1. Create a draft
    await runAgentConversation({
      message: 'add Sinhagad Fort on day 2',
      tripId: testTripId
    });

    const tripBefore = tripsStore.getTrip(testTripId)!;
    assert.strictEqual(tripBefore.current.days[1].activities.length, 1, 'Should still be 1 activity before finalize');

    // 2. Finalize via natural language confirmation "yes"
    const confirmRes = await runAgentConversation({
      message: 'yes',
      tripId: testTripId
    });

    assert.ok(confirmRes.reply.includes('Saved as version'), 'Must confirm version commit');
    const tripAfter = tripsStore.getTrip(testTripId)!;
    assert.strictEqual(tripAfter.current.days[1].activities.length, 2, 'Must commit activity to Day 2');

    // 3. Undo
    const undoRes = await runAgentConversation({
      message: 'undo',
      tripId: testTripId
    });

    assert.ok(undoRes.reply.includes('Reverted to previous'), 'Must confirm undo');
    const tripReverted = tripsStore.getTrip(testTripId)!;
    assert.strictEqual(tripReverted.current.days[1].activities.length, 1, 'Must restore exact previous version');
  });

  it('1.5 Discard flow: "nako" (Marathi) cancels draft without committing', async () => {
    await runAgentConversation({
      message: 'add Sinhagad Fort on day 2',
      tripId: testTripId
    });

    const discardRes = await runAgentConversation({
      message: 'nako',
      tripId: testTripId
    });

    assert.ok(discardRes.reply.toLowerCase().includes('unchanged') || discardRes.reply.toLowerCase().includes('discarded'));
    const trip = tripsStore.getTrip(testTripId)!;
    assert.strictEqual(trip.current.days[1].activities.length, 1, 'Itinerary remains untouched');
    assert.strictEqual(trip.drafts.size, 0, 'Draft is deleted');
  });

  it('1.6 Multi-lingual command parsing: Hindi ("दूसरे दिन सिंहगढ़ जोड़ो") & Marathi ("दुसऱ्या दिवशी सिंहगड टाका")', async () => {
    const hindiRes = await runAgentConversation({
      message: 'दूसरे दिन सिंहगढ़ जोड़ो',
      tripId: testTripId
    });
    assert.ok(hindiRes.draftCard, 'Hindi command must produce draft');
    assert.strictEqual(hindiRes.draftCard.fits, true);

    tripsStore.clearAll();
    tripsStore.saveTrip(sampleItinerary);

    const marathiRes = await runAgentConversation({
      message: 'दुसऱ्या दिवशी सिंहगड टाका',
      tripId: testTripId
    });
    assert.ok(marathiRes.draftCard, 'Marathi command must produce draft');
    assert.strictEqual(marathiRes.draftCard.fits, true);
  });

  it('1.7 Propose pace change ("make it more relaxed") creates draft with relaxed parameters', async () => {
    const toolRes = await executeAgentTool('propose_set_pace', { pace: 'relaxed' }, {
      tripId: testTripId,
      destination: 'Pune',
      itinerary: sampleItinerary
    });

    assert.strictEqual(toolRes.result.fits, true);
    assert.strictEqual(toolRes.result.pace, 'relaxed');
    assert.ok(toolRes.draftCreated, 'Must create a draft');
  });

  it('1.8 Propose day regeneration ("make day 2 a food trail") reports missing real dining data without inventing stops', async () => {
    const toolRes = await executeAgentTool('propose_regenerate_day', { day: 2, theme: 'food trail' }, {
      tripId: testTripId,
      destination: 'Pune',
      itinerary: sampleItinerary
    });

    assert.strictEqual(toolRes.result.fits, false);
    assert.match(toolRes.result.reason, /No restaurant listings could be verified/);
    assert.equal(toolRes.draftCreated, undefined);
  });

  it('1.9 Persistence: Panel and chatbot share the same conversation and draft across restarts', () => {
    // 1. Simulate chatbot creating a draft
    const draft = tripsStore.createDraft(testTripId, {
      changeSummary: 'Add Aga Khan Evening Light Walk',
      fits: true,
      draftItinerary: sampleItinerary
    });

    // 2. Chatbot adds a message
    tripsStore.addChatMessage(testTripId, {
      id: 'm1',
      sender: 'assistant',
      text: 'I have added the walk.',
      timestamp: '12:00 PM',
      draftCard: draft
    });

    // 3. Inspect tripsStore to verify state is accessible by both
    const storedTrip = tripsStore.getTrip(testTripId)!;
    assert.ok(storedTrip.drafts.has(draft.draftId), 'Draft is visible to both panel and chatbot');
    assert.strictEqual(storedTrip.chatHistory.length, 1, 'Chat history is shared');
  });

  it('1.10 Math calculation is answered in plain text without LaTeX', async () => {
    const res = await runAgentConversation({
      message: 'What is 15 * 8?',
      tripId: testTripId
    });

    assert.ok(res.reply.includes('120'), 'Must compute 15 * 8 = 120');
    assert.ok(!res.reply.includes('$$') && !res.reply.includes('\\text'), 'Must not contain LaTeX');
  });
});

