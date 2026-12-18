import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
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
  List as ListIcon,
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
  UtensilsCrossed,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.js';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  hasUsableCoordinates,
  mapTransitLabelToGoogleMode,
} from '../../lib/googleMaps.js';
import {
  buildCustomMarkerHtml,
  DayRouteSegment,
  inferMapCategoryBucket,
  MAP_CATEGORY_FILTERS,
  MapCategoryFilter,
  MapMarkerItem,
} from './mapMarkers.js';

if (typeof window !== 'undefined' && typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}

export interface YatrioMapProps {
  center: [number, number];
  zoom?: number;
  markers?: MapMarkerItem[];
  polylineRoute?: boolean;
  customRouteGeometry?: [number, number][];
  dayRoutes?: DayRouteSegment[];
  fitKey?: string;
  className?: string;
  selectedMarkerId?: string | null;
  hoveredMarkerId?: string | null;
  showFilterBar?: boolean;
  showHotelsAndFood?: boolean;
  onToggleHotelsAndFood?: (next: boolean) => void;
  routeDistanceKm?: number;
  routeDurationMinutes?: number;
  routeTravelMode?: string;
  onMarkerClick?: (marker: MapMarkerItem) => void;
  onMarkerHover?: (markerId: string | null) => void;
  onOpenDetails?: (marker: MapMarkerItem) => void;
  onAddToTrip?: (marker: MapMarkerItem) => void;
  addedSpotNames?: string[];
  onSwitchToList?: () => void;
  onVectorFailure?: () => void;
}

const LIGHT_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/fiord';

function spreadOverlappingMarkers(items: MapMarkerItem[]): MapMarkerItem[] {
  const buckets = new Map<string, number>();
  return items.map((item) => {
    const key = `${item.lat.toFixed(4)}:${item.lng.toFixed(4)}`;
    const idx = buckets.get(key) || 0;
    buckets.set(key, idx + 1);
    if (idx === 0) return item;
    const angle = (idx * 137.5 * Math.PI) / 180;
    const radiusDeg = 0.00022 * Math.min(4, Math.ceil(idx / 6));
    return {
      ...item,
      lat: item.lat + Math.sin(angle) * radiusDeg,
      lng: item.lng + Math.cos(angle) * radiusDeg,
    };
  });
}

function enhanceMapStylePalette(map: maplibregl.Map, isDark: boolean) {
  try {
    const style = map.getStyle();
    if (!style?.layers) return;
    for (const layer of style.layers) {
      if (layer.type === 'fill' && /water/i.test(layer.id)) {
        map.setPaintProperty(layer.id, 'fill-color', isDark ? '#10283D' : '#CDE8FA');
      } else if (layer.type === 'fill' && /park|grass|green|forest|wood|nature|landcover/i.test(layer.id)) {
        map.setPaintProperty(layer.id, 'fill-color', isDark ? '#16382E' : '#D9F0E3');
      } else if (layer.type === 'background') {
        map.setPaintProperty(layer.id, 'background-color', isDark ? '#17242D' : '#FAF8F3');
      }
    }
  } catch {
    // Non-critical custom layer tint
  }
}

export const YatrioInteractiveMap: React.FC<YatrioMapProps> = ({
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
  onSwitchToList,
  onVectorFailure,
}) => {
  const { resolvedTheme } = useTheme();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const domMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const userLocMarkerRef = useRef<maplibregl.Marker | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [mapTheme, setMapTheme] = useState<'light' | 'dark'>(() =>
    resolvedTheme === 'dark' ? 'dark' : 'light'
  );
  const mapThemeRef = useRef<'light' | 'dark'>(mapTheme);
  const prevMapThemeRef = useRef<'light' | 'dark'>(mapTheme);
  const lastCenteredSelectedIdRef = useRef<string | null>(null);
  const lastAppliedFitRef = useRef<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<MapCategoryFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'scheduled'>('all');
  const [localShowStayFood, setLocalShowStayFood] = useState(showHotelsAndFood);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [previewMarker, setPreviewMarker] = useState<MapMarkerItem | null>(null);

  useEffect(() => {
    mapThemeRef.current = mapTheme;
  }, [mapTheme]);

  useEffect(() => {
    setMapTheme(resolvedTheme === 'dark' ? 'dark' : 'light');
  }, [resolvedTheme]);

  useEffect(() => {
    setLocalShowStayFood(showHotelsAndFood);
  }, [showHotelsAndFood]);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const validMarkers = useMemo(
    () => markers.filter((m) => hasUsableCoordinates(m.lat, m.lng)),
    [markers]
  );

  const hasExplicitScheduled = useMemo(
    () => validMarkers.some((m) => m.markerKind === 'scheduled'),
    [validMarkers]
  );
  const hasScheduledMarkers = useMemo(
    () =>
      validMarkers.some((m) => m.markerKind === 'scheduled' || m.markerKind === 'user_added') &&
      validMarkers.some((m) => m.markerKind !== 'scheduled' && m.markerKind !== 'user_added'),
    [validMarkers]
  );

  const hasStayFoodMarkers = useMemo(
    () =>
      validMarkers.some(
        (m) => m.markerKind === 'hotel' || m.markerKind === 'restaurant' || m.markerKind === 'cafe'
      ),
    [validMarkers]
  );

  const filteredMarkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = validMarkers.filter((m) => {
      if (scopeFilter === 'scheduled' && m.markerKind !== 'scheduled' && m.markerKind !== 'user_added') {
        return false;
      }
      const isStayFood =
        m.markerKind === 'hotel' || m.markerKind === 'restaurant' || m.markerKind === 'cafe';
      if (!localShowStayFood && isStayFood) {
        return false;
      }
      if (activeCategory !== 'all' && inferMapCategoryBucket(m) !== activeCategory) {
        return false;
      }
      if (q) {
        const hay = `${m.title} ${m.category || ''} ${m.address || ''} ${m.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return spreadOverlappingMarkers(list);
  }, [validMarkers, scopeFilter, localShowStayFood, activeCategory, searchQuery]);

  const activeCategoryBuckets = useMemo(() => {
    const present = new Set<MapCategoryFilter>(['all']);
    validMarkers.forEach((m) => present.add(inferMapCategoryBucket(m)));
    return MAP_CATEGORY_FILTERS.filter((c) => present.has(c.id));
  }, [validMarkers]);

  // Sync external selectedMarkerId cleanly
  useEffect(() => {
    if (!selectedMarkerId) {
      lastCenteredSelectedIdRef.current = null;
      return;
    }
    const match = validMarkers.find((m) => m.id === selectedMarkerId);
    if (match) {
      setPreviewMarker(match);
      if (mapRef.current && mapReady && lastCenteredSelectedIdRef.current !== selectedMarkerId) {
        lastCenteredSelectedIdRef.current = selectedMarkerId;
        mapRef.current.easeTo({
          center: [match.lng, match.lat],
          zoom: Math.max(mapRef.current.getZoom(), 14),
          duration: prefersReducedMotion ? 0 : 480,
        });
      }
    }
  }, [selectedMarkerId, validMarkers, prefersReducedMotion, mapReady]);

  // Keep GeoJSON sources up-to-date safely
  const syncSourcesAndDomMarkers = useCallback(
    (map: maplibregl.Map) => {
      const geojson: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: filteredMarkers.map((m) => ({
          type: 'Feature',
          id: m.id,
          geometry: { type: 'Point', coordinates: [m.lng, m.lat] },
          properties: {
            id: m.id,
            title: m.title,
            category: m.category || 'attraction',
            markerKind: m.markerKind || 'unscheduled',
          },
        })),
      };

      const poisSrc = map.getSource('yatrio-pois') as maplibregl.GeoJSONSource | undefined;
      if (poisSrc) {
        poisSrc.setData(geojson);
      }

      // Route GeoJSON ONLY from dayRoutes or scheduled/user_added points (NEVER unscheduled or secondary stays)
      const scheduledStops = validMarkers.filter(
        (m) =>
          (m.markerKind === 'scheduled' || m.markerKind === 'user_added' || typeof m.orderNumber === 'number') &&
          !m.isSecondaryLayer
      );

      let features: GeoJSON.Feature[] = [];
      if (polylineRoute) {
        if (dayRoutes && dayRoutes.length > 0) {
          features = dayRoutes
            .filter((seg) => seg.path.length > 1)
            .map((seg) => ({
              type: 'Feature' as const,
              geometry: {
                type: 'LineString' as const,
                coordinates: seg.path.map(([lat, lng]) => [lng, lat]),
              },
              properties: {
                dayNumber: seg.dayNumber,
                color: seg.color,
                isRoad: seg.isRoadGeometry,
              },
            }));
        } else {
          const routeCoords: Array<[number, number]> =
            customRouteGeometry && customRouteGeometry.length > 1
              ? customRouteGeometry.map(([lat, lng]) => [lng, lat])
              : scheduledStops.map((s) => [s.lng, s.lat]);
          if (routeCoords.length > 1) {
            features = [
              {
                type: 'Feature' as const,
                geometry: { type: 'LineString' as const, coordinates: routeCoords },
                properties: {
                  color: '#E85D22',
                  isRoad: Boolean(customRouteGeometry && customRouteGeometry.length > 1),
                },
              },
            ];
          }
        }
      }

      const routeSrc = map.getSource('yatrio-route') as maplibregl.GeoJSONSource | undefined;
      if (routeSrc) {
        routeSrc.setData({ type: 'FeatureCollection', features });
      }
    },
    [filteredMarkers, validMarkers, polylineRoute, customRouteGeometry, dayRoutes]
  );

  // Reconcile unclustered visible DOM markers so clusters stay clean and custom pins stay sharp
  const refreshVisibleDomMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('yatrio-pois') || !map.getLayer('unclustered-hit')) return;

    const existing = domMarkersRef.current;
    const hitFeatures = map.queryRenderedFeatures({ layers: ['unclustered-hit'] });

    const visibleIds = new Set<string>();
    const markerLookup = new Map<string, MapMarkerItem>();
    for (const m of filteredMarkers) markerLookup.set(m.id, m);

    for (const feat of hitFeatures) {
      const id = String(feat.properties?.id || '');
      const item = markerLookup.get(id);
      if (item) visibleIds.add(id);
    }

    // Remove DOM pins no longer unclustered or visible
    for (const [id, mk] of existing.entries()) {
      if (!visibleIds.has(id)) {
        mk.remove();
        existing.delete(id);
      }
    }

    // Create/update visible pins
    for (const id of visibleIds) {
      const item = markerLookup.get(id);
      if (!item) continue;
      const isSelected = selectedMarkerId === item.id || previewMarker?.id === item.id;
      const isHovered = hoveredMarkerId === item.id;
      const html = buildCustomMarkerHtml(item, { isSelected, isHovered });

      const currentMarker = existing.get(id);
      if (currentMarker) {
        const el = currentMarker.getElement();
        if (el.innerHTML !== html) el.innerHTML = html;
        currentMarker.setLngLat([item.lng, item.lat]);
      } else {
        const el = document.createElement('div');
        el.className = 'yatrio-vector-pin';
        el.innerHTML = html;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          setPreviewMarker(item);
          onMarkerClick?.(item);
        });
        el.addEventListener('mouseenter', () => onMarkerHover?.(item.id));
        el.addEventListener('mouseleave', () => onMarkerHover?.(null));

        const mk = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([item.lng, item.lat])
          .addTo(map);
        existing.set(id, mk);
      }
    }
  }, [filteredMarkers, selectedMarkerId, hoveredMarkerId, previewMarker?.id, onMarkerClick, onMarkerHover]);

  // Initialize MapLibre instance
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    let styleFailureHandled = false;
    const triggerFallback = () => {
      if (styleFailureHandled) return;
      styleFailureHandled = true;
      onVectorFailure?.();
    };

    try {
      const initCenter: [number, number] = hasUsableCoordinates(center[0], center[1])
        ? [center[1], center[0]]
        : [78.9629, 22.5937];

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: mapTheme === 'dark' ? DARK_STYLE_URL : LIGHT_STYLE_URL,
        center: initCenter,
        zoom,
        attributionControl: false,
      });

      map.addControl(
        new maplibregl.AttributionControl({
          compact: true,
        }),
        'bottom-left'
      );

      const attachSourcesAndLayers = () => {
        const isDark = mapThemeRef.current === 'dark';
        enhanceMapStylePalette(map, isDark);

        if (!map.getSource('yatrio-route')) {
          map.addSource('yatrio-route', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
        }

        if (!map.getLayer('route-halo')) {
          map.addLayer({
            id: 'route-halo',
            type: 'line',
            source: 'yatrio-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': isDark ? '#60A5FA' : '#1E3A8A',
              'line-opacity': 0.22,
              'line-width': 9,
            },
          });
        }

        if (!map.getLayer('route-line')) {
          map.addLayer({
            id: 'route-line',
            type: 'line',
            source: 'yatrio-route',
            filter: ['==', ['get', 'isRoad'], true],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': ['coalesce', ['get', 'color'], '#E85D22'],
              'line-opacity': 0.92,
              'line-width': 4,
            },
          });
        }

        if (!map.getLayer('route-line-est')) {
          map.addLayer({
            id: 'route-line-est',
            type: 'line',
            source: 'yatrio-route',
            filter: ['!=', ['get', 'isRoad'], true],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': ['coalesce', ['get', 'color'], '#E85D22'],
              'line-opacity': 0.88,
              'line-width': 3.5,
              'line-dasharray': [2.5, 2],
            },
          });
        }

        if (!map.getSource('yatrio-pois')) {
          map.addSource('yatrio-pois', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
            cluster: true,
            clusterMaxZoom: 13,
            clusterRadius: 48,
          });
        }

        if (!map.getLayer('clusters')) {
          map.addLayer({
            id: 'clusters',
            type: 'circle',
            source: 'yatrio-pois',
            filter: ['has', 'point_count'],
            paint: {
              'circle-color': [
                'step',
                ['get', 'point_count'],
                '#0F8E63',
                8,
                '#2594DC',
                20,
                '#E85D22',
              ],
              'circle-radius': ['step', ['get', 'point_count'], 18, 8, 22, 20, 26],
              'circle-stroke-width': 3,
              'circle-stroke-color': '#ffffff',
            },
          });
        }

        if (!map.getLayer('cluster-count')) {
          map.addLayer({
            id: 'cluster-count',
            type: 'symbol',
            source: 'yatrio-pois',
            filter: ['has', 'point_count'],
            layout: {
              'text-field': ['get', 'point_count_abbreviated'],
              'text-font': ['Noto Sans Regular'],
              'text-size': 12,
            },
            paint: {
              'text-color': '#ffffff',
            },
          });
        }

        if (!map.getLayer('unclustered-hit')) {
          map.addLayer({
            id: 'unclustered-hit',
            type: 'circle',
            source: 'yatrio-pois',
            filter: ['!', ['has', 'point_count']],
            paint: {
              'circle-radius': 16,
              'circle-opacity': 0.01,
            },
          });
        }

        setMapReady(true);
      };

      map.on('style.load', attachSourcesAndLayers);
      map.on('sourcedata', (e: any) => {
        if (e?.sourceId === 'yatrio-pois' && e?.isSourceLoaded) {
          refreshVisibleDomMarkers();
        }
      });
      map.on('idle', () => refreshVisibleDomMarkers());
      map.on('moveend', () => refreshVisibleDomMarkers());
      map.on('zoomend', () => refreshVisibleDomMarkers());

      map.on('click', 'clusters', async (e: maplibregl.MapLayerMouseEvent) => {
        const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
        const clusterId = features[0]?.properties?.cluster_id;
        const src = map.getSource('yatrio-pois') as maplibregl.GeoJSONSource | undefined;
        if (!src || clusterId === undefined) return;
        try {
          const expansionZoom = await src.getClusterExpansionZoom(clusterId);
          const coords = (features[0].geometry as GeoJSON.Point).coordinates as [number, number];
          map.easeTo({
            center: coords,
            zoom: Math.min(16, expansionZoom + 0.5),
            duration: prefersReducedMotion ? 0 : 450,
          });
        } catch {
          // Ignore cluster zoom failure
        }
      });

      map.on('mouseenter', 'clusters', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'clusters', () => {
        map.getCanvas().style.cursor = '';
      });

      map.on('error', (e: any) => {
        // Fallback only if primary style fails before ready
        if (!map.isStyleLoaded() && e?.error) {
          triggerFallback();
        }
      });

      mapRef.current = map;
    } catch {
      triggerFallback();
    }

    return () => {
      for (const mk of domMarkersRef.current.values()) mk.remove();
      domMarkersRef.current.clear();
      userLocMarkerRef.current?.remove();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Handle light/dark map theme swaps cleanly
  useEffect(() => {
    mapThemeRef.current = mapTheme;
    if (prevMapThemeRef.current === mapTheme) return;
    prevMapThemeRef.current = mapTheme;
    const map = mapRef.current;
    if (!map) return;
    const styleUrl = mapTheme === 'dark' ? DARK_STYLE_URL : LIGHT_STYLE_URL;
    for (const mk of domMarkersRef.current.values()) mk.remove();
    domMarkersRef.current.clear();
    setMapReady(false);
    map.setStyle(styleUrl, { diff: false });
  }, [mapTheme]);

  // Recenter when center props change significantly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasUsableCoordinates(center[0], center[1])) return;
    map.easeTo({
      center: [center[1], center[0]],
      zoom,
      duration: prefersReducedMotion ? 0 : 420,
    });
  }, [center[0], center[1], zoom, prefersReducedMotion]);

  // Sync markers, route & auto-fit bounds when data / fitKey updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    syncSourcesAndDomMarkers(map);

    const stops = validMarkers.filter((m) => m.markerKind !== 'unscheduled' && !m.isSecondaryLayer);
    const activeFitSig = fitKey || stops.map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join('|');
    const shouldFitNow =
      Boolean(fitKey && lastAppliedFitRef.current !== activeFitSig) ||
      Boolean(polylineRoute && !selectedMarkerId && lastAppliedFitRef.current !== activeFitSig);

    if (shouldFitNow && (stops.length > 0 || (dayRoutes && dayRoutes.some((r) => r.path.length > 0)))) {
      const pts: Array<[number, number]> = [];
      if (dayRoutes && dayRoutes.length > 0) {
        dayRoutes.forEach((seg) => seg.path.forEach(([lat, lng]) => pts.push([lng, lat])));
      } else if (customRouteGeometry && customRouteGeometry.length > 1) {
        customRouteGeometry.forEach(([lat, lng]) => pts.push([lng, lat]));
      }
      stops.forEach((s) => pts.push([s.lng, s.lat]));

      if (pts.length > 1) {
        const bounds = new maplibregl.LngLatBounds(pts[0], pts[0]);
        pts.forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, {
          padding: { top: 75, bottom: 55, left: 45, right: 55 },
          maxZoom: 15,
          duration: prefersReducedMotion ? 0 : 500,
        });
        lastAppliedFitRef.current = activeFitSig;
      } else if (pts.length === 1) {
        map.easeTo({
          center: pts[0],
          zoom: 14,
          duration: prefersReducedMotion ? 0 : 450,
        });
        lastAppliedFitRef.current = activeFitSig;
      }
    }

    const timer = setTimeout(() => refreshVisibleDomMarkers(), 90);
    return () => clearTimeout(timer);
  }, [
    mapReady,
    filteredMarkers,
    polylineRoute,
    customRouteGeometry,
    dayRoutes,
    fitKey,
    syncSourcesAndDomMarkers,
    refreshVisibleDomMarkers,
    validMarkers,
    prefersReducedMotion,
  ]);

  // Refresh marker styling on hover/selection change cleanly
  useEffect(() => {
    refreshVisibleDomMarkers();
  }, [selectedMarkerId, hoveredMarkerId, previewMarker?.id, refreshVisibleDomMarkers]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || filteredMarkers.length === 0) return;
    const bounds = new maplibregl.LngLatBounds(
      [filteredMarkers[0].lng, filteredMarkers[0].lat],
      [filteredMarkers[0].lng, filteredMarkers[0].lat]
    );
    filteredMarkers.forEach((m) => bounds.extend([m.lng, m.lat]));
    map.fitBounds(bounds, {
      padding: { top: 80, bottom: 60, left: 50, right: 55 },
      maxZoom: 15,
      duration: prefersReducedMotion ? 0 : 480,
    });
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map || !hasUsableCoordinates(center[0], center[1])) return;
    map.easeTo({
      center: [center[1], center[0]],
      zoom,
      duration: prefersReducedMotion ? 0 : 450,
    });
  };

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Location is not supported by your browser.');
      return;
    }
    setGeoMessage('Requesting current location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setGeoMessage(null);
        const map = mapRef.current;
        if (!map) return;
        if (!userLocMarkerRef.current) {
          const el = document.createElement('div');
          el.className = 'w-4 h-4 rounded-full bg-[#2563EB] border-2 border-white shadow-md ring-4 ring-[#2563EB]/30';
          userLocMarkerRef.current = new maplibregl.Marker({ element: el })
            .setLngLat([longitude, latitude])
            .addTo(map);
        } else {
          userLocMarkerRef.current.setLngLat([longitude, latitude]);
        }
        map.easeTo({ center: [longitude, latitude], zoom: 14, duration: 500 });
      },
      () => {
        setGeoMessage('Location permission denied. Destination map view kept.');
        setTimeout(() => setGeoMessage(null), 4000);
      },
      { timeout: 6000 }
    );
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && wrapperRef.current?.requestFullscreen) {
        await wrapperRef.current.requestFullscreen();
        setIsFullscreen(true);
        setTimeout(() => mapRef.current?.resize(), 180);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
        setTimeout(() => mapRef.current?.resize(), 180);
      } else {
        setIsFullscreen((prev) => !prev);
        setTimeout(() => mapRef.current?.resize(), 180);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
      setTimeout(() => mapRef.current?.resize(), 180);
    }
  };

  const previewSearchUrl = previewMarker
    ? previewMarker.googleMapsUrl ||
      buildGoogleMapsSearchUrl({
        name: previewMarker.title.replace(/\s*\(Available\)|\s*\(\d+(\.\d+)?\s*km\)/gi, '').trim(),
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
        name: previewMarker.title.replace(/\s*\(Available\)|\s*\(\d+(\.\d+)?\s*km\)/gi, '').trim(),
        address: previewMarker.address,
        city: previewMarker.city,
        state: previewMarker.state,
        country: previewMarker.country,
        lat: previewMarker.lat,
        lng: previewMarker.lng,
        travelMode: mapTransitLabelToGoogleMode(routeTravelMode),
      })
    : null;

  const isAddedToTrip =
    previewMarker &&
    addedSpotNames.some((n) => n.toLowerCase().trim() === previewMarker.title.toLowerCase().trim());

  const showOverlayFilters = showFilterBar && validMarkers.length >= 2;

  return (
    <div
      ref={wrapperRef}
      className={`relative overflow-hidden border border-border shadow-2 bg-surface ${
        isFullscreen ? 'fixed inset-0 z-50 h-screen w-screen rounded-none' : className
      }`}
    >
      <div ref={mapContainerRef} className="w-full h-full min-h-[280px]" />

      {/* Top Interactive Map Filter Toolbar */}
      {showOverlayFilters && (
        <div className="absolute top-3 left-3 right-14 z-10 flex flex-col gap-2 pointer-events-none">
          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
            <div className="relative flex-1 min-w-[175px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search map spots..."
                aria-label="Search locations on map"
                className="w-full pl-9 pr-7 py-2 rounded-xl bg-surface/95 dark:bg-surface-2/95 backdrop-blur-md border border-border text-sm font-medium text-text shadow-1 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear map search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-3 hover:text-text"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {hasScheduledMarkers && (
              <div className="inline-flex rounded-xl bg-surface/95 dark:bg-surface-2/95 backdrop-blur-md border border-border p-1 shadow-1 text-xs sm:text-[13px] font-bold">
                <button
                  type="button"
                  onClick={() => setScopeFilter('all')}
                  className={`px-3 py-1 rounded-lg transition-all ${
                    scopeFilter === 'all' ? 'bg-primary text-on-primary shadow-1' : 'text-text-secondary hover:text-text'
                  }`}
                >
                  All ({validMarkers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('scheduled')}
                  className={`px-3 py-1 rounded-lg transition-all ${
                    scopeFilter === 'scheduled' ? 'bg-[#0C2E25] dark:bg-accent text-white dark:text-on-accent shadow-1' : 'text-text-secondary hover:text-text'
                  }`}
                >
                  {hasExplicitScheduled ? 'Scheduled Only' : 'Saved Only'}
                </button>
              </div>
            )}

            {(hasStayFoodMarkers || onToggleHotelsAndFood) && (
              <button
                type="button"
                onClick={() => {
                  const next = !localShowStayFood;
                  setLocalShowStayFood(next);
                  onToggleHotelsAndFood?.(next);
                }}
                className={`px-3 py-2 rounded-xl border-2 backdrop-blur-md text-xs sm:text-[13px] font-bold flex items-center gap-1.5 shadow-1 transition-all ${
                  localShowStayFood
                    ? 'bg-info text-white border-info shadow-1'
                    : 'bg-surface/95 dark:bg-surface-2/95 text-text-secondary border-border hover:text-text'
                }`}
              >
                <BedDouble className="w-4 h-4" />
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Stays & Food</span>
              </button>
            )}
          </div>

          {/* Scrollable Category Pills */}
          {activeCategoryBuckets.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pointer-events-auto pb-0.5">
              {activeCategoryBuckets.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-full text-xs sm:text-[13px] font-bold whitespace-nowrap border-2 backdrop-blur-md shadow-sm transition-all ${
                    activeCategory === cat.id
                      ? 'bg-accent text-on-accent border-accent shadow-glow-accent'
                      : 'bg-surface/95 dark:bg-surface-2/95 text-text-secondary border-border hover:text-text'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Right-Side Modern Map Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <div className="flex flex-col rounded-2xl bg-surface/95 backdrop-blur-md border border-border shadow-2 overflow-hidden">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in"
            title="Zoom in"
            className="p-2 text-text hover:bg-surface-2 transition-colors border-b border-border"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out"
            title="Zoom out"
            className="p-2 text-text hover:bg-surface-2 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleGeolocate}
          aria-label="Use current location"
          title="Current location (asks permission)"
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          <LocateFixed className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Recenter destination"
          title="Recenter destination"
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          <Crosshair className="w-4 h-4" />
        </button>

        {filteredMarkers.length > 1 && (
          <button
            type="button"
            onClick={handleFitAll}
            aria-label="Fit all markers"
            title="Fit all markers on screen"
            className="px-2 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-[10px] font-bold text-text hover:text-primary transition-colors"
          >
            Fit
          </button>
        )}

        <button
          type="button"
          onClick={() => setMapTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          aria-label="Toggle light or dark map theme"
          title={`Switch to ${mapTheme === 'light' ? 'dark' : 'light'} map style`}
          className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
        >
          {mapTheme === 'light' ? (
            <Moon className="w-4 h-4 text-[#0E3B2F]" />
          ) : (
            <Sun className="w-4 h-4 text-[#FBBF24]" />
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

        {onSwitchToList && (
          <button
            type="button"
            onClick={onSwitchToList}
            aria-label="Switch to list view"
            title="List view"
            className="p-2 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-text hover:text-primary transition-colors"
          >
            <ListIcon className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Geolocation feedback */}
      {geoMessage && (
        <div className="absolute bottom-12 left-3 z-20 px-3 py-1.5 rounded-xl bg-[#0E3B2F]/90 text-white text-xs font-medium shadow-2">
          {geoMessage}
        </div>
      )}

      {/* Multi-Day Route Color Legend (All Days view) */}
      {dayRoutes && dayRoutes.length > 1 && !previewMarker && (
        <div className="absolute bottom-8 left-3 z-10 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-[10px] font-bold">
          {dayRoutes.map((seg) => (
            <span key={seg.dayNumber} className="inline-flex items-center gap-1 text-text">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span>Day {seg.dayNumber}</span>
            </span>
          ))}
        </div>
      )}

      {/* Route Distance & Geometry Pill */}
      {polylineRoute && (routeDistanceKm || customRouteGeometry) && !previewMarker && (
        <div className="hidden sm:flex items-center gap-2 absolute bottom-8 right-3 z-10 px-3 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-border shadow-2 text-[11px] font-semibold text-text">
          <Navigation className="w-3.5 h-3.5 text-[#E85D22]" />
          {routeDistanceKm !== undefined && (
            <span className="font-mono font-bold">{routeDistanceKm} km</span>
          )}
          {routeDurationMinutes !== undefined && (
            <span className="text-text-secondary">~{routeDurationMinutes} min</span>
          )}
          <span className="px-1.5 py-0.5 rounded bg-surface-2 text-[10px] text-text-3">
            {customRouteGeometry && customRouteGeometry.length > 1 ? 'Road Route' : 'Estimated Path'}
          </span>
        </div>
      )}

      {/* Floating Place Preview Card (Desktop Side Card / Mobile Bottom Sheet) */}
      {previewMarker && (
        <div className="absolute z-20 bottom-3 left-3 right-3 sm:right-auto sm:w-80 rounded-2xl bg-surface border border-border shadow-3 p-3.5 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-start gap-3">
            {previewMarker.image ? (
              <img
                src={previewMarker.image}
                alt={previewMarker.title.replace(/\s*\(Available\)/i, '').trim()}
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
                  {previewMarker.title.replace(/\s*\(Available\)/i, '').trim()}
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
                {previewMarker.distanceKm !== undefined && (
                  <span className="text-[10px] font-mono text-text-3">
                    {previewMarker.distanceKm} km
                  </span>
                )}
              </div>
            </div>
          </div>

          {previewMarker.description && (
            <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
              {previewMarker.description}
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
                className="px-2.5 py-1.5 rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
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
