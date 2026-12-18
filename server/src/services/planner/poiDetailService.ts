import { DESTINATIONS } from '../../data/destinations.js';
import { CURATED_PLACES } from '../../data/curatedPlaces.js';
import { destinationRepository } from '../destinationRepository.js';
import { haversineKm } from '../placesService.js';
import { callGemini } from '../ai/aiClient.js';
import { fetchEntityGallery, PoiImageMetadata } from './poiImageService.js';
import { appCache, LruTtlCache } from '../../utils/cache.js';
import { buildServerGoogleMapsUrls } from '../../utils/googleMaps.js';
import { logger } from '../../utils/logger.js';

export interface PoiDetailRequest {
  id?: string;
  name: string;
  destination?: string;
  city?: string;
  state?: string;
  country?: string;
  lat?: number;
  lng?: number;
  category?: string;
  description?: string;
  address?: string;
  wikidataId?: string;
  wikipediaUrl?: string;
  officialWebsite?: string;
  openingHours?: string;
  entryFeeINR?: number;
  entryFeeUnknown?: boolean;
  openingHoursVerified?: boolean;
  accessibility?: string;
  visitDuration?: string;
  bestTimeToVisit?: string;
  whyVisit?: string;
  tips?: string[];
  sourceUrls?: string[];
  image?: string;
  imageAttribution?: any;
}

export interface PoiDetailResult {
  id: string;
  name: string;
  category: string;
  description: string;
  historicalBackground?: string;
  culturalSignificance?: string;
  whyVisit?: string;
  highlights: string[];
  tips: string[];
  latitude: number;
  longitude: number;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  distanceFromDestinationKm?: number;
  wikipediaUrl?: string;
  wikipediaTitle?: string;
  wikipediaAttribution?: string;
  wikidataId?: string;
  wikidataFacts?: {
    architecturalStyle?: string;
    heritageDesignation?: string;
    inception?: string;
    administrativeArea?: string;
    country?: string;
    instanceOf?: string;
  };
  officialWebsite?: string;
  tourismBoardUrl?: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  imageUrl?: string;
  imageAttribution?: {
    sourceProvider?: string;
    sourcePageUrl?: string;
    author?: string;
    licenseName?: string;
    licenseUrl?: string;
    attributionText?: string;
    uploadedAt?: string;
    matchConfidence?: number;
  };
  imageLicense?: string;
  photos: Array<{
    url: string;
    thumbnailUrl?: string;
    sourceProvider?: string;
    sourcePageUrl?: string;
    author?: string;
    licenseName?: string;
    licenseUrl?: string;
    attributionText?: string;
    uploadedAt?: string;
    matchConfidence?: number;
  }>;
  openingHours?: string;
  openingHoursStatus: 'verified' | 'unknown' | 'temporarily_unavailable';
  entryFee?: number;
  entryFeeText?: string;
  entryFeeStatus: 'verified' | 'unknown' | 'temporarily_unavailable';
  visitDuration?: string;
  bestTimeToVisit?: string;
  accessibility?: string;
  nearbyAttractions: Array<{
    id: string;
    name: string;
    category: string;
    distanceKm: number;
    coordinates: { lat: number; lng: number };
    googleMapsUrl?: string;
  }>;
  aiSummary?: {
    text: string;
    isAiAssisted: true;
    groundedInSources: string[];
  };
  sourceUrls: string[];
  verificationStatus: 'verified' | 'partially_verified' | 'unverified' | 'unknown' | 'temporarily_unavailable';
  lastVerifiedAt: string;
}

function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function nameTokenMatchScore(poiName: string, candidateTitle: string): number {
  const a = normalizeStr(poiName);
  const b = normalizeStr(candidateTitle);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (b.includes(a) || a.includes(b)) return 0.85;
  const tokensA = a.split(' ').filter((t) => t.length > 2);
  if (tokensA.length === 0) return 0;
  const hits = tokensA.filter((t) => b.includes(t)).length;
  return hits / tokensA.length;
}

async function fetchJsonWithTimeout<T = any>(url: string, timeoutMs = 3400): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'YatrioTravelPlanner/1.0 (https://yatrio.travel)' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isOfficialHeritageOrTourismDomain(url?: string): boolean {
  if (!url) return false;
  return /\.(gov|nic)\.[a-z]{2,}|unesco\.org|asi\.nic\.in|incredibleindia|tourism/i.test(url);
}

function formatWikidataInception(raw?: string): string | undefined {
  if (!raw) return undefined;
  const match = raw.match(/^[+]?(-?\d{1,4})/);
  if (!match) return undefined;
  const year = parseInt(match[1], 10);
  if (Number.isNaN(year)) return undefined;
  if (year < 0) return `${Math.abs(year)} BCE`;
  return String(year);
}

interface WikiLookupResult {
  title: string;
  url: string;
  extract: string;
  historicalExcerpt?: string;
  culturalExcerpt?: string;
  wikidataQid?: string;
  lang: string;
}

async function lookupWikipediaDetails(
  name: string,
  destination: string,
  lat?: number,
  lng?: number,
  explicitWikipediaUrl?: string
): Promise<WikiLookupResult | null> {
  let lang = 'en';
  let candidateTitle: string | undefined;

  if (explicitWikipediaUrl) {
    const m = explicitWikipediaUrl.match(/^https?:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/([^#?]+)/i);
    if (m) {
      lang = m[1].toLowerCase();
      candidateTitle = decodeURIComponent(m[2]).replace(/_/g, ' ');
    }
  }

  // If we don't have an explicit Wikipedia URL, search English Wikipedia and disambiguate carefully
  if (!candidateTitle) {
    const searchQuery = [name, destination].filter(Boolean).join(' ').trim();
    const searchUrl =
      `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search` +
      `&gsrsearch=${encodeURIComponent(searchQuery)}&gsrlimit=6&prop=coordinates|pageprops|info&inprop=url`;
    const searchData = await fetchJsonWithTimeout(searchUrl, 3200);
    const pages: any[] = searchData?.query?.pages ? Object.values(searchData.query.pages) : [];

    let bestPage: any = null;
    let bestScore = 0;

    for (const page of pages) {
      if (!page?.title || /disambiguation|list of/i.test(page.title)) continue;
      let score = nameTokenMatchScore(name, page.title);

      // Geographic proximity validation to prevent matching homonyms in wrong cities
      const pCoord = Array.isArray(page.coordinates) ? page.coordinates[0] : page.coordinates;
      if (
        typeof lat === 'number' &&
        typeof lng === 'number' &&
        (lat !== 0 || lng !== 0) &&
        pCoord &&
        Number.isFinite(pCoord.lat) &&
        Number.isFinite(pCoord.lon)
      ) {
        const km = haversineKm(lat, lng, pCoord.lat, pCoord.lon);
        if (km > 65) {
          score -= 0.7; // Reject distant city namesake
        } else if (km <= 10) {
          score += 0.25;
        }
      }

      if (score > bestScore && score >= 0.45) {
        bestScore = score;
        bestPage = page;
      }
    }

    // Geosearch fallback within 8 km when name search misses local transliteration
    if (!bestPage && typeof lat === 'number' && typeof lng === 'number' && (lat !== 0 || lng !== 0)) {
      const geoUrl =
        `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch` +
        `&ggscoord=${lat}|${lng}&ggsradius=8000&ggslimit=10&prop=coordinates|pageprops|info&inprop=url`;
      const geoData = await fetchJsonWithTimeout(geoUrl, 3000);
      const geoPages: any[] = geoData?.query?.pages ? Object.values(geoData.query.pages) : [];
      for (const page of geoPages) {
        const score = nameTokenMatchScore(name, page.title || '');
        if (score >= 0.55) {
          bestPage = page;
          break;
        }
      }
    }

    if (bestPage?.title) {
      candidateTitle = bestPage.title;
    }
  }

  if (!candidateTitle) return null;

  const detailUrl =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*` +
    `&titles=${encodeURIComponent(candidateTitle)}&prop=extracts|pageprops|info&inprop=url&explaintext=1&exchars=1800`;
  const detailData = await fetchJsonWithTimeout(detailUrl, 3400);
  const pages: any[] = detailData?.query?.pages ? Object.values(detailData.query.pages) : [];
  const page = pages[0];
  if (!page || page.missing !== undefined || !page.extract) return null;

  const fullText = String(page.extract).trim();
  const paragraphs = fullText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 40 && !/^==.*==$/.test(p));

  const intro = paragraphs[0] || fullText.slice(0, 420);
  const historical = paragraphs.find((p, i) => i > 0 && /built|century|history|founded|constructed|king|maharana|dynasty|era|establish|british|mughal|maratha|heritage/i.test(p))
    || paragraphs[1];
  const cultural = paragraphs.find((p, i) => i > 0 && p !== historical && /temple|festival|worship|cultural|devot|pilgrim|art|museum|architecture|tradition|sacred/i.test(p));

  return {
    title: page.title || candidateTitle,
    url: page.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent((page.title || candidateTitle).replace(/ /g, '_'))}`,
    extract: intro,
    historicalExcerpt: historical,
    culturalExcerpt: cultural,
    wikidataQid: page.pageprops?.wikibase_item,
    lang,
  };
}

interface WikidataFactsResult {
  wikidataId: string;
  facts: {
    architecturalStyle?: string;
    heritageDesignation?: string;
    inception?: string;
    administrativeArea?: string;
    country?: string;
    instanceOf?: string;
  };
  officialWebsite?: string;
  tourismBoardUrl?: string;
  wikipediaTitleFromSitelink?: string;
}

async function fetchWikidataFacts(wikidataId?: string): Promise<WikidataFactsResult | null> {
  if (!wikidataId || !/^Q\d+$/i.test(wikidataId.trim())) return null;
  const qid = wikidataId.trim().toUpperCase();

  const entityUrl =
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}` +
    `&props=claims|labels|descriptions|sitelinks&languages=en&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(entityUrl, 3400);
  const entity = data?.entities?.[qid];
  if (!entity || entity.missing !== undefined) return null;

  const claims = entity.claims || {};
  const extractFirstQid = (prop: string): string | undefined =>
    claims[prop]?.[0]?.mainsnak?.datavalue?.value?.id;
  const extractFirstStr = (prop: string): string | undefined =>
    claims[prop]?.[0]?.mainsnak?.datavalue?.value;
  const inceptionRaw = claims.P571?.[0]?.mainsnak?.datavalue?.value?.time;

  const qidsToResolve = [
    extractFirstQid('P149'),  // architectural style
    extractFirstQid('P1435'), // heritage designation
    extractFirstQid('P131'),  // located in administrative territorial entity
    extractFirstQid('P17'),   // country
    extractFirstQid('P31'),   // instance of
  ].filter(Boolean) as string[];

  const labelMap: Record<string, string> = {};
  if (qidsToResolve.length > 0) {
    const uniq = Array.from(new Set(qidsToResolve)).slice(0, 10);
    const labelUrl =
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${uniq.join('|')}` +
      `&props=labels&languages=en&format=json&origin=*`;
    const labelData = await fetchJsonWithTimeout(labelUrl, 3000);
    for (const id of uniq) {
      const lbl = labelData?.entities?.[id]?.labels?.en?.value;
      if (lbl) labelMap[id] = lbl;
    }
  }

  const officialSiteRaw = extractFirstStr('P856');
  const officialWebsite =
    typeof officialSiteRaw === 'string' && /^https?:\/\//i.test(officialSiteRaw)
      ? officialSiteRaw
      : undefined;

  const unescoId = extractFirstStr('P757');
  const unescoUrl =
    typeof unescoId === 'string' && /^\d+/.test(unescoId.trim())
      ? `https://whc.unesco.org/en/list/${encodeURIComponent(unescoId.trim())}`
      : undefined;

  const tourismBoardUrl =
    unescoUrl || (isOfficialHeritageOrTourismDomain(officialWebsite) ? officialWebsite : undefined);

  return {
    wikidataId: qid,
    facts: {
      architecturalStyle: labelMap[extractFirstQid('P149') || ''],
      heritageDesignation: labelMap[extractFirstQid('P1435') || ''],
      inception: formatWikidataInception(inceptionRaw),
      administrativeArea: labelMap[extractFirstQid('P131') || ''],
      country: labelMap[extractFirstQid('P17') || ''],
      instanceOf: labelMap[extractFirstQid('P31') || ''],
    },
    officialWebsite,
    tourismBoardUrl,
    wikipediaTitleFromSitelink: entity.sitelinks?.enwiki?.title,
  };
}

async function generateGroundedAiSummary(input: {
  name: string;
  destination: string;
  wikiText?: string;
  historicalText?: string;
  curatedDescription?: string;
  wikidataFacts?: WikidataFactsResult['facts'];
  curatedTips: string[];
}): Promise<{
  visitorSummary: string;
  historicalSignificance?: string;
  whyVisit?: string;
  visitorTips: string[];
} | null> {
  if (!process.env.GEMINI_API_KEY) return null;
  const sourceBundle = [
    input.curatedDescription ? `Curated Fact: ${input.curatedDescription}` : '',
    input.wikiText ? `Wikipedia Intro: ${input.wikiText.slice(0, 650)}` : '',
    input.historicalText ? `Historical Note: ${input.historicalText.slice(0, 500)}` : '',
    input.wikidataFacts?.architecturalStyle ? `Architectural style: ${input.wikidataFacts.architecturalStyle}` : '',
    input.wikidataFacts?.heritageDesignation ? `Heritage status: ${input.wikidataFacts.heritageDesignation}` : '',
    input.wikidataFacts?.inception ? `Built/Inception: ${input.wikidataFacts.inception}` : '',
    input.curatedTips.length > 0 ? `Existing tips: ${input.curatedTips.join(' | ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (sourceBundle.trim().length < 40) return null;

  try {
    const res = await callGemini<{
      visitorSummary?: string;
      historicalSignificance?: string;
      whyVisit?: string;
      visitorTips?: string[];
    }>({
      purpose: 'enrichment',
      timeoutMs: 6500,
      parseJson: true,
      payload: {
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `You are an accurate cultural travel editor for Yatrio.
Given ONLY the retrieved facts below for "${input.name}" in ${input.destination}, organize clear JSON with:
{
  "visitorSummary": "2 concise, helpful sentences describing the place grounded strictly in the provided facts",
  "historicalSignificance": "1 sentence on historical/cultural significance if present in the provided facts, else empty string",
  "whyVisit": "1 concise sentence explaining why visitors go here",
  "visitorTips": ["up to 2 practical planning tips without inventing hours, ticket prices, or facilities"]
}

STRICT RULES:
- Never invent ticket prices, opening hours, entry fees, ratings, or historical dates not in the retrieved facts.
- Output strictly valid JSON.

Retrieved facts:
${sourceBundle}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.25,
        },
      },
    });

    if (res.data?.visitorSummary && typeof res.data.visitorSummary === 'string') {
      return {
        visitorSummary: res.data.visitorSummary.trim(),
        historicalSignificance: res.data.historicalSignificance?.trim() || undefined,
        whyVisit: res.data.whyVisit?.trim() || undefined,
        visitorTips: Array.isArray(res.data.visitorTips)
          ? res.data.visitorTips.filter((t) => typeof t === 'string' && t.trim().length > 4).slice(0, 3)
          : [],
      };
    }
  } catch (err: any) {
    logger.debug('Grounded Gemini POI summary skipped', { name: input.name, reason: err?.message });
  }
  return null;
}

export async function getRichPoiDetails(req: PoiDetailRequest): Promise<PoiDetailResult> {
  const cleanName = req.name.trim();
  const cleanDest = (req.destination || req.city || '').trim();
  const cacheKey = LruTtlCache.hashKey('poi_detail_v1', {
    name: normalizeStr(cleanName),
    dest: normalizeStr(cleanDest),
    lat: typeof req.lat === 'number' ? req.lat.toFixed(3) : 'none',
    lng: typeof req.lng === 'number' ? req.lng.toFixed(3) : 'none',
  });

  return appCache.dedup(cacheKey, LruTtlCache.TTL.PLACES, async () => {
    // 1. Check Curated Destinations & Curated Places
    let curatedAttraction: any = null;
    let matchedDestObj: any = null;
    for (const d of DESTINATIONS) {
      if (cleanDest && !d.name.toLowerCase().includes(cleanDest.toLowerCase()) && !cleanDest.toLowerCase().includes(d.name.toLowerCase())) {
        continue;
      }
      const hit = (d.attractions || []).find(
        (a) =>
          normalizeStr(a.name) === normalizeStr(cleanName) ||
          normalizeStr(a.name).includes(normalizeStr(cleanName)) ||
          normalizeStr(cleanName).includes(normalizeStr(a.name))
      );
      if (hit) {
        curatedAttraction = hit;
        matchedDestObj = d;
        break;
      }
    }

    const lat = typeof req.lat === 'number' && Number.isFinite(req.lat) ? req.lat : curatedAttraction?.coordinates?.lat ?? 0;
    const lng = typeof req.lng === 'number' && Number.isFinite(req.lng) ? req.lng : curatedAttraction?.coordinates?.lng ?? 0;

    const allCuratedPlaces = Object.values(CURATED_PLACES).flat();
    // Also match CURATED_PLACES for verified hours/fees if curatedAttraction missed it
    const curatedPlace = allCuratedPlaces.find(
      (p) => normalizeStr(p.name) === normalizeStr(cleanName) ||
        (lat && lng && haversineKm(lat, lng, p.coordinates.lat, p.coordinates.lng) < 0.2 && nameTokenMatchScore(cleanName, p.name) >= 0.5)
    );

    // 2. Fetch Wikipedia + Wikimedia Commons Gallery concurrently
    const [wikiRes, galleryRes] = await Promise.all([
      lookupWikipediaDetails(cleanName, cleanDest || matchedDestObj?.name || '', lat || undefined, lng || undefined, req.wikipediaUrl),
      fetchEntityGallery(req.id || normalizeStr(cleanName), cleanName, cleanDest || matchedDestObj?.name || '', {
        coordinates: lat || lng ? { lat, lng } : undefined,
        state: req.state || matchedDestObj?.state,
        country: req.country || 'India',
        category: req.category,
      }, 6),
    ]);

    // 3. Wikidata structured lookup (preferring Wikidata ID from request, Wikipedia, or curated)
    const wikidataId = req.wikidataId || wikiRes?.wikidataQid;
    const wikidataRes = wikidataId ? await fetchWikidataFacts(wikidataId) : null;

    // 4. Nearby attractions within 6 km from destination repository / Destinations catalog (no API wait spike)
    const nearbyAttractions: PoiDetailResult['nearbyAttractions'] = [];
    if (lat !== 0 || lng !== 0) {
      const repoEntry = cleanDest ? destinationRepository.getFresh(cleanDest) : null;
      const pool: Array<{ id: string; name: string; category: string; coordinates: { lat: number; lng: number } }> = [
        ...(repoEntry?.verifiedPlaces || []),
        ...((matchedDestObj?.attractions || []) as any[]),
        ...allCuratedPlaces,
      ];
      const seenNearby = new Set<string>();
      for (const item of pool) {
        const iNorm = normalizeStr(item.name || '');
        if (!iNorm || iNorm === normalizeStr(cleanName) || seenNearby.has(iNorm)) continue;
        if (!item.coordinates?.lat || !item.coordinates?.lng) continue;
        const dKm = haversineKm(lat, lng, item.coordinates.lat, item.coordinates.lng);
        if (dKm >= 0.12 && dKm <= 6.5) {
          seenNearby.add(iNorm);
          const { googleMapsUrl: gUrl } = buildServerGoogleMapsUrls({
            name: item.name,
            city: cleanDest,
            lat: item.coordinates.lat,
            lng: item.coordinates.lng,
          });
          nearbyAttractions.push({
            id: item.id || `near-${iNorm}`,
            name: item.name,
            category: item.category || 'attraction',
            distanceKm: Math.round(dKm * 10) / 10,
            coordinates: item.coordinates,
            googleMapsUrl: gUrl,
          });
        }
      }
      nearbyAttractions.sort((a, b) => a.distanceKm - b.distanceKm);
    }

    // 5. Merge reliable source text & generate strictly grounded Gemini summary
    const curatedDesc = curatedAttraction?.description || req.description || '';
    const curatedTips: string[] = [
      ...(Array.isArray(curatedAttraction?.tips) ? curatedAttraction.tips : []),
      ...(Array.isArray(req.tips) ? req.tips : []),
    ].filter((t, i, arr) => Boolean(t && typeof t === 'string') && arr.indexOf(t) === i);

    const groundedSources: string[] = [];
    if (curatedAttraction || curatedPlace) groundedSources.push('Yatrio Curated Repository');
    if (wikiRes) groundedSources.push('Wikipedia');
    if (wikidataRes) groundedSources.push('Wikidata');
    if (req.address) groundedSources.push('OpenStreetMap');

    const aiSynth = await generateGroundedAiSummary({
      name: cleanName,
      destination: cleanDest || matchedDestObj?.name || '',
      wikiText: wikiRes?.extract,
      historicalText: wikiRes?.historicalExcerpt,
      curatedDescription: curatedDesc,
      wikidataFacts: wikidataRes?.facts,
      curatedTips,
    });

    // 6. Compose URLs, Photos, Opening Hours, Entry Fee & Verification status honestly
    const resolvedAddress =
      req.address ||
      curatedPlace?.address ||
      [cleanName, cleanDest || wikidataRes?.facts.administrativeArea, req.state || matchedDestObj?.state, req.country || wikidataRes?.facts.country]
        .filter(Boolean)
        .join(', ');

    const { googleMapsUrl, googleDirectionsUrl } = buildServerGoogleMapsUrls({
      name: cleanName,
      address: resolvedAddress,
      city: req.city || cleanDest,
      state: req.state || matchedDestObj?.state,
      country: req.country || wikidataRes?.facts.country,
      lat: lat || undefined,
      lng: lng || undefined,
    });

    const photos: PoiDetailResult['photos'] = galleryRes.map((m) => ({
      url: m.imageUrl || m.thumbnailUrl,
      thumbnailUrl: m.thumbnailUrl,
      sourceProvider: m.sourceProvider,
      sourcePageUrl: m.sourcePageUrl,
      author: m.author,
      licenseName: m.licenseName,
      licenseUrl: m.licenseUrl,
      attributionText: m.attributionText,
      uploadedAt: m.uploadedAt,
      matchConfidence: m.matchConfidence,
    }));
    if (req.image && !photos.some((p) => p.thumbnailUrl === req.image || p.url === req.image)) {
      photos.unshift({
        url: req.image,
        thumbnailUrl: req.image,
        ...(req.imageAttribution || {}),
      });
    }
    const leadPhoto = photos[0];

    const verifiedOpeningHours =
      (curatedAttraction?.openingHours && curatedAttraction.openingHoursVerified !== false ? curatedAttraction.openingHours : undefined) ||
      curatedPlace?.openingHours ||
      (req.openingHours && req.openingHoursVerified !== false ? req.openingHours : undefined);

    const verifiedFee =
      typeof curatedAttraction?.entryFee === 'number' && !curatedAttraction.entryFeeUnknown
        ? curatedAttraction.entryFee
        : typeof curatedPlace?.entryFee === 'number'
        ? curatedPlace.entryFee
        : typeof req.entryFeeINR === 'number' && !req.entryFeeUnknown
        ? req.entryFeeINR
        : undefined;

    const officialWebsite = req.officialWebsite || wikidataRes?.officialWebsite || curatedPlace?.externalUrl;
    const tourismBoardUrl = wikidataRes?.tourismBoardUrl;

    const sourceUrls = Array.from(
      new Set([
        ...(req.sourceUrls || []),
        ...(wikiRes?.url ? [wikiRes.url] : []),
        ...(wikidataRes ? [`https://www.wikidata.org/wiki/${wikidataRes.wikidataId}`] : []),
        ...(officialWebsite ? [officialWebsite] : []),
        ...(tourismBoardUrl ? [tourismBoardUrl] : []),
      ])
    ).filter((s) => /^https?:\/\//i.test(s) || Boolean(s));

    const highlights: string[] = [];
    if (wikidataRes?.facts.heritageDesignation) highlights.push(`Heritage: ${wikidataRes.facts.heritageDesignation}`);
    if (wikidataRes?.facts.architecturalStyle) highlights.push(`Style: ${wikidataRes.facts.architecturalStyle}`);
    if (wikidataRes?.facts.inception) highlights.push(`Established: ${wikidataRes.facts.inception}`);
    if (curatedAttraction?.bestTimeToVisit) highlights.push(`Best window: ${curatedAttraction.bestTimeToVisit}`);
    if (req.accessibility) highlights.push(req.accessibility);

    const distKm =
      matchedDestObj?.coordinates && (lat || lng)
        ? Math.round(haversineKm(matchedDestObj.coordinates.lat, matchedDestObj.coordinates.lng, lat, lng) * 10) / 10
        : undefined;

    const verificationStatus: PoiDetailResult['verificationStatus'] =
      curatedAttraction || (wikiRes && wikidataRes) || sourceUrls.length >= 2
        ? 'verified'
        : wikiRes || req.address || sourceUrls.length === 1
        ? 'partially_verified'
        : 'unverified';

    return {
      id: req.id || normalizeStr(cleanName),
      name: cleanName,
      category: req.category || curatedAttraction?.category || 'attraction',
      description: curatedDesc || wikiRes?.extract || `${cleanName} in ${cleanDest || 'India'}.`,
      historicalBackground: wikiRes?.historicalExcerpt || aiSynth?.historicalSignificance,
      culturalSignificance: wikiRes?.culturalExcerpt,
      whyVisit: req.whyVisit || aiSynth?.whyVisit,
      highlights,
      tips: Array.from(new Set([...curatedTips, ...(aiSynth?.visitorTips || [])])).slice(0, 5),
      latitude: lat,
      longitude: lng,
      address: resolvedAddress || undefined,
      city: req.city || cleanDest || wikidataRes?.facts.administrativeArea,
      district: wikidataRes?.facts.administrativeArea,
      state: req.state || matchedDestObj?.state,
      country: req.country || wikidataRes?.facts.country || (matchedDestObj ? 'India' : undefined),
      distanceFromDestinationKm: distKm,
      wikipediaUrl: wikiRes?.url || req.wikipediaUrl,
      wikipediaTitle: wikiRes?.title,
      wikipediaAttribution: wikiRes ? 'Text excerpt adapted from Wikipedia contributors (CC BY-SA 4.0)' : undefined,
      wikidataId: wikidataRes?.wikidataId || wikidataId,
      wikidataFacts: wikidataRes?.facts,
      officialWebsite,
      tourismBoardUrl,
      googleMapsUrl,
      googleDirectionsUrl,
      imageUrl: leadPhoto?.thumbnailUrl || leadPhoto?.url || req.image,
      imageAttribution: leadPhoto,
      imageLicense: leadPhoto?.licenseName,
      photos: photos.slice(0, 6),
      openingHours: verifiedOpeningHours,
      openingHoursStatus: verifiedOpeningHours ? 'verified' : 'unknown',
      entryFee: verifiedFee,
      entryFeeText: verifiedFee !== undefined ? (verifiedFee === 0 ? 'Free entry (verified)' : `₹${verifiedFee} (verified)`) : undefined,
      entryFeeStatus: verifiedFee !== undefined ? 'verified' : 'unknown',
      visitDuration: req.visitDuration || curatedAttraction?.estimatedDuration,
      bestTimeToVisit: req.bestTimeToVisit || curatedAttraction?.bestTimeToVisit,
      accessibility: req.accessibility,
      nearbyAttractions: nearbyAttractions.slice(0, 6),
      aiSummary: aiSynth
        ? {
            text: aiSynth.visitorSummary,
            isAiAssisted: true,
            groundedInSources: groundedSources,
          }
        : undefined,
      sourceUrls,
      verificationStatus,
      lastVerifiedAt: new Date().toISOString(),
    };
  });
}
