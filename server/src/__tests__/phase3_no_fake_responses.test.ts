import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { runAgentConversation, geminiCircuitBreaker, resetCircuitBreakerForTest, FAILURE_THRESHOLD } from '../services/agent/agentLoop.js';
import { handleChatbotMessage } from '../services/chatbotService.js';
import { tripsStore } from '../services/tripsStore.js';
import { Itinerary } from '../types/index.js';
import { executeAgentTool, ToolExecutionContext } from '../services/agent/agentTools.js';

describe('Phase 3 - No Fake or Canned Responses', () => {
  const sampleTripId = 'trip-phase3-test-301';
  let sampleItinerary: Itinerary;

  beforeEach(() => {
    resetCircuitBreakerForTest();
    sampleItinerary = {
      id: sampleTripId,
      title: 'Pune Heritage Journey',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      totalDays: 3,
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
          date: '2026-11-01',
          theme: 'Heritage Core',
          description: 'Exploring central heritage core',
          hotelAreaSuggestion: 'Shivajinagar Heritage Hub',
          mealRecommendations: { breakfast: 'Misal Pav', lunch: 'Thali', dinner: 'Local Dining' },
          dayBudgetEstimate: 5000,
          activities: [
            {
              id: 'p3-1',
              timeSlot: 'morning',
              title: 'Shaniwar Wada',
              description: 'Historic Peshwa fortress and seat of the Maratha Empire.',
              locationName: 'Shaniwar Wada',
              coordinates: { lat: 18.5196, lng: 73.8553 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              verified: true
            }
          ]
        }
      ]
    };
    tripsStore.saveTrip(sampleItinerary);
  });

  describe('3.1 & 3.4 - Ban on Canned Replies, Menu Boilerplate, and LaTeX Math', () => {
    it('should NEVER contain LaTeX math expressions in responses', async () => {
      const mathQueries = [
        'What is 42 * 17?',
        'Calculate 125 / 5 + 40',
        'Write quicksort in python with complexity analysis',
        'Binary search'
      ];

      for (const query of mathQueries) {
        const res = await runAgentConversation({
          message: query,
          tripId: sampleTripId
        });

        assert.ok(!res.reply.includes('$$'), `Response to "${query}" must not contain $$ math delimiters`);
        assert.ok(!res.reply.includes('\\mathcal'), `Response to "${query}" must not contain \\mathcal`);
        assert.ok(!res.reply.includes('\\text{'), `Response to "${query}" must not contain \\text`);
        assert.ok(!res.reply.includes('$$\\text'), `Response to "${query}" must not contain $$\\text`);
      }
    });

    it('should NEVER contain generic country-level boilerplate or banned City Center hotels', async () => {
      const res = await handleChatbotMessage({
        message: 'Where should I stay and what can I do?',
        tripId: sampleTripId
      });

      assert.ok(!res.reply.includes('In India, the best approach is'), 'Must NEVER emit country-level generic boilerplate');
      assert.ok(!res.reply.includes('Pune City Center'), 'Must not fabricate "<Destination> City Center" style hotel');
      assert.ok(!res.reply.includes('### Grounded Itinerary Details'), 'Must not emit legacy canned header');
    });
  });

  describe('3.2 - Circuit Breaker & Honest Offline Behavior', () => {
    it('should open circuit breaker after threshold consecutive failures and serve labeled offline notice', async () => {
      // Simulate 3 failures to trigger circuit breaker
      geminiCircuitBreaker.consecutiveFailures = FAILURE_THRESHOLD;
      geminiCircuitBreaker.isOpen = true;
      geminiCircuitBreaker.lastFailureTime = Date.now();

      const res = await runAgentConversation({
        message: 'Where is my next destination?',
        tripId: sampleTripId
      });

      assert.equal(res.isOffline, true, 'Result must be marked isOffline: true');
      assert.match(res.reply, /^AI is (not configured|busy|temporarily unavailable|daily limit reached)/, 'Must return a cause-specific labeled notice without fabricating answers');
    });

    it('should not fabricate any fake itinerary changes when offline', async () => {
      geminiCircuitBreaker.isOpen = true;
      geminiCircuitBreaker.lastFailureTime = Date.now();

      const beforeTrip = tripsStore.getTrip(sampleTripId);
      const res = await runAgentConversation({
        message: 'Plan a new day trip to somewhere far away',
        tripId: sampleTripId
      });

      const afterTrip = tripsStore.getTrip(sampleTripId);
      assert.equal(res.isOffline, true);
      assert.deepEqual(beforeTrip?.current, afterTrip?.current, 'Trip itinerary must remain 100% unchanged during offline');
    });
  });

  describe('3.3 - Honest Tool Failure & Fact Verification Reporting', () => {
    it('should report route service fallback honestly when straight-line distance is used', async () => {
      const toolContext: ToolExecutionContext = {
        tripId: sampleTripId,
        destination: 'Pune',
        itinerary: sampleItinerary
      };

      const res = await executeAgentTool(
        'get_route',
        { origin: 'Shaniwar Wada', destination: 'Sinhagad Fort' },
        toolContext
      );

      assert.ok(res.result.distanceKm > 0, 'Must have computed distance');
      assert.ok(
        res.summary.includes("I couldn't reach the map service, so I used straight-line distance (approximate)") ||
        res.result.note?.includes("I couldn't reach the map service") ||
        res.result.isApproximate === true,
        'Must report map service failure honestly'
      );
    });

    it('should return honest "Check locally" for unverified place facts', async () => {
      const toolContext: ToolExecutionContext = {
        tripId: sampleTripId,
        destination: 'Pune',
        itinerary: sampleItinerary
      };

      const res = await executeAgentTool(
        'get_place_details',
        { placeId: 'Unknown Ancient Hidden Temple In Deep Forest' },
        toolContext
      );

      assert.equal(res.result.verified, false, 'Unverified spot must have verified: false');
      assert.equal(res.result.entryFee, 'Check locally', 'Unverified fee must be Check locally');
      assert.equal(res.result.openingHours, 'Check locally', 'Unverified hours must be Check locally');
    });
  });
});


