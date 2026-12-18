import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Search,
  ZoomIn,
  ZoomOut,
  Crosshair,
  Sun,
  Moon,
  X,
  ExternalLink,
  Navigation,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.js';
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsSearchUrl, hasUsableCoordinates } from '../../lib/googleMaps.js';
import { YatrioInteractiveMap, YatrioMapProps } from './YatrioInteractiveMap.js';
import { buildCustomMarkerHtml, isWebGLSupported, MapMarkerItem } from './mapMarkers.js';

export type { MapMarkerItem };

const LeafletFallbackMap: React.FC<YatrioMapProps> = ({
  center,
  zoom = 13,
  markers = [],
  polylineRoute = false,
  customRouteGeometry,
  dayRoutes,
  fitKey,
  className = 'h-96 w-full rounded-2xl',
  selectedMarkerId,
  hoveredMarkerId,
  showFilterBar = true,
  onMarkerClick,
  onMarkerHover,
  onOpenDetails,
}) => {
  const { resolvedTheme } = useTheme();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const polylineLayerRef = useRef<L.LayerGroup | null>(null);

  const [mapTheme, setMapTheme] = useState<'light' | 'dark'>(
    resolvedTheme === 'dark' ? 'dark' : 'light'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [previewMarker, setPreviewMarker] = useState<MapMarkerItem | null>(null);

  const rawValidMarkers = useMemo(
    () => markers.filter((m) => hasUsableCoordinates(m.lat, m.lng)),
    [markers]
  );

  const validMarkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawValidMarkers.filter((m) => {
      if (q && !`${m.title} ${m.category || ''} ${m.address || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rawValidMarkers, searchQuery]);

  useEffect(() => {
    if (!selectedMarkerId) return;
    const match = rawValidMarkers.find((m) => m.id === selectedMarkerId);
    if (match) {
      setPreviewMarker(match);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.flyTo([match.lat, match.lng], Math.max(mapInstanceRef.current.getZoom(), 14), {
          duration: 0.45,
        });
      }
    }
  }, [selectedMarkerId, rawValidMarkers]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (!mapInstanceRef.current) {
      const safeCenter: [number, number] = hasUsableCoordinates(center[0], center[1])
        ? center
        : [22.5937, 78.9629];
      const map = L.map(mapContainerRef.current, {
        center: safeCenter,
        zoom,
        zoomControl: false,
        scrollWheelZoom: false,
      });

      const layer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
      tileLayerRef.current = layer;

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    const timer = setTimeout(() => mapInstanceRef.current?.invalidateSize(), 200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (mapInstanceRef.current && hasUsableCoordinates(center[0], center[1])) {
      mapInstanceRef.current.setView(center, zoom);
    }
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();
    if (polylineLayerRef.current) {
      map.removeLayer(polylineLayerRef.current);
      polylineLayerRef.current = null;
    }

    const routeLatLngs: L.LatLngTuple[] = [];
    validMarkers.forEach((m) => {
      const isUnscheduled = m.markerKind === 'unscheduled';
      if (!isUnscheduled && !m.isSecondaryLayer) {
        routeLatLngs.push([m.lat, m.lng]);
      }
      const isSelected = selectedMarkerId === m.id || previewMarker?.id === m.id;
      const isHovered = hoveredMarkerId === m.id;

      const customIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: buildCustomMarkerHtml(m, { isSelected, isHovered }),
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

      const marker = L.marker([m.lat, m.lng], { icon: customIcon });
      marker.on('click', () => {
        setPreviewMarker(m);
        onMarkerClick?.(m);
      });
      marker.on('mouseover', () => onMarkerHover?.(m.id));
      marker.on('mouseout', () => onMarkerHover?.(null));
      markersLayer.addLayer(marker);
    });

    if (polylineRoute) {
      const group = L.layerGroup().addTo(map);
      polylineLayerRef.current = group;
      const allPts: L.LatLngTuple[] = [];
      if (dayRoutes && dayRoutes.length > 0) {
        dayRoutes.forEach((seg) => {
          if (seg.path.length > 1) {
            const pts = seg.path as L.LatLngTuple[];
            allPts.push(...pts);
            L.polyline(pts, {
              color: seg.color,
              weight: 4,
              opacity: 0.9,
              dashArray: seg.isRoadGeometry ? undefined : '6, 8',
            }).addTo(group);
          }
        });
      } else {
        const routePoints: L.LatLngTuple[] =
          customRouteGeometry && customRouteGeometry.length > 1
            ? (customRouteGeometry as L.LatLngTuple[])
            : routeLatLngs;
        if (routePoints.length > 1) {
          allPts.push(...routePoints);
          L.polyline(routePoints, {
            color: '#E85D22',
            weight: 4,
            opacity: 0.9,
            dashArray: customRouteGeometry?.length ? undefined : '6, 8',
          }).addTo(group);
        }
      }
      if (allPts.length > 1) {
        try {
          map.fitBounds(L.latLngBounds(allPts), { padding: [45, 45] });
        } catch {
          // safe bound ignore
        }
      } else if (routeLatLngs.length === 1) {
        map.setView(routeLatLngs[0], 14);
      }
    }
  }, [validMarkers, polylineRoute, customRouteGeometry, dayRoutes, fitKey, selectedMarkerId, hoveredMarkerId, previewMarker?.id, onMarkerClick, onMarkerHover]);

  const gMapsSearch = previewMarker
    ? previewMarker.googleMapsUrl || buildGoogleMapsSearchUrl({ name: previewMarker.title, address: previewMarker.address, lat: previewMarker.lat, lng: previewMarker.lng })
    : null;
  const gMapsDir = previewMarker
    ? previewMarker.googleDirectionsUrl || buildGoogleMapsDirectionsUrl({ name: previewMarker.title, address: previewMarker.address, lat: previewMarker.lat, lng: previewMarker.lng })
    : null;

  return (
    <div className={`relative overflow-hidden border border-border shadow-1 ${className}`}>
      <div
        ref={mapContainerRef}
        className={`w-full h-full ${mapTheme === 'dark' ? 'brightness-90 contrast-110 invert-[.9] hue-rotate-180' : ''}`}
      />
      {showFilterBar && (rawValidMarkers.length >= 2 || searchQuery.trim().length > 0) && (
        <div className="absolute top-3 left-3 z-[401] w-56">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-primary absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search map spots..."
              className="w-full pl-7 pr-6 py-1.5 rounded-xl bg-surface/95 border border-border text-xs text-text shadow-1"
            />
          </div>
        </div>
      )}
      <div className="absolute top-3 right-3 z-[401] flex flex-col gap-1">
        <button type="button" onClick={() => mapInstanceRef.current?.zoomIn()} aria-label="Zoom in" className="p-2 rounded-xl bg-surface/95 border border-border text-text shadow-1">
          <ZoomIn className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => mapInstanceRef.current?.zoomOut()} aria-label="Zoom out" className="p-2 rounded-xl bg-surface/95 border border-border text-text shadow-1">
          <ZoomOut className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => mapInstanceRef.current?.setView(center, zoom)} aria-label="Recenter" className="p-2 rounded-xl bg-surface/95 border border-border text-text shadow-1">
          <Crosshair className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => setMapTheme((p) => (p === 'light' ? 'dark' : 'light'))} aria-label="Toggle map theme" className="p-2 rounded-xl bg-surface/95 border border-border text-text shadow-1">
          {mapTheme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#FBBF24]" />}
        </button>
      </div>
      {previewMarker && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-72 z-[402] rounded-2xl bg-surface border border-border p-3 shadow-2 space-y-2">
          <div className="flex items-start gap-2.5">
            {previewMarker.image && (
              <img
                src={previewMarker.image}
                alt={previewMarker.title}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-12 h-12 rounded-lg object-cover shrink-0 border border-border"
              />
            )}
            <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
              <strong className="text-sm font-display text-text leading-snug line-clamp-2">{previewMarker.title.replace(/\s*\(Available\)/i, '').trim()}</strong>
              <button type="button" onClick={() => setPreviewMarker(null)} aria-label="Close preview" className="p-1 text-text-3 shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          {(previewMarker.description || previewMarker.whyVisit) && (
            <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
              {previewMarker.description || previewMarker.whyVisit}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {gMapsSearch && (
              <a href={gMapsSearch} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded-lg bg-surface-2 text-xs font-bold text-text border border-border inline-flex items-center gap-1">
                <ExternalLink className="w-3 h-3 text-primary" />
                Google Maps
              </a>
            )}
            {gMapsDir && (
              <a href={gMapsDir} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded-lg bg-primary/10 text-xs font-bold text-primary inline-flex items-center gap-1">
                <Navigation className="w-3 h-3" />
                Directions
              </a>
            )}
            {onOpenDetails && (
              <button type="button" onClick={() => onOpenDetails(previewMarker)} className="px-2 py-1 rounded-lg bg-primary text-white text-xs font-bold inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Details
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const LeafletMap: React.FC<YatrioMapProps> = (props) => {
  const [vectorFailed, setVectorFailed] = useState(false);
  const canUseVector = useMemo(() => isWebGLSupported() && !vectorFailed, [vectorFailed]);

  if (!canUseVector) {
    return <LeafletFallbackMap {...props} />;
  }

  return <YatrioInteractiveMap {...props} onVectorFailure={() => setVectorFailed(true)} />;
};
