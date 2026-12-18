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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-10 border-b border-border">
          {/* Brand Info */}
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0E3B2F] via-[#0F8E63] to-[#0DB09F] ring-1 ring-white/25 text-white flex items-center justify-center shadow-1">
                <Compass className="w-5 h-5 text-[#FBBF24]" strokeWidth={2.2} />
              </div>
              <div>
                <span className="text-2xl font-bold font-display tracking-tight text-text block leading-none">
                  Yatrio
                </span>
                <span className="text-xs font-semibold text-primary">Your Journey. Your Way.</span>
              </div>
            </Link>
            <p className="text-[15.5px] text-text-secondary leading-relaxed">
              Discover new places, experience different cultures, and create journeys worth remembering. Your next adventure is closer than you think.
            </p>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 text-primary text-[13px] font-bold border border-primary/25">
              <Sparkles className="w-4 h-4 text-accent" />
              <span>100% Free • Commission-Free • Open-Source Powered</span>
            </div>
          </div>

          {/* Explore & Tools */}
          <div className="space-y-4">
            <h4 className="text-[15px] font-ui font-bold uppercase tracking-wider text-text">
              Platform Features
            </h4>
            <ul className="space-y-3 text-[15.5px] text-text-secondary">
              <li>
                <Link to="/explore" className="hover:text-primary inline-flex items-center gap-2.5 transition-colors font-medium">
                  <Compass className="w-4 h-4 text-tropical" strokeWidth={2.1} />
                  <span>Explore Destinations</span>
                </Link>
              </li>
              <li>
                <Link to="/planner" className="hover:text-primary inline-flex items-center gap-2.5 transition-colors font-medium">
                  <Map className="w-4 h-4 text-primary" strokeWidth={2.1} />
                  <span>AI Trip Planner</span>
                </Link>
              </li>
              <li>
                <Link to="/budget" className="hover:text-primary inline-flex items-center gap-2.5 transition-colors font-medium">
                  <Wallet className="w-4 h-4 text-golden" strokeWidth={2.1} />
                  <span>Budget Calculator</span>
                </Link>
              </li>
              <li>
                <Link to="/stay-food" className="hover:text-primary inline-flex items-center gap-2.5 transition-colors font-medium">
                  <BedDouble className="w-4 h-4 text-sky-brand" strokeWidth={2.1} />
                  <span>Stay & Food Guide</span>
                </Link>
              </li>
              <li>
                <Link to="/experiences" className="hover:text-primary inline-flex items-center gap-2.5 transition-colors font-medium">
                  <BookOpen className="w-4 h-4 text-coral" strokeWidth={2.1} />
                  <span>Travel Stories</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Featured Travel Corridors */}
          <div className="space-y-4">
            <h4 className="text-[15px] font-ui font-bold uppercase tracking-wider text-text">
              Featured Corridors
            </h4>
            <ul className="space-y-3 text-[15.5px] text-text-secondary font-medium">
              <li><Link to="/destinations/pune" className="hover:text-primary transition-colors">Pune ↔ Mumbai Ghats</Link></li>
              <li><Link to="/destinations/varanasi" className="hover:text-primary transition-colors">Varanasi Ganga Ghats</Link></li>
              <li><Link to="/destinations/goa" className="hover:text-primary transition-colors">Goa Coastlines & Forts</Link></li>
              <li><Link to="/destinations/manali" className="hover:text-primary transition-colors">Manali Alpine Valley</Link></li>
              <li><Link to="/destinations/jaipur" className="hover:text-primary transition-colors">Jaipur Pink Stone Havelis</Link></li>
              <li><Link to="/destinations/kerala" className="hover:text-primary transition-colors">Munnar & Alleppey Backwaters</Link></li>
            </ul>
          </div>

          {/* Company & Integrations */}
          <div className="space-y-4">
            <h4 className="text-[15px] font-ui font-bold uppercase tracking-wider text-text">
              Data Integrations & Legal
            </h4>
            <p className="text-[15px] text-text-secondary leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <span>
                Live forecasts powered by Open-Meteo, geocoding & routing via Geoapify & Leaflet, and conversational planning by Google Gemini.
              </span>
            </p>
            <ul className="space-y-2.5 text-[15px] text-text-secondary font-medium pt-1">
              <li><Link to="/about" className="hover:text-primary transition-colors">About Yatrio</Link></li>
              <li><Link to="/privacy" className="hover:text-primary transition-colors">Privacy Practices</Link></li>
              <li><Link to="/terms" className="hover:text-primary transition-colors">Terms of Service</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-sm text-text-muted gap-3">
          <p>© {new Date().getFullYear()} Yatrio — Your Journey. Your Way. Collect moments, not just miles.</p>
          <div className="flex items-center gap-1.5">
            <span>Crafted for curious travellers</span>
            <Heart className="w-4 h-4 text-[#F47769] fill-[#F47769] inline" />
          </div>
        </div>
      </div>
    </footer>
  );
};
