import React from 'react';
import { FileText } from 'lucide-react';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';

export const TermsPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      
      <div className="space-y-3">
        <Badge variant="primary" size="md" icon={<FileText className="w-3.5 h-3.5" />}>
          Agreement
        </Badge>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-text tracking-tight">
          Terms of Service
        </h1>
        <p className="text-xs text-text-secondary">
          Effective Date: October 2026
        </p>
      </div>

      <Card variant="surface" padding="lg" className="space-y-6 text-sm text-text-secondary leading-relaxed">
        
        <div>
          <h2 className="text-base font-bold font-display text-text mb-2">
            1. Nature of the Service
          </h2>
          <p>
            Yatrio is an informational and planning platform. Estimated budgets, travel times, and AI recommendations are provided for guidance and planning convenience. They do not constitute guaranteed commercial contracts, transit bookings, or hotel reservations.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold font-display text-text mb-2">
            2. User Conduct & Community Guidelines
          </h2>
          <p>
            When sharing stories, reviews, or participating in group trip planning, you agree to submit truthful, non-defamatory, and safe information. Commercial spam, promotional affiliate abuse, and misleading content are prohibited.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold font-display text-text mb-2">
            3. Third-Party Integrations
          </h2>
          <p>
            Weather data is served via Open-Meteo. Maps and geocoding are powered by Leaflet, OpenStreetMap, and Geoapify. All external links point to third-party properties and services subject to their own respective terms.
          </p>
        </div>

      </Card>

    </div>
  );
};
