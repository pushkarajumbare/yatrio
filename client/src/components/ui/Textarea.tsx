import React from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  containerClassName?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({
  label,
  error,
  helperText,
  containerClassName = '',
  id,
  className = '',
  rows = 3,
  disabled,
  ...props
}, ref) => {
  const textareaId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={`w-full space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-[15px] font-semibold text-text select-none"
        >
          {label}
        </label>
      )}

      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={error ? `${textareaId}-error` : helperText ? `${textareaId}-helper` : undefined}
        className={`w-full text-[16px] font-normal text-text bg-surface dark:bg-surface-2 border-2 rounded-xl p-4 transition-all placeholder:text-text-3/85 focus:outline-none focus:ring-4 disabled:opacity-50 disabled:bg-surface-2 min-h-[96px] ${
          error
            ? 'border-danger focus:ring-danger/20 text-danger'
            : 'border-border hover:border-border-strong focus:border-primary focus:ring-primary/20'
        } ${className}`}
        {...props}
      />

      {error ? (
        <p id={`${textareaId}-error`} className="text-[14px] font-medium text-danger animate-in fade-in duration-150">
          {error}
        </p>
      ) : helperText ? (
        <p id={`${textareaId}-helper`} className="text-[14px] text-text-3">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

Textarea.displayName = 'Textarea';

