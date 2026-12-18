import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Compass, Eye, EyeOff, Sparkles, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { Card } from '../components/ui/Card.js';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { getPendingAuthAction } from '../lib/authRedirect.js';

export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const { signupWithEmail } = useAuth();
  const pendingAction = getPendingAuthAction();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName || !cleanEmail || !password) {
      setError('Please fill in all required fields.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password should be at least 6 characters.');
      return;
    }
    if (!termsAccepted) {
      setError('Please accept terms and privacy policy.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await signupWithEmail(cleanEmail, password, cleanName);
      navigate(pendingAction?.returnTo || '/my-trips');
    } catch (err: any) {
      setError(err.message || 'Failed to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Card variant="surface" padding="none" className="max-w-4xl w-full shadow-3 border-border overflow-hidden grid grid-cols-1 md:grid-cols-2">
        
        {/* Left Side: Photo */}
        <div className="relative hidden md:block bg-gradient-to-br from-[#123D32] via-[#1A5848] to-[#0E8A7C]">
          <img
            src="https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1000&q=80"
            alt="Yatrio India Heritage"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0'; }}
            className="w-full h-full object-cover filter brightness-[0.8]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#091A16]/95 via-[#091A16]/45 to-transparent flex flex-col justify-end p-8 text-white">
            <span className="text-accent text-xs font-bold uppercase tracking-wider">
              Join the Community
            </span>
            <h2 className="text-2xl font-bold font-display text-white mt-1">
              Start Planning Your Journey Your Way
            </h2>
            <p className="text-xs text-white/80 mt-2 leading-relaxed">
              Create itineraries, customize budgets, vote on group activities, and share real traveller lessons.
            </p>
          </div>
        </div>

        {/* Right Side: Form */}
        <div className="p-8 sm:p-10 flex flex-col justify-between space-y-6">
          
          <div className="space-y-1.5">
            <div className="w-11 h-11 rounded-2xl bg-primary text-on-primary flex items-center justify-center mb-2 shadow-1">
              <Compass className="w-6 h-6" />
            </div>
            <h1 className="text-3xl font-bold font-display text-text">
              Create Your Account
            </h1>
            <p className="text-[15px] text-text-secondary">
              Free forever. No credit card required.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-danger/10 text-danger text-xs flex items-center space-x-2.5 border border-danger/20">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <Input
              label="Full Name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Sharma"
              required
            />

            <Input
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              required
            />

            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 chars"
                required
              />
              <Input
                label="Confirm Password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                required
              />
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <input
                type="checkbox"
                id="terms"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="rounded text-primary focus:ring-primary/40"
              />
              <label htmlFor="terms" className="text-xs text-text-secondary select-none cursor-pointer">
                I agree to the <Link to="/terms" className="underline text-primary">Terms</Link> and <Link to="/privacy" className="underline text-primary">Privacy Policy</Link>
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={submitting}
              isLoading={submitting}
              className="w-full h-11"
            >
              Create Account
            </Button>
          </form>

          <div className="pt-2 border-t border-border text-center text-xs text-text-secondary">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-primary hover:underline">
              Sign In
            </Link>
          </div>

        </div>

      </Card>
    </div>
  );
};
