export interface GoogleMapsServerPlaceInput {
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  lat?: number;
  lng?: number;
  googlePlaceId?: string;
}

export function buildServerGoogleMapsUrls(input: GoogleMapsServerPlaceInput): {
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
} {
  const cleanName = (input.name || '').trim();
  const addressParts = [
    (input.address || '').trim(),
    (input.city || '').trim(),
    (input.state || '').trim(),
    (input.country || '').trim(),
  ].filter(Boolean);

  const uniqueAddress: string[] = [];
  for (const part of addressParts) {
    const low = part.toLowerCase();
    if (cleanName && low === cleanName.toLowerCase()) continue;
    if (!uniqueAddress.some((p) => p.toLowerCase() === low || p.toLowerCase().includes(low))) {
      uniqueAddress.push(part);
    }
  }
  const cleanAddress = uniqueAddress.join(', ');

  const hasValidCoords =
    typeof input.lat === 'number' &&
    typeof input.lng === 'number' &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng) &&
    !(input.lat === 0 && input.lng === 0) &&
    Math.abs(input.lat) <= 90 &&
    Math.abs(input.lng) <= 180;

  let query: string | null = null;
  if (cleanName && cleanAddress) {
    query = `${cleanName},${cleanAddress}`;
  } else if (cleanName && hasValidCoords) {
    query = `${cleanName},${input.lat!.toFixed(6)},${input.lng!.toFixed(6)}`;
  } else if (cleanName) {
    query = cleanName;
  } else if (cleanAddress) {
    query = cleanAddress;
  } else if (hasValidCoords) {
    query = `${input.lat!.toFixed(6)},${input.lng!.toFixed(6)}`;
  }

  if (!query) return {};

  const pid = input.googlePlaceId?.trim();
  const encodedQuery = encodeURIComponent(query);
  const googleMapsUrl =
    `https://www.google.com/maps/search/?api=1&query=${encodedQuery}` +
    (pid ? `&query_place_id=${encodeURIComponent(pid)}` : '');
  const googleDirectionsUrl =
    `https://www.google.com/maps/dir/?api=1&destination=${encodedQuery}` +
    (pid ? `&destination_place_id=${encodeURIComponent(pid)}` : '');

  return { googleMapsUrl, googleDirectionsUrl };
}
