import React, { useState, useEffect, useRef } from 'react';
import {
  MessageCircle,
  X,
  Send,
  Sparkles,
  Bot,
  User,
  Minimize2,
  Maximize2,
  MapPin,
  Plus,
  Check,
  Square,
  RotateCcw,
  RotateCw,
  Clock,
  ShieldCheck,
  Trash2,
  CalendarDays,
  Route,
  Wallet
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { useAgentChat } from '../../context/AgentChatContext.js';
import { PlaceItem } from '../../types/index.js';

const STARTER_PROMPTS = [
  'Plan a weekend trip',
  'Find peaceful hill stations',
  'Explore Maharashtra',
  'Calculate my trip budget',
  'Find attractions near my destination',
  'Suggest a family holiday'
];

export const TravelChatbot: React.FC = () => {
  const {
    messages,
    isLoading,
    liveStatus,
    dynamicChips,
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
  } = useAgentChat();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [inputMessage, setInputMessage] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen(prev => !prev);
      }
    };
    const handleOpenChatbot = () => {
      setIsOpen(true);
      setIsMinimized(false);
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('yatrio:open-chatbot', handleOpenChatbot);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('yatrio:open-chatbot', handleOpenChatbot);
    };
  }, []);

  useEffect(() => {
    if (isOpen && !isMinimized && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized, liveStatus]);

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputMessage).trim();
    if (!text || isLoading) return;
    setInputMessage('');
    await sendMessage(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  const { pathname } = useLocation();
  const hasStickyMobileBar = pathname.startsWith('/trips/') || pathname.startsWith('/itinerary/');

  return (
    <div className={`fixed ${hasStickyMobileBar && !isOpen ? 'bottom-[74px] md:bottom-5' : 'bottom-4 sm:bottom-5'} ${!isOpen ? 'yatrio-chatbot-fab' : ''} right-4 sm:right-5 z-50 print:hidden`}>
      {/* Floating Companion Trigger (compact so it avoids blocking page buttons) */}
      {!isOpen && (
        <motion.button
          whileHover={{ y: -2, scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2 sm:gap-2.5 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] dark:from-[#143E33] dark:via-[#0D7658] dark:to-[#0E8A7C] text-white shadow-3 border border-white/25"
          aria-label="Open AI Travel Assistant"
        >
          <div className="relative flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/15">
            <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FCD34D]" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#EA9C3E] ring-2 ring-[#0C2E25]" />
          </div>
          <span className="font-bold text-sm sm:text-[15px] whitespace-nowrap">
            <span className="hidden sm:inline">Ask Yatrio AI</span>
            <span className="sm:hidden">AI</span>
          </span>
        </motion.button>
      )}

      {/* Conversational Drawer Modal */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className={`flex flex-col bg-surface rounded-3xl shadow-3 border-2 border-border overflow-hidden transition-all duration-300 ${
              isMinimized
                ? 'w-80 h-16'
                : 'w-[94vw] sm:w-[460px] h-[640px] max-h-[86vh]'
            }`}
          >
            {/* Multi-colour Gradient Header */}
            <div className="bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-[#FCD34D]" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-white flex items-center gap-2 font-ui">
                    <span>Yatrio AI Companion</span>
                    <span className="w-2 h-2 rounded-full bg-[#FCD34D] inline-block animate-pulse" />
                  </h3>
                  <p className="text-[13px] text-white/90 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#FCD34D]" />
                    <span>Context: {activeDestination}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 && !isMinimized && (
                  <button
                    type="button"
                    onClick={clearMessages}
                    className="p-2 text-white/80 hover:text-white rounded-xl hover:bg-white/15 transition-colors"
                    title="Clear conversation"
                    aria-label="Clear conversation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMinimized(!isMinimized)}
                  className="p-2 text-white/80 hover:text-white rounded-xl hover:bg-white/15 transition-colors"
                  title={isMinimized ? 'Expand chat' : 'Minimize chat'}
                >
                  {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-2 text-white/80 hover:text-white rounded-xl hover:bg-white/15 transition-colors"
                  title="Close chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body & Messages (min-h-0 fixes flex overflow clipping at top) */}
            {!isMinimized && (
              <>
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-bg">
                  {/* Friendly Greeting Card when conversation is empty */}
                  {messages.length === 0 && (
                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-2xl bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                          <Bot className="w-5 h-5" />
                        </div>
                        <div className="bg-surface border border-border rounded-2xl rounded-tl-sm p-4 shadow-1 space-y-2">
                          <p className="text-base font-bold text-text">
                            Hey traveller! Where would you love to explore next?
                          </p>
                          <p className="text-[15px] text-text-secondary leading-relaxed">
                            Ask me to plan a trip, compare stays, tune your itinerary in English, Hindi, or Marathi, or discover scenic places nearby.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5 pl-12">
                        <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">
                          Quick Starter Questions
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {STARTER_PROMPTS.map(prompt => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => handleSend(prompt)}
                              className="px-4 py-2 rounded-2xl bg-surface hover:bg-primary hover:text-on-primary text-text text-sm font-semibold border border-border transition-colors text-left shadow-1"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {messages.map(msg => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div className={`flex items-end gap-2.5 max-w-[92%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                        <div
                          className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                            msg.sender === 'user'
                              ? 'bg-[#FF914D]/20 text-[#FF914D]'
                              : 'bg-primary/15 text-primary'
                          }`}
                        >
                          {msg.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                        </div>

                        <div
                          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-1 ${
                            msg.sender === 'user'
                              ? 'bg-primary text-primary-on rounded-br-sm font-medium'
                              : 'bg-surface text-text border border-border rounded-bl-sm whitespace-pre-line'
                          }`}
                        >
                          {msg.text || (isLoading && msg.sender === 'assistant' ? 'Thinking...' : '')}
                        </div>
                      </div>

                      <span className="text-[11px] text-text-muted mt-1 px-10">
                        {msg.timestamp}
                      </span>

                      {/* Draft Card */}
                      {msg.draftCard && (
                        <div className="space-y-2.5 mt-2 w-full max-w-[95%] p-4 rounded-2xl bg-surface border border-primary/40 shadow-1">
                          <div className="flex items-center justify-between text-xs font-bold text-primary">
                            <span className="flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-[#FF914D]" />
                              <span>Customization Draft</span>
                            </span>
                            <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-primary/10 text-primary uppercase font-bold">Draft</span>
                          </div>
                          <p className="text-sm text-text font-medium">{msg.draftCard.changeSummary}</p>

                          {msg.draftCard.diff && (
                            <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary bg-surface-2 p-2.5 rounded-xl border border-border/60">
                              {msg.draftCard.diff.dayNumber && (
                                <span className="inline-flex items-center gap-1">
                                  <CalendarDays className="w-3.5 h-3.5 text-primary" />
                                  Day {msg.draftCard.diff.dayNumber}
                                </span>
                              )}
                              {msg.draftCard.diff.timeDeltaMinutes !== undefined && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-[#46A9E8]" />
                                  {msg.draftCard.diff.timeDeltaMinutes > 0 ? `+${msg.draftCard.diff.timeDeltaMinutes}` : msg.draftCard.diff.timeDeltaMinutes}m shift
                                </span>
                              )}
                              {msg.draftCard.diff.kmDelta !== undefined && (
                                <span className="inline-flex items-center gap-1">
                                  <Route className="w-3.5 h-3.5 text-[#20B8A5]" />
                                  +{msg.draftCard.diff.kmDelta} km
                                </span>
                              )}
                              {msg.draftCard.diff.costDelta !== undefined && (
                                <span className="inline-flex items-center gap-1">
                                  <Wallet className="w-3.5 h-3.5 text-[#FF914D]" />
                                  {msg.draftCard.diff.costDelta >= 0 ? `+₹${msg.draftCard.diff.costDelta}` : `-₹${Math.abs(msg.draftCard.diff.costDelta)}`}
                                </span>
                              )}
                            </div>
                          )}

                          {msg.draftCard.diff?.shiftedStops && msg.draftCard.diff.shiftedStops.length > 0 && (
                            <div className="text-xs text-text-muted pl-1">
                              <span className="font-semibold text-text">Adjusted stops: </span>
                              {msg.draftCard.diff.shiftedStops.map((s: any) => `${s.name} (${s.shiftMinutes > 0 ? '+' : ''}${s.shiftMinutes}m)`).join(', ')}
                            </div>
                          )}

                          {msg.draftCard.finalized ? (
                            <div className="text-xs font-bold text-success flex items-center gap-1.5 pt-1">
                              <Check className="w-4 h-4" /> Finalized & Saved to Plan
                            </div>
                          ) : msg.draftCard.discarded ? (
                            <div className="text-xs text-text-muted italic pt-1">Draft discarded</div>
                          ) : (
                            <div className="flex items-center gap-2 pt-1.5">
                              <button
                                onClick={() => finalizeDraft(msg.draftCard.draftId, msg.id)}
                                className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs shadow-1 flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Finalize</span>
                              </button>
                              <button
                                onClick={() => discardDraft(msg.draftCard.draftId, msg.id)}
                                className="px-3.5 py-2 rounded-xl bg-surface-2 hover:bg-border text-text text-xs border border-border"
                              >
                                Discard
                              </button>
                              <button
                                onClick={() => tryAnother(msg.draftCard.draftId)}
                                className="px-3.5 py-2 rounded-xl bg-surface-2 hover:bg-border text-primary text-xs border border-primary/30 font-semibold"
                              >
                                Try another
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Structured Cards */}
                      {msg.cards && msg.cards.length > 0 && (
                        <div className="space-y-2 mt-2 w-full max-w-[95%]">
                          {msg.cards.map((card, cIdx) => {
                            if (card.type === 'place') {
                              const p = card.payload;
                              return (
                                <div key={cIdx} className="p-3.5 rounded-2xl bg-surface border border-primary/30 shadow-1 space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <div className="flex items-center gap-1.5">
                                        <strong className="text-sm font-bold text-text">{p.name}</strong>
                                        {p.verified && (
                                          <span className="px-2 py-0.5 rounded-md bg-success/10 text-success text-[10px] font-bold border border-success/20 flex items-center gap-0.5">
                                            <ShieldCheck className="w-3 h-3" />
                                            <span>Verified</span>
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-xs text-text-muted mt-0.5">{p.address}</p>
                                    </div>
                                    <button
                                      onClick={() => addSpotToPlan(p)}
                                      className="px-3 py-1.5 rounded-xl bg-primary text-primary-on hover:bg-primary-hover font-bold text-xs shrink-0 flex items-center gap-1"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Add to Trip</span>
                                    </button>
                                  </div>
                                  {(p.openingHours || p.typicalDuration) && (
                                    <div className="flex items-center gap-3 text-xs text-text-muted pt-1.5 border-t border-border">
                                      {p.openingHours && (
                                        <span className="inline-flex items-center gap-1">
                                          <Clock className="w-3.5 h-3.5 text-primary" /> {p.openingHours}
                                        </span>
                                      )}
                                      {p.typicalDuration && <span>Est. {p.typicalDuration}</span>}
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            if (card.type === 'candidates' && card.payload?.candidates) {
                              return (
                                <div key={cIdx} className="space-y-1.5">
                                  <span className="text-xs font-bold uppercase tracking-wider text-primary block">
                                    Which place did you mean?
                                  </span>
                                  {card.payload.candidates.map((cand: PlaceItem, candIdx: number) => (
                                    <div key={candIdx} className="p-3 rounded-xl bg-surface border border-border flex items-center justify-between text-xs gap-2">
                                      <div className="overflow-hidden">
                                        <strong className="block text-text font-bold text-sm truncate">{cand.name}</strong>
                                        <span className="text-xs text-text-muted truncate block">{cand.address}</span>
                                      </div>
                                      <button
                                        onClick={() => selectCandidate(cand)}
                                        className="px-3 py-1.5 rounded-xl bg-primary text-primary-on hover:bg-primary-hover text-xs font-bold shrink-0"
                                      >
                                        Select
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              );
                            }

                            if (card.type === 'options' && card.payload?.options) {
                              return (
                                <div key={cIdx} className="p-3.5 rounded-2xl bg-surface border border-accent/40 shadow-1 space-y-2">
                                  <span className="text-xs font-bold text-text block">
                                    {card.payload.prompt || 'Suggested Alternatives:'}
                                  </span>
                                  <div className="flex flex-col gap-1.5">
                                    {card.payload.options.map((opt: any, optIdx: number) => {
                                      const optLabel = typeof opt === 'string' ? opt : opt.label || opt.title || opt.text || 'Select Option';
                                      return (
                                        <button
                                          key={optIdx}
                                          onClick={() => selectOption(optLabel)}
                                          className="text-left px-3.5 py-2 rounded-xl bg-surface-2 hover:bg-border text-text text-xs font-semibold border border-border transition-colors"
                                        >
                                          {optLabel}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            }

                            return null;
                          })}
                        </div>
                      )}

                      {/* Spot Cards */}
                      {(!msg.cards || msg.cards.length === 0) && msg.spotCards && msg.spotCards.length > 0 && (
                        <div className="space-y-2 mt-2 w-full max-w-[92%]">
                          <span className="text-xs font-bold uppercase tracking-wider text-primary block">
                            Verified Destination Spots
                          </span>
                          <div className="space-y-1.5">
                            {msg.spotCards.map(spot => (
                              <div
                                key={spot.id}
                                className="p-3 rounded-xl bg-surface border border-border shadow-1 flex items-center justify-between text-xs gap-2"
                              >
                                <div className="pr-1 overflow-hidden">
                                  <strong className="block text-text font-bold text-sm truncate">{spot.name}</strong>
                                  <span className="text-xs text-text-muted truncate block">{spot.address}</span>
                                </div>
                                <button
                                  onClick={() => addSpotToPlan(spot)}
                                  className="px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1 bg-primary text-primary-on hover:bg-primary-hover"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2 max-w-[95%]">
                          {msg.suggestedActions.map((action, idx) => (
                            <button
                              key={idx}
                              onClick={() => handleSend(action)}
                              disabled={isLoading}
                              className="text-xs px-3 py-1.5 rounded-full bg-surface-2 hover:bg-primary hover:text-on-primary text-text border border-border font-medium transition-colors text-left"
                            >
                              + {action}
                            </button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  ))}

                  {liveStatus && (
                    <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 px-4 py-2.5 rounded-2xl border border-primary/20 animate-pulse w-fit">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span className="font-semibold">{liveStatus}</span>
                    </div>
                  )}

                  {isLoading && !liveStatus && (
                    <div className="flex items-center gap-2 text-xs text-text-muted p-2">
                      <span className="w-2 h-2 rounded-full bg-primary animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-[#46A9E8] animate-bounce [animation-delay:150ms]" />
                      <span className="w-2 h-2 rounded-full bg-[#FF914D] animate-bounce [animation-delay:300ms]" />
                      <span className="font-medium ml-1">Yatrio AI is thinking...</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Undo / Redo Toast */}
                {undoToast?.show && (
                  <div className="mx-4 mb-2 p-3 rounded-xl bg-surface-2 border border-primary/40 shadow-2 flex items-center justify-between text-xs shrink-0">
                    <span className="text-text font-medium">{undoToast.message}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={undo}
                        className="px-3 py-1.5 rounded-lg bg-primary text-primary-on font-bold text-xs flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Undo</span>
                      </button>
                      {canRedo && (
                        <button
                          onClick={redo}
                          className="px-2.5 py-1.5 rounded-lg bg-surface border border-border text-text font-bold text-xs flex items-center gap-1"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Redo</span>
                        </button>
                      )}
                      <button onClick={dismissUndoToast} className="p-1 text-text-muted hover:text-text">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {!isLoading && dynamicChips.length > 0 && messages.length > 0 && (
                  <div className="px-4 py-2.5 bg-surface border-t border-border/60 flex flex-wrap gap-1.5 shrink-0">
                    {dynamicChips.slice(0, 3).map((chip, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSend(chip)}
                        className="text-xs px-3 py-1 rounded-full bg-surface-2 hover:bg-primary hover:text-on-primary text-text border border-border font-medium transition-colors truncate max-w-full"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}

                {/* Input Footer */}
                <div className="p-3.5 bg-surface border-t border-border shrink-0">
                  <div className="flex items-center gap-2 bg-surface-2 rounded-2xl border-2 border-border px-4 py-2.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20">
                    <input
                      type="text"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={`Ask about ${activeDestination}, hills, budget, or routes...`}
                      disabled={isLoading}
                      className="flex-1 bg-transparent text-[15.5px] text-text placeholder-text-muted focus:outline-none"
                    />
                    {isLoading ? (
                      <button
                        onClick={stopStreaming}
                        className="px-3 py-2 rounded-xl bg-danger hover:bg-danger/90 text-white transition-all shrink-0 flex items-center gap-1 font-bold text-xs"
                        title="Stop generation"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleSend()}
                        disabled={!inputMessage.trim()}
                        className="p-2.5 rounded-xl bg-primary hover:bg-primary-hover text-primary-on disabled:opacity-40 transition-all shrink-0"
                        title="Send message"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
