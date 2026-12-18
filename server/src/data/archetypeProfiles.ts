import { Archetype } from '../types/index.js';

export interface ArchetypeProfile {
  archetype: Archetype;
  displayName: string;
  description: string;
  allowedTransitModes: string[];
  baseTransitSpeedKmh: Record<string, number>;
  peakHourMultiplier?: {
    multiplier: number;
    peakWindows: Array<{ startHour: number; endHour: number }>;
  };
  paceCapsHours: {
    relaxed: number;
    balanced: number;
    packed: number;
  };
  maxStopsPerDay: {
    relaxed: number;
    balanced: number;
    packed: number;
  };
  maxDailyTransitMinutes: number;
  mealTaxonomy: {
    breakfast: string[];
    lunch: string[];
    dinner: string[];
    beverages: string[];
    venueTypes: string[];
  };
  lodgingTypes: string[];
  requiredPackingItems: string[];
  bannedKeywords: string[];
  requiredKeywords: string[];
  etiquetteNotes: string[];
  daylightBufferHours: number; // minimum hours to finish before sunset
}

export const ARCHETYPE_PROFILES: Record<Archetype, ArchetypeProfile> = {
  alpine_trek: {
    archetype: 'alpine_trek',
    displayName: 'Alpine Trek & Mountain Exploration',
    description: 'High-altitude mountain trails, ridge lines, passes, and wilderness base camps.',
    allowedTransitModes: [
      'Trail hike',
      'Walking',
      'Approach Transfer (Vehicle)',
      'Exit Transfer (Vehicle)'
    ],
    baseTransitSpeedKmh: {
      'Trail hike': 3.2,
      'Walking': 3.5,
      'Approach Transfer (Vehicle)': 30.0,
      'Exit Transfer (Vehicle)': 30.0
    },
    paceCapsHours: {
      relaxed: 6.0,
      balanced: 7.5,
      packed: 9.0 // Hard cap on walking hours
    },
    maxStopsPerDay: {
      relaxed: 2,
      balanced: 3,
      packed: 4
    },
    maxDailyTransitMinutes: 540, // 9 hours walking
    mealTaxonomy: {
      breakfast: ['Oat porridge with honey', 'Tibetan bread with jam', 'Eggs and local toast', 'Pancake with peanut butter', 'Tsampa porridge'],
      lunch: ['Nutritious Dal Bhat power set', 'Vegetable thukpa soup', 'Trekker fried rice with greens', 'Steamed momos with hot chili dip', 'Boiled potatoes with salt and chili'],
      dinner: ['Steaming Dal Bhat with seasonal mountain greens', 'Traditional Sherpa stew / Shyaphale', 'Hearty garlic vegetable soup and noodles', 'Local yak cheese pasta or momos'],
      beverages: ['Fresh ginger lemon honey tea', 'Garlic soup for acclimatization', 'Hot spiced black tea', 'Electrolyte hydration water'],
      venueTypes: ['Mountain teahouse', 'Trekker lodge dining hall', 'Alpine expedition mess tent', 'Trailside teahouse stall']
    },
    lodgingTypes: ['Rustic mountain teahouse', 'Trekker lodge', 'Wilderness campsite tent', 'High-altitude hut'],
    requiredPackingItems: [
      'Sturdy waterproof trekking boots (broken in)',
      'Trekking poles with snow/mud baskets',
      'Moisture-wicking thermal base layers',
      'Down insulation jacket (-10°C to -15°C rated)',
      'Waterproof shell jacket and rain poncho',
      'UV400 Category 3/4 polarized glacier sunglasses',
      'High-altitude sunblock SPF 50+ and lip balm',
      'Headlamp with spare batteries (lithium)',
      'Diamox / altitude sickness medication (post-consultation)',
      'Electrolyte rehydration salts and water purification tablets',
      'Dry sacks and heavy-duty backpack rain cover'
    ],
    bannedKeywords: [
      'poha',
      'kachori',
      'chaat',
      'pani puri',
      'sev puri',
      'bhelpuri',
      'street food stall',
      'auto-rickshaw',
      'autorickshaw',
      'auto rickshaw',
      'e-rickshaw',
      'metro station',
      'shopping mall',
      'designer boutique',
      'luxury resort pool',
      'uber ride',
      'ola cab'
    ],
    requiredKeywords: [
      'trail',
      'ascent',
      'descent',
      'altitude',
      'hydration',
      'teahouse'
    ],
    etiquetteNotes: [
      'Leave No Trace: pack out all non-biodegradable waste.',
      'Yield to ascending trekkers and loaded pack animals on the valley/cliff side.',
      'Always spin prayer wheels clockwise and pass mani stones keeping them to your right.',
      'Stay properly hydrated with at least 3-4 liters of boiled/purified water daily.'
    ],
    daylightBufferHours: 1.5 // Trek days must strictly finish >= 1.5h before sunset
  },

  coastal_beach: {
    archetype: 'coastal_beach',
    displayName: 'Coastal Beach & Maritime Explorer',
    description: 'Shorelines, rocky headlands, fishing harbors, watersports, and seaside culture.',
    allowedTransitModes: [
      'Walking',
      'Ferry',
      'Scooter',
      'Cab',
      'Auto'
    ],
    baseTransitSpeedKmh: {
      'Walking': 4.5,
      'Ferry': 18.0,
      'Scooter': 30.0,
      'Cab': 32.0,
      'Auto': 24.0
    },
    paceCapsHours: {
      relaxed: 6.0,
      balanced: 8.0,
      packed: 10.0
    },
    maxStopsPerDay: {
      relaxed: 3,
      balanced: 5,
      packed: 7
    },
    maxDailyTransitMinutes: 120, // Coastal transit cap
    mealTaxonomy: {
      breakfast: ['Fresh tropical fruit bowl', 'Tender coconut water', 'Poi bread with eggs', 'South Indian appam with stew or dosas'],
      lunch: ['Catch of the day fish curry rice', 'Coastal crab / prawn masala', 'Goan / Malabar vegetable curry with coconut milk'],
      dinner: ['Beach shack grilled fish under lantern lights', 'Tandoori seafood platter', 'Sunset drinks and tapas at cliffside cafe'],
      beverages: ['Fresh tender coconut water', 'Kokum sharbat / Sol kadhi', 'Freshly squeezed sugarcane juice', 'Iced tropical coolers'],
      venueTypes: ['Open-air beach shack', 'Seaside coastal bistro', 'Cliff-top sunset lounge', 'Traditional fisherman harbor kitchen']
    },
    lodgingTypes: ['Beachfront eco-cottage', 'Seaside resort', 'Heritage coastal villa', 'Boutique backpacker hostel near shore'],
    requiredPackingItems: [
      'Reef-safe biodegradable sunscreen SPF 50',
      'Quick-drying microfiber towels',
      'Polarized sunglasses and wide-brim sunhat',
      'Breathable linen / lightweight cotton wear',
      'Water shoes / strap-on sandals for rocky shores',
      'Dry bag for boat trips and beach hopping'
    ],
    bannedKeywords: [
      'crampons',
      'ice axe',
      'down suit',
      'mountain pass crossing',
      'high altitude pulmonary'
    ],
    requiredKeywords: [
      'beach',
      'coast',
      'ocean',
      'sunset'
    ],
    etiquetteNotes: [
      'Observe designated swimming zones and respect lifeguard warning flags.',
      'Wear modest cover-ups when entering coastal villages or sacred shrines away from the beach.',
      'Refrain from collecting live shells, corals, or disturbing nesting marine turtles.'
    ],
    daylightBufferHours: 0.5
  },

  wildlife_nature: {
    archetype: 'wildlife_nature',
    displayName: 'Wildlife Sanctuary & Biosphere Reserve',
    description: 'National parks, tiger reserves, elephant corridors, and pristine birding wetlands.',
    allowedTransitModes: [
      'Safari Vehicle',
      'Forest Department Bus',
      'Walking',
      'Cab'
    ],
    baseTransitSpeedKmh: {
      'Safari Vehicle': 15.0, // Strict park speed limit
      'Forest Department Bus': 20.0,
      'Walking': 3.5, // Nature trail
      'Cab': 35.0 // Highway between zones
    },
    paceCapsHours: {
      relaxed: 6.0,
      balanced: 8.0,
      packed: 9.5
    },
    maxStopsPerDay: {
      relaxed: 2,
      balanced: 3,
      packed: 4
    },
    maxDailyTransitMinutes: 180,
    mealTaxonomy: {
      breakfast: ['Early morning jungle tea with rusks and biscuits', 'Mid-morning safari picnic pack (sandwiches, boiled eggs, fruit)', 'Fresh poha / parathas at safari gate canteen'],
      lunch: ['Buffet home-style Indian lunch at wilderness lodge', 'Slow-cooked lentil curry, seasonal subzi, and fresh rotis'],
      dinner: ['Bonfire barbecue dinner under the stars', 'Hearty regional thali featuring locally foraged produce'],
      beverages: ['Hot thermos ginger tea on morning safari', 'Nimbu pani (lemon water)', 'Masala chai at park gate'],
      venueTypes: ['Wilderness lodge dining veranda', 'Forest rest house dining room', 'Forest department gate canteen']
    },
    lodgingTypes: ['Forest department rest house', 'Eco-wildlife safari lodge', 'Jungle safari tented camp', 'Treehouse retreat'],
    requiredPackingItems: [
      'Earth-tone / khaki / olive safari clothing (avoid bright red, white, yellow, neon)',
      'Compact high-magnification binoculars (8x42 or 10x42)',
      'Dust mask or bandana for open-top safari tracks',
      'Telephoto camera lens with dust protection',
      'Insect repellent with DEET / Odomos',
      'Fleece jacket for chilly dawn safari drives'
    ],
    bannedKeywords: [
      'loud music',
      'nightclub',
      'metro',
      'mall',
      'parasailing'
    ],
    requiredKeywords: [
      'safari',
      'wildlife',
      'park',
      'forest'
    ],
    etiquetteNotes: [
      'Maintain strict silence inside the park; mobile phones must remain on silent mode.',
      'Never step down from the safari vehicle outside designated fenced rest areas.',
      'Never feed wild animals or dispose of plastic packaging within sanctuary boundaries.',
      'Wear neutral, muted earth colors to avoid startling wildlife.'
    ],
    daylightBufferHours: 0.5
  },

  urban_metro: {
    archetype: 'urban_metro',
    displayName: 'Urban Metropolis & Contemporary City',
    description: 'Fast-paced metropolitan cities, architecture, galleries, gastronomy, and transit networks.',
    allowedTransitModes: [
      'Metro',
      'Bus',
      'Cab',
      'Auto',
      'Walking'
    ],
    baseTransitSpeedKmh: {
      'Metro': 32.0,
      'Bus': 18.0,
      'Cab': 26.0,
      'Auto': 22.0,
      'Walking': 4.5
    },
    peakHourMultiplier: {
      multiplier: 1.4, // Transit takes 40% longer during rush hours
      peakWindows: [
        { startHour: 8, endHour: 11 },
        { startHour: 17, endHour: 20 }
      ]
    },
    paceCapsHours: {
      relaxed: 6.0,
      balanced: 8.0,
      packed: 10.0
    },
    maxStopsPerDay: {
      relaxed: 4,
      balanced: 6,
      packed: 8
    },
    maxDailyTransitMinutes: 90, // Urban transit cap
    mealTaxonomy: {
      breakfast: ['Artisan bakery croissant with specialty pour-over coffee', 'Iconic Irani cafe bun maska and chai', 'Famous heritage South Indian tiffin'],
      lunch: ['Vibrant indoor food hall bowl', 'Contemporary microbrewery lunch', 'Celebrated regional restaurant tasting menu'],
      dinner: ['Rooftop cocktail dining overlooking city skyline', 'Celebrity chef modern Indian restaurant', 'Late-night street food culinary lane walk'],
      beverages: ['Specialty third-wave cold brew coffee', 'Masala chai / Irani chai', 'Freshly pressed cold juices', 'Craft cocktails / mocktails'],
      venueTypes: ['Contemporary bistro', 'Artisan specialty coffee roastery', 'Modern food hall', 'Fine dining rooftop restaurant']
    },
    lodgingTypes: ['Design boutique hotel', 'Central luxury business hotel', 'Modern lifestyle serviced apartment', 'Upscale central hostel'],
    requiredPackingItems: [
      'Comfortable cushioned urban walking sneakers',
      'Rechargeable portable power bank (10,000+ mAh)',
      'Compact travel umbrella or lightweight rain mac',
      'RFID-blocking daypack or cross-body bag',
      'Smart transit card / contactless payment cards'
    ],
    bannedKeywords: [
      'crampons',
      'glacier traverse',
      'oxygen cylinder',
      'sherpa guide'
    ],
    requiredKeywords: [
      'city',
      'transit',
      'neighborhood',
      'culinary'
    ],
    etiquetteNotes: [
      'Keep left on escalators and let passengers disembark first on public metro lines.',
      'Confirm auto-rickshaw meter usage or use app-based booking for transparent fares.',
      'Be mindful of personal belongings and daypacks in crowded train stations and busy markets.'
    ],
    daylightBufferHours: 0.0
  },

  heritage_cultural: {
    archetype: 'heritage_cultural',
    displayName: 'Heritage City & Sacred Cultural Center',
    description: 'Ancient monuments, royal palaces, sacred ghats, temples, and timeless artisanal crafts.',
    allowedTransitModes: [
      'Walking',
      'E-Rickshaw',
      'Auto',
      'Cab'
    ],
    baseTransitSpeedKmh: {
      'Walking': 3.8, // Through dense historical alleys
      'E-Rickshaw': 14.0,
      'Auto': 18.0,
      'Cab': 22.0
    },
    paceCapsHours: {
      relaxed: 6.0,
      balanced: 8.0,
      packed: 10.0
    },
    maxStopsPerDay: {
      relaxed: 3,
      balanced: 5,
      packed: 7
    },
    maxDailyTransitMinutes: 90, // Heritage transit cap
    mealTaxonomy: {
      breakfast: ['Historic courtyard breakfast (kachori-sabzi, jalebi, kachori)', 'Poha-jalebi with kulhad chai', 'Traditional temple prasadam / satvik thali'],
      lunch: ['Authentic royal thali (Rajasthani / Awadhi / Banarasi / Chettinad)', 'Heritage heritage haveli courtyard lunch', 'Centuries-old family run sweetmeat and lunch rooms'],
      dinner: ['Rooftop candlelight dinner overlooking floodlit monuments / river ghats', 'Traditional sit-down thali with regional specialties'],
      beverages: ['Thick malai lassi served in terracotta kulhads', 'Masala kulhad chai brewed with crushed ginger and green cardamom', 'Thandai laced with saffron and almonds'],
      venueTypes: ['Heritage haveli courtyard dining', 'Traditional thali bhavan', 'Centuries-old halwai & sweet shop', 'Ghat-view rooftop restaurant']
    },
    lodgingTypes: ['Heritage haveli mansion', 'Palace heritage hotel', 'Restored riverside boutique stay', 'Traditional ancestral homestay'],
    requiredPackingItems: [
      'Modest lightweight clothing covering shoulders and knees',
      'Slip-on footwear easy to remove outside temple sanctums and heritage courtyards',
      'Lightweight cotton scarf / dupatta for covering head at places of worship',
      'Hand sanitizer and wet wipes for post-street food indulgence',
      'Cash in small currency denominations for shoe minders, donations, and rickshaws'
    ],
    bannedKeywords: [
      'ice axe',
      'crampons',
      'nightclub clubbing',
      'bikini beach party'
    ],
    requiredKeywords: [
      'heritage',
      'history',
      'temple',
      'culture'
    ],
    etiquetteNotes: [
      'Remove footwear and leather belts/wallets outside temple sanctums when requested.',
      'Dress modestly: keep shoulders and knees covered in all temples, mosques, and gurdwaras.',
      'Always seek verbal permission before photographing worshippers, monks, sadhus, or ritual ceremonies.',
      'Walk clockwise around stupas, shrines, and main sanctums.'
    ],
    daylightBufferHours: 0.5
  }
};

/**
 * Validates text against the archetype's banned keywords.
 * Returns any offending banned terms found in the text.
 */
export function checkBannedKeywords(archetype: Archetype, text: string): string[] {
  if (!text) return [];
  const profile = ARCHETYPE_PROFILES[archetype];
  if (!profile) return [];

  const lower = text.toLowerCase();
  const violations: string[] = [];

  for (const banned of profile.bannedKeywords) {
    // Check for word boundary match or phrase presence
    const regex = new RegExp(`\\b${banned.toLowerCase()}\\b`, 'i');
    if (regex.test(lower)) {
      violations.push(banned);
    }
  }

  return violations;
}
