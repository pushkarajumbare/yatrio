import React from 'react';
import { Badge, BadgeVariant } from './Badge.js';

export interface SectionHeadingProps {
  badge?: string;
  badgeVariant?: BadgeVariant;
  badgeIcon?: React.ReactNode;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center' | 'right';
  className?: string;
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  badge,
  badgeVariant = 'primary',
  badgeIcon,
  title,
  subtitle,
  align = 'center',
  className = '',
}) => {
  const alignClasses = {
    left: 'text-left items-start',
    center: 'text-center items-center',
    right: 'text-right items-end',
  }[align];

  return (
    <div className={`flex flex-col space-y-3 ${alignClasses} ${className}`}>
      {badge && (
        <Badge variant={badgeVariant} icon={badgeIcon} size="md">
          {badge}
        </Badge>
      )}

      <h2 className="text-h2 font-display text-text">
        {title}
      </h2>

      {subtitle && (
        <p className="text-base sm:text-[17px] text-text-secondary max-w-2xl leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
  );
};
