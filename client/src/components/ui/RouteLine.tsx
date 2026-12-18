import React from 'react';
import { motion } from 'framer-motion';
import { MapPin, Check } from 'lucide-react';
import { transitions } from '../../lib/motion.js';

export interface RouteStop {
  id: string | number;
  label: string;
  sublabel?: string;
  badge?: string;
  status?: 'completed' | 'active' | 'upcoming';
  distanceOrTime?: string;
}

export interface RouteLineProps {
  stops: RouteStop[];
  orientation?: 'horizontal' | 'vertical';
  className?: string;
  onStopClick?: (stop: RouteStop, index: number) => void;
}

export const RouteLine: React.FC<RouteLineProps> = ({
  stops,
  orientation = 'horizontal',
  className = '',
  onStopClick,
}) => {
  const isHorizontal = orientation === 'horizontal';

  if (!stops || stops.length === 0) return null;

  return (
    <div
      className={`relative ${
        isHorizontal
          ? 'flex items-center justify-between w-full overflow-x-auto py-4 px-2 no-scrollbar'
          : 'flex flex-col space-y-6 py-2'
      } ${className}`}
    >
      {stops.map((stop, idx) => {
        const isCompleted = stop.status === 'completed';
        const isActive = stop.status === 'active';
        const isLast = idx === stops.length - 1;

        return (
          <div
            key={stop.id}
            onClick={() => onStopClick?.(stop, idx)}
            className={`relative flex ${
              isHorizontal
                ? 'flex-col items-center flex-1 min-w-[120px] text-center'
                : 'flex-row items-start gap-4'
            } ${onStopClick ? 'cursor-pointer group' : ''}`}
          >
            {/* Connecting Dotted Route Line between stops */}
            {!isLast && (
              <div
                className={
                  isHorizontal
                    ? 'absolute top-4 left-1/2 w-full h-0 border-t-2 border-dashed border-border-strong -z-0'
                    : 'absolute left-4 top-8 bottom-[-24px] w-0 border-l-2 border-dashed border-border-strong -z-0'
                }
                style={{
                  borderColor: isCompleted ? 'rgb(var(--primary))' : undefined,
                }}
              />
            )}

            {/* Pin Node */}
            <div className="relative z-10 flex items-center justify-center">
              <motion.div
                whileHover={onStopClick ? { scale: 1.15 } : {}}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors border-2 shadow-1 ${
                  isCompleted
                    ? 'bg-primary border-primary text-on-primary'
                    : isActive
                    ? 'bg-surface border-primary text-primary ring-4 ring-primary/20'
                    : 'bg-surface border-border text-text-3'
                }`}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4 stroke-[2.5]" />
                ) : (
                  <MapPin className="w-4 h-4" />
                )}
              </motion.div>
            </div>

            {/* Label & Details */}
            <div
              className={`${
                isHorizontal ? 'mt-2.5 space-y-0.5' : 'pt-0.5 space-y-0.5 flex-1'
              }`}
            >
              <div className="flex items-center gap-1.5 justify-center">
                <span
                  className={`text-sm font-semibold transition-colors ${
                    isActive ? 'text-primary' : 'text-text'
                  }`}
                >
                  {stop.label}
                </span>
                {stop.badge && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-surface-2 text-text-2 border border-border">
                    {stop.badge}
                  </span>
                )}
              </div>

              {stop.sublabel && (
                <p className="text-[12px] text-text-3 leading-tight">
                  {stop.sublabel}
                </p>
              )}

              {stop.distanceOrTime && (
                <span className="inline-block mt-1 text-[11px] font-medium text-text-2 bg-surface-2 px-2 py-0.5 rounded-full border border-border">
                  {stop.distanceOrTime}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

