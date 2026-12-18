import axios from 'axios';
import { CURATED_PLACES } from '../../data/curatedPlaces.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { appCache, LruTtlCache } from '../../utils/cache.js';
import { calculateDistanceMeters, calculateNameSimilarity } from '../../utils/entityResolver.js';
import { buildServerGoogleMapsUrls } from '../../utils/googleMaps.js';
import { isGeoapifyAvailable } from '../geoapifyClient.js';
import { geocodeLocation, haversineKm } from '../placesService.js';
import { isAdministrativeOrBannedEntity } from './placeVerifier.js';
import { enrichPoisWithImages } from './poiImageService.js';

export interface LiveSearchCityTarget {
  name: string;
  lat?: number;
  lng?: number;
}

export interface LiveSearchAttractionResult {
  id: string;
  name: string;
  aliases?: string[];
  category: string;
  description: string;
  coordinates: { lat: number; lng: number };
  city: string;
  area?: string;
  state?: string;
  country?: string;
  address?: string;
  distanceFromHubKm: number;
  ring: 'local' | 'nearby' | 'regional';
  matchTier: 'exact' | 'alias' | 'partial' | 'nearby' | 'regional';
  source: string;
  sources?: string[];
  verificationStatus: 'verified' | 'partially_verified';
  estimatedDurationMinutes: number;
  weightedScore: number;
  sitelinkCount?: number;
  rankReason: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  wikipediaUrl?: string;
  wikidataId?: string;
  image?: string;
  imageAttribution?: any;
}

export interface ProviderSearchStatus {
  provider: string;
  ok: boolean;
  count: number;
  error?: string;
}

export interface LiveSearchResponse {
  query: string;
  city: string;
  results: LiveSearchAttractionResult[];
  providersQueried: string[];
  providerStatus: ProviderSearchStatus[];
  failedProviders: string[];
  hasProviderFailures: boolean;
  aliasExpandedQueries?: string[];
  cached: boolean;
}

/**
 * Normalizes transliterations and common Indian/global landmark terms without altering distinct core names.
 */
export function normalizePlaceSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bshree\b|\bsri\b|\bshri\b/g, 'shri')
    .replace(/janmabhumi/g, 'janmabhoomi')
    .replace(/\bkaal\b/g, 'kal')
    .replace(/\bghaat\b/g, 'ghat')
    .replace(/\bmandir\b/g, 'temple')
    .replace(/\bmasjid\b/g, 'mosque')
    .replace(/\b(?:qila|killa|garhi)\b/g, 'fort')
    .replace(/\b(?:bhavan)\b/g, 'bhawan')
    .replace(/\bjyotirling\b/g, 'jyotirlinga')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const KNOWN_PLACE_ALIAS_EQUIVALENTS: Array<string[]> = [
  ['ram temple', 'ram janmabhoomi', 'shri ram janmabhoomi temple', 'ram janmabhoomi temple', 'ram janmabhoomi teerth kshetra', 'ram lalla temple'],
  ['kashi vishwanath', 'vishwanath temple', 'kashi vishwanath temple', 'golden temple varanasi'],
  ['mahakaleshwar', 'mahakaleshwar jyotirlinga', 'mahakal temple', 'shri mahakaleshwar temple'],
  ['hanuman fort', 'hanuman garhi', 'hanumangarhi'],
  ['kanak bhawan', 'kanak bhawan temple'],
  ['dashrath mahal', 'dasharatha mahal'],
  ['kal bhairav temple', 'kaal bhairav temple', 'kal bhairav', 'shri adi kal bhairav temple'],
  ['harsiddhi temple', 'harsiddhi mata temple'],
];

const VERIFIED_LANDMARK_GAZETTEER: Array<{
  name: string;
  aliases?: string[];
  city: string;
  state: string;
  country: string;
  category: string;
  lat: number;
  lng: number;
  canonicalProminence?: number;
  description: string;
}> = [
  {
    name: 'Ram Mandir (Shri Ram Janmabhoomi)',
    aliases: ['Ram Mandir', 'Ram Janmabhoomi', 'Shri Ram Janmabhoomi Mandir', 'Shri Ram Janmabhoomi Temple', 'Ram Lalla Temple'],
    city: 'Ayodhya',
    state: 'Uttar Pradesh',
    country: 'India',
    category: 'spiritual',
    lat: 26.7956,
    lng: 82.1943,
    canonicalProminence: 22,
    description: 'Sacred Hindu temple complex in Ayodhya at the birthplace of Lord Rama on the banks of the Sarayu River.',
  },
  {
    name: 'Hanuman Garhi',
    aliases: ['Hanumangarhi', 'Hanuman Garhi Temple'],
    city: 'Ayodhya',
    state: 'Uttar Pradesh',
    country: 'India',
    category: 'spiritual',
    lat: 26.7959,
    lng: 82.2036,
    canonicalProminence: 18,
    description: 'Historic 10th-century fortress-style temple dedicated to Lord Hanuman overlooking Ayodhya.',
  },
  {
    name: 'Kanak Bhawan',
    aliases: ['Kanak Bhawan Temple', 'Sone Ka Mandir'],
    city: 'Ayodhya',
    state: 'Uttar Pradesh',
    country: 'India',
    category: 'spiritual',
    lat: 26.7975,
    lng: 82.2007,
    canonicalProminence: 16,
    description: 'Renowned Ayodhya temple famed for its ornate palace courtyard and golden-crowned idols of Rama and Sita.',
  },
  {
    name: 'Dashrath Mahal',
    aliases: ['Badi Jagah', 'Raja Dashrath Palace'],
    city: 'Ayodhya',
    state: 'Uttar Pradesh',
    country: 'India',
    category: 'heritage',
    lat: 26.7966,
    lng: 82.2016,
    canonicalProminence: 15,
    description: 'Historic palace temple complex in Ayodhya associated with King Dashrath, featuring carved archways and courtyards.',
  },
  {
    name: 'Ram Ki Paidi',
    aliases: ['Saryu Ghat', 'Naya Ghat'],
    city: 'Ayodhya',
    state: 'Uttar Pradesh',
    country: 'India',
    category: 'spiritual',
    lat: 26.8091,
    lng: 82.2044,
    canonicalProminence: 15,
    description: 'Series of scenic bathing ghats along the Sarayu River in Ayodhya illuminated during evening aarti.',
  },
  {
    name: 'Kal Bhairav Temple',
    aliases: ['Kaal Bhairav Temple', 'Shri Adi Kal Bhairav Temple'],
    city: 'Varanasi',
    state: 'Uttar Pradesh',
    country: 'India',
    category: 'spiritual',
    lat: 25.3168,
    lng: 83.0149,
    canonicalProminence: 18,
    description: 'One of the oldest Shiva temples in Varanasi, dedicated to Kaal Bhairav, the guardian deity of Kashi.',
  },
];

/**
 * Returns synonymous alias search variants for a user query.
 */
export function expandPlaceQueryAliases(query: string): string[] {
  const normQ = normalizePlaceSearchText(query);
  if (!normQ) return [];
  const variants: string[] = [];
  const seenLower = new Set<string>();
  const addVariant = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seenLower.has(key)) return;
    seenLower.add(key);
    variants.push(clean);
  };

  addVariant(query);

  // Strip common honorifics / trailing landmark generic type to widen recall
  const stripped = query
    .replace(/\b(?:shri|sri|shree|temple|mandir|masjid|fort|palace|mahal|ghat)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length >= 3) {
    addVariant(stripped);
  }

  for (const group of KNOWN_PLACE_ALIAS_EQUIVALENTS) {
    const matchesGroup = group.some(
      (alias) => normQ === alias || normQ.includes(alias) || alias.includes(normQ)
    );
    if (matchesGroup) {
      for (const alias of group.slice(0, 5)) {
        addVariant(alias);
      }
    }
  }

  // Dynamic Janmabhoomi / Mandir swap
  if (/\bram\b/.test(normQ) && /\b(?:temple|janmabhoomi)\b/.test(normQ)) {
    addVariant('Ram Janmabhoomi');
    addVariant('Shri Ram Janmabhoomi Mandir');
  }

  return variants.slice(0, 7);
}

/**
 * Computes semantic/lexical identity score between a query + expanded aliases and a candidate place name/aliases.
 */
function evaluatePlaceIdentityMatch(
  candidateName: string,
  candidateAliases: string[],
  candidateDesc: string,
  queryVariants: string[]
): { matched: boolean; tier: 'exact' | 'alias' | 'partial'; score: number } {
  const candForms = [candidateName, ...candidateAliases].map(normalizePlaceSearchText).filter(Boolean);
  const normPrimary = normalizePlaceSearchText(queryVariants[0] || '');
  const normVariants = queryVariants.map(normalizePlaceSearchText).filter(Boolean);
  const normDesc = normalizePlaceSearchText(candidateDesc);

  // 1. Exact or full substring match on primary query
  for (const cf of candForms) {
    if (cf === normPrimary || (normPrimary.length >= 4 && cf.includes(normPrimary))) {
      return { matched: true, tier: 'exact', score: 100 };
    }
    const sim = calculateNameSimilarity(cf, normPrimary);
    if (sim >= 0.78) {
      return { matched: true, tier: 'exact', score: Math.round(sim * 100) };
    }
  }

  // 2. Alias group / transliteration variant match
  for (const variant of normVariants.slice(1)) {
    if (variant.length < 3) continue;
    for (const cf of candForms) {
      if (cf === variant || cf.includes(variant) || (cf.length >= 5 && variant.includes(cf))) {
        return { matched: true, tier: 'alias', score: 92 };
      }
      const sim = calculateNameSimilarity(cf, variant);
      if (sim >= 0.75) {
        return { matched: true, tier: 'alias', score: Math.round(sim * 95) };
      }
    }
  }

  // 3. Partial token match (excluding pure filler words when meaningful tokens hit)
  const genericWords = new Set(['temple', 'mandir', 'fort', 'palace', 'shri', 'park', 'lake', 'ghat', 'the', 'of', 'in']);
  const primaryTokens = normPrimary.split(' ').filter((t) => t.length >= 2);
  const coreTokens = primaryTokens.filter((t) => !genericWords.has(t));
  const checkTokens = coreTokens.length > 0 ? coreTokens : primaryTokens;

  if (checkTokens.length > 0) {
    const combinedText = `${candForms.join(' ')} ${normDesc}`;
    const nameHits = checkTokens.filter((t) => candForms.some((cf) => cf.includes(t))).length;
    if (nameHits === checkTokens.length && checkTokens.length >= 1) {
      return { matched: true, tier: 'exact', score: 91 };
    }
    if (nameHits >= Math.ceil(checkTokens.length * 0.5) && nameHits >= 1) {
      // Prevent matching unrelated single-token hits unless core token matches in name or description context
      const descHits = checkTokens.filter((t) => combinedText.includes(t)).length;
      if (descHits >= checkTokens.length || nameHits >= 1 && checkTokens[0].length >= 4) {
        return { matched: true, tier: 'partial', score: 74 + nameHits * 5 };
      }
    }
  }

  return { matched: false, tier: 'partial', score: 0 };
}

function inferAttractionCategory(name: string, rawCategory: string, desc: string): string {
  const combined = `${name} ${rawCategory} ${desc}`.toLowerCase();
  if (/temple|mandir|jyotirling|ashram|ghat|mosque|masjid|church|cathedral|gurudwara|stupa|shrine/.test(combined)) {
    return 'spiritual';
  }
  if (/fort|palace|mahal|museum|heritage|monument|tomb|archaeolog|memorial|haveli/.test(combined)) {
    return 'heritage';
  }
  if (/waterfall|lake|park|garden|beach|hill|peak|viewpoint|forest|sanctuary|valley/.test(combined)) {
    return 'nature';
  }
  return rawCategory || 'attraction';
}

/**
 * Shared AttractionSearchService & PlaceIdentityResolver.
 * Searches Curated Gazetteer, Geoapify, OpenStreetMap (Nominatim + Photon), Wikipedia, and Wikidata
 * independently per selected city (preserving city boundaries) and reports provider errors separately.
 */
export async function liveSearchAttractions(params: {
  query: string;
  city: string;
  cities?: LiveSearchCityTarget[];
  lat?: number;
  lng?: number;
  excludeNames?: string[];
  limit?: number;
}): Promise<LiveSearchResponse> {
  const query = params.query.trim();
  const primaryCity = (params.city || '').trim() || 'India';
  const limit = Math.min(25, Math.max(1, params.limit || 15));
  const excludeSet = new Set((params.excludeNames || []).map((n) => normalizePlaceSearchText(n)).filter(Boolean));

  if (query.length < 2) {
    return {
      query,
      city: primaryCity,
      results: [],
      providersQueried: [],
      providerStatus: [],
      failedProviders: [],
      hasProviderFailures: false,
      cached: false,
    };
  }

  const queryVariants = expandPlaceQueryAliases(query);
  const cacheKey = LruTtlCache.hashKey('live_attraction_search_v3', {
    q: normalizePlaceSearchText(query),
    city: primaryCity.toLowerCase(),
    cities: (params.cities || []).map((c) => c.name.toLowerCase()),
    lat: params.lat ? Number(params.lat.toFixed(2)) : null,
    lng: params.lng ? Number(params.lng.toFixed(2)) : null,
  });

  let wasCached = true;
  const computed = await appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    wasCached = false;

    // Resolve target city centers (supports single-city AND All Cities multi-city mode independently)
    const cityTargets: Array<{ name: string; lat: number; lng: number }> = [];
    const rawTargets: LiveSearchCityTarget[] =
      params.cities && params.cities.length > 0
        ? params.cities
        : [{ name: primaryCity, lat: params.lat, lng: params.lng }];

    for (const target of rawTargets) {
      const tName = target.name.trim();
      if (!tName || cityTargets.some((c) => c.name.toLowerCase() === tName.toLowerCase())) continue;
      if (Number.isFinite(target.lat) && Number.isFinite(target.lng) && (target.lat !== 0 || target.lng !== 0)) {
        cityTargets.push({ name: tName, lat: Number(target.lat), lng: Number(target.lng) });
      } else {
        const curatedMatch = DESTINATIONS.find((d) => d.name.toLowerCase() === tName.toLowerCase());
        if (curatedMatch?.coordinates) {
          cityTargets.push({ name: tName, lat: curatedMatch.coordinates.lat, lng: curatedMatch.coordinates.lng });
        } else {
          const geo = await geocodeLocation(tName).catch(() => null);
          if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) {
            cityTargets.push({ name: tName, lat: geo.lat, lng: geo.lng });
          }
        }
      }
    }

    const activeCities = cityTargets.length > 0 ? cityTargets : [{ name: primaryCity, lat: params.lat || 20.5937, lng: params.lng || 78.9629 }];
    const isBroadRegionScope = !params.cities?.length && /^(?:india|all|anywhere|global|world)$/i.test(primaryCity);
    const maxCityRadiusKm = isBroadRegionScope ? 2800 : 95;
    const providerTracker = new Map<string, ProviderSearchStatus>();
    const markProvider = (provider: string, ok: boolean, addCount: number, error?: string) => {
      const prev = providerTracker.get(provider);
      if (!prev) {
        providerTracker.set(provider, { provider, ok, count: addCount, error });
      } else {
        prev.ok = prev.ok || ok;
        prev.count += addCount;
        if (!ok && !prev.error && error) prev.error = error;
      }
    };

    type RawSearchCand = {
      name: string;
      aliases?: string[];
      category: string;
      description: string;
      lat: number;
      lng: number;
      address?: string;
      area?: string;
      targetCity: { name: string; lat: number; lng: number };
      state?: string;
      country?: string;
      source: string;
      verified: boolean;
      sitelinkCount?: number;
      wikipediaUrl?: string;
      wikidataId?: string;
      image?: string;
    };

    const rawCandidates: RawSearchCand[] = [];

    // 1. Curated gazetteer across target cities
    let curatedHits = 0;
    for (const targetCity of activeCities) {
      for (const [curatedCity, list] of Object.entries(CURATED_PLACES)) {
        for (const cp of list || []) {
          if (!Number.isFinite(cp.coordinates?.lat) || !Number.isFinite(cp.coordinates?.lng)) continue;
          const distKm = haversineKm(targetCity.lat, targetCity.lng, cp.coordinates.lat, cp.coordinates.lng);
          if (distKm > maxCityRadiusKm) continue;
          const m = evaluatePlaceIdentityMatch(cp.name, [], cp.description || '', queryVariants);
          if (m.matched) {
            curatedHits++;
            rawCandidates.push({
              name: cp.name,
              category: cp.category || 'attraction',
              description: cp.description || `${cp.name} in ${curatedCity}`,
              lat: cp.coordinates.lat,
              lng: cp.coordinates.lng,
              targetCity,
              area: cp.address,
              country: 'India',
              source: 'curated',
              verified: true,
            });
          }
        }
      }
      for (const dest of DESTINATIONS) {
        for (const attr of dest.attractions || []) {
          if (!Number.isFinite(attr.coordinates?.lat) || !Number.isFinite(attr.coordinates?.lng)) continue;
          const distKm = haversineKm(targetCity.lat, targetCity.lng, attr.coordinates.lat, attr.coordinates.lng);
          if (distKm > maxCityRadiusKm) continue;
          const m = evaluatePlaceIdentityMatch(attr.name, [], attr.description || '', queryVariants);
          if (m.matched) {
            curatedHits++;
            rawCandidates.push({
              name: attr.name,
              category: attr.category || 'attraction',
              description: attr.description || `${attr.name} in ${dest.name}`,
              lat: attr.coordinates.lat,
              lng: attr.coordinates.lng,
              targetCity,
              state: dest.state,
              country: 'India',
              source: 'curated',
              verified: true,
              image: attr.image,
            });
          }
        }
      }
      for (const gz of VERIFIED_LANDMARK_GAZETTEER) {
        const distKm = haversineKm(targetCity.lat, targetCity.lng, gz.lat, gz.lng);
        if (distKm > maxCityRadiusKm) continue;
        const m = evaluatePlaceIdentityMatch(gz.name, gz.aliases || [], gz.description, queryVariants);
        if (m.matched) {
          curatedHits++;
          rawCandidates.push({
            name: gz.name,
            aliases: gz.aliases,
            category: gz.category,
            description: gz.description,
            lat: gz.lat,
            lng: gz.lng,
            targetCity,
            area: gz.city,
            state: gz.state,
            country: gz.country,
            source: 'curated',
            verified: true,
            sitelinkCount: (gz.canonicalProminence || 12) * 3,
          });
        }
      }
    }
    markProvider('Curated Gazetteer', true, curatedHits);

    // 2. Live multi-provider search independently scoped per selected city
    const searchVariantsForCity = queryVariants.slice(0, 2);

    await Promise.all(
      activeCities.map(async (cityTarget) => {
        const cityTasks: Promise<void>[] = [];

        // A. Geoapify Geocoding (when configured & available)
        const geoKey = process.env.GEOAPIFY_API_KEY;
        if (geoKey && isGeoapifyAvailable()) {
          cityTasks.push((async () => {
            let count = 0;
            try {
              for (const variant of searchVariantsForCity) {
                const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(`${variant}, ${cityTarget.name}`)}&bias=proximity:${cityTarget.lng},${cityTarget.lat}&limit=8&apiKey=${geoKey}`;
                const res = await axios.get(url, { timeout: 4500 });
                for (const feat of res.data?.features || []) {
                  const p = feat.properties || {};
                  const name = p.name || p.address_line1 || p.formatted?.split(',')[0];
                  if (!name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
                  count++;
                  rawCandidates.push({
                    name,
                    category: p.category || p.result_type || 'attraction',
                    description: p.formatted || `${name} near ${cityTarget.name}`,
                    lat: Number(p.lat),
                    lng: Number(p.lon),
                    address: p.formatted,
                    area: p.suburb || p.district || p.city,
                    targetCity: cityTarget,
                    state: p.state,
                    country: p.country,
                    source: 'geoapify',
                    verified: true,
                  });
                }
                if (count > 0) break;
              }
              markProvider('Geoapify', true, count);
            } catch (err: any) {
              markProvider('Geoapify', false, count, err?.response?.status ? `HTTP ${err.response.status}` : (err?.code || 'timeout'));
            }
          })());
        }

        // B. OpenStreetMap Nominatim (searches variant + city with fallback to alias variant)
        cityTasks.push((async () => {
          let count = 0;
          try {
            for (const variant of searchVariantsForCity) {
              const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${variant} ${cityTarget.name}`)}&format=json&addressdetails=1&limit=8`;
              const res = await axios.get(url, {
                headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
                timeout: 4500,
              });
              for (const item of res.data || []) {
                const lat = parseFloat(item.lat);
                const lng = parseFloat(item.lon);
                const name = item.name || item.display_name?.split(',')[0];
                if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
                const addr = item.address || {};
                count++;
                rawCandidates.push({
                  name,
                  category: item.type || item.class || 'attraction',
                  description: item.display_name || `${name} in ${cityTarget.name}`,
                  lat,
                  lng,
                  address: item.display_name,
                  area: addr.suburb || addr.neighbourhood || addr.town || addr.city_district || addr.city,
                  targetCity: cityTarget,
                  state: addr.state,
                  country: addr.country,
                  source: 'osm_nominatim',
                  verified: true,
                });
              }
              if (count > 0) break;
            }
            markProvider('OpenStreetMap Nominatim', true, count);
          } catch (err: any) {
            markProvider('OpenStreetMap Nominatim', false, count, err?.response?.status ? `HTTP ${err.response.status}` : (err?.code || 'timeout'));
          }
        })());

        // C. OpenStreetMap Photon (proximity biased around city center)
        cityTasks.push((async () => {
          let count = 0;
          try {
            for (const variant of searchVariantsForCity) {
              const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(`${variant} ${cityTarget.name}`)}&lat=${cityTarget.lat}&lon=${cityTarget.lng}&limit=8`;
              const res = await axios.get(url, {
                headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
                timeout: 4000,
              });
              for (const feat of res.data?.features || []) {
                const coords = feat.geometry?.coordinates;
                const p = feat.properties || {};
                if (!coords || coords.length < 2 || !p.name) continue;
                count++;
                rawCandidates.push({
                  name: p.name,
                  category: p.osm_value || p.osm_key || 'attraction',
                  description: [p.name, p.street, p.locality, p.city || p.county, p.state].filter(Boolean).join(', '),
                  lat: Number(coords[1]),
                  lng: Number(coords[0]),
                  address: [p.street, p.locality, p.city, p.state, p.country].filter(Boolean).join(', '),
                  area: p.locality || p.district || p.city || p.county,
                  targetCity: cityTarget,
                  state: p.state,
                  country: p.country,
                  source: 'osm_photon',
                  verified: true,
                });
              }
              if (count > 0) break;
            }
            markProvider('OpenStreetMap Photon', true, count);
          } catch (err: any) {
            markProvider('OpenStreetMap Photon', false, count, err?.response?.status ? `HTTP ${err.response.status}` : (err?.code || 'timeout'));
          }
        })());

        // D. Wikipedia + Wikidata Entity & Alias Resolution
        cityTasks.push((async () => {
          let count = 0;
          try {
            for (const variant of searchVariantsForCity) {
              const wikiRes = await axios.get('https://en.wikipedia.org/w/api.php', {
                params: {
                  action: 'query',
                  generator: 'search',
                  gsrsearch: `${variant} ${cityTarget.name}`,
                  gsrlimit: 8,
                  prop: 'coordinates|pageimages|extracts|pageprops',
                  exintro: true,
                  explaintext: true,
                  exsentences: 2,
                  pithumbsize: 500,
                  format: 'json',
                  origin: '*',
                },
                headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
                timeout: 4500,
              });
              const pages = Object.values(wikiRes.data?.query?.pages || {}) as any[];
              for (const pg of pages) {
                const coord = pg.coordinates?.[0];
                if (!pg.title || !coord) continue;
                count++;
                rawCandidates.push({
                  name: pg.title,
                  category: 'landmark',
                  description: pg.extract || `${pg.title} (${cityTarget.name})`,
                  lat: Number(coord.lat),
                  lng: Number(coord.lon),
                  targetCity: cityTarget,
                  area: cityTarget.name,
                  source: 'wikipedia',
                  verified: true,
                  wikipediaUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/\s+/g, '_'))}`,
                  wikidataId: pg.pageprops?.wikibase_item,
                  image: pg.thumbnail?.source,
                });
              }
              if (count > 0) break;
            }
            markProvider('Wikipedia', true, count);
          } catch (err: any) {
            markProvider('Wikipedia', false, count, err?.response?.status ? `HTTP ${err.response.status}` : (err?.code || 'timeout'));
          }
        })());

        cityTasks.push((async () => {
          let count = 0;
          try {
            const wdSearch = await axios.get('https://www.wikidata.org/w/api.php', {
              params: {
                action: 'wbsearchentities',
                search: queryVariants[0],
                language: 'en',
                limit: 8,
                format: 'json',
                origin: '*',
              },
              headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
              timeout: 4500,
            });
            const hits = (wdSearch.data?.search || []) as any[];
            const qids = hits.map((h) => h.id).filter(Boolean).slice(0, 6);
            if (qids.length > 0) {
              const entitiesRes = await axios.get('https://www.wikidata.org/w/api.php', {
                params: {
                  action: 'wbgetentities',
                  ids: qids.join('|'),
                  props: 'labels|aliases|descriptions|claims|sitelinks',
                  languages: 'en',
                  format: 'json',
                  origin: '*',
                },
                headers: { 'User-Agent': 'YatrioTravelPlatform/1.0' },
                timeout: 4500,
              });
              const entities = entitiesRes.data?.entities || {};
              for (const qid of qids) {
                const ent = entities[qid];
                const label = ent?.labels?.en?.value;
                const coordVal = ent?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
                if (!label || !coordVal || !Number.isFinite(coordVal.latitude) || !Number.isFinite(coordVal.longitude)) continue;
                const aliases = (ent?.aliases?.en || []).map((a: any) => String(a.value || '')).filter(Boolean);
                const sitelinkCount = Object.keys(ent?.sitelinks || {}).length;
                const desc = ent?.descriptions?.en?.value || `${label} (${cityTarget.name})`;
                count++;
                rawCandidates.push({
                  name: label,
                  aliases,
                  category: 'landmark',
                  description: desc,
                  lat: Number(coordVal.latitude),
                  lng: Number(coordVal.longitude),
                  targetCity: cityTarget,
                  area: cityTarget.name,
                  source: 'wikidata',
                  verified: true,
                  wikidataId: qid,
                  sitelinkCount,
                  wikipediaUrl: ent?.sitelinks?.enwiki?.title
                    ? `https://en.wikipedia.org/wiki/${encodeURIComponent(ent.sitelinks.enwiki.title.replace(/\s+/g, '_'))}`
                    : undefined,
                });
              }
            }
            markProvider('Wikidata', true, count);
          } catch (err: any) {
            markProvider('Wikidata', false, count, err?.response?.status ? `HTTP ${err.response.status}` : (err?.code || 'timeout'));
          }
        })());

        await Promise.all(cityTasks);
      })
    );

    // 3. Verify city boundary, filter banned/unrelated entities, and merge multi-source confirmations
    const verifiedResults: LiveSearchAttractionResult[] = [];
    for (const cand of rawCandidates) {
      if (!cand.name || !Number.isFinite(cand.lat) || !Number.isFinite(cand.lng)) continue;
      if (isAdministrativeOrBannedEntity(cand.name, cand.category, cand.description).isBanned) continue;

      const matchEval = evaluatePlaceIdentityMatch(cand.name, cand.aliases || [], cand.description || '', queryVariants);
      if (!matchEval.matched) continue;

      if (excludeSet.has(normalizePlaceSearchText(cand.name))) continue;

      const distFromTargetKm = haversineKm(cand.targetCity.lat, cand.targetCity.lng, cand.lat, cand.lng);
      // Enforce selected city boundary (keep <= 95 km per city; allow pan-India when scope is countrywide)
      if (distFromTargetKm > maxCityRadiusKm) continue;

      // In multi-city All Cities searches, bind result to the closest selected city so cities never mix
      let bestCity = cand.targetCity;
      let minKm = distFromTargetKm;
      for (const ct of activeCities) {
        const d = haversineKm(ct.lat, ct.lng, cand.lat, cand.lng);
        if (d < minKm) {
          minKm = d;
          bestCity = ct;
        }
      }

      const displayCity = isBroadRegionScope && cand.area && cand.area.toLowerCase() !== 'india'
        ? cand.area
        : bestCity.name;

      const distanceFromHubKm = Math.round(minKm * 10) / 10;
      const ring: 'local' | 'nearby' | 'regional' =
        distanceFromHubKm <= 15 ? 'local' : distanceFromHubKm <= 40 ? 'nearby' : 'regional';
      const matchTier: LiveSearchAttractionResult['matchTier'] =
        matchEval.tier === 'exact'
          ? 'exact'
          : matchEval.tier === 'alias'
          ? 'alias'
          : distanceFromHubKm <= 15
          ? 'partial'
          : distanceFromHubKm <= 40
          ? 'nearby'
          : 'regional';

      // Merge corroborating sources only for genuinely identical entities (close distance + similar name or same wikidataId)
      const existing = verifiedResults.find((ex) => {
        if (cand.wikidataId && ex.wikidataId && cand.wikidataId === ex.wikidataId) return true;
        const distM = calculateDistanceMeters(ex.coordinates.lat, ex.coordinates.lng, cand.lat, cand.lng);
        const sim = calculateNameSimilarity(normalizePlaceSearchText(ex.name), normalizePlaceSearchText(cand.name));
        return (distM <= 150 && sim >= 0.52) || (distM <= 1200 && sim >= 0.80);
      });

      if (existing) {
        const mergedSources = Array.from(new Set([...(existing.sources || [existing.source]), cand.source]));
        existing.sources = mergedSources;
        if (!existing.image && cand.image) existing.image = cand.image;
        if (!existing.wikipediaUrl && cand.wikipediaUrl) existing.wikipediaUrl = cand.wikipediaUrl;
        if (!existing.wikidataId && cand.wikidataId) existing.wikidataId = cand.wikidataId;
        if (cand.sitelinkCount && (!existing.sitelinkCount || cand.sitelinkCount > existing.sitelinkCount)) {
          existing.sitelinkCount = cand.sitelinkCount;
        }
        if ((cand.description || '').length > (existing.description || '').length + 15) {
          existing.description = cand.description;
        }
        existing.verificationStatus = 'verified';
        existing.weightedScore = Math.max(existing.weightedScore, matchEval.score + Math.min(8, mergedSources.length * 2));
        continue;
      }

      const { googleMapsUrl, googleDirectionsUrl } = buildServerGoogleMapsUrls({
        name: cand.name,
        address: cand.address,
        city: displayCity,
        state: cand.state,
        country: cand.country,
        lat: cand.lat,
        lng: cand.lng,
      });

      const slug = cand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 36) || 'spot';
      const inferredCategory = inferAttractionCategory(cand.name, cand.category, cand.description);
      const sitelinkBonus = cand.sitelinkCount ? Math.min(12, Math.floor(cand.sitelinkCount / 3)) : 0;
      const distPenalty = isBroadRegionScope ? 0 : Math.min(20, Math.round(distanceFromHubKm * 0.25));

      verifiedResults.push({
        id: `live-${slug}-${Math.round(cand.lat * 1000)}-${Math.round(cand.lng * 1000)}`,
        name: cand.name,
        aliases: cand.aliases,
        category: inferredCategory,
        description: cand.description || `${cand.name} in ${displayCity}`,
        coordinates: { lat: cand.lat, lng: cand.lng },
        city: displayCity,
        area: cand.area || displayCity,
        state: cand.state,
        country: cand.country,
        address: cand.address,
        distanceFromHubKm,
        ring,
        matchTier,
        source: cand.source,
        sources: [cand.source],
        verificationStatus: cand.verified ? 'verified' : 'partially_verified',
        estimatedDurationMinutes: 75,
        weightedScore: matchEval.score + sitelinkBonus - distPenalty,
        sitelinkCount: cand.sitelinkCount,
        rankReason:
          matchTier === 'exact'
            ? `Exact match in ${displayCity}`
            : matchTier === 'alias'
            ? `Alias / canonical match in ${displayCity}`
            : matchTier === 'nearby'
            ? `Nearby match (${distanceFromHubKm} km from ${displayCity})`
            : matchTier === 'regional'
            ? `Regional match (${distanceFromHubKm} km from ${displayCity})`
            : `Strong partial match in ${displayCity}`,
        googleMapsUrl,
        googleDirectionsUrl,
        wikipediaUrl: cand.wikipediaUrl,
        wikidataId: cand.wikidataId,
        image: cand.image,
      });
    }

    verifiedResults.sort((a, b) => {
      const tierOrder: Record<LiveSearchAttractionResult['matchTier'], number> = {
        exact: 0,
        alias: 1,
        partial: 2,
        nearby: 3,
        regional: 4,
      };
      if (tierOrder[a.matchTier] !== tierOrder[b.matchTier]) {
        return tierOrder[a.matchTier] - tierOrder[b.matchTier];
      }
      return b.weightedScore - a.weightedScore || a.distanceFromHubKm - b.distanceFromHubKm;
    });

    const sliced = verifiedResults.slice(0, limit);
    try {
      await enrichPoisWithImages(sliced as any, primaryCity, 6);
    } catch {
      // keep search results even if Wikimedia image enrichment times out
    }

    const providerStatus = Array.from(providerTracker.values());
    const failedProviders = providerStatus.filter((p) => !p.ok).map((p) => p.provider);

    return {
      query,
      city: primaryCity,
      results: sliced,
      providersQueried: providerStatus.map((p) => p.provider),
      providerStatus,
      failedProviders,
      hasProviderFailures: failedProviders.length > 0,
      aliasExpandedQueries: queryVariants,
    };
  });

  return {
    ...computed,
    cached: wasCached,
  };
}
