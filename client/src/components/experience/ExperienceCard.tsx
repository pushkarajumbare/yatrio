import React, { useState } from 'react';
import { 
  Sparkles, 
  ThumbsUp, 
  CheckCircle2,
  Calendar,
  Wallet
} from 'lucide-react';
import { TravellerExperience } from '../../types/index.js';
import { Card } from '../ui/Card.js';
import { Badge } from '../ui/Badge.js';
import { Button } from '../ui/Button.js';

interface ExperienceCardProps {
  experience: TravellerExperience;
}

export const ExperienceCard: React.FC<ExperienceCardProps> = ({ experience }) => {
  const [helpfulCount, setHelpfulCount] = useState(experience.helpfulCount);
  const [hasVoted, setHasVoted] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleHelpful = () => {
    if (!hasVoted) {
      setHelpfulCount((prev: number) => prev + 1);
      setHasVoted(true);
    }
  };

  return (
    <Card variant="surface" padding="lg" className="space-y-4 flex flex-col justify-between">
      
      <div className="space-y-4">
        
        {/* Author info & Metadata */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            {experience.userAvatar && !avatarFailed ? (
              <img
                src={experience.userAvatar}
                alt={experience.userName}
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover border border-border bg-surface-2"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-sm">
                {experience.userName[0]}
              </div>
            )}
            <div>
              <h4 className="font-bold text-base sm:text-lg font-ui text-text">
                {experience.userName}
              </h4>
              <p className="text-sm text-text-secondary flex items-center space-x-1.5">
                <span>Visited in {experience.tripMonth} {experience.tripYear}</span>
                <span>•</span>
                <span className="font-mono">Spent ₹{experience.spendingInINR.toLocaleString()}</span>
              </p>
            </div>
          </div>

          <Badge variant="primary" size="md">
            {experience.destination}
          </Badge>
        </div>

        {/* Practical Quick Tags */}
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="px-3 py-1 rounded-lg bg-surface-2 border border-border text-text-secondary">
            Transit: <strong className="text-text font-semibold">{experience.transportMode}</strong>
          </span>
          <span className="px-3 py-1 rounded-lg bg-surface-2 border border-border text-text-secondary">
            Crowds: <strong className="text-text font-semibold">{experience.crowdingLevel}</strong>
          </span>
          <span className="px-3 py-1 rounded-lg bg-primary/15 border border-primary/25 text-primary font-semibold">
            {experience.attractionVisited}
          </span>
        </div>

        {/* Original Unaltered Story */}
        <div className="space-y-3">
          <p className="text-base text-text leading-relaxed">
            "{experience.originalText}"
          </p>

          {(experience.whatWentWell || experience.whatToDoDifferently) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-1">
              {experience.whatWentWell && (
                <div className="p-3.5 rounded-xl bg-success/15 text-success border border-success/25">
                  <strong className="block mb-0.5">Highlight:</strong>
                  <span className="leading-relaxed">{experience.whatWentWell}</span>
                </div>
              )}
              {experience.whatToDoDifferently && (
                <div className="p-3.5 rounded-xl bg-warning/15 text-warning border border-warning/25">
                  <strong className="block mb-0.5">Lesson Learned:</strong>
                  <span className="leading-relaxed">{experience.whatToDoDifferently}</span>
                </div>
              )}
            </div>
          )}

          {experience.personalTips && (
            <p className="text-sm text-text-secondary italic">
              <strong className="text-text not-italic font-semibold">Personal Tip:</strong> {experience.personalTips}
            </p>
          )}
        </div>

        {/* AI-Structured Takeaways (Separated clearly) */}
        {experience.aiStructured && (
          <div className="mt-3 p-4 rounded-2xl bg-surface-2 border border-border space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center space-x-1.5">
                <Sparkles className="w-4 h-4 text-accent" />
                <span>AI-Extracted Insights (Facts Unaltered)</span>
              </span>
              <span className="text-xs text-text-secondary font-medium">
                Audience: {experience.aiStructured.suggestedAudience}
              </span>
            </div>
            
            <p className="text-[15px] text-text font-medium leading-relaxed">
              {experience.aiStructured.summary}
            </p>

            <ul className="text-sm space-y-1.5 text-text-secondary">
              {experience.aiStructured.keyTakeaways.map((takeaway: string, idx: number) => (
                <li key={idx} className="flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{takeaway}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-2 pt-1.5">
              {experience.aiStructured.tags.map((tag: string, tIdx: number) => (
                <span key={tIdx} className="text-xs px-2.5 py-0.5 rounded-full bg-surface text-text-secondary border border-border font-medium">
                  #{tag}
                </span>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Helpful button */}
      <div className="pt-3.5 border-t border-border flex items-center justify-between text-sm">
        <span className="text-text-secondary">
          Unaltered community submission
        </span>
        <button
          onClick={handleHelpful}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl border-2 text-sm font-bold transition-all ${
            hasVoted
              ? 'bg-primary border-primary text-on-primary shadow-glow-primary'
              : 'border-border text-text hover:bg-surface-2'
          }`}
        >
          <ThumbsUp className={`w-4 h-4 ${hasVoted ? 'fill-current' : ''}`} />
          <span>Helpful ({helpfulCount})</span>
        </button>
      </div>

    </Card>
  );
};
