import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Calendar, Heart, ArrowUpRight, Sparkles } from 'lucide-react';
import { Destination } from '../../types/index.js';
import { useTrips } from '../../context/TripContext.js';
import { Button, Badge } from '../ui/index.js';

interface DestinationCardProps {
  destination: Destination;
}

export const DestinationCard: React.FC<DestinationCardProps> = ({ destination }) => {
  const { isFavorite, toggleFavorite } = useTrips();
  const favorited = isFavorite(destination.id);
  const attractionCount = destination.attractions?.length || 0;
  const currencyPrefix = destination.name === 'Paris' ? '€' : destination.name === 'London' ? '£' : '₹';

  return (
    <article className="group relative bg-surface rounded-3xl overflow-hidden border border-border shadow-elevation-sm hover:shadow-elevation-lg hover:border-primary/40 transition-all duration-300 flex flex-col hover:-translate-y-1">
      
      {/* Visual Image Container */}
      <div className="relative h-60 sm:h-64 w-full overflow-hidden bg-surface-2">
        <img
          src={destination.heroImage}
          alt={destination.name}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80';
          }}
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 ease-out"
          loading="lazy"
        />
        {/* Clean contrast vignette only at bottom/top edges */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10 transition-colors pointer-events-none" />

        {/* Top Badges */}
        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 text-xs font-bold tracking-wider uppercase rounded-full bg-surface/95 text-text backdrop-blur-md border border-border shadow-1">
              {destination.region}
            </span>
            <span className="px-3 py-1 text-xs font-bold tracking-wide capitalize rounded-full bg-primary text-on-primary backdrop-blur-md shadow-1">
              {destination.budgetTier}
            </span>
          </div>

          {/* Favorite Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(destination.id);
            }}
            aria-label="Save to favorites"
            className={`pointer-events-auto p-2.5 rounded-full backdrop-blur-md transition-all active:scale-90 border ${
              favorited
                ? 'bg-danger text-white border-danger shadow-1'
                : 'bg-black/45 hover:bg-black/75 text-white border-white/20'
            }`}
          >
            <Heart className={`w-4 h-4 transition-transform ${favorited ? 'fill-white scale-110' : ''}`} />
          </button>
        </div>

        {/* Bottom Destination Title & Micro Info */}
        <div className="absolute bottom-3.5 left-4 right-4 text-white pointer-events-none">
          <div className="flex items-center gap-1.5 text-[13px] text-amber-300 font-semibold mb-1">
            <MapPin className="w-4 h-4 shrink-0" />
            <span className="tracking-wide">{destination.state}</span>
            {attractionCount > 0 && (
              <>
                <span className="text-white/50">•</span>
                <span className="text-white/90">{attractionCount} Verified Stops</span>
              </>
            )}
          </div>
          <h3 className="text-[22px] sm:text-2xl font-bold font-display tracking-tight text-white group-hover:text-amber-300 transition-colors leading-tight">
            {destination.name}
          </h3>
        </div>
      </div>

      {/* Card Content & Highlights */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        
        <div className="space-y-2">
          <p className="text-sm font-semibold text-primary line-clamp-1 italic">
            "{destination.tagline}"
          </p>
          <p className="text-[15px] sm:text-base text-text-secondary line-clamp-2 leading-relaxed">
            {destination.description}
          </p>
        </div>

        {/* Season & Budget Indicator Bar */}
        <div className="pt-3.5 border-t border-border-subtle flex items-center justify-between text-sm">
          <div className="flex items-center space-x-2 text-text-muted min-w-0">
            <Calendar className="w-4 h-4 text-primary shrink-0" />
            <span className="truncate font-medium">{destination.bestSeason}</span>
          </div>
          <div className="text-right shrink-0 ml-2">
            <span className="block text-xs text-text-muted uppercase tracking-wider font-semibold">From</span>
            <span className="text-[15px] font-bold font-mono text-text">
              {currencyPrefix}{destination.estimatedCostPerDay.budget.toLocaleString('en-IN')}<span className="text-xs font-normal text-text-muted">/day</span>
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <Link
            to={`/destinations/${destination.id}`}
            className="flex items-center justify-center space-x-1.5 py-2.5 px-3.5 min-h-[44px] rounded-xl border-2 border-border text-[15px] font-bold text-text hover:bg-surface-2 hover:border-border-strong transition-all"
          >
            <span>Explore</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>
          <Link
            to={`/planner?destination=${encodeURIComponent(destination.name)}&lat=${destination.coordinates.lat}&lng=${destination.coordinates.lng}`}
            className="flex items-center justify-center space-x-1.5 py-2.5 px-3.5 min-h-[44px] rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-[15px] font-bold shadow-1 transition-all"
          >
            <Sparkles className="w-4 h-4 text-amber-300 dark:text-[#091612]" />
            <span>Plan Trip</span>
          </Link>
        </div>

      </div>

    </article>
  );
};
