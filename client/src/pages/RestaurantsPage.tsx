import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  UtensilsCrossed, 
  MapPin, 
  Star, 
  Leaf, 
  Search, 
  Info, 
  Coffee 
} from 'lucide-react';
import { PlaceItem } from '../types/index.js';
import { searchPlaces } from '../lib/api.js';
import { INITIAL_DESTINATIONS } from '../data/mockData.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';
import { Button } from '../components/ui/Button.js';

export const RestaurantsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [selectedCity, setSelectedCity] = useState(searchParams.get('destination') || 'Varanasi');
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [places, setPlaces] = useState<PlaceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function loadPlaces() {
      setLoading(true);
      try {
        const dest = INITIAL_DESTINATIONS.find(d => d.name.toLowerCase() === selectedCity.toLowerCase());
        const data = await searchPlaces(selectedCity, 'restaurant', dest?.coordinates.lat, dest?.coordinates.lng);
        if (mounted) setPlaces(data);
      } catch (err) {
        console.warn(err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadPlaces();
    return () => { mounted = false; };
  }, [selectedCity]);

  const filtered = vegetarianOnly ? places.filter(p => p.isVegetarianFriendly) : places;

  return (
    <div className="space-y-8 pb-16">
      {/* Warm Sunset-Coral Header Band */}
      <div className="bg-gradient-to-r from-[#123D32] via-[#FF914D] to-[#F47769] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-3">
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold uppercase tracking-wider text-[#FFC857]">
            <UtensilsCrossed className="w-4 h-4" />
            <span>Food & Cafe Curations</span>
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold font-display text-white tracking-tight">
            Regional Food & Atmospheric Cafes
          </h1>
          <p className="text-base sm:text-lg text-white/90 max-w-2xl leading-relaxed">
            Discover regional specialties, legendary heritage eateries, vegetarian-friendly favorites, and cozy cafes along your journey.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">

      {/* City Switcher & Veg Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
          {INITIAL_DESTINATIONS.map(d => (
            <button
              key={d.id}
              onClick={() => setSelectedCity(d.name)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                selectedCity.toLowerCase() === d.name.toLowerCase()
                  ? 'bg-primary text-primary-on border-primary font-bold shadow-1'
                  : 'bg-surface text-text border-border hover:border-border-strong hover:bg-surface-2'
              }`}
            >
              {d.name}
            </button>
          ))}
        </div>

        <button
          onClick={() => setVegetarianOnly(!vegetarianOnly)}
          className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all self-start sm:self-auto ${
            vegetarianOnly
              ? 'bg-success/15 border-success/40 text-success'
              : 'border-border text-text hover:bg-surface-2'
          }`}
        >
          <Leaf className={`w-3.5 h-3.5 ${vegetarianOnly ? 'text-success fill-success' : 'text-text-secondary'}`} />
          <span>Vegetarian-Friendly Only</span>
        </button>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map(i => (
            <Card key={i} variant="surface" className="h-64" />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(food => (
            <Card
              key={food.id}
              variant="surface"
              padding="none"
              className="overflow-hidden flex flex-col justify-between"
            >
              {food.image && (
                <div className="h-44 w-full overflow-hidden bg-surface-2">
                  <img
                    src={food.image}
                    alt={food.name}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                  />
                </div>
              )}

              <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="primary" size="sm">
                      {food.category}
                    </Badge>
                    {food.rating && (
                      <span className="flex items-center space-x-1 text-xs font-bold text-accent bg-accent/10 px-2 py-0.5 rounded-lg">
                        <Star className="w-3.5 h-3.5 fill-accent" />
                        <span>{food.rating}</span>
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-lg text-text font-display">
                    {food.name}
                  </h3>

                  <p className="text-xs text-text-secondary flex items-start space-x-1 leading-snug">
                    <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <span>{food.address}</span>
                  </p>
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                  {food.isVegetarianFriendly && (
                    <span className="flex items-center space-x-1 text-[11px] font-bold text-success">
                      <Leaf className="w-3.5 h-3.5" />
                      <span>Veg Friendly</span>
                    </span>
                  )}
                  <span className="text-text-secondary font-mono text-[11px] ml-auto">
                    Price: {food.priceLevel || '₹₹'}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card variant="surface" padding="lg" className="text-center py-16 space-y-2">
          <UtensilsCrossed className="w-8 h-8 text-text-secondary mx-auto" />
          <h3 className="text-base font-bold font-display text-text">
            No dining places match the current filter in {selectedCity}
          </h3>
          <p className="text-xs text-text-secondary">
            Try toggling off the vegetarian filter or pick another destination.
          </p>
        </Card>
      )}
      </div>
    </div>
  );
};
