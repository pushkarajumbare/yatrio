import React from 'react';
import { Link } from 'react-router-dom';
import {
  Compass,
  Map,
  Wallet,
  BedDouble,
  Utensils,
  BookOpen,
  Sparkles,
  Heart,
  ShieldCheck
} from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="relative bg-surface border-t border-border mt-16 transition-colors">
      <div
        className="h-1.5 w-full"
        style={{ background: 'linear-gradient(90deg, #0E3B2F 0%, #0DB09F 28%, #2594DC 55%, #E85D22 80%, #EAA30E 100%)' }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-border">
          {/* Brand Info */}
          <div className="space-y-3">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#0E3B2F] via-[#0F8E63] to-[#0DB09F] ring-1 ring-white/25 text-white flex items-center justify-center shadow-1">
                <Compass className="w-5 h-5 text-[#FBBF24]" strokeWidth={2.2} />
              </div>
              <div>
                <span className="text-xl font-bold font-display tracking-tight text-text block leading-none">
                  Yatrio
                </span>
                <span className="text-xs font-semibold text-primary">Your Journey. Your Way.</span>
              </div>
            </Link>
            <p className="text-sm text-text-secondary leading-relaxed max-w-sm">
              Discover extraordinary places, customize verified itineraries, and travel commission-free.
            </p>
          </div>

          {/* Platform Navigation */}
          <div className="space-y-3">
            <h4 className="text-xs font-ui font-bold uppercase tracking-wider text-text-muted">
              Platform & Features
            </h4>
            <ul className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm text-text-secondary">
              <li>
                <Link to="/explore" className="hover:text-primary inline-flex items-center gap-2 transition-colors font-medium">
                  <Compass className="w-3.5 h-3.5 text-tropical" />
                  <span>Explore</span>
                </Link>
              </li>
              <li>
                <Link to="/planner" className="hover:text-primary inline-flex items-center gap-2 transition-colors font-medium">
                  <Map className="w-3.5 h-3.5 text-primary" />
                  <span>AI Planner</span>
                </Link>
              </li>
              <li>
                <Link to="/budget" className="hover:text-primary inline-flex items-center gap-2 transition-colors font-medium">
                  <Wallet className="w-3.5 h-3.5 text-golden" />
                  <span>Budget</span>
                </Link>
              </li>
              <li>
                <Link to="/stay-food" className="hover:text-primary inline-flex items-center gap-2 transition-colors font-medium">
                  <BedDouble className="w-3.5 h-3.5 text-sky-brand" />
                  <span>Stays & Food</span>
                </Link>
              </li>
              <li>
                <Link to="/experiences" className="hover:text-primary inline-flex items-center gap-2 transition-colors font-medium">
                  <BookOpen className="w-3.5 h-3.5 text-coral" />
                  <span>Stories</span>
                </Link>
              </li>
              <li>
                <Link to="/my-trips" className="hover:text-primary inline-flex items-center gap-2 transition-colors font-medium">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span>My Trips</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Privacy, Terms & Attribution */}
          <div className="space-y-3">
            <h4 className="text-xs font-ui font-bold uppercase tracking-wider text-text-muted">
              Legal & Attribution
            </h4>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-text-secondary font-medium">
              <Link to="/about" className="hover:text-primary transition-colors">About</Link>
              <Link to="/privacy" className="hover:text-primary transition-colors">Privacy</Link>
              <Link to="/terms" className="hover:text-primary transition-colors">Terms</Link>
            </div>
            <p className="text-xs text-text-muted leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span>
                Forecasts via Open-Meteo, maps & geocoding via Geoapify & OpenStreetMap, AI by Google Gemini.
              </span>
            </p>
          </div>
        </div>

        <div className="pt-5 flex flex-col sm:flex-row items-center justify-between text-xs text-text-muted gap-2">
          <p>© {new Date().getFullYear()} Yatrio — Your Journey. Your Way.</p>
          <div className="flex items-center gap-1.5">
            <span>Crafted for curious travellers</span>
            <Heart className="w-3.5 h-3.5 text-[#F47769] fill-[#F47769] inline" />
          </div>
        </div>
      </div>
    </footer>
  );
};
