import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { cardHoverMotion } from '../../lib/motion.js';

export interface CardProps extends HTMLMotionProps<'div'> {
  variant?: 'surface' | 'surface-2' | 'interactive' | 'panel';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
  children?: React.ReactNode;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(({
  variant = 'surface',
  padding = 'md',
  className = '',
  children,
  ...props
}, ref) => {
  const paddingClasses = {
    none: 'p-0',
    sm: 'p-3.5 sm:p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8',
  }[padding];

  const variantClasses = {
    surface: 'bg-surface border border-border shadow-1 rounded-2xl',
    'surface-2': 'bg-surface-2 border border-border rounded-2xl shadow-1',
    interactive: 'bg-surface border border-border shadow-1 hover:shadow-2 hover:border-primary/55 rounded-2xl cursor-pointer transition-all duration-200',
    panel: 'bg-surface border border-border shadow-3 rounded-3xl',
  }[variant];

  const motionProps = variant === 'interactive' ? cardHoverMotion : {};

  return (
    <motion.div
      ref={ref}
      className={`transition-colors ${variantClasses} ${paddingClasses} ${className}`}
      {...motionProps}
      {...props}
    >
      {children}
    </motion.div>
  );
});

Card.displayName = 'Card';
