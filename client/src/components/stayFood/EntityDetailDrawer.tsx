import React, { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  Star,
  ExternalLink,
  Heart,
  BookmarkPlus,
  BookmarkCheck,
  Navigation,
  Clock,
  Phone,
  Globe,
  ShieldCheck,
  Info,
  Utensils,
  BedDouble,
  Users,
  CheckCircle2,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  FoodItem,
  HotelItem,
  PhotoAssetAttribution,
  PlaceItem,
} from '../../types/index.js';
import { fetchStayFoodEntityDetails } from '../../lib/api.js';
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsSearchUrl } from '../../lib/googleMaps.js';
import { LeafletMap } from '../map/LeafletMap.js';
import { Badge } from '../ui/Badge.js';
import { Button } from '../ui/Button.js';

interface EntityDetailDrawerProps {
  kind: 'hotel' | 'food';
  hotel?: HotelItem | null;
  food?: FoodItem | null;
  destination: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  rooms?: number;
  isFavorited: boolean;
  isSavedToTrip: boolean;
  activeTripTitle?: string;
  onToggleFavorite: () => void;
  onToggleSaveToTrip: () => void;
  onClose: () => void;
}

export const EntityDetailDrawer: React.FC<EntityDetailDrawerProps> = ({
  kind,
  hotel,
  food,
  destination,
  checkIn,
  checkOut,
  guests = 2,
  rooms = 1,
  isFavorited,
  isSavedToTrip,
  activeTripTitle,
  onToggleFavorite,
  onToggleSaveToTrip,
  onClose,
}) => {
  const entity = kind === 'hotel' ? hotel : food;
  const [gallery, setGallery] = useState<PhotoAssetAttribution[]>([]);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [wikiSummary, setWikiSummary] = useState<string | undefined>(undefined);
  const [wikiUrl, setWikiUrl] = useState<string | undefined>(undefined);
  const [nearbyAttractions, setNearbyAttractions] = useState<PlaceItem[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    if (!entity) return;
    setActivePhotoIdx(0);
    setBrokenUrls({});
    setWikiSummary(undefined);
    setWikiUrl(kind === 'hotel' ? hotel?.wikipediaUrl : undefined);

    const initialPhotos: PhotoAssetAttribution[] = [];
    if (entity.image) {
      initialPhotos.push({
        url: entity.image,
        thumbnailUrl: entity.image,
        ...(entity.imageAttribution || {}),
      });
    }
    if (Array.isArray(entity.photos)) {
      for (const p of entity.photos) {
        if (p.url && !initialPhotos.some((x) => x.url === p.url)) {
          initialPhotos.push(p);
        }
      }
    }
    setGallery(initialPhotos);

    let active = true;
    setLoadingDetails(true);
    fetchStayFoodEntityDetails({
      id: entity.id,
      name: entity.name,
      destination: entity.city || destination,
      lat: entity.coordinates.lat,
      lng: entity.coordinates.lng,
      kind,
      wikipediaUrl: kind === 'hotel' ? hotel?.wikipediaUrl : undefined,
    })
      .then((res) => {
        if (!active) return;
        const merged = [...initialPhotos];
        for (const p of res.gallery || []) {
          if (p.url && !merged.some((x) => x.url === p.url)) {
            merged.push(p);
          }
        }
        setGallery(merged);
        if (res.wikiSummary) setWikiSummary(res.wikiSummary);
        if (res.wikiUrl) setWikiUrl(res.wikiUrl);
        setNearbyAttractions(res.nearbyAttractions || []);
      })
      .catch(() => {
        // Keep initial details gracefully
      })
      .finally(() => {
        if (active) setLoadingDetails(false);
      });

    return () => {
      active = false;
    };
  }, [entity?.id, kind]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!entity) return null;

  const visiblePhotos = gallery.filter((p) => !brokenUrls[p.url]);
  const activePhoto = visiblePhotos[activePhotoIdx] || visiblePhotos[0];
  const osmDirectionsUrl =
    buildGoogleMapsDirectionsUrl({
      name: entity.name,
      address: entity.address,
      city: destination,
      lat: entity.coordinates.lat,
      lng: entity.coordinates.lng,
    }) || `https://www.openstreetmap.org/directions?to=${entity.coordinates.lat}%2C${entity.coordinates.lng}`;
  const googleMapsUrl =
    buildGoogleMapsSearchUrl({
      name: entity.name,
      address: entity.address,
      city: destination,
      lat: entity.coordinates.lat,
      lng: entity.coordinates.lng,
    }) ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${entity.name},${entity.address}`
    )}`;

  const bookingComUrl =
    kind === 'hotel' && hotel
      ? hotel.bookingUrl ||
        `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(
          `${hotel.name}, ${destination}`
        )}${checkIn ? `&checkin=${checkIn}` : ''}${checkOut ? `&checkout=${checkOut}` : ''}&group_adults=${guests}&no_rooms=${rooms}`
      : '';

  const googleHotelsUrl =
    kind === 'hotel' && hotel
      ? hotel.googleHotelsUrl ||
        `https://www.google.com/travel/hotels/${encodeURIComponent(destination)}?q=${encodeURIComponent(
          `${hotel.name}, ${destination}`
        )}${checkIn && checkOut ? `&dates=${checkIn},${checkOut}` : ''}&num_guests=${guests}`
      : '';

  const mapMarkers = [
    {
      id: entity.id,
      title: entity.name,
      category: kind === 'hotel' ? hotel?.propertyType || 'hotel' : food?.category || 'food',
      lat: entity.coordinates.lat,
      lng: entity.coordinates.lng,
      markerKind: 'user_added' as const,
      description: entity.address,
    },
    ...nearbyAttractions
      .filter((a) => a.coordinates?.lat && a.coordinates?.lng)
      .map((a) => ({
        id: a.id,
        title: a.name,
        category: a.category,
        lat: a.coordinates.lat,
        lng: a.coordinates.lng,
        markerKind: 'unscheduled' as const,
        description: a.address,
      })),
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${entity.name} details`}
    >
      <div className="bg-surface border border-border rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Sticky Top Bar */}
        <div className="sticky top-0 z-20 bg-surface/95 backdrop-blur-md border-b border-border px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${
                kind === 'hotel'
                  ? 'bg-gradient-to-br from-[#20B8A5] to-[#46A9E8]'
                  : 'bg-gradient-to-br from-[#FF914D] to-[#F47769]'
              }`}
            >
              {kind === 'hotel' ? <BedDouble className="w-5 h-5" /> : <Utensils className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg text-text truncate">
                {entity.name}
              </h2>
              <p className="text-xs text-text-secondary truncate">
                {kind === 'hotel'
                  ? `${hotel?.provenanceLabel || 'Property Record'} • ${hotel?.propertyType || hotel?.category}`
                  : `${food?.sourceLabel || 'Dining Place'} • ${food?.category?.replace('_', ' ')}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleFavorite}
              className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                isFavorited
                  ? 'bg-[#F47769]/15 border-[#F47769] text-[#F47769]'
                  : 'border-border text-text-secondary hover:text-text hover:bg-surface-2'
              }`}
              title={isFavorited ? 'Remove from saved favourites' : 'Save favourite'}
            >
              <Heart className={`w-4 h-4 ${isFavorited ? 'fill-[#F47769]' : ''}`} />
              <span className="hidden sm:inline">{isFavorited ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleSaveToTrip}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                isSavedToTrip
                  ? 'bg-primary/15 border-primary text-primary'
                  : 'border-border bg-surface-2 text-text hover:border-primary/50'
              }`}
              title={activeTripTitle ? `Save to ${activeTripTitle}` : 'Save to current trip'}
            >
              {isSavedToTrip ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {isSavedToTrip ? 'In Trip Shortlist' : 'Add to Trip'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close detail view"
              className="w-9 h-9 rounded-xl border border-border bg-surface-2 hover:bg-border/50 text-text flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-6 space-y-6">
          {/* Multi-photo Gallery */}
          <div className="space-y-2.5">
            <div className="relative h-60 sm:h-80 w-full rounded-2xl overflow-hidden bg-surface-2 border border-border">
              {activePhoto ? (
                <>
                  <img
                    src={activePhoto.url}
                    alt={`${entity.name} photo ${activePhotoIdx + 1}`}
                    className="w-full h-full object-cover"
                    onError={() =>
                      setBrokenUrls((prev) => ({ ...prev, [activePhoto.url]: true }))
                    }
                  />
                  {visiblePhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIdx((prev) =>
                            prev === 0 ? visiblePhotos.length - 1 : prev - 1
                          )
                        }
                        aria-label="Previous photo"
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIdx((prev) => (prev + 1) % visiblePhotos.length)
                        }
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/65 text-white text-xs font-semibold">
                        {activePhotoIdx + 1} / {visiblePhotos.length}
                      </span>
                    </>
                  )}
                  {activePhoto.attributionText && (
                    <a
                      href={activePhoto.sourcePageUrl || activePhoto.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute bottom-2.5 right-2.5 max-w-[85%] truncate px-2.5 py-1 rounded-lg bg-black/70 hover:bg-black/85 text-white text-[10px] font-medium flex items-center gap-1"
                    >
                      <Camera className="w-3 h-3 shrink-0" />
                      <span className="truncate">{activePhoto.attributionText}</span>
                    </a>
                  )}
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 bg-gradient-to-br from-surface-2 to-bg space-y-2">
                  {loadingDetails ? (
                    <>
                      <Loader2 className="w-7 h-7 text-primary animate-spin" />
                      <p className="text-xs text-text-secondary">Checking Wikimedia Commons for licensed photos...</p>
                    </>
                  ) : (
                    <>
                      {kind === 'hotel' ? (
                        <BedDouble className="w-10 h-10 text-[#46A9E8]/70" />
                      ) : (
                        <Utensils className="w-10 h-10 text-[#FF914D]/70" />
                      )}
                      <p className="text-sm font-semibold text-text">
                        No verified licensed photo available for {entity.name}
                      </p>
                      <p className="text-xs text-text-secondary max-w-md">
                        Yatrio avoids displaying unrelated stock pictures. Open partner links or OpenStreetMap details below to inspect photos.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>

            {visiblePhotos.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {visiblePhotos.map((p, idx) => (
                  <button
                    key={p.url}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`relative h-14 w-20 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                      idx === activePhotoIdx
                        ? 'border-primary ring-2 ring-primary/30'
                        : 'border-border opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={p.thumbnailUrl || p.url}
                      alt={`${entity.name} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Core Summary & Pricing / Dietary Block */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary" size="sm" className="capitalize">
                  {kind === 'hotel'
                    ? hotel?.propertyType || hotel?.category || 'hotel'
                    : food?.category?.replace('_', ' ') || 'restaurant'}
                </Badge>
                <Badge variant="accent" size="sm">
                  {kind === 'hotel'
                    ? hotel?.provenanceLabel || 'OpenStreetMap Property'
                    : food?.sourceLabel || 'OpenStreetMap Place'}
                </Badge>
                {kind === 'hotel' && hotel?.stars && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFC857]/20 text-text text-xs font-bold">
                    <Star className="w-3.5 h-3.5 fill-[#FFC857] text-[#FFC857]" />
                    <span>{hotel.stars}-Star Classification</span>
                  </span>
                )}
                {entity.rating && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success/15 text-success text-xs font-bold">
                    <Star className="w-3.5 h-3.5 fill-success" />
                    <span>
                      {entity.rating}
                      {entity.reviewCount ? ` (${entity.reviewCount} verified reviews)` : ' (Verified)'}
                    </span>
                  </span>
                )}
              </div>

              <h3 className="text-2xl font-display font-bold text-text leading-tight">
                {entity.name}
              </h3>

              <p className="text-sm text-text-secondary flex items-start gap-2">
                <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>
                  {entity.address}
                  {(kind === 'hotel' ? hotel?.distanceKmFromCenter : food?.distanceKm) !== undefined && (
                    <span className="ml-2 font-semibold text-primary">
                      (Approx. {kind === 'hotel' ? hotel?.distanceKmFromCenter : food?.distanceKm} km from search anchor)
                    </span>
                  )}
                </span>
              </p>

              <div className="p-4 rounded-2xl bg-surface-2/80 border border-border space-y-2">
                <p className="text-sm text-text leading-relaxed">
                  {wikiSummary || entity.description || `Mapped property in ${entity.city || destination}.`}
                </p>
                {wikiUrl && (
                  <a
                    href={wikiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                  >
                    <span>Read full Wikipedia overview</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {/* HOTEL FACILITIES + OPERATIONAL SPECS */}
              {kind === 'hotel' && hotel && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-bg border border-border">
                      <span className="text-text-muted font-semibold block mb-0.5">Check-in / Check-out</span>
                      <span className="font-bold text-text">
                        {hotel.checkInTime || hotel.checkOutTime
                          ? `${hotel.checkInTime ? `In: ${hotel.checkInTime}` : 'Check-in: verify partner'} • ${
                              hotel.checkOutTime ? `Out: ${hotel.checkOutTime}` : 'Check-out: verify partner'
                            }`
                          : 'Not provided by OpenStreetMap — verify with partner'}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-bg border border-border">
                      <span className="text-text-muted font-semibold block mb-0.5">Rooms & Capacity</span>
                      <span className="font-bold text-text">
                        {hotel.roomInfo || (hotel.guestCapacity ? `${hotel.guestCapacity} beds capacity` : 'Room inventory checked via booking partner')}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-2">
                      Facilities & Amenities
                    </h4>
                    {hotel.amenities && hotel.amenities.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {hotel.amenities.map((a) => (
                          <span
                            key={a}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-primary/10 text-primary text-xs font-semibold border border-primary/20"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{a}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-text-secondary">
                        Specific facility tags are unavailable in map metadata — verify amenities via partner link.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* FOOD CUISINES, DIETARY & HOURS */}
              {kind === 'food' && food && (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-2">
                      Cuisines & Food Category
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {food.cuisines.map((c) => (
                        <span
                          key={c}
                          className="px-2.5 py-1 rounded-xl bg-[#FF914D]/15 text-[#d96722] dark:text-[#FF914D] text-xs font-bold border border-[#FF914D]/25"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-bg border border-border space-y-1">
                      <span className="text-text-muted font-semibold flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                        <span>Dietary Verification</span>
                      </span>
                      <span className="font-bold text-text block">{food.dietary.label}</span>
                    </div>

                    <div className="p-3 rounded-xl bg-bg border border-border space-y-1">
                      <span className="text-text-muted font-semibold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-primary" />
                        <span>Opening Hours</span>
                      </span>
                      <span className="font-bold text-text block">
                        {food.openingHours || 'Opening hours not verified — confirm locally'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-surface-2/70 border border-border text-xs text-text-secondary">
                    {food.menuUrl ? (
                      <a
                        href={food.menuUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>View Listed Menu Link</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span>
                        Menu items, online ordering, and table reservations are unavailable via free open data — check the official site or visit directly.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Contact Info when genuinely verified */}
              {(entity.phone || hotel?.directWebsite || food?.website) && (
                <div className="flex flex-wrap gap-3 text-xs pt-1">
                  {entity.phone && (
                    <a
                      href={`tel:${entity.phone}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-2 border border-border text-text font-semibold hover:border-primary"
                    >
                      <Phone className="w-3.5 h-3.5 text-primary" />
                      <span>{entity.phone}</span>
                    </a>
                  )}
                  {(hotel?.directWebsite || food?.website) && (
                    <a
                      href={hotel?.directWebsite || food?.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-2 border border-border text-primary font-semibold hover:border-primary"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Official Website</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Right Action & Pricing Panel */}
            <div className="space-y-4">
              {kind === 'hotel' && hotel && (
                <div className="p-4 rounded-2xl bg-gradient-to-br from-[#FFF9F0] to-[#F5F8F5] dark:from-surface-2 dark:to-surface border border-border space-y-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary block">
                      Estimated Stay Cost
                    </span>
                    {hotel.estimatedNightlyRate ? (
                      <>
                        <div className="flex items-baseline gap-1 mt-1">
                          <span className="text-2xl font-display font-bold text-text">
                            {hotel.estimatedNightlyRate.symbol || '₹'}
                            {hotel.estimatedNightlyRate.amount.toLocaleString()}
                          </span>
                          <span className="text-xs text-text-secondary">/ night (estimate)</span>
                        </div>
                        {hotel.estimatedNightlyRate.totalStayAmount && (
                          <p className="text-xs font-bold text-primary mt-1">
                            Total Est.: {hotel.estimatedNightlyRate.symbol || '₹'}
                            {hotel.estimatedNightlyRate.totalStayAmount.toLocaleString()} ({hotel.estimatedNightlyRate.nights || 1} night
                            {(hotel.estimatedNightlyRate.nights || 1) > 1 ? 's' : ''}, {hotel.estimatedNightlyRate.rooms || rooms} room
                            {(hotel.estimatedNightlyRate.rooms || rooms) > 1 ? 's' : ''})
                          </p>
                        )}
                        <p className="text-[11px] text-text-secondary mt-1.5 leading-snug">
                          {hotel.estimatedNightlyRate.basis}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-text-secondary mt-1">
                        Rate unavailable — check comparison partner below.
                      </p>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl bg-surface border border-border text-[11px] text-text-secondary flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 text-[#FF914D] shrink-0 mt-0.5" />
                    <span>
                      Availability & exact room pricing must be confirmed directly with Booking.com or Google Hotels.
                    </span>
                  </div>

                  <div className="space-y-2 pt-1">
                    <a
                      href={bookingComUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 rounded-xl bg-[#003580] hover:bg-[#002863] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                    >
                      <span>Compare Booking.com</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={googleHotelsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 rounded-xl bg-surface border border-border hover:bg-surface-2 text-text font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>Compare Google Hotels</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {kind === 'food' && food && (
                <div className="p-4 rounded-2xl bg-gradient-to-br from-[#FFF9F0] to-[#F5F8F5] dark:from-surface-2 dark:to-surface border border-border space-y-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary block">
                      Estimated Dining Cost
                    </span>
                    {food.estimatedMealCost ? (
                      <>
                        <div className="flex items-baseline gap-1.5 mt-1">
                          <span className="text-2xl font-display font-bold text-text">
                            ~{food.estimatedMealCost.symbol}
                            {food.estimatedMealCost.amount.toLocaleString()}
                          </span>
                          <span className="text-xs text-text-secondary">/ person (est.)</span>
                        </div>
                        <p className="text-[11px] text-text-secondary mt-1">
                          {food.estimatedMealCost.label}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm font-semibold text-text mt-1">
                        Price range unverified — check menu at venue
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 pt-1">
                    <a
                      href={osmDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#FF914D] to-[#F47769] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Open OSM Directions</span>
                    </a>
                    <a
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 rounded-xl bg-surface border border-border hover:bg-surface-2 text-text font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      <span>View on Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              {/* Save to Trip Card */}
              <div className="p-4 rounded-2xl bg-surface-2 border border-border space-y-2">
                <span className="text-xs font-bold text-text block">
                  {activeTripTitle ? `Trip: ${activeTripTitle}` : 'Save for Your Journey'}
                </span>
                <Button
                  type="button"
                  variant={isSavedToTrip ? 'primary' : 'outline'}
                  size="sm"
                  className="w-full"
                  onClick={onToggleSaveToTrip}
                >
                  {isSavedToTrip ? 'Saved in Active Trip ✓' : `Save ${kind === 'hotel' ? 'Stay' : 'Food Spot'} to Trip`}
                </Button>
                <div className="flex items-center justify-between pt-1">
                  <a
                    href={osmDirectionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Directions</span>
                  </a>
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-text-secondary hover:text-text inline-flex items-center gap-1"
                  >
                    <span>Map Pin</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Location Map & Nearby Attractions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-border">
            <div className="space-y-2">
              <h4 className="text-sm font-display font-bold text-text flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary" />
                <span>Exact Location & Surroundings</span>
              </h4>
              <LeafletMap
                center={[entity.coordinates.lat, entity.coordinates.lng]}
                zoom={14}
                markers={mapMarkers}
                className="h-64 w-full rounded-2xl"
              />
            </div>

            <div className="space-y-2.5">
              <h4 className="text-sm font-display font-bold text-text flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#20B8A5]" />
                <span>Nearby Attractions</span>
              </h4>
              {loadingDetails && nearbyAttractions.length === 0 ? (
                <div className="p-6 rounded-2xl bg-surface-2 border border-border text-center text-xs text-text-secondary">
                  Checking nearby landmarks...
                </div>
              ) : nearbyAttractions.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {nearbyAttractions.map((attr) => (
                    <div
                      key={attr.id}
                      className="p-3 rounded-xl bg-surface-2 border border-border flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-text truncate">{attr.name}</p>
                        <p className="text-[11px] text-text-secondary truncate">{attr.address}</p>
                      </div>
                      {attr.distanceKm !== undefined && (
                        <span className="text-[11px] font-bold text-primary shrink-0 bg-primary/10 px-2 py-0.5 rounded-lg">
                          {attr.distanceKm} km
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-surface-2 border border-border text-center text-xs text-text-secondary">
                  Open Explore tab for broader regional attractions around {destination}.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
