import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { Check } from 'lucide-react';
import { chipSelectMotion } from '../../lib/motion.js';

export interface ChipProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  label: string;
  selected?: boolean;
  onToggle?: () => void;
  icon?: React.ReactNode;
  badgeCount?: number;
  size?: 'sm' | 'md';
  className?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  selected = false,
  onToggle,
  icon,
  badgeCount,
  size = 'md',
  className = '',
  disabled,
  ...props
}) => {
  const sizeClasses = {
    sm: 'h-9 text-sm px-3.5 gap-2',
    md: 'h-11 text-[15px] px-4 gap-2',
  }[size];

  return (
    <motion.button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      variants={chipSelectMotion}
      animate={selected ? 'selected' : 'unselected'}
      whileTap={{ scale: 0.96 }}
      className={`inline-flex items-center rounded-full transition-all duration-200 border-2 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-45 disabled:pointer-events-none ${sizeClasses} ${
        selected
          ? 'bg-primary text-on-primary border-primary font-bold shadow-glow-primary'
          : 'bg-surface text-text-2 border-border hover:bg-surface-2 hover:border-border-strong hover:text-text font-medium shadow-1'
      } ${className}`}
      {...props}
    >
      {selected ? (
        <span className="w-[18px] h-[18px] rounded-full bg-on-primary/20 flex items-center justify-center shrink-0">
          <Check className="w-3.5 h-3.5 stroke-[2.75]" />
        </span>
      ) : (
        icon && <span className="shrink-0 text-primary [&>svg]:w-4 [&>svg]:h-4">{icon}</span>
      )}
      <span>{label}</span>
      {typeof badgeCount === 'number' && (
        <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
          selected ? 'bg-on-primary/20 text-on-primary' : 'bg-surface-2 text-text-2 border border-border'
        }`}>
          {badgeCount}
        </span>
      )}
    </motion.button>
  );
};
