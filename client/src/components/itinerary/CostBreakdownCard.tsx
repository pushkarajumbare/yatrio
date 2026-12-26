import React from 'react';
import { motion } from 'framer-motion';
import { Wallet, TrendingDown, Sparkles } from 'lucide-react';
import { Itinerary } from '../../types/index.js';
import { Card, Button } from '../ui/index.js';

interface CostBreakdownCardProps {
  itinerary: Itinerary;
  onMakeCheaper?: () => void;
  isModifying?: boolean;
}

export const CostBreakdownCard: React.FC<CostBreakdownCardProps> = ({
  itinerary,
  onMakeCheaper,
  isModifying = false,
}) => {
  const breakdown = itinerary.budgetBreakdown;
  const total = itinerary.estimatedTotalBudget;
  const perPerson = Math.round(total / (itinerary.travellersCount || 1));

  const items = [
    { label: 'Accommodation', amount: breakdown.accommodation, color: 'bg-primary' },
    { label: 'Transport', amount: breakdown.transport, color: 'bg-info' },
    { label: 'Food & Dining', amount: breakdown.food, color: 'bg-accent' },
    { label: 'Attractions & Entry', amount: breakdown.activities, color: 'bg-warning' },
    { label: 'Shopping & Misc', amount: breakdown.shopping, color: 'bg-success' },
    { label: 'Safety Buffer', amount: breakdown.emergencyBuffer, color: 'bg-text-muted' },
  ];

  return (
    <Card variant="surface" padding="md" className="space-y-5 border-border shadow-elevation-md">
      
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
        <div className="min-w-0">
          <h3 className="font-bold text-base sm:text-lg font-display text-text flex items-center space-x-2">
            <Wallet className="w-5 h-5 text-primary shrink-0" />
            <span className="truncate">Estimated Trip Budget</span>
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            Based on {itinerary.totalDays} days for {itinerary.travellersCount} {itinerary.travellersCount === 1 ? 'traveller' : 'travellers'}
          </p>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <motion.span
            key={total}
            initial={{ scale: 1.15, color: 'rgb(var(--primary))' }}
            animate={{ scale: 1, color: 'rgb(var(--text))' }}
            transition={{ duration: 0.3 }}
            className="text-xl sm:text-2xl font-bold font-mono text-text block"
          >
            ₹{total.toLocaleString('en-IN')}
          </motion.span>
          <span className="block text-[11px] text-text-muted">
            (₹{perPerson.toLocaleString('en-IN')} / person)
          </span>
        </div>
      </div>

      {/* Visual Multi-Segment Bar with Framer Motion grow animation */}
      <div className="w-full h-3 rounded-full overflow-hidden flex bg-surface-2 border border-border">
        {items.map((item, idx) => {
          const pct = total > 0 ? Math.max(2, Math.round((item.amount / total) * 100)) : 0;
          return (
            <motion.div
              key={idx}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, delay: idx * 0.08, ease: 'easeOut' }}
              className={`${item.color} h-full`}
              title={`${item.label}: ₹${item.amount.toLocaleString('en-IN')} (${pct}%)`}
            />
          );
        })}
      </div>

      {/* Category Grid */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 text-xs">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-surface-2 border border-border/80 min-w-0">
            <div className="flex items-center space-x-2 min-w-0 truncate">
              <span className={`w-2.5 h-2.5 rounded-full ${item.color} shrink-0`} />
              <span className="text-text-secondary truncate">{item.label}</span>
            </div>
            <span className="font-bold font-mono text-text shrink-0 ml-1">
              ₹{item.amount.toLocaleString('en-IN')}
            </span>
          </div>
        ))}
      </div>

      {/* Separated Transit, Ticket & Comfort Range */}
      {(breakdown.intercityTravel !== undefined || breakdown.lowEstimate !== undefined) && (
        <div className="p-3 rounded-2xl bg-surface-2 border border-border/80 space-y-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-text-muted block">Itemized Breakdown & Range</span>
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-x-4 gap-y-1 text-text-secondary">
            {breakdown.intercityTravel !== undefined && (
              <div className="flex justify-between"><span>Intercity Travel</span><strong className="text-text font-mono">₹{breakdown.intercityTravel.toLocaleString('en-IN')}</strong></div>
            )}
            {breakdown.localTransport !== undefined && (
              <div className="flex justify-between"><span>Local Transit</span><strong className="text-text font-mono">₹{breakdown.localTransport.toLocaleString('en-IN')}</strong></div>
            )}
            {breakdown.entryTickets !== undefined && (
              <div className="flex justify-between"><span>Sightseeing Tickets</span><strong className="text-text font-mono">₹{breakdown.entryTickets.toLocaleString('en-IN')}</strong></div>
            )}
            {breakdown.guidedActivities !== undefined && (
              <div className="flex justify-between"><span>Guides & Experiences</span><strong className="text-text font-mono">₹{breakdown.guidedActivities.toLocaleString('en-IN')}</strong></div>
            )}
          </div>
          {breakdown.lowEstimate !== undefined && breakdown.comfortableEstimate !== undefined && (
            <div className="pt-1.5 border-t border-border/60 flex items-center justify-between text-[11px] text-text-muted">
              <span>Low: <strong className="text-text">₹{breakdown.lowEstimate.toLocaleString('en-IN')}</strong></span>
              <span>Recommended: <strong className="text-primary">₹{(breakdown.recommendedEstimate ?? total).toLocaleString('en-IN')}</strong></span>
              <span>Comfortable: <strong className="text-text">₹{breakdown.comfortableEstimate.toLocaleString('en-IN')}</strong></span>
            </div>
          )}
          {itinerary.budgetRateBasis && (
            <p className="pt-1.5 border-t border-border/40 text-[11px] text-text-muted leading-snug">
              {itinerary.budgetRateBasis}
            </p>
          )}
        </div>
      )}

      {/* Quick AI Action: Make Cheaper */}
      {onMakeCheaper && (
        <Button
          onClick={onMakeCheaper}
          disabled={isModifying}
          variant="outline"
          size="md"
          className="w-full text-xs font-bold border-accent/40 text-accent-hover hover:bg-accent/10"
        >
          <TrendingDown className="w-4 h-4 text-accent" />
          <span>{isModifying ? 'Recalculating with AI...' : '💡 Ask AI: Make This Trip ~20% Cheaper'}</span>
        </Button>
      )}

    </Card>
  );
};
