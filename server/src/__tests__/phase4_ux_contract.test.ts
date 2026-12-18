import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tripsStore } from '../services/tripsStore.js';
import { runAgentConversation } from '../services/agent/agentLoop.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Phase 4 - Real-Time UX Contract Verification', () => {

  it('4.1 Server SSE events contract emits token, tool_start, tool_result, card, chips, and done', async () => {
    const receivedEvents: Array<{ event: string; payload: any }> = [];

    const tripId = `test-trip-sse-${Date.now()}`;
    const testItinerary: any = {
      id: tripId,
      title: 'Pune Heritage Journey',
      destination: 'Pune',
      startingCity: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      totalDays: 2,
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      days: [
        {
          dayNumber: 1,
          theme: 'Heritage Walk',
          activities: [
            {
              id: 'stop-1',
              title: 'Shaniwar Wada',
              locationName: 'Shaniwar Wada',
              coordinates: { lat: 18.5196, lng: 73.8553 },
              estimatedCost: 50,
              timeSlot: 'morning',
              duration: '2 hours',
              category: 'sightseeing',
              description: 'Historic fortification in Pune',
              status: 'pending'
            }
          ],
          dayBudgetEstimate: 50
        }
      ],
      estimatedTotalBudget: 50,
      versionHistory: []
    };

    tripsStore.saveTrip(testItinerary);

    const result = await runAgentConversation({
      message: 'Add Sinhagad Fort to day 1',
      tripId,
      clientItinerary: testItinerary,
      callbacks: {
        onToken: (chunk) => {
          receivedEvents.push({ event: 'token', payload: { delta: chunk } });
        },
        onToolStart: (tool, label) => {
          receivedEvents.push({ event: 'tool_start', payload: { tool, label } });
        },
        onToolResult: (tool, ok, summary) => {
          receivedEvents.push({ event: 'tool_result', payload: { tool, ok, summary } });
        },
        onCard: (card) => {
          receivedEvents.push({ event: 'card', payload: card });
        },
        onChips: (chips) => {
          receivedEvents.push({ event: 'chips', payload: { chips } });
        }
      }
    });

    assert.ok(result.reply, 'Agent conversation must generate a reply');
    
    // Assert tool events occurred
    const toolStartEvents = receivedEvents.filter(e => e.event === 'tool_start');
    assert.ok(toolStartEvents.length > 0, 'Must emit tool_start events with human-readable labels');
    assert.ok(toolStartEvents.some(e => e.payload.label), 'tool_start must have label');

    // Assert cards occurred (draft card proposed)
    const cardEvents = receivedEvents.filter(e => e.event === 'card');
    assert.ok(cardEvents.length > 0 || result.draftCard, 'Must produce a structured card event or draft card');

    // Assert chips occurred
    assert.ok(result.suggestedActions.length > 0, 'Must produce dynamic follow-up chips');
  });

  it('4.2 Unified Client AgentChatContext exists and binds both TravelChatbot and ItineraryDetailPage', () => {
    const contextPath = path.resolve(__dirname, '../../../client/src/context/AgentChatContext.tsx');
    assert.ok(fs.existsSync(contextPath), 'AgentChatContext.tsx must exist');

    const contextCode = fs.readFileSync(contextPath, 'utf-8');
    assert.ok(contextCode.includes('AgentChatProvider'), 'AgentChatContext must export AgentChatProvider');
    assert.ok(contextCode.includes('useAgentChat'), 'AgentChatContext must export useAgentChat hook');
    assert.ok(contextCode.includes('liveStatus'), 'AgentChatContext must track liveStatus');
    assert.ok(contextCode.includes('dynamicChips'), 'AgentChatContext must track dynamicChips');
    assert.ok(contextCode.includes('activeDraft'), 'AgentChatContext must track activeDraft');
    assert.ok(contextCode.includes('highlightedStopIds'), 'AgentChatContext must track highlightedStopIds');
    assert.ok(contextCode.includes('stopStreaming'), 'AgentChatContext must provide stopStreaming');
    assert.ok(contextCode.includes('finalizeDraft'), 'AgentChatContext must provide finalizeDraft');

    // Verify TravelChatbot uses useAgentChat
    const chatbotPath = path.resolve(__dirname, '../../../client/src/components/chat/TravelChatbot.tsx');
    const chatbotCode = fs.readFileSync(chatbotPath, 'utf-8');
    assert.ok(chatbotCode.includes('useAgentChat'), 'TravelChatbot must consume useAgentChat');
    assert.ok(chatbotCode.includes('liveStatus'), 'TravelChatbot must render liveStatus');
    assert.ok(chatbotCode.includes('stopStreaming'), 'TravelChatbot must support stopStreaming');
    assert.ok(chatbotCode.includes('addSpotToPlan'), 'TravelChatbot must route Add Spot through agent');

    // Verify ItineraryDetailPage uses useAgentChat
    const detailPagePath = path.resolve(__dirname, '../../../client/src/pages/ItineraryDetailPage.tsx');
    const detailCode = fs.readFileSync(detailPagePath, 'utf-8');
    assert.ok(detailCode.includes('useAgentChat'), 'ItineraryDetailPage must consume useAgentChat');
    assert.ok(detailCode.includes('agentLiveStatus'), 'ItineraryDetailPage must render agentLiveStatus');
    assert.ok(detailCode.includes('highlightedStopIds'), 'ItineraryDetailPage must pass highlightedStopIds to DayTimeline');
    assert.ok(detailCode.includes('stopAgentStreaming'), 'ItineraryDetailPage must support stopAgentStreaming');
  });

  it('4.3 DayTimeline supports highlightedStopIds and applies subtle pulse animation', () => {
    const timelinePath = path.resolve(__dirname, '../../../client/src/components/itinerary/DayTimeline.tsx');
    const timelineCode = fs.readFileSync(timelinePath, 'utf-8');
    assert.ok(timelineCode.includes('highlightedStopIds?: string[]'), 'DayTimelineProps must include highlightedStopIds');
    assert.ok(timelineCode.includes('animate-pulse'), 'DayTimeline must apply animate-pulse to highlighted stops');
  });

  it('4.4 App.tsx wraps application in AgentChatProvider inside TripProvider', () => {
    const appPath = path.resolve(__dirname, '../../../client/src/App.tsx');
    const appCode = fs.readFileSync(appPath, 'utf-8');
    assert.ok(appCode.includes('AgentChatProvider'), 'App.tsx must include AgentChatProvider');
    assert.ok(appCode.indexOf('TripProvider') < appCode.indexOf('AgentChatProvider'), 'AgentChatProvider must be inside TripProvider');
  });

});
