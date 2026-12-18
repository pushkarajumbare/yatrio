import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { Loader2, ArrowRight } from 'lucide-react';
import { buttonMotion } from '../../lib/motion.js';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'accent' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children?: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  withArrow?: boolean;
  className?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  loadingText,
  leftIcon,
  rightIcon,
  withArrow = false,
  className = '',
  disabled,
  ...props
}, ref) => {
  const baseClasses = 'inline-flex items-center justify-center font-ui font-semibold tracking-tight rounded-2xl transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45 disabled:pointer-events-none select-none relative group';

  const sizeClasses = {
    sm: 'h-10 px-4 text-sm gap-2 rounded-xl',
    md: 'h-12 px-5 text-[15.5px] gap-2 min-h-[46px]',
    lg: 'h-[54px] px-7 text-[16.5px] gap-2.5 min-h-[52px]',
  }[size];

  const variantClasses = {
    primary: 'bg-primary text-on-primary hover:bg-primary-hover shadow-1 hover:shadow-glow-primary focus-visible:outline-primary',
    secondary: 'bg-surface-2 text-text hover:bg-surface-3 border border-border hover:border-border-strong focus-visible:outline-primary shadow-1',
    outline: 'bg-surface text-text border-2 border-border hover:bg-surface-2 hover:border-primary/60 focus-visible:outline-primary shadow-1',
    ghost: 'bg-transparent text-text-2 hover:text-text hover:bg-surface-2 focus-visible:outline-primary',
    accent: 'bg-accent text-on-accent hover:bg-accent-hover shadow-1 hover:shadow-glow-accent focus-visible:outline-accent',
    danger: 'bg-danger text-white hover:bg-danger/90 shadow-1 focus-visible:outline-danger',
  }[variant];

  return (
    <motion.button
      ref={ref}
      disabled={disabled || isLoading}
      {...buttonMotion}
      className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{loadingText || children}</span>
        </>
      ) : (
        <>
          {leftIcon && <span className="shrink-0">{leftIcon}</span>}
          {children}
          {rightIcon && <span className="shrink-0">{rightIcon}</span>}
          {withArrow && <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-1" />}
        </>
      )}
    </motion.button>
  );
});

Button.displayName = 'Button';
