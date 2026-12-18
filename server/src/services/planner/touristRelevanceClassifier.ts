import { Poi } from '../../types/index.js';

export type TouristCategory =
  | 'palace_fort'
  | 'heritage_monument'
  | 'museum_gallery'
  | 'temple_spiritual'
  | 'lake_waterfront'
  | 'viewpoint_hill'
  | 'garden_park'
  | 'wildlife_sanctuary'
  | 'cultural_center'
  | 'market_bazaar'
  | 'adventure_outdoor'
  | 'archaeological_site'
  | 'local_experience';

export type ExcludedEntityReasonCode =
  | 'university_college'
  | 'hospital_medical'
  | 'transport_depot_station'
  | 'diocese_admin_office'
  | 'government_civic'
  | 'residential_commercial'
  | 'road_junction'
  | 'ordinary_stadium_venue'
  | 'generic_marker'
  | 'low_tourist_relevance';

export interface TouristRelevanceSignals {
  categoryExperienceScore: number;
  significanceScore: number;
  sourceQualityScore: number;
  styleMatchScore: number;
  visitorClarityScore: number;
}

export interface TouristRelevanceResult {
  eligible: boolean;
  score: number;
  inferredCategory: string;
  touristCategory: TouristCategory | 'non_tourist';
  exclusionCode?: ExcludedEntityReasonCode;
  exclusionReason?: string;
  signals: TouristRelevanceSignals;
  visitorExperienceSummary: string;
  isVisitorOverrideApplied: boolean;
}

export const MIN_TOURIST_RELEVANCE_SCORE = 52;

const VISITOR_ATTRACTION_EXCEPTION_REGEX =
  /\b(museum|art\s*gallery|gallery|botanical\s*garden|herbarium|planetarium|observatory|historic\s*library|old\s*library|heritage\s*building|royal\s*palace|palace|fort|citadel|cenotaph|monument|unesco|archaeological|memorial|craft\s*village|folk\s*art|puppet\s*theatre|amphitheatre|national\s*park|wildlife\s*sanctuary|zoo|aquarium|cultural\s*cent(?:er|re)|maritime\s*museum|rail(?:way)?\s*museum)\b/i;

const UNIVERSITY_OR_COLLEGE_REGEX =
  /\b(universit(?:y|ies)|vishwavidyalaya|medical\s*college|engineering\s*college|agriculture\s*(?:&|and)?\s*technology|polytechnic|degree\s*college|junior\s*college|law\s*college|arts\s*(?:&|and)?\s*commerce\s*college|college\s+of\s+|vidyapith|mahavidyalaya|academy\s+of\s+(?:higher|medical|engineering)|school\s+of\s+(?:medicine|engineering|management|drama)|national\s*school\s+of|preparatory\s+(?:military\s+)?school|military\s*school|international\s*school|school\s*international|high\s*school|public\s*school|convent\s*school|grammar\s*school|boarding\s*school|secondary\s*school|primary\s*school|residential\s*school|kendriya\s*vidyalaya|campus|hostel\s*block|faculty\s+of)\b/i;

const HOSPITAL_OR_MEDICAL_REGEX =
  /\b(hospital|medical\s*cent(?:re|er)|clinic|dispensary|nursing\s*home|maternity\s*home|health\s*cent(?:re|er)|diagnostics?|pharmacy|chemist|blood\s*bank|dental\s*care|eye\s*care|trauma\s*cent(?:re|er)|polyclinic|aiims|primary\s*health)\b/i;

const TRANSPORT_UTILITY_REGEX =
  /\b(bus\s*depot|bus\s*stand|bus\s*terminal|bus\s*station|isbt|depot|railway\s*station|train\s*station|metro\s*station|railway\s*junction|marshalling\s*yard|freight\s*terminal|parking\s*(?:lot|plaza)|petrol\s*pump|fuel\s*station|toll\s*plaza|truck\s*terminal|auto\s*stand|taxi\s*stand|airport|aerodrome|helipad|airfield|airstrip|(?:domestic|international)\s*terminal)\b/i;

const DIOCESE_OR_RELIGIOUS_ADMIN_REGEX =
  /\b(diocese\s+of|archdiocese|episcopal\s+see|ecclesiastical\s+province|roman\s+catholic\s+diocese|bishop(?:'s)?\s+house|synod\s+office|trust\s+board|waqf\s+board|temple\s+trust\s+office|parish\s+office|chancery|pastoral\s+cent(?:er|re))\b/i;

const BANNED_INCIDENT_OR_DISASTER_REGEX =
  /^\d{4}\s+|\b(?:boat\s+disaster|train\s+disaster|air\s+crash|dam\s+failure|bridge\s+failure|(?:dam|embankment|structural)\s+breach|(?:building|bridge|roof|wall)\s*collapse|collapse\b|tragedy|sinking|massacre|bombing|riots|terror\s+attack|stampede|fatalities|killing\s+at\s+least)\b/i;

const GOVERNMENT_CIVIC_REGEX =
  /\b(constituenc(?:y|ies)|lok\s*sabha|vidhan\s*sabha|vidhan\s*parishad|municipal\s*corporation|municipality|nagar\s*palika|nagar\s*nigam|nagar\s*panchayat|gram\s*panchayat|collectorate|collector\s*office|tehsil|taluk[a]?|district\s*(?:court|magistrate|headquarters|administration)|police\s*(?:station|chowki|lines)|post\s*office|dak\s*ghar|high\s*court|district\s*court|secretariat|ministry\s+of|revenue\s+office|passport\s+seva|rto\s+office|election|assembly\s+segment|ward\s*(?:no\.?|\d+))\b/i;

const RESIDENTIAL_COMMERCIAL_INDUSTRIAL_REGEX =
  /\b(apartment(?:s)?|residency|housing\s*society|coop\.?\s*society|colony|township|layout|enclave|sector\s+\d+|phase\s+\d+|industrial\s*(?:estate|area)|midc|sez|warehouse|godown|cold\s*storage|it\s*park|business\s*park|tech\s*park|corporate\s*(?:office|headquarters)|office\s*tower|stock\s*exchange|reserve\s*bank|central\s*bank|national\s*bank|bank\s+for\s+|factory|cement\s*plant|refinery|supermarket|hypermarket|wholesale\s*market|shopping\s*complex|showroom)\b/i;

const ORDINARY_ROAD_JUNCTION_REGEX =
  /\b(traffic\s*circle|chowk|junction|crossroad|roundabout|flyover|underpass|bypass\s*road|ring\s*road|link\s*road|circle\b(?![^.]*museum))\b/i;

const ORDINARY_LOCALITY_OR_SETTLEMENT_REGEX =
  /^(?:[a-z\s.'-]+),\s*(?:rajasthan|maharashtra|madhya\s*pradesh|uttar\s*pradesh|goa|delhi|karnataka|kerala|himachal(?:\s*pradesh)?|uttarakhand|gujarat|bihar|odisha|west\s*bengal|punjab|haryana|assam|tamil\s*nadu|telangana|andhra\s*pradesh|bhopal|indore|raisen|vidisha|sehore|india)$/i;

const GENERIC_STRUCTURE_FRAGMENT_REGEX =
  /^(?:the\s+)?(?:fort\s+wall|city\s+wall|old\s+wall|compound\s+wall|boundary\s+wall|outer\s+wall|wall|rampart|main\s+gate|entrance\s+gate|gateway|block\s+[a-z0-9]+|ancient\s+site|ancient\s+ruins|temple\s+ruins(?:\s+on\s+top\s+of\s+hill)?|ruins\s+of\s+(?:a|an)\s+[a-z]+\s+temple(?:\s+on\s+hill\s*top)?)$/i;

const ORDINARY_URBAN_WARD_REGEX =
  /^(?:[a-z\s.'-]+)\s+(?:peth|taluka|tehsil|subdivision|municipal\s*ward|cantonment\s*board)(?:,\s*[a-z\s.'-]+)?$/i;

const ORDINARY_STADIUM_REGEX =
  /\b(indoor\s*stadium|municipal\s*stadium|district\s*stadium|sports\s*complex|cricket\s*ground|coaching\s*academ(?:y|ies)|gymnasium)\b/i;

const GENERIC_SINGLE_WORDS = new Set([
  'temple',
  'mandir',
  'fort',
  'palace',
  'lake',
  'garden',
  'park',
  'museum',
  'caves',
  'monument',
  'waterfall',
  'beach',
  'church',
  'mosque',
  'viewpoint',
  'market',
  'bazaar',
  'gate',
  'circle',
  'chowk',
  'udaipur',
  'jaipur',
  'pune',
  'mumbai',
  'delhi',
  'new delhi',
  'goa',
  'matheran',
  'lonavala',
  'varanasi',
  'manali',
  'paris',
  'london',
  'tokyo',
]);

const PLACE_SPECIFIC_EXPERIENCE_KEYWORDS: Record<TouristCategory, string[]> = {
  palace_fort: ['palace', 'fort', 'qila', 'garh', 'citadel', 'mahal', 'haveli', 'bastion', 'rampart', 'royal'],
  heritage_monument: ['monument', 'memorial', 'cenotaph', 'chhatri', 'gate', 'pol', 'pillar', 'clock tower', 'heritage', 'historic', 'tomb', 'mausoleum', 'minaret'],
  museum_gallery: ['museum', 'gallery', 'lok kala', 'kaladham', 'archive', 'observatory', 'planetarium', 'crystal', 'vintage'],
  temple_spiritual: ['temple', 'mandir', 'dargah', 'gurudwara', 'shrine', 'stupa', 'ghat', 'ashram', 'cathedral', 'monastery', 'church', 'basilica', 'mosque', 'masjid', 'eklingji', 'jagdish'],
  lake_waterfront: ['lake', 'sagar', 'pichola', 'talab', 'kund', 'baori', 'baoli', 'stepwell', 'waterfall', 'riverfront', 'ghat', 'island', 'jag mandir', 'beach', 'cove'],
  viewpoint_hill: ['point', 'peak', 'hill', 'ridge', 'overlook', 'sunset', 'sunrise', 'magri', 'sajjangarh', 'panoramic', 'ropeway', 'valley'],
  garden_park: ['garden', 'bagh', 'bari', 'saheliyon', 'botanical', 'rose', 'arboretum', 'park', 'promenade'],
  wildlife_sanctuary: ['sanctuary', 'national park', 'tiger reserve', 'bird', 'biological park', 'safari', 'wetland', 'zoo', 'aquarium'],
  cultural_center: ['shilpgram', 'kala mandal', 'dharohar', 'puppet', 'folk', 'artisan', 'handicraft', 'amphitheatre', 'theatre', 'cultural'],
  market_bazaar: ['bazaar', 'market', 'haat', 'souk', 'arcade', 'craft', 'street'],
  adventure_outdoor: ['trek', 'trail', 'zipline', 'paragliding', 'rafting', 'boating', 'kayak', 'cycling', 'ridge', 'camp'],
  archaeological_site: ['archaeological', 'ruins', 'caves', 'ahar', 'excavation', 'petroglyph', 'megalith'],
  local_experience: ['food walk', 'tea estate', 'spice farm', 'cooking class', 'heritage walk', 'village tour', 'boat ride'],
};

const HISTORIC_GATES_AND_POLS =
  /\b(hathi\s*pol|chand\s*pole\s*(?:gate|bridge)|suraj\s*pol\s*gate|delhi\s*gate\s*heritage|tripolia\s*gate|india\s*gate|gateway\s*of\s*india)\b/i;

export function inferTouristCategory(
  name: string,
  rawCategory = '',
  description = ''
): { category: TouristCategory; normalizedActivityCategory: string } {
  const combined = `${name} ${rawCategory} ${description}`.toLowerCase();

  if (/\b(museum|gallery|observatory|planetarium|lok\s*kala|archive|collection|exhibits)\b/i.test(combined)) {
    return { category: 'museum_gallery', normalizedActivityCategory: 'cultural' };
  }
  if (/\b(palace|mahal|fort|fortification|qila|garh|citadel|haveli|castle|chateau|alcazar|bastion|casa\s+batll|casa\s+mil|pedrera|imperial\s+villa)\b/i.test(combined)) {
    return { category: 'palace_fort', normalizedActivityCategory: 'heritage' };
  }
  if (/\b(cenotaph|chhatri|tomb|mausoleum|minaret|lighthouse|archaeolog|ruins|stepwell|baori|baoli|memorial|monument|unesco|arch|historic|century|tower|plaza|square|landmarks?)\b/i.test(combined)) {
    return { category: 'heritage_monument', normalizedActivityCategory: 'heritage' };
  }
  if (/\b(shilpgram|folk\s*art|puppet|cultural\s*cent|dharohar|craft\s*village|theatre|opera|concert\s*hall|rambla|district)\b/i.test(combined)) {
    return { category: 'cultural_center', normalizedActivityCategory: 'cultural' };
  }
  if (/\b(temple|mandir|eklingji|jagdish|shrine|stupa|ashram|gurudwara|mosque|masjid|dargah|cathedral|basilica|church|chapel|convent|abbey|monastery|pagoda|taisha|-dera|inar[i]|ghat)\b/i.test(combined)) {
    return { category: 'temple_spiritual', normalizedActivityCategory: 'spiritual' };
  }
  if (/\b(sanctuary|national\s*park|biological\s*park|wildlife|bird|safari|zoo|aquarium)\b/i.test(combined)) {
    return { category: 'wildlife_sanctuary', normalizedActivityCategory: 'nature' };
  }
  if (
    /\b(saheliyon|bagh|garden|botanical|bari|gulab|güell|guell|bamboo\s+grove|arboretum)\b/i.test(combined) ||
    (/\bpark\b/i.test(combined) && !/\b(business|industrial|tech|it)\s*park\b/i.test(combined))
  ) {
    return { category: 'garden_park', normalizedActivityCategory: 'nature' };
  }
  if (/\b(lake|sagar|pichola|waterfall|beach|cove|shoreline|bay|island|kund|river|fountain|reservoir)\b/i.test(combined)) {
    return { category: 'lake_waterfront', normalizedActivityCategory: 'nature' };
  }
  if (/\b(point|peak|hill|viewpoint|sunset|sunrise|magri|valley|ridge|ropeway)\b/i.test(combined)) {
    return { category: 'viewpoint_hill', normalizedActivityCategory: 'viewpoint' };
  }
  if (/\b(trek|trail|zipline|rafting|kayak|adventure|climb)\b/i.test(combined)) {
    return { category: 'adventure_outdoor', normalizedActivityCategory: 'adventure' };
  }
  if (/\b(bazaar|market|haat|handicraft|shopping)\b/i.test(combined)) {
    return { category: 'market_bazaar', normalizedActivityCategory: 'cultural' };
  }

  if (/spirit|relig|temple/i.test(rawCategory)) {
    return { category: 'temple_spiritual', normalizedActivityCategory: 'spiritual' };
  }
  if (/advent|trek|hike/i.test(rawCategory)) {
    return { category: 'adventure_outdoor', normalizedActivityCategory: 'adventure' };
  }
  if (/natur|lake|park|water|view|beach/i.test(rawCategory)) {
    return { category: 'lake_waterfront', normalizedActivityCategory: 'nature' };
  }
  if (/cultur|museum|art/i.test(rawCategory)) {
    return { category: 'cultural_center', normalizedActivityCategory: 'cultural' };
  }
  if (/herit|histor|palace|fort|monument/i.test(rawCategory)) {
    return { category: 'heritage_monument', normalizedActivityCategory: 'heritage' };
  }
  return { category: 'local_experience', normalizedActivityCategory: 'sightseeing' };
}

function hasStrongTouristEvidence(name: string, description: string, rawCategory = ''): boolean {
  const combined = `${name} ${description} ${rawCategory}`;
  if (VISITOR_ATTRACTION_EXCEPTION_REGEX.test(name) || HISTORIC_GATES_AND_POLS.test(name)) {
    return true;
  }
  // Coastal beaches or famous weekend getaways whose Wikipedia article title is the coastal cove/village name
  if (/\b(?:weekend\s+(?:beach\s+)?getaway|popular\s+(?:beach|coastal|tourist)\s+(?:destination|spot|village)|famous\s+for\s+(?:its\s+)?beaches|hill\s+station|beach\s+resort)\b/i.test(description)) {
    return true;
  }
  // Exception when an institution houses an actual public museum, garden, observatory, or UNESCO monument
  if (
    VISITOR_ATTRACTION_EXCEPTION_REGEX.test(description) &&
    /\b(open to visitors|publicly accessible|guided tour|museum collection|heritage complex|unesco|founded in\s+1[0-8]\d\d)\b/i.test(description)
  ) {
    return true;
  }
  // Strong landmark words right in name (not just passing text)
  const nameLower = name.toLowerCase();
  return Object.values(PLACE_SPECIFIC_EXPERIENCE_KEYWORDS).some((words) =>
    words.some((w) => nameLower.includes(w))
  ) && !UNIVERSITY_OR_COLLEGE_REGEX.test(name) && !HOSPITAL_OR_MEDICAL_REGEX.test(name);
}

export function classifyNonTouristEntity(
  name: string,
  category = '',
  description = ''
): { excluded: boolean; code?: ExcludedEntityReasonCode; reason?: string; visitorOverride: boolean } {
  const trimmed = (name || '').trim();
  const normalized = trimmed.toLowerCase();
  const combinedDesc = `${trimmed} ${description}`;

  if (
    normalized.length <= 2 ||
    GENERIC_SINGLE_WORDS.has(normalized) ||
    GENERIC_STRUCTURE_FRAGMENT_REGEX.test(trimmed) ||
    (/^downtown\b/i.test(trimmed) && !hasStrongTouristEvidence(trimmed, description, category)) ||
    ((BANNED_INCIDENT_OR_DISASTER_REGEX.test(trimmed) || BANNED_INCIDENT_OR_DISASTER_REGEX.test(description)) &&
      !/\b(memorial|museum|monument)\b/i.test(trimmed))
  ) {
    return {
      excluded: true,
      code: 'generic_marker',
      reason: `"${trimmed}" is a generic label, district downtown, or incident article rather than a discrete tourist attraction.`,
      visitorOverride: false,
    };
  }

  // Exception check: genuine museums, gardens, observatories, heritage forts/palaces inside unusual entities
  const nameException = VISITOR_ATTRACTION_EXCEPTION_REGEX.test(trimmed);
  const descMuseumException =
    /\b(museum|art gallery|botanical garden|observatory|planetarium|heritage palace|archaeological site)\b/i.test(trimmed) ||
    (/\b(public museum|houses (?:a|an|the) museum|heritage museum|university museum|historical library open to the public)\b/i.test(description) &&
      !/\b(medical college|bus depot|bus stand|diocese of|agricultural university|engineering college)\b/i.test(trimmed));

  // 1. Check Diocese / Religious Administrative Office before generic religious checks
  if (DIOCESE_OR_RELIGIOUS_ADMIN_REGEX.test(combinedDesc) && !/\b(cathedral|basilica|historic church|abbey)\b/i.test(trimmed)) {
    return {
      excluded: true,
      code: 'diocese_admin_office',
      reason: `Excluded diocesan or religious administrative body ("${trimmed}") rather than a visitor attraction.`,
      visitorOverride: false,
    };
  }

  // 2. Check Hospitals & Medical Colleges
  if (HOSPITAL_OR_MEDICAL_REGEX.test(trimmed) || (HOSPITAL_OR_MEDICAL_REGEX.test(description) && !nameException)) {
    if (!descMuseumException) {
      return {
        excluded: true,
        code: 'hospital_medical',
        reason: `Excluded medical facility/medical college ("${trimmed}") not intended for tourist sightseeing.`,
        visitorOverride: false,
      };
    }
  }

  // 3. Check Universities & Colleges (preserving genuine museums/observatories/heritage libraries)
  if (UNIVERSITY_OR_COLLEGE_REGEX.test(trimmed) || (/\b(affiliated to|undergraduate|postgraduate|degrees in|academic institution|educational institution)\b/i.test(description) && !nameException)) {
    if (!descMuseumException && !/\b(museum|botanical garden|observatory|library|palace|fort)\b/i.test(trimmed)) {
      return {
        excluded: true,
        code: 'university_college',
        reason: `Excluded educational institution ("${trimmed}") with no dedicated public museum or heritage attraction.`,
        visitorOverride: false,
      };
    }
    return { excluded: false, visitorOverride: true };
  }

  // 4. Check Bus Depots, Ordinary Stations & Airports (unless dedicated museum/heritage attraction)
  if (TRANSPORT_UTILITY_REGEX.test(trimmed)) {
    if (!/\b(rail(?:way)?\s*museum|aviation\s*museum|air\s*force\s*museum|toy\s*train|unesco|heritage\s*station|mountain\s*railway)\b/i.test(combinedDesc)) {
      return {
        excluded: true,
        code: 'transport_depot_station',
        reason: `Excluded airport or transit hub ("${trimmed}") from sightseeing attractions.`,
        visitorOverride: false,
      };
    }
    return { excluded: false, visitorOverride: true };
  }

  // 5. Check Civic, Political, Police, Post, Constituency Offices, or Military/Naval Stations
  if (
    GOVERNMENT_CIVIC_REGEX.test(trimmed) ||
    /\b(lok sabha constituency|vidhan sabha constituency|electoral constituency|assembly constituency)\b/i.test(combinedDesc) ||
    (/^(?:ins\s+[a-z0-9-]+|hmas\s+|uss\s+)/i.test(trimmed) ||
      (/\b(naval\s+(?:base|station|training|command|dockyard)|military\s+(?:station|cantonment|base)|army\s+cantonment|air\s+force\s+station)\b/i.test(combinedDesc) &&
        !nameException))
  ) {
    if (!/\b(palace|museum|heritage|memorial|parliament house)\b/i.test(trimmed)) {
      return {
        excluded: true,
        code: 'government_civic',
        reason: `Excluded civic/governmental, military, or electoral entity ("${trimmed}").`,
        visitorOverride: false,
      };
    }
  }

  // 6. Check Ordinary Residential, Commercial, Industrial Complexes & Bare Urban Localities/Census Villages
  const isBareSettlementDesc =
    /\b(?:is\s+(?:a|an)\s+(?:(?:small|tiny|large|medium|indian|coastal|census|quiet|historical|ancient|industrial)\s+)?(?:city|town|suburb|village|municipality|nagar\s*palika|nagar\s*panchayat|tehsil|taluka|block|settlement)(?:\s+and\s+(?:a\s+)?(?:municipal\s+(?:council|corporation)|nagar\s*palika|nagar\s*panchayat|taluka|tehsil))?\s+in\b|administrative\s+seat\s+of\s+[^.]{2,40}\s+district|census\s*town|2011\s+census\s+of)\b/i.test(description);
  const nameHasTouristLandmark =
    /\b(fort|palace|museum|temple|mandir|stupa|caves|waterfall|lake|sagar|reservoir|beach|sanctuary|national\s*park|garden|viewpoint|ghat|mahal|heritage|monument)\b/i.test(trimmed);

  if (
    (RESIDENTIAL_COMMERCIAL_INDUSTRIAL_REGEX.test(trimmed) ||
      (isBareSettlementDesc && !nameHasTouristLandmark && !/\b(?:weekend\s+(?:beach\s+)?getaway|popular\s+(?:beach|coastal|tourist)\s+(?:destination|spot|village)|famous\s+for\s+(?:its\s+)?beaches|hill\s+station|beach\s+resort)\b/i.test(description)) ||
      (/\b(residential\s+(?:area|locality|colony|quarter|neighbourhood|neighborhood)|urban\s+locality|(?:oldest\s+)?localit(?:y|ies)\s+of|municipal\s+(?:council|corporation))\b/i.test(description) &&
        !hasStrongTouristEvidence(trimmed, description, category))) &&
    !nameException
  ) {
    return {
      excluded: true,
      code: 'residential_commercial',
      reason: `Excluded ordinary settlement, residential, or municipal entity ("${trimmed}").`,
      visitorOverride: false,
    };
  }

  // 7. Check Ordinary Traffic Circles, Roundabouts, Urban Gate Names (e.g., Chetak Circle, Udiapole, Chandpole, Surajpole)
  // Keep named historic heritage monuments only if clearly heritage monuments/fort gates with visitor significance.
  if (
    (ORDINARY_ROAD_JUNCTION_REGEX.test(trimmed) ||
      /^(?:chandpole|surajpole|udiapole|delhi\s*gate|hathipole|chetak\s*circle|bapu\s*bazar\s*circle)$/i.test(trimmed) ||
      (/\b(?:neighbourhood|neighborhood|suburb|census town|commercial\s*hub|commercial\s*cent(?:re|er)|office\s*complex|central\s*business\s*district|traffic\s*intersection)\b/i.test(description) && !nameException)) &&
    !HISTORIC_GATES_AND_POLS.test(trimmed)
  ) {
    return {
      excluded: true,
      code: 'road_junction',
      reason: `Excluded urban traffic junction/locality label ("${trimmed}") lacking a distinct sightseeing experience.`,
      visitorOverride: false,
    };
  }

  // 8. Check Ordinary Local Stadiums / Sports Academies
  if (ORDINARY_STADIUM_REGEX.test(trimmed) && !/\b(historic|olympic|test\s*cricket\s*ground|lord's|wankhede|eden\s*gardens|museum)\b/i.test(combinedDesc)) {
    return {
      excluded: true,
      code: 'ordinary_stadium_venue',
      reason: `Excluded local stadium/sports facility ("${trimmed}") from leisure sightseeing list.`,
      visitorOverride: false,
    };
  }

  // 9. Ordinary city/district settlement or administrative urban ward Wikipedia summary (e.g. "Ahar, Rajasthan", "Narsinghgarh, Madhya Pradesh", "Parason, Bhopal")
  if (
    (ORDINARY_LOCALITY_OR_SETTLEMENT_REGEX.test(trimmed) && !nameHasTouristLandmark) ||
    (ORDINARY_URBAN_WARD_REGEX.test(trimmed) && !nameException)
  ) {
    return {
      excluded: true,
      code: 'generic_marker',
      reason: `Excluded generic settlement article ("${trimmed}") lacking a discrete visitor site.`,
      visitorOverride: false,
    };
  }

  // 10. Description-only educational / medical Wikipedia entries (e.g., Wikipedia article title doesn't say college, description does)
  if (
    /\b(is a (?:public |private )?(?:university|medical college|college|hospital|bus depot|railway station|diocese|school|suburb|electoral constituency))\b/i.test(
      description
    ) &&
    !descMuseumException &&
    !hasStrongTouristEvidence(trimmed, description, category)
  ) {
    return {
      excluded: true,
      code: 'university_college',
      reason: `Excluded non-tourist institution identified via Wikipedia article context ("${trimmed}").`,
      visitorOverride: false,
    };
  }

  return { excluded: false, visitorOverride: false };
}

function computeStyleMatchScore(
  touristCategory: TouristCategory,
  name: string,
  description: string,
  travelStyle: string,
  interests: string[]
): number {
  const tokens = [travelStyle, ...interests].join(' ').toLowerCase();
  const combined = `${name} ${description}`.toLowerCase();
  let score = 6; // baseline

  const wantsHeritage = /herit|histor|cultur|palace|fort|museum|arch|art/.test(tokens);
  const wantsNature = /natur|scenic|lake|mountain|hill|view|wild|water|eco/.test(tokens);
  const wantsAdventure = /advent|trek|hike|outdoor|safari|sport|backpacking/.test(tokens);
  const wantsSpiritual = /spirit|relig|temple|pilgrim|medit|peace/.test(tokens);
  const wantsFood = /food|culinar|street|market|cafe/.test(tokens);
  const wantsFamily = /family|kids|leisure|relax/.test(tokens);
  const wantsRomantic = /romant|couple|sunset|boat/.test(tokens);

  if (wantsHeritage) {
    if (['palace_fort', 'heritage_monument', 'museum_gallery', 'cultural_center', 'archaeological_site'].includes(touristCategory)) {
      score += 11;
    } else if (touristCategory === 'temple_spiritual' && /\b(historic|century|ancient|carved|unesco)\b/.test(combined)) {
      score += 8;
    } else if (touristCategory === 'lake_waterfront' && /\b(palace|ghat|island|historic|jag mandir)\b/.test(combined)) {
      score += 7;
    } else if (touristCategory === 'garden_park' && /\b(historic|royal|saheliyon|mughal)\b/.test(combined)) {
      score += 7;
    }
  }

  if (wantsNature) {
    if (['lake_waterfront', 'viewpoint_hill', 'garden_park', 'wildlife_sanctuary'].includes(touristCategory)) {
      score += 11;
    } else if (touristCategory === 'adventure_outdoor') {
      score += 7;
    }
  }

  if (wantsAdventure) {
    if (['adventure_outdoor', 'viewpoint_hill', 'wildlife_sanctuary'].includes(touristCategory)) {
      score += 11;
    } else if (touristCategory === 'palace_fort' && /\b(hill|trek|climb|walls|kumbhalgarh)\b/.test(combined)) {
      score += 8;
    }
  }

  if (wantsSpiritual) {
    if (touristCategory === 'temple_spiritual') {
      score += 12;
    } else if (touristCategory === 'lake_waterfront' && /\b(ghat|sacred|kund)\b/.test(combined)) {
      score += 7;
    }
  }

  if (wantsFood) {
    if (touristCategory === 'market_bazaar' || touristCategory === 'local_experience') {
      score += 11;
    }
  }

  if (wantsFamily) {
    if (['garden_park', 'lake_waterfront', 'cultural_center', 'museum_gallery', 'palace_fort'].includes(touristCategory)) {
      score += 8;
    }
  }

  if (wantsRomantic) {
    if (['lake_waterfront', 'viewpoint_hill', 'palace_fort', 'garden_park'].includes(touristCategory)) {
      score += 10;
    }
  }

  if (!wantsHeritage && !wantsNature && !wantsAdventure && !wantsSpiritual && !wantsFood && !wantsFamily && !wantsRomantic) {
    if (['palace_fort', 'lake_waterfront', 'viewpoint_hill', 'museum_gallery', 'heritage_monument', 'cultural_center'].includes(touristCategory)) {
      score += 8;
    }
  }

  return Math.min(18, score);
}

export function classifyAndScoreTouristRelevance(
  poi: Pick<Poi, 'name' | 'category' | 'description' | 'provenance' | 'isMustSee' | 'openingHours' | 'crossRefs'> & {
    sourceUrls?: string[];
  },
  options?: {
    travelStyle?: string;
    interests?: string[];
  }
): TouristRelevanceResult {
  const name = (poi.name || '').trim();
  const description = (poi.description || '').trim();
  const rawCategory = (poi.category || '').trim();

  const exclusion = classifyNonTouristEntity(name, rawCategory, description);
  const { category: touristCategory, normalizedActivityCategory } = inferTouristCategory(name, rawCategory, description);

  if (exclusion.excluded) {
    return {
      eligible: false,
      score: 12,
      inferredCategory: 'excluded',
      touristCategory: 'non_tourist',
      exclusionCode: exclusion.code,
      exclusionReason: exclusion.reason,
      signals: {
        categoryExperienceScore: 0,
        significanceScore: 2,
        sourceQualityScore: Math.round((poi.provenance?.confidence ?? 0.5) * 10),
        styleMatchScore: 0,
        visitorClarityScore: 0,
      },
      visitorExperienceSummary: 'Not a recreational or heritage visitor site.',
      isVisitorOverrideApplied: false,
    };
  }

  // Signal 1: Category & Core Visitor Experience (0..32)
  const categoryWeights: Record<TouristCategory, number> = {
    palace_fort: 30,
    heritage_monument: 27,
    museum_gallery: 27,
    lake_waterfront: 27,
    viewpoint_hill: 26,
    cultural_center: 26,
    archaeological_site: 26,
    wildlife_sanctuary: 25,
    garden_park: 24,
    temple_spiritual: 24,
    adventure_outdoor: 24,
    market_bazaar: 21,
    local_experience: 16,
  };
  let categoryExperienceScore = categoryWeights[touristCategory] ?? 16;

  // Penalize weak uncategorized local_experience with short/vague description
  const combinedText = `${name} ${description}`.toLowerCase();
  if (
    touristCategory === 'local_experience' &&
    !/\b(tour|experience|craft|boat|walk|heritage|scenic|panoramic|famous|royal|century|temple|lake|fort)\b/i.test(combinedText)
  ) {
    categoryExperienceScore = 10;
  }

  // Signal 2: Historical, Cultural & Natural Significance (0..24)
  let significanceScore = 8;
  if (poi.isMustSee) significanceScore += 9;
  if (/\b(unesco|world heritage|iconic|signature|century|maharana|mewar|royal|ancient|historic|16th|17th|18th|19th|monsoon palace|largest|panoramic|island palace|jyotirlinga?|shakti\s*peeth|char\s*dham|main\s*ghat|principal|sacred|renowned|famous|pilgrimage|cathedral|basilica|stupa|observatory)\b/i.test(combinedText)) {
    significanceScore += 7;
  }
  if (/\b(national|state protected|asi|archaeological|built in|heritage site)\b/i.test(combinedText)) {
    significanceScore += 4;
  }
  if (poi.crossRefs?.wikidataQid) significanceScore += 3;
  significanceScore = Math.min(24, significanceScore);

  // Signal 3: Source Quality & Corroboration (0..16)
  const source = (poi.provenance?.source || '').toLowerCase();
  let sourceQualityScore = Math.round((poi.provenance?.confidence ?? 0.65) * 10);
  if (source === 'curated' || source === 'geoapify') sourceQualityScore += 4;
  if (poi.crossRefs?.wikidataQid && (source === 'osm' || source === 'curated' || source === 'geoapify')) {
    sourceQualityScore += 3;
  }
  if ((poi.sourceUrls?.length || 0) >= 2) sourceQualityScore += 2;
  sourceQualityScore = Math.min(16, sourceQualityScore);

  // Signal 4: Travel Style & Interest Relevance (0..18)
  const styleMatchScore = computeStyleMatchScore(
    touristCategory,
    name,
    description,
    options?.travelStyle || '',
    options?.interests || []
  );

  // Signal 5: Visitor Experience Clarity & Accessibility (0..10)
  let visitorClarityScore = 3;
  if (description.length >= 65) visitorClarityScore += 3;
  if (/\b(boat|museum|walk|view|architecture|sunset|sunrise|show|dance|garden|temple|sanctuary|galleries|courtyard|ramparts|panoramic)\b/i.test(combinedText)) {
    visitorClarityScore += 3;
  }
  if (poi.openingHours && !/unknown|unconfirmed/i.test(poi.openingHours)) {
    visitorClarityScore += 1;
  }
  visitorClarityScore = Math.min(10, visitorClarityScore);

  const totalScore = Math.min(
    100,
    Math.round(categoryExperienceScore + significanceScore + sourceQualityScore + styleMatchScore + visitorClarityScore)
  );

  const eligible = totalScore >= MIN_TOURIST_RELEVANCE_SCORE;

  return {
    eligible,
    score: totalScore,
    inferredCategory: normalizedActivityCategory,
    touristCategory,
    ...(eligible
      ? {}
      : {
          exclusionCode: 'low_tourist_relevance' as const,
          exclusionReason: `Tourist relevance score ${totalScore}/100 is below threshold (${MIN_TOURIST_RELEVANCE_SCORE}).`,
        }),
    signals: {
      categoryExperienceScore,
      significanceScore,
      sourceQualityScore,
      styleMatchScore,
      visitorClarityScore,
    },
    visitorExperienceSummary: description.length > 0 ? description : `${touristCategory.replace(/_/g, ' ')} visitor attraction`,
    isVisitorOverrideApplied: exclusion.visitorOverride,
  };
}

export type PoiAvailabilityStatus =
  | 'verified_accessible'
  | 'access_info_unavailable'
  | 'temporarily_closed'
  | 'seasonal_or_restricted'
  | 'not_suitable';

/**
 * Evaluates practical visitability without inventing opening hours or live status.
 */
export function evaluatePoiAvailability(
  poi: Pick<Poi, 'name' | 'category' | 'description' | 'openingHours' | 'provenance'> & {
    estimatedFields?: string[];
    openingHoursVerified?: boolean;
  },
  targetDate?: Date
): { status: PoiAvailabilityStatus; note: string } {
  const combined = `${poi.name} ${poi.description || ''} ${poi.openingHours || ''}`.toLowerCase();

  if (/\b(temporarily closed|permanently closed|closed until further notice)\b/i.test(combined)) {
    return { status: 'temporarily_closed', note: 'Flagged as closed in source data; verify before travel.' };
  }

  const weekdayName = targetDate && !isNaN(targetDate.getTime())
    ? targetDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
    : '';
  if (weekdayName && poi.openingHours && /closed\s+on/i.test(poi.openingHours) && poi.openingHours.toLowerCase().includes(weekdayName)) {
    return { status: 'temporarily_closed', note: `Closed on ${weekdayName} per known weekly schedule.` };
  }

  if (/\b(low tide|tide|ferry|boat crossing|jetty|island fort|offshore|monsoon|seasonal|permit required|koyna|tiger reserve)\b/i.test(combined)) {
    return {
      status: 'seasonal_or_restricted',
      note: 'Tide, ferry, seasonal weather, or entry permit restrictions may apply — confirm locally before departure.',
    };
  }

  const hoursVerified = Boolean(
    poi.openingHours &&
    !poi.estimatedFields?.includes('openingHours') &&
    poi.openingHoursVerified !== false
  );
  if (hoursVerified || poi.provenance?.source === 'curated') {
    return {
      status: 'verified_accessible',
      note: hoursVerified ? `Schedule recorded: ${poi.openingHours}` : 'Public tourist attraction verified; confirm seasonal hours locally.',
    };
  }

  return {
    status: 'access_info_unavailable',
    note: 'Real location verified; live opening hours unavailable — verify locally.',
  };
}
