import { DisambiguationCandidate, Archetype } from '../types/index.js';

interface AmbiguityCluster {
  queryKeywords: string[];
  options: DisambiguationCandidate[];
}

// Curated list of known ambiguous names requiring explicit disambiguation
const AMBIGUOUS_DESTINATIONS: AmbiguityCluster[] = [
  {
    queryKeywords: ['aurangabad'],
    options: [
      {
        id: 'aurangabad-mh',
        name: 'Chhatrapati Sambhajinagar (formerly Aurangabad)',
        adminHierarchy: 'Maharashtra, India',
        country: 'India',
        state: 'Maharashtra',
        coordinates: { lat: 19.8762, lng: 75.3433 },
        archetype: 'heritage_cultural',
        description: 'Gateway to UNESCO World Heritage Ajanta & Ellora caves, Daulatabad Fort, and Bibi Ka Maqbara.',
        wikidataQid: 'Q200787'
      },
      {
        id: 'aurangabad-br',
        name: 'Aurangabad (Bihar)',
        adminHierarchy: 'Bihar, India',
        country: 'India',
        state: 'Bihar',
        coordinates: { lat: 24.7538, lng: 84.3736 },
        archetype: 'heritage_cultural',
        description: 'Historic city in southern Bihar famous for the ancient Deo Sun Temple and Umga pilgrimage hill.',
        wikidataQid: 'Q685160'
      }
    ]
  },
  {
    queryKeywords: ['hyderabad'],
    options: [
      {
        id: 'hyderabad-in',
        name: 'Hyderabad (Telangana, India)',
        adminHierarchy: 'Telangana, India',
        country: 'India',
        state: 'Telangana',
        coordinates: { lat: 17.3850, lng: 78.4867 },
        archetype: 'urban_metro',
        description: 'City of Pearls and Nizams, renowned for Charminar, Golconda Fort, and world-famous Biryani.',
        wikidataQid: 'Q1361'
      },
      {
        id: 'hyderabad-pk',
        name: 'Hyderabad (Sindh, Pakistan)',
        adminHierarchy: 'Sindh, Pakistan',
        country: 'Pakistan',
        state: 'Sindh',
        coordinates: { lat: 25.3960, lng: 68.3578 },
        archetype: 'heritage_cultural',
        description: 'Historic city on the Indus river known for Pacco Qillo, Tombs of Talpur Mirs, and handicrafts.',
        wikidataQid: 'Q165507'
      }
    ]
  },
  {
    queryKeywords: ['paris'],
    options: [
      {
        id: 'paris-fr',
        name: 'Paris (France)',
        adminHierarchy: 'Île-de-France, France',
        country: 'France',
        state: 'Île-de-France',
        coordinates: { lat: 48.8566, lng: 2.3522 },
        archetype: 'urban_metro',
        description: 'The City of Light, world-renowned capital of France featuring the Eiffel Tower, the Louvre Museum, and Notre-Dame.',
        wikidataQid: 'Q90'
      },
      {
        id: 'paris-tx',
        name: 'Paris (Texas, USA)',
        adminHierarchy: 'Texas, United States',
        country: 'United States',
        state: 'Texas',
        coordinates: { lat: 33.6609, lng: -95.5555 },
        archetype: 'heritage_cultural',
        description: 'Historic city in Lamar County, Texas, famous for its 65-foot Eiffel Tower replica crowned with a red cowboy hat.',
        wikidataQid: 'Q128299'
      }
    ]
  },
  {
    queryKeywords: ['kochi'],
    options: [
      {
        id: 'kochi-in',
        name: 'Kochi (Cochin, Kerala)',
        adminHierarchy: 'Kerala, India',
        country: 'India',
        state: 'Kerala',
        coordinates: { lat: 9.9312, lng: 76.2673 },
        archetype: 'coastal_beach',
        description: 'Historic Malabar spice port featuring Chinese fishing nets, Fort Kochi heritage, and Mattancherry Palace.',
        wikidataQid: 'Q1800'
      },
      {
        id: 'kochi-jp',
        name: 'Kōchi (Japan)',
        adminHierarchy: 'Shikoku, Japan',
        country: 'Japan',
        state: 'Shikoku',
        coordinates: { lat: 33.5588, lng: 133.5311 },
        archetype: 'coastal_beach',
        description: 'Capital of Kōchi Prefecture on Shikoku island, famous for original hilltop Kōchi Castle and Katsurahama Beach.',
        wikidataQid: 'Q199926'
      }
    ]
  },
  {
    queryKeywords: ['london'],
    options: [
      {
        id: 'london-uk',
        name: 'London (UK)',
        adminHierarchy: 'Greater London, United Kingdom',
        country: 'United Kingdom',
        state: 'England',
        coordinates: { lat: 51.5074, lng: -0.1278 },
        archetype: 'urban_metro',
        description: 'Iconic capital of the United Kingdom, home to Big Ben, Buckingham Palace, the British Museum, and West End.',
        wikidataQid: 'Q84'
      },
      {
        id: 'london-ca',
        name: 'London (Ontario, Canada)',
        adminHierarchy: 'Ontario, Canada',
        country: 'Canada',
        state: 'Ontario',
        coordinates: { lat: 42.9849, lng: -81.2453 },
        archetype: 'urban_metro',
        description: 'Dynamic city in southwestern Ontario, known as the Forest City and home to Western University and Covent Garden Market.',
        wikidataQid: 'Q92561'
      }
    ]
  }
];

// Common phonetic typos and transliterations mapping to canonical names
const TRANSLITERATION_MAP: Record<string, string> = {
  'kedar kantha': 'Kedarkantha',
  'kedarkantha peak': 'Kedarkantha',
  'केदारकांठा': 'Kedarkantha',
  'anapurna': 'Annapurna Base Camp',
  'annapurna': 'Annapurna Base Camp',
  'अन्नपूर्णा': 'Annapurna Base Camp',
  'वाराणसी': 'Varanasi',
  'काशी': 'Varanasi',
  'बनारस': 'Varanasi',
  'kashi': 'Varanasi',
  'banaras': 'Varanasi',
  'benares': 'Varanasi',
  'मुंबई': 'Mumbai',
  'bombay': 'Mumbai',
  'osmanabad': 'Dharashiv',
  'dharashiv': 'Dharashiv',
  'dharashiv (osmanabad)': 'Dharashiv',
  'delhi ncr': 'Delhi',
  'new delhi': 'Delhi',
  'calcutta': 'Kolkata',
  'kolkata': 'Kolkata',
  'bangalore': 'Bengaluru',
  'bengaluru': 'Bengaluru',
  'madras': 'Chennai',
  'chennai': 'Chennai',
  'trivandrum': 'Thiruvananthapuram',
  'thiruvananthapuram': 'Thiruvananthapuram',
  'baroda': 'Vadodara',
  'vadodara': 'Vadodara',
  'alappuzha': 'Alleppey',
  'cochin': 'Kochi',
  'poona': 'Pune',
  'pune': 'Pune',
  'peking': 'Beijing',
  'beijing': 'Beijing',
  'saigon': 'Ho Chi Minh City',
  'ho chi minh': 'Ho Chi Minh City',
  'ho chi minh city': 'Ho Chi Minh City',
  'canton': 'Guangzhou',
  'guangzhou': 'Guangzhou',
  'rangoon': 'Yangon',
  'yangon': 'Yangon',
  'constantinople': 'Istanbul',
  'byzantium': 'Istanbul',
  'istanbul': 'Istanbul',
  'jim corbett': 'Corbett',
  'corbett national park': 'Corbett'
};

export interface DestinationResolutionResult {
  needsDisambiguation: boolean;
  canonicalName: string;
  correctedFrom?: string;
  options?: DisambiguationCandidate[];
}

/**
 * Resolves destination text, detecting ambiguities or correcting transliterations/typos.
 * Returns candidates when ambiguous; defaults to canonical when obvious.
 */
export function resolveDestination(query: string): DestinationResolutionResult {
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();

  // 1. Check for ambiguous places
  for (const cluster of AMBIGUOUS_DESTINATIONS) {
    const isClusterMatch = cluster.queryKeywords.some(kw =>
      lower === kw ||
      lower.startsWith(`${kw} `) ||
      lower.startsWith(`${kw},`) ||
      lower.endsWith(` ${kw}`) ||
      lower.includes(` ${kw} `)
    );

    if (isClusterMatch) {
      // Check if obvious qualifier is present that matches one specific option
      const matchingOption = cluster.options.find(opt => {
        const countryLower = (opt.country || '').toLowerCase();
        const stateLower = (opt.state || '').toLowerCase();
        const adminLower = (opt.adminHierarchy || '').toLowerCase();
        const idSuffix = opt.id.split('-')[1]?.toLowerCase();

        return (
          (countryLower && (lower.includes(countryLower) || (countryLower === 'united states' && (lower.includes('usa') || lower.includes('u.s.') || lower.includes('us'))))) ||
          (stateLower && lower.includes(stateLower)) ||
          (adminLower && lower.includes(adminLower)) ||
          (idSuffix && (lower.endsWith(` ${idSuffix}`) || lower.endsWith(`, ${idSuffix}`) || lower.endsWith(`,${idSuffix}`)))
        );
      });

      if (matchingOption) {
        // Obvious intent! Return canonical candidate without requiring disambiguation modal.
        // For primary world cities (Paris France, London UK, Hyderabad India), strip parenthetical hierarchy.
        // For distinct namesake destinations (Paris Texas, London Ontario, Hyderabad Sindh), preserve the distinguishing label.
        const isPrimary = ['paris-fr', 'london-uk', 'hyderabad-in', 'aurangabad-mh', 'kochi-in'].includes(matchingOption.id);
        const canonicalName = isPrimary
          ? matchingOption.name.replace(/\s*\([^)]*\)$/, '').trim()
          : matchingOption.name;

        return {
          needsDisambiguation: false,
          canonicalName,
          correctedFrom: trimmed
        };
      }

      return {
        needsDisambiguation: true,
        canonicalName: trimmed,
        options: cluster.options
      };
    }
  }

  // 2. Check transliterations & aliases
  if (TRANSLITERATION_MAP[lower]) {
    return {
      needsDisambiguation: false,
      canonicalName: TRANSLITERATION_MAP[lower],
      correctedFrom: trimmed
    };
  }

  // 3. Normalized direct match
  return {
    needsDisambiguation: false,
    canonicalName: trimmed
  };
}
