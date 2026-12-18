import { getMarkerCategoryVisual, MapMarkerItem } from './mapMarkers.js';

export const LIGHT_GMAPS_STYLE = [
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit.station', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'water', elementType: 'geometry.fill', stylers: [{ color: '#CDE8FA' }] },
  { featureType: 'landscape.natural', elementType: 'geometry.fill', stylers: [{ color: '#EDF5F0' }] },
  { featureType: 'poi.park', elementType: 'geometry.fill', stylers: [{ color: '#D9F0E3' }] },
];

export const DARK_GMAPS_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1B2826' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#101A18' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#A3B8B0' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#293F3B' }] },
  { featureType: 'water', elementType: 'geometry.fill', stylers: [{ color: '#0F2538' }] },
];

export function getGoogleMapsApiKey(rawVal?: string): string {
  const envKey =
    typeof import.meta !== 'undefined' ? (import.meta as any)?.env?.VITE_GOOGLE_MAPS_API_KEY : undefined;
  return String(rawVal ?? envKey ?? '').trim();
}

export function buildGoogleMapsScriptUrl(apiKey: string): string {
  // Strictly load core Maps JavaScript API only (never load paid Places or Routes libraries)
  return `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=quarterly`;
}

export function shouldUseGoogleMaps(apiKey?: string, hasFailed = false): boolean {
  return Boolean(getGoogleMapsApiKey(apiKey) && !hasFailed);
}

export function buildSvgMarkerDataUri(
  marker: MapMarkerItem,
  opts: { isSelected?: boolean; isHovered?: boolean } = {}
): { url: string; width: number; height: number; anchorX: number; anchorY: number } {
  const visual = getMarkerCategoryVisual(marker);
  const isScheduled =
    marker.markerKind === 'scheduled' ||
    marker.markerKind === 'user_added' ||
    typeof marker.orderNumber === 'number';
  const isUnscheduled = marker.markerKind === 'unscheduled' && typeof marker.orderNumber !== 'number';
  const isStayOrFood =
    marker.markerKind === 'hotel' || marker.markerKind === 'restaurant' || marker.markerKind === 'cafe';

  const fillColor = marker.dayColor
    ? marker.dayColor
    : marker.markerKind === 'user_added'
    ? '#E85D22'
    : isScheduled
    ? '#0D7658'
    : visual.color;

  const strokeColor = opts.isSelected
    ? '#FBBF24'
    : marker.isMustSee
    ? '#FBBF24'
    : '#FFFFFF';

  if (isUnscheduled || isStayOrFood) {
    const r = opts.isSelected || opts.isHovered ? 13 : 11;
    const size = r * 2 + 6;
    const cx = size / 2;
    const cy = size / 2;
    const dashAttr = isUnscheduled && !opts.isSelected ? ' stroke-dasharray="3 2"' : '';
    const innerDot = isStayOrFood
      ? marker.markerKind === 'hotel'
        ? 'H'
        : marker.markerKind === 'cafe'
        ? 'C'
        : 'F'
      : '+';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="2.2"${dashAttr}/><text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="#FFFFFF">${innerDot}</text></svg>`;
    return {
      url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
      width: size,
      height: size,
      anchorX: cx,
      anchorY: cy,
    };
  }

  const label = String(marker.badgeLabel || marker.orderNumber || '•').slice(0, 5);
  const pillW = Math.max(32, label.length > 2 ? 42 : 34);
  const width = opts.isSelected ? pillW + 4 : pillW;
  const height = opts.isSelected ? 42 : 38;
  const cx = width / 2;
  const strokeWidth = opts.isSelected ? 3 : 2.2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><path d="M${cx} ${height - 2} L${cx - 6} ${height - 10} L8 ${height - 10} Q2 ${height - 10} 2 ${height - 16} L2 8 Q2 2 8 2 L${width - 8} 2 Q${width - 2} 2 ${width - 2} 8 L${width - 2} ${height - 16} Q${width - 2} ${height - 10} ${width - 8} ${height - 10} L${cx + 6} ${height - 10} Z" fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}" /><text x="${cx}" y="${Math.round((height - 8) / 2 + 5)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${label.length > 3 ? '10' : '12'}" font-weight="800" fill="#FFFFFF">${label.replace(/[<>&]/g, '')}</text></svg>`;

  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    width,
    height,
    anchorX: cx,
    anchorY: height - 2,
  };
}
