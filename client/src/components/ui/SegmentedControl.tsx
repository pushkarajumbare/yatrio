import React from 'react';
import { motion } from 'framer-motion';
import { transitions } from '../../lib/motion.js';

export interface SegmentedControlOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
}

export interface SegmentedControlProps {
  options: SegmentedControlOption[];
  value: string;
  onChange: (value: string) => void;
  size?: 'sm' | 'md';
  className?: string;
  layoutId?: string;
}

export const SegmentedControl: React.FC<SegmentedControlProps> = ({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
  layoutId = 'segmented-control-pill',
}) => {
  const isSm = size === 'sm';

  return (
    <div
      role="radiogroup"
      className={`inline-flex items-center p-1.5 rounded-2xl bg-surface-2 border border-border select-none ${className}`}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(option.value)}
            className={`relative flex items-center justify-center font-ui transition-all focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 z-10 rounded-xl ${
              isSm ? 'px-3.5 py-2 text-sm min-h-[38px]' : 'px-4 py-2 text-[15px] min-h-[42px]'
            } ${
              isSelected
                ? 'text-on-primary font-bold'
                : 'text-text-2 hover:text-text font-medium'
            }`}
          >
            {isSelected && (
              <motion.div
                layoutId={layoutId}
                transition={transitions.spring}
                className="absolute inset-0 bg-primary rounded-xl shadow-1 border border-primary z-[-1]"
              />
            )}
            <span className="flex items-center gap-1.5 z-10">
              {option.icon && <span className="shrink-0">{option.icon}</span>}
              <span>{option.label}</span>
              {option.badge && (
                <span className={`ml-1 text-xs px-2 py-0.5 rounded-full font-bold ${
                  isSelected ? 'bg-on-primary/20 text-on-primary' : 'bg-accent/15 text-accent'
                }`}>
                  {option.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};

