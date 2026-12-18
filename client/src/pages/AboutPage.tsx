import React from 'react';
import { Compass, Sparkles, Heart, Shield, Users, MapPin } from 'lucide-react';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';

export const AboutPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      
      <div className="text-center space-y-3">
        <Badge variant="primary" size="md" icon={<Compass className="w-3.5 h-3.5" />}>
          Our Story & Philosophy
        </Badge>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-text tracking-tight">
          About Yatrio
        </h1>
        <p className="text-sm sm:text-base text-text-secondary max-w-xl mx-auto leading-relaxed">
          "Your Journey. Your Way." — Reimagining travel planning with transparency, beauty, and authentic intelligence.
        </p>
      </div>

      <Card variant="surface" padding="lg" className="space-y-6 text-sm text-text-secondary leading-relaxed">
        
        <div>
          <h2 className="text-xl font-bold font-display text-text mb-2">
            Why We Built Yatrio
          </h2>
          <p>
            Travel planning across India has traditionally been fragmented. Travellers either face static blog posts with outdated prices, or commercial booking engines pushing aggressive commissions and deceptive "only 1 room left" timers.
          </p>
          <p className="mt-2">
            Yatrio was created as an honest, student-accessible travel companion. We combine editorial-grade aesthetics with genuine AI clustering—generating itineraries that account for real daylight hours, actual distances, and sensible budgets.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border">
          <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
            <h3 className="font-bold text-text flex items-center space-x-2">
              <Shield className="w-4 h-4 text-primary" />
              <span>Honest Information</span>
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              No simulated bookings or invented availability. Live Open-Meteo forecasts and direct links to authorized heritage monuments.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
            <h3 className="font-bold text-text flex items-center space-x-2">
              <Users className="w-4 h-4 text-primary" />
              <span>Community-Led Truths</span>
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              Unaltered stories from real students and solo explorers sharing what worked and what to avoid.
            </p>
          </div>
        </div>

      </Card>

    </div>
  );
};
