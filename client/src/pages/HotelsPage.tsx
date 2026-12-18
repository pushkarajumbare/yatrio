import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Hotel, 
  MapPin, 
  Star, 
  ExternalLink, 
  Search, 
  ShieldCheck, 
  Calendar,
  Users,
  BedDouble,
  Info,
  Loader2,
  SlidersHorizontal,
  Compass
} from 'lucide-react';
import { HotelItem, HotelSearchResponse } from '../types/index.js';
import { searchHotels } from '../lib/api.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { Select } from '../components/ui/Select.js';
import { SegmentedControl } from '../components/ui/SegmentedControl.js';

const QUICK_CITIES = [
  'Varanasi',
  'Pune',
  'Mumbai',
  'Delhi',
  'Tokyo',
  'London',
  'Paris',
  'Jaipur',
  'Goa'
];

export const HotelsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialDest = searchParams.get('destination') || 'Varanasi';
  const todayStr = new Date().toISOString().split('T')[0];
  const defaultCheckoutStr = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];

  const [destination, setDestination] = useState<string>(initialDest);
  const [checkIn, setCheckIn] = useState<string>(todayStr);
  const [checkOut, setCheckOut] = useState<string>(defaultCheckoutStr);
  const [guests, setGuests] = useState<number>(2);
  const [rooms, setRooms] = useState<number>(1);
  const [budgetTier, setBudgetTier] = useState<'all' | 'budget' | 'mid' | 'luxury'>('all');

  const [searchResponse, setSearchResponse] = useState<HotelSearchResponse | null>(null);
  const [hotels, setHotels] = useState<HotelItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const executeSearch = async (targetDest = destination) => {
    setLoading(true);
    setErrorMessage('');
    try {
      const response = await searchHotels({
        destination: targetDest,
        checkIn,
        checkOut,
        guests,
        rooms,
        budgetTier
      });
      setSearchResponse(response);
      setHotels(response.hotels || []);
    } catch (err) {
      console.error('Hotel search error:', err);
      setErrorMessage('Failed to fetch hotels for this destination. Please try another city.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    executeSearch(initialDest);
  }, []);

  const handleQuickCityClick = (city: string) => {
    setDestination(city);
    executeSearch(city);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch();
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Colorful Sky-Teal Header Band */}
      <div className="bg-gradient-to-r from-[#123D32] via-[#20B8A5] to-[#46A9E8] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-3">
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold uppercase tracking-wider text-[#FFC857]">
            <Hotel className="w-4 h-4" />
            <span>Accommodation Guide</span>
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold font-display text-white tracking-tight">
            Discover Real Stays Across the World
          </h1>
          <p className="text-base sm:text-lg text-white/90 max-w-2xl leading-relaxed">
            Explore hotels, guesthouses, and boutique properties mapped to your travel spots with honest partner comparison links.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">

      {/* Honest Booking Disclosure Notice */}
      <Card variant="surface-2" padding="md" className="flex items-start space-x-3.5 border-border">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <strong className="block text-text font-bold">
            Transparent Travel Policy & Booking Integrity:
          </strong>
          <p className="text-text-secondary leading-relaxed">
            Yatrio surfaces verified physical properties and realistic nightly estimates. Real-time vacancies and finalized bookings are confirmed directly through certified partners (Booking.com & Google Hotels) with your exact dates pre-populated.
          </p>
        </div>
      </Card>

      {/* Search Parameters Form */}
      <Card variant="surface" padding="lg">
        <form onSubmit={handleFormSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
            {/* Destination */}
            <div className="lg:col-span-4">
              <Input
                label="Destination / City"
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Varanasi, Tokyo, Paris, London"
                leftIcon={<MapPin className="w-4 h-4" />}
              />
            </div>

            {/* Check-in */}
            <div className="lg:col-span-3">
              <Input
                label="Check-in Date"
                type="date"
                value={checkIn}
                min={todayStr}
                onChange={(e) => setCheckIn(e.target.value)}
                leftIcon={<Calendar className="w-4 h-4" />}
              />
            </div>

            {/* Check-out */}
            <div className="lg:col-span-3">
              <Input
                label="Check-out Date"
                type="date"
                value={checkOut}
                min={checkIn || todayStr}
                onChange={(e) => setCheckOut(e.target.value)}
                leftIcon={<Calendar className="w-4 h-4" />}
              />
            </div>

            {/* Guests & Rooms */}
            <div className="lg:col-span-2 grid grid-cols-2 gap-2">
              <Select
                label="Guests"
                value={guests.toString()}
                onChange={(e) => setGuests(Number(e.target.value))}
                options={[1, 2, 3, 4, 5, 6, 8].map(n => ({
                  value: n.toString(),
                  label: `${n}`
                }))}
              />

              <Select
                label="Rooms"
                value={rooms.toString()}
                onChange={(e) => setRooms(Number(e.target.value))}
                options={[1, 2, 3, 4].map(n => ({
                  value: n.toString(),
                  label: `${n}`
                }))}
              />
            </div>
          </div>

          {/* Bottom Bar: Budget Filter & Search Action */}
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border text-xs">
            <div className="flex items-center space-x-3 w-full sm:w-auto">
              <span className="font-semibold text-text-secondary flex items-center space-x-1 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Tier:</span>
              </span>
              <SegmentedControl
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'budget', label: 'Budget' },
                  { value: 'mid', label: 'Mid' },
                  { value: 'luxury', label: 'Luxury' }
                ]}
                value={budgetTier}
                onChange={(val) => setBudgetTier(val as any)}
                size="sm"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={loading}
              isLoading={loading}
              leftIcon={<Search className="w-4 h-4" />}
              className="w-full sm:w-auto"
            >
              Search Verified Hotels
            </Button>
          </div>
        </form>
      </Card>

      {/* Quick Destination Selectors */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
        <span className="font-bold text-text-secondary shrink-0">
          Popular:
        </span>
        {QUICK_CITIES.map(city => (
          <button
            key={city}
            type="button"
            onClick={() => handleQuickCityClick(city)}
            className={`px-3.5 py-1.5 rounded-xl font-medium whitespace-nowrap transition-all border ${
              destination.toLowerCase() === city.toLowerCase()
                ? 'bg-primary text-primary-on border-primary font-bold shadow-1'
                : 'bg-surface text-text border-border hover:border-border-strong hover:bg-surface-2'
            }`}
          >
            {city}
          </button>
        ))}
      </div>

      {/* Partner Portals Fast-Access Banner */}
      {searchResponse?.partnerSearchLinks && (
        <Card variant="surface-2" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border-border">
          <div>
            <strong className="block text-text font-bold mb-0.5">
              Live Aggregate Rates for {destination} ({checkIn} to {checkOut}, {guests} {guests === 1 ? 'Guest' : 'Guests'})
            </strong>
            <p className="text-text-secondary">
              Instantly compare dynamic room availability across leading global networks.
            </p>
          </div>
          <div className="flex items-center space-x-2.5 shrink-0">
            <a
              href={searchResponse.partnerSearchLinks.bookingCom}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-[#003580] hover:bg-[#002b66] text-white font-bold flex items-center space-x-1.5 transition-colors shadow-1"
            >
              <span>Booking.com</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={searchResponse.partnerSearchLinks.googleHotels}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-surface text-text border border-border font-bold flex items-center space-x-1.5 hover:bg-surface-2 transition-colors shadow-1"
            >
              <span>Google Hotels</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </Card>
      )}

      {/* Hotel Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} variant="surface" className="h-80" />
          ))}
        </div>
      ) : errorMessage ? (
        <Card variant="surface" padding="lg" className="text-center py-12 border-danger/30 space-y-2">
          <Info className="w-8 h-8 text-danger mx-auto" />
          <p className="text-sm font-bold text-danger">{errorMessage}</p>
        </Card>
      ) : hotels.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {hotels.map(hotel => (
            <Card
              key={hotel.id}
              variant="surface"
              padding="none"
              className="overflow-hidden flex flex-col justify-between"
            >
              <div>
                {/* Image & Category Pill */}
                <div className="relative h-48 w-full overflow-hidden bg-surface-2">
                  <img
                    src={hotel.image}
                    alt={hotel.name}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 flex items-center space-x-2">
                    <Badge variant="primary" size="sm">
                      {hotel.category}
                    </Badge>
                    {hotel.source === 'geoapify_verified' && (
                      <Badge variant="accent" size="sm">
                        Verified Map Pin
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Content */}
                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-base text-text font-display leading-snug">
                      {hotel.name}
                    </h3>
                    {hotel.rating && (
                      <span className="flex items-center space-x-1 text-xs font-bold text-accent bg-accent/10 px-2 py-0.5 rounded-lg shrink-0">
                        <Star className="w-3.5 h-3.5 fill-accent" />
                        <span>{hotel.rating}</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-text-secondary flex items-start space-x-1.5 leading-relaxed">
                    <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <span>{hotel.address}</span>
                  </p>

                  {hotel.distanceKmFromCenter !== undefined && (
                    <p className="text-[11px] font-medium text-primary">
                      Approx. {hotel.distanceKmFromCenter} km from landmark center
                    </p>
                  )}

                  {/* Amenities */}
                  {hotel.amenities && hotel.amenities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {hotel.amenities.slice(0, 4).map((a, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-surface-2 text-text-secondary border border-border"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Nightly Price Estimate */}
                  {hotel.estimatedNightlyRate && (
                    <div className="pt-2 border-t border-border">
                      <div className="flex items-baseline space-x-1">
                        <span className="text-lg font-bold font-display text-text">
                          {hotel.estimatedNightlyRate.currency.split(' ')[1] || '₹'}
                          {hotel.estimatedNightlyRate.amount.toLocaleString()}
                        </span>
                        <span className="text-[11px] text-text-secondary">
                          / night (est.)
                        </span>
                      </div>
                      <p className="text-[10px] text-text-secondary leading-tight mt-0.5">
                        {hotel.estimatedNightlyRate.basis}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Action CTAs */}
              <div className="p-5 pt-0 space-y-2">
                <a
                  href={hotel.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  <Button variant="primary" size="sm" className="w-full" rightIcon={<ExternalLink className="w-3.5 h-3.5" />}>
                    Check Availability & Book
                  </Button>
                </a>

                {hotel.directWebsite && (
                  <a
                    href={hotel.directWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-1 text-center text-[11px] font-medium text-text-secondary hover:text-text block transition-colors"
                  >
                    Visit Official Property Website
                  </a>
                )}
              </div>

            </Card>
          ))}
        </div>
      ) : (
        <Card variant="surface" padding="lg" className="text-center py-16 space-y-2">
          <Hotel className="w-8 h-8 text-text-secondary mx-auto" />
          <h3 className="text-base font-bold font-display text-text">
            No accommodations found for "{destination}"
          </h3>
          <p className="text-xs text-text-secondary">
            Try searching for another city or adjust your date range above.
          </p>
        </Card>
      )}
      </div>
    </div>
  );
};
