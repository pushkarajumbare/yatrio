import React from 'react';
import { motion } from 'framer-motion';
import { Check, Compass } from 'lucide-react';
import { passportStampVariants } from '../../lib/motion.js';

export interface PassportStampProps {
  label?: string;
  sublabel?: string;
  date?: string;
  size?: 'sm' | 'md' | 'lg';
  color?: 'primary' | 'accent';
  className?: string;
  animated?: boolean;
}

export const PassportStamp: React.FC<PassportStampProps> = ({
  label = 'ENTRY PERMIT',
  sublabel = 'VERIFIED',
  date = '2026',
  size = 'md',
  color = 'primary',
  className = '',
  animated = true,
}) => {
  const sizeConfig = {
    sm: 'w-10 h-10 text-[8px]',
    md: 'w-14 h-14 text-[9px]',
    lg: 'w-20 h-20 text-[11px]',
  }[size];

  const colorConfig = {
    primary: 'border-primary text-primary bg-primary-soft/40',
    accent: 'border-accent text-accent bg-accent-soft/40',
  }[color];

  const content = (
    <div
      className={`relative rounded-full border-2 border-dashed flex flex-col items-center justify-center p-1 font-display font-bold select-none tracking-wider text-center uppercase shadow-1 ${sizeConfig} ${colorConfig} ${className}`}
      style={{
        transform: 'rotate(-6deg)',
      }}
    >
      <div className="w-full h-full rounded-full border border-current flex flex-col items-center justify-center p-0.5">
        <span className="leading-none text-[7px] tracking-tight opacity-75">{date}</span>
        <span className="leading-tight font-extrabold tracking-widest">{sublabel}</span>
        <span className="leading-none text-[6px] opacity-90">{label}</span>
      </div>
    </div>
  );

  if (!animated) return content;

  return (
    <motion.div
      variants={passportStampVariants}
      initial="initial"
      animate="stamped"
      className="inline-block"
    >
      {content}
    </motion.div>
  );
};

