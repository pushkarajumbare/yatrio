import { Archetype, ClassificationResult } from '../types/index.js';

interface GazetteerEntry {
  names: string[];
  primary: Archetype;
  secondary?: Archetype;
  confidence: number;
  trekMode: boolean;
  elevationM?: number;
  nearestPeakOrHut?: string;
  notes?: string;
}

// Curated authoritative gazetteer covering Indian and global test destinations
const CURATED_GAZETTEER: GazetteerEntry[] = [
  // Alpine Treks
  {
    names: ['annapurna base camp', 'abc trek', 'abc', 'annapurna sanctuary', 'annapurna basecamp'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 4130,
    nearestPeakOrHut: 'Annapurna Base Camp Sanctuary (4,130m)'
  },
  {
    names: ['annapurna circuit', 'thorong la', 'thorung la'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 5416,
    nearestPeakOrHut: 'Thorong La Pass (5,416m)'
  },
  {
    names: ['everest base camp', 'ebc trek', 'ebc', 'kala patthar'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 5364,
    nearestPeakOrHut: 'Gorak Shep & EBC (5,364m)'
  },
  {
    names: ['langtang', 'langtang valley', 'kyanjin gompa'],
    primary: 'alpine_trek',
    confidence: 0.98,
    trekMode: true,
    elevationM: 3870,
    nearestPeakOrHut: 'Kyanjin Ri (4,773m)'
  },
  {
    names: ['kedarkantha', 'kedar kantha', 'kedarkantha peak', 'sankri', 'केदारकांठा'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 3800,
    nearestPeakOrHut: 'Kedarkantha Summit (3,800m)'
  },
  {
    names: ['roopkund', 'roop kund', 'skeleton lake', 'wan'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 4800,
    nearestPeakOrHut: 'Junargali Ridge (4,800m)'
  },
  {
    names: ['hampta pass', 'hamta pass', 'hampta', 'chikka', 'balu ka ghera'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 4287,
    nearestPeakOrHut: 'Hampta Pass Col (4,287m)'
  },
  {
    names: ['valley of flowers', 'hemkund sahib', 'ghangaria', 'bhyundar valley'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 3658,
    nearestPeakOrHut: 'Hemkund Sahib (4,329m)'
  },
  {
    names: ['chadar', 'chadar trek', 'zanskar frozen river', 'frozen river trek'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 3390,
    nearestPeakOrHut: 'Nerak Waterfall Camp (3,390m)'
  },
  {
    names: ['triund', 'triund trek', 'laka glacier', 'mcleodganj hike'],
    primary: 'alpine_trek',
    confidence: 0.98,
    trekMode: true,
    elevationM: 2828,
    nearestPeakOrHut: 'Triund Ridge Crest (2,828m)'
  },
  {
    names: ['sandakphu', 'sandakphu phalut', 'singalila ridge'],
    primary: 'alpine_trek',
    confidence: 0.98,
    trekMode: true,
    elevationM: 3636,
    nearestPeakOrHut: 'Sandakphu Summit (3,636m)'
  },
  {
    names: ['dzongri', 'goecha la', 'dzongri goecha la', 'yuksom trek'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 4940,
    nearestPeakOrHut: 'Goecha La Viewpoint 1 (4,940m)'
  },
  {
    names: ['har ki dun', 'har ki doon', 'osla', 'swargarohini'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 3566,
    nearestPeakOrHut: 'Har Ki Dun Valley Camp (3,566m)'
  },
  {
    names: ['brahmatal', 'brahma tal', 'lohajung', 'bekaltal'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 3734,
    nearestPeakOrHut: 'Brahmatal Summit Pass (3,734m)'
  },
  {
    names: ['poon hill', 'ghorepani poon hill', 'ghorepani'],
    primary: 'alpine_trek',
    confidence: 0.98,
    trekMode: true,
    elevationM: 3210,
    nearestPeakOrHut: 'Poon Hill Viewpoint Tower (3,210m)'
  },
  {
    names: ['kuari pass', 'curzon trail', 'joshimath trek'],
    primary: 'alpine_trek',
    confidence: 1.0,
    trekMode: true,
    elevationM: 3650,
    nearestPeakOrHut: 'Kuari Pass Ridge (3,650m)'
  },
  {
    names: ['bhrigu lake', 'gulaba', 'rohtang hike'],
    primary: 'alpine_trek',
    confidence: 0.98,
    trekMode: true,
    elevationM: 4267,
    nearestPeakOrHut: 'Bhrigu Lake Ridge (4,267m)'
  },

  // Coastal / Beach
  {
    names: ['goa', 'north goa', 'south goa', 'calangute', 'anjuna', 'palolem', 'panaji'],
    primary: 'coastal_beach',
    secondary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 10
  },
  {
    names: ['andaman', 'andaman and nicobar', 'havelock', 'radhanagar', 'neil island', 'port blair'],
    primary: 'coastal_beach',
    secondary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 15
  },
  {
    names: ['alleppey', 'alappuzha', 'kumarakom', 'backwaters'],
    primary: 'coastal_beach',
    secondary: 'heritage_cultural',
    confidence: 0.98,
    trekMode: false,
    elevationM: 2
  },
  {
    names: ['phuket', 'krabi', 'phi phi', 'patong'],
    primary: 'coastal_beach',
    confidence: 1.0,
    trekMode: false,
    elevationM: 8
  },
  {
    names: ['gokarna', 'om beach', 'kudle beach'],
    primary: 'coastal_beach',
    secondary: 'heritage_cultural',
    confidence: 0.98,
    trekMode: false,
    elevationM: 14
  },
  {
    names: ['varkala', 'varkala cliff', 'papanasam beach'],
    primary: 'coastal_beach',
    confidence: 0.98,
    trekMode: false,
    elevationM: 20
  },
  {
    names: ['pondicherry', 'puducherry', 'auroville', 'promenade beach'],
    primary: 'coastal_beach',
    secondary: 'heritage_cultural',
    confidence: 0.95,
    trekMode: false,
    elevationM: 5
  },
  {
    names: ['bali', 'kuta', 'seminyak', 'canggu', 'uluwatu'],
    primary: 'coastal_beach',
    secondary: 'heritage_cultural',
    confidence: 0.98,
    trekMode: false,
    elevationM: 15
  },
  {
    names: ['maldives', 'male', 'maafushi'],
    primary: 'coastal_beach',
    confidence: 1.0,
    trekMode: false,
    elevationM: 2
  },

  // Wildlife / Nature
  {
    names: ['corbett', 'jim corbett', 'jim corbett national park', 'dhikala', 'ramnagar'],
    primary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 400
  },
  {
    names: ['ranthambore', 'ranthambhore', 'sawai madhopur'],
    primary: 'wildlife_nature',
    secondary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 350
  },
  {
    names: ['kaziranga', 'kaziranga national park', 'kohora'],
    primary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 80
  },
  {
    names: ['bandhavgarh', 'tala zone'],
    primary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 450
  },
  {
    names: ['kanha', 'kanha national park', 'mukki'],
    primary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 600
  },
  {
    names: ['gir', 'gir national park', 'sasan gir'],
    primary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 150
  },
  {
    names: ['periyar', 'thekkady', 'periyar tiger reserve'],
    primary: 'wildlife_nature',
    confidence: 0.98,
    trekMode: false,
    elevationM: 900
  },
  {
    names: ['tadoba', 'tadoba andhari'],
    primary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 200
  },
  {
    names: ['sundarbans', 'sunderbans'],
    primary: 'wildlife_nature',
    confidence: 0.98,
    trekMode: false,
    elevationM: 5
  },

  // Urban / Metro
  {
    names: ['mumbai', 'bombay', 'मुंबई', 'bandra', 'colaba'],
    primary: 'urban_metro',
    secondary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 14
  },
  {
    names: ['delhi', 'new delhi', 'connaught place', 'ncr'],
    primary: 'urban_metro',
    secondary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 216
  },
  {
    names: ['tokyo', 'shinjuku', 'shibuya', 'ginza'],
    primary: 'urban_metro',
    secondary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 40
  },
  {
    names: ['london', 'westminster', 'soho'],
    primary: 'urban_metro',
    secondary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 35
  },
  {
    names: ['bengaluru', 'bangalore', 'indiranagar', 'koramangala'],
    primary: 'urban_metro',
    confidence: 1.0,
    trekMode: false,
    elevationM: 920
  },
  {
    names: ['kolkata', 'calcutta'],
    primary: 'urban_metro',
    secondary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 9
  },
  {
    names: ['singapore', 'marina bay'],
    primary: 'urban_metro',
    confidence: 1.0,
    trekMode: false,
    elevationM: 15
  },
  {
    names: ['dubai', 'downtown dubai'],
    primary: 'urban_metro',
    confidence: 1.0,
    trekMode: false,
    elevationM: 10
  },
  {
    names: ['new york', 'nyc', 'manhattan'],
    primary: 'urban_metro',
    confidence: 1.0,
    trekMode: false,
    elevationM: 10
  },

  // Heritage / Cultural
  {
    names: ['varanasi', 'kashi', 'banaras', 'वाराणसी', 'काशी', 'बनारस', 'dashashwamedh'],
    primary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 81
  },
  {
    names: ['jaipur', 'pink city', 'amer', 'hawa mahal'],
    primary: 'heritage_cultural',
    secondary: 'urban_metro',
    confidence: 1.0,
    trekMode: false,
    elevationM: 431
  },
  {
    names: ['hampi', 'vijayanagara', 'hospet'],
    primary: 'heritage_cultural',
    secondary: 'wildlife_nature',
    confidence: 1.0,
    trekMode: false,
    elevationM: 467
  },
  {
    names: ['kyoto', 'gion', 'arashiyama'],
    primary: 'heritage_cultural',
    secondary: 'urban_metro',
    confidence: 1.0,
    trekMode: false,
    elevationM: 50
  },
  {
    names: ['agra', 'taj mahal', 'fatehpur sikri'],
    primary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 171
  },
  {
    names: ['udaipur', 'city of lakes', 'lake pichola'],
    primary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 598
  },
  {
    names: ['khajuraho'],
    primary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 283
  },
  {
    names: ['madurai', 'meenakshi amman'],
    primary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 136
  },
  {
    names: ['amritsar', 'golden temple'],
    primary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 234
  },
  {
    names: ['bodh gaya', 'bodhgaya', 'mahabodhi'],
    primary: 'heritage_cultural',
    confidence: 1.0,
    trekMode: false,
    elevationM: 111
  },

  // Mixed Destinations (Road-based days AND day-hikes)
  {
    names: ['manali', 'old manali', 'solang', 'rohtang pass', 'मनाली'],
    primary: 'alpine_trek',
    secondary: 'urban_metro',
    confidence: 0.95,
    trekMode: false, // Mixed base: road approach + local day-hikes
    elevationM: 2050,
    notes: 'Mixed mountain destination: combines town/valley exploration with day hikes (Jogini Falls, Lama Dugh).'
  },
  {
    names: ['leh', 'ladakh', 'nubra', 'pangong'],
    primary: 'alpine_trek',
    secondary: 'heritage_cultural',
    confidence: 0.95,
    trekMode: false,
    elevationM: 3500,
    notes: 'Mixed high-altitude: heritage monasteries + mountain passes and day walks with mandatory acclimatization.'
  },
  {
    names: ['rishikesh', 'laxman jhula', 'triveni ghat', 'shivpuri'],
    primary: 'heritage_cultural',
    secondary: 'alpine_trek',
    confidence: 0.95,
    trekMode: false,
    elevationM: 372,
    notes: 'Mixed spiritual river town: ghats and aartis combined with foothills hikes and river rafting.'
  },
  {
    names: ['darjeeling', 'ghoom', 'tiger hill'],
    primary: 'heritage_cultural',
    secondary: 'alpine_trek',
    confidence: 0.95,
    trekMode: false,
    elevationM: 2042,
    notes: 'Mixed colonial hill station: tea estates and toy train plus Singalila day walks.'
  },
  {
    names: ['munnar', 'eravikulam', 'anamudi'],
    primary: 'wildlife_nature',
    secondary: 'alpine_trek',
    confidence: 0.95,
    trekMode: false,
    elevationM: 1532,
    notes: 'Mixed Western Ghats: tea hills and wildlife reserve with Meesapulimala day trek.'
  },
  {
    names: ['ooty', 'udhagamandalam', 'nilgiris'],
    primary: 'wildlife_nature',
    secondary: 'heritage_cultural',
    confidence: 0.95,
    trekMode: false,
    elevationM: 2240
  }
];

/**
 * Normalizes destination query for gazetteer lookup
 */
function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[,\-_.]/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * Classifies a destination into primary and secondary archetypes using multi-signal heuristics.
 */
export function classifyDestination(
  destination: string,
  userInterests?: string[]
): ClassificationResult {
  const norm = normalizeName(destination);
  const signals: string[] = [];

  // 1. Curated Gazetteer lookup (highest precision)
  for (const entry of CURATED_GAZETTEER) {
    for (const name of entry.names) {
      if (norm === name || norm.startsWith(`${name} `) || norm.endsWith(` ${name}`) || norm.includes(name)) {
        signals.push(`Gazetteer match: "${name}" -> ${entry.primary}`);
        if (entry.secondary) {
          signals.push(`Secondary archetype: ${entry.secondary}`);
        }
        return {
          primary: entry.primary,
          secondary: entry.secondary,
          confidence: entry.confidence,
          signals,
          trekMode: entry.trekMode,
          elevationM: entry.elevationM,
          nearestPeakOrHut: entry.nearestPeakOrHut,
          source: 'curated_gazetteer'
        };
      }
    }
  }

  // 2. Keyword & Terrain Signal Matching
  // Alpine / Mountain patterns
  if (/\b(?:trek|trekking|peak|pass|col|glacier|base\s*camp|sanctuary|ridge|tal|kund|himalaya|himalayas)\b/i.test(norm)) {
    signals.push('Keyword match: High-altitude mountain / trail indicators');
    return {
      primary: 'alpine_trek',
      secondary: userInterests?.includes('heritage') ? 'heritage_cultural' : undefined,
      confidence: 0.85,
      signals,
      trekMode: true,
      source: 'keyword_rule'
    };
  }

  // Beach / Coastal patterns
  if (/\b(?:beach|beaches|coast|coastal|island|islands|cove|bay|ocean|sea|coral|scuba)\b/i.test(norm)) {
    signals.push('Keyword match: Coastal / beach indicators');
    return {
      primary: 'coastal_beach',
      confidence: 0.85,
      signals,
      trekMode: false,
      source: 'keyword_rule'
    };
  }

  // Wildlife / Nature patterns
  if (/\b(?:national\s*park|sanctuary|tiger\s*reserve|wildlife|forest|reserve|jungle|safari|biosphere)\b/i.test(norm)) {
    signals.push('Keyword match: Wildlife reserve / sanctuary indicators');
    return {
      primary: 'wildlife_nature',
      confidence: 0.85,
      signals,
      trekMode: false,
      source: 'keyword_rule'
    };
  }

  // Heritage / Sacred / Cultural patterns
  if (/\b(?:temple|temples|fort|palace|ghat|ghats|kashi|heritage|ruins|ancient|monument|pilgrim|sacred)\b/i.test(norm)) {
    signals.push('Keyword match: Heritage / historic / sacred indicators');
    return {
      primary: 'heritage_cultural',
      confidence: 0.80,
      signals,
      trekMode: false,
      source: 'keyword_rule'
    };
  }

  // Urban / Metro indicators
  if (/\b(?:city|metro|financial|capital|downtown|junction)\b/i.test(norm)) {
    signals.push('Keyword match: Metropolitan / urban center indicators');
    return {
      primary: 'urban_metro',
      confidence: 0.75,
      signals,
      trekMode: false,
      source: 'keyword_rule'
    };
  }

  // User interest overrides if destination is unfamiliar
  if (userInterests && userInterests.length > 0) {
    if (userInterests.includes('trekking') || userInterests.includes('hiking')) {
      signals.push('User interest bias: trekking');
      return {
        primary: 'alpine_trek',
        confidence: 0.65,
        signals,
        trekMode: true,
        uncertain: true,
        source: 'keyword_rule'
      };
    }
    if (userInterests.includes('beach')) {
      signals.push('User interest bias: beach');
      return {
        primary: 'coastal_beach',
        confidence: 0.65,
        signals,
        trekMode: false,
        uncertain: true,
        source: 'keyword_rule'
      };
    }
    if (userInterests.includes('wildlife')) {
      signals.push('User interest bias: wildlife');
      return {
        primary: 'wildlife_nature',
        confidence: 0.65,
        signals,
        trekMode: false,
        uncertain: true,
        source: 'keyword_rule'
      };
    }
  }

  // Fallback to Heritage Cultural with uncertain flag
  signals.push('Default regional fallback: heritage_cultural (uncertain)');
  return {
    primary: 'heritage_cultural',
    secondary: 'urban_metro',
    confidence: 0.50,
    signals,
    trekMode: false,
    uncertain: true,
    source: 'keyword_rule'
  };
}
