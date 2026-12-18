import { appCache, LruTtlCache } from '../../utils/cache.js';

export interface PoiImageMetadata {
  attractionId: string;
  imageUrl: string;
  thumbnailUrl: string;
  originalUrl: string;
  sourceProvider: 'wikimedia_commons' | 'openverse';
  sourcePageUrl: string;
  author: string;
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  uploadedAt?: string;
  retrievedAt: string;
  matchConfidence: number;
}

export interface PoiImageSearchOptions {
  coordinates?: { lat: number; lng: number };
  altNames?: string[];
  state?: string;
  country?: string;
  category?: string;
}

const IMAGE_CACHE_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const reportedBadImageUrls = new Set<string>();

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeImageMatchConfidence(
  poiName: string,
  city: string,
  candidateTitle: string,
  candidateDescription = '',
  altNames: string[] = []
): number {
  const hay = normalizeText(`${candidateTitle} ${candidateDescription}`);
  if (!hay) return 0;

  const normCity = normalizeText(city);
  const candidates = [poiName, ...altNames].map(normalizeText).filter(Boolean);
  let bestScore = 0;

  for (const normPoi of candidates) {
    const poiTokens = normPoi.split(' ').filter((t) => t.length > 2);
    if (poiTokens.length === 0) continue;

    const matchedTokens = poiTokens.filter((t) => hay.includes(t)).length;
    const tokenRatio = matchedTokens / poiTokens.length;

    let score = tokenRatio * 0.7;
    if (hay.includes(normPoi)) score += 0.2;
    if (normCity && hay.includes(normCity)) score += 0.15;
    if (score > bestScore) bestScore = score;
  }

  return Math.min(1, Math.round(bestScore * 100) / 100);
}

function isScannedBookOrOcrDocument(title: string, desc: string, author = ''): boolean {
  const combined = `${title} ${desc} ${author}`;
  if (desc.length > 750) return true;
  if (/-(?:page|p)-?\d+|_djvu|\.pdf(?:\?|#|$)/i.test(title)) return true;
  return /\b(vol\.?|volume\s+\d+|gazetteer|odonata|biodiversity\s+heritage|internet\s+archive|journal|proceedings|annals|bulletin|plate\s+[ivxlcd]+|frontispiece|title\s+page|bibliography|errata|optical\s+character\s+recognition)\b/i.test(
    combined
  );
}

async function fetchWithTimeout(url: string, timeoutMs = 2800): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'YatrioTravelPlanner/1.0 (https://yatrio.travel)' },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function parseWikimediaGallery(
  pages: any[],
  attractionId: string,
  poiName: string,
  city: string,
  altNames: string[],
  geotagBonus = 0,
  minConfidence = 0.45,
  maxItems = 4
): Promise<PoiImageMetadata[]> {
  const matches: Array<{ item: PoiImageMetadata; score: number }> = [];
  const seenUrls = new Set<string>();

  for (const page of pages) {
    const info = page?.imageinfo?.[0];
    if (!info?.thumburl || !info?.url) continue;
    if (reportedBadImageUrls.has(info.thumburl) || reportedBadImageUrls.has(info.url)) continue;
    if (seenUrls.has(info.thumburl)) continue;
    if (/\.(svg|pdf|tif|tiff|djvu|webm|ogv|ogg)(\?|#|$)/i.test(info.url)) continue;

    const meta = info.extmetadata || {};
    const title = String(page.title || '').replace(/^File:/i, '');
    const desc = String(meta.ImageDescription?.value || '').replace(/<[^>]+>/g, '');
    const author = String(meta.Artist?.value || 'Wikimedia Contributor')
      .replace(/<[^>]+>/g, '')
      .trim()
      .slice(0, 80);
    if (isScannedBookOrOcrDocument(title, desc, author)) continue;
    const uploadedAt = typeof info.timestamp === 'string' ? info.timestamp : undefined;
    const uploadYear = uploadedAt ? parseInt(uploadedAt.slice(0, 4), 10) : 0;
    const recencyBonus = uploadYear >= 2019 ? 0.05 : 0;

    const rawConf = computeImageMatchConfidence(poiName, city, title, desc, altNames);
    const confidence = Math.min(1, rawConf + geotagBonus + recencyBonus);

    if (confidence < minConfidence) continue;

    seenUrls.add(info.thumburl);
    const licenseName = String(meta.LicenseShortName?.value || 'CC BY-SA').trim();
    const licenseUrl = String(meta.LicenseUrl?.value || 'https://creativecommons.org/licenses/').trim();
    const sourcePageUrl = String(
      info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title || '')}`
    );

    matches.push({
      score: confidence,
      item: {
        attractionId,
        imageUrl: info.thumburl,
        thumbnailUrl: info.thumburl,
        originalUrl: info.url,
        sourceProvider: 'wikimedia_commons',
        sourcePageUrl,
        author: author || 'Wikimedia Contributor',
        licenseName,
        licenseUrl,
        attributionText: `Photo by ${author || 'Wikimedia Contributor'} (${licenseName}) via Wikimedia Commons`,
        uploadedAt,
        retrievedAt: new Date().toISOString(),
        matchConfidence: Math.round(confidence * 100) / 100,
      },
    });
  }

  return matches
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems)
    .map((m) => m.item);
}

function parseWikimediaPages(
  pages: any[],
  attractionId: string,
  poiName: string,
  city: string,
  altNames: string[],
  geotagBonus = 0
): PoiImageMetadata | null {
  let best: PoiImageMetadata | null = null;
  let bestScore = 0;

  for (const page of pages) {
    const info = page?.imageinfo?.[0];
    if (!info?.thumburl || !info?.url) continue;
    if (reportedBadImageUrls.has(info.thumburl) || reportedBadImageUrls.has(info.url)) continue;
    if (/\.(svg|pdf|tif|tiff|djvu|webm|ogv|ogg)(\?|#|$)/i.test(info.url)) continue;

    const meta = info.extmetadata || {};
    const title = String(page.title || '').replace(/^File:/i, '');
    const desc = String(meta.ImageDescription?.value || '').replace(/<[^>]+>/g, '');
    const author = String(meta.Artist?.value || 'Wikimedia Contributor')
      .replace(/<[^>]+>/g, '')
      .trim()
      .slice(0, 80);
    if (isScannedBookOrOcrDocument(title, desc, author)) continue;
    const uploadedAt = typeof info.timestamp === 'string' ? info.timestamp : undefined;
    const uploadYear = uploadedAt ? parseInt(uploadedAt.slice(0, 4), 10) : 0;
    const recencyBonus = uploadYear >= 2019 ? 0.05 : 0;

    const rawConf = computeImageMatchConfidence(poiName, city, title, desc, altNames);
    const confidence = Math.min(1, rawConf + geotagBonus + recencyBonus);

    if (confidence < 0.45) continue;

    if (confidence > bestScore) {
      bestScore = confidence;
      const licenseName = String(meta.LicenseShortName?.value || 'CC BY-SA').trim();
      const licenseUrl = String(meta.LicenseUrl?.value || 'https://creativecommons.org/licenses/').trim();
      const sourcePageUrl = String(
        info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title || '')}`
      );

      best = {
        attractionId,
        imageUrl: info.thumburl,
        thumbnailUrl: info.thumburl,
        originalUrl: info.url,
        sourceProvider: 'wikimedia_commons',
        sourcePageUrl,
        author: author || 'Wikimedia Contributor',
        licenseName,
        licenseUrl,
        attributionText: `Photo by ${author || 'Wikimedia Contributor'} (${licenseName}) via Wikimedia Commons`,
        uploadedAt,
        retrievedAt: new Date().toISOString(),
        matchConfidence: Math.round(confidence * 100) / 100,
      };
    }
  }

  return best;
}

export async function fetchEntityGallery(
  entityId: string,
  name: string,
  city: string,
  options?: PoiImageSearchOptions,
  maxPhotos = 4
): Promise<PoiImageMetadata[]> {
  const cacheKey = LruTtlCache.hashKey('poi_gallery_v2', {
    name: normalizeText(name),
    city: normalizeText(city),
    maxPhotos,
  });

  const cached = appCache.get<PoiImageMetadata[]>(cacheKey);
  if (cached && cached.length > 0) {
    return cached.filter((m) => !reportedBadImageUrls.has(m.thumbnailUrl));
  }

  const gallery: PoiImageMetadata[] = [];
  const seen = new Set<string>();
  const altNames = options?.altNames || [];
  const contextLoc = [city, options?.state, options?.country].filter(Boolean).join(' ');

  const textUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
    `&gsrsearch=${encodeURIComponent(`${name} ${contextLoc}`.trim())}&gsrlimit=8&prop=imageinfo&iiprop=url|timestamp|extmetadata&iiurlwidth=800&format=json&origin=*`;

  const textRes = await fetchWithTimeout(textUrl, 3200).catch(() => null);
  if (textRes?.ok) {
    const data = (await textRes.json()) as any;
    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    const items = await parseWikimediaGallery(pages, entityId, name, city, altNames, 0, 0.48, maxPhotos);
    for (const item of items) {
      if (!seen.has(item.thumbnailUrl)) {
        seen.add(item.thumbnailUrl);
        gallery.push(item);
      }
    }
  }

  const lat = options?.coordinates?.lat;
  const lng = options?.coordinates?.lng;
  if (gallery.length < maxPhotos && typeof lat === 'number' && typeof lng === 'number' && (lat !== 0 || lng !== 0)) {
    const geoUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggsnamespace=6` +
      `&ggscoord=${lat}|${lng}&ggsradius=600&ggslimit=8&prop=imageinfo&iiprop=url|timestamp|extmetadata&iiurlwidth=800&format=json&origin=*`;
    const geoRes = await fetchWithTimeout(geoUrl, 2800).catch(() => null);
    if (geoRes?.ok) {
      const data = (await geoRes.json()) as any;
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      const items = await parseWikimediaGallery(pages, entityId, name, city, altNames, 0.15, 0.48, maxPhotos);
      for (const item of items) {
        if (!seen.has(item.thumbnailUrl) && gallery.length < maxPhotos) {
          seen.add(item.thumbnailUrl);
          gallery.push(item);
        }
      }
    }
  }

  if (gallery.length === 0) {
    const single = await fetchPoiImage(entityId, name, city, options).catch(() => null);
    if (single) gallery.push(single);
  }

  if (gallery.length > 0) {
    appCache.set(cacheKey, gallery, IMAGE_CACHE_TTL_SEC);
  }
  return gallery;
}

async function searchWikimediaCommons(
  attractionId: string,
  poiName: string,
  city: string,
  options?: PoiImageSearchOptions
): Promise<PoiImageMetadata | null> {
  const altNames = options?.altNames || [];
  const contextLoc = [city, options?.state, options?.country].filter(Boolean).join(' ');

  // 1. Primary Wikimedia title/keyword search with location context
  const query = encodeURIComponent(`${poiName} ${contextLoc}`.trim());
  const textUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
    `&gsrsearch=${query}&gsrlimit=6&prop=imageinfo&iiprop=url|timestamp|extmetadata&iiurlwidth=640&format=json&origin=*`;

  const textRes = await fetchWithTimeout(textUrl, 2800).catch(() => null);
  if (textRes?.ok) {
    const data = (await textRes.json()) as any;
    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    const hit = parseWikimediaPages(pages, attractionId, poiName, city, altNames);
    if (hit) return hit;
  }

  // 2. Coordinate-based Wikimedia Commons Geosearch (ggscoord) within 1.5 km
  const lat = options?.coordinates?.lat;
  const lng = options?.coordinates?.lng;
  if (typeof lat === 'number' && typeof lng === 'number' && (lat !== 0 || lng !== 0)) {
    const geoUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggsnamespace=6` +
      `&ggscoord=${lat}|${lng}&ggsradius=1500&ggslimit=6&prop=imageinfo&iiprop=url|timestamp|extmetadata&iiurlwidth=640&format=json&origin=*`;

    const geoRes = await fetchWithTimeout(geoUrl, 2800).catch(() => null);
    if (geoRes?.ok) {
      const data = (await geoRes.json()) as any;
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      const geoHit = parseWikimediaPages(pages, attractionId, poiName, city, altNames, 0.15);
      if (geoHit) return geoHit;
    }
  }

  return null;
}

async function searchOpenverse(
  attractionId: string,
  poiName: string,
  city: string,
  options?: PoiImageSearchOptions
): Promise<PoiImageMetadata | null> {
  const query = encodeURIComponent(`${poiName} ${city}`.trim());
  const url = `https://api.openverse.org/v1/images/?q=${query}&page_size=6&license_type=all-cc`;

  const res = await fetchWithTimeout(url, 2800).catch(() => null);
  if (!res?.ok) return null;
  const data = (await res.json()) as any;
  const results = Array.isArray(data?.results) ? data.results : [];

  let best: PoiImageMetadata | null = null;
  let bestScore = 0;

  for (const item of results) {
    const thumb = item.thumbnail || item.url;
    if (!thumb || reportedBadImageUrls.has(thumb)) continue;
    const confidence = computeImageMatchConfidence(
      poiName,
      city,
      item.title || '',
      (item.tags || []).map((t: any) => t.name).join(' '),
      options?.altNames || []
    );
    if (confidence < 0.45) continue;

    if (confidence > bestScore) {
      bestScore = confidence;
      const author = String(item.creator || 'Openverse Contributor').trim().slice(0, 80);
      const licenseName = String(item.license || 'CC').toUpperCase();
      const licenseUrl = String(item.license_url || 'https://creativecommons.org/licenses/');
      best = {
        attractionId,
        imageUrl: thumb,
        thumbnailUrl: thumb,
        originalUrl: item.url || thumb,
        sourceProvider: 'openverse',
        sourcePageUrl: item.foreign_landing_url || thumb,
        author,
        licenseName,
        licenseUrl,
        attributionText: `Photo by ${author} (${licenseName}) via Openverse`,
        retrievedAt: new Date().toISOString(),
        matchConfidence: confidence,
      };
    }
  }

  return best;
}

export async function fetchPoiImage(
  attractionId: string,
  poiName: string,
  city: string,
  options?: PoiImageSearchOptions
): Promise<PoiImageMetadata | null> {
  const cacheKey = LruTtlCache.hashKey('poi_image_v3', {
    name: normalizeText(poiName),
    city: normalizeText(city),
  });

  const cached = appCache.get<PoiImageMetadata>(cacheKey);
  if (cached && !reportedBadImageUrls.has(cached.thumbnailUrl)) {
    return cached;
  }

  try {
    const wikiResult = await searchWikimediaCommons(attractionId, poiName, city, options).catch(() => null);
    if (wikiResult) {
      appCache.set(cacheKey, wikiResult, IMAGE_CACHE_TTL_SEC);
      return wikiResult;
    }

    const openverseResult = await searchOpenverse(attractionId, poiName, city, options).catch(() => null);
    if (openverseResult) {
      appCache.set(cacheKey, openverseResult, IMAGE_CACHE_TTL_SEC);
      return openverseResult;
    }
    return null;
  } catch {
    return null;
  }
}

export function reportIncorrectPoiImage(poiName: string, city: string, imageUrl?: string): void {
  if (imageUrl) reportedBadImageUrls.add(imageUrl);
  const cacheKey = LruTtlCache.hashKey('poi_image_v3', {
    name: normalizeText(poiName),
    city: normalizeText(city),
  });
  appCache.delete?.(cacheKey);
}

export async function enrichPoisWithImages<
  T extends {
    id: string;
    name: string;
    city?: string;
    state?: string;
    country?: string;
    category?: string;
    coordinates?: { lat: number; lng: number };
    image?: string;
    imageAttribution?: any;
  }
>(pois: T[], fallbackCity: string, maxItems = 24, overallTimeoutMs = 10000): Promise<T[]> {
  const targetSlice = pois.slice(0, maxItems);
  const rest = pois.slice(maxItems);
  const BATCH_SIZE = 6;
  const enriched: T[] = [];
  const usedImageUrls = new Set<string>();
  const startedAt = Date.now();

  for (let i = 0; i < targetSlice.length; i += BATCH_SIZE) {
    const remainingMs = overallTimeoutMs - (Date.now() - startedAt);
    if (remainingMs <= 400) {
      enriched.push(...targetSlice.slice(i));
      break;
    }

    const batch = targetSlice.slice(i, i + BATCH_SIZE);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const batchPromise = Promise.all(
      batch.map(async (poi) => {
        if (poi.image && poi.imageAttribution && !reportedBadImageUrls.has(poi.image) && !usedImageUrls.has(poi.image)) {
          usedImageUrls.add(poi.image);
          return poi;
        }
        const meta = await fetchPoiImage(poi.id, poi.name, poi.city || fallbackCity, {
          coordinates: poi.coordinates,
          state: poi.state,
          country: poi.country,
          category: poi.category,
        });
        if (!meta || usedImageUrls.has(meta.thumbnailUrl)) {
          return { ...poi, image: undefined, imageAttribution: undefined };
        }
        usedImageUrls.add(meta.thumbnailUrl);
        return {
          ...poi,
          image: meta.thumbnailUrl,
          imageAttribution: meta,
        };
      })
    );
    const timeoutPromise = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), remainingMs);
    });
    const batchResults = await Promise.race([batchPromise, timeoutPromise]);
    if (timer) clearTimeout(timer);

    if (!batchResults) {
      enriched.push(...targetSlice.slice(i));
      break;
    }
    enriched.push(...batchResults);
  }

  return [...enriched, ...rest];
}
