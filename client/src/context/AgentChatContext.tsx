import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useTrips } from './TripContext.js';
import { 
  chatWithTravelAssistantStream, 
  finalizeDraft as apiFinalizeDraft, 
  discardDraft as apiDiscardDraft, 
  fetchChatHistory, 
  undoItinerary,
  redoItinerary as apiRedoItinerary
} from '../lib/api.js';
import { aiStatusMessage } from '../lib/aiStatus.js';
import { ChatMessage, PlaceItem, ChatCard, Itinerary } from '../types/index.js';

interface UndoToastState {
  show: boolean;
  message: string;
  version?: number;
}

interface AgentChatContextType {
  messages: ChatMessage[];
  isLoading: boolean;
  liveStatus: string | null;
  dynamicChips: string[];
  activeDraft: any | null;
  highlightedStopIds: string[];
  undoToast: UndoToastState | null;
  activeDestination: string;
  sendMessage: (text: string) => Promise<void>;
  stopStreaming: () => void;
  finalizeDraft: (draftId?: string, msgId?: string) => Promise<void>;
  discardDraft: (draftId?: string, msgId?: string) => Promise<void>;
  tryAnother: (draftId?: string) => Promise<void>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  canRedo: boolean;
  addSpotToPlan: (spot: PlaceItem) => Promise<void>;
  selectCandidate: (candidate: PlaceItem) => Promise<void>;
  selectOption: (option: string) => Promise<void>;
  dismissUndoToast: () => void;
  clearMessages: () => void;
}

const AgentChatContext = createContext<AgentChatContextType | undefined>(undefined);

export const AgentChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentItinerary, setCurrentItinerary, saveItinerary, currentThreePlans } = useTrips();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [dynamicChips, setDynamicChips] = useState<string[]>([]);
  const [activeDraft, setActiveDraft] = useState<any | null>(null);
  const [highlightedStopIds, setHighlightedStopIds] = useState<string[]>([]);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const [canRedo, setCanRedo] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeDestination = currentItinerary?.destination || 'India';
  const tripId = currentItinerary?.id || 'trip-default';

  // Load chat history from server when trip changes
  useEffect(() => {
    let isCancelled = false;
    setDynamicChips([]);
    if (currentItinerary?.id) {
      fetchChatHistory(tripId).then(res => {
        if (isCancelled) return;
        if (res.history && res.history.length > 0) {
          const loaded: ChatMessage[] = res.history.map((h: any) => ({
            id: h.id,
            sender: h.sender,
            text: h.text,
            timestamp: h.timestamp,
            spotCards: h.spotCards,
            draftCard: h.draftCard,
            cards: h.cards,
            suggestedActions: h.suggestedActions,
            isOffline: h.isOffline
          }));
          setMessages(loaded);

          // Find any pending draft from history
          const lastWithDraft = [...loaded].reverse().find(m => m.draftCard && !m.draftCard.finalized && !m.draftCard.discarded);
          if (lastWithDraft?.draftCard) {
            setActiveDraft(lastWithDraft.draftCard);
          }
        } else setMessages([]);
      }).catch(() => {
        if (!isCancelled) setMessages([]);
      });
    } else {
      setMessages([]);
      setActiveDraft(null);
    }
    return () => {
      isCancelled = true;
    };
  }, [tripId, currentItinerary?.id]);

  const dismissUndoToast = useCallback(() => {
    setUndoToast(null);
    if (undoToastTimeoutRef.current) {
      clearTimeout(undoToastTimeoutRef.current);
      undoToastTimeoutRef.current = null;
    }
  }, []);

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setLiveStatus(null);
  }, []);

  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const assistantMsgId = `assistant-${Date.now()}`;
    const initialAssistantMsg: ChatMessage = {
      id: assistantMsgId,
      sender: 'assistant',
      text: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      spotCards: [],
      cards: []
    };

    setMessages(prev => [...prev, userMsg, initialAssistantMsg]);
    setIsLoading(true);
    setLiveStatus('Thinking...');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const scheduledLower = new Set(
        (currentItinerary?.days || []).flatMap((d) => d.activities.map((a) => a.title.toLowerCase().trim()))
      );
      const selectedAttractions = (currentItinerary?.days || [])
        .flatMap((d) => d.activities.filter((a) => a.isUserSelected).map((a) => a.title));
      const unscheduledSpots = (currentThreePlans?.discoveredPois || currentItinerary?.suggestedExtras || [])
        .filter((p: any) => !scheduledLower.has(String(p?.name || '').toLowerCase().trim()))
        .slice(0, 25)
        .map((p: any) => String(p.name));

      await chatWithTravelAssistantStream(
        trimmed,
        {
          destination: activeDestination,
          language: localStorage.getItem('yatrio-language') || 'en',
          currentItinerary: currentItinerary || undefined,
          tripId,
          selectedAttractions,
          unscheduledSpots,
          autoApplyDirect: true,
          history: messages.slice(-10).map(m => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: m.text
          }))
        },
        (chunk) => {
          // Token delta received
          setLiveStatus(null); // Clear tool status once text generation starts
          setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, text: m.text + chunk } : m));
        },
        (data) => {
          // Stream completed
          setMessages(prev => prev.map(m => m.id === assistantMsgId ? {
            ...m,
            suggestedActions: data.suggestedActions,
            spotCards: data.spotCards,
            draftCard: data.draftCard,
            cards: data.cards,
            isOffline: data.isOffline
          } : m));

          if (data.updatedItinerary) {
            setCurrentItinerary(data.updatedItinerary);
            saveItinerary(data.updatedItinerary);
            setActiveDraft(null);
            setCanRedo(false);
            setUndoToast({
              show: true,
              message: 'Updated itinerary directly. Click Undo to revert or type redo anytime.',
            });
            if (undoToastTimeoutRef.current) clearTimeout(undoToastTimeoutRef.current);
            undoToastTimeoutRef.current = setTimeout(() => setUndoToast(null), 6000);
          } else if (data.draftCard) {
            setActiveDraft(data.draftCard);
          }
          if (data.suggestedActions && data.suggestedActions.length > 0) {
            setDynamicChips(data.suggestedActions);
          }

          setIsLoading(false);
          setLiveStatus(null);
          abortControllerRef.current = null;
        },
        controller.signal,
        // onToolStart
        (_tool, label) => {
          setLiveStatus(label || 'Searching data...');
        },
        // onToolResult
        (_tool, ok, summary) => {
          if (summary) setLiveStatus(summary);
        },
        // onCard
        (card) => {
          const cardObj: ChatCard = { type: card.type, payload: card.payload };
          setMessages(prev => prev.map(m => {
            if (m.id !== assistantMsgId) return m;
            const existingCards = m.cards || [];
            return {
              ...m,
              cards: [...existingCards, cardObj],
              draftCard: cardObj.type === 'draft' ? cardObj.payload : m.draftCard,
              spotCards: cardObj.type === 'candidates' ? cardObj.payload?.candidates : m.spotCards
            };
          }));
          if (cardObj.type === 'draft') {
            setActiveDraft(cardObj.payload);
          }
        },
        // onChips
        (chips) => {
          if (chips && chips.length > 0) {
            setDynamicChips(chips);
          }
        }
      );
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      console.warn('Agent chat request failed', { status: err?.status });
      setMessages(prev => prev.map(m => m.id === assistantMsgId ? {
        ...m,
        text: m.text || aiStatusMessage({ available: false, reason: 'overloaded' }),
        isOffline: true
      } : m));
    } finally {
      setIsLoading(false);
      setLiveStatus(null);
      abortControllerRef.current = null;
      // Ensure the assistant message has non-empty text if stream finished without emitting text
      setMessages(prev => prev.map(m => {
        if (m.id === assistantMsgId && !m.text.trim()) {
          return {
            ...m,
            text: aiStatusMessage({ available: false, reason: 'overloaded' }),
            isOffline: true
          };
        }
        return m;
      }));
    }
  }, [isLoading, activeDestination, currentItinerary, tripId, messages]);

  const finalizeDraft = useCallback(async (draftIdParam?: string, msgIdParam?: string) => {
    const targetDraftId = draftIdParam || activeDraft?.draftId;
    if (!targetDraftId || !currentItinerary) return;

    try {
      setLiveStatus('Finalizing trip changes...');
      const res = await apiFinalizeDraft(currentItinerary.id, targetDraftId);
      if (res.success && res.itinerary) {
        // Collect IDs of added/shifted stops for pulse animation
        const newStopIds: string[] = [];
        if (activeDraft?.diff?.shiftedStops) {
          activeDraft.diff.shiftedStops.forEach((s: any) => {
            if (s.stopId) newStopIds.push(s.stopId);
          });
        }
        // Also compare activities from updated itinerary vs previous
        res.itinerary.days?.forEach((day: any) => {
          day.activities?.forEach((act: any) => {
            if (act.id && (act.id.includes('act-') || act.status === 'pending')) {
              newStopIds.push(act.id);
            }
          });
        });

        setCurrentItinerary(res.itinerary);
        setActiveDraft(null);

        // Update messages state to mark draft as finalized
        setMessages(prev => prev.map(m => {
          const isTarget = msgIdParam ? m.id === msgIdParam : m.draftCard?.draftId === targetDraftId;
          if (isTarget && m.draftCard) {
            return {
              ...m,
              draftCard: { ...m.draftCard, finalized: true }
            };
          }
          return m;
        }));

        // Pulse highlight animation on updated stops for 2-3 seconds
        if (newStopIds.length > 0) {
          setHighlightedStopIds(newStopIds);
          if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
          highlightTimeoutRef.current = setTimeout(() => {
            setHighlightedStopIds([]);
          }, 3000);
        }

        // Show Undo Toast
        const newVer = res.itinerary.versionHistory?.length || 1;
        setUndoToast({
          show: true,
          message: `Saved as version ${newVer}. Say "undo" to revert.`,
          version: newVer
        });
        if (undoToastTimeoutRef.current) clearTimeout(undoToastTimeoutRef.current);
        undoToastTimeoutRef.current = setTimeout(() => {
          setUndoToast(null);
        }, 5000);
      }
    } catch (e) {
      console.warn('Finalize draft failed:', e);
    } finally {
      setLiveStatus(null);
    }
  }, [activeDraft, currentItinerary, setCurrentItinerary]);

  const discardDraft = useCallback(async (draftIdParam?: string, msgIdParam?: string) => {
    const targetDraftId = draftIdParam || activeDraft?.draftId;
    if (!targetDraftId || !currentItinerary) return;

    try {
      await apiDiscardDraft(currentItinerary.id, targetDraftId);
      setActiveDraft(null);
      setMessages(prev => prev.map(m => {
        const isTarget = msgIdParam ? m.id === msgIdParam : m.draftCard?.draftId === targetDraftId;
        if (isTarget && m.draftCard) {
          return {
            ...m,
            draftCard: { ...m.draftCard, discarded: true }
          };
        }
        return m;
      }));
    } catch (e) {
      console.warn('Discard draft failed:', e);
    }
  }, [activeDraft, currentItinerary]);

  const tryAnother = useCallback(async (draftIdParam?: string) => {
    await sendMessage('try another alternative');
  }, [sendMessage]);

  const undo = useCallback(async () => {
    if (!currentItinerary) return;
    try {
      setLiveStatus('Undoing last modification...');
      const res = await undoItinerary(currentItinerary);
      if (res.restoredItinerary) {
        setCurrentItinerary(res.restoredItinerary);
        saveItinerary(res.restoredItinerary);
        setCanRedo(true);
        setUndoToast({
          show: true,
          message: 'Reverted last modification. Click Redo to reapply.',
        });
        const undoMsg: ChatMessage = {
          id: `undo-${Date.now()}`,
          sender: 'assistant',
          text: `↩️ ${res.message || 'Restored previous itinerary version.'} Type "redo" or click Redo to reapply.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setMessages(prev => [...prev, undoMsg]);
      }
    } catch (e) {
      console.warn('Undo failed:', e);
    } finally {
      setLiveStatus(null);
    }
  }, [currentItinerary, setCurrentItinerary, saveItinerary]);

  const redo = useCallback(async () => {
    if (!currentItinerary) return;
    try {
      setLiveStatus('Reapplying modification...');
      const res = await apiRedoItinerary(currentItinerary.id);
      if (res.success && res.itinerary) {
        setCurrentItinerary(res.itinerary);
        saveItinerary(res.itinerary);
        setCanRedo(Boolean((res as any).canRedo));
        dismissUndoToast();
        setMessages(prev => [
          ...prev,
          {
            id: `redo-${Date.now()}`,
            sender: 'assistant',
            text: '↪️ Reapplied the previously undone itinerary change.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      }
    } catch (e) {
      console.warn('Redo failed:', e);
    } finally {
      setLiveStatus(null);
    }
  }, [currentItinerary, setCurrentItinerary, saveItinerary, dismissUndoToast]);

  const addSpotToPlan = useCallback(async (spot: PlaceItem) => {
    await sendMessage(`Add ${spot.name} to my trip`);
  }, [sendMessage]);

  const selectCandidate = useCallback(async (candidate: PlaceItem) => {
    await sendMessage(`Add ${candidate.name} (${candidate.address}) to my trip`);
  }, [sendMessage]);

  const selectOption = useCallback(async (option: string) => {
    await sendMessage(option);
  }, [sendMessage]);

  const clearMessages = useCallback(() => {
    stopStreaming();
    setMessages([]);
    setDynamicChips([]);
    setActiveDraft(null);
    setLiveStatus(null);
  }, [stopStreaming]);

  return (
    <AgentChatContext.Provider
      value={{
        messages,
        isLoading,
        liveStatus,
        dynamicChips,
        activeDraft,
        highlightedStopIds,
        undoToast,
        activeDestination,
        sendMessage,
        stopStreaming,
        finalizeDraft,
        discardDraft,
        tryAnother,
        undo,
        redo,
        canRedo,
        addSpotToPlan,
        selectCandidate,
        selectOption,
        dismissUndoToast,
        clearMessages
      }}
    >
      {children}
    </AgentChatContext.Provider>
  );
};

export const useAgentChat = () => {
  const context = useContext(AgentChatContext);
  if (!context) throw new Error('useAgentChat must be used within AgentChatProvider');
  return context;
};
