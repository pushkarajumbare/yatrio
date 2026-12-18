import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  containerClassName = '',
  id,
  className = '',
  disabled,
  ...props
}, ref) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={`w-full space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[15px] font-semibold text-text select-none"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <div className="absolute left-3.5 text-text-3 pointer-events-none shrink-0">
            {leftIcon}
          </div>
        )}

        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
          className={`w-full h-12 min-h-[48px] text-[16px] font-medium text-text bg-surface dark:bg-surface-2 border-2 rounded-xl py-2.5 px-4 transition-all placeholder:text-text-3/85 focus:outline-none focus:ring-4 disabled:opacity-50 disabled:bg-surface-2 ${
            leftIcon ? 'pl-11' : ''
          } ${rightIcon ? 'pr-11' : ''} ${
            error
              ? 'border-danger focus:ring-danger/20 text-danger'
              : 'border-border hover:border-border-strong focus:border-primary focus:ring-primary/20'
          } ${className}`}
          {...props}
        />

        {rightIcon && (
          <div className="absolute right-3.5 text-text-3 shrink-0">
            {rightIcon}
          </div>
        )}
      </div>

      {error ? (
        <p id={`${inputId}-error`} className="text-[14px] font-medium text-danger animate-in fade-in duration-150">
          {error}
        </p>
      ) : helperText ? (
        <p id={`${inputId}-helper`} className="text-[14px] text-text-3">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

Input.displayName = 'Input';
