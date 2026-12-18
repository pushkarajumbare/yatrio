import { findCuratedTrek } from './trekPlanner.js';
import { haversineKm } from '../services/placesService.js';
import { DestinationStop } from '../types/index.js';

export interface CityAllocationInput {
  name: string;
  pinnedDays?: number;
  coordinates?: { lat: number; lng: number };
}

export interface CityAllocationResult {
  city: string;
  allocatedDays: number;
  isTrek: boolean;
  minDaysRequired: number;
  qualityPoiCount: number;
  maxContentDays: number;
  warning?: string;
  suggestedDayTrips?: string[];
  hotelAreaSuggestion: string;
  coordinates: { lat: number; lng: number };
}

export interface InterCityLeg {
  fromCity: string;
  toCity: string;
  distanceKm: number;
  durationHours: number;
  isTravelDay: boolean; // true if journey exceeds ~5 hours or requires dedicated transit day
  transferCostINR: number;
  recommendedMode: string;
}

export interface ScheduledCityDay {
  dayNumber: number;
  city: string;
  isTransferDay: boolean;
  transferLeg?: InterCityLeg;
  hotelAreaSuggestion: string;
  theme: string;
  description: string;
  dayTripSuggestion?: string;
}

export interface MultiCityAllocationPlan {
  totalRequestedDays: number;
  orderedCities: string[];
  cityAllocations: CityAllocationResult[];
  transferLegs: InterCityLeg[];
  dayByDaySchedule: ScheduledCityDay[];
  totalCityDays: number;
  totalTravelDays: number;
  contentExhaustionWarnings: string[];
  isInfeasible: boolean;
  infeasibilityReason?: string;
}

export interface KnownCityData {
  lat: number;
  lng: number;
  typicalStayDays: number;
  maxContentDays: number;
  defaultHotel: string;
  qualityPois: string[];
  dayTripOptions: string[];
}

export const KNOWN_CITIES: Record<string, KnownCityData> = {
  'pune': {
    lat: 18.5204,
    lng: 73.8567,
    typicalStayDays: 2.5,
    maxContentDays: 2.5,
    defaultHotel: 'Shivajinagar, Central Pune',
    qualityPois: [
      'Shaniwar Wada Fort Palace',
      'Aga Khan Palace',
      'Dagdusheth Halwai Ganpati Temple',
      'Pataleshwar Cave Temple',
      'Raja Dinkar Kelkar Museum',
      'Sinhagad Fort'
    ],
    dayTripOptions: [
      'Sinhagad Fort Summit & Sahyadri Trek',
      'Karla Caves & Lonavala Ridge Excursion',
      'Panshet Dam & Khadakwasla Basin'
    ]
  },
  'mahabaleshwar': {
    lat: 17.9237,
    lng: 73.6586,
    typicalStayDays: 2.0,
    maxContentDays: 2.5,
    defaultHotel: 'Venna Lake & Market Area, Mahabaleshwar',
    qualityPois: [
      'Arthur Seat Point',
      'Venna Lake & Boating',
      'Elephant Head Point & Kate Point',
      'Mapro Garden Strawberry Orchards',
      'Old Mahabaleshwar Temple & Panchganga',
      'Pratapgad Maratha Fort'
    ],
    dayTripOptions: [
      'Pratapgad Citadel & Bhavani Temple',
      'Panchgani Table Land & Sydney Point',
      'Tapola Backwaters (Mini Kashmir)'
    ]
  },
  'mumbai': {
    lat: 18.9220,
    lng: 72.8347,
    typicalStayDays: 3.0,
    maxContentDays: 4.0,
    defaultHotel: 'Colaba & Marine Drive, South Mumbai',
    qualityPois: [
      'Gateway of India',
      'Marine Drive Promenade',
      'Chhatrapati Shivaji Maharaj Terminus',
      'Elephanta Island Caves',
      'Siddhivinayak Temple',
      'Bandra Bandstand & Fort'
    ],
    dayTripOptions: [
      'Elephanta Island Heritage Ferry',
      'Kanheri Rock-Cut Caves in SGNP',
      'Alibaug Coastal Ferry & Kolaba Fort'
    ]
  },
  'lonavala': {
    lat: 18.7557,
    lng: 73.4091,
    typicalStayDays: 1.5,
    maxContentDays: 2.0,
    defaultHotel: 'Town Center & Khandala Ridge, Lonavala',
    qualityPois: [
      'Tiger Point (Tiger Leap)',
      'Bhushi Dam & Water Cascade',
      'Karla Ancient Buddhist Caves',
      'Lohagad Mountain Fortress',
      'Rajmachi Viewpoint'
    ],
    dayTripOptions: [
      'Lohagad & Visapur Twin Forts Trek',
      'Karla & Bhaja Rock-Cut Buddhist Chaityas',
      'Pavana Lake Campsite & Waters'
    ]
  },
  'delhi': {
    lat: 28.6139,
    lng: 77.2090,
    typicalStayDays: 2.5,
    maxContentDays: 3.5,
    defaultHotel: 'Connaught Place / Central Delhi',
    qualityPois: [
      'Qutub Minar & Iron Pillar',
      'Humayun Tomb Garden Estate',
      'Red Fort Imperial Citadel',
      'India Gate & Kartavya Path',
      'Lotus Temple'
    ],
    dayTripOptions: [
      'Akshardham Architectural Complex',
      'Sultanpur National Bird Sanctuary'
    ]
  },
  'agra': {
    lat: 27.1751,
    lng: 78.0421,
    typicalStayDays: 1.5,
    maxContentDays: 2.0,
    defaultHotel: 'Taj East Gate Road, Agra',
    qualityPois: [
      'Taj Mahal',
      'Agra Fort & Diwan-i-Khas',
      'Mehtab Bagh Sunset Gardens',
      'Fatehpur Sikri Imperial Complex'
    ],
    dayTripOptions: [
      'Fatehpur Sikri UNESCO City of Victory',
      'Keoladeo National Bird Park, Bharatpur'
    ]
  },
  'jaipur': {
    lat: 26.9124,
    lng: 75.7873,
    typicalStayDays: 2.5,
    maxContentDays: 3.0,
    defaultHotel: 'C-Scheme & MI Road, Jaipur',
    qualityPois: [
      'Amber Palace & Maota Lake',
      'Hawa Mahal (Palace of Winds)',
      'City Palace Jaipur',
      'Jantar Mantar Astronomical Observatory',
      'Nahargarh Fort Sunset Terrace'
    ],
    dayTripOptions: [
      'Nahargarh & Jaigarh Fort Defensive Ridge',
      'Abhaneri Chand Baori Stepwell'
    ]
  },
  'varanasi': {
    lat: 25.3176,
    lng: 82.9739,
    typicalStayDays: 2.5,
    maxContentDays: 3.0,
    defaultHotel: 'Assi Ghat / Dashashwamedh Corridor',
    qualityPois: [
      'Dashashwamedh Ghat & Evening Ganga Aarti',
      'Kashi Vishwanath Corridor',
      'Assi Ghat Morning Subah-e-Banaras',
      'Sarnath Deer Park & Dhamek Stupa'
    ],
    dayTripOptions: [
      'Sarnath Buddhist Monasteries & ASI Museum',
      'Chunar Fort Overlooking the Ganges'
    ]
  },
  'goa': {
    lat: 15.2993,
    lng: 74.1240,
    typicalStayDays: 3.5,
    maxContentDays: 5.0,
    defaultHotel: 'Candolim / Calangute (North) & Colva (South)',
    qualityPois: [
      'Fort Aguada Coastal Ramparts',
      'Basilica of Bom Jesus',
      'Anjuna Beach & Flea Market',
      'Palolem Beach Crescent',
      'Dudhsagar Waterfalls'
    ],
    dayTripOptions: [
      'Dudhsagar Cascading Falls Jeep Safari',
      'Divar Island & Salim Ali Bird Sanctuary'
    ]
  },
  'alibag': {
    lat: 18.6414,
    lng: 72.8722,
    typicalStayDays: 2.5,
    maxContentDays: 4.0,
    defaultHotel: 'Alibag Town / Warsoli & Nagaon Beach Belt',
    qualityPois: [
      'Kolaba Fort',
      'Alibag Beach',
      'Nagaon Beach',
      'Kankeshwar Temple',
      'Revdanda Fort'
    ],
    dayTripOptions: [
      'Kashid Beach & Murud-Janjira Coastal Circuit'
    ]
  },
  'matheran': {
    lat: 18.9888,
    lng: 73.2712,
    typicalStayDays: 2.0,
    maxContentDays: 3.0,
    defaultHotel: 'Matheran Market / MG Road Vehicle-Free Zone',
    qualityPois: [
      'Panorama Point',
      'Echo Point',
      'Charlotte Lake',
      'Louisa Point'
    ],
    dayTripOptions: [
      'Neral Toy Train & Peb Fort Trail'
    ]
  },
  'udaipur': {
    lat: 24.5854,
    lng: 73.7125,
    typicalStayDays: 3.0,
    maxContentDays: 4.5,
    defaultHotel: 'Pichola Lakefront & Old City Heritage Core',
    qualityPois: [
      'City Palace',
      'Lake Pichola',
      'Jagdish Temple',
      'Saheliyon Ki Bari'
    ],
    dayTripOptions: [
      'Kumbhalgarh Fort & Ranakpur Temple Circuit'
    ]
  },
  'manali': {
    lat: 32.2432,
    lng: 77.1892,
    typicalStayDays: 3.5,
    maxContentDays: 5.0,
    defaultHotel: 'Old Manali / Mall Road & Vashisht',
    qualityPois: [
      'Hadimba Devi Temple',
      'Solang Valley',
      'Rohtang Pass',
      'Vashisht Hot Springs'
    ],
    dayTripOptions: [
      'Atal Tunnel & Sissu Waterfall Excursion'
    ]
  },
  'kochi': {
    lat: 9.9312,
    lng: 76.2673,
    typicalStayDays: 2.5,
    maxContentDays: 4.0,
    defaultHotel: 'Fort Kochi & Marine Drive Heritage Zone',
    qualityPois: [
      'Fort Kochi Chinese Fishing Nets',
      'Mattancherry Palace',
      'Paradesi Synagogue',
      'Marine Drive'
    ],
    dayTripOptions: [
      'Alleppey Backwaters Houseboat Day Cruise'
    ]
  }
};

/**
 * Normalizes city name to lookup key
 */
export function normalizeCityKey(city: string): string {
  return city.toLowerCase().replace(/[^a-z]/g, '').trim();
}

/**
 * Resolves city coordinates and meta from database or supplied geocoding coordinates
 */
export function resolveCityMetadata(
  city: string,
  overrideCoords?: { lat: number; lng: number }
): {
  lat: number;
  lng: number;
  typicalStayDays: number;
  maxContentDays: number;
  defaultHotel: string;
  qualityPois: string[];
  dayTripOptions: string[];
} {
  const norm = normalizeCityKey(city);
  const hasValidOverride = Boolean(
    overrideCoords &&
    Number.isFinite(overrideCoords.lat) &&
    Number.isFinite(overrideCoords.lng) &&
    (overrideCoords.lat !== 0 || overrideCoords.lng !== 0)
  );

  // Match exact city key first, then whole-word token match (prevents e.g. 'prayagraj' matching 'agra')
  for (const [k, data] of Object.entries(KNOWN_CITIES)) {
    if (norm === normalizeCityKey(k)) {
      return hasValidOverride
        ? { ...data, lat: overrideCoords!.lat, lng: overrideCoords!.lng }
        : data;
    }
  }
  const normWords = new Set(norm.split(/\s+/).filter(Boolean));
  for (const [k, data] of Object.entries(KNOWN_CITIES)) {
    const keyNorm = normalizeCityKey(k);
    if (keyNorm.length >= 3 && (normWords.has(keyNorm) || (norm.length >= 3 && keyNorm.split(/\s+/).includes(norm)))) {
      return hasValidOverride
        ? { ...data, lat: overrideCoords!.lat, lng: overrideCoords!.lng }
        : data;
    }
  }

  // Fallback for unlisted cities: honor geocoded override coordinates whenever provided
  return {
    lat: hasValidOverride ? overrideCoords!.lat : 18.5204,
    lng: hasValidOverride ? overrideCoords!.lng : 73.8567,
    typicalStayDays: 2.0,
    maxContentDays: 2.5,
    defaultHotel: `Central stay area near ${city}`,
    qualityPois: [`${city} Historic Center`, `${city} Landmark Promenade`],
    dayTripOptions: [`Scenic countryside excursion around ${city}`]
  };
}

/**
 * Computes inter-city road distance and realistic travel time
 */
export function calculateInterCityTransit(
  fromCity: string,
  toCity: string,
  fromCoords?: { lat: number; lng: number },
  toCoords?: { lat: number; lng: number }
): InterCityLeg {
  const metaFrom = resolveCityMetadata(fromCity, fromCoords);
  const metaTo = resolveCityMetadata(toCity, toCoords);

  const straightKm = haversineKm(metaFrom.lat, metaFrom.lng, metaTo.lat, metaTo.lng);
  const roadFactor = 1.35; // Standard Indian highway / ghat terrain factor
  const roadKm = Math.max(15, Math.round(straightKm * roadFactor));

  // Average road speeds: expressway ~60 km/h, ghat / hill road ~30 km/h
  const isHill = fromCity.toLowerCase().includes('mahabaleshwar') || toCity.toLowerCase().includes('mahabaleshwar') ||
    fromCity.toLowerCase().includes('lonavala') || toCity.toLowerCase().includes('lonavala');
  const avgSpeedKmh = isHill ? 35 : 50;
  const durationHours = Math.round((roadKm / avgSpeedKmh) * 10) / 10;

  // Travel day requirement: journeys exceeding ~5.0 hours require dedicated travel day
  const isTravelDay = durationHours >= 5.0;

  // Transfer mode & cost
  const recommendedMode = roadKm > 200 ? 'Intercity Express Train / Private Cab' : 'Private Highway Cab';
  const transferCostINR = Math.round(roadKm * 14); // ~₹14/km private sedan

  return {
    fromCity,
    toCity,
    distanceKm: roadKm,
    durationHours,
    isTravelDay,
    transferCostINR,
    recommendedMode
  };
}

/**
 * Solves Traveling Salesperson Problem (TSP) over inter-city travel distance
 * to minimize total transit and eliminate wasteful backtracking.
 */
export function orderCitiesByTSP(
  cities: string[],
  fixedStartCity?: string
): string[] {
  if (cities.length <= 2) return [...cities];

  let start = fixedStartCity;
  if (!start || !cities.includes(start)) {
    start = cities[0];
  }

  const otherCities = cities.filter(c => c !== start);

  // Generate all permutations of other cities
  function permute(arr: string[]): string[][] {
    if (arr.length <= 1) return [arr];
    const result: string[][] = [];
    for (let i = 0; i < arr.length; i++) {
      const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
      const subPerms = permute(rest);
      for (const p of subPerms) {
        result.push([arr[i], ...p]);
      }
    }
    return result;
  }

  const candidatePerms = permute(otherCities);
  let bestRoute = [start, ...otherCities];
  let minTotalDist = Infinity;

  for (const perm of candidatePerms) {
    const route = [start, ...perm];
    let routeDist = 0;
    for (let i = 0; i < route.length - 1; i++) {
      const leg = calculateInterCityTransit(route[i], route[i + 1]);
      routeDist += leg.distanceKm;
    }
    if (routeDist < minTotalDist) {
      minTotalDist = routeDist;
      bestRoute = route;
    }
  }

  return bestRoute;
}

/**
 * Day Allocation Engine (utils/dayAllocator.ts):
 * Given cities[] and totalDays, allocate days per city from verified POI scores
 * and typical stay, with minimums (>= 1 day; trek destinations use curated minimums),
 * maximums where content runs out, and explicit travel time between cities.
 * Constraint: sum(city days) + travel days == totalDays EXACTLY.
 */
export function allocateDaysForMultiCity(
  citiesInput: (string | CityAllocationInput)[],
  totalDays: number,
  options?: {
    userFixedOrder?: boolean;
    startingCity?: string;
  }
): MultiCityAllocationPlan {
  // 1. Normalize city inputs
  const rawCities: CityAllocationInput[] = citiesInput.map(c => {
    if (typeof c === 'string') {
      return { name: c.trim() };
    }
    return c;
  }).filter(c => c.name.length > 0);

  if (rawCities.length === 0) {
    throw new Error('At least one city is required for trip day allocation');
  }

  // Deduplicate cities while preserving first occurrence
  const seenCityKeys = new Set<string>();
  const uniqueCities: CityAllocationInput[] = [];
  for (const c of rawCities) {
    const key = normalizeCityKey(c.name);
    if (!seenCityKeys.has(key)) {
      seenCityKeys.add(key);
      uniqueCities.push(c);
    }
  }

  // 2. Order cities (TSP unless fixed)
  const cityNames = uniqueCities.map(c => c.name);
  const orderedNames = options?.userFixedOrder
    ? cityNames
    : orderCitiesByTSP(cityNames, options?.startingCity);

  const cityMap = new Map<string, CityAllocationInput>();
  uniqueCities.forEach(c => cityMap.set(c.name, c));

  // 3. Compute inter-city transit legs
  // When user pins per-city stay allocations that equal totalDays, keep intercity travel as arrival-day transit
  // so no allocated sightseeing day is replaced by an empty dedicated travel day.
  const allCitiesHavePinnedDays = uniqueCities.every(c => c.pinnedDays !== undefined && c.pinnedDays >= 1);
  const sumPinnedDays = uniqueCities.reduce((acc, c) => acc + (c.pinnedDays || 0), 0);
  const preserveExactCityAllocations = allCitiesHavePinnedDays && sumPinnedDays === totalDays;

  const transferLegs: InterCityLeg[] = [];
  let dedicatedTravelDaysCount = 0;

  for (let i = 0; i < orderedNames.length - 1; i++) {
    const leg = calculateInterCityTransit(
      orderedNames[i],
      orderedNames[i + 1],
      cityMap.get(orderedNames[i])?.coordinates,
      cityMap.get(orderedNames[i + 1])?.coordinates
    );
    if (preserveExactCityAllocations) {
      leg.isTravelDay = false;
    }
    transferLegs.push(leg);
    if (leg.isTravelDay) {
      dedicatedTravelDaysCount += 1;
    }
  }

  // 4. Determine minimums and trek requirements per city
  const cityMetaResults: Array<{
    name: string;
    pinnedDays?: number;
    isTrek: boolean;
    minDays: number;
    maxContentDays: number;
    typicalStayDays: number;
    qualityPoiCount: number;
    meta: KnownCityData;
  }> = [];

  let sumMinDays = 0;

  for (const name of orderedNames) {
    const input = cityMap.get(name)!;
    const trek = findCuratedTrek(name);
    const meta = resolveCityMetadata(name, input.coordinates);

    const isTrek = !!trek;
    const minDays = isTrek ? trek.minDays : 1;
    sumMinDays += minDays;

    cityMetaResults.push({
      name,
      pinnedDays: input.pinnedDays,
      isTrek,
      minDays,
      maxContentDays: isTrek ? trek.typicalDays : meta.maxContentDays,
      typicalStayDays: isTrek ? trek.typicalDays : meta.typicalStayDays,
      qualityPoiCount: meta.qualityPois.length,
      meta
    });
  }

  // 5. Infeasibility Check (Too few days for trek + minimums + transfers)
  const minTotalDaysRequired = sumMinDays + dedicatedTravelDaysCount;
  if (totalDays < minTotalDaysRequired) {
    return {
      totalRequestedDays: totalDays,
      orderedCities: orderedNames,
      cityAllocations: [],
      transferLegs,
      dayByDaySchedule: [],
      totalCityDays: 0,
      totalTravelDays: dedicatedTravelDaysCount,
      contentExhaustionWarnings: [],
      isInfeasible: true,
      infeasibilityReason: `Requested duration of ${totalDays} day(s) is insufficient for ${orderedNames.join(' + ')}. Minimum required: ${minTotalDaysRequired} days (including ${sumMinDays} stay days and ${dedicatedTravelDaysCount} dedicated travel days).`
    };
  }

  // 6. Allocate Days
  // Available days for city stays = totalDays - dedicatedTravelDaysCount
  const availableStayDays = totalDays - dedicatedTravelDaysCount;
  const allocations = new Map<string, number>();
  const contentExhaustionWarnings: string[] = [];

  // 6.1 Initialize with minimums
  for (const c of cityMetaResults) {
    if (c.pinnedDays !== undefined && c.pinnedDays > 0) {
      allocations.set(c.name, c.pinnedDays);
    } else {
      allocations.set(c.name, c.minDays);
    }
  }

  // 6.2 Compute remaining days to distribute
  let currentAssigned = Array.from(allocations.values()).reduce((a, b) => a + b, 0);
  let remainingToDistribute = availableStayDays - currentAssigned;

  // If pinned days pushed currentAssigned over availableStayDays, clamp unpinned
  if (remainingToDistribute < 0) {
    // Cannot satisfy pinned days without exceeding totalDays
    const unpinned = cityMetaResults.filter(c => c.pinnedDays === undefined);
    for (const u of unpinned) {
      allocations.set(u.name, 1);
    }
    currentAssigned = Array.from(allocations.values()).reduce((a, b) => a + b, 0);
    remainingToDistribute = availableStayDays - currentAssigned;
  }

  // 6.3 Distribute remaining days according to typical stay & content capacity
  const unpinnedCities = cityMetaResults.filter(c => c.pinnedDays === undefined);

  while (remainingToDistribute > 0 && unpinnedCities.length > 0) {
    // Find unpinned city with highest remaining capacity
    let bestCity: typeof cityMetaResults[0] | null = null;
    let maxHeadroom = -1;

    for (const c of unpinnedCities) {
      const cur = allocations.get(c.name) || c.minDays;
      const headroom = c.maxContentDays - cur;
      if (headroom > maxHeadroom) {
        maxHeadroom = headroom;
        bestCity = c;
      }
    }

    if (!bestCity || maxHeadroom <= 0) {
      // All unpinned cities have reached their content capacity!
      // Content-exhaustion rule: tell user plainly and distribute remaining onto first/primary city
      break;
    }

    const currentVal = allocations.get(bestCity.name)!;
    allocations.set(bestCity.name, currentVal + 1);
    remainingToDistribute--;
  }

  // 6.4 Content-exhaustion rule handling:
  // If there are still remaining days that exceed every city's natural top sights capacity
  if (remainingToDistribute > 0) {
    // Warn user plainly for each capped city
    for (const c of cityMetaResults) {
      const allocated = allocations.get(c.name) || c.minDays;
      if (allocated >= Math.floor(c.maxContentDays)) {
        const warning = `${c.name} has enough top sights for about ${c.maxContentDays} days. Spending more days here adds little. Move on to ${orderedNames.find(o => o !== c.name) || 'next destination'}.`;
        if (!contentExhaustionWarnings.includes(warning)) {
          contentExhaustionWarnings.push(warning);
        }
      }
    }

    // Distribute leftover days across cities, flagging verified day trips to fill them
    while (remainingToDistribute > 0) {
      for (const c of unpinnedCities.length > 0 ? unpinnedCities : cityMetaResults) {
        if (remainingToDistribute <= 0) break;
        allocations.set(c.name, (allocations.get(c.name) || 1) + 1);
        remainingToDistribute--;
      }
    }
  }

  // 6.5 Final verification of sum invariant: sum(city days) + travel days == totalDays EXACTLY
  let finalStaySum = Array.from(allocations.values()).reduce((a, b) => a + b, 0);
  if (finalStaySum + dedicatedTravelDaysCount !== totalDays) {
    const diff = totalDays - (finalStaySum + dedicatedTravelDaysCount);
    const targetCity = orderedNames[0];
    allocations.set(targetCity, Math.max(1, (allocations.get(targetCity) || 1) + diff));
  }

  // 7. Assemble CityAllocationResult
  const cityAllocations: CityAllocationResult[] = cityMetaResults.map(c => {
    const allocated = allocations.get(c.name)!;
    const warning = allocated > c.maxContentDays
      ? `${c.name} has enough top sights for about ${c.maxContentDays} days. Extra days supplemented with verified day trips.`
      : undefined;

    return {
      city: c.name,
      allocatedDays: allocated,
      isTrek: c.isTrek,
      minDaysRequired: c.minDays,
      qualityPoiCount: c.qualityPoiCount,
      maxContentDays: c.maxContentDays,
      warning,
      suggestedDayTrips: allocated > c.maxContentDays ? c.meta.dayTripOptions : undefined,
      hotelAreaSuggestion: c.meta.defaultHotel,
      coordinates: { lat: c.meta.lat, lng: c.meta.lng }
    };
  });

  // 8. Generate Day-by-Day schedule
  const dayByDaySchedule: ScheduledCityDay[] = [];
  let dayCounter = 1;

  for (let cIdx = 0; cIdx < orderedNames.length; cIdx++) {
    const city = orderedNames[cIdx];
    const alloc = cityAllocations.find(a => a.city === city)!;
    const meta = resolveCityMetadata(city, alloc.coordinates);

    // If transferring from previous city
    const priorLeg = cIdx > 0 ? transferLegs[cIdx - 1] : undefined;

    if (priorLeg && priorLeg.isTravelDay) {
      // Dedicated transfer day
      dayByDaySchedule.push({
        dayNumber: dayCounter++,
        city,
        isTransferDay: true,
        transferLeg: priorLeg,
        hotelAreaSuggestion: alloc.hotelAreaSuggestion,
        theme: `Intercity Scenic Transit: ${priorLeg.fromCity} to ${priorLeg.toCity}`,
        description: `Scenic highway journey (${priorLeg.distanceKm} km, ~${priorLeg.durationHours}h) via ${priorLeg.recommendedMode}. Check into hotel in ${city}.`
      });
    }

    // Schedule stay days in this city
    for (let sIdx = 1; sIdx <= alloc.allocatedDays; sIdx++) {
      const isArrivalDay = sIdx === 1 && priorLeg && !priorLeg.isTravelDay;
      const isExtraDay = sIdx > alloc.maxContentDays;
      const dayTrip = isExtraDay && alloc.suggestedDayTrips
        ? alloc.suggestedDayTrips[(sIdx - Math.floor(alloc.maxContentDays) - 1) % alloc.suggestedDayTrips.length]
        : undefined;

      const theme = isArrivalDay
        ? `Arrival in ${city} & Local Exploration (Transit from ${priorLeg!.fromCity})`
        : dayTrip
        ? `Day Trip from ${city}: ${dayTrip}`
        : `${city} Highlights & Heritage - Day ${sIdx}`;

      const description = isArrivalDay
        ? `Morning transfer from ${priorLeg!.fromCity} (${priorLeg!.distanceKm} km, ~${priorLeg!.durationHours}h). Afternoon check-in at ${alloc.hotelAreaSuggestion} and exploration.`
        : dayTrip
        ? `Dedicated excursion from ${city} to ${dayTrip} with scenic viewpoints and local culinary stops.`
        : `Explore top sights, historic monuments, and regional flavours of ${city}.`;

      dayByDaySchedule.push({
        dayNumber: dayCounter++,
        city,
        isTransferDay: false,
        transferLeg: isArrivalDay ? priorLeg : undefined,
        hotelAreaSuggestion: alloc.hotelAreaSuggestion,
        theme,
        description,
        dayTripSuggestion: dayTrip
      });
    }
  }

  const totalCityDays = cityAllocations.reduce((acc, c) => acc + c.allocatedDays, 0);

  return {
    totalRequestedDays: totalDays,
    orderedCities: orderedNames,
    cityAllocations,
    transferLegs,
    dayByDaySchedule,
    totalCityDays,
    totalTravelDays: dedicatedTravelDaysCount,
    contentExhaustionWarnings,
    isInfeasible: false
  };
}
