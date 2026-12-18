import React from 'react';
import { Minus, Plus } from 'lucide-react';

export interface CounterProps {
  label?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  helperText?: string;
  className?: string;
}

export const Counter: React.FC<CounterProps> = ({
  label,
  value,
  onChange,
  min = 1,
  max = 20,
  step = 1,
  unit,
  helperText,
  className = '',
}) => {
  const canDecrement = value > min;
  const canIncrement = value < max;

  const handleDecrement = () => {
    if (canDecrement) onChange(Math.max(min, value - step));
  };

  const handleIncrement = () => {
    if (canIncrement) onChange(Math.min(max, value + step));
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label className="block text-[14px] font-semibold text-text-2 select-none">
          {label}
        </label>
      )}

      <div className="flex items-center justify-between bg-surface border border-border rounded-[10px] p-1.5 h-11 min-h-[44px]">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={!canDecrement}
          aria-label={`Decrease ${label || 'count'}`}
          className="w-9 h-9 min-h-[36px] min-w-[36px] rounded-[8px] bg-surface-2 hover:bg-surface-3 text-text flex items-center justify-center transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Minus className="w-4 h-4" />
        </button>

        <div className="flex items-baseline gap-1 px-3 select-none">
          <span className="font-display font-bold text-lg text-text tabular-nums">
            {value}
          </span>
          {unit && <span className="text-[12px] text-text-3 font-medium">{unit}</span>}
        </div>

        <button
          type="button"
          onClick={handleIncrement}
          disabled={!canIncrement}
          aria-label={`Increase ${label || 'count'}`}
          className="w-9 h-9 min-h-[36px] min-w-[36px] rounded-[8px] bg-surface-2 hover:bg-surface-3 text-text flex items-center justify-center transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {helperText && (
        <p className="text-[14px] text-text-3">{helperText}</p>
      )}
    </div>
  );
};

