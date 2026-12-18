export interface ExternalDiscoveryLink {
  id: string;
  provider: string;
  label: string;
  description: string;
  url: string;
  category: 'stay' | 'food';
}

/**
 * Builds external discovery search URLs for stays and food in a selected city.
 * Clearly labeled as external partner discovery — never presented as verified Yatrio listings.
 */
export function buildExternalStayFoodLinks(
  city: string,
  options?: { checkIn?: string; checkOut?: string; guests?: number }
): { stayLinks: ExternalDiscoveryLink[]; foodLinks: ExternalDiscoveryLink[] } {
  const cleanCity = (city || 'India').trim();
  const encCity = encodeURIComponent(cleanCity);
  const checkIn = options?.checkIn || '';
  const checkOut = options?.checkOut || '';
  const guests = Math.max(1, options?.guests || 2);

  const stayLinks: ExternalDiscoveryLink[] = [
    {
      id: 'ext-stay-gmaps',
      provider: 'Google Maps',
      label: `Hotels in ${cleanCity}`,
      description: 'Explore locations, photos, and guest reviews on Google Maps',
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Hotels in ${cleanCity}`)}`,
      category: 'stay',
    },
    {
      id: 'ext-stay-ghotels',
      provider: 'Google Hotels',
      label: `Google Hotels in ${cleanCity}`,
      description: 'Compare live nightly rates and availability across partners',
      url:
        checkIn && checkOut
          ? `https://www.google.com/travel/hotels/${encCity}?dates=${encodeURIComponent(`${checkIn},${checkOut}`)}&num_guests=${guests}`
          : `https://www.google.com/travel/hotels/${encCity}`,
      category: 'stay',
    },
    {
      id: 'ext-stay-booking',
      provider: 'Booking.com',
      label: `Booking.com • ${cleanCity}`,
      description: 'Search hotels, homestays, and flexible cancellation options',
      url:
        checkIn && checkOut
          ? `https://www.booking.com/searchresults.html?ss=${encCity}&checkin=${encodeURIComponent(checkIn)}&checkout=${encodeURIComponent(checkOut)}&group_adults=${guests}`
          : `https://www.booking.com/searchresults.html?ss=${encCity}`,
      category: 'stay',
    },
    {
      id: 'ext-stay-agoda',
      provider: 'Agoda',
      label: `Agoda • Budget & Mid-Range Stays`,
      description: `Search budget hotels and resorts in ${cleanCity}`,
      url: `https://www.agoda.com/search?text=${encCity}`,
      category: 'stay',
    },
    {
      id: 'ext-stay-mmt',
      provider: 'MakeMyTrip',
      label: `MakeMyTrip • ${cleanCity} Stays`,
      description: `Browse verified partner stays and deals in ${cleanCity}`,
      url: `https://www.makemytrip.com/hotels/hotel-listing/?city=${encCity}`,
      category: 'stay',
    },
    {
      id: 'ext-stay-tripadvisor',
      provider: 'Tripadvisor',
      label: `Tripadvisor • Hotels in ${cleanCity}`,
      description: 'Traveller rankings and stay reviews',
      url: `https://www.tripadvisor.com/Search?q=${encodeURIComponent(`Hotels in ${cleanCity}`)}`,
      category: 'stay',
    },
  ];

  const foodLinks: ExternalDiscoveryLink[] = [
    {
      id: 'ext-food-gmaps',
      provider: 'Google Maps',
      label: `Restaurants in ${cleanCity}`,
      description: 'Browse nearby restaurants, ratings, and directions',
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Restaurants in ${cleanCity}`)}`,
      category: 'food',
    },
    {
      id: 'ext-food-local',
      provider: 'Google Search',
      label: `Local food in ${cleanCity}`,
      description: `Discover authentic street food and signature dishes in ${cleanCity}`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`Local food in ${cleanCity}`)}`,
      category: 'food',
    },
    {
      id: 'ext-food-restaurants',
      provider: 'Google Search',
      label: `Best restaurants in ${cleanCity}`,
      description: 'Search popular dining spots and cafés',
      url: `https://www.google.com/search?q=${encodeURIComponent(`Best restaurants in ${cleanCity}`)}`,
      category: 'food',
    },
    {
      id: 'ext-food-tripadvisor',
      provider: 'Tripadvisor',
      label: `Tripadvisor • Dining in ${cleanCity}`,
      description: 'Compare restaurant reviews and cuisine types',
      url: `https://www.tripadvisor.com/Search?q=${encodeURIComponent(`Restaurants in ${cleanCity}`)}`,
      category: 'food',
    },
  ];

  return { stayLinks, foodLinks };
}
