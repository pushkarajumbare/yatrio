import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bus, Check, ArrowRight, Sparkles, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { transitions, cardHoverMotion } from '../../lib/motion.js';

export type PlanTypeKey = 'recommended' | 'budgetSmart' | 'comfortExperience';

export interface BoardingPassCardProps {
  planType: PlanTypeKey;
  title: string;
  subtitle: string;
  routeCode?: string; // e.g. "BOM ➔ PNQ"
  originCity?: string;
  destinationCity?: string;
  totalDays: number;
  totalBudget: number;
  currencySymbol?: string;
  highlights: string[];
  features?: Array<{ label: string; value: string }>;
  isSelected?: boolean;
  onSelect?: () => void;
  className?: string;
  badgeText?: string;
  index?: number;
}

export const BoardingPassCard: React.FC<BoardingPassCardProps> = ({
  planType,
  title,
  subtitle,
  routeCode,
  originCity = 'BOM',
  destinationCity = 'PNQ',
  totalDays,
  totalBudget,
  currencySymbol = '₹',
  highlights = [],
  features = [],
  isSelected = false,
  onSelect,
  className = '',
  badgeText,
  index = 0,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  // Derive route code if not provided
  const derivedRouteCode = routeCode || `${originCity.slice(0, 3).toUpperCase()} ➔ ${destinationCity.slice(0, 3).toUpperCase()}`;

  // Plan-specific color palettes (AA certified in light & dark)
  const planConfig = {
    recommended: {
      tag: 'Plan 1 • Curated Classic',
      stripeColor: 'bg-primary',
      accentText: 'text-primary',
      borderSelected: 'border-primary ring-2 ring-primary/30',
      badgeBg: 'bg-primary/10 text-primary border-primary/20',
      vibe: 'Balanced & Iconic',
    },
    budgetSmart: {
      tag: 'Plan 2 • Smart Budget',
      stripeColor: 'bg-accent',
      accentText: 'text-accent',
      borderSelected: 'border-accent ring-2 ring-accent/30',
      badgeBg: 'bg-accent/10 text-accent border-accent/20',
      vibe: 'Value Maximizer (~35% Savings)',
    },
    comfortExperience: {
      tag: 'Plan 3 • Comfort & Heritage',
      stripeColor: 'bg-plan-comfort',
      accentText: 'text-plan-comfort',
      borderSelected: 'border-plan-comfort ring-2 ring-plan-comfort/30',
      badgeBg: 'bg-plan-comfort/10 text-plan-comfort border-plan-comfort/20',
      vibe: 'Unhurried Luxury',
    },
  }[planType];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.3 }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onSelect}
      className={`relative flex flex-col justify-between bg-surface rounded-2xl border transition-all cursor-pointer overflow-hidden ${
        isSelected
          ? `${planConfig.borderSelected} shadow-2 scale-[1.02]`
          : 'border-border hover:border-border-strong hover:shadow-2'
      } ${className}`}
    >
      {/* 1. Top Plan Color Stripe */}
      <div className={`h-2.5 w-full ${planConfig.stripeColor}`} />

      {/* 2. Boarding Pass Upper Stub (Flight/Journey Header) */}
      <div className="p-5 sm:p-6 space-y-4">
        
        {/* Pass Top Meta Bar */}
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex items-center text-[12px] font-semibold px-2.5 py-0.5 rounded-full border ${planConfig.badgeBg}`}>
            {badgeText || planConfig.tag}
          </span>
          
          {isSelected ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-on-primary text-[11px] font-bold shadow-1">
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Selected</span>
            </span>
          ) : (
            <span className="text-[12px] text-text-3 font-medium">Click to select</span>
          )}
        </div>

        {/* Route Code with Moving Bus/Plane Micro-animation */}
        <div className="bg-surface-2 rounded-[10px] p-3 border border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className={`w-4 h-4 ${planConfig.accentText} shrink-0`} />
            <span className="font-display font-bold text-sm tracking-wider uppercase text-text">
              {derivedRouteCode}
            </span>
          </div>

          <div className="relative w-16 h-4 flex items-center">
            {/* Dotted path line */}
            <div className="w-full border-t border-dashed border-border-strong" />
            {/* Animated vehicle icon */}
            <motion.div
              animate={{ x: isHovered ? [0, 24, 0] : 0 }}
              transition={{ duration: 1.2, repeat: isHovered ? Infinity : 0, ease: 'easeInOut' }}
              className={`absolute left-0 -top-1.5 ${planConfig.accentText}`}
            >
              <Bus className="w-3.5 h-3.5" />
            </motion.div>
          </div>

          <div className="flex items-center gap-1 text-[12px] text-text-2 font-semibold">
            <Clock className="w-3.5 h-3.5 text-text-3" />
            <span>{totalDays} Days</span>
          </div>
        </div>

        {/* Plan Title & Subtitle */}
        <div>
          <h3 className="font-display font-bold text-xl text-text">
            {title}
          </h3>
          <p className="text-sm sm:text-[15px] text-text-2 mt-1.5 leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* Features / Pacing Specs */}
        {features.length > 0 && (
          <div className="pt-3 border-t border-border space-y-2 text-sm text-text-2">
            {features.map((feat, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <span className="text-text-3">{feat.label}</span>
                <span className="font-semibold text-text">{feat.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Boarding Pass Tear-Off Divider with Semicircle Notches */}
      <div className="relative w-full py-1">
        {/* Left Semicircle Notch */}
        <div className="w-5 h-5 rounded-full bg-bg border border-border absolute -left-2.5 top-1/2 -translate-y-1/2 z-10" />
        
        {/* Dashed Tear Line with hover dash animation */}
        <div className="w-full px-4 overflow-hidden">
          <svg className="w-full h-1" preserveAspectRatio="none">
            <line
              x1="0"
              y1="0"
              x2="100%"
              y2="0"
              stroke="currentColor"
              className={`text-border-strong transition-all duration-300 ${isHovered ? 'stroke-primary' : ''}`}
              strokeWidth="2"
              strokeDasharray="6,6"
              strokeDashoffset={isHovered ? -12 : 0}
            />
          </svg>
        </div>

        {/* Right Semicircle Notch */}
        <div className="w-5 h-5 rounded-full bg-bg border border-border absolute -right-2.5 top-1/2 -translate-y-1/2 z-10" />
      </div>

      {/* 4. Boarding Pass Lower Ticket Stub (Price & Highlights) */}
      <div className="p-5 sm:p-6 bg-surface-2/60 space-y-4">
        
        {/* Price Section in Sora */}
        <div className="flex items-baseline justify-between">
          <div>
            <span className="micro-label text-text-3 block">Total Estimated Cost</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="font-display font-bold text-2xl sm:text-3xl text-text">
                {currencySymbol}{totalBudget.toLocaleString()}
              </span>
              <span className="text-[12px] text-text-3 font-medium">/ journey</span>
            </div>
          </div>
          
          <span className="text-[12px] text-text-3 bg-surface px-2.5 py-1 rounded-[8px] border border-border">
            ₹{Math.round(totalBudget / Math.max(1, totalDays)).toLocaleString()} / day
          </span>
        </div>

        {/* Highlights List */}
        {highlights.length > 0 && (
          <ul className="space-y-2 text-sm text-text-2">
            {highlights.slice(0, 3).map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <Check className={`w-4 h-4 ${planConfig.accentText} shrink-0 mt-0.5`} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Select CTA Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.();
          }}
          className={`w-full h-11 min-h-[44px] rounded-[10px] text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
            isSelected
              ? 'bg-primary text-on-primary shadow-1'
              : 'bg-surface hover:bg-surface-2 text-text border border-border hover:border-border-strong'
          }`}
        >
          <span>{isSelected ? 'Active Plan' : 'Select Boarding Pass'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

      </div>
    </motion.div>
  );
};

