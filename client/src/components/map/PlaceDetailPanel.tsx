import React, { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  ExternalLink,
  Navigation,
  Compass,
  Clock,
  Ticket,
  ShieldCheck,
  Sparkles,
  BookOpen,
  Globe,
  Landmark,
  Accessibility,
  Calendar,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Check,
  Flag,
  Car,
  Footprints,
  Bike,
  TrainFront,
} from 'lucide-react';
import type { PoiDetailInfo } from '../../types/index.js';
import { getPlaceDetailsApi, reportIncorrectImageApi } from '../../lib/api.js';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  GoogleMapsTravelMode,
} from '../../lib/googleMaps.js';
import type { MapMarkerItem } from './mapMarkers.js';
import { Badge } from '../ui/Badge.js';

export interface PlaceDetailSeed {
  id: string;
  name: string;
  category?: string;
  description?: string;
  whyVisit?: string;
  lat: number;
  lng: number;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  wikipediaUrl?: string;
  wikidataId?: string;
  officialWebsite?: string;
  openingHours?: string;
  openingHoursVerified?: boolean;
  entryFeeINR?: number;
  entryFeeUnknown?: boolean;
  accessibility?: string;
  visitDuration?: string;
  bestTimeToVisit?: string;
  tips?: string[];
  sourceUrls?: string[];
  distanceKm?: number;
  verificationStatus?: string;
  image?: string;
  imageAttribution?: any;
}

interface PlaceDetailPanelProps {
  place: PlaceDetailSeed | null;
  destination?: string;
  isAddedToTrip?: boolean;
  totalDays?: number;
  onClose: () => void;
  onFocusOnMap?: (coords: { lat: number; lng: number }, id: string) => void;
  onAddToTrip?: (place: PlaceDetailSeed, dayNumber?: number) => void;
  onSelectNearby?: (nearby: { id: string; name: string; category: string; distanceKm?: number; coordinates: { lat: number; lng: number } }) => void;
}

const TRAVEL_MODES: Array<{ id: GoogleMapsTravelMode; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'driving', label: 'Drive', icon: Car },
  { id: 'walking', label: 'Walk', icon: Footprints },
  { id: 'two-wheeler', label: '2-Wheeler', icon: Bike },
  { id: 'bicycling', label: 'Cycle', icon: Bike },
  { id: 'transit', label: 'Transit', icon: TrainFront },
];

export function markerToDetailSeed(marker: MapMarkerItem, destination?: string): PlaceDetailSeed {
  const cleanTitle = marker.title
    .replace(/\s*\(Available\)/gi, '')
    .replace(/\s*\(\d+(\.\d+)?\s*km\)/gi, '')
    .trim();
  return {
    id: marker.id,
    name: cleanTitle,
    category: marker.category,
    description: marker.description,
    whyVisit: marker.whyVisit,
    lat: marker.lat,
    lng: marker.lng,
    address: marker.address,
    city: marker.city || destination,
    district: marker.district,
    state: marker.state,
    country: marker.country,
    wikipediaUrl: marker.wikipediaUrl,
    wikidataId: marker.wikidataId,
    officialWebsite: marker.officialWebsite,
    openingHours: marker.openingHours,
    openingHoursVerified: marker.openingHoursVerified,
    entryFeeINR: marker.cost,
    entryFeeUnknown: marker.entryFeeUnknown,
    accessibility: marker.accessibility,
    visitDuration: marker.visitDuration,
    tips: marker.tips,
    sourceUrls: marker.sourceUrls,
    distanceKm: marker.distanceKm,
    verificationStatus: marker.verificationStatus,
    image: marker.image,
    imageAttribution: marker.imageAttribution,
  };
}

export const PlaceDetailPanel: React.FC<PlaceDetailPanelProps> = ({
  place,
  destination,
  isAddedToTrip = false,
  totalDays = 1,
  onClose,
  onFocusOnMap,
  onAddToTrip,
  onSelectNearby,
}) => {
  const [details, setDetails] = useState<PoiDetailInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [reportedImage, setReportedImage] = useState(false);
  const [travelMode, setTravelMode] = useState<GoogleMapsTravelMode>('driving');
  const [selectedDay, setSelectedDay] = useState(1);

  useEffect(() => {
    if (!place) return;
    let cancelled = false;
    setDetails(null);
    setPhotoIdx(0);
    setBrokenUrls({});
    setReportedImage(false);
    setLoading(true);

    getPlaceDetailsApi({
      id: place.id,
      name: place.name,
      destination: destination || place.city,
      city: place.city || destination,
      state: place.state,
      country: place.country,
      lat: place.lat,
      lng: place.lng,
      category: place.category,
      description: place.description,
      address: place.address,
      wikidataId: place.wikidataId,
      wikipediaUrl: place.wikipediaUrl,
      officialWebsite: place.officialWebsite,
      openingHours: place.openingHours,
      entryFeeINR: place.entryFeeINR,
      entryFeeUnknown: place.entryFeeUnknown,
      openingHoursVerified: place.openingHoursVerified,
      accessibility: place.accessibility,
      visitDuration: place.visitDuration,
      bestTimeToVisit: place.bestTimeToVisit,
      whyVisit: place.whyVisit,
      tips: place.tips,
      sourceUrls: place.sourceUrls,
      image: place.image,
      imageAttribution: place.imageAttribution,
    })
      .then((res) => {
        if (!cancelled && res) setDetails(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [place?.id, place?.name, destination]);

  useEffect(() => {
    if (!place) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [place, onClose]);

  if (!place) return null;

  const photos = (details?.photos || (place.image ? [{ url: place.image, ...(place.imageAttribution || {}) }] : [])).filter(
    (p) => p?.url && !brokenUrls[p.url]
  );
  const activePhoto = photos[photoIdx] || photos[0];

  const displayName = details?.name || place.name;
  const displayAddress = details?.address || place.address || [place.city || destination, place.state, place.country].filter(Boolean).join(', ');
  const displayLat = details?.latitude || place.lat;
  const displayLng = details?.longitude || place.lng;

  const gMapsSearch =
    buildGoogleMapsSearchUrl({
      name: displayName,
      address: displayAddress,
      city: details?.city || place.city || destination,
      state: details?.state || place.state,
      country: details?.country || place.country,
      lat: displayLat,
      lng: displayLng,
    }) || details?.googleMapsUrl;

  const gMapsDir =
    buildGoogleMapsDirectionsUrl({
      name: displayName,
      address: displayAddress,
      city: details?.city || place.city || destination,
      state: details?.state || place.state,
      country: details?.country || place.country,
      lat: displayLat,
      lng: displayLng,
      travelMode,
    }) || details?.googleDirectionsUrl;

  const verificationStatus = details?.verificationStatus || place.verificationStatus || 'partially_verified';
  const statusBadgeVariant =
    verificationStatus === 'verified'
      ? 'success'
      : verificationStatus === 'partially_verified'
      ? 'warning'
      : 'neutral';

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/45 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} details`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:w-[460px] md:w-[520px] max-h-[88vh] sm:max-h-full sm:h-full bg-surface border-t sm:border-t-0 sm:border-l border-border rounded-t-3xl sm:rounded-none shadow-3 flex flex-col overflow-hidden"
      >
        {/* Mobile bottom-sheet drag indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-surface">
          <span className="w-10 h-1 rounded-full bg-border-strong" />
        </div>

        {/* Panel Top Header */}
        <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3 bg-surface">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="primary" size="sm" className="capitalize">
                {details?.category || place.category || 'Attraction'}
              </Badge>
              <Badge variant={statusBadgeVariant} size="sm" className="capitalize">
                <ShieldCheck className="w-3 h-3" />
                <span>{verificationStatus.replace(/_/g, ' ')}</span>
              </Badge>
              {(details?.distanceFromDestinationKm ?? place.distanceKm) !== undefined && (
                <span className="text-[11px] font-mono font-bold text-text-3">
                  {details?.distanceFromDestinationKm ?? place.distanceKm} km away
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold font-display text-text leading-snug">
              {displayName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close place details"
            className="p-2 rounded-xl bg-surface-2 hover:bg-surface-3 border border-border text-text shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Photos + Attribution */}
          <div className="relative h-52 sm:h-56 w-full rounded-2xl overflow-hidden bg-surface-2 border border-border flex items-center justify-center">
            {activePhoto ? (
              <>
                <img
                  src={activePhoto.url}
                  alt={displayName}
                  onError={() => setBrokenUrls((prev) => ({ ...prev, [activePhoto.url]: true }))}
                  className="w-full h-full object-cover"
                />
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPhotoIdx((p) => (p - 1 + photos.length) % photos.length)}
                      aria-label="Previous photo"
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white hover:bg-black/75"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoIdx((p) => (p + 1) % photos.length)}
                      aria-label="Next photo"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white hover:bg-black/75"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold">
                      {photoIdx + 1} / {photos.length}
                    </span>
                  </>
                )}

                {activePhoto.attributionText && (
                  <div className="absolute bottom-0 inset-x-0 px-3 py-1.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-center justify-between gap-2 text-[10px] text-white/95">
                    {activePhoto.sourcePageUrl ? (
                      <a
                        href={activePhoto.sourcePageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate hover:underline"
                      >
                        {activePhoto.attributionText}
                      </a>
                    ) : (
                      <span className="truncate">{activePhoto.attributionText}</span>
                    )}
                    {!reportedImage ? (
                      <button
                        type="button"
                        onClick={async () => {
                          setReportedImage(true);
                          await reportIncorrectImageApi(displayName, destination || place.city || '', activePhoto.url);
                        }}
                        title="Report unrelated image"
                        className="shrink-0 inline-flex items-center gap-0.5 text-white/80 hover:text-white"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Report</span>
                      </button>
                    ) : (
                      <span className="text-[#FBBF24] shrink-0">Reported</span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="text-center space-y-1.5 px-4 text-text-3">
                <Landmark className="w-9 h-9 mx-auto text-primary/50" />
                <p className="text-xs font-medium">No verified photograph available for this spot yet.</p>
              </div>
            )}
          </div>

          {/* Primary Google Maps & Yatrio Action Row */}
          <div className="space-y-2.5 bg-surface-2/70 p-3.5 rounded-2xl border border-border">
            <div className="flex flex-wrap gap-2">
              {gMapsSearch && (
                <a
                  href={gMapsSearch}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[150px] py-2.5 px-3.5 rounded-xl bg-surface hover:bg-surface-3 border border-border text-text text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                >
                  <ExternalLink className="w-4 h-4 text-primary" />
                  <span>Open in Google Maps</span>
                </a>
              )}
              {gMapsDir && (
                <a
                  href={gMapsDir}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[150px] py-2.5 px-3.5 rounded-xl bg-[#1D72B8] hover:bg-[#175B94] text-white text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                >
                  <Navigation className="w-4 h-4" />
                  <span>Get Directions</span>
                </a>
              )}
            </div>

            {/* Google Directions Transport Mode Switch */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5">
              <span className="text-xs font-bold text-text-3">Directions mode:</span>
              <div className="flex flex-wrap gap-1.5">
                {TRAVEL_MODES.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTravelMode(m.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 border-2 transition-all ${
                        travelMode === m.id
                          ? 'bg-primary text-on-primary border-primary shadow-1'
                          : 'bg-surface text-text-secondary border-border hover:text-text'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {onFocusOnMap && (
                <button
                  type="button"
                  onClick={() => {
                    onFocusOnMap({ lat: displayLat, lng: displayLng }, place.id);
                    if (window.innerWidth < 640) onClose();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-3 border border-border text-text text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5 text-primary" />
                  <span>View on Yatrio Map</span>
                </button>
              )}

              {onAddToTrip && (
                <div className="flex items-center gap-1.5 flex-1">
                  {totalDays > 1 && !isAddedToTrip && (
                    <select
                      aria-label="Select itinerary day"
                      value={selectedDay}
                      onChange={(e) => setSelectedDay(Number(e.target.value))}
                      className="px-2 py-1.5 rounded-xl bg-surface border border-border text-xs font-bold text-text"
                    >
                      {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          Day {d}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddToTrip(place, totalDays > 1 ? selectedDay : 1)}
                    className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      isAddedToTrip
                        ? 'bg-[#0E3B2F] text-white'
                        : 'bg-[#E85D22] hover:bg-[#CC4C15] text-white'
                    }`}
                  >
                    {isAddedToTrip ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{isAddedToTrip ? 'Added to Itinerary' : 'Add to Itinerary'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {loading && (
            <div className="flex items-center gap-2 text-xs text-primary font-semibold bg-primary/10 px-3.5 py-2.5 rounded-xl">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Fetching Wikipedia, Wikidata, official visitor info & photos...</span>
            </div>
          )}

          {/* Main Description & Why Visit */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-3">Overview</h3>
            <p className="text-sm text-text leading-relaxed">
              {details?.description || place.description}
            </p>
            {(details?.whyVisit || place.whyVisit) && (
              <p className="text-xs sm:text-sm text-text-secondary bg-surface-2/60 p-3 rounded-xl border border-border">
                <strong className="text-text">Why visit: </strong>
                {details?.whyVisit || place.whyVisit}
              </p>
            )}
          </div>

          {/* Grounded AI Summary (strictly labelled as AI-assisted) */}
          {details?.aiSummary && (
            <div className="p-3.5 rounded-2xl bg-primary/8 border border-primary/25 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-primary">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>AI-Assisted Visitor Summary</span>
                </span>
                <span className="text-[10px] font-medium text-text-3">
                  Grounded in {details.aiSummary.groundedInSources.join(', ')}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                {details.aiSummary.text}
              </p>
            </div>
          )}

          {/* Wikipedia Historical & Cultural Background */}
          {(details?.historicalBackground || details?.culturalSignificance || details?.wikipediaUrl) && (
            <div className="space-y-2.5 p-4 rounded-2xl bg-surface-2/50 border border-border">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-primary" />
                  <span>History & Cultural Context</span>
                </h3>
                {details.wikipediaUrl && (
                  <a
                    href={details.wikipediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Wikipedia Article</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {details.historicalBackground && (
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {details.historicalBackground}
                </p>
              )}
              {details.culturalSignificance && (
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {details.culturalSignificance}
                </p>
              )}

              {/* Wikidata Structured Facts */}
              {details.wikidataFacts && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {details.wikidataFacts.heritageDesignation && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
                      {details.wikidataFacts.heritageDesignation}
                    </span>
                  )}
                  {details.wikidataFacts.architecturalStyle && (
                    <span className="px-2 py-0.5 rounded-md bg-surface text-text-secondary border border-border text-[11px] font-semibold">
                      Style: {details.wikidataFacts.architecturalStyle}
                    </span>
                  )}
                  {details.wikidataFacts.inception && (
                    <span className="px-2 py-0.5 rounded-md bg-surface text-text-secondary border border-border text-[11px] font-semibold">
                      Established: {details.wikidataFacts.inception}
                    </span>
                  )}
                  {details.wikidataId && (
                    <a
                      href={`https://www.wikidata.org/wiki/${details.wikidataId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded-md bg-surface text-primary border border-border text-[11px] font-bold hover:underline"
                    >
                      Wikidata {details.wikidataId}
                    </a>
                  )}
                </div>
              )}

              {details.wikipediaAttribution && (
                <p className="text-[10px] text-text-3">{details.wikipediaAttribution}</p>
              )}
            </div>
          )}

          {/* Official Sources / Tourism Links */}
          {(details?.officialWebsite || details?.tourismBoardUrl) && (
            <div className="flex flex-wrap gap-2">
              {details.officialWebsite && (
                <a
                  href={details.officialWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-[#2594DC]/10 border border-[#2594DC]/30 text-xs font-bold text-[#1D4ED8] dark:text-[#60BAF5] inline-flex items-center gap-1.5 hover:bg-[#2594DC]/20"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Official Website</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {details.tourismBoardUrl && details.tourismBoardUrl !== details.officialWebsite && (
                <a
                  href={details.tourismBoardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-primary/10 border border-primary/30 text-xs font-bold text-primary inline-flex items-center gap-1.5 hover:bg-primary/20"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  <span>Official Heritage / Tourism Info</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* Visitor Practical Details (Verified vs Unknown honesty) */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-surface border border-border">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-3">Visitor Information & Coordinates</h3>

            <div className="space-y-2 text-xs sm:text-sm">
              {displayAddress && (
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <span className="text-text block font-medium">{displayAddress}</span>
                    <span className="text-[11px] font-mono text-text-3">
                      {displayLat.toFixed(5)}, {displayLng.toFixed(5)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-text">Opening Hours: </span>
                  {details?.openingHoursStatus === 'verified' || (place.openingHours && place.openingHoursVerified) ? (
                    <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                      {details?.openingHours || place.openingHours} (Verified)
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-300">
                      Hours unknown — verify locally before visiting
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Ticket className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-text">Entry Fee: </span>
                  {details?.entryFeeStatus === 'verified' ? (
                    <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                      {details.entryFeeText}
                    </span>
                  ) : typeof place.entryFeeINR === 'number' && !place.entryFeeUnknown ? (
                    <span className="font-medium">
                      {place.entryFeeINR === 0 ? 'Free entry (verified)' : `₹${place.entryFeeINR} (verified)`}
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-300">
                      Entry fee unknown — check counter locally
                    </span>
                  )}
                </div>
              </div>

              {(details?.visitDuration || place.visitDuration) && (
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-text">Suggested Duration: </strong>
                    <span className="text-text-secondary">{details?.visitDuration || place.visitDuration} (estimate)</span>
                  </span>
                </div>
              )}

              {(details?.bestTimeToVisit || place.bestTimeToVisit) && (
                <div className="flex items-start gap-2">
                  <Compass className="w-4 h-4 text-[#0DB09F] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-text">Best Time to Visit: </strong>
                    <span className="text-text-secondary">{details?.bestTimeToVisit || place.bestTimeToVisit}</span>
                  </span>
                </div>
              )}

              {(details?.accessibility || place.accessibility) && (
                <div className="flex items-start gap-2">
                  <Accessibility className="w-4 h-4 text-[#2594DC] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-text">Accessibility: </strong>
                    <span className="text-text-secondary">{details?.accessibility || place.accessibility}</span>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Visitor Tips */}
          {details?.tips && details.tips.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-3">Practical Tips</h3>
              <ul className="space-y-1.5">
                {details.tips.map((tip, i) => (
                  <li key={i} className="text-xs sm:text-sm text-text-secondary flex items-start gap-2 bg-accent/8 p-2.5 rounded-xl border border-accent/20">
                    <Lightbulb className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Nearby Attractions */}
          {details?.nearbyAttractions && details.nearbyAttractions.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-3">Nearby Attractions</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {details.nearbyAttractions.map((near) => (
                  <div
                    key={near.id}
                    className="p-2.5 rounded-xl bg-surface-2/60 border border-border flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectNearby?.(near)}
                      className="text-left min-w-0 flex-1 hover:text-primary"
                    >
                      <strong className="block text-text truncate">{near.name}</strong>
                      <span className="text-[11px] text-text-3 capitalize">
                        {near.category} • {near.distanceKm} km
                      </span>
                    </button>
                    {near.googleMapsUrl && (
                      <a
                        href={near.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open ${near.name} in Google Maps`}
                        className="p-1.5 rounded-lg bg-surface border border-border text-primary hover:bg-primary hover:text-white shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Verification Sources */}
          {details && (
            <div className="pt-2 border-t border-border-subtle text-[11px] text-text-3 space-y-1">
              <div className="flex flex-wrap gap-2">
                <span>Verified: {new Date(details.lastVerifiedAt).toLocaleDateString()}</span>
                {details.sourceUrls.slice(0, 3).map((src, i) => (
                  <a
                    key={i}
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline truncate max-w-[180px]"
                  >
                    {src.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
