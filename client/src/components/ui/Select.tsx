import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options?: SelectOption[];
  error?: string;
  containerClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(({
  label,
  options = [],
  error,
  children,
  containerClassName = '',
  id,
  className = '',
  disabled,
  value,
  defaultValue,
  onChange,
  ...props
}, ref) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  const derivedOptions = React.useMemo<SelectOption[]>(() => {
    if (options.length > 0) return options;
    const out: SelectOption[] = [];
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && child.type === 'option') {
        const optProps = child.props as { value?: string | number; children?: React.ReactNode };
        const val = optProps.value !== undefined ? String(optProps.value) : String(optProps.children ?? '');
        const text =
          typeof optProps.children === 'string' || typeof optProps.children === 'number'
            ? String(optProps.children)
            : val;
        out.push({ value: val, label: text });
      }
    });
    return out;
  }, [options, children]);

  const [uncontrolledValue, setUncontrolledValue] = React.useState<string>(() =>
    defaultValue !== undefined ? String(defaultValue) : derivedOptions[0]?.value ?? ''
  );
  const currentValue = value !== undefined ? String(value) : uncontrolledValue;
  const selectedLabel =
    derivedOptions.find((o) => String(o.value) === currentValue)?.label ||
    derivedOptions[0]?.label ||
    currentValue;

  return (
    <div className={`w-full space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-[15px] font-semibold text-text select-none"
        >
          {label}
        </label>
      )}

      <div
        className={`relative w-full h-12 min-h-[48px] rounded-xl bg-surface dark:bg-surface-2 border-2 flex items-center justify-between pl-3.5 pr-9 transition-all focus-within:ring-4 ${
          disabled ? 'opacity-50 bg-surface-2 cursor-not-allowed' : 'cursor-pointer'
        } ${
          error
            ? 'border-danger focus-within:ring-danger/20'
            : 'border-border hover:border-border-strong focus-within:border-primary focus-within:ring-primary/20'
        } ${className}`}
      >
        <span className="truncate text-[15.5px] font-medium text-text pointer-events-none select-none">
          {selectedLabel}
        </span>

        <div className="absolute right-3 pointer-events-none text-text-secondary">
          <ChevronDown className="w-4 h-4" />
        </div>

        <select
          ref={ref}
          id={selectId}
          disabled={disabled}
          value={value}
          defaultValue={value === undefined ? defaultValue : undefined}
          onChange={(e) => {
            if (value === undefined) setUncontrolledValue(e.target.value);
            onChange?.(e);
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed text-[15.5px]"
          {...props}
        >
          {options.length > 0
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-surface dark:bg-surface-3 text-text text-base py-2">
                  {opt.label}
                </option>
              ))
            : children}
        </select>
      </div>

      {error && (
        <p className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
});

Select.displayName = 'Select';
