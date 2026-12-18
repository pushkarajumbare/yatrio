import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Compass, Eye, EyeOff, Sparkles, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { Card } from '../components/ui/Card.js';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { getPendingAuthAction } from '../lib/authRedirect.js';

interface LoginPageProps {
  initialResetMode?: boolean;
}

export const LoginPage: React.FC<LoginPageProps> = ({ initialResetMode = false }) => {
  const navigate = useNavigate();
  const { loginWithEmail, resetPassword, loginAsDemoUser, continueAsGuest } = useAuth();
  const pendingAction = getPendingAuthAction();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(initialResetMode);
  const [resetSuccess, setResetSuccess] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (resetMode) {
      if (!cleanEmail) {
        setError('Please enter your account email address.');
        return;
      }
      setSubmitting(true);
      setError('');
      setResetSuccess('');
      try {
        await resetPassword(cleanEmail);
        setResetSuccess(`Password reset email sent to ${cleanEmail}. Check your inbox.`);
      } catch (err: any) {
        setError(err.message || 'Unable to send reset email.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!cleanEmail || !password) {
      setError('Please provide your email and password.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await loginWithEmail(cleanEmail, password);
      navigate(pendingAction?.returnTo || '/my-trips');
    } catch (err: any) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = () => {
    loginAsDemoUser();
    navigate(pendingAction?.returnTo || '/my-trips');
  };

  const handleGuest = () => {
    continueAsGuest();
    navigate('/');
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Card variant="surface" padding="none" className="max-w-4xl w-full shadow-3 border-border overflow-hidden grid grid-cols-1 md:grid-cols-2">

        {/* Left Side: Travel Photo Banner */}
        <div className="relative hidden md:block bg-gradient-to-br from-[#0D3B2E] via-[#123D32] to-[#1A6350]">
          <img
            src="https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1000&q=80"
            alt="Travel India"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0'; }}
            className="w-full h-full object-cover filter brightness-[0.8]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#091A16]/95 via-[#091A16]/45 to-transparent flex flex-col justify-end p-8 text-white">
            <span className="text-accent text-xs font-bold uppercase tracking-wider">
              Your Journey. Your Way.
            </span>
            <h2 className="text-2xl font-bold font-display text-white mt-1">
              Rediscover India with Intelligent Precision
            </h2>
            <p className="text-xs text-white/80 mt-2 leading-relaxed">
              Sign in to synchronize your itineraries, group votes, and favourite destinations across all devices.
            </p>
          </div>
        </div>

        {/* Right Side: Form */}
        <div className="p-8 sm:p-10 flex flex-col justify-between space-y-6">

          <div className="space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-primary text-on-primary flex items-center justify-center mb-3 shadow-1">
              <Compass className="w-6 h-6" />
            </div>
            <h1 className="text-3xl font-bold font-display text-text">
              {resetMode ? 'Reset Password' : 'Sign in to Yatrio'}
            </h1>
            <p className="text-[15px] text-text-secondary">
              {resetMode
                ? 'Enter your email address and we will send you a Firebase password reset link.'
                : 'Welcome back. Enter your credentials or explore as guest.'}
            </p>
          </div>

          {pendingAction && !resetMode && (
            <div className="p-3 rounded-xl bg-primary/10 text-primary text-xs border border-primary/25 font-medium">
              Sign in to continue: <strong>{pendingAction.label}</strong> (your guest plan stays preserved).
            </div>
          )}

          {resetSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center space-x-2.5 border border-emerald-500/25">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{resetSuccess}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-danger/10 text-danger text-xs flex items-center space-x-2.5 border border-danger/20">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <Input
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              required
            />

            {!resetMode && (
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[14px] font-semibold text-text-2 select-none">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setError('');
                      setResetSuccess('');
                    }}
                    className="text-xs text-primary hover:underline font-medium"
                  >
                    Forgot?
                  </button>
                </div>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              disabled={submitting}
              isLoading={submitting}
              className="w-full h-11"
            >
              {resetMode ? 'Send Password Reset Link' : 'Sign In'}
            </Button>

            {resetMode && (
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setError('');
                  setResetSuccess('');
                }}
                className="w-full py-1.5 text-xs font-semibold text-primary hover:underline flex items-center justify-center gap-1"
              >
                <span>Back to Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {/* Quick Demo and Guest options */}
          <div className="pt-2 border-t border-border space-y-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleDemo}
              leftIcon={<Sparkles className="w-4 h-4 text-accent" />}
              className="w-full text-xs font-bold"
            >
              One-Click Demo Account Login
            </Button>

            <button
              type="button"
              onClick={handleGuest}
              className="w-full py-2 rounded-xl text-text-secondary hover:text-text font-medium text-xs transition-colors"
            >
              Continue Browsing as Guest
            </button>
          </div>

          <div className="text-center text-xs text-text-secondary">
            Don't have an account?{' '}
            <Link to="/signup" className="font-bold text-primary hover:underline">
              Create an account
            </Link>
          </div>

        </div>

      </Card>
    </div>
  );
};
