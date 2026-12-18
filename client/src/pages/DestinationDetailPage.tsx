import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  MapPin, 
  Calendar, 
  Sparkles, 
  Heart, 
  Share2, 
  Clock, 
  Info, 
  CheckCircle2, 
  ChevronRight,
  ShieldCheck,
  Compass,
  ArrowRight
} from 'lucide-react';
import { Destination, Attraction } from '../types/index.js';
import { INITIAL_DESTINATIONS, INITIAL_EXPERIENCES } from '../data/mockData.js';
import { getDestinationById } from '../lib/api.js';
import { WeatherWidget } from '../components/destination/WeatherWidget.js';
import { LeafletMap, MapMarkerItem } from '../components/map/LeafletMap.js';
import { PlaceDetailPanel, PlaceDetailSeed, markerToDetailSeed } from '../components/map/PlaceDetailPanel.js';
import { buildGoogleMapsSearchUrl } from '../lib/googleMaps.js';
import { ExperienceCard } from '../components/experience/ExperienceCard.js';
import { useTrips } from '../context/TripContext.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';
import { Button } from '../components/ui/Button.js';

export const DestinationDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [destination, setDestination] = useState<Destination | null>(null);
  const [loading, setLoading] = useState(true);
  const [copySuccess, setCopySuccess] = useState(false);
  const [detailPlace, setDetailPlace] = useState<PlaceDetailSeed | null>(null);
  const { isFavorite, toggleFavorite } = useTrips();

  useEffect(() => {
    let mounted = true;
    async function fetchDest() {
      if (!id) return;
      setLoading(true);
      try {
        const found = await getDestinationById(id);
        if (mounted && found) {
          setDestination(found);
        } else if (mounted) {
          const formatted = id.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          setDestination({
            id: id.toLowerCase(),
            name: formatted,
            state: 'Global',
            region: 'West',
            tagline: `Unforgettable journeys across ${formatted}`,
            description: `Explore the vibrant culture, scenery, and landmarks of ${formatted}.`,
            heroImage: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1600&q=80',
            gallery: ['https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=80'],
            coordinates: { lat: 18.5204, lng: 73.8567 },
            bestSeason: 'October to March',
            idealDurationDays: '3 Days',
            budgetTier: 'moderate',
            estimatedCostPerDay: { budget: 1500, moderate: 3500, luxury: 8000 },
            tags: ['Heritage', 'Scenic', 'Culture'],
            attractions: [],
            practicalTips: ['Start early to beat queues.']
          });
        }
      } catch (e) {
        if (mounted) {
          const formatted = id.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          setDestination({
            id: id.toLowerCase(),
            name: formatted,
            state: 'Global',
            region: 'West',
            tagline: `Unforgettable journeys across ${formatted}`,
            description: `Explore the vibrant culture, scenery, and landmarks of ${formatted}.`,
            heroImage: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1600&q=80',
            gallery: ['https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=80'],
            coordinates: { lat: 18.5204, lng: 73.8567 },
            bestSeason: 'October to March',
            idealDurationDays: '3 Days',
            budgetTier: 'moderate',
            estimatedCostPerDay: { budget: 1500, moderate: 3500, luxury: 8000 },
            tags: ['Heritage', 'Scenic', 'Culture'],
            attractions: [],
            practicalTips: ['Start early to beat queues.']
          });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    fetchDest();
    return () => { mounted = false; };
  }, [id]);

  if (loading || !destination) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center animate-pulse space-y-4">
        <div className="h-8 bg-surface-2 rounded w-1/3 mx-auto"></div>
        <div className="h-64 bg-surface-2 rounded-3xl max-w-4xl mx-auto"></div>
      </div>
    );
  }

  const favorited = isFavorite(destination.id);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2500);
  };

  const resolvedCountry =
    (destination as any).country ||
    (destination.state && !/global|international/i.test(destination.state) ? 'India' : undefined);

  // Map markers for attractions
  const attractionMarkers: MapMarkerItem[] = [
    {
      id: destination.id,
      title: `${destination.name} Center`,
      lat: destination.coordinates.lat,
      lng: destination.coordinates.lng,
      category: 'Hub',
      city: destination.name,
      state: destination.state,
      country: resolvedCountry,
    },
    ...destination.attractions.map((att, i) => ({
      id: att.id,
      title: att.name,
      lat: att.coordinates.lat,
      lng: att.coordinates.lng,
      orderNumber: i + 1,
      category: att.category,
      description: att.description,
      image: att.image,
      city: destination.name,
      state: destination.state,
      country: resolvedCountry,
      visitDuration: att.estimatedDuration,
      openingHours: att.openingHours,
      openingHoursVerified: att.openingHoursVerified,
      cost: att.entryFee,
      entryFeeUnknown: att.entryFeeUnknown,
      tips: att.tips,
      isMustSee: att.isMustSee,
      markerKind: 'scheduled' as const,
      googleMapsUrl: buildGoogleMapsSearchUrl({ name: att.name, city: destination.name, state: destination.state, lat: att.coordinates.lat, lng: att.coordinates.lng }) || undefined,
    }))
  ];

  // Destination-specific experiences
  const relatedExperiences = INITIAL_EXPERIENCES.filter(
    exp => exp.destination.toLowerCase() === destination.name.toLowerCase()
  );

  return (
    <div className="space-y-12 pb-24">
      
      {/* 1. Hero Cover Banner */}
      <div className="relative h-[480px] w-full overflow-hidden">
        <img
          src={destination.heroImage}
          alt={destination.name}
          className="w-full h-full object-cover filter brightness-[0.65]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

        <div className="absolute bottom-8 left-4 right-4 sm:left-8 sm:right-8 max-w-7xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-6 text-white">
          <div className="space-y-3">
            <div className="flex items-center space-x-2 text-xs">
              <Badge variant="primary">
                {destination.region || 'Global'}
              </Badge>
              <Badge variant="accent">
                {destination.budgetTier} Tier
              </Badge>
            </div>

            <h1 className="text-4xl sm:text-6xl font-bold font-display tracking-tight text-white drop-shadow-md">
              {destination.name}
            </h1>

            <p className="text-base text-white/85 flex items-center space-x-2 font-medium">
              <MapPin className="w-4 h-4 text-primary" />
              <span>{resolvedCountry ? `${destination.state}, ${resolvedCountry}` : destination.state}</span>
              <span>•</span>
              <span>Ideal Stay: {destination.idealDurationDays}</span>
            </p>
          </div>

          {/* Action CTAs */}
          <div className="flex items-center space-x-3">
            <button
              onClick={() => toggleFavorite(destination.id)}
              aria-label="Save to favorites"
              className="p-3.5 rounded-xl bg-black/50 backdrop-blur-md hover:bg-black/70 text-white transition-all border border-white/20 shadow-1"
            >
              <Heart className={`w-5 h-5 ${favorited ? 'fill-red-500 text-red-500' : ''}`} />
            </button>
            <button
              onClick={handleShare}
              aria-label="Share destination"
              className="p-3.5 rounded-xl bg-black/50 backdrop-blur-md hover:bg-black/70 text-white transition-all relative border border-white/20 shadow-1"
            >
              <Share2 className="w-5 h-5" />
              {copySuccess && (
                <span className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-1 bg-surface text-text text-[10px] font-bold rounded-lg border border-border shadow-2 whitespace-nowrap">
                  Link Copied!
                </span>
              )}
            </button>
            <Link to={`/planner?destination=${encodeURIComponent(destination.name)}`}>
              <Button variant="primary" size="lg" leftIcon={<Sparkles className="w-4 h-4" />}>
                Build Itinerary
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Main Body Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-3 gap-10">
        
        {/* Left Column (Content & Attractions) */}
        <div className="lg:col-span-2 space-y-10">
          
          {/* Overview */}
          <div className="space-y-4">
            <h2 className="text-h2 font-display text-text">
              About {destination.name}
            </h2>
            <p className="text-base sm:text-[17px] text-text-secondary leading-relaxed">
              {destination.description}
            </p>

            {destination.aiSummary && (
              <Card variant="surface-2" padding="md" className="space-y-2.5 text-[15px]">
                <div className="flex items-center space-x-2 font-bold uppercase tracking-wider text-primary text-xs sm:text-[13px]">
                  <Sparkles className="w-4 h-4 text-accent" />
                  <span>AI Destination Overview</span>
                </div>
                <p className="text-text-secondary leading-relaxed italic">
                  "{destination.aiSummary}"
                </p>
              </Card>
            )}
          </div>

          {/* Attractions & Points of Interest */}
          <div className="space-y-6">
            <div>
              <h3 className="text-h2 font-display text-text">
                Must-Visit Attractions
              </h3>
              <p className="text-[15px] text-text-secondary mt-1">
                Verified landmarks with realistic visit durations
              </p>
            </div>

            <div className="space-y-4">
              {destination.attractions.map((att, idx) => (
                <Card
                  key={att.id}
                  variant="surface"
                  padding="none"
                  className="overflow-hidden flex flex-col sm:flex-row gap-5 p-5"
                >
                  <img
                    src={att.image}
                    alt={att.name}
                    className="w-full sm:w-52 h-40 object-cover rounded-xl shrink-0"
                  />
                  <div className="flex-1 space-y-2.5 text-[15px]">
                    <div className="flex items-center justify-between">
                      <Badge variant="neutral" size="md">
                        {att.category}
                      </Badge>
                      <span className="text-sm text-text-secondary flex items-center space-x-1.5 font-medium">
                        <Clock className="w-4 h-4 text-primary" />
                        <span>{att.estimatedDuration}</span>
                      </span>
                    </div>

                    <h4 className="text-xl font-bold font-display text-text">
                      {idx + 1}. {att.name}
                    </h4>

                    <p className="text-text-secondary leading-relaxed">
                      {att.description}
                    </p>

                    <div className="pt-1 flex items-center justify-between text-sm text-text-secondary">
                      <span>Best time: <strong className="text-text">{att.bestTimeToVisit}</strong></span>
                    </div>

                    {att.tips.length > 0 && (
                      <p className="text-accent italic pt-1 font-semibold text-sm">
                        Tip: {att.tips[0]}
                      </p>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </div>

          {/* Interactive Map */}
          <div className="space-y-3">
            <h3 className="text-xl font-bold font-display text-text">
              Interactive Landmark Map
            </h3>
            <p className="text-xs text-text-secondary">
              Click markers to view attraction details and proximities.
            </p>
            <LeafletMap
              center={[destination.coordinates.lat, destination.coordinates.lng]}
              zoom={12}
              markers={attractionMarkers}
              onOpenDetails={(m) => setDetailPlace(markerToDetailSeed(m, destination.name))}
              className="h-80 w-full rounded-2xl"
            />
          </div>

          <PlaceDetailPanel
            place={detailPlace}
            destination={destination.name}
            onClose={() => setDetailPlace(null)}
          />

          {/* Community Experiences */}
          {relatedExperiences.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold font-display text-text">
                Traveller Experiences in {destination.name}
              </h3>
              <div className="space-y-4">
                {relatedExperiences.map(exp => (
                  <ExperienceCard key={exp.id} experience={exp} />
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Right Sidebar (Weather, Budget tiers, Practical Tips) */}
        <div className="space-y-6">
          
          {/* Live Open-Meteo Weather */}
          <WeatherWidget
            lat={destination.coordinates.lat}
            lng={destination.coordinates.lng}
            destinationName={destination.name}
          />

          {/* Budget Tier Breakdown */}
          <Card variant="surface" padding="lg" className="space-y-4">
            <h4 className="font-bold text-sm sm:text-[15px] uppercase tracking-wider text-text-secondary">
              Estimated Daily Spending
            </h4>
            <div className="space-y-3 text-sm sm:text-[15px]">
              <div className="flex justify-between items-center p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="font-medium text-text-secondary">Budget (Hostels & Street Eats)</span>
                <span className="font-bold font-mono text-text">₹{destination.estimatedCostPerDay.budget} / day</span>
              </div>
              <div className="flex justify-between items-center p-3.5 rounded-xl bg-primary/15 border-2 border-primary/40">
                <span className="font-bold text-primary">Moderate (Comfort stays & Cabs)</span>
                <span className="font-bold font-mono text-primary">₹{destination.estimatedCostPerDay.moderate} / day</span>
              </div>
              <div className="flex justify-between items-center p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="font-medium text-text-secondary">Luxury (Resorts & Chauffeur)</span>
                <span className="font-bold font-mono text-text">₹{destination.estimatedCostPerDay.luxury} / day</span>
              </div>
            </div>
          </Card>

          {/* Practical Tips */}
          <Card variant="surface" padding="lg" className="space-y-3.5">
            <h4 className="font-bold text-sm sm:text-[15px] uppercase tracking-wider text-text-secondary">
              Local Practical Advice
            </h4>
            <ul className="space-y-3 text-[15px] text-text-secondary">
              {destination.practicalTips.map((tip, i) => (
                <li key={i} className="flex items-start space-x-2.5">
                  <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <span className="text-text leading-relaxed">{tip}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* Plan CTA Card */}
          <Card variant="surface-2" padding="lg" className="space-y-3.5 border-border">
            <h4 className="font-bold font-display text-xl text-text">
              Ready to visit {destination.name}?
            </h4>
            <p className="text-[15px] text-text-secondary leading-relaxed">
              Create a personalized, day-by-day itinerary tailored to your exact dates and budget.
            </p>
            <div className="pt-2">
              <Link to={`/planner?destination=${encodeURIComponent(destination.name)}`}>
                <Button variant="primary" className="w-full" leftIcon={<Sparkles className="w-4 h-4" />}>
                  Generate Custom Plan
                </Button>
              </Link>
            </div>
          </Card>

        </div>

      </div>

    </div>
  );
};
