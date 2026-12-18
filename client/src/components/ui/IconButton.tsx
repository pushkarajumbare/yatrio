import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { buttonMotion } from '../../lib/motion.js';

export interface IconButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  icon: React.ReactNode;
  'aria-label': string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'ghost' | 'outline' | 'surface' | 'primary';
  className?: string;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(({
  icon,
  'aria-label': ariaLabel,
  size = 'md',
  variant = 'surface',
  className = '',
  disabled,
  ...props
}, ref) => {
  const sizeClasses = {
    sm: 'w-8 h-8 p-1.5 rounded-lg',
    md: 'w-9 h-9 p-2 rounded-xl',
    lg: 'w-11 h-11 p-2.5 rounded-2xl',
  }[size];

  const variantClasses = {
    ghost: 'bg-transparent text-text-secondary hover:text-text hover:bg-surface-2',
    outline: 'bg-transparent text-text-secondary hover:text-text border border-border hover:bg-surface-2',
    surface: 'bg-surface text-text-secondary hover:text-text border border-border shadow-elevation-sm hover:border-primary/40',
    primary: 'bg-primary text-primary-on hover:bg-primary-hover shadow-elevation-sm',
  }[variant];

  return (
    <motion.button
      ref={ref}
      aria-label={ariaLabel}
      disabled={disabled}
      {...buttonMotion}
      className={`inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 disabled:pointer-events-none ${sizeClasses} ${variantClasses} ${className}`}
      {...props}
    >
      {icon}
    </motion.button>
  );
});

IconButton.displayName = 'IconButton';
