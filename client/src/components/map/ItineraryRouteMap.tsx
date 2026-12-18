import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ZoomIn,
  ZoomOut,
  LocateFixed,
  Crosshair,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  Layers,
  X,
  ExternalLink,
  Navigation,
  Plus,
  Check,
  Sparkles,
  BookOpen,
  Globe,
  Clock,
  ShieldCheck,
  MapPin,
  BedDouble,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.js';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  hasUsableCoordinates,
  mapTransitLabelToGoogleMode,
} from '../../lib/googleMaps.js';
import { LeafletMap } from './LeafletMap.js';
import type { YatrioMapProps } from './YatrioInteractiveMap.js';
import {
  DayRouteSegment,
  inferMapCategoryBucket,
  MAP_CATEGORY_FILTERS,
  MapCategoryFilter,
  MapMarkerItem,
} from './mapMarkers.js';
import {
  buildGoogleMapsScriptUrl,
  buildSvgMarkerDataUri,
  DARK_GMAPS_STYLE,
  getGoogleMapsApiKey,
  LIGHT_GMAPS_STYLE,
  shouldUseGoogleMaps,
} from './googleMapsHelpers.js';

declare global {
  interface Window {
    google?: any;
    gm_authFailure?: () => void;
    __yatrioGoogleAuthFailed?: boolean;
  }
}

let googleMapsLoaderPromise: Promise<any> | null = null;
const authFailureListeners = new Set<() => void>();

function loadGoogleMapsJs(apiKey: string): Promise<any> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.__yatrioGoogleAuthFailed) {
    return Promise.reject(new Error('Google Maps auth failed'));
  }
  if (window.google?.maps?.Map) {
    return Promise.resolve(window.google);
  }
  if (googleMapsLoaderPromise) {
    return googleMapsLoaderPromise;
  }

  googleMapsLoaderPromise = new Promise((resolve, reject) => {
    const prevAuth = window.gm_authFailure;
    window.gm_authFailure = () => {
      window.__yatrioGoogleAuthFailed = true;
      prevAuth?.();
      authFailureListeners.forEach((cb) => cb());
      googleMapsLoaderPromise = null;
      reject(new Error('Google Maps authorization failed'));
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-yatrio-gmaps="true"]');
    if (existing) {
      const checkTimer = setInterval(() => {
        if (window.google?.maps?.Map) {
          clearInterval(checkTimer);
          resolve(window.google);
        } else if (window.__yatrioGoogleAuthFailed) {
          clearInterval(checkTimer);
          reject(new Error('Google Maps auth failed'));
        }
      }, 100);
      return;
    }

    const script = document.createElement('script');
    script.src = buildGoogleMapsScriptUrl(apiKey);
    script.async = true;
    script.defer = true;
    script.dataset.yatrioGmaps = 'true';

    const timeout = window.setTimeout(() => {
      googleMapsLoaderPromise = null;
      reject(new Error('Google Maps JS load timed out'));
    }, 8000);

    script.onload = () => {
      window.clearTimeout(timeout);
      if (window.google?.maps?.Map && !window.__yatrioGoogleAuthFailed) {
        resolve(window.google);
      } else {
        googleMapsLoaderPromise = null;
        reject(new Error('Google Maps object unavailable after load'));
      }
    };

    script.onerror = () => {
      window.clearTimeout(timeout);
      googleMapsLoaderPromise = null;
      reject(new Error('Google Maps JS failed to load'));
    };

    document.head.appendChild(script);
  });

  return googleMapsLoaderPromise;
}

export const ItineraryRouteMap: React.FC<YatrioMapProps> = (props) => {
  const {
    center,
    zoom = 13,
    markers = [],
    polylineRoute = false,
    customRouteGeometry,
    dayRoutes,
    fitKey,
    className = 'h-[360px] sm:h-[430px] w-full rounded-2xl',
    selectedMarkerId,
    hoveredMarkerId,
    showFilterBar = true,
    showHotelsAndFood = true,
    onToggleHotelsAndFood,
    routeDistanceKm,
    routeDurationMinutes,
    routeTravelMode,
    onMarkerClick,
    onMarkerHover,
    onOpenDetails,
    onAddToTrip,
    addedSpotNames = [],
  } = props;

  const { resolvedTheme } = useTheme();
  const apiKey = getGoogleMapsApiKey();
  const [googleFailed, setGoogleFailed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(window.__yatrioGoogleAuthFailed) : false
  );
  const [gmapsReady, setGmapsReady] = useState<boolean>(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerOverlaysRef = useRef<any[]>([]);
  const polylineOverlaysRef = useRef<any[]>([]);
  const userLocMarkerRef = useRef<any>(null);
  const lastFitSigRef = useRef<string>('');
  const lastCenteredIdRef = useRef<string | null>(null);

  const [mapStyleMode, setMapStyleMode] = useState<'light' | 'dark' | 'satellite'>(() =>
    resolvedTheme === 'dark' ? 'dark' : 'light'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<MapCategoryFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'scheduled'>('all');
  const [localShowStayFood, setLocalShowStayFood] = useState(showHotelsAndFood);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [previewMarker, setPreviewMarker] = useState<MapMarkerItem | null>(null);

  const useGoogle = shouldUseGoogleMaps(apiKey, googleFailed);

  useEffect(() => {
    setLocalShowStayFood(showHotelsAndFood);
  }, [showHotelsAndFood]);

  useEffect(() => {
    setMapStyleMode((prev) => (prev === 'satellite' ? prev : resolvedTheme === 'dark' ? 'dark' : 'light'));
  }, [resolvedTheme]);

  useEffect(() => {
    const onAuthFail = () => setGoogleFailed(true);
    authFailureListeners.add(onAuthFail);
    return () => {
      authFailureListeners.delete(onAuthFail);
    };
  }, []);

  const validMarkers = useMemo(
    () => markers.filter((m) => hasUsableCoordinates(m.lat, m.lng)),
    [markers]
  );

  const hasScheduledAndUnscheduled = useMemo(
    () =>
      validMarkers.some((m) => m.markerKind === 'scheduled' || m.markerKind === 'user_added') &&
      validMarkers.some((m) => m.markerKind !== 'scheduled' && m.markerKind !== 'user_added'),
    [validMarkers]
  );

  const filteredMarkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return validMarkers.filter((m) => {
      if (scopeFilter === 'scheduled' && m.markerKind !== 'scheduled' && m.markerKind !== 'user_added') {
        return false;
      }
      const isStayFood = m.markerKind === 'hotel' || m.markerKind === 'restaurant' || m.markerKind === 'cafe';
      if (!localShowStayFood && isStayFood) return false;
      if (activeCategory !== 'all' && inferMapCategoryBucket(m) !== activeCategory) return false;
      if (q) {
        const hay = `${m.title} ${m.category || ''} ${m.address || ''} ${m.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [validMarkers, scopeFilter, localShowStayFood, activeCategory, searchQuery]);

  const activeCategoryBuckets = useMemo(() => {
    const present = new Set<MapCategoryFilter>(['all']);
    validMarkers.forEach((m) => present.add(inferMapCategoryBucket(m)));
    return MAP_CATEGORY_FILTERS.filter((c) => present.has(c.id));
  }, [validMarkers]);

  // Initialize ONE reusable Google Maps instance (no extra Dynamic Maps billable loads on filter/day switches)
  useEffect(() => {
    if (!useGoogle || !mapContainerRef.current || mapInstanceRef.current) return;
    let cancelled = false;

    loadGoogleMapsJs(apiKey)
      .then((g) => {
        if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;
        const safeLat = hasUsableCoordinates(center[0], center[1]) ? center[0] : 22.5937;
        const safeLng = hasUsableCoordinates(center[0], center[1]) ? center[1] : 78.9629;

        const map = new g.maps.Map(mapContainerRef.current, {
          center: { lat: safeLat, lng: safeLng },
          zoom,
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: 'cooperative',
          mapTypeId: mapStyleMode === 'satellite' ? 'hybrid' : 'roadmap',
          styles: mapStyleMode === 'dark' ? DARK_GMAPS_STYLE : LIGHT_GMAPS_STYLE,
        });

        mapInstanceRef.current = map;
        setGmapsReady(true);
      })
      .catch(() => {
        if (!cancelled) setGoogleFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [useGoogle, apiKey]);

  // Clean up map overlays on unmount
  useEffect(() => {
    return () => {
      markerOverlaysRef.current.forEach((m) => m.setMap?.(null));
      polylineOverlaysRef.current.forEach((p) => p.setMap?.(null));
      userLocMarkerRef.current?.setMap?.(null);
      markerOverlaysRef.current = [];
      polylineOverlaysRef.current = [];
      mapInstanceRef.current = null;
    };
  }, []);

  // Update map style cleanly without re-creating Map instance
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !gmapsReady) return;
    map.setOptions({
      mapTypeId: mapStyleMode === 'satellite' ? 'hybrid' : 'roadmap',
      styles: mapStyleMode === 'satellite' ? null : mapStyleMode === 'dark' ? DARK_GMAPS_STYLE : LIGHT_GMAPS_STYLE,
    });
  }, [mapStyleMode, gmapsReady]);

  // Fit bounds helper for active day's attractions
  const fitMapToStops = useCallback(
    (force = false) => {
      const map = mapInstanceRef.current;
      const g = window.google;
      if (!map || !g?.maps || !gmapsReady) return;

      const primaryStops = validMarkers.filter((m) => m.markerKind !== 'unscheduled' && !m.isSecondaryLayer);
      const targetStops = primaryStops.length > 0 ? primaryStops : validMarkers;
      const segs =
        dayRoutes && dayRoutes.length > 0
          ? dayRoutes
          : customRouteGeometry && customRouteGeometry.length > 1
          ? [{ path: customRouteGeometry }]
          : [];

      const pts: Array<{ lat: number; lng: number }> = [];
      segs.forEach((s) => s.path.forEach(([lat, lng]) => pts.push({ lat, lng })));
      targetStops.forEach((m) => pts.push({ lat: m.lat, lng: m.lng }));

      if (pts.length === 0) return;
      const computedSig = fitKey || targetStops.map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join('|');
      if (!force && lastFitSigRef.current === computedSig) return;
      lastFitSigRef.current = computedSig;

      if (pts.length === 1) {
        map.panTo(pts[0]);
        map.setZoom(14);
        return;
      }

      const bounds = new g.maps.LatLngBounds();
      pts.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, { top: 64, right: 44, bottom: 56, left: 44 });
      g.maps.event.addListenerOnce(map, 'idle', () => {
        if (map.getZoom() > 15) map.setZoom(15);
      });
    },
    [validMarkers, dayRoutes, customRouteGeometry, fitKey, gmapsReady]
  );

  // Sync numbered Google markers + multi-day colored polylines + auto-fit bounds
  useEffect(() => {
    const map = mapInstanceRef.current;
    const g = window.google;
    if (!map || !g?.maps || !gmapsReady) return;

    markerOverlaysRef.current.forEach((mk) => mk.setMap(null));
    markerOverlaysRef.current = [];
    polylineOverlaysRef.current.forEach((pl) => pl.setMap(null));
    polylineOverlaysRef.current = [];

    filteredMarkers.forEach((item) => {
      const isSelected = selectedMarkerId === item.id || previewMarker?.id === item.id;
      const isHovered = hoveredMarkerId === item.id;
      const pin = buildSvgMarkerDataUri(item, { isSelected, isHovered });

      const marker = new g.maps.Marker({
        map,
        position: { lat: item.lat, lng: item.lng },
        title: item.title,
        zIndex: isSelected ? 999 : isHovered ? 888 : typeof item.orderNumber === 'number' ? 300 - item.orderNumber : 100,
        icon: {
          url: pin.url,
          scaledSize: new g.maps.Size(pin.width, pin.height),
          anchor: new g.maps.Point(pin.anchorX, pin.anchorY),
        },
      });

      marker.addListener('click', () => {
        setPreviewMarker(item);
        onMarkerClick?.(item);
      });
      marker.addListener('mouseover', () => onMarkerHover?.(item.id));
      marker.addListener('mouseout', () => onMarkerHover?.(null));

      markerOverlaysRef.current.push(marker);
    });

    if (polylineRoute) {
      const segments: DayRouteSegment[] =
        dayRoutes && dayRoutes.length > 0
          ? dayRoutes
          : (() => {
              const stops = validMarkers.filter(
                (m) =>
                  (m.markerKind === 'scheduled' || m.markerKind === 'user_added' || typeof m.orderNumber === 'number') &&
                  !m.isSecondaryLayer
              );
              const pts: Array<[number, number]> =
                customRouteGeometry && customRouteGeometry.length > 1
                  ? customRouteGeometry
                  : stops.map((s) => [s.lat, s.lng]);
              if (pts.length <= 1) return [];
              return [
                {
                  dayNumber: 1,
                  label: 'Day Route',
                  color: '#E85D22',
                  path: pts,
                  isRoadGeometry: Boolean(customRouteGeometry && customRouteGeometry.length > 1),
                },
              ];
            })();

      segments.forEach((seg, segIdx) => {
        if (seg.path.length <= 1) return;
        const path = seg.path.map(([lat, lng]) => ({ lat, lng }));
        const arrowSymbol = {
          path: g.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 2.6,
          strokeColor: '#FFFFFF',
          fillColor: seg.color,
          fillOpacity: 1,
        };
        const dashSymbol = {
          path: 'M 0,-1 0,1',
          strokeOpacity: 0.9,
          scale: 3,
          strokeColor: seg.color,
        };

        const poly = new g.maps.Polyline({
          map,
          path,
          geodesic: true,
          strokeColor: seg.color,
          strokeOpacity: seg.isRoadGeometry ? 0.9 : 0,
          strokeWeight: seg.isRoadGeometry ? 4.5 : 3.5,
          zIndex: 50 + segIdx,
          icons: seg.isRoadGeometry
            ? [{ icon: arrowSymbol, offset: '50%', repeat: '90px' }]
            : [{ icon: dashSymbol, offset: '0', repeat: '14px' }],
        });
        polylineOverlaysRef.current.push(poly);
      });
    }

    fitMapToStops(false);
  }, [
    gmapsReady,
    filteredMarkers,
    validMarkers,
    polylineRoute,
    dayRoutes,
    customRouteGeometry,
    selectedMarkerId,
    hoveredMarkerId,
    previewMarker?.id,
    onMarkerClick,
    onMarkerHover,
    fitMapToStops,
  ]);

  // Focus map when external selectedMarkerId changes (e.g. clicking Focus on Map in DayTimeline)
  useEffect(() => {
    if (!selectedMarkerId) {
      lastCenteredIdRef.current = null;
      return;
    }
    const match = validMarkers.find((m) => m.id === selectedMarkerId);
    if (match) {
      setPreviewMarker(match);
      const map = mapInstanceRef.current;
      if (map && gmapsReady && lastCenteredIdRef.current !== selectedMarkerId) {
        lastCenteredIdRef.current = selectedMarkerId;
        map.panTo({ lat: match.lat, lng: match.lng });
        if (map.getZoom() < 14) map.setZoom(14);
      }
    }
  }, [selectedMarkerId, validMarkers, gmapsReady]);

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Location is not supported by your browser.');
      return;
    }
    setGeoMessage('Locating you...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoMessage(null);
        const map = mapInstanceRef.current;
        const g = window.google;
        if (!map || !g?.maps) return;
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!userLocMarkerRef.current) {
          userLocMarkerRef.current = new g.maps.Marker({
            map,
            position: point,
            title: 'Your Current Location',
            icon: {
              path: g.maps.SymbolPath.CIRCLE,
              scale: 7,
              fillColor: '#2563EB',
              fillOpacity: 1,
              strokeColor: '#FFFFFF',
              strokeWeight: 2.5,
            },
          });
        } else {
          userLocMarkerRef.current.setPosition(point);
        }
        map.panTo(point);
        map.setZoom(14);
      },
      () => {
        setGeoMessage('Location permission denied. Showing trip route.');
        setTimeout(() => setGeoMessage(null), 3500);
      },
      { timeout: 6000 }
    );
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && wrapperRef.current?.requestFullscreen) {
        await wrapperRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        setIsFullscreen((p) => !p);
      }
    } catch {
      setIsFullscreen((p) => !p);
    }
  };

  // Automatic fallback to existing Leaflet/Vector map if Google Maps key missing or failed
  if (!useGoogle) {
    return (
      <div className="relative space-y-1.5">
        <LeafletMap {...props} />
        <p className="text-[11px] text-text-muted flex items-center justify-between px-1">
          <span>
            {apiKey
              ? 'Google Maps unavailable — interactive fallback map active.'
              : 'Interactive fallback map active (set VITE_GOOGLE_MAPS_API_KEY to enable Google Maps view).'}
          </span>
        </p>
      </div>
    );
  }

  const previewCleanTitle = previewMarker
    ? previewMarker.title.replace(/\s*\(Available\)/i, '').trim()
    : '';
  const previewSearchUrl = previewMarker
    ? previewMarker.googleMapsUrl ||
      buildGoogleMapsSearchUrl({
        name: previewCleanTitle,
        address: previewMarker.address,
        city: previewMarker.city,
        state: previewMarker.state,
        country: previewMarker.country,
        lat: previewMarker.lat,
        lng: previewMarker.lng,
      })
    : null;
  const previewDirectionsUrl = previewMarker
    ? previewMarker.googleDirectionsUrl ||
      buildGoogleMapsDirectionsUrl({
        name: previewCleanTitle,
        address: previewMarker.address,
        city: previewMarker.city,
        state: previewMarker.state,
        country: previewMarker.country,
        lat: previewMarker.lat,
        lng: previewMarker.lng,
        travelMode: mapTransitLabelToGoogleMode(routeTravelMode),
      })
    : null;
  const isAddedToTrip = Boolean(
    previewMarker &&
      addedSpotNames.some(
        (n) => n.toLowerCase().trim() === previewCleanTitle.toLowerCase().trim()
      )
  );

  return (
    <div
      ref={wrapperRef}
      className={`relative overflow-hidden border border-border shadow-2 bg-surface ${
        isFullscreen ? 'fixed inset-0 z-50 w-screen h-screen rounded-none' : className
      }`}
    >
      {/* Google Maps JS Canvas */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {!gmapsReady && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-2/80 text-xs text-text-secondary gap-2">
          <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span>Loading Google Map...</span>
        </div>
      )}

      {/* Top-Left Search & Category Chips */}
      {showFilterBar && (
        <div className="absolute top-3 left-3 right-14 z-10 flex flex-col gap-2 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
            {validMarkers.length >= 2 && (
              <div className="relative w-44 sm:w-52">
                <Search className="w-3.5 h-3.5 text-primary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search map spots..."
                  className="w-full pl-8 pr-6 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-1 text-xs text-text placeholder:text-text-3 focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear map search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-3 hover:text-text"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {hasScheduledAndUnscheduled && (
              <div className="inline-flex rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-1 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setScopeFilter('all')}
                  className={`px-2 py-1 rounded-lg transition-colors ${
                    scopeFilter === 'all' ? 'bg-primary text-white' : 'text-text-secondary hover:text-text'
                  }`}
                >
                  All ({validMarkers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('scheduled')}
                  className={`px-2 py-1 rounded-lg transition-colors ${
                    scopeFilter === 'scheduled' ? 'bg-primary text-white' : 'text-text-secondary hover:text-text'
                  }`}
                >
                  Stops Only
                </button>
              </div>
            )}

            {onToggleHotelsAndFood && (
              <button
                type="button"
                onClick={() => {
                  const next = !localShowStayFood;
                  setLocalShowStayFood(next);
                  onToggleHotelsAndFood(next);
                }}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shadow-1 backdrop-blur-md transition-colors ${
                  localShowStayFood
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-surface/95 text-text-secondary border-border hover:text-text'
                }`}
              >
                <BedDouble className="w-3.5 h-3.5" />
                <span>Stays &amp; Food</span>
              </button>
            )}
          </div>

          {activeCategoryBuckets.length > 2 && (
            <div className="flex flex-wrap items-center gap-1 pointer-events-auto">
              {activeCategoryBuckets.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shadow-1 transition-colors ${
                    activeCategory === cat.id
                      ? 'bg-[#E85D22] text-white border-[#E85D22]'
                      : 'bg-surface/95 text-text-secondary border-border hover:text-text'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Right Floating Map Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            const map = mapInstanceRef.current;
            if (map) map.setZoom((map.getZoom() || zoom) + 1);
          }}
          aria-label="Zoom in"
          title="Zoom in"
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            const map = mapInstanceRef.current;
            if (map) map.setZoom(Math.max(2, (map.getZoom() || zoom) - 1));
          }}
          aria-label="Zoom out"
          title="Zoom out"
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => fitMapToStops(true)}
          aria-label="Fit route"
          title="Fit day attractions"
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          <Crosshair className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleGeolocate}
          aria-label="My current location"
          title="Locate me"
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-[#2563EB] transition-colors"
        >
          <LocateFixed className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() =>
            setMapStyleMode((prev) =>
              prev === 'light' ? 'satellite' : prev === 'satellite' ? 'dark' : 'light'
            )
          }
          aria-label="Cycle map style"
          title="Map / Satellite / Dark"
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          {mapStyleMode === 'satellite' ? (
            <Layers className="w-4 h-4 text-[#0D7658]" />
          ) : mapStyleMode === 'dark' ? (
            <Moon className="w-4 h-4 text-[#FBBF24]" />
          ) : (
            <Sun className="w-4 h-4" />
          )}
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label="Toggle fullscreen map"
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {geoMessage && (
        <div className="absolute bottom-12 left-3 z-20 px-3 py-1.5 rounded-xl bg-[#0E3B2F]/90 text-white text-xs font-medium shadow-2">
          {geoMessage}
        </div>
      )}

      {/* Multi-Day Color Route Legend */}
      {dayRoutes && dayRoutes.length > 1 && !previewMarker && (
        <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-[10px] font-bold">
          {dayRoutes.map((seg) => (
            <span key={seg.dayNumber} className="inline-flex items-center gap-1 text-text">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span>Day {seg.dayNumber}</span>
            </span>
          ))}
        </div>
      )}

      {/* Route Distance & Mode Badge */}
      {polylineRoute && (routeDistanceKm !== undefined || customRouteGeometry) && !previewMarker && (
        <div className="hidden sm:flex items-center gap-2 absolute bottom-3 right-3 z-10 px-3 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-[11px] font-semibold text-text">
          <Navigation className="w-3.5 h-3.5 text-[#E85D22]" />
          {routeDistanceKm !== undefined && <span className="font-mono font-bold">{routeDistanceKm} km</span>}
          {routeDurationMinutes !== undefined && (
            <span className="text-text-secondary">~{routeDurationMinutes} min</span>
          )}
          <span className="px-1.5 py-0.5 rounded bg-surface-2 text-[10px] text-text-3">
            {customRouteGeometry && customRouteGeometry.length > 1 ? 'Road Route' : 'Estimated Path'}
          </span>
        </div>
      )}

      {/* Interactive Clicked Marker Card: Name, Photo & Short Description + Actions */}
      {previewMarker && (
        <div className="absolute z-20 bottom-3 left-3 right-3 sm:right-auto sm:w-80 rounded-2xl bg-surface border border-border shadow-3 p-3.5 space-y-2.5">
          <div className="flex items-start gap-3">
            {previewMarker.image ? (
              <img
                src={previewMarker.image}
                alt={previewCleanTitle}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-border"
              />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-surface-2 flex items-center justify-center shrink-0 border border-border text-primary">
                <MapPin className="w-6 h-6" />
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-display font-bold text-sm text-text leading-snug line-clamp-2">
                  {previewCleanTitle}
                </h4>
                <button
                  type="button"
                  onClick={() => setPreviewMarker(null)}
                  aria-label="Close place preview"
                  className="p-1 rounded-lg hover:bg-surface-2 text-text-3 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {previewMarker.dayNumber !== undefined && previewMarker.orderNumber !== undefined && (
                  <span
                    className="px-2 py-0.5 rounded-md text-white text-[10px] font-bold"
                    style={{ backgroundColor: previewMarker.dayColor || '#0D7658' }}
                  >
                    Day {previewMarker.dayNumber} · #{previewMarker.orderNumber}
                  </span>
                )}
                {previewMarker.category && (
                  <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-bold capitalize">
                    {previewMarker.category.replace(/_/g, ' ')}
                  </span>
                )}
                {previewMarker.verificationStatus && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-surface-2 text-text-2 text-[10px] font-semibold capitalize">
                    <ShieldCheck className="w-3 h-3 text-[#0F8E63]" />
                    {previewMarker.verificationStatus.replace('_', ' ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(previewMarker.description || previewMarker.whyVisit) && (
            <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
              {previewMarker.description || previewMarker.whyVisit}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-3">
            {previewMarker.visitDuration && (
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-primary" />
                {previewMarker.visitDuration}
              </span>
            )}
            {previewMarker.wikipediaUrl && (
              <a
                href={previewMarker.wikipediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                <BookOpen className="w-3 h-3" />
                Wikipedia
              </a>
            )}
            {previewMarker.officialWebsite && (
              <a
                href={previewMarker.officialWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#2594DC] hover:underline"
              >
                <Globe className="w-3 h-3" />
                Official Site
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border-subtle">
            {previewSearchUrl && (
              <a
                href={previewSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-surface-2 hover:bg-surface-3 text-text text-[11px] font-bold inline-flex items-center gap-1 border border-border transition-colors"
              >
                <ExternalLink className="w-3 h-3 text-primary" />
                <span>Google Maps</span>
              </a>
            )}
            {previewDirectionsUrl && (
              <a
                href={previewDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-[#2594DC]/15 hover:bg-[#2594DC]/20 text-[#1D4ED8] dark:text-[#60BAF5] text-[11px] font-bold inline-flex items-center gap-1 border border-[#2594DC]/30 transition-colors"
              >
                <Navigation className="w-3 h-3" />
                <span>Directions</span>
              </a>
            )}
            {onOpenDetails && (
              <button
                type="button"
                onClick={() => onOpenDetails(previewMarker)}
                className="px-2.5 py-1.5 rounded-xl bg-primary text-white hover:bg-primary-hover text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
              >
                <Sparkles className="w-3 h-3 text-[#FBBF24]" />
                <span>Details</span>
              </button>
            )}
            {onAddToTrip && previewMarker.markerKind === 'unscheduled' && (
              <button
                type="button"
                onClick={() => onAddToTrip(previewMarker)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                  isAddedToTrip
                    ? 'bg-[#0E3B2F] text-white'
                    : 'bg-[#E85D22] text-white hover:bg-[#CC4C15]'
                }`}
              >
                {isAddedToTrip ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                <span>{isAddedToTrip ? 'Added' : 'Add to Trip'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
