import React, { useState } from 'react';
import { X, Sparkles, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useTrips } from '../../context/TripContext.js';
import { structureExperience } from '../../lib/api.js';
import { TravellerExperience } from '../../types/index.js';
import { Button } from '../ui/Button.js';
import { Input } from '../ui/Input.js';
import { Select } from '../ui/Select.js';
import { Textarea } from '../ui/Textarea.js';

interface SubmitExperienceModalProps {
  onClose: () => void;
  defaultDestination?: string;
}

export const SubmitExperienceModal: React.FC<SubmitExperienceModalProps> = ({
  onClose,
  defaultDestination = ''
}) => {
  const { user } = useAuth();
  const { addExperience } = useTrips();

  const [destination, setDestination] = useState(defaultDestination || 'Varanasi');
  const [attractionVisited, setAttractionVisited] = useState('');
  const [tripMonth, setTripMonth] = useState('March');
  const [tripYear, setTripYear] = useState(2026);
  const [spendingInINR, setSpendingInINR] = useState(3500);
  const [transportMode, setTransportMode] = useState('Train & Local E-Rickshaw');
  const [crowdingLevel, setCrowdingLevel] = useState<'Low' | 'Moderate' | 'High' | 'Overcrowded'>('Moderate');
  const [originalText, setOriginalText] = useState('');
  const [whatWentWell, setWhatWentWell] = useState('');
  const [whatToDoDifferently, setWhatToDoDifferently] = useState('');
  const [personalTips, setPersonalTips] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalText.trim() || !destination.trim() || !attractionVisited.trim()) {
      setErrorMsg('Please fill in the required fields (Destination, Attraction, and Experience).');
      return;
    }
    if (!consentConfirmed) {
      setErrorMsg('Please confirm ownership and consent to share your experience.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      // Structure with AI
      const aiStructured = await structureExperience(originalText, destination);

      const newExp: TravellerExperience = {
        id: `exp-${Date.now()}`,
        userId: user?.uid || `guest-${Date.now()}`,
        userName: user?.displayName || 'Anonymous Explorer',
        userAvatar: user?.photoURL || undefined,
        destination,
        attractionVisited,
        tripMonth,
        tripYear: Number(tripYear),
        spendingInINR: Number(spendingInINR),
        transportMode,
        crowdingLevel,
        originalText,
        whatWentWell,
        whatToDoDifferently,
        personalTips,
        createdAt: new Date().toISOString(),
        isAiStructured: true,
        aiStructured,
        helpfulCount: 0
      };

      addExperience(newExp);
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to submit experience. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-surface rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-3 border border-border p-6 md:p-8 space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h3 className="text-xl font-bold font-display text-text">
              Share Your Real Travel Experience
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Help fellow travellers plan realistically with verified, unaltered first-hand tips.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-text-secondary hover:text-text hover:bg-surface-2 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-danger/10 text-danger text-xs flex items-center space-x-2.5 border border-danger/20">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Destination *"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Varanasi, Goa, Manali"
              required
            />
            <Input
              label="Attraction / Area Explored *"
              value={attractionVisited}
              onChange={(e) => setAttractionVisited(e.target.value)}
              placeholder="e.g. Assi Ghat Sunrise & Old Chowk"
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Select
              label="Month"
              value={tripMonth}
              onChange={(e) => setTripMonth(e.target.value)}
              options={['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map(m => ({
                value: m,
                label: m
              }))}
            />
            <Input
              label="Approx. Spend (₹)"
              type="number"
              value={spendingInINR}
              onChange={(e) => setSpendingInINR(Number(e.target.value))}
            />
            <Select
              label="Crowd Level"
              value={crowdingLevel}
              onChange={(e) => setCrowdingLevel(e.target.value as any)}
              options={[
                { value: 'Low', label: 'Low' },
                { value: 'Moderate', label: 'Moderate' },
                { value: 'High', label: 'High' },
                { value: 'Overcrowded', label: 'Overcrowded' },
              ]}
            />
          </div>

          <Input
            label="Primary Transit Method"
            value={transportMode}
            onChange={(e) => setTransportMode(e.target.value)}
            placeholder="e.g. Rented Scooter / Auto / Local Bus"
          />

          <div>
            <Textarea
              label="Your Unvarnished Story & Experience *"
              rows={4}
              value={originalText}
              onChange={(e) => setOriginalText(e.target.value)}
              placeholder="Share what happened, exact prices paid, navigation details, and realistic expectations..."
              required
            />
            <p className="text-[11px] text-text-secondary mt-1">
              Notice: Yatrio preserves your original text without AI modification.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="What went really well?"
              value={whatWentWell}
              onChange={(e) => setWhatWentWell(e.target.value)}
              placeholder="e.g. Beautiful sunrise boat ride"
            />
            <Input
              label="What would you do differently?"
              value={whatToDoDifferently}
              onChange={(e) => setWhatToDoDifferently(e.target.value)}
              placeholder="e.g. Book trains earlier to avoid waitlist"
            />
          </div>

          <Input
            label="Actionable tip for next travellers"
            value={personalTips}
            onChange={(e) => setPersonalTips(e.target.value)}
            placeholder="e.g. Always negotiate the return auto fare before heading to remote viewpoints"
          />

          {/* Consent Checkbox */}
          <div className="flex items-start space-x-2.5 pt-2">
            <input
              type="checkbox"
              id="consent"
              checked={consentConfirmed}
              onChange={(e) => setConsentConfirmed(e.target.checked)}
              className="mt-1 rounded text-primary focus:ring-primary/40"
            />
            <label htmlFor="consent" className="text-xs text-text-secondary leading-relaxed cursor-pointer select-none">
              I confirm this is my genuine personal experience. I consent to Yatrio displaying this story and extracting structured takeaways with AI while preserving my original submission.
            </label>
          </div>

          <div className="pt-4 border-t border-border flex justify-end space-x-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              isLoading={isSubmitting}
              leftIcon={<Sparkles className="w-4 h-4 text-accent" />}
            >
              Publish Experience
            </Button>
          </div>

        </form>

      </div>
    </div>
  );
};
