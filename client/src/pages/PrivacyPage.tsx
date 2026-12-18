import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';

export const PrivacyPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      
      <div className="space-y-3">
        <Badge variant="primary" size="md" icon={<ShieldCheck className="w-3.5 h-3.5" />}>
          User Privacy & Data Ethics
        </Badge>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-text tracking-tight">
          Privacy Policy
        </h1>
        <p className="text-xs text-text-secondary">
          Last updated: October 2026 • Yatrio Travel Platform
        </p>
      </div>

      <Card variant="surface" padding="lg" className="space-y-6 text-sm text-text-secondary leading-relaxed">
        
        <div>
          <h2 className="text-base font-bold font-display text-text mb-2">
            1. Overview & Data Minimization
          </h2>
          <p>
            Yatrio is committed to responsible, transparent travel planning. You may explore destinations, view weather forecasts, and generate sample itineraries without registering an account. When you voluntarily sign up via Firebase, we only store essential profile identifiers (display name and email).
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold font-display text-text mb-2">
            2. AI Processing with Gemini
          </h2>
          <p>
            When generating itineraries or structuring community experiences, prompts sent to Google Gemini only contain trip logistics (dates, destinations, style preferences) and the text of your submitted travel notes. We never transmit sensitive personal information, payment credentials, or device biometric data to AI model providers.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold font-display text-text mb-2">
            3. Traveller Stories & Data Integrity
          </h2>
          <p>
            When you publish a travel experience on Yatrio, you retain full ownership of your content. We preserve your original, unedited text verbatim. AI structured fields (tags and summaries) are generated as supplementary aids and never overwrite your factual statements.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold font-display text-text mb-2">
            4. Local Storage & Account Deletion
          </h2>
          <p>
            Guests have their trips stored securely in their local browser storage. Registered users can delete their saved itineraries and account data at any time from their dashboard or by clearing their browser cache.
          </p>
        </div>

      </Card>

    </div>
  );
};
