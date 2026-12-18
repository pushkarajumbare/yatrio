import React from 'react';

export interface SliderProps {
  label?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  formatValue?: (val: number) => string;
  className?: string;
}

export const Slider: React.FC<SliderProps> = ({
  label,
  min,
  max,
  step = 1,
  value,
  onChange,
  formatValue = (v) => v.toString(),
  className = '',
}) => {
  const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  return (
    <div className={`w-full space-y-2 ${className}`}>
      <div className="flex justify-between items-center text-xs sm:text-sm font-bold">
        {label && <span className="text-text-secondary">{label}</span>}
        <span className="text-primary font-mono">{formatValue(value)}</span>
      </div>

      <div className="relative flex items-center h-5">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full h-2 bg-surface-2 border border-border rounded-lg appearance-none cursor-pointer accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          style={{
            background: `linear-gradient(to right, rgb(var(--primary)) ${percentage}%, rgb(var(--surface-2)) ${percentage}%)`,
          }}
        />
      </div>
    </div>
  );
};
