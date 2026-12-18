import React from 'react';
import { Sun, Moon, Laptop } from 'lucide-react';
import { useTheme, Theme } from '../../context/ThemeContext.js';

export interface ThemeToggleProps {
  className?: string;
  variant?: 'button' | 'segmented';
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  className = '',
  variant = 'button',
}) => {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();

  if (variant === 'segmented') {
    const modes: Array<{ id: Theme; label: string; icon: React.ReactNode }> = [
      { id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
      { id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
      { id: 'system', label: 'System', icon: <Laptop className="w-3.5 h-3.5" /> },
    ];

    return (
      <div className={`inline-flex items-center p-1 bg-surface-2 border border-border rounded-xl text-xs ${className}`}>
        {modes.map((m) => {
          const isActive = theme === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setTheme(m.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-bold transition-all select-none ${
                isActive
                  ? 'bg-primary text-on-primary shadow-1 border border-primary'
                  : 'text-text-secondary hover:text-text'
              }`}
              title={`${m.label} mode`}
            >
              {m.icon}
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <button
      onClick={toggleTheme}
      aria-label={`Switch to ${resolvedTheme === 'light' ? 'dark' : 'light'} mode`}
      className={`h-10 w-10 rounded-xl bg-surface dark:bg-surface-2 border border-border text-text-secondary hover:text-text hover:bg-surface-2 dark:hover:bg-surface-3 hover:border-primary/50 shadow-1 transition-all flex items-center justify-center focus-visible:outline-2 focus-visible:outline-primary ${className}`}
      title={`Current: ${theme === 'system' ? 'System (' + resolvedTheme + ')' : theme}. Click to toggle.`}
    >
      {resolvedTheme === 'light' ? (
        <Moon className="w-5 h-5 text-forest-800 dark:text-text" strokeWidth={2.2} />
      ) : (
        <Sun className="w-5 h-5 text-amber-400" strokeWidth={2.2} />
      )}
    </button>
  );
};
