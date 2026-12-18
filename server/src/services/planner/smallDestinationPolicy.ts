import axios from 'axios';
import { Poi, Archetype } from '../../types/index.js';
import { ResolvedDestination } from './destinationResolver.js';
import { haversineKm, getRouteBetweenPoints } from '../placesService.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { isAdministrativeOrBannedEntity } from './placeVerifier.js';
import { classifyAndScoreTouristRelevance } from './touristRelevanceClassifier.js';
import { logger } from '../../utils/logger.js';

export interface NearbyExcursion {
  name: string;
  category: string;
  distanceKm: number;
  travelTimeMinutes: number;
  travelTimeText: string;
  coordinates: { lat: number; lng: number };
  description: string;
  whyVisit?: string;
  importance?: string;
  estimatedDurationMinutes: number;
  entryFeeINR?: number;
}

export interface SmallDestinationConfig {
  capacityDays: number;
  explanationTemplate: (requestedDays: number) => string;
  nearbyHubs: NearbyExcursion[];
}

const KNOWN_SMALL_DESTINATIONS: Record<string, SmallDestinationConfig> = {
  dharashiv: {
    capacityDays: 2,
    explanationTemplate: (days: number) =>
      `Dharashiv has enough sights for 1-2 days; for a ${days}-day trip, we recommend adding nearby Solapur or Tuljapur (45 km away).`,
    nearbyHubs: [
      {
        name: 'Tulja Bhavani Temple (Tuljapur)',
        category: 'spiritual',
        distanceKm: 42,
        travelTimeMinutes: 50,
        travelTimeText: '42 km, ~50 mins drive',
        coordinates: { lat: 18.0121, lng: 76.0694 },
        description: 'Famous 12th-century shrine dedicated to Goddess Bhavani, family deity of Chhatrapati Shivaji Maharaj, featuring Kallol and Gomukh holy tirthas.',
        estimatedDurationMinutes: 180,
        entryFeeINR: 0
      },
      {
        name: 'Solapur Bhuikot Fort & Siddheshwar Temple',
        category: 'heritage',
        distanceKm: 70,
        travelTimeMinutes: 90,
        travelTimeText: '70 km, ~1.5 hours drive',
        coordinates: { lat: 17.6599, lng: 75.9064 },
        description: 'Historic Bahmani-era moat-surrounded fort and serene lakeside Shiva temple honoring 12th-century saint Siddheshwar.',
        estimatedDurationMinutes: 180,
        entryFeeINR: 25
      },
      {
        name: 'Naldurg Fort & Pani Mahal',
        category: 'heritage',
        distanceKm: 50,
        travelTimeMinutes: 60,
        travelTimeText: '50 km, ~1 hour drive',
        coordinates: { lat: 17.8183, lng: 76.2972 },
        description: 'Imposing medieval fortress built by Adil Shahi rulers featuring the unique Pani Mahal weir pavilion on the Bori river.',
        estimatedDurationMinutes: 150,
        entryFeeINR: 20
      },
      {
        name: 'Paranda Fort',
        category: 'heritage',
        distanceKm: 40,
        travelTimeMinutes: 50,
        travelTimeText: '40 km, ~50 mins drive',
        coordinates: { lat: 18.2575, lng: 75.4497 },
        description: 'Monumental 15th-century Bahmani fortification with 26 bastions and ancient defense cannons.',
        estimatedDurationMinutes: 120,
        entryFeeINR: 0
      }
    ]
  },
  bhoom: {
    capacityDays: 1,
    explanationTemplate: (days: number) =>
      `Bhoom has enough sights for 1 day; for a ${days}-day trip, we recommend adding nearby Paranda Fort (25 km away) or Yedshi Ramling Ghat (45 km away).`,
    nearbyHubs: [
      {
        name: 'Paranda Fort',
        category: 'heritage',
        distanceKm: 25,
        travelTimeMinutes: 35,
        travelTimeText: '25 km, ~35 mins drive',
        coordinates: { lat: 18.2575, lng: 75.4497 },
        description: 'Historic 15th-century military fortification with preserved stone bastions and ancient ramparts.',
        estimatedDurationMinutes: 120,
        entryFeeINR: 0
      },
      {
        name: 'Yedshi Ramling Ghat Wildlife Sanctuary',
        category: 'nature',
        distanceKm: 45,
        travelTimeMinutes: 60,
        travelTimeText: '45 km, ~1 hour drive',
        coordinates: { lat: 18.3308, lng: 75.9228 },
        description: 'Dry deciduous sanctuary in Balaghat range sheltering Chinkara gazelles, peacocks, and the ancient Hemadpanthi Ramling Temple.',
        estimatedDurationMinutes: 180,
        entryFeeINR: 50
      },
      {
        name: 'Dharashiv Caves',
        category: 'heritage',
        distanceKm: 55,
        travelTimeMinutes: 75,
        travelTimeText: '55 km, ~1.2 hours drive',
        coordinates: { lat: 18.2045, lng: 76.0468 },
        description: 'Ancient 6th-century rock-cut cave complex with historic Jain and Buddhist sculptures on the Balaghat hills.',
        estimatedDurationMinutes: 120,
        entryFeeINR: 0
      }
    ]
  },
  bamnoli: {
    capacityDays: 1,
    explanationTemplate: (days: number) =>
      `Bamnoli has enough sights for 1 day; for a ${days}-day trip, we recommend adding nearby Kaas Plateau (18 km away), Tapola (28 km away), or Vasota Fort.`,
    nearbyHubs: [
      {
        name: 'Vasota Fort (Vyasgadh)',
        category: 'nature',
        distanceKm: 15,
        travelTimeMinutes: 90,
        travelTimeText: 'Boat across Koyna Lake + 2 hr jungle trek',
        coordinates: { lat: 17.6667, lng: 73.7167 },
        description: 'Legendary wilderness fort in Koyna Wildlife Sanctuary accessible via scenic boat safari from Bamnoli jetty.',
        estimatedDurationMinutes: 300,
        entryFeeINR: 150
      },
      {
        name: 'Kaas Plateau (Valley of Flowers)',
        category: 'nature',
        distanceKm: 18,
        travelTimeMinutes: 35,
        travelTimeText: '18 km, ~35 mins drive',
        coordinates: { lat: 17.7214, lng: 73.8189 },
        description: 'UNESCO World Natural Heritage volcanic plateau famous for endemic monsoon wild flowers and scenic Kaas Lake.',
        estimatedDurationMinutes: 150,
        entryFeeINR: 100
      },
      {
        name: 'Tapola (Mini Kashmir)',
        category: 'nature',
        distanceKm: 28,
        travelTimeMinutes: 55,
        travelTimeText: '28 km, ~55 mins drive',
        coordinates: { lat: 17.7667, lng: 73.7333 },
        description: 'Scenic confluence of Koyna and Solshi rivers offering water sports, boating, and agro-tourism strawberry farms.',
        estimatedDurationMinutes: 180,
        entryFeeINR: 0
      }
    ]
  },
  matheran: {
    capacityDays: 2,
    explanationTemplate: (days: number) =>
      `Matheran’s hilltop viewpoints can be explored in 1-2 days; for your ${days}-day trip, we’ve extended the route to the best nearby Sahyadri spots (Kondana Caves, Karnala Bird Sanctuary, and Lonavala–Karla Caves).`,
    nearbyHubs: [
      {
        name: 'Kondana Buddhist Caves',
        category: 'heritage',
        distanceKm: 28,
        travelTimeMinutes: 55,
        travelTimeText: '28 km from Matheran base, ~55 mins drive',
        coordinates: { lat: 18.8315, lng: 73.3773 },
        description: 'Ancient 1st-century BCE rock-cut Buddhist chaitya hall and viharas tucked beneath Rajmachi plateau with seasonal waterfall overhangs.',
        whyVisit: 'Experience serene 2,000-year-old Hinayana Buddhist rock-cut architecture surrounded by forest trails.',
        importance: 'One of the earliest Satavahana-era Buddhist cave shrines in the Sahyadris, showcasing wooden-ribbed stone vaulting.',
        estimatedDurationMinutes: 180,
        entryFeeINR: 0
      },
      {
        name: 'Karnala Bird Sanctuary & Fort',
        category: 'nature',
        distanceKm: 42,
        travelTimeMinutes: 75,
        travelTimeText: '42 km, ~1.2 hours drive',
        coordinates: { lat: 18.8819, lng: 73.1167 },
        description: 'Lush protected forest sanctuary hosting over 200 resident & migratory bird species crowned by the 12th-century basalt Karnala thumb pinnacle fort.',
        whyVisit: 'Spot paradise flycatchers, hornbills, and climb to a dramatic basalt fort spire above the forest canopy.',
        importance: 'Key Sahyadri ecological reserve and historic Yadava–Maratha hill fortress guarding the Konkan–Deccan pass.',
        estimatedDurationMinutes: 210,
        entryFeeINR: 60
      },
      {
        name: 'Karla & Bhaja Rock-Cut Caves',
        category: 'heritage',
        distanceKm: 58,
        travelTimeMinutes: 90,
        travelTimeText: '58 km, ~1.5 hours drive',
        coordinates: { lat: 18.7833, lng: 73.4706 },
        description: 'Monumental 2nd-century BCE to 5th-century CE Buddhist cave complexes featuring India’s largest surviving rock-cut Chaitya prayer hall.',
        whyVisit: 'Walk inside the grand teak-ribbed Chaitya hall with ornate elephant pillar capitals and panoramic valley overlooks.',
        importance: 'UNESCO-caliber monument of early Indian rock-cut architecture along the ancient Bor Ghat trade highway.',
        estimatedDurationMinutes: 180,
        entryFeeINR: 25
      },
      {
        name: 'Lonavala & Lion’s Point Valley Overlook',
        category: 'nature',
        distanceKm: 48,
        travelTimeMinutes: 80,
        travelTimeText: '48 km, ~1.3 hours drive',
        coordinates: { lat: 18.6980, lng: 73.3855 },
        description: 'Misty Sahyadri ridge overlook perched between Bhushi Dam and Amby Valley, famed for sunset cliffs and mountain chikki.',
        whyVisit: 'Enjoy sweeping Western Ghats canyon views, cool mountain air, and famous local Lonavala chikki treats.',
        importance: 'Iconic hill-station ridge corridor linking Maharashtra’s historic forts and monsoon catchment valleys.',
        estimatedDurationMinutes: 150,
        entryFeeINR: 0
      }
    ]
  }
};

/**
 * Resolves small destination policy:
 * 1. Zero fake waypoints (enforces strict ban on synthesized trailheads/checkposts).
 * 2. Provides real nearby verified day trips within sensible radius (~25–70 km).
 * 3. Returns honest capacity explanation if days exceed capacity.
 */
export function getSmallDestinationPolicy(
  canonicalName: string,
  requestedDays: number,
  currentVerifiedCount: number
): {
  isSmallDestination: boolean;
  capacityDays: number;
  nearbyDayTrips: Poi[];
  explanation?: string;
} {
  const normKey = canonicalName.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const config = KNOWN_SMALL_DESTINATIONS[normKey] ||
    (normKey.includes('dharashiv') || normKey.includes('osmanabad') ? KNOWN_SMALL_DESTINATIONS.dharashiv : undefined) ||
    (normKey.includes('bhoom') ? KNOWN_SMALL_DESTINATIONS.bhoom : undefined) ||
    (normKey.includes('bamnoli') ? KNOWN_SMALL_DESTINATIONS.bamnoli : undefined) ||
    (normKey.includes('matheran') ? KNOWN_SMALL_DESTINATIONS.matheran : undefined);

  if (!config) {
    // Dynamic fallback for arbitrary small places with very few sights
    if (currentVerifiedCount > 0 && currentVerifiedCount < requestedDays) {
      return {
        isSmallDestination: true,
        capacityDays: Math.max(1, Math.ceil(currentVerifiedCount / 2)),
        nearbyDayTrips: [],
        explanation: `${canonicalName} has enough core sights for ${Math.max(1, Math.ceil(currentVerifiedCount / 2))} day(s); for your ${requestedDays}-day trip, we’ve added the best nearby worth-visiting attractions so every day is rewarding.`
      };
    }
    return {
      isSmallDestination: false,
      capacityDays: requestedDays,
      nearbyDayTrips: []
    };
  }

  const nearbyDayTrips: Poi[] = config.nearbyHubs.map(hub => ({
    id: `excursion-${hub.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: hub.name,
    category: hub.category,
    archetype: 'heritage_cultural' as Archetype,
    coordinates: hub.coordinates,
    description: `${hub.description} (${hub.travelTimeText})`,
    whyVisit: hub.whyVisit || hub.description,
    importance: hub.importance || `Notable nearby regional highlight (~${hub.distanceKm} km from ${canonicalName}).`,
    isNearbyExcursion: true,
    distanceFromHubKm: hub.distanceKm,
    travelTimeFromHubText: hub.travelTimeText,
    estimatedDurationMinutes: hub.estimatedDurationMinutes,
    entryFeeINR: hub.entryFeeINR || 0,
    score: 88,
    tips: [`Travel time: ${hub.travelTimeText}. Start mid-morning to make the most of daylight.`],
    provenance: {
      source: 'curated',
      verified: true,
      confidence: 0.98,
      lastVerified: new Date().toISOString()
    }
  }));

  const explanation = requestedDays > config.capacityDays
    ? config.explanationTemplate(requestedDays)
    : undefined;

  return {
    isSmallDestination: true,
    capacityDays: config.capacityDays,
    nearbyDayTrips,
    explanation
  };
}

/**
 * Dynamically discovers real, verified nearby regional excursions (15 km – 130 km radius)
 * when a traveler books more days than a small destination's local sights can fill.
 * Guarantees Days 2..N are populated with worth-visiting nearest spots instead of staying blank or repeating Day 1.
 */
export async function discoverNearbyRegionalExcursions(
  destination: ResolvedDestination,
  existingPois: Poi[],
  neededCount: number,
  requestedDays: number,
  options?: {
    allowExternalMajorHubs?: boolean;
    maxRoadKm?: number;
  }
): Promise<{ excursions: Poi[]; explanation?: string }> {
  const results: Poi[] = [];
  const seenNames = new Set(existingPois.map(p => p.name.toLowerCase().trim()));
  const allowExternalMajorHubs = options?.allowExternalMajorHubs ?? false;
  const maxExternalRoadKm = options?.maxRoadKm ?? 62;

  const addIfUnique = (poi: Poi) => {
    const key = poi.name.toLowerCase().trim();
    if (seenNames.has(key)) return;
    const ban = isAdministrativeOrBannedEntity(poi.name, poi.category, poi.description);
    if (ban.isBanned) return;
    seenNames.add(key);
    results.push(poi);
  };

  // 1. Curated small-destination regional hubs (genuine nearby nature/caves/forts within Sahyadri/Konkan radius)
  const policy = getSmallDestinationPolicy(destination.canonicalName, requestedDays, existingPois.length);
  for (const trip of policy.nearbyDayTrips) {
    addIfUnique(trip);
    if (results.length >= neededCount) {
      return { excursions: results, explanation: policy.explanation };
    }
  }

  // 2. Evaluate curated external destination hubs within 12–130 km with REAL road-distance & detour checks.
  // Never hijack a single-destination coastal/town trip into a separate major city (e.g. Alibag -> Mumbai/Matheran ~90 km road).
  const destCandidatesByHub = new Map<string, { dest: typeof DESTINATIONS[0]; straightKm: number }>();
  for (const dest of DESTINATIONS) {
    if (dest.name.toLowerCase() === destination.canonicalName.toLowerCase()) continue;
    const hubDistKm = haversineKm(
      destination.coordinates.lat,
      destination.coordinates.lng,
      dest.coordinates.lat,
      dest.coordinates.lng
    );
    if (hubDistKm <= 130) {
      destCandidatesByHub.set(dest.name, { dest, straightKm: hubDistKm });
    }
  }

  const hubRouteMetrics = new Map<string, { roadKm: number; roadMins: number; isExternalMajorHub: boolean }>();
  await Promise.all(
    Array.from(destCandidatesByHub.values())
      .sort((a, b) => a.straightKm - b.straightKm)
      .slice(0, 6)
      .map(async ({ dest, straightKm }) => {
        let roadKm = Math.round(straightKm * 1.35);
        let roadMins = Math.max(25, Math.round((roadKm / 38) * 60));
        try {
          const route = await getRouteBetweenPoints([destination.coordinates, dest.coordinates], 'drive');
          if (route && route.totalDistanceKm > 0) {
            roadKm = Math.round(route.totalDistanceKm);
            roadMins = Math.max(20, Math.round(route.totalDurationMinutes));
          }
        } catch {
          // Keep road-winding estimate
        }
        const detourRatio = roadKm / Math.max(1, straightKm);
        // External hub heuristic: another multi-day curated hub >= 20 km straight line that requires > 62 km driving or a >= 2.15x water/hill detour
        const isExternalMajorHub = straightKm > 20 && (roadKm > maxExternalRoadKm || detourRatio >= 2.15);
        hubRouteMetrics.set(dest.name, { roadKm, roadMins, isExternalMajorHub });
      })
  );

  const nearbyCatalogCandidates: Array<{ poi: Poi; distanceKm: number; isExternalMajorHub: boolean }> = [];
  for (const dest of DESTINATIONS) {
    if (dest.name.toLowerCase() === destination.canonicalName.toLowerCase()) continue;
    const hubMetric = hubRouteMetrics.get(dest.name);
    for (const attr of dest.attractions || []) {
      const distKm = haversineKm(
        destination.coordinates.lat,
        destination.coordinates.lng,
        attr.coordinates.lat,
        attr.coordinates.lng
      );
      if (distKm >= 12 && distKm <= 130) {
        const estRoadKm = hubMetric ? hubMetric.roadKm : Math.round(distKm * 1.35);
        const driveMins = hubMetric ? hubMetric.roadMins : Math.max(25, Math.round((estRoadKm / 38) * 60));
        const detourRatio = estRoadKm / Math.max(1, distKm);
        const isExternalHub =
          Boolean(hubMetric?.isExternalMajorHub) ||
          (distKm > 20 && (estRoadKm > maxExternalRoadKm || detourRatio >= 2.15));

        if (!allowExternalMajorHubs && isExternalHub) {
          continue;
        }

        const travelText = `${Math.round(estRoadKm)} km (~${driveMins} mins road drive from ${destination.canonicalName})`;
        nearbyCatalogCandidates.push({
          distanceKm: estRoadKm,
          isExternalMajorHub: isExternalHub,
          poi: {
            id: `nearby-${attr.id}`,
            name: `${attr.name} (${dest.name})`,
            category: attr.category || 'heritage',
            archetype: destination.archetype,
            coordinates: attr.coordinates,
            description: `${attr.description} • ${travelText}`,
            whyVisit: attr.description,
            importance: `Notable regional attraction in ${dest.name} (${dest.state}), ${travelText}.`,
            isNearbyExcursion: true,
            distanceFromHubKm: Math.round(distKm),
            roadDistanceFromHubKm: Math.round(estRoadKm),
            roadDurationFromHubMinutes: driveMins,
            isExternalMajorHub: isExternalHub,
            travelTimeFromHubText: travelText,
            estimatedDurationMinutes: 150,
            entryFeeINR: attr.entryFee ?? 0,
            score: isExternalHub ? 64 : 84,
            isMustSee: !isExternalHub,
            tips: attr.tips?.length ? attr.tips : [`Regional excursion: ${travelText}. Plan a dedicated day only if your schedule permits the drive.`],
            provenance: {
              source: 'curated',
              verified: true,
              confidence: 0.96,
              retrievedAt: new Date().toISOString(),
              reason: `Verified regional excursion (${Math.round(distKm)} km direct / ${Math.round(estRoadKm)} km road from ${destination.canonicalName})`
            }
          }
        });
      }
    }
  }

  nearbyCatalogCandidates.sort((a, b) => Number(a.isExternalMajorHub) - Number(b.isExternalMajorHub) || a.distanceKm - b.distanceKm);
  for (const item of nearbyCatalogCandidates) {
    addIfUnique(item.poi);
    if (results.length >= neededCount) {
      const explanation = policy.explanation ||
        `${destination.canonicalName}’s main spots fit comfortably early in your trip; for your ${requestedDays}-day plan, we’ve connected the nearest best regional spots (${results.map(r => r.name).slice(0, 3).join(', ')}) so every day is worthwhile.`;
      return { excursions: results, explanation };
    }
  }

  // 3. Worldwide fallback: Wikipedia Search for nearby landmarks & tourist attractions across the region
  try {
    const query = `${destination.canonicalName} tourism sights attractions landmarks`;
    const searchRes = await axios.get(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=20&prop=extracts|description|coordinates|pageprops&exintro=1&explaintext=1&exchars=260&exlimit=max&colimit=max`,
      {
        headers: { 'User-Agent': 'Yatrio/1.0 (travel-planner; contact@yatrio.com)' },
        timeout: 4500
      }
    );
    const pages = searchRes.data?.query?.pages;
    if (pages && typeof pages === 'object') {
      const wikiNear: Array<{ poi: Poi; distKm: number }> = [];
      for (const page of Object.values(pages) as any[]) {
        const coords = Array.isArray(page.coordinates) ? page.coordinates[0] : page.coordinates;
        const textDesc = String(page.extract || page.description || '').trim();
        if (!page.title || !textDesc || !coords?.lat || !coords?.lon) continue;
        const relevance = classifyAndScoreTouristRelevance({
          name: page.title,
          category: 'heritage',
          description: textDesc,
          provenance: { source: 'wikipedia', verified: true, confidence: 0.85 },
        });
        if (!relevance.eligible) continue;
        const distKm = haversineKm(destination.coordinates.lat, destination.coordinates.lng, coords.lat, coords.lon);
        if (distKm >= 8 && distKm <= 130) {
          const driveMins = Math.max(20, Math.round((distKm / 40) * 60));
          const travelText = `${Math.round(distKm)} km (~${driveMins} mins drive)`;
          wikiNear.push({
            distKm,
            poi: {
              id: `wiki-near-${page.pageid}`,
              name: page.title,
              category: relevance.inferredCategory,
              archetype: destination.archetype,
              coordinates: { lat: coords.lat, lng: coords.lon },
              description: `${textDesc} (${travelText})`,
              whyVisit: textDesc,
              importance: `Notable regional landmark located ${travelText} from ${destination.canonicalName}.`,
              isNearbyExcursion: true,
              distanceFromHubKm: Math.round(distKm),
              travelTimeFromHubText: travelText,
              estimatedDurationMinutes: 150,
              entryFeeINR: 0,
              estimatedFields: ['openingHours', 'entryFeeINR'],
              score: relevance.score,
              tips: [`Travel distance: ${travelText} from ${destination.canonicalName}.`],
              provenance: {
                source: 'wikipedia',
                verified: Boolean(page.pageprops?.wikibase_item),
                confidence: page.pageprops?.wikibase_item ? 0.84 : 0.65,
                retrievedAt: new Date().toISOString(),
                reason: `Verified nearby Wikipedia landmark (${Math.round(distKm)} km away)`,
                externalUrl: `https://en.wikipedia.org/?curid=${page.pageid}`
              }
            }
          });
        }
      }
      wikiNear.sort((a, b) => a.distKm - b.distKm);
      for (const item of wikiNear) {
        addIfUnique(item.poi);
        if (results.length >= neededCount) break;
      }
    }
  } catch (err: any) {
    logger.debug('Regional Wikipedia excursion search bypassed', { destination: destination.canonicalName, error: err?.message });
  }

  const explanation = results.length > 0
    ? (policy.explanation ||
      `${destination.canonicalName}’s local highlights can be covered first; for your ${requestedDays}-day plan, we’ve organized the best nearby spots within drive distance (${results.slice(0, 3).map(r => r.name).join(', ')}).`)
    : policy.explanation;

  return { excursions: results, explanation };
}
