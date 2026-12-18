import React from 'react';
import { motion } from 'framer-motion';

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  variant?: 'pill' | 'underline' | 'segmented';
  className?: string;
  layoutId?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  activeTab,
  onChange,
  variant = 'pill',
  className = '',
  layoutId = 'activeTabIndicator',
}) => {
  return (
    <div
      role="tablist"
      className={`flex items-center gap-1.5 p-1 rounded-2xl ${
        variant === 'segmented'
          ? 'bg-surface-2 border border-border p-1'
          : variant === 'pill'
          ? 'bg-transparent'
          : 'border-b border-border pb-0'
      } ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative flex items-center gap-2 px-4 py-2.5 text-sm sm:text-[15.5px] font-ui font-bold rounded-xl transition-all select-none focus-visible:outline-2 focus-visible:outline-primary ${
              isActive
                ? variant === 'underline'
                  ? 'text-primary'
                  : 'text-on-primary shadow-glow-primary'
                : 'text-text-secondary hover:text-text hover:bg-surface-2/80'
            }`}
          >
            {/* Animated Background Pill */}
            {isActive && variant !== 'underline' && (
              <motion.div
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="absolute inset-0 bg-primary rounded-xl shadow-1 border border-primary z-0"
              />
            )}

            {/* Underline Indicator */}
            {isActive && variant === 'underline' && (
              <motion.div
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary rounded-full z-0"
              />
            )}

            <span className="relative z-10 flex items-center gap-2">
              {tab.icon && <span className="shrink-0">{tab.icon}</span>}
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                  isActive ? 'bg-on-primary/20 text-on-primary' : 'bg-surface-2 text-text-secondary border border-border'
                }`}>
                  {tab.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};
