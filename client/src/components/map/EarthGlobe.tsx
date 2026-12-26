import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {
  Globe,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Pause,
  Play,
  Loader2,
  MapPin,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.js';
import type { EarthGeoLevel, FeaturedEarthPin, GeoHierarchyNode } from '../../types/index.js';

if (typeof window !== 'undefined' && typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}

const EARTH_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const EARTH_DARK_STYLE = 'https://tiles.openfreemap.org/styles/fiord';

export interface EarthMarkerPin {
  id: string;
  name: string;
  subtitle?: string;
  lat: number;
  lng: number;
  kind?: 'featured' | 'subarea' | 'poi' | 'selected_poi';
}

interface EarthGlobeProps {
  selectedNode: GeoHierarchyNode | null;
  featuredPins: FeaturedEarthPin[];
  markerPins?: EarthMarkerPin[];
  loading?: boolean;
  onCoordinateClick?: (lat: number, lng: number, suggestedLevel: EarthGeoLevel) => void;
  onPinClick?: (pin: EarthMarkerPin) => void;
  onResetGlobe?: () => void;
  className?: string;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function applyGlobeAtmosphereAndPalette(map: maplibregl.Map, isDark: boolean) {
  try {
    map.setProjection({ type: 'globe' });
  } catch {
    // Graceful no-op on fallback
  }
  try {
    map.setSky(
      isDark
        ? {
            'sky-color': '#08131E',
            'sky-horizon-blend': 0.55,
            'horizon-color': '#184A5E',
            'horizon-fog-blend': 0.65,
            'fog-color': '#0C1A24',
            'fog-ground-blend': 0.15,
            'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1.0, 5, 0.75, 7, 0],
          }
        : {
            'sky-color': '#154360',
            'sky-horizon-blend': 0.55,
            'horizon-color': '#A9DCF8',
            'horizon-fog-blend': 0.7,
            'fog-color': '#DCEFFB',
            'fog-ground-blend': 0.15,
            'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1.0, 5, 0.75, 7, 0],
          }
    );
  } catch {
    // Sky optional
  }
  try {
    const style = map.getStyle();
    if (!style?.layers) return;
    for (const layer of style.layers) {
      if (isDark) {
        if (layer.type === 'fill' && /water/i.test(layer.id)) {
          map.setPaintProperty(layer.id, 'fill-color', '#0D2A42');
        } else if (layer.type === 'fill' && /park|grass|green|forest|wood|landcover/i.test(layer.id)) {
          map.setPaintProperty(layer.id, 'fill-color', '#183C32');
        } else if (layer.type === 'background') {
          map.setPaintProperty(layer.id, 'background-color', '#14232E');
        }
      } else {
        if (layer.type === 'fill' && /water/i.test(layer.id)) {
          map.setPaintProperty(layer.id, 'fill-color', '#9ED7F6');
        } else if (layer.type === 'fill' && /park|grass|green|forest|wood|landcover/i.test(layer.id)) {
          map.setPaintProperty(layer.id, 'fill-color', '#CDECD9');
        }
      }
    }
  } catch {
    // Non-critical tint
  }
}

export const EarthGlobe: React.FC<EarthGlobeProps> = ({
  selectedNode,
  featuredPins,
  markerPins = [],
  loading = false,
  onCoordinateClick,
  onPinClick,
  onResetGlobe,
  className = 'h-[480px] sm:h-[560px] lg:h-[620px] w-full',
}) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const prevDarkRef = useRef<boolean>(isDark);
  const isDarkRef = useRef<boolean>(isDark);
  const onCoordClickRef = useRef(onCoordinateClick);
  const onPinClickRef = useRef(onPinClick);
  const lastClickedCoordsRef = useRef<boolean>(false);

  const [styleReady, setStyleReady] = useState(false);
  const [autoSpin, setAutoSpin] = useState(true);
  const [webglError, setWebglError] = useState(false);
  const autoSpinRef = useRef(true);

  useEffect(() => {
    onCoordClickRef.current = onCoordinateClick;
  }, [onCoordinateClick]);

  useEffect(() => {
    onPinClickRef.current = onPinClick;
  }, [onPinClick]);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  // Stop auto-rotation cleanly once user enters a country or region
  useEffect(() => {
    if (selectedNode) {
      setAutoSpin(false);
      autoSpinRef.current = false;
    }
  }, [selectedNode]);

  // Initialize MapLibre Globe once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: isDark ? EARTH_DARK_STYLE : EARTH_LIGHT_STYLE,
        center: [68, 22],
        zoom: 1.55,
        pitch: 12,
        bearing: 0,
        attributionControl: false,
      });

      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

      const attachOverlayLayers = () => {
        applyGlobeAtmosphereAndPalette(map, isDarkRef.current);

        if (!map.getSource('earth-boundary')) {
          map.addSource('earth-boundary', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
        }
        if (!map.getLayer('earth-boundary-fill')) {
          map.addLayer({
            id: 'earth-boundary-fill',
            type: 'fill',
            source: 'earth-boundary',
            paint: {
              'fill-color': isDarkRef.current ? '#26BE8E' : '#0D7658',
              'fill-opacity': 0.16,
            },
          });
        }
        if (!map.getLayer('earth-boundary-line')) {
          map.addLayer({
            id: 'earth-boundary-line',
            type: 'line',
            source: 'earth-boundary',
            paint: {
              'line-color': isDarkRef.current ? '#EA9C3E' : '#C4542A',
              'line-width': 2.5,
              'line-opacity': 0.92,
            },
          });
        }
        setStyleReady(true);
      };

      map.on('style.load', attachOverlayLayers);

      const stopSpinOnInteract = () => {
        if (autoSpinRef.current) {
          autoSpinRef.current = false;
          setAutoSpin(false);
        }
      };

      map.on('dragstart', stopSpinOnInteract);
      map.on('wheel', stopSpinOnInteract);
      map.on('touchstart', stopSpinOnInteract);

      map.on('click', (e) => {
        if (lastClickedCoordsRef.current) {
          lastClickedCoordsRef.current = false;
          return;
        }
        if (!Number.isFinite(e.lngLat.lat) || !Number.isFinite(e.lngLat.lng)) {
          return;
        }
        stopSpinOnInteract();
        const clampedLat = Number(Math.max(-90, Math.min(90, e.lngLat.lat)).toFixed(5));
        const wrappedRawLng = ((((e.lngLat.lng + 180) % 360) + 360) % 360) - 180;
        const normalizedLng = Number((wrappedRawLng === -180 && e.lngLat.lng > 0 ? 180 : wrappedRawLng).toFixed(5));
        const z = map.getZoom();
        const level: EarthGeoLevel = z < 4.2 ? 'country' : z < 7.4 ? 'region' : 'city';
        onCoordClickRef.current?.(clampedLat, normalizedLng, level);
      });

      mapRef.current = map;
    } catch {
      setWebglError(true);
    }

    return () => {
      for (const mk of markersRef.current.values()) mk.remove();
      markersRef.current.clear();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Gentle planetary rotation until user interacts or selects a location
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || !autoSpin || selectedNode) return;

    const timer = setInterval(() => {
      const map = mapRef.current;
      if (!map || !autoSpinRef.current || map.isMoving()) return;
      if (map.getZoom() > 3.2) return;
      const center = map.getCenter();
      const nextLng = center.lng >= 180 ? center.lng - 360 + 0.16 : center.lng + 0.16;
      map.setCenter([nextLng, center.lat]);
    }, 45);

    return () => clearInterval(timer);
  }, [autoSpin, selectedNode]);

  // Handle Light / Dark theme switching cleanly on the Earth globe
  useEffect(() => {
    isDarkRef.current = isDark;
    if (prevDarkRef.current === isDark) return;
    prevDarkRef.current = isDark;
    const map = mapRef.current;
    if (!map) return;
    setStyleReady(false);
    map.setStyle(isDark ? EARTH_DARK_STYLE : EARTH_LIGHT_STYLE, { diff: false });
  }, [isDark]);

  // Update highlighted GeoJSON boundary & fly globe smoothly when location selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    const boundarySource = map.getSource('earth-boundary') as maplibregl.GeoJSONSource | undefined;
    if (boundarySource) {
      if (selectedNode?.boundaryGeoJson) {
        boundarySource.setData(selectedNode.boundaryGeoJson);
      } else {
        boundarySource.setData({ type: 'FeatureCollection', features: [] });
      }
    }

    if (!selectedNode) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (selectedNode.bbox && selectedNode.bbox.length === 4 && !selectedNode.oceanOrUnresolved) {
      const [west, south, east, north] = selectedNode.bbox;
      const maxZoom =
        selectedNode.level === 'country'
          ? 5.0
          : selectedNode.level === 'region'
          ? 8.0
          : 11.2;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        {
          padding: { top: 64, bottom: 64, left: 48, right: 48 },
          maxZoom,
          duration: prefersReducedMotion ? 0 : 1150,
          essential: true,
        }
      );
    } else if (!selectedNode.oceanOrUnresolved) {
      const targetZoom =
        selectedNode.level === 'country'
          ? 4.0
          : selectedNode.level === 'region'
          ? 6.9
          : 10.6;
      map.flyTo({
        center: [selectedNode.coordinates.lng, selectedNode.coordinates.lat],
        zoom: targetZoom,
        pitch: selectedNode.level === 'city' ? 28 : 14,
        duration: prefersReducedMotion ? 0 : 1150,
        essential: true,
      });
    }
  }, [selectedNode, styleReady]);

  // Render interactive pins (global featured pins on globe view + sub-area/POI pins when zoomed in)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    const activePins: EarthMarkerPin[] =
      markerPins.length > 0
        ? markerPins
        : selectedNode
        ? [
            {
              id: `selected-${selectedNode.id}`,
              name: selectedNode.name,
              subtitle: selectedNode.country,
              lat: selectedNode.coordinates.lat,
              lng: selectedNode.coordinates.lng,
              kind: 'selected_poi',
            },
            ...selectedNode.suggestedSubAreas.map((sub, i) => ({
              id: `sub-${i}-${sub.name}`,
              name: sub.name,
              subtitle: sub.tagline,
              lat: sub.coordinates.lat,
              lng: sub.coordinates.lng,
              kind: 'subarea' as const,
            })),
          ]
        : featuredPins.map((fp) => ({
            id: fp.id,
            name: fp.name,
            subtitle: fp.regionBadge,
            lat: fp.coordinates.lat,
            lng: fp.coordinates.lng,
            kind: 'featured' as const,
          }));

    const existing = markersRef.current;
    const nextIds = new Set(activePins.map((p) => p.id));

    for (const [id, mk] of existing.entries()) {
      if (!nextIds.has(id)) {
        mk.remove();
        existing.delete(id);
      }
    }

    for (const pin of activePins) {
      if (!Number.isFinite(pin.lat) || !Number.isFinite(pin.lng)) continue;
      const isHighlight = pin.kind === 'selected_poi';
      const isPoi = pin.kind === 'poi';
      const bg = isHighlight
        ? '#C4542A'
        : isPoi
        ? '#0D7658'
        : pin.kind === 'subarea'
        ? '#EA9C3E'
        : '#0E8A7C';

      const html = `
        <button type="button" class="group relative flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold text-white shadow-lg border border-white/60 transition-transform hover:scale-110 cursor-pointer" style="background:${bg};">
          <span class="w-2 h-2 rounded-full bg-white/95 shrink-0"></span>
          <span class="whitespace-nowrap max-w-[140px] truncate">${escapeHtml(pin.name)}</span>
        </button>
      `;

      const prev = existing.get(pin.id);
      if (prev) {
        const el = prev.getElement();
        if (el.innerHTML !== html) el.innerHTML = html;
        prev.setLngLat([pin.lng, pin.lat]);
      } else {
        const el = document.createElement('div');
        el.className = 'yatrio-earth-pin';
        el.innerHTML = html;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          lastClickedCoordsRef.current = true;
          onPinClickRef.current?.(pin);
        });
        const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([pin.lng, pin.lat])
          .addTo(map);
        existing.set(pin.id, mk);
      }
    }
  }, [featuredPins, markerPins, selectedNode, styleReady]);

  const handleZoomIn = () => {
    setAutoSpin(false);
    mapRef.current?.zoomIn({ duration: 350 });
  };

  const handleZoomOut = () => {
    setAutoSpin(false);
    mapRef.current?.zoomOut({ duration: 350 });
  };

  const handleReset = () => {
    mapRef.current?.flyTo({
      center: [68, 22],
      zoom: 1.55,
      pitch: 12,
      bearing: 0,
      duration: 950,
    });
    setAutoSpin(true);
    onResetGlobe?.();
  };

  return (
    <div
      className={`relative rounded-3xl overflow-hidden border-2 border-border shadow-3 ${
        isDark
          ? 'bg-gradient-to-br from-[#07101A] via-[#0B1C2B] to-[#0E2738]'
          : 'bg-gradient-to-br from-[#0D2C44] via-[#134263] to-[#1D638A]'
      } ${className}`}
    >
      {webglError ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
          <Globe className="w-12 h-12 text-[#26BE8E]" />
          <p className="text-lg font-display font-bold">Interactive Earth View</p>
          <p className="text-sm text-white/80 max-w-md">
            Use the search bar or region cards beside this view to explore countries, states, and attractions.
          </p>
        </div>
      ) : (
        <div ref={containerRef} className="w-full h-full" aria-label="Interactive 3D Earth Globe" />
      )}

      {/* Top Left Interactive Prompt Badge */}
      <div className="absolute top-3.5 left-3.5 z-10 pointer-events-none flex flex-wrap items-center gap-2 max-w-[78%]">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface/95 dark:bg-surface-2/95 backdrop-blur-md border border-border shadow-2 text-xs sm:text-[13px] font-semibold text-text">
          <Globe className="w-4 h-4 text-primary shrink-0" />
          <span>
            {selectedNode
              ? `${selectedNode.name}${selectedNode.country && selectedNode.name !== selectedNode.country ? `, ${selectedNode.country}` : ''}`
              : 'Drag to rotate Earth • Click any country or highlight'}
          </span>
        </div>
        {loading && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-on-primary text-xs font-bold shadow-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Resolving region…</span>
          </div>
        )}
      </div>

      {/* Right Floating Globe Controls */}
      <div className="absolute top-3.5 right-3.5 z-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in Earth globe"
          title="Zoom In"
          className="w-10 h-10 rounded-xl bg-surface/95 dark:bg-surface-2/95 hover:bg-surface text-text border border-border shadow-2 flex items-center justify-center transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out Earth globe"
          title="Zoom Out"
          className="w-10 h-10 rounded-xl bg-surface/95 dark:bg-surface-2/95 hover:bg-surface text-text border border-border shadow-2 flex items-center justify-center transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          aria-label={autoSpin ? 'Pause globe rotation' : 'Rotate globe'}
          title={autoSpin ? 'Pause Auto-Spin' : 'Auto-Spin Earth'}
          className={`w-10 h-10 rounded-xl border shadow-2 flex items-center justify-center transition-colors ${
            autoSpin
              ? 'bg-primary text-on-primary border-primary'
              : 'bg-surface/95 dark:bg-surface-2/95 text-text border-border hover:bg-surface'
          }`}
        >
          {autoSpin ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset globe to world view"
          title="Reset to Full Earth"
          className="w-10 h-10 rounded-xl bg-surface/95 dark:bg-surface-2/95 hover:bg-surface text-text border border-border shadow-2 flex items-center justify-center transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Right Subtle Coordinate Badge when area selected */}
      {selectedNode && !selectedNode.oceanOrUnresolved && (
        <div className="hidden sm:flex absolute bottom-3.5 right-3.5 z-10 items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/90 dark:bg-surface-2/90 backdrop-blur-md border border-border text-xs font-mono text-text-secondary shadow-1">
          <MapPin className="w-3.5 h-3.5 text-accent" />
          <span>
            {selectedNode.coordinates.lat.toFixed(2)}°, {selectedNode.coordinates.lng.toFixed(2)}°
          </span>
        </div>
      )}
    </div>
  );
};
