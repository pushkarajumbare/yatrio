import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { User, LogOut, Calendar, BookOpen, Sparkles, ChevronDown, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../../types/index.js';

export interface AvatarMenuProps {
  user: UserProfile | null;
  onLogout: () => Promise<void>;
  onLoginDemo: () => void;
  className?: string;
}

export const AvatarMenu: React.FC<AvatarMenuProps> = ({
  user,
  onLogout,
  onLoginDemo,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const initials = user?.displayName
    ? user.displayName.slice(0, 2).toUpperCase()
    : 'EX';

  return (
    <div ref={containerRef} className={`relative select-none ${className}`}>
      {user ? (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-label="User Account Menu"
          className="flex items-center gap-2 h-10 pl-1.5 pr-2.5 rounded-full bg-surface hover:bg-surface-2 border border-border transition-colors focus-visible:outline-2 focus-visible:outline-primary shadow-1"
        >
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'User'}
              className="w-7 h-7 rounded-full object-cover border border-border"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-xs">
              {initials}
            </div>
          )}
          <span className="text-[15px] font-semibold text-text max-w-[120px] truncate hidden md:inline">
            {user.displayName || 'Explorer'}
          </span>
          <ChevronDown className="w-4 h-4 text-text-3 shrink-0" />
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLoginDemo}
            className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-surface-2 hover:bg-surface-3 border border-border hover:border-border-strong text-[15px] font-semibold text-text transition-colors shadow-1 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-accent shrink-0" />
            <span>Demo<span className="hidden 2xl:inline"> Explorer</span></span>
          </button>
          <Link
            to="/login"
            className="flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-[15px] font-bold transition-colors shadow-1 whitespace-nowrap"
          >
            <User className="w-4 h-4" />
            <span>Sign In</span>
          </Link>
        </div>
      )}

      {/* Popover Menu */}
      {isOpen && user && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-72 rounded-2xl bg-surface dark:bg-surface-3 border-2 border-border shadow-3 p-2.5 z-50 animate-in fade-in zoom-in-95 duration-150 space-y-2"
        >
          {/* User Info Header */}
          <div className="p-3.5 rounded-xl bg-surface-2 border border-border space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-bold text-text truncate">
                {user.displayName || 'Explorer'}
              </span>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 shrink-0">
                {user.isGuest ? 'Guest Sync' : 'Verified'}
              </span>
            </div>
            <p className="text-sm text-text-3 truncate">
              {user.email || 'Local Storage Active'}
            </p>
          </div>

          {/* Navigation Links */}
          <div className="space-y-1 pt-1">
            <Link
              to="/my-trips"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[15px] font-semibold text-text hover:bg-surface-2 transition-colors"
            >
              <Calendar className="w-4 h-4 text-primary" />
              <span>My Trips & Saved Plans</span>
            </Link>

            <Link
              to="/experiences"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[15px] font-semibold text-text hover:bg-surface-2 transition-colors"
            >
              <BookOpen className="w-4 h-4 text-accent" />
              <span>Traveller Stories</span>
            </Link>
          </div>

          {/* Logout Action */}
          <div className="pt-1.5 border-t border-border">
            <button
              type="button"
              onClick={async () => {
                setIsOpen(false);
                await onLogout();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[15px] font-semibold text-danger hover:bg-danger/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

