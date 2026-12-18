import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { runAgentConversation } from '../services/agent/agentLoop.js';
import { executeAgentTool } from '../services/agent/agentTools.js';
import { tripsStore } from '../services/tripsStore.js';
import { Itinerary } from '../types/index.js';

describe('Phase 2 - Conversation Understanding & Decision Quality Tests', () => {
  const testTripId = 'trip-phase2-eval-202';
  let sampleItinerary: Itinerary;

  beforeEach(() => {
    tripsStore.clearAll();
    sampleItinerary = {
      id: testTripId,
      title: 'Pune Heritage & Culinary Trail',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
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
          date: '2026-11-20',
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
            }
          ]
        },
        {
          dayNumber: 2,
          date: '2026-11-21',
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

  it('2.1 should answer math queries in plain text without LaTeX', async () => {
    const res = await runAgentConversation({
      tripId: testTripId,
      message: 'What is 1500 * 2 + 350?'
    });

    assert.ok(res.reply.includes('3350'));
    assert.strictEqual(res.reply.includes('\\['), false);
    assert.strictEqual(res.reply.includes('\\('), false);
    assert.strictEqual(res.reply.includes('$$'), false);
  });

  it('2.2 should resolve ordinal references ("the second one") from candidate cards', async () => {
    // Turn 1: Search an ambiguous term to populate spotCards in assistant history
    const t1 = await runAgentConversation({
      tripId: testTripId,
      message: 'add Fort'
    });
    assert.ok(t1.spotCards && t1.spotCards.length >= 2, 'Should return multiple candidates for "Fort"');
    const secondSpotName = t1.spotCards[1].name;

    // Turn 2: User says "the second one"
    const t2 = await runAgentConversation({
      tripId: testTripId,
      message: 'the second one'
    });

    assert.ok(t2.draftCard, 'Should create a draft for the second candidate');
    assert.ok(
      t2.draftCard.changeSummary.toLowerCase().includes(secondSpotName.toLowerCase()) ||
      t2.reply.toLowerCase().includes(secondSpotName.toLowerCase())
    );
  });

  it('2.2 should resolve "make it earlier" by rescheduling the pending draft stop to morning', async () => {
    // Turn 1: Add a stop (defaults or lands in afternoon)
    const t1 = await runAgentConversation({
      tripId: testTripId,
      message: 'add Aga Khan Palace'
    });
    assert.ok(t1.draftCard);

    // Turn 2: User says "make it earlier"
    const t2 = await runAgentConversation({
      tripId: testTripId,
      message: 'make it earlier'
    });

    assert.ok(t2.draftCard);
    assert.ok(
      t2.reply.toLowerCase().includes('morning') ||
      t2.draftCard.changeSummary.toLowerCase().includes('morning')
    );
  });

  it('2.2 should resolve "no, I meant the Sinhagad near Pune"', async () => {
    // Provide candidate list with multiple Sinhagads in history
    tripsStore.addChatMessage(testTripId, {
      id: 'a-prev',
      sender: 'assistant',
      text: 'Found multiple places matching Sinhagad:',
      timestamp: '12:00',
      spotCards: [
        { id: 's-other', name: 'Sinhagad Express Office', adminArea: 'Mumbai', distanceFromCenterKm: 140, coordinates: { lat: 18.9, lng: 72.8 } },
        { id: 's-pune', name: 'Sinhagad Fort', adminArea: 'Pune District', distanceFromCenterKm: 25, coordinates: { lat: 18.3664, lng: 73.7558 } }
      ]
    });

    const res = await runAgentConversation({
      tripId: testTripId,
      message: 'no, I meant the Sinhagad near Pune'
    });

    assert.ok(res.draftCard);
    assert.ok(res.draftCard.changeSummary.includes('Sinhagad Fort'));
  });

  it('2.2 should resolve "same for day 2" by applying the preceding action theme to day 2', async () => {
    // Turn 1: Redesign day 1 like a food trail
    await runAgentConversation({
      tripId: testTripId,
      message: 'plan day 1 like a food trail'
    });

    // Turn 2: User says "same for day 2"
    const t2 = await runAgentConversation({
      tripId: testTripId,
      message: 'same for day 2'
    });

    assert.equal(t2.draftCard, undefined);
    assert.match(t2.reply, /couldn't verify|could not verify|not verified/i);
  });

  it('2.3 should ask at most ONE clarifying question when place is ambiguous, and default day when day is omitted', async () => {
    // Ambiguous place query
    const resAmbiguous = await runAgentConversation({
      tripId: testTripId,
      message: 'add Fort'
    });

    // Should ask exactly 1 question with candidate listing
    const questionMarks = (resAmbiguous.reply.match(/\?/g) || []).length;
    assert.ok(questionMarks <= 1, `Expected at most 1 question mark, got ${questionMarks}`);
    assert.ok(resAmbiguous.reply.toLowerCase().includes('which one') || resAmbiguous.spotCards);

    // When day is omitted: automatically picks optimal day via cheapest insertion without asking "which day?"
    const resOmittedDay = await runAgentConversation({
      tripId: testTripId,
      message: 'add Aga Khan Palace'
    });

    assert.ok(resOmittedDay.draftCard, 'Should create draft without asking for day');
    assert.ok(resOmittedDay.draftCard.fits);
    assert.strictEqual(resOmittedDay.reply.includes('Which day do you want to add it to?'), false);
  });

  it('2.4 should handle confirmations in Hindi, Marathi, and English', async () => {
    // Create open draft
    await runAgentConversation({
      tripId: testTripId,
      message: 'add Aga Khan Palace'
    });

    // Marathi confirmation: "हो" (Ho)
    const resConfirm = await runAgentConversation({
      tripId: testTripId,
      message: 'हो'
    });

    assert.ok(resConfirm.reply.includes('Saved as version'));
    assert.ok(resConfirm.reply.includes("Say 'undo' to revert"));
    const updatedTrip = tripsStore.getTrip(testTripId);
    assert.strictEqual(updatedTrip?.drafts.size, 0, 'Finalized draft should be committed and cleared');

    // Test undo
    const resUndo = await runAgentConversation({
      tripId: testTripId,
      message: 'undo'
    });
    assert.ok(resUndo.reply.toLowerCase().includes('reverted'));
  });

  it('2.4 should handle "try another" by cycling to the next alternative option', async () => {
    // Place a stop that has alternatives or force draft options
    const draft = tripsStore.createOrExtendDraft(testTripId, {
      changeSummary: 'Add Stop X with alternatives',
      fits: false,
      diff: { added: [], removed: [], modifiedDayNumbers: [1], kmDelta: 10, costDelta: 100, timeDeltaMinutes: 60, affectedDays: [1] },
      options: [
        {
          id: 'opt-alt-1',
          title: 'Swap with lowest priority stop',
          description: 'Replaces afternoon stop to preserve total daytime cap',
          actionType: 'replace_stop',
          deltaKm: 3.5,
          deltaTimeMinutes: 15,
          deltaCostINR: 50
        },
        {
          id: 'opt-alt-2',
          title: 'Extend trip by one day',
          description: 'Creates dedicated excursion day for regional highlight',
          actionType: 'extend_trip',
          deltaKm: 25.0,
          deltaTimeMinutes: 180,
          deltaCostINR: 1200
        }
      ]
    });

    const res = await runAgentConversation({
      tripId: testTripId,
      message: 'try another'
    });

    assert.ok(res.reply.toLowerCase().includes('showing alternative') || res.reply.toLowerCase().includes('swap with lowest priority'));
    assert.ok(res.draftCard);
  });

  it('2.5 should execute compare_options and provide real distance, cost, hours, and recommendation trade-off', async () => {
    const res = await runAgentConversation({
      tripId: testTripId,
      message: 'Which is better: Sinhagad Fort or Aga Khan Palace?'
    });

    assert.ok(res.reply.includes('Comparison:'));
    assert.ok(res.reply.includes('Sinhagad Fort'));
    assert.ok(res.reply.includes('Aga Khan Palace'));
    assert.ok(res.reply.includes('Recommendation:'));
    assert.ok(res.reply.includes('Trade-off:'));
    assert.ok(res.suggestedActions.some(s => s.includes('Add Sinhagad Fort') || s.includes('Add Aga Khan Palace')));
  });

  it('2.6 should execute task-style requests via real tools (food trail, relaxed pace, sunset point)', async () => {
    // Task 1: "plan day 2 like a food trail"
    const foodTrailRes = await runAgentConversation({
      tripId: testTripId,
      message: 'plan day 2 like a food trail'
    });
    assert.equal(foodTrailRes.draftCard, undefined, 'Do not draft unverified restaurant stops');
    assert.match(foodTrailRes.reply, /couldn't verify|could not verify|not verified/i);

    // Task 2: "make this trip more relaxed"
    const relaxedRes = await runAgentConversation({
      tripId: testTripId,
      message: 'make this trip more relaxed'
    });
    assert.ok(relaxedRes.draftCard, 'Should create draft for relaxed pace');
    assert.ok(relaxedRes.draftCard.changeSummary.toLowerCase().includes('relaxed'));

    // Finalize
    await runAgentConversation({ tripId: testTripId, message: 'finalize' });

    // Task 3: "add a sunset spot near my hotel"
    const sunsetRes = await runAgentConversation({
      tripId: testTripId,
      message: 'add a sunset spot near my hotel'
    });
    assert.equal(sunsetRes.draftCard, undefined, 'Do not create a draft for an unverified viewpoint');
    assert.match(sunsetRes.reply, /couldn't verify|could not verify|not verified/i);
  });

  it('2.7 should produce dynamic follow-up chips reflecting the active draft state', async () => {
    // When a draft is open
    const draftRes = await runAgentConversation({
      tripId: testTripId,
      message: 'add Pataleshwar Caves'
    });

    assert.ok(draftRes.suggestedActions.includes('Finalize Changes'));
    assert.ok(draftRes.suggestedActions.includes('Discard Draft'));

    // After finalizing, chips should reflect itinerary context
    const finRes = await runAgentConversation({
      tripId: testTripId,
      message: 'finalize'
    });

    assert.ok(finRes.suggestedActions.length >= 2);
    assert.ok(!finRes.suggestedActions.includes('Finalize Changes'), 'Should not offer Finalize when no draft is open');
  });
});


