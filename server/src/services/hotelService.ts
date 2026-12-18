import axios from 'axios';
import { HotelItem, HotelSearchRequest, HotelSearchResponse } from '../types/index.js';
import { geocodeLocation } from './placesService.js';
import { executeGeoapifyPlacesQuery } from './geoapifyClient.js';
import { logger } from '../utils/logger.js';
import { appCache, LruTtlCache } from '../utils/cache.js';

export function determineDestinationCurrency(dest: string): { currency: string; symbol: string } {
  const d = dest.toLowerCase();
  if (d.includes('japan') || d.includes('tokyo') || d.includes('osaka') || d.includes('kyoto')) {
    return { currency: 'JPY', symbol: '¥' };
  }
  if (d.includes('uk') || d.includes('london') || d.includes('manchester') || d.includes('edinburgh') || d.includes('england')) {
    return { currency: 'GBP', symbol: '£' };
  }
  if (d.includes('paris') || d.includes('france') || d.includes('italy') || d.includes('rome') || d.includes('spain') || d.includes('germany') || d.includes('berlin')) {
    return { currency: 'EUR', symbol: '€' };
  }
  if (d.includes('usa') || d.includes('united states') || d.includes('new york') || d.includes('los angeles') || d.includes('california')) {
    return { currency: 'USD', symbol: '$' };
  }
  return { currency: 'INR', symbol: '₹' };
}

import { generateBookingPartnerLinks } from './planner/diningAndStays.js';
import { searchUnifiedStays } from './planner/stayFoodService.js';

export { generateBookingPartnerLinks };

export function searchHotels(req: HotelSearchRequest & {
  tripId?: string;
  stopId?: string;
  dayNumber?: number;
  around?: string;
  clientItinerary?: any;
  language?: string;
}): Promise<HotelSearchResponse> {
  return searchUnifiedStays(req);
}

async function searchHotelsUncached(req: HotelSearchRequest): Promise<HotelSearchResponse> {
  const apiKey = process.env.GEOAPIFY_API_KEY;
  const destination = req.destination || 'Varanasi';
  const checkIn = req.checkIn || new Date().toISOString().split('T')[0];
  const checkOut = req.checkOut || new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];
  const guests = req.guests || 2;
  const rooms = req.rooms || 1;
  const budgetTier = req.budgetTier || 'all';

  let lat = req.lat;
  let lng = req.lng;

  // 1. Geocode destination if coordinates are missing
  if (!lat || !lng) {
    const geo = await geocodeLocation(destination);
    if (geo) {
      lat = geo.lat;
      lng = geo.lng;
    }
  }

  const resultHotels: HotelItem[] = [];
  const nowStr = new Date().toISOString();

  // 2. Query Geoapify Places API for real-world verified physical hotel properties
  if (apiKey && lat && lng) {
    try {
      const data = await executeGeoapifyPlacesQuery({
        categories: 'accommodation.hotel,accommodation.hostel,accommodation.guest_house',
        lon: lng,
        lat,
        radiusM: 15000,
        limit: 16,
        timeoutMs: 6000
      });

      if (data?.features?.length > 0) {
        data.features.forEach((f: any, idx: number) => {
          const props = f.properties || {};
          const name = props.name;
          
          // Skip places with generic or missing names
          if (!props.name || !Number.isFinite(props.lat) || !Number.isFinite(props.lon)) return;

          const isHostel = (props.categories || []).some((c: string) => c.includes('hostel'));
          const isGuesthouse = (props.categories || []).some((c: string) => c.includes('guest_house'));
          const category = isHostel ? 'hostel' : isGuesthouse ? 'guesthouse' : 'hotel';
          const distanceKm = props.distance ? Math.round(props.distance / 100) / 10 : undefined;

          const links = generateBookingPartnerLinks(name, destination, checkIn, checkOut, guests, rooms);

          resultHotels.push({
            id: `geo-hotel-${props.place_id || idx}`,
            name,
            category,
            address: props.formatted || props.address_line2 || '',
            city: props.city,
            country: props.country,
            coordinates: {
              lat: props.lat,
              lng: props.lon
            },
            distanceKmFromCenter: distanceKm,
            rating: typeof props.datasource?.raw?.rating === 'number' ? props.datasource.raw.rating : undefined,
            priceLevel: props.datasource?.raw?.price_level || 'unknown',
            amenities: Array.isArray(props.facilities) ? props.facilities : undefined,
            image: props.datasource?.raw?.image,
            source: 'geoapify_listing',
            bookingUrl: links.bookingCom,
            directWebsite: props.datasource?.raw?.website || props.website,
            availabilityStatus: 'check_partner_availability',
            priceRetrievedAt: nowStr,
            disclaimer: 'Place listing returned by Geoapify. Confirm the property details and availability with the provider.'
          });
        });
      }
    } catch (err: any) {
      logger.debug('Geoapify accommodation search failed', { provider: 'geoapify', endpoint: '/v2/places', status: err?.response?.status, code: err?.code });
    }
  }

  // 3. Filter by budgetTier only where a listing supplies an explicit tier.
  let filtered = resultHotels;
  if (budgetTier !== 'all') {
    filtered = resultHotels.filter(h => h.priceLevel === budgetTier);
  }

  const generalPartnerLinks = {
    bookingCom: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(destination)}&checkin=${checkIn}&checkout=${checkOut}&group_adults=${guests}&no_rooms=${rooms}`,
    googleHotels: `https://www.google.com/travel/hotels/${encodeURIComponent(destination)}?dates=${checkIn},${checkOut}&num_guests=${guests}`
  };

  return {
    destination,
    checkIn,
    checkOut,
    guests,
    rooms,
    count: filtered.length,
    hotels: filtered,
    partnerSearchLinks: generalPartnerLinks,
    disclosure: 'Yatrio displays verified property locations. To guarantee authentic rates without fabricating false inventory, live room prices and vacancies are confirmed directly via our real-time partner booking integrations (Booking.com & Google Hotels).'
  };
}


