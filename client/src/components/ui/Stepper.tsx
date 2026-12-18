import React from 'react';
import { motion } from 'framer-motion';
import { Check, Compass } from 'lucide-react';
import { transitions, passportStampVariants } from '../../lib/motion.js';

export interface StepItem {
  id: number;
  label: string;
}

export interface StepperProps {
  steps: StepItem[];
  currentStep: number;
  onStepClick?: (step: number) => void;
  className?: string;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStep,
  onStepClick,
  className = '',
}) => {
  return (
    <div className={`w-full max-w-2xl mx-auto px-2 ${className}`}>
      {/* Mobile step status indicator */}
      <div className="flex sm:hidden items-center justify-between mb-3 px-3.5 py-2.5 rounded-xl bg-surface-2 border border-border">
        <span className="micro-label text-text-2">
          Step {currentStep} of {steps.length}
        </span>
        <span className="text-sm font-bold text-primary">
          {steps.find((s) => s.id === currentStep)?.label}
        </span>
      </div>

      <div className="relative flex items-center justify-between w-full">
        {/* Background dotted route line */}
        <div className="absolute top-5 left-6 right-6 border-t-2 border-dashed border-border -translate-y-1/2 z-0" />

        {/* Active progress route line */}
        <motion.div
          className="absolute top-5 left-6 border-t-2 border-primary -translate-y-1/2 z-0"
          initial={false}
          animate={{
            width: `${((currentStep - 1) / (steps.length - 1)) * 100}%`,
          }}
          transition={transitions.smooth}
        />

        {steps.map((step) => {
          const isCompleted = step.id < currentStep;
          const isCurrent = step.id === currentStep;

          return (
            <div key={step.id} className="relative z-10 flex flex-col items-center">
              <button
                type="button"
                disabled={step.id > currentStep}
                onClick={() => onStepClick && onStepClick(step.id)}
                className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-bold text-[15px] select-none transition-all ${
                  isCurrent
                    ? 'bg-surface border-2 border-primary text-primary ring-4 ring-primary/20 shadow-glow-primary scale-110'
                    : isCompleted
                    ? 'bg-primary text-on-primary cursor-pointer shadow-1'
                    : 'bg-surface text-text-3 border-2 border-border cursor-not-allowed'
                }`}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Step ${step.id}: ${step.label}`}
              >
                {isCompleted ? (
                  <motion.div
                    variants={passportStampVariants}
                    initial="initial"
                    animate="stamped"
                    className="flex items-center justify-center"
                  >
                    <Check className="w-5 h-5 stroke-[2.75]" />
                  </motion.div>
                ) : (
                  <span>{step.id}</span>
                )}
              </button>

              <span
                className={`text-sm font-medium mt-2 text-center transition-colors hidden sm:block ${
                  isCurrent
                    ? 'text-primary font-bold'
                    : isCompleted
                    ? 'text-text font-semibold'
                    : 'text-text-3'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
