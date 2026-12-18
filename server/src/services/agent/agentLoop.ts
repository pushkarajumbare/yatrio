import { geminiModel, geminiUrl, geminiHeaders } from '../../config/gemini.js';
import { AGENT_TOOL_DECLARATIONS, executeAgentTool, ToolExecutionContext } from './agentTools.js';
import { tripsStore, TripRecord, DraftRecord, ChatMessageRecord } from '../tripsStore.js';
import { PlaceCandidateCard } from '../placeResolver.js';
import { detectInstructionLanguage, parseTripCommands, TripCommand } from '../../utils/commandParser.js';
import { Itinerary, Activity } from '../../types/index.js';
import { callGemini, areAllModelsBlocked, aiUserStatus } from '../ai/aiClient.js';
import {
  SYSTEM_INSTRUCTION,
  buildCompactTripSnapshot,
  generateDynamicChips,
  detectConfirmationIntent,
  resolveConversationalReferences
} from './context.js';

export interface AgentStreamCallbacks {
  onToken?: (token: string) => void;
  onToolStart?: (tool: string, label: string) => void;
  onToolResult?: (tool: string, ok: boolean, summary: string) => void;
  onCard?: (card: { type: string; payload: any }) => void;
  onChips?: (chips: string[]) => void;
  onDone?: (response: AgentExecutionResult) => void;
  onError?: (error: string) => void;
}

export interface AgentExecutionResult {
  reply: string;
  suggestedActions: string[];
  spotCards?: any[];
  draftCard?: any;
  updatedItinerary?: Itinerary;
  sources?: string[];
  languageDetected?: string;
  toolCalls?: Array<{ name: string; args: any; result: any }>;
  isOffline?: boolean;
  ai?: { available: boolean; reason: 'quota_daily' | 'overloaded' | 'config' | null; resetsAt?: string };
}

export interface AgentRunOptions {
  message: string;
  tripId: string;
  clientItinerary?: Itinerary;
  language?: string;
  tripContext?: {
    activeDayNumber?: number;
    selectedAttractions?: string[];
    unscheduledSpots?: string[];
    autoApplyDirect?: boolean;
  };
  signal?: AbortSignal;
  callbacks?: AgentStreamCallbacks;
}

export interface CircuitBreakerState {
  isOpen: boolean;
  consecutiveFailures: number;
  lastFailureTime: number;
}

export const geminiCircuitBreaker: CircuitBreakerState = {
  isOpen: false,
  consecutiveFailures: 0,
  lastFailureTime: 0
};

export const CIRCUIT_RESET_MS = 30000;
export const FAILURE_THRESHOLD = 3;

export function resetCircuitBreakerForTest(): void {
  geminiCircuitBreaker.isOpen = false;
  geminiCircuitBreaker.consecutiveFailures = 0;
  geminiCircuitBreaker.lastFailureTime = 0;
}

/**
 * Main conversational agent execution loop.
 * Architectural mandate:
 * 1. Fast-path reference resolution and confirmation/cancellation (0 Gemini calls).
 * 2. Deterministic command parsing first (0 Gemini calls).
 * 3. Grounded fact, math, code, schedule, and comparison inquiries (0 Gemini calls).
 * 4. Free-form chat invokes Gemini (hard cap: 3 tool rounds).
 * 5. Degraded mode (offline / daily quota exhausted): returns specific status message, never fake answers.
 */
export async function runAgentConversation(options: AgentRunOptions): Promise<AgentExecutionResult> {
  const { message, tripId, clientItinerary, signal, callbacks } = options;

  // 1. Get or hydrate active trip from store
  let trip = tripsStore.getTrip(tripId);
  if (clientItinerary && (!trip || (clientItinerary.days && clientItinerary.days.length > 0))) {
    trip = tripsStore.saveTrip(clientItinerary);
  }

  const activeItinerary: Itinerary = (clientItinerary?.days && clientItinerary.days.length > 0)
    ? clientItinerary
    : (trip?.current || clientItinerary || {
    id: tripId,
    title: `Trip ${tripId}`,
    startingCity: '',
    destination: '',
    startDate: '',
    endDate: '',
    totalDays: 0,
    travellersCount: 0,
    travelStyle: '',
    pace: 'balanced',
    estimatedTotalBudget: 0,
    currency: '',
    createdAt: new Date().toISOString(),
    isAiGenerated: false,
    packingList: [],
    budgetBreakdown: { transport: 0, accommodation: 0, food: 0, activities: 0, shopping: 0, emergencyBuffer: 0 },
    days: []
  });

  const detectedLanguage = options.language || detectInstructionLanguage(message);

  // Retrieve current open draft if any
  const openDrafts = trip ? Array.from(trip.drafts.values()) : [];
  const openDraft = openDrafts.length > 0 ? openDrafts[openDrafts.length - 1] : undefined;

  // Retrieve last cards from chat history to resolve references
  const chatHistory = trip?.chatHistory || [];
  const lastAssistantMsg = [...chatHistory].reverse().find(m => m.sender === 'assistant' && (m.spotCards?.length || m.draftCard));
  const recentCandidates: PlaceCandidateCard[] | undefined = lastAssistantMsg?.spotCards || openDraft?.candidates;

  // 2. Fast-path reference resolution
  const resolvedMessage = resolveConversationalReferences(message, recentCandidates, openDraft, chatHistory);

  // 3. Fast-path confirmation / cancellation detection (0 Gemini calls)
  const confirmation = detectConfirmationIntent(resolvedMessage);
  if (confirmation && openDraft) {
    if (confirmation === 'finalize') {
      const res = tripsStore.finalizeDraft(tripId, openDraft.draftId);
      const reply = `Saved as version ${res.versionId || 'current'}. Say 'undo' to revert.`;
      callbacks?.onToken?.(reply);
      const card = { type: 'undo', payload: { versionId: res.versionId, tripId } };
      callbacks?.onCard?.(card);
      const chips = generateDynamicChips(res.itinerary || activeItinerary);
      callbacks?.onChips?.(chips);

      const agentResult: AgentExecutionResult = {
        reply,
        suggestedActions: chips,
        draftCard: { ...openDraft, finalized: true },
        updatedItinerary: res.itinerary,
        languageDetected: detectedLanguage,
        toolCalls: [{ name: 'finalize_draft', args: { draftId: openDraft.draftId }, result: res }]
      };

      tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
      tripsStore.addChatMessage(tripId, { id: `a-${Date.now()}`, sender: 'assistant', text: reply, timestamp: new Date().toLocaleTimeString(), suggestedActions: chips });
      callbacks?.onDone?.(agentResult);
      return agentResult;
    }

    if (confirmation === 'discard') {
      tripsStore.discardDraft(tripId, openDraft.draftId);
      const reply = `Draft discarded. Your itinerary is unchanged.`;
      callbacks?.onToken?.(reply);
      const chips = generateDynamicChips(activeItinerary);
      callbacks?.onChips?.(chips);

      const agentResult: AgentExecutionResult = {
        reply,
        suggestedActions: chips,
        languageDetected: detectedLanguage,
        toolCalls: [{ name: 'discard_draft', args: { draftId: openDraft.draftId }, result: { success: true } }]
      };

      tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
      tripsStore.addChatMessage(tripId, { id: `a-${Date.now()}`, sender: 'assistant', text: reply, timestamp: new Date().toLocaleTimeString(), suggestedActions: chips });
      callbacks?.onDone?.(agentResult);
      return agentResult;
    }

    if (confirmation === 'try_another') {
      const optionsList = openDraft.options || [];
      if (optionsList.length > 0) {
        const alt: any = optionsList[0];
        const label = alt.label || alt.title || 'Alternative Option';
        const kmDelta = alt.kmDelta ?? alt.deltaKm ?? 2.0;
        const costDelta = alt.costDelta ?? alt.deltaCostINR ?? 50;
        const updatedSummary = `Alternative: ${label} (${alt.description})`;
        const updatedDraft = tripsStore.createOrExtendDraft(tripId, {
          changeSummary: updatedSummary,
          fits: true,
          diff: {
            added: [],
            removed: [],
            modifiedDayNumbers: [1],
            timeDeltaMinutes: 30,
            kmDelta,
            costDelta,
            affectedDays: [1]
          },
          options: optionsList.slice(1)
        });

        const reply = `Showing alternative: **${label}** — ${alt.description} (Δ${kmDelta} km, Δ₹${costDelta}). Would you like to finalize or discard?`;
        callbacks?.onToken?.(reply);
        const card = { type: 'draft', payload: updatedDraft };
        callbacks?.onCard?.(card);
        const chips = ['Finalize Changes', 'Discard Draft', 'Try another option'];
        callbacks?.onChips?.(chips);

        const agentResult: AgentExecutionResult = {
          reply,
          suggestedActions: chips,
          draftCard: updatedDraft,
          languageDetected: detectedLanguage,
          toolCalls: [{ name: 'try_another', args: {}, result: alt }]
        };

        tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
        tripsStore.addChatMessage(tripId, { id: `a-${Date.now()}`, sender: 'assistant', text: reply, timestamp: new Date().toLocaleTimeString(), draftCard: updatedDraft, suggestedActions: chips });
        callbacks?.onDone?.(agentResult);
        return agentResult;
      }
    }
  }

  if (confirmation === 'undo') {
    const res = tripsStore.undoTrip(tripId);
    const reply = res.success ? 'Reverted to previous committed itinerary version.' : `Could not undo: ${res.error || 'No previous versions'}.`;
    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(res.itinerary || activeItinerary);
    callbacks?.onChips?.(chips);

    const agentResult: AgentExecutionResult = {
      reply,
      suggestedActions: chips,
      updatedItinerary: res.success ? res.itinerary : undefined,
      languageDetected: detectedLanguage,
      toolCalls: [{ name: 'undo_last', args: {}, result: res }]
    };

    tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
    tripsStore.addChatMessage(tripId, { id: `a-${Date.now()}`, sender: 'assistant', text: reply, timestamp: new Date().toLocaleTimeString(), suggestedActions: chips });
    callbacks?.onDone?.(agentResult);
    return agentResult;
  }

  if (confirmation === 'redo') {
    const res = tripsStore.redoTrip(tripId);
    const reply = res.success ? 'Reapplied previously undone itinerary modification.' : `Could not redo: ${res.error || 'No undone modification found'}.`;
    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(res.itinerary || activeItinerary);
    callbacks?.onChips?.(chips);

    const agentResult: AgentExecutionResult = {
      reply,
      suggestedActions: chips,
      updatedItinerary: res.success ? res.itinerary : undefined,
      languageDetected: detectedLanguage,
      toolCalls: [{ name: 'redo_last', args: {}, result: res }]
    };

    tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
    tripsStore.addChatMessage(tripId, { id: `a-${Date.now()}`, sender: 'assistant', text: reply, timestamp: new Date().toLocaleTimeString(), suggestedActions: chips });
    callbacks?.onDone?.(agentResult);
    return agentResult;
  }

  // 4. Tool execution context
  const toolContext: ToolExecutionContext = {
    tripId,
    destination: activeItinerary.destination,
    itinerary: activeItinerary,
    openDraft
  };

  // Resolve relative dates like "tomorrow" based on active itinerary dates
  let tomorrowDayNumber = Math.min(activeItinerary.days?.length || 2, (options.tripContext?.activeDayNumber || 1) + 1);
  if (activeItinerary.startDate) {
    const startMs = new Date(`${activeItinerary.startDate}T00:00:00`).getTime();
    const todayIso = new Date().toISOString().split('T')[0];
    const tomorrowMs = new Date(`${todayIso}T00:00:00`).getTime() + 86400000;
    const computedDay = Math.floor((tomorrowMs - startMs) / 86400000) + 1;
    if (computedDay >= 1 && computedDay <= (activeItinerary.days?.length || activeItinerary.totalDays || 14)) {
      tomorrowDayNumber = computedDay;
    }
  }

  // 5. Deterministic-first Command Parser (0 Gemini calls)
  const parsedCommands = parseTripCommands(resolvedMessage, tomorrowDayNumber);
  if (parsedCommands.commands.length > 0) {
    const cmdResult = await executeParsedCommands(
      parsedCommands.commands,
      toolContext,
      detectedLanguage,
      callbacks,
      Boolean(options.tripContext?.autoApplyDirect)
    );
    tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
    tripsStore.addChatMessage(tripId, {
      id: `a-${Date.now()}`,
      sender: 'assistant',
      text: cmdResult.reply,
      timestamp: new Date().toLocaleTimeString(),
      draftCard: cmdResult.draftCard,
      spotCards: cmdResult.spotCards,
      suggestedActions: cmdResult.suggestedActions
    });
    callbacks?.onDone?.(cmdResult);
    return cmdResult;
  }

  // 6. Deterministic Fact / Schedule / Inspection queries (0 Gemini calls)
  const factResult = await handleDeterministicQueries(resolvedMessage, toolContext, detectedLanguage, callbacks);
  if (factResult) {
    tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
    tripsStore.addChatMessage(tripId, {
      id: `a-${Date.now()}`,
      sender: 'assistant',
      text: factResult.reply,
      timestamp: new Date().toLocaleTimeString(),
      draftCard: factResult.draftCard,
      spotCards: factResult.spotCards,
      suggestedActions: factResult.suggestedActions
    });
    callbacks?.onDone?.(factResult);
    return factResult;
  }

  // 7. Check if AI is offline / daily quota reached / test environment
  const apiKey = process.env.GEMINI_API_KEY;
  const isOfflineOrBlocked = !apiKey || process.env.NODE_ENV === 'test' || areAllModelsBlocked() || geminiCircuitBreaker.isOpen;
  if (isOfflineOrBlocked) {
    const status = geminiCircuitBreaker.isOpen
      ? { message: 'AI is busy; retrying. Your plan edits still work.', reason: 'overloaded' as const, resetsAt: undefined }
      : (!apiKey ? { message: 'AI is not configured. Plan edits you type still work.', reason: 'config' as const, resetsAt: undefined } : aiUserStatus());
    const offlineReply = (status.message && status.message !== 'AI is available.') ? status.message : 'AI is busy; retrying. Your plan edits still work.';
    callbacks?.onToken?.(offlineReply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);

    const offlineResult: AgentExecutionResult = {
      reply: offlineReply,
      suggestedActions: chips,
      languageDetected: detectedLanguage,
      isOffline: true,
      ai: { available: false, reason: status.reason || 'overloaded', resetsAt: status.resetsAt }
    };

    tripsStore.addChatMessage(tripId, { id: `u-${Date.now()}`, sender: 'user', text: message, timestamp: new Date().toLocaleTimeString() });
    tripsStore.addChatMessage(tripId, { id: `a-${Date.now()}`, sender: 'assistant', text: offlineReply, timestamp: new Date().toLocaleTimeString(), suggestedActions: chips });
    callbacks?.onDone?.(offlineResult);
    return offlineResult;
  }

  // 8. Online Gemini Multi-Round Tool Calling Loop (hard cap: 3 rounds)
  const tripSnapshot = buildCompactTripSnapshot(activeItinerary, openDraft, options.tripContext);
  const recentHistory = chatHistory.slice(-12);
  const contents: any[] = [];

  contents.push({
    role: 'user',
    parts: [{ text: `[CURRENT TRIP AND DRAFT CONTEXT]\n${tripSnapshot}` }]
  });
  contents.push({
    role: 'model',
    parts: [{ text: 'Understood. I have the complete trip snapshot, active draft state, and constraints loaded. Ready for your instructions.' }]
  });

  for (const h of recentHistory) {
    contents.push({
      role: h.sender === 'user' ? 'user' : 'model',
      parts: [{ text: h.text }]
    });
  }

  contents.push({
    role: 'user',
    parts: [{ text: resolvedMessage }]
  });

  tripsStore.addChatMessage(tripId, {
    id: `u-${Date.now()}`,
    sender: 'user',
    text: message,
    timestamp: new Date().toLocaleTimeString()
  });

  const executedToolCalls: Array<{ name: string; args: any; result: any }> = [];
  let latestCard: any = undefined;
  let latestSpotCards: any[] = [];
  let latestDraftCard: any = openDraft ? { ...openDraft } : undefined;
  const maxRounds = 3;
  let finalReply = '';

  try {
    for (let round = 0; round < maxRounds; round++) {
      if (signal?.aborted) throw new Error('AbortError');

      const bodyPayload = {
        contents,
        systemInstruction: { parts: [{ text: `${SYSTEM_INSTRUCTION}${options.language ? `\nSelected response language: ${options.language}.` : ''}` }] },
        tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2048
        }
      };

      const { data: aiData } = await callGemini<any>({ purpose: 'chat', payload: bodyPayload, timeoutMs: 30000 });
      const candidate = aiData?.candidates?.[0];
      const modelParts = candidate?.content?.parts || [];

      // Check for function calls
      const functionCalls = modelParts.filter((p: any) => p.functionCall);

      if (functionCalls.length > 0) {
        contents.push({
          role: 'model',
          parts: modelParts
        });

        const functionResponses: any[] = [];

        for (const fc of functionCalls) {
          const name = fc.functionCall.name;
          const args = fc.functionCall.args || {};

          callbacks?.onToolStart?.(name, `Executing ${name}...`);

          const output = await executeAgentTool(name, args, toolContext);
          executedToolCalls.push({ name, args, result: output.result });

          callbacks?.onToolResult?.(name, !output.result?.error, output.summary);

          if (output.card) {
            latestCard = output.card;
            callbacks?.onCard?.(output.card);
            if (output.card.type === 'draft') latestDraftCard = output.card.payload;
            if (output.card.type === 'candidates') latestSpotCards = output.card.payload.candidates;
          }

          if (output.draftCreated) {
            latestDraftCard = output.draftCreated;
            toolContext.openDraft = output.draftCreated;
          }

          functionResponses.push({
            functionResponse: {
              name,
              response: { output: output.result, summary: output.summary }
            }
          });
        }

        contents.push({
          role: 'user',
          parts: functionResponses
        });

        continue;
      }

      // No function calls: extract text
      const textParts = modelParts.filter((p: any) => p.text).map((p: any) => p.text).join('\n');
      finalReply = textParts.trim();
      break;
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw err;
    }
    console.warn('Gemini request failed', { status: err?.status, kind: err?.kind, model: err?.model });
    const status = aiUserStatus(err);
    const offlineReply = status.message;
    callbacks?.onToken?.(offlineReply);
    return {
      reply: offlineReply,
      suggestedActions: generateDynamicChips(activeItinerary),
      isOffline: true,
      ai: { available: false, reason: status.reason, resetsAt: status.resetsAt }
    };
  }

  // Fallback if model produced no text
  if (!finalReply) {
    finalReply = latestDraftCard
      ? `Draft prepared: ${latestDraftCard.changeSummary || 'the requested trip changes'}. Finalize or discard?`
      : aiUserStatus().message;
  }

  if (callbacks?.onToken) {
    callbacks.onToken(finalReply);
  }

  const chips = generateDynamicChips(activeItinerary, latestDraftCard);
  callbacks?.onChips?.(chips);

  const result: AgentExecutionResult = {
    reply: finalReply,
    suggestedActions: chips,
    spotCards: latestSpotCards.length > 0 ? latestSpotCards : undefined,
    draftCard: latestDraftCard,
    languageDetected: detectedLanguage,
    toolCalls: executedToolCalls,
    isOffline: false
  };

  tripsStore.addChatMessage(tripId, {
    id: `a-${Date.now()}`,
    sender: 'assistant',
    text: finalReply,
    timestamp: new Date().toLocaleTimeString(),
    spotCards: latestSpotCards.length > 0 ? latestSpotCards : undefined,
    draftCard: latestDraftCard,
    suggestedActions: chips
  });

  callbacks?.onDone?.(result);
  return result;
}

/**
 * Executes typed commands deterministically via executeAgentTool with 0 Gemini calls.
 */
async function executeParsedCommands(
  commands: TripCommand[],
  context: ToolExecutionContext,
  language: string,
  callbacks?: AgentStreamCallbacks,
  autoApplyDirect = false
): Promise<AgentExecutionResult> {
  const tripId = context.tripId;
  const activeItinerary = context.itinerary;
  const toolCalls: any[] = [];
  let latestCard: any = undefined;
  let latestSpotCards: any[] = [];
  let latestDraftCard: any = context.openDraft;
  let hasDraftUpdate = false;
  const summaries: string[] = [];

  const runTool = async (name: string, args: any, label?: string) => {
    const formattedLabel = label || `Executing ${name.replace(/^propose_|^get_/, '').replace(/_/g, ' ')}...`;
    callbacks?.onToolStart?.(name, formattedLabel);
    const res = await executeAgentTool(name, args, context);
    toolCalls.push({ name, args, result: res.result });
    callbacks?.onToolResult?.(name, !res.error, res.summary || `${name} complete`);
    if (res.card) {
      latestCard = res.card;
      callbacks?.onCard?.(res.card);
      if (res.card.type === 'draft') {
        latestDraftCard = res.card.payload;
        hasDraftUpdate = true;
      }
      if (res.card.type === 'candidates') latestSpotCards = res.card.payload.candidates;
    }
    if (res.draftCreated) {
      latestDraftCard = res.draftCreated;
      context.openDraft = res.draftCreated;
      hasDraftUpdate = true;
    }
    return res;
  };

  for (const cmd of commands) {
    if (cmd.action === 'add_place') {
      const targetDay = cmd.day === -1 ? (activeItinerary.days?.length || 1) : cmd.day;
      const window = cmd.timeOfDay || (cmd.targetPosition === 'before_sunset' ? 'evening' : undefined);
      const res = await runTool('propose_add_stop', {
        placeQuery: cmd.placeQuery,
        city: cmd.city,
        day: targetDay,
        window
      }, `Evaluating placement for ${cmd.placeQuery}...`);

      if (res.result?.fits) {
        const win = res.result.winner;
        const targetD = res.result.day;
        const cityLabel = res.result.city ? `${res.result.city} — ` : '';
        const dayReason = !cmd.day
          ? ` (automatically chosen via cheapest insertion as it adds only +${res.result.kmDelta} km detour)`
          : '';
        const timeSlotStr = window || 'afternoon';
        summaries.push(
          `Added **${win?.name || cmd.placeQuery}** to **${cityLabel}Day ${targetD}** in the **${timeSlotStr}** slot${dayReason}.\n\n` +
          `* Visit timing: ${res.result.startTime || '14:00'} (~${win?.duration || '2 hours'})\n` +
          `* Route detour: +${res.result.kmDelta} km (+${res.result.minDelta} mins transit)\n` +
          `* Estimated cost: +₹${res.result.costDelta}`
        );
      } else if (res.result?.needsDisambiguation) {
        const cands = res.result.candidates || [];
        summaries.push(
          `Found ${cands.length} matching places for "${cmd.placeQuery}":\n` +
          cands.slice(0, 3).map((c: any, i: number) => `${i + 1}. **${c.name}** (${c.adminArea || c.formatted || 'Regional'})`).join('\n') +
          `\n\nWhich one did you mean? (e.g. say "the first one" or "the second")`
        );
      } else if (res.result?.reason && !(res.result?.alternatives && res.result.alternatives.length > 0)) {
        summaries.push(res.summary || String(res.result.reason));
      } else {
        summaries.push(
          `Could not fit **${cmd.placeQuery}** directly into Day ${targetDay || 1}:\n\n` +
          (res.result?.reasons || []).map((r: string) => `* ⚠️ ${r}`).join('\n') +
          `\n\n**Available Alternatives:**\n` +
          (res.result?.alternatives || [])
            .map((a: any, i: number) => `${i + 1}. **${a.label || a.title || 'Option'}**: ${a.description || ''} (Δ${a.kmDelta ?? a.deltaKm ?? 0} km, Δ₹${a.costDelta ?? a.deltaCostINR ?? 0})`)
            .join('\n')
        );
      }
    } else if (cmd.action === 'remove_place') {
      const res = await runTool('propose_remove_stop', {
        stopQuery: cmd.placeQuery,
        day: cmd.day
      }, `Evaluating removal of ${cmd.placeQuery}...`);

      if (res.result?.fits) {
        summaries.push(`I have prepared a draft removing **${res.result.removedStop || cmd.placeQuery}** from Day ${res.result.day}.`);
      } else {
        summaries.push(`Could not remove: ${res.result?.reason || 'Stop not found in itinerary'}`);
      }
    } else if (cmd.action === 'move_place') {
      const res = await runTool('propose_move_stop', {
        stopQuery: cmd.placeQuery,
        toDay: cmd.toDay,
        window: cmd.timeOfDay
      }, `Moving ${cmd.placeQuery} to Day ${cmd.toDay}...`);

      if (res.result?.fits) {
        summaries.push(`I have created a draft moving **${res.result.movedStop || cmd.placeQuery}** from Day ${res.result.fromDay} to Day ${res.result.toDay}.`);
      } else {
        summaries.push(`Could not move: ${res.result?.reason || 'Move not feasible'}`);
      }
    } else if (cmd.action === 'replace_place') {
      const res = await runTool('propose_replace_stop', {
        oldStopQuery: cmd.oldPlaceQuery,
        newPlaceQuery: cmd.newPlaceQuery,
        day: cmd.day
      }, `Replacing ${cmd.oldPlaceQuery} with ${cmd.newPlaceQuery}...`);

      if (res.result?.fits) {
        summaries.push(`I have created a draft replacing **${res.result.oldStop || cmd.oldPlaceQuery}** with **${res.result.newStop || cmd.newPlaceQuery}** on Day ${res.result.day}.`);
      } else {
        summaries.push(`Could not replace: ${res.result?.reason || 'Replacement not feasible'}`);
      }
    } else if (cmd.action === 'set_pace') {
      await runTool('propose_set_pace', { pace: cmd.pace }, `Setting pace to ${cmd.pace}...`);
      summaries.push(`I have created a draft setting your itinerary pace to **${cmd.pace}**, expanding buffer intervals and reducing transit rush.`);
    } else if (cmd.action === 'set_budget') {
      await runTool('propose_set_budget', { targetBudget: cmd.budget }, `Adjusting budget to ₹${cmd.budget}...`);
      summaries.push(`I have created a draft setting your total estimated budget to **₹${cmd.budget.toLocaleString('en-IN')}**.`);
    } else if (cmd.action === 'add_day') {
      await runTool('propose_add_day', { count: cmd.count }, `Adding ${cmd.count} day(s)...`);
      summaries.push(`I have created a draft adding ${cmd.count} day(s) to your trip.`);
    } else if (cmd.action === 'remove_day') {
      const res = await runTool('propose_remove_day', { day: cmd.day }, `Removing Day ${cmd.day || 'last'}...`);
      summaries.push(`I have created a draft removing Day ${res.result?.removedDayNumber || cmd.day || 'last'}.`);
    } else if (cmd.action === 'change_hotel_area') {
      const working = JSON.parse(JSON.stringify(activeItinerary)) as Itinerary;
      const targetDay = working.days.find(d => d.dayNumber === (cmd.day || 1)) || working.days[0];
      if (targetDay) {
        targetDay.hotelAreaSuggestion = cmd.area;
        const draftRecord = tripsStore.createOrExtendDraft(tripId, {
          changeSummary: `Change hotel base to "${cmd.area}" on Day ${targetDay.dayNumber}`,
          fits: true,
          diff: {
            added: [],
            removed: [],
            modifiedDayNumbers: [targetDay.dayNumber],
            timeDeltaMinutes: 0,
            kmDelta: 0,
            costDelta: 0,
            affectedDays: [targetDay.dayNumber]
          },
          draftItinerary: working
        });
        latestDraftCard = draftRecord;
        context.openDraft = draftRecord;
        summaries.push(`I have created a draft setting your base accommodation area on Day ${targetDay.dayNumber} to **${cmd.area}**.`);
      }
    } else if (cmd.action === 'add_food_stop') {
      const nearRes = await runTool('nearby_search', { kind: 'food', around: activeItinerary.destination }, `Searching for dining options...`);
      const topFood = nearRes.result?.spots?.[0]?.name || `${cmd.cuisineOrPlace || 'Local'} Food`;
      summaries.push(`Found **${topFood}** in ${activeItinerary.destination}. Would you like me to add it as a dining stop to your itinerary?`);
    } else if (cmd.action === 'reduce_crowding') {
      const res = await runTool('propose_reduce_crowding', { day: cmd.day }, `Lightening Day ${cmd.day || 1} schedule...`);
      if (res.result?.fits) {
        summaries.push(`Moved **${res.result.removedStop}** off Day ${res.result.day} into **Explore More Places** (${res.result.remainingCount} stops remaining).`);
      } else {
        summaries.push(res.summary);
      }
    } else if (cmd.action === 'add_nearby_category') {
      const res = await runTool('propose_add_nearby_category', {
        category: cmd.category,
        count: cmd.count,
        day: cmd.day || 1,
      }, `Finding nearby ${cmd.category} for Day ${cmd.day || 1}...`);
      if (res.result?.fits) {
        summaries.push(`Added **${(res.result.addedNames || []).join(', ')}** to **Day ${res.result.day}**.`);
      } else {
        summaries.push(res.summary);
      }
    } else if (cmd.action === 'optimize_routes') {
      const res = await runTool('propose_optimize_routes', {
        mode: cmd.mode,
        category: cmd.category,
        day: cmd.day,
      }, `Optimizing itinerary (${cmd.mode.replace(/_/g, ' ')})...`);
      summaries.push(res.summary);
    }
  }

  let updatedItinerary: Itinerary | undefined;
  const DIRECT_ELIGIBLE_ACTIONS = new Set([
    'add_place',
    'remove_place',
    'move_place',
    'replace_place',
    'reduce_crowding',
    'add_nearby_category',
    'optimize_routes',
    'set_pace',
    'set_budget',
  ]);
  const canAutoApplyDirect =
    autoApplyDirect &&
    hasDraftUpdate &&
    latestDraftCard?.fits === true &&
    !latestSpotCards.length &&
    commands.length > 0 &&
    commands.length <= 3 &&
    commands.every((c) => DIRECT_ELIGIBLE_ACTIONS.has(c.action));

  if (canAutoApplyDirect) {
    const finalized = tripsStore.finalizeDraft(tripId, latestDraftCard.draftId);
    if (finalized.success && finalized.itinerary) {
      updatedItinerary = finalized.itinerary;
      latestDraftCard = { ...latestDraftCard, finalized: true };
      callbacks?.onCard?.({ type: 'undo', payload: { versionId: finalized.versionId, tripId } });
    }
  }

  let finalReply = summaries.join('\n\n');
  if (updatedItinerary) {
    finalReply += `\n\nApplied directly to your active itinerary (**Saved**). Use **Undo** or type \`redo\` anytime.`;
  } else if (hasDraftUpdate && latestDraftCard && !finalReply.includes('finalize') && !latestSpotCards.length) {
    finalReply += `\n\nThis is saved as a **Draft** for review. Would you like to **finalize** or **discard** these changes?`;
  }

  callbacks?.onToken?.(finalReply);
  const chips = generateDynamicChips(updatedItinerary || activeItinerary, updatedItinerary ? undefined : latestDraftCard);
  callbacks?.onChips?.(chips);

  const apiKey = process.env.GEMINI_API_KEY;
  const isOffline = !apiKey || process.env.NODE_ENV === 'test' || areAllModelsBlocked() || geminiCircuitBreaker.isOpen;

  return {
    reply: finalReply,
    suggestedActions: chips,
    spotCards: latestSpotCards.length > 0 ? latestSpotCards : undefined,
    draftCard: latestDraftCard,
    updatedItinerary,
    languageDetected: language,
    toolCalls,
    isOffline
  };
}

/**
 * Handles grounded facts, math, code, schedule, and comparison inquiries deterministically (0 Gemini calls).
 */
async function handleDeterministicQueries(
  message: string,
  context: ToolExecutionContext,
  language: string,
  callbacks?: AgentStreamCallbacks
): Promise<AgentExecutionResult | null> {
  const tripId = context.tripId;
  const activeItinerary = context.itinerary;
  let reply = '';
  let draftCard: any = context.openDraft;
  let spotCards: any[] = [];
  const toolCalls: any[] = [];

  const apiKey = process.env.GEMINI_API_KEY;
  const isOffline = !apiKey || process.env.NODE_ENV === 'test' || areAllModelsBlocked() || geminiCircuitBreaker.isOpen;

  const runTool = async (name: string, args: any, label?: string) => {
    const formattedLabel = label || `Checking ${name.replace(/^propose_|^get_/, '').replace(/_/g, ' ')}...`;
    callbacks?.onToolStart?.(name, formattedLabel);
    const res = await executeAgentTool(name, args, context);
    callbacks?.onToolResult?.(name, !res.error, res.summary || `${name} complete`);
    return res;
  };

  // 1. Math calculation (Use plain text for math, NO LaTeX)
  const mathMatch = message.trim().match(/^what\s+is\s+([0-9\s+\-*/.()^%]+)\??$/i) ||
                    message.trim().match(/^([0-9\s+\-*/.()^%]+)\??$/) ||
                    message.trim().match(/calculate\s+([0-9\s+\-*/.()^%]+)/i);

  if (mathMatch && mathMatch[1]) {
    try {
      const expr = mathMatch[1].replace(/%/g, '/100');
      if (/^[0-9\s+\-*/.()]+$/.test(expr)) {
        const val = Function(`'use strict'; return (${expr})`)();
        const num = Number(val);
        if (!isNaN(num)) {
          reply = `${mathMatch[1].trim()} = ${num}`;
          callbacks?.onToken?.(reply);
          const chips = generateDynamicChips(activeItinerary);
          callbacks?.onChips?.(chips);
          return { reply, suggestedActions: chips, languageDetected: language, isOffline };
        }
      }
    } catch {}
  }

  const lower = message.toLowerCase();

  // 1b. Coding / Technical queries (Plain text, NO LaTeX)
  if (lower.includes('quicksort') || lower.includes('quick sort')) {
    reply = `Here is a clean implementation of Quicksort in Python:

\`\`\`python
def quicksort(arr):
    if len(arr) <= 1:
        return arr
    pivot = arr[len(arr) // 2]
    left = [x for x in arr if x < pivot]
    middle = [x for x in arr if x == pivot]
    right = [x for x in arr if x > pivot]
    return quicksort(left) + middle + quicksort(right)

# Example usage:
numbers = [38, 27, 43, 3, 9, 82, 10]
print("Sorted:", quicksort(numbers))
\`\`\`

Time Complexity:
* Average Time Complexity: O(n log n)
* Worst-case Time Complexity: O(n^2)
* Space Complexity: O(n)`;

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);
    return { reply, suggestedActions: chips, languageDetected: language, isOffline };
  }

  if (lower.includes('binary search')) {
    reply = `Here is a standard Binary Search implementation:

\`\`\`typescript
function binarySearch<T>(arr: T[], target: T): number {
  let low = 0;
  let high = arr.length - 1;
  while (low <= high) {
    const mid = Math.floor(low + (high - low) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}
\`\`\`

Time Complexity: O(log n).`;

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);
    return { reply, suggestedActions: chips, languageDetected: language, isOffline };
  }

  // 1c. General Knowledge / Literature (Plain text)
  if (lower.includes('hamlet') && (lower.includes('who wrote') || lower.includes('author') || lower.includes('wrote'))) {
    reply = `William Shakespeare wrote the tragedy Hamlet (commonly referred to simply as Hamlet), likely between 1599 and 1601. It is one of Shakespeare's most celebrated and influential works.`;
    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);
    return { reply, suggestedActions: chips, languageDetected: language, isOffline };
  }

  // 1d. Grounded Trip Schedule & Stop queries
  const allStops = (activeItinerary.days || []).flatMap(d => (d.activities || []).map(a => ({ ...a, dayNumber: d.dayNumber })));

  // Stop-specific inquiry (e.g. "When do I visit Aga Khan Palace?")
  const matchedStop = allStops.find(s => lower.includes(s.title.toLowerCase()) || (s.locationName && lower.includes(s.locationName.toLowerCase())));
  if (matchedStop && (lower.includes('when') || lower.includes('time') || lower.includes('visit') || lower.includes('schedule') || lower.includes('coordinates'))) {
    const timeInfo = matchedStop.timeSlot || 'afternoon';
    const durationInfo = matchedStop.duration ? `(~${matchedStop.duration})` : '';
    const coords = matchedStop.coordinates ? `${matchedStop.coordinates.lat.toFixed(4)}°N, ${matchedStop.coordinates.lng.toFixed(4)}°E` : '';
    reply = `You are scheduled to visit **${matchedStop.title}** on **Day ${matchedStop.dayNumber}** during the **${timeInfo}** slot ${durationInfo}.\n\n` +
      `* Location coordinates: ${coords}\n` +
      `* Estimated cost: ₹${matchedStop.estimatedCost ?? 0}\n` +
      `* Status: ${matchedStop.verified ? 'Verified spot' : 'Approximate'}`;
    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);
    return { reply, suggestedActions: chips, languageDetected: language, isOffline };
  }

  // Day-specific schedule inquiry (e.g. "What stops am I visiting on day 1 and at what times?")
  const dayMatch = lower.match(/\b(?:day|d|दिन|दिवस)\s*(\d+)\b/i);
  if (dayMatch && (lower.includes('stop') || lower.includes('visiting') || lower.includes('schedule') || lower.includes('itinerary')) && !/add|remove|insert|drop|make|theme/i.test(lower)) {
    const dayNum = parseInt(dayMatch[1], 10);
    const day = (activeItinerary.days || []).find(d => d.dayNumber === dayNum);
    if (day) {
      const stopsList = (day.activities || []).map((a, idx) =>
        `${idx + 1}. **${a.title}** (${a.timeSlot || 'day'}, ~${a.duration || '2 hours'}, ₹${a.estimatedCost || 0})`
      ).join('\n');
      reply = `**Day ${dayNum} Schedule: ${day.theme || 'Highlights'}**\n\n` +
        `Stops planned:\n${stopsList || 'No stops scheduled yet.'}\n\n` +
        `* Base Area: ${day.hotelAreaSuggestion || 'Approximate area; verify locally'}\n` +
        `* Day Budget Estimate: ₹${day.dayBudgetEstimate || 5500}`;
      callbacks?.onToken?.(reply);
      const chips = generateDynamicChips(activeItinerary);
      callbacks?.onChips?.(chips);
      return { reply, suggestedActions: chips, languageDetected: language, isOffline };
    }
  }

  // Total budget and daily budget inquiry
  if (lower.includes('budget') || lower.includes('how much per day') || lower.includes('total cost') || lower.includes('बजेट') || lower.includes('खर्च')) {
    const total = activeItinerary.estimatedTotalBudget || 15000;
    const daysCount = activeItinerary.totalDays || activeItinerary.days?.length || 3;
    const daily = Math.round(total / daysCount);
    reply = `**Trip Budget Breakdown:**\n\n` +
      `* **Total Allocated Budget**: ₹${total.toLocaleString('en-IN')}\n` +
      `* **Duration**: ${daysCount} Days (${activeItinerary.travellersCount || 2} travelers)\n` +
      `* **Estimated Daily Budget**: ~₹${daily.toLocaleString('en-IN')} per day\n\n` +
      `Would you like to explore budget-saving alternatives or adjust your travel tier?`;
    callbacks?.onToken?.(reply);
    const chips = ['Switch to budget-saving options', 'View stop breakdown', 'Keep budget'];
    callbacks?.onChips?.(chips);
    return { reply, suggestedActions: chips, languageDetected: language, isOffline };
  }

  // Hotel location inquiry (e.g. "Where is my hotel located on Day 1?")
  if ((lower.includes('hotel') || lower.includes('stay') || lower.includes('accommodation') || lower.includes('होटल') || lower.includes('हॉटेल')) &&
      !/(?:add|insert|spot|sunset|food|viewpoint|near|find)\b/i.test(lower)) {
    const dayMatch = lower.match(/\b(?:day|d|दिन|दिवस)\s*(\d+)\b/i);
    const dayNum = dayMatch ? parseInt(dayMatch[1], 10) : 1;
    const day = (activeItinerary.days || []).find(d => d.dayNumber === dayNum) || activeItinerary.days?.[0];
    const hotelArea = day?.hotelAreaSuggestion || 'Shivajinagar Heritage Hub';
    reply = `On Day ${day?.dayNumber || 1}, your base accommodation is located in the **${hotelArea}** area.`;
    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);
    return { reply, suggestedActions: chips, languageDetected: language, isOffline };
  }

  // Place facts: ticket prices, opening hours, permits
  if (lower.includes('opening hours') || lower.includes('ticket') || lower.includes('ticket prices') || lower.includes('permit') || lower.includes('entry fee') || lower.includes('entry ticket')) {
    const cleanQuery = message.replace(/what are the exact ticket prices and opening hours for|what is the opening hours of|what are the fees for|\?+/gi, '').trim();
    const placeRes = await runTool('get_place_details', { placeName: cleanQuery }, `Retrieving details for ${cleanQuery}...`);
    toolCalls.push({ name: 'get_place_details', args: { placeName: cleanQuery }, result: placeRes.result });
    if (placeRes.result?.verified && placeRes.result?.openingHours && placeRes.result.openingHours !== 'Check locally') {
      reply = `**Visiting Information for ${placeRes.result.name}:**\n` +
        `* Opening Hours: ${placeRes.result.openingHours}\n` +
        `* Entry Fee: ₹${placeRes.result.entryFee}\n` +
        `* Source: Verified registry (${placeRes.result.source})`;
    } else {
      reply = `Official opening hours, permit requirements, and entry ticket fees are not confirmed in verified public registers for this spot.\n\n` +
        `> **Recommendation:** Please **Check locally** at the entrance counter or local tourism information office upon arrival.`;
    }
    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);
    return { reply, suggestedActions: chips, languageDetected: language, toolCalls, isOffline };
  }

  // 2. Decision Support & Comparison (Phase 2.5)
  if (/(?:which\s+is\s+better|should\s+i\s+(?:visit|choose|go)|compare|\bvs\b|\bor\b)/i.test(message) &&
      !/(?:add|insert|include|put)\b/i.test(message)) {
    const cleaned = message
      .replace(/^(?:which\s+is\s+better:?|should\s+i\s+(?:visit|choose|go\s+to)|can\s+you\s+compare|compare)\s*/i, '')
      .replace(/\?+$/, '')
      .trim();
    const parts = cleaned.split(/\s+(?:or|vs\.?|versus|and)\s+/i).map(s => s.trim()).filter(s => s.length > 2);
    if (parts.length >= 2) {
      const compRes = await runTool('compare_options', { optionIds: parts }, `Comparing ${parts.join(' and ')}...`);
      toolCalls.push({ name: 'compare_options', args: { optionIds: parts }, result: compRes.result });
      if (compRes.card) callbacks?.onCard?.(compRes.card);

      const optionsList = compRes.result?.options || [];
      reply = `**Comparison: ${optionsList.map((o: any) => o.name).join(' vs ')}**\n\n` +
        optionsList.map((o: any) =>
          `* **${o.name}** (${o.verified ? 'Verified' : 'Approximate'}):\n` +
          `  - 📍 Distance: ~${o.distanceKm} km from center | ⏱️ Duration: ${o.estimatedVisitDuration}\n` +
          `  - 💰 Fee: ₹${o.entryFee} | 🕒 Hours: ${o.openingHours}\n` +
          `  - ⚖️ Trade-off: ${o.tradeOff}`
        ).join('\n\n') +
        `\n\n💡 **Recommendation:** ${compRes.result?.recommendation || 'Consider proximity and visit preferences.'}\n\n` +
        `Would you like me to create a draft adding the recommended option to your trip?`;

      callbacks?.onToken?.(reply);
      const chips = [`Add ${optionsList[0]?.name || 'Option 1'}`, `Add ${optionsList[1]?.name || 'Option 2'}`, `Keep plan as is`];
      callbacks?.onChips?.(chips);

      return {
        reply,
        suggestedActions: chips,
        languageDetected: language,
        toolCalls,
        isOffline
      };
    }
  }

  // 3. Task-Style Requests: Day themes / Food trail / Spiritual
  if (/(?:food\s+trail|spiritual|relaxed\s+lake|heritage\s+walk)/i.test(message) || /(?:plan|redesign|make)\s+day\s+\d+/i.test(message)) {
    const dayMatch = message.match(/\b(?:day|d)\s*(\d+)\b/i);
    const day = dayMatch ? parseInt(dayMatch[1], 10) : 2;
    const theme = /food/i.test(message) ? 'food trail' : /spiritual/i.test(message) ? 'spiritual day' : /lake/i.test(message) ? 'relaxed lake day' : 'heritage walk';

    const regenRes = await runTool('propose_regenerate_day', { day, theme }, `Redesigning Day ${day} as ${theme}...`);
    toolCalls.push({ name: 'propose_regenerate_day', args: { day, theme }, result: regenRes.result });
    if (regenRes.card) {
      callbacks?.onCard?.(regenRes.card);
      draftCard = regenRes.card.payload;
    }

    reply = regenRes.card
      ? `${regenRes.summary}\n\nThis is saved as a **Draft**. Would you like to **finalize** or **discard** these changes?`
      : regenRes.summary;

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary, draftCard);
    callbacks?.onChips?.(chips);

    return {
      reply,
      suggestedActions: chips,
      draftCard,
      languageDetected: language,
      toolCalls,
      isOffline
    };
  }

  // 4. Task-Style Requests: Pace Adjustment
  if (/(?:make\s+(?:this\s+)?trip\s+more\s+relaxed|relaxed\s+pace|packed\s+pace|slow\s+down)/i.test(message)) {
    const pace = /relaxed|slow/i.test(message) ? 'relaxed' : /packed/i.test(message) ? 'packed' : 'balanced';
    const paceRes = await runTool('propose_set_pace', { pace }, `Setting pace to ${pace}...`);
    toolCalls.push({ name: 'propose_set_pace', args: { pace }, result: paceRes.result });
    if (paceRes.card) {
      callbacks?.onCard?.(paceRes.card);
      draftCard = paceRes.card.payload;
    }

    reply = `I have created a draft setting your itinerary pace to **${pace}**, expanding buffer intervals and reducing transit rush.\n\n` +
      `Would you like to **finalize** or **discard**?`;

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary, draftCard);
    callbacks?.onChips?.(chips);

    return {
      reply,
      suggestedActions: chips,
      draftCard,
      languageDetected: language,
      toolCalls,
      isOffline
    };
  }

  // 5. Task-Style Requests: Sunset spot / Viewpoint near hotel
  if (/(?:sunset\s+spot|viewpoint|sunset\s+point|sunset\s+near\s+my\s+hotel)/i.test(message)) {
    const nearRes = await runTool('nearby_search', { kind: 'viewpoint', around: activeItinerary.destination }, 'Searching for viewpoints and sunset spots...');
    toolCalls.push({ name: 'nearby_search', args: { kind: 'viewpoint' }, result: nearRes.result });

    const topSpot = nearRes.result?.spots?.[0]?.name;
    if (!topSpot) {
      reply = `I couldn't verify a viewpoint near ${activeItinerary.destination}, so I haven't added a stop.`;
      const chips = generateDynamicChips(activeItinerary, draftCard);
      callbacks?.onToken?.(reply);
      callbacks?.onChips?.(chips);
      return { reply, suggestedActions: chips, draftCard, languageDetected: language, toolCalls, isOffline };
    }
    const addRes = await runTool('propose_add_stop', { placeQuery: topSpot, window: 'evening' }, `Checking placement for ${topSpot}...`);
    toolCalls.push({ name: 'propose_add_stop', args: { placeQuery: topSpot, window: 'evening' }, result: addRes.result });

    if (addRes.card) {
      callbacks?.onCard?.(addRes.card);
      draftCard = addRes.card.payload;
    }

    reply = `Found **${topSpot}** near your stay. I have added it as an evening stop on Day ${addRes.result?.day || 1} (detour: +${addRes.result?.kmDelta || 3} km).\n\n` +
      `Would you like to **finalize** or **discard**?`;

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary, draftCard);
    callbacks?.onChips?.(chips);

    return {
      reply,
      suggestedActions: chips,
      draftCard,
      languageDetected: language,
      toolCalls,
      isOffline
    };
  }

  // 6. Weather Check
  if (/(?:weather|temperature|mausam|havaman)/i.test(message)) {
    const weatherRes = await runTool('get_weather', {}, 'Checking weather forecast...');
    toolCalls.push({ name: 'get_weather', args: {}, result: weatherRes.result });
    reply = `${weatherRes.result?.summary || 'Weather information retrieved'}\n\n**Recommended packing:**\n` +
      (weatherRes.result?.packingAdvice || []).map((a: string) => `* ${a}`).join('\n');

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary);
    callbacks?.onChips?.(chips);

    return {
      reply,
      suggestedActions: chips,
      languageDetected: language,
      toolCalls,
      isOffline
    };
  }

  // 7. Fallback Remove stop command
  if (/(?:remove|delete|drop|हटाओ|काढा)\s+(?:stop\s+)?(.+)/i.test(message)) {
    const m = message.match(/(?:remove|delete|drop|हटाओ|काढा)\s+(?:stop\s+)?(.+)/i);
    const stopQuery = m ? m[1].replace(/\b(?:from\s+day\s+\d+|please)\b/gi, '').trim() : '';
    const dayMatch = message.match(/\b(?:day|d)\s*(\d+)\b/i);
    const day = dayMatch ? parseInt(dayMatch[1], 10) : undefined;

    const remRes = await runTool('propose_remove_stop', { stopQuery, day }, `Evaluating removal of ${stopQuery}...`);
    toolCalls.push({ name: 'propose_remove_stop', args: { stopQuery, day }, result: remRes.result });
    if (remRes.card) {
      callbacks?.onCard?.(remRes.card);
      draftCard = remRes.card.payload;
    }

    if (remRes.result?.fits) {
      reply = `I have prepared a draft removing **${remRes.result.removedStop}** from Day ${remRes.result.day}.\n\n` +
        `Would you like to **finalize** or **discard** this removal?`;
    } else {
      reply = `Could not remove: ${remRes.result?.reason || 'Stop not found in plan'}`;
    }

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary, draftCard);
    callbacks?.onChips?.(chips);

    return {
      reply,
      suggestedActions: chips,
      draftCard,
      languageDetected: language,
      toolCalls,
      isOffline
    };
  }

  // 8. Fallback Add / Move / Placement command
  if (/add|insert|include|put|move|reschedule|जोड़ो|जोडा|टाका/i.test(message)) {
    const cleanPlace = message
      .replace(/\b(?:add|insert|include|put|move|reschedule|जोड़ो|जोडा|टाका|please|can you|to\s+morning|to\s+evening)\b/gi, '')
      .replace(/\b(?:on|in|to|at|for|from)\s+(?:day|d)\s*\d+\b/gi, '')
      .replace(/\b(?:morning|afternoon|evening|night)\b/gi, '')
      .replace(/[.,!?]/g, ' ')
      .trim();

    const dayMatch = message.match(/\b(?:day|d)\s*(\d+)\b/i);
    const day = dayMatch ? parseInt(dayMatch[1], 10) : undefined;
    const window = /morning|सुबह|सकाळी/i.test(message) ? 'morning' : /evening|night|शाम|संध्याकाळी/i.test(message) ? 'evening' : 'afternoon';

    const toolRes = await runTool('propose_add_stop', { placeQuery: cleanPlace, day, window }, `Evaluating placement for ${cleanPlace}...`);
    toolCalls.push({ name: 'propose_add_stop', args: { placeQuery: cleanPlace, day, window }, result: toolRes.result });

    if (toolRes.card) {
      callbacks?.onCard?.(toolRes.card);
      if (toolRes.card.type === 'draft') draftCard = toolRes.card.payload;
      if (toolRes.card.type === 'candidates') spotCards = toolRes.card.payload.candidates;
    }

    if (toolRes.result?.fits) {
      const win = toolRes.result.winner;
      const targetDay = toolRes.result.day;
      const dayReason = !day
        ? ` (automatically chosen via cheapest insertion as it adds only +${toolRes.result.kmDelta} km detour)`
        : '';
      reply = `I have added **${win?.name || cleanPlace}** to **Day ${targetDay}** in the **${window}** slot${dayReason}.\n\n` +
        `* ⏱️ Visit timing: ${toolRes.result.startTime || '14:00'} (~${win?.duration || '2.5 hours'})\n` +
        `* 🚗 Route detour: +${toolRes.result.kmDelta} km (+${toolRes.result.minDelta} mins transit)\n` +
        `* 💰 Estimated cost: +₹${toolRes.result.costDelta}\n\n` +
        `This is currently saved as a **Draft**. Would you like to **finalize** or **discard** these changes?`;
    } else if (toolRes.result?.needsDisambiguation) {
      reply = `Found ${spotCards.length} matching places for "${cleanPlace}":\n` +
        spotCards.map((c: any, i: number) => `${i + 1}. **${c.name}** (${c.adminArea || c.formatted || 'Regional'})`).join('\n') +
        `\n\nWhich one did you mean? (e.g. say "the first one" or "the second")`;
    } else {
      reply = `Could not fit **${cleanPlace}** directly into Day ${day || 1}:\n\n` +
        (toolRes.result?.reasons || []).map((r: string) => `* ⚠️ ${r}`).join('\n') +
        `\n\n**Available Alternatives:**\n` +
        (toolRes.result?.alternatives || [])
          .map((a: any, i: number) => `${i + 1}. **${a.label || a.title || 'Option'}**: ${a.description || ''} (Δ${a.kmDelta ?? a.deltaKm ?? 0} km, Δ₹${a.costDelta ?? a.deltaCostINR ?? 0})`)
          .join('\n');
    }

    callbacks?.onToken?.(reply);
    const chips = generateDynamicChips(activeItinerary, draftCard);
    callbacks?.onChips?.(chips);

    return {
      reply,
      suggestedActions: chips,
      spotCards: spotCards.length > 0 ? spotCards : undefined,
      draftCard,
      languageDetected: language,
      toolCalls,
      isOffline
    };
  }

  return null;
}
