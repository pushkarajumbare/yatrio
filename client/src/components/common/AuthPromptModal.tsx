import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, LogIn, UserPlus, X } from 'lucide-react';
import { Button } from '../ui/Button.js';
import { PendingAuthActionType, setPendingAuthAction } from '../../lib/authRedirect.js';

interface AuthPromptModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  actionType: PendingAuthActionType;
  returnTo: string;
  payload?: any;
}

export const AuthPromptModal: React.FC<AuthPromptModalProps> = ({
  open,
  onClose,
  title = 'Save Your Journey with a Free Account',
  message = 'Create a free Yatrio account to save this trip and access it anytime.',
  actionType,
  returnTo,
  payload,
}) => {
  const navigate = useNavigate();

  if (!open) return null;

  const goAuth = (path: '/login' | '/signup') => {
    setPendingAuthAction({
      returnTo,
      actionType,
      label: title,
      payload,
    });
    onClose();
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-prompt-title"
    >
      <div className="bg-surface text-text border border-border rounded-3xl shadow-3 max-w-md w-full p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close prompt"
          className="absolute top-4 right-4 p-1.5 rounded-xl text-text-muted hover:text-text hover:bg-surface-2"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-11 h-11 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>

        <div className="space-y-1.5">
          <h3 id="auth-prompt-title" className="text-xl font-bold font-display text-text">
            {title}
          </h3>
          <p className="text-sm text-text-secondary leading-relaxed">{message}</p>
          <p className="text-xs text-text-muted">
            Your current itinerary, selected attractions, and budget remain preserved while you sign in.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <Button type="button" variant="primary" className="flex-1" onClick={() => goAuth('/login')}>
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </Button>
          <Button type="button" variant="outline" className="flex-1" onClick={() => goAuth('/signup')}>
            <UserPlus className="w-4 h-4" />
            <span>Create Account</span>
          </Button>
        </div>
      </div>
    </div>
  );
};
