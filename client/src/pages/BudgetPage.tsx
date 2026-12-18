import React from 'react';
import { Sparkles, Banknote } from 'lucide-react';
import { BudgetCalculator } from '../components/budget/BudgetCalculator.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';

export const BudgetPage: React.FC = () => {
  return (
    <div className="space-y-10 pb-16">
      {/* Multi-colour Gradient Header Band */}
      <div className="bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#1D72B8] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-3.5">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[13px] font-bold uppercase tracking-wider text-[#F4D078]">
            <Banknote className="w-4 h-4" />
            <span>Financial Clarity & Cost Breakdown</span>
          </span>
          <h1 className="text-h1 font-display text-white tracking-tight">
            Trip Budget Calculator
          </h1>
          <p className="text-base sm:text-[18px] text-white/90 max-w-2xl leading-relaxed">
            Plan transport, stays, meals, attractions, shopping, and a safety buffer with live per-person and daily averages.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Main interactive calculator */}
        <BudgetCalculator />

        {/* Budgeting Tips for Indian Travel */}
        <Card variant="surface-2" padding="lg" className="space-y-6">
        <h3 className="text-h3 font-display text-text flex items-center space-x-2.5">
          <Sparkles className="w-5 h-5 text-accent" />
          <span>Smart Budgeting Principles for Travel in India</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-[15px] text-text-secondary">
          <div className="space-y-2.5 p-5 rounded-2xl bg-surface border border-border">
            <h4 className="font-bold text-text text-lg font-ui flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-sm flex items-center justify-center font-bold">1</span>
              Transit Pre-Booking
            </h4>
            <p className="leading-relaxed">
              Book IRCTC train berths 30-60 days in advance to get confirmed sleeper or 3AC seats, saving up to 70% compared to last-minute flights.
            </p>
          </div>
          <div className="space-y-2.5 p-5 rounded-2xl bg-surface border border-border">
            <h4 className="font-bold text-text text-lg font-ui flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-sm flex items-center justify-center font-bold">2</span>
              Authentic Dining
            </h4>
            <p className="leading-relaxed">
              Opt for busy, local heritage food joints (e.g. Anand Mishthan, LMB, Ram Bhandar). They serve fresh, authentic regional food for ₹100-250 per meal.
            </p>
          </div>
          <div className="space-y-2.5 p-5 rounded-2xl bg-surface border border-border">
            <h4 className="font-bold text-text text-lg font-ui flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-sm flex items-center justify-center font-bold">3</span>
              Keep an Emergency Buffer
            </h4>
            <p className="leading-relaxed">
              Always allocate 5-10% of your total budget for unexpected local transport, battery rickshaws, and seasonal entrance tickets.
            </p>
          </div>
        </div>
      </Card>
      </div>
    </div>
  );
};
