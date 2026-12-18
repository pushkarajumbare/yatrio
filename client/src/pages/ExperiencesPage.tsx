import React, { useState } from 'react';
import { 
  BookOpen, 
  PlusCircle, 
  Search, 
  ShieldCheck, 
  Sparkles,
  MessageSquareQuote
} from 'lucide-react';
import { useTrips } from '../context/TripContext.js';
import { ExperienceCard } from '../components/experience/ExperienceCard.js';
import { SubmitExperienceModal } from '../components/experience/SubmitExperienceModal.js';
import { Button } from '../components/ui/Button.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';
import { Input } from '../components/ui/Input.js';
import { Select } from '../components/ui/Select.js';

export const ExperiencesPage: React.FC = () => {
  const { experiences } = useTrips();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDestination, setFilterDestination] = useState('all');
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  const destinations = Array.from(new Set(experiences.map(e => e.destination)));

  const filtered = experiences.filter(exp => {
    const matchesSearch = !searchTerm.trim() || 
      exp.destination.toLowerCase().includes(searchTerm.toLowerCase()) ||
      exp.attractionVisited.toLowerCase().includes(searchTerm.toLowerCase()) ||
      exp.originalText.toLowerCase().includes(searchTerm.toLowerCase()) ||
      exp.userName.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesDest = filterDestination === 'all' || exp.destination.toLowerCase() === filterDestination.toLowerCase();

    return matchesSearch && matchesDest;
  });

  return (
    <div className="space-y-8 pb-16">
      {/* Warm Coral-Emerald Header Band */}
      <div className="bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#C4542A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3.5">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[13px] font-bold uppercase tracking-wider text-[#F4D078]">
              <MessageSquareQuote className="w-4 h-4" />
              <span>Travel Stories & Advice</span>
            </span>
            <h1 className="text-h1 font-display text-white tracking-tight">
              Authentic Traveller Stories
            </h1>
            <p className="text-base sm:text-[18px] text-white/90 max-w-2xl leading-relaxed">
              Real experiences, seasonal advice, packing lessons, and adventure guides shared directly by fellow travellers.
            </p>
          </div>

          <Button
            onClick={() => setShowSubmitModal(true)}
            variant="accent"
            size="lg"
            leftIcon={<PlusCircle className="w-5 h-5" />}
            className="shrink-0 bg-[#F4D078] hover:bg-[#e8be59] text-[#12211C] border-0 shadow-2 rounded-2xl font-bold"
          >
            Share Your Experience
          </Button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">

      {/* Data Integrity Alert */}
      <Card variant="surface-2" padding="md" className="flex items-start space-x-3.5 border-border">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="text-[14.5px]">
          <strong className="block text-text font-bold mb-1">
            Yatrio Data-Integrity Guarantee:
          </strong>
          <p className="text-text-secondary leading-relaxed">
            We preserve all original submissions verbatim. AI extracts structured insights and tags for quick readability, but never alters reported prices, dates, or personal impressions.
          </p>
        </div>
      </Card>

      {/* Search and Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search stories by destination, landmark, or author..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <div>
          <Select
            value={filterDestination}
            onChange={(e) => setFilterDestination(e.target.value)}
            options={[
              { value: 'all', label: 'All Destinations' },
              ...destinations.map(d => ({ value: d, label: d }))
            ]}
          />
        </div>
      </div>

      {/* Experiences Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map(exp => (
          <ExperienceCard key={exp.id} experience={exp} />
        ))}
      </div>

      {filtered.length === 0 && (
        <Card variant="surface" padding="lg" className="text-center py-16 space-y-3">
          <BookOpen className="w-8 h-8 text-text-secondary mx-auto" />
          <h3 className="text-base font-bold font-display text-text">
            No traveller stories match your search
          </h3>
          <p className="text-xs text-text-secondary max-w-sm mx-auto">
            Be the first to share your experience from this destination!
          </p>
          <div className="pt-2">
            <Button
              onClick={() => setShowSubmitModal(true)}
              variant="primary"
              size="sm"
            >
              Share an Experience
            </Button>
          </div>
        </Card>
      )}

      {/* Submit Modal */}
      {showSubmitModal && (
        <SubmitExperienceModal
          onClose={() => setShowSubmitModal(false)}
        />
      )}
      </div>
    </div>
  );
};
