export type GoogleMapsTravelMode =
  | 'driving'
  | 'walking'
  | 'bicycling'
  | 'two-wheeler'
  | 'transit';

export interface GoogleMapsPlaceInput {
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  lat?: number;
  lng?: number;
  googlePlaceId?: string;
}

export interface GoogleMapsDirectionsInput extends GoogleMapsPlaceInput {
  travelMode?: GoogleMapsTravelMode;
  originName?: string;
  originAddress?: string;
  originLat?: number;
  originLng?: number;
}

export function hasUsableCoordinates(lat?: number, lng?: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function buildPlaceQueryString(input: GoogleMapsPlaceInput): string | null {
  const cleanName = (input.name || '').trim();
  const addressParts = [
    (input.address || '').trim(),
    (input.city || '').trim(),
    (input.state || '').trim(),
    (input.country || '').trim(),
  ].filter(Boolean);

  // Deduplicate adjacent address parts (e.g. "Matheran, Matheran, Maharashtra")
  const uniqueAddressParts: string[] = [];
  for (const part of addressParts) {
    const lower = part.toLowerCase();
    if (
      cleanName &&
      lower === cleanName.toLowerCase()
    ) {
      continue;
    }
    if (!uniqueAddressParts.some((p) => p.toLowerCase() === lower || p.toLowerCase().includes(lower))) {
      uniqueAddressParts.push(part);
    }
  }

  const cleanAddress = uniqueAddressParts.join(', ').trim();

  if (cleanName && cleanAddress) {
    return `${cleanName},${cleanAddress}`;
  }
  if (cleanName && hasUsableCoordinates(input.lat, input.lng)) {
    return `${cleanName},${input.lat!.toFixed(6)},${input.lng!.toFixed(6)}`;
  }
  if (cleanName) {
    return cleanName;
  }
  if (cleanAddress) {
    return cleanAddress;
  }
  if (hasUsableCoordinates(input.lat, input.lng)) {
    return `${input.lat!.toFixed(6)},${input.lng!.toFixed(6)}`;
  }
  return null;
}

/**
 * Constructs an official key-free Google Maps Place Search URL:
 * https://www.google.com/maps/search/?api=1&query=PLACE_NAME%2CADDRESS
 */
export function buildGoogleMapsSearchUrl(input: GoogleMapsPlaceInput): string | null {
  const query = buildPlaceQueryString(input);
  if (!query) return null;

  let url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  if (input.googlePlaceId && input.googlePlaceId.trim()) {
    url += `&query_place_id=${encodeURIComponent(input.googlePlaceId.trim())}`;
  }
  return url;
}

/**
 * Constructs an official key-free Google Maps Directions URL:
 * https://www.google.com/maps/dir/?api=1&destination=PLACE_NAME%2CADDRESS
 */
export function buildGoogleMapsDirectionsUrl(input: GoogleMapsDirectionsInput): string | null {
  const destination = buildPlaceQueryString(input);
  if (!destination) return null;

  let url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;

  if (input.googlePlaceId && input.googlePlaceId.trim()) {
    url += `&destination_place_id=${encodeURIComponent(input.googlePlaceId.trim())}`;
  }

  if (input.travelMode) {
    url += `&travelmode=${encodeURIComponent(input.travelMode)}`;
  }

  const originQuery = buildPlaceQueryString({
    name: input.originName,
    address: input.originAddress,
    lat: input.originLat,
    lng: input.originLng,
  });
  if (originQuery) {
    url += `&origin=${encodeURIComponent(originQuery)}`;
  }

  return url;
}

/**
 * Helper to derive map travel mode from Yatrio transit labels
 */
export function mapTransitLabelToGoogleMode(label?: string): GoogleMapsTravelMode {
  const s = (label || '').toLowerCase();
  if (s.includes('walk') || s.includes('hike') || s.includes('foot') || s.includes('trek')) {
    return 'walking';
  }
  if (s.includes('bicycle') || s.includes('cycle') || s.includes('bike path')) {
    return 'bicycling';
  }
  if (s.includes('two') || s.includes('scooter') || s.includes('motorbike')) {
    return 'two-wheeler';
  }
  if (s.includes('bus') || s.includes('train') || s.includes('metro') || s.includes('rail') || s.includes('ferry') || s.includes('transit')) {
    return 'transit';
  }
  return 'driving';
}
