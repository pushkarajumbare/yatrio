import { PlaceItem } from '../types/index.js';

export const CURATED_PLACES: Record<string, PlaceItem[]> = {
  varanasi: [
    {
      id: 'var-h1',
      name: 'BrijRama Palace Heritage Hotel',
      category: 'hotel',
      address: 'Darbhanga Ghat, Dashashwamedh, Varanasi',
      rating: 4.8,
      priceLevel: '₹₹₹₹',
      coordinates: { lat: 25.3056, lng: 83.0112 },
      image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80',
      source: 'curated',
      externalUrl: 'https://www.brijrama.com'
    },
    {
      id: 'var-h2',
      name: 'Zostel Varanasi (Hostel & Pods)',
      category: 'hotel',
      address: 'Near Dashashwamedh Ghat, Luxa, Varanasi',
      rating: 4.5,
      priceLevel: '₹',
      coordinates: { lat: 25.3082, lng: 83.0035 },
      image: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=600&q=80',
      source: 'curated',
      externalUrl: 'https://www.zostel.com'
    },
    {
      id: 'var-r1',
      name: 'Kashi Chat Bhandar',
      category: 'restaurant',
      address: 'Godowlia Chowk, Varanasi',
      rating: 4.7,
      priceLevel: '₹',
      isVegetarianFriendly: true,
      coordinates: { lat: 25.3090, lng: 83.0070 },
      image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'var-r2',
      name: 'Pizzeria Vaatika Cafe',
      category: 'cafe',
      address: 'Assi Ghat, Varanasi',
      rating: 4.4,
      priceLevel: '₹₹',
      isVegetarianFriendly: true,
      coordinates: { lat: 25.2895, lng: 83.0075 },
      image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    }
  ],
  goa: [
    {
      id: 'goa-h1',
      name: 'Taj Fort Aguada Resort & Spa',
      category: 'hotel',
      address: 'Sinquerim, Candolim, Goa',
      rating: 4.8,
      priceLevel: '₹₹₹₹',
      coordinates: { lat: 15.4950, lng: 73.7700 },
      image: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=600&q=80',
      source: 'curated',
      externalUrl: 'https://www.ihcltata.com'
    },
    {
      id: 'goa-h2',
      name: 'The Funky Monkey Hostel',
      category: 'hotel',
      address: 'Anjuna Beach Road, Goa',
      rating: 4.4,
      priceLevel: '₹',
      coordinates: { lat: 15.5820, lng: 73.7430 },
      image: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'goa-r1',
      name: 'Gunpowder Coastal Dining',
      category: 'restaurant',
      address: 'Assagao, North Goa',
      rating: 4.6,
      priceLevel: '₹₹₹',
      isVegetarianFriendly: true,
      coordinates: { lat: 15.5900, lng: 73.7780 },
      image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'goa-r2',
      name: 'Curlies Beach Shack',
      category: 'cafe',
      address: 'South Anjuna Beach, Goa',
      rating: 4.2,
      priceLevel: '₹₹',
      isVegetarianFriendly: true,
      coordinates: { lat: 15.5760, lng: 73.7410 },
      image: 'https://images.unsplash.com/photo-1533777857889-4be7c70b33f7?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    }
  ],
  jaipur: [
    {
      id: 'jai-h1',
      name: 'Alsisar Haveli Heritage Residence',
      category: 'hotel',
      address: 'Sansar Chandra Road, Jaipur',
      rating: 4.6,
      priceLevel: '₹₹₹',
      coordinates: { lat: 26.9230, lng: 75.7980 },
      image: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'jai-r1',
      name: 'Laxmi Mishthan Bhandar (LMB)',
      category: 'restaurant',
      address: 'Johari Bazaar, Pink City, Jaipur',
      rating: 4.5,
      priceLevel: '₹₹',
      isVegetarianFriendly: true,
      coordinates: { lat: 26.9200, lng: 75.8280 },
      image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    }
  ],
  manali: [
    {
      id: 'man-h1',
      name: 'Johnson Lodge & Spa',
      category: 'hotel',
      address: 'Circuit House Road, Old Manali',
      rating: 4.5,
      priceLevel: '₹₹₹',
      coordinates: { lat: 32.2470, lng: 77.1850 },
      image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'man-r1',
      name: 'Cafe 1947 (Riverside)',
      category: 'cafe',
      address: 'Old Manali, near Bridge',
      rating: 4.6,
      priceLevel: '₹₹',
      isVegetarianFriendly: true,
      coordinates: { lat: 32.2530, lng: 77.1820 },
      image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    }
  ],
  matheran: [
    {
      id: 'mat-h1',
      name: 'Hotel Usha Ascot',
      category: 'hotel',
      address: 'M.G. Road, Matheran',
      rating: 4.5,
      priceLevel: '₹₹₹',
      coordinates: { lat: 18.9880, lng: 73.2680 },
      image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'mat-h2',
      name: 'The Byke Heritage Resort',
      category: 'hotel',
      address: 'Matheran Plateau, near Railway Station',
      rating: 4.4,
      priceLevel: '₹₹₹',
      coordinates: { lat: 18.9835, lng: 73.2685 },
      image: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'mat-r1',
      name: 'Kokan Kanteen',
      category: 'restaurant',
      address: 'M.G. Road, Matheran',
      rating: 4.6,
      priceLevel: '₹₹',
      isVegetarianFriendly: true,
      coordinates: { lat: 18.9890, lng: 73.2685 },
      image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    },
    {
      id: 'mat-r2',
      name: 'Shabbir’s Biryani House',
      category: 'restaurant',
      address: 'Near Matheran Market Chowk',
      rating: 4.5,
      priceLevel: '₹₹',
      coordinates: { lat: 18.9875, lng: 73.2690 },
      image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
      source: 'curated'
    }
  ]
};
