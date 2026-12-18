import type { PhotoAssetAttribution } from '../../types/index.js';

export interface MapMarkerItem {
  id: string;
  title: string;
  category?: string;
  lat: number;
  lng: number;
  orderNumber?: number;
  description?: string;
  cost?: number;
  markerKind?: 'scheduled' | 'user_added' | 'unscheduled' | 'hotel' | 'restaurant' | 'cafe';
  image?: string;
  imageAttribution?: Partial<PhotoAssetAttribution>;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  wikipediaUrl?: string;
  wikidataId?: string;
  officialWebsite?: string;
  googleMapsUrl?: string;
  googleDirectionsUrl?: string;
  distanceKm?: number;
  verificationStatus?: 'verified' | 'partially_verified' | 'unverified' | 'unknown' | 'temporarily_unavailable';
  visitDuration?: string;
  isMustSee?: boolean;
  rating?: number;
  openingHours?: string;
  openingHoursVerified?: boolean;
  entryFeeUnknown?: boolean;
  accessibility?: string;
  whyVisit?: string;
  tips?: string[];
  dayNumber?: number;
  dayColor?: string;
  badgeLabel?: string;
  sourceUrls?: string[];
  isSecondaryLayer?: boolean;
}

export const DAY_ROUTE_COLORS = [
  '#0D7658', // Day 1: Emerald Jade
  '#1D72B8', // Day 2: Sapphire Blue
  '#C4542A', // Day 3: Terracotta Orange
  '#7C3AED', // Day 4: Royal Violet
  '#0D9488', // Day 5: Teal
  '#B87E10', // Day 6: Golden Amber
  '#DC2626', // Day 7: Crimson
];

export function getDayRouteColor(dayNumber = 1): string {
  const idx = Math.max(0, Math.floor(dayNumber) - 1) % DAY_ROUTE_COLORS.length;
  return DAY_ROUTE_COLORS[idx];
}

export interface DayRouteSegment {
  dayNumber: number;
  label: string;
  color: string;
  path: Array<[number, number]>;
  isRoadGeometry: boolean;
}

export type MapCategoryFilter =
  | 'all'
  | 'heritage'
  | 'spiritual'
  | 'museum'
  | 'nature'
  | 'viewpoint'
  | 'adventure'
  | 'stay_food';

export const MAP_CATEGORY_FILTERS: Array<{ id: MapCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'heritage', label: 'Heritage' },
  { id: 'spiritual', label: 'Temples & Sacred' },
  { id: 'museum', label: 'Museums' },
  { id: 'nature', label: 'Nature & Lakes' },
  { id: 'viewpoint', label: 'Viewpoints' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'stay_food', label: 'Stays & Food' },
];

export interface CategoryStyleSpec {
  color: string;
  ring: string;
  label: string;
  svgPath: string;
}

// Inline Lucide-compatible 16x16 SVG icon paths for zero-dependency marker pins
const ICONS = {
  heritage: '<path d="M3 21h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M12 2l9 5H3l9-5z"/>',
  spiritual: '<path d="M12 2c1.5 2.5 3.5 4.2 3.5 7a3.5 3.5 0 1 1-7 0c0-2.8 2-4.5 3.5-7z"/><path d="M6 21h12"/><path d="M8 17h8v4H8z"/>',
  museum: '<path d="M2 20h20"/><path d="M4 20V8l8-4 8 4v12"/><path d="M9 20v-6h6v6"/>',
  nature: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  waterfall: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
  viewpoint: '<circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  adventure: '<path d="M3 20h18L12 4 3 20z"/><path d="M12 12v8"/>',
  hotel: '<path d="M2 18v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6"/><path d="M2 14h20"/><path d="M6 10V7a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  cafe: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/>',
  hub: '<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="9"/>',
};

export function inferMapCategoryBucket(marker: MapMarkerItem): MapCategoryFilter {
  const cat = `${marker.category || ''} ${marker.title || ''}`.toLowerCase();
  if (marker.markerKind === 'hotel' || marker.markerKind === 'restaurant' || marker.markerKind === 'cafe' || /\b(hotel|resort|homestay|hostel|restaurant|cafe|dining|food|eatery|dhaba)\b/.test(cat)) {
    return 'stay_food';
  }
  if (/temple|mandir|church|mosque|masjid|gurudwara|shrine|ghat|spiritual|worship|monastery/.test(cat)) {
    return 'spiritual';
  }
  if (/museum|gallery|planetarium|science\s*centre|kalan|lok\s*kala|archive/.test(cat)) {
    return 'museum';
  }
  if (/viewpoint|sunset\s*point|sunrise\s*point|echo\s*point|panorama|louisa|porcupine|panorama/.test(cat)) {
    return 'viewpoint';
  }
  if (/adventure|trek|trail|safari|zipline|kayak|rafting|climb/.test(cat)) {
    return 'adventure';
  }
  if (/fort|palace|haveli|monument|mahal|heritage|historic|cenotaph|citadel|ruins|gate/.test(cat)) {
    return 'heritage';
  }
  if (/lake|waterfall|fall|beach|park|garden|bagh|nature|hill|valley|forest|sanctuary|dam|cove|peak/.test(cat)) {
    return 'nature';
  }
  return 'heritage';
}

export function getMarkerCategoryVisual(marker: MapMarkerItem): CategoryStyleSpec {
  const cat = `${marker.category || ''} ${marker.title || ''}`.toLowerCase();

  if (marker.markerKind === 'hotel' || /\b(hotel|resort|homestay|hostel|guesthouse|stay)\b/.test(cat)) {
    return { color: '#2563EB', ring: 'rgba(37,99,235,0.28)', label: 'Stay', svgPath: ICONS.hotel };
  }
  if (marker.markerKind === 'cafe' || /\bcafe|coffee|bakery\b/.test(cat)) {
    return { color: '#9333EA', ring: 'rgba(147,51,234,0.28)', label: 'Cafe', svgPath: ICONS.cafe };
  }
  if (marker.markerKind === 'restaurant' || /\brestaurant|food|dining|thali|dhaba\b/.test(cat)) {
    return { color: '#EA580C', ring: 'rgba(234,88,12,0.28)', label: 'Food', svgPath: ICONS.food };
  }
  if (cat === 'hub' || cat === 'city') {
    return { color: '#0E3B2F', ring: 'rgba(14,59,47,0.28)', label: 'Hub', svgPath: ICONS.hub };
  }
  if (/temple|mandir|church|mosque|masjid|gurudwara|shrine|ghat|spiritual|worship/.test(cat)) {
    return { color: '#D97706', ring: 'rgba(217,119,6,0.30)', label: 'Sacred', svgPath: ICONS.spiritual };
  }
  if (/museum|gallery|archive|cultural/.test(cat)) {
    return { color: '#7C3AED', ring: 'rgba(124,58,237,0.28)', label: 'Museum', svgPath: ICONS.museum };
  }
  if (/waterfall|fall|spring|lake|beach|river/.test(cat)) {
    return { color: '#0284C7', ring: 'rgba(2,132,199,0.28)', label: 'Water', svgPath: ICONS.waterfall };
  }
  if (/viewpoint|panorama|point|overlook|lookout/.test(cat)) {
    return { color: '#0D9488', ring: 'rgba(13,148,136,0.28)', label: 'Viewpoint', svgPath: ICONS.viewpoint };
  }
  if (/adventure|trek|trail|safari|camp/.test(cat)) {
    return { color: '#DC2626', ring: 'rgba(220,38,38,0.26)', label: 'Adventure', svgPath: ICONS.adventure };
  }
  if (/garden|park|bagh|nature|hill|peak|forest|mountain|wildlife/.test(cat)) {
    return { color: '#0F8E63', ring: 'rgba(15,142,99,0.28)', label: 'Nature', svgPath: ICONS.nature };
  }
  return { color: '#1E3A8A', ring: 'rgba(30,58,138,0.26)', label: 'Heritage', svgPath: ICONS.heritage };
}

export function buildCustomMarkerHtml(
  marker: MapMarkerItem,
  opts: { isSelected?: boolean; isHovered?: boolean } = {}
): string {
  const visual = getMarkerCategoryVisual(marker);
  const isScheduled = marker.markerKind === 'scheduled' && typeof marker.orderNumber === 'number';
  const isUserAdded = marker.markerKind === 'user_added';
  const isUnscheduled = marker.markerKind === 'unscheduled' || (!marker.markerKind && typeof marker.orderNumber !== 'number');
  const isHotelOrFood = marker.markerKind === 'hotel' || marker.markerKind === 'restaurant' || marker.markerKind === 'cafe';

  const bg = marker.dayColor
    ? marker.dayColor
    : isUserAdded
    ? '#E85D22'
    : isScheduled
    ? '#0E3B2F'
    : isHotelOrFood
    ? visual.color
    : visual.color;

  const scale = opts.isSelected ? 1.2 : opts.isHovered ? 1.15 : 1;
  const size = isScheduled || isUserAdded ? 34 : 30;
  const borderStyle = opts.isSelected
    ? '3px solid #FBBF24'
    : marker.isMustSee
    ? '2.5px solid #FBBF24'
    : isUnscheduled
    ? '2px dashed #ffffff'
    : '2.5px solid #ffffff';

  const shadow = opts.isSelected || opts.isHovered
    ? `0 0 0 5px ${visual.ring}, 0 8px 18px rgba(0,0,0,0.35)`
    : '0 4px 12px rgba(0,0,0,0.28)';

  const badgeText = marker.badgeLabel || (typeof marker.orderNumber === 'number' ? String(marker.orderNumber) : '');
  const badgeHtml = badgeText
    ? `<span style="
        position:absolute;
        top:-6px;
        right:-6px;
        min-width:18px;
        height:18px;
        padding:0 4px;
        border-radius:9999px;
        background:${isUserAdded ? '#E85D22' : (marker.dayColor ? '#12211C' : '#E85D22')};
        color:#ffffff;
        font-size:10px;
        font-weight:800;
        display:flex;
        align-items:center;
        justify-content:center;
        border:2px solid #ffffff;
        box-shadow:0 2px 5px rgba(0,0,0,0.3);
      ">${badgeText}</span>`
    : marker.isMustSee
    ? `<span style="
        position:absolute;
        top:-5px;
        right:-5px;
        width:15px;
        height:15px;
        border-radius:9999px;
        background:#F59E0B;
        color:#ffffff;
        font-size:9px;
        font-weight:900;
        display:flex;
        align-items:center;
        justify-content:center;
        border:1.5px solid #ffffff;
      ">★</span>`
    : '';

  return `
    <div style="
      position:relative;
      width:${size}px;
      height:${size}px;
      transform:scale(${scale});
      transition:transform 160ms ease, box-shadow 160ms ease;
      cursor:pointer;
    " title="${marker.title.replace(/"/g, '&quot;')}">
      <div style="
        width:${size}px;
        height:${size}px;
        border-radius:${isScheduled || isUserAdded ? '12px' : '9999px'};
        background:${bg};
        opacity:${isUnscheduled && !opts.isSelected && !opts.isHovered ? '0.92' : '1'};
        color:#ffffff;
        display:flex;
        align-items:center;
        justify-content:center;
        border:${borderStyle};
        box-shadow:${shadow};
      ">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          ${visual.svgPath}
        </svg>
      </div>
      ${badgeHtml}
    </div>
  `;
}

export function isWebGLSupported(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') ||
          canvas.getContext('webgl') ||
          canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}
