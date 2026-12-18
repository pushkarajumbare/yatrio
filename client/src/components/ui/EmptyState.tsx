import React from 'react';
import { Compass, Sparkles } from 'lucide-react';
import { Button } from './Button.js';
import { SceneBackground } from '../common/SceneBackground.js';

export interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  showScene?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  showScene = true,
  className = '',
}) => {
  return (
    <div className={`text-center py-12 px-4 rounded-3xl bg-surface border border-border space-y-4 max-w-xl mx-auto shadow-elevation-sm ${className}`}>
      {showScene ? (
        <SceneBackground variant="empty" className="h-40 mb-2" />
      ) : (
        <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-border text-primary mx-auto flex items-center justify-center">
          {icon || <Compass className="w-7 h-7" />}
        </div>
      )}

      <div className="space-y-1.5">
        <h3 className="text-lg sm:text-xl font-bold font-display text-text">
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-text-muted max-w-sm mx-auto leading-relaxed">
          {description}
        </p>
      </div>

      {actionLabel && onAction && (
        <div className="pt-2">
          <Button variant="primary" size="md" onClick={onAction}>
            <Sparkles className="w-4 h-4 text-accent" />
            <span>{actionLabel}</span>
          </Button>
        </div>
      )}
    </div>
  );
};
