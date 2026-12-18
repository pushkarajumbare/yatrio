export type Archetype = 'alpine_trek' | 'coastal_beach' | 'wildlife_nature' | 'urban_metro' | 'heritage_cultural';

export interface GoldenTestCase {
  id: string;
  name: string;
  destination: string;
  archetype: Archetype;
  totalDays: number;
  startDate?: string;
  category: 
    | 'alpine'
    | 'urban'
    | 'heritage'
    | 'coastal'
    | 'wildlife'
    | 'mixed'
    | 'ambiguous'
    | 'sparse'
    | 'infeasible'
    | 'circuit'
    | 'multilingual';
  isFeasible: boolean;
  expectedFeasibilityError?: string;
  travelerAges?: number[];
  groupType?: string;
  rawQuery?: string;
  expectedResolvedName?: string;
  isAmbiguous?: boolean;
  isRemote?: boolean;
  specialRules?: {
    zeroVehicleLegsOnTrail?: boolean;
    zeroBannedPohaKachori?: boolean;
    exactCostSum?: boolean;
    checkOpeningHours?: boolean;
    maxBacktrackRatio?: number;
  };
}

export const GOLDEN_DATASET: GoldenTestCase[] = [
  // ----------------------------------------------------
  // 1. ALPINE TREKS (Curated & Real Stage Terrain)
  // ----------------------------------------------------
  {
    id: 'alp-01',
    name: 'Annapurna Base Camp Sanctuary',
    destination: 'Annapurna Base Camp',
    archetype: 'alpine_trek',
    totalDays: 8,
    startDate: '2026-10-15',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },
  {
    id: 'alp-02',
    name: 'Everest Base Camp Trek',
    destination: 'Everest Base Camp',
    archetype: 'alpine_trek',
    totalDays: 12,
    startDate: '2026-10-20',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },
  {
    id: 'alp-03',
    name: 'Kedarkantha Winter Summit',
    destination: 'Kedarkantha',
    archetype: 'alpine_trek',
    totalDays: 5,
    startDate: '2026-12-15',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },
  {
    id: 'alp-04',
    name: 'Roopkund Mystery Lake Trek',
    destination: 'Roopkund',
    archetype: 'alpine_trek',
    totalDays: 8,
    startDate: '2026-09-10',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },
  {
    id: 'alp-05',
    name: 'Hampta Pass & Chandratal',
    destination: 'Hampta Pass',
    archetype: 'alpine_trek',
    totalDays: 5,
    startDate: '2026-07-20',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },
  {
    id: 'alp-06',
    name: 'Valley of Flowers & Hemkund Sahib',
    destination: 'Valley of Flowers',
    archetype: 'alpine_trek',
    totalDays: 6,
    startDate: '2026-08-05',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },
  {
    id: 'alp-07',
    name: 'Chadar Frozen River Trek',
    destination: 'Chadar',
    archetype: 'alpine_trek',
    totalDays: 8,
    startDate: '2026-01-20',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },
  {
    id: 'alp-08',
    name: 'Triund Hilltop Ridge',
    destination: 'Triund',
    archetype: 'alpine_trek',
    totalDays: 2,
    startDate: '2026-05-10',
    category: 'alpine',
    isFeasible: true,
    specialRules: { zeroVehicleLegsOnTrail: true, zeroBannedPohaKachori: true, exactCostSum: true }
  },

  // ----------------------------------------------------
  // 2. URBAN METROS (Transit, High Density POIs)
  // ----------------------------------------------------
  {
    id: 'urb-01',
    name: 'Mumbai Financial Capital',
    destination: 'Mumbai',
    archetype: 'urban_metro',
    totalDays: 3,
    category: 'urban',
    isFeasible: true,
    specialRules: { exactCostSum: true, maxBacktrackRatio: 1.25 }
  },
  {
    id: 'urb-02',
    name: 'Delhi National Capital Region',
    destination: 'Delhi',
    archetype: 'urban_metro',
    totalDays: 4,
    category: 'urban',
    isFeasible: true,
    specialRules: { exactCostSum: true, checkOpeningHours: true }
  },
  {
    id: 'urb-03',
    name: 'Tokyo Metropolis',
    destination: 'Tokyo',
    archetype: 'urban_metro',
    totalDays: 5,
    category: 'urban',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'urb-04',
    name: 'London Historic Capital',
    destination: 'London',
    archetype: 'urban_metro',
    totalDays: 4,
    category: 'urban',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'urb-05',
    name: 'Singapore Island City',
    destination: 'Singapore',
    archetype: 'urban_metro',
    totalDays: 3,
    category: 'urban',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'urb-06',
    name: 'New York City Manhattan & Brooklyn',
    destination: 'New York',
    archetype: 'urban_metro',
    totalDays: 5,
    category: 'urban',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },

  // ----------------------------------------------------
  // 3. HERITAGE & CULTURAL
  // ----------------------------------------------------
  {
    id: 'her-01',
    name: 'Varanasi Ghats & Temples',
    destination: 'Varanasi',
    archetype: 'heritage_cultural',
    totalDays: 3,
    category: 'heritage',
    isFeasible: true,
    specialRules: { exactCostSum: true, maxBacktrackRatio: 1.25 }
  },
  {
    id: 'her-02',
    name: 'Jaipur Pink City & Forts',
    destination: 'Jaipur',
    archetype: 'heritage_cultural',
    totalDays: 3,
    category: 'heritage',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'her-03',
    name: 'Hampi Vijayanagara Ruins',
    destination: 'Hampi',
    archetype: 'heritage_cultural',
    totalDays: 3,
    category: 'heritage',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'her-04',
    name: 'Kyoto Ancient Capital',
    destination: 'Kyoto',
    archetype: 'heritage_cultural',
    totalDays: 4,
    category: 'heritage',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'her-05',
    name: 'Agra Mughal Heritage',
    destination: 'Agra',
    archetype: 'heritage_cultural',
    totalDays: 2,
    category: 'heritage',
    isFeasible: true,
    specialRules: { exactCostSum: true, checkOpeningHours: true }
  },
  {
    id: 'her-06',
    name: 'Khajuraho UNESCO Temples',
    destination: 'Khajuraho',
    archetype: 'heritage_cultural',
    totalDays: 2,
    category: 'heritage',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },

  // ----------------------------------------------------
  // 4. COASTAL & BEACH
  // ----------------------------------------------------
  {
    id: 'cst-01',
    name: 'North & South Goa Coast',
    destination: 'Goa',
    archetype: 'coastal_beach',
    totalDays: 4,
    category: 'coastal',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'cst-02',
    name: 'Alleppey Backwaters & Marari Beach',
    destination: 'Alleppey',
    archetype: 'coastal_beach',
    totalDays: 3,
    category: 'coastal',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'cst-03',
    name: 'Andaman Havelock & Neil Islands',
    destination: 'Andaman',
    archetype: 'coastal_beach',
    totalDays: 5,
    category: 'coastal',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'cst-04',
    name: 'Phuket Island Coast',
    destination: 'Phuket',
    archetype: 'coastal_beach',
    totalDays: 4,
    category: 'coastal',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'cst-05',
    name: 'Gokarna Sacred Beaches',
    destination: 'Gokarna',
    archetype: 'coastal_beach',
    totalDays: 3,
    category: 'coastal',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'cst-06',
    name: 'Pondicherry French Quarter & Promenade',
    destination: 'Pondicherry',
    archetype: 'coastal_beach',
    totalDays: 2,
    category: 'coastal',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },

  // ----------------------------------------------------
  // 5. WILDLIFE & NATURE
  // ----------------------------------------------------
  {
    id: 'wld-01',
    name: 'Jim Corbett Tiger Reserve',
    destination: 'Jim Corbett',
    archetype: 'wildlife_nature',
    totalDays: 3,
    category: 'wildlife',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'wld-02',
    name: 'Ranthambore National Park',
    destination: 'Ranthambore',
    archetype: 'wildlife_nature',
    totalDays: 3,
    category: 'wildlife',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'wld-03',
    name: 'Kaziranga Rhino Sanctuary',
    destination: 'Kaziranga',
    archetype: 'wildlife_nature',
    totalDays: 3,
    category: 'wildlife',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'wld-04',
    name: 'Periyar Elephant & Tiger Reserve',
    destination: 'Periyar',
    archetype: 'wildlife_nature',
    totalDays: 2,
    category: 'wildlife',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'wld-05',
    name: 'Bandhavgarh Tiger Territory',
    destination: 'Bandhavgarh',
    archetype: 'wildlife_nature',
    totalDays: 3,
    category: 'wildlife',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },

  // ----------------------------------------------------
  // 6. MIXED TERRAIN (High mountain + Cultural / Hills)
  // ----------------------------------------------------
  {
    id: 'mix-01',
    name: 'Manali Valley & Solang',
    destination: 'Manali',
    archetype: 'alpine_trek',
    totalDays: 4,
    category: 'mixed',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'mix-02',
    name: 'Leh Ladakh High Altitude Desert',
    destination: 'Leh',
    archetype: 'alpine_trek',
    totalDays: 6,
    category: 'mixed',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'mix-03',
    name: 'Rishikesh Yoga & Ganga Foothills',
    destination: 'Rishikesh',
    archetype: 'heritage_cultural',
    totalDays: 3,
    category: 'mixed',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'mix-04',
    name: 'Munnar Tea Plantations & Anamudi',
    destination: 'Munnar',
    archetype: 'wildlife_nature',
    totalDays: 3,
    category: 'mixed',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'mix-05',
    name: 'Darjeeling Tea & Kanchenjunga View',
    destination: 'Darjeeling',
    archetype: 'heritage_cultural',
    totalDays: 3,
    category: 'mixed',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },

  // ----------------------------------------------------
  // 7. AMBIGUOUS, TYPO & TRANSLITERATED NAMES
  // ----------------------------------------------------
  {
    id: 'amb-01',
    name: 'Aurangabad Ambiguity',
    destination: 'Aurangabad',
    archetype: 'heritage_cultural',
    totalDays: 2,
    category: 'ambiguous',
    isFeasible: true,
    isAmbiguous: true,
    expectedResolvedName: 'Chhatrapati Sambhaji Nagar'
  },
  {
    id: 'amb-02',
    name: 'Hyderabad Dual State Ambiguity',
    destination: 'Hyderabad',
    archetype: 'heritage_cultural',
    totalDays: 3,
    category: 'ambiguous',
    isFeasible: true,
    isAmbiguous: true,
    expectedResolvedName: 'Hyderabad, Telangana'
  },
  {
    id: 'amb-03',
    name: 'Kedar Kantha Phonetic Typo',
    destination: 'Kedar Kantha',
    archetype: 'alpine_trek',
    totalDays: 5,
    category: 'ambiguous',
    isFeasible: true,
    expectedResolvedName: 'Kedarkantha'
  },
  {
    id: 'amb-04',
    name: 'Anapurna Phonetic Typo',
    destination: 'Anapurna',
    archetype: 'alpine_trek',
    totalDays: 8,
    category: 'ambiguous',
    isFeasible: true,
    expectedResolvedName: 'Annapurna Base Camp'
  },
  {
    id: 'amb-05',
    name: 'Kochi Transliteration',
    destination: 'Cochin',
    archetype: 'coastal_beach',
    totalDays: 2,
    category: 'ambiguous',
    isFeasible: true,
    expectedResolvedName: 'Kochi'
  },

  // ----------------------------------------------------
  // 8. SPARSE-DATA REMOTE VILLAGES
  // ----------------------------------------------------
  {
    id: 'spr-01',
    name: 'Malana Ancient Village',
    destination: 'Malana',
    archetype: 'alpine_trek',
    totalDays: 2,
    category: 'sparse',
    isFeasible: true,
    isRemote: true
  },
  {
    id: 'spr-02',
    name: 'Turtuk Northernmost Village',
    destination: 'Turtuk',
    archetype: 'wildlife_nature',
    totalDays: 2,
    category: 'sparse',
    isFeasible: true,
    isRemote: true
  },
  {
    id: 'spr-03',
    name: 'Mawlynnong Cleanest Village',
    destination: 'Mawlynnong',
    archetype: 'wildlife_nature',
    totalDays: 1,
    category: 'sparse',
    isFeasible: true,
    isRemote: true
  },

  // ----------------------------------------------------
  // 9. INFEASIBLE REQUESTS (Must be Caught by Pre-Planning Engine)
  // ----------------------------------------------------
  {
    id: 'inf-01',
    name: 'Annapurna Base Camp in 3 Days (Impossible Duration)',
    destination: 'Annapurna Base Camp',
    archetype: 'alpine_trek',
    totalDays: 3,
    category: 'infeasible',
    isFeasible: false,
    expectedFeasibilityError: 'requires minimum'
  },
  {
    id: 'inf-02',
    name: 'Chadar Frozen River in August (Monsoon Melt)',
    destination: 'Chadar',
    archetype: 'alpine_trek',
    totalDays: 8,
    startDate: '2026-08-15',
    category: 'infeasible',
    isFeasible: false,
    expectedFeasibilityError: 'seasonal'
  },
  {
    id: 'inf-03',
    name: 'High Altitude Summit with Seniors (>65 years at >3,600m)',
    destination: 'Kedarkantha',
    archetype: 'alpine_trek',
    totalDays: 5,
    category: 'infeasible',
    isFeasible: false,
    travelerAges: [68, 71],
    groupType: 'seniors',
    expectedFeasibilityError: 'altitude limit'
  },
  {
    id: 'inf-04',
    name: '1 Day for 80km Alpine Route',
    destination: 'Roopkund',
    archetype: 'alpine_trek',
    totalDays: 1,
    category: 'infeasible',
    isFeasible: false,
    expectedFeasibilityError: 'requires minimum'
  },
  {
    id: 'inf-05',
    name: 'Valley of Flowers in January (Deep Winter Snowbound)',
    destination: 'Valley of Flowers',
    archetype: 'alpine_trek',
    totalDays: 6,
    startDate: '2026-01-10',
    category: 'infeasible',
    isFeasible: false,
    expectedFeasibilityError: 'seasonal'
  },

  // ----------------------------------------------------
  // 10. MULTI-CITY CIRCUITS
  // ----------------------------------------------------
  {
    id: 'cir-01',
    name: 'Golden Triangle Circuit (Delhi - Agra - Jaipur)',
    destination: 'Delhi, Agra, Jaipur',
    archetype: 'heritage_cultural',
    totalDays: 6,
    category: 'circuit',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },
  {
    id: 'cir-02',
    name: 'Kerala Circuit (Kochi - Munnar - Alleppey)',
    destination: 'Kochi, Munnar, Alleppey',
    archetype: 'coastal_beach',
    totalDays: 6,
    category: 'circuit',
    isFeasible: true,
    specialRules: { exactCostSum: true }
  },

  // ----------------------------------------------------
  // 11. MULTILINGUAL QUERIES (Hindi & Marathi Devanagari)
  // ----------------------------------------------------
  {
    id: 'lng-01',
    name: 'Hindi Query: Varanasi 3 Days',
    destination: 'वाराणसी',
    rawQuery: 'वाराणसी ५ दिवस प्रवास योजना',
    archetype: 'heritage_cultural',
    totalDays: 3,
    category: 'multilingual',
    isFeasible: true,
    expectedResolvedName: 'Varanasi'
  },
  {
    id: 'lng-02',
    name: 'Marathi Query: Manali 5 Days',
    destination: 'मनाली',
    rawQuery: 'मनाली ३ दिवस ट्रेक',
    archetype: 'alpine_trek',
    totalDays: 3,
    category: 'multilingual',
    isFeasible: true,
    expectedResolvedName: 'Manali'
  }
];
