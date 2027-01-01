import React, { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import maplibregl from 'maplibre-gl';
import {
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  Flame,
  Focus,
  Square,
  Loader2,
  Upload,
  Sparkles,
} from 'lucide-react';
import { MAP_STYLES, resolveMapStyle } from '../utils/mapStyles';
import { calcBearing } from '../utils/timelineParser';

let rtlPluginLoaded = false;
function ensureRtlPlugin() {
  if (rtlPluginLoaded) return;
  try {
    if (maplibregl.getRTLTextPluginStatus?.() === 'unavailable') {
      maplibregl.setRTLTextPlugin(
        'https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js',
        true
      );
    }
    rtlPluginLoaded = true;
  } catch {
    // Already registered
  }
}

export const VEHICLES = [
  { id: 'suv', label: 'جيب SUV', emoji: '🚙' },
  { id: 'sedan', label: 'سيدان', emoji: '🚗' },
  { id: 'sport', label: 'رياضية', emoji: '🏎️' },
  { id: 'van', label: 'فان رحلات', emoji: '🚐' },
  { id: 'plane', label: 'طائرة', emoji: '✈️' },
  { id: 'bike', label: 'دراجة', emoji: '🏍️' },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

function formatArabicDate(ms) {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

function drawTravelBoastVehicle(ctx, x, y, bearingDeg, vehicleId, routeColor, scale = 1.0) {
  const s = 26 * scale;
  ctx.save();
  ctx.translate(x, y);

  // Soft ground shadow
  ctx.save();
  ctx.translate(0, s * 0.42);
  ctx.scale(1.15, 0.48);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.fill();
  ctx.restore();

  if (vehicleId === 'plane') {
    ctx.rotate((bearingDeg * Math.PI) / 180);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.05);
    ctx.lineTo(s * 0.2, -s * 0.25);
    ctx.lineTo(s * 1.05, s * 0.15);
    ctx.lineTo(s * 1.05, s * 0.38);
    ctx.lineTo(s * 0.2, s * 0.18);
    ctx.lineTo(s * 0.15, s * 0.72);
    ctx.lineTo(s * 0.48, s * 0.92);
    ctx.lineTo(s * 0.48, s * 1.05);
    ctx.lineTo(0, s * 0.88);
    ctx.lineTo(-s * 0.48, s * 1.05);
    ctx.lineTo(-s * 0.48, s * 0.92);
    ctx.lineTo(-s * 0.15, s * 0.72);
    ctx.lineTo(-s * 0.2, s * 0.18);
    ctx.lineTo(-s * 1.05, s * 0.38);
    ctx.lineTo(-s * 1.05, s * 0.15);
    ctx.lineTo(-s * 0.2, -s * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = routeColor || '#dc2626';
    ctx.fillRect(-s * 0.08, -s * 0.55, s * 0.16, s * 1.25);
    ctx.restore();
    return;
  }

  const rad = ((bearingDeg - 90) * Math.PI) / 180;
  const goingLeft = Math.cos(rad) < 0;
  const tilt = Math.sin(rad) * 0.24;

  if (goingLeft) {
    ctx.scale(-1, 1);
    ctx.rotate(-tilt);
  } else {
    ctx.rotate(tilt);
  }

  const bodyMain =
    vehicleId === 'suv'
      ? '#b91c1c'
      : vehicleId === 'sport'
      ? '#dc2626'
      : vehicleId === 'van'
      ? '#0284c7'
      : vehicleId === 'bike'
      ? '#d97706'
      : '#2563eb';
  const bodyTop =
    vehicleId === 'suv'
      ? '#ef4444'
      : vehicleId === 'sport'
      ? '#f87171'
      : vehicleId === 'van'
      ? '#38bdf8'
      : vehicleId === 'bike'
      ? '#fbbf24'
      : '#60a5fa';

  if (vehicleId === 'bike') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-s * 0.55, s * 0.28, s * 0.26, 0, Math.PI * 2);
    ctx.arc(s * 0.58, s * 0.28, s * 0.26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bodyMain;
    ctx.beginPath();
    ctx.roundRect(-s * 0.6, -s * 0.22, s * 1.15, s * 0.44, s * 0.18);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(s * 0.56, -s * 0.04, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-s * 0.55, s * 0.32, s * 0.24, 0, Math.PI * 2);
  ctx.arc(s * 0.55, s * 0.32, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(-s * 0.55, s * 0.32, s * 0.1, 0, Math.PI * 2);
  ctx.arc(s * 0.55, s * 0.32, s * 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = bodyMain;
  ctx.beginPath();
  ctx.roundRect(-s * 0.95, -s * 0.15, s * 1.9, s * 0.52, s * 0.14);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#450a0a';
  ctx.stroke();

  const cabinHeight = vehicleId === 'sport' ? s * 0.32 : vehicleId === 'van' ? s * 0.55 : s * 0.46;
  const cabinLeft = vehicleId === 'van' ? -s * 0.88 : -s * 0.72;
  const cabinWidth = vehicleId === 'van' ? s * 1.56 : s * 1.24;

  ctx.fillStyle = bodyTop;
  ctx.beginPath();
  ctx.roundRect(cabinLeft, -s * 0.15 - cabinHeight, cabinWidth, cabinHeight + s * 0.08, s * 0.14);
  ctx.fill();
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(cabinLeft + s * 0.12, -s * 0.12 - cabinHeight + s * 0.08, cabinWidth * 0.44, cabinHeight * 0.65, 3);
  ctx.roundRect(
    cabinLeft + cabinWidth * 0.62,
    -s * 0.12 - cabinHeight + s * 0.08,
    cabinWidth * 0.32,
    cabinHeight * 0.65,
    3
  );
  ctx.fill();

  if (vehicleId === 'suv') {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cabinLeft + s * 0.12, -s * 0.17 - cabinHeight);
    ctx.lineTo(cabinLeft + cabinWidth - s * 0.16, -s * 0.17 - cabinHeight);
    ctx.stroke();
  }

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.roundRect(s * 0.8, -s * 0.06, s * 0.18, s * 0.16, 2);
  ctx.fill();

  ctx.fillStyle = '#fca5a5';
  ctx.beginPath();
  ctx.roundRect(-s * 0.96, -s * 0.06, s * 0.12, s * 0.16, 2);
  ctx.fill();

  ctx.restore();
}

function drawFloatingKmPill(ctx, x, y, kmValue, pillColor = '#dc2626', scale = 1.0) {
  const text = `${Math.round(kmValue).toLocaleString('en-US')} km`;
  ctx.save();
  ctx.font = `900 ${Math.round(13 * scale)}px Cairo, sans-serif`;
  const metrics = ctx.measureText(text);
  const padX = 10 * scale;
  const w = metrics.width + padX * 2;
  const h = 24 * scale;
  const rx = x - w / 2;
  const ry = y;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.roundRect(rx, ry + 2, w, h, h / 2);
  ctx.fill();

  ctx.fillStyle = pillColor;
  ctx.beginPath();
  ctx.roundRect(rx, ry, w, h, h / 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'ltr';
  ctx.fillText(text, x, ry + h / 2 + 0.5);
  ctx.restore();
}

const MapStage = forwardRef(function MapStage(
  {
    hasData,
    onRequestUpload,
    onRequestDemo,
    points,
    mapStyleId,
    onMapStyleChange,
    routeColor,
    routeWidth,
    trailMode,
    cameraMode,
    vehicleId,
    vehicleScale,
    aspectRatio,
    tripTitle,
    showFloatingKm,
    showTitleOnVideo,
    showHeatmap,
    onToggleHeatmap,
    isPlaying,
    progress,
    onProgressChange,
    onPlaybackEnd,
    durationSec,
    speedMultiplier,
    isRecording,
    onRecordingChange,
  },
  ref
) {
  const containerRef = useRef(null);
  const stageWrapperRef = useRef(null);
  const mapRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  const [styleLoading, setStyleLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [styleVersion, setStyleVersion] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [finaleActive, setFinaleActive] = useState(false);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const smoothCamRef = useRef({ lng: null, lat: null, bearing: 0, zoom: null });
  const currentStateRef = useRef({
    lng: 44.5,
    lat: 24.5,
    bearing: 90,
    cumKm: 0,
    timeMs: 0,
    idx: 0,
  });

  const latestPropsRef = useRef({ points, routeColor, routeWidth, trailMode, showHeatmap });
  latestPropsRef.current = { points, routeColor, routeWidth, trailMode, showHeatmap };

  const mediaRecorderRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordCanvasRef = useRef(null);
  const fallbackUsedRef = useRef(new Set());
  const styleTimeoutRef = useRef(null);

  const sampleRoute = useCallback(
    (p) => {
      if (!points || points.length === 0) return null;
      if (points.length === 1) {
        return { lng: points[0].lng, lat: points[0].lat, bearing: 90, cumKm: 0, timeMs: points[0].timeMs, idx: 0 };
      }

      const clamped = Math.max(0, Math.min(1, p));
      const totalPace = points[points.length - 1].cumPace || 0;

      let idx = 0;
      let segT = 0;

      if (totalPace > 0.0001) {
        const target = clamped * totalPace;
        let lo = 0;
        let hi = points.length - 1;
        while (lo < hi - 1) {
          const mid = (lo + hi) >> 1;
          if (points[mid].cumPace <= target) lo = mid;
          else hi = mid;
        }
        idx = lo;
        const v1 = points[lo].cumPace;
        const v2 = points[hi].cumPace;
        segT = v2 > v1 ? (target - v1) / (v2 - v1) : 0;
      } else {
        const f = clamped * (points.length - 1);
        idx = Math.min(points.length - 2, Math.floor(f));
        segT = f - idx;
      }

      const p1 = points[idx];
      const p2 = points[Math.min(points.length - 1, idx + 1)];
      const lng = lerp(p1.lng, p2.lng, segT);
      const lat = lerp(p1.lat, p2.lat, segT);
      const timeMs = Math.round(lerp(p1.timeMs, p2.timeMs, segT));
      const cumKm = lerp(p1.cumKm, p2.cumKm, segT);

      const lookIdx = Math.min(points.length - 1, idx + 2);
      const bearing = calcBearing(lat, lng, points[lookIdx].lat, points[lookIdx].lng);

      return { lng, lat, bearing, cumKm, timeMs, idx };
    },
    [points]
  );

  // Guaranteed idempotent layer attachment — safe to call on style.load OR on demand
  const attachOverlayLayers = useCallback((map) => {
    if (!map) return false;
    const { points: pts, routeColor: color, routeWidth: width, trailMode: tMode, showHeatmap: heat } =
      latestPropsRef.current;

    try {
      if (!map.getSource('route-bg')) {
        map.addSource('route-bg', {
          type: 'geojson',
          data: {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: tMode === 'comet' || !pts || pts.length < 2 ? [] : pts.map((p) => [p.lng, p.lat]),
            },
          },
        });
      }
      if (!map.getLayer('route-bg-layer')) {
        map.addLayer({
          id: 'route-bg-layer',
          type: 'line',
          source: 'route-bg',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#64748b',
            'line-width': Math.max(2.5, width - 1.5),
            'line-opacity': 0.28,
            'line-dasharray': [2, 2],
          },
        });
      }

      if (!map.getSource('route-active')) {
        map.addSource('route-active', {
          type: 'geojson',
          data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } },
        });
      }
      if (!map.getLayer('route-casing-layer')) {
        map.addLayer({
          id: 'route-casing-layer',
          type: 'line',
          source: 'route-active',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#ffffff',
            'line-width': width + 3,
            'line-opacity': 0.72,
          },
        });
      }
      if (!map.getLayer('route-active-layer')) {
        map.addLayer({
          id: 'route-active-layer',
          type: 'line',
          source: 'route-active',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': color,
            'line-width': width,
            'line-opacity': 0.98,
          },
        });
      }

      if (!map.getSource('route-heat')) {
        const features = [];
        if (pts && pts.length) {
          const step = Math.max(1, Math.floor(pts.length / 2200));
          for (let i = 0; i < pts.length; i += step) {
            features.push({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [pts[i].lng, pts[i].lat] },
              properties: {},
            });
          }
        }
        map.addSource('route-heat', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features },
        });
      }
      if (!map.getLayer('route-heat-layer')) {
        map.addLayer({
          id: 'route-heat-layer',
          type: 'heatmap',
          source: 'route-heat',
          layout: { visibility: heat ? 'visible' : 'none' },
          paint: {
            'heatmap-weight': 1,
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 14, 2.2],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 14, 14, 26],
            'heatmap-opacity': 0.78,
            'heatmap-color': [
              'interpolate',
              ['linear'],
              ['heatmap-density'],
              0, 'rgba(0,0,0,0)',
              0.2, '#38bdf8',
              0.45, '#10b981',
              0.7, '#facc15',
              1, '#ef4444',
            ],
          },
        });
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    ensureRtlPlugin();

    let cancelled = false;
    (async () => {
      setStyleLoading(true);
      const initialStyle = await resolveMapStyle(mapStyleId, false);
      if (cancelled || !containerRef.current) return;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: initialStyle,
        center: [44.2, 24.8],
        zoom: 5.2,
        pitch: 18,
        bearing: 0,
        antialias: true,
        preserveDrawingBuffer: true,
      });

      const handleStyleReady = () => {
        if (styleTimeoutRef.current) {
          clearTimeout(styleTimeoutRef.current);
          styleTimeoutRef.current = null;
        }
        attachOverlayLayers(map);
        setStyleLoading(false);
        setMapReady(true);
        setStyleVersion((v) => v + 1);
      };

      map.on('style.load', handleStyleReady);

      map.on('error', async (e) => {
        const msg = String(e?.error?.message || '');
        const activeId = map._currentStyleId || 'travel';
        if (
          (msg.includes('openfreemap') || msg.includes('Failed to fetch') || msg.includes('AJAXError')) &&
          !fallbackUsedRef.current.has(activeId) &&
          ['travel', 'streets', 'dark'].includes(activeId)
        ) {
          fallbackUsedRef.current.add(activeId);
          const safeRaster = await resolveMapStyle(activeId, true);
          map.setStyle(safeRaster, { diff: false });
        }
      });

      map._currentStyleId = mapStyleId;
      mapRef.current = map;

      // Safety timeout so loading spinner can NEVER get stuck on initial load
      styleTimeoutRef.current = setTimeout(() => {
        if (mapRef.current) {
          attachOverlayLayers(mapRef.current);
          setStyleLoading(false);
          setMapReady(true);
          setStyleVersion((v) => v + 1);
        }
      }, 3000);
    })();

    return () => {
      cancelled = true;
      if (styleTimeoutRef.current) clearTimeout(styleTimeoutRef.current);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Switch map styles using diff: false so MapLibre v4 ALWAYS reloads cleanly & fires style.load!
  useEffect(() => {
    const map = mapRef.current;
    if (!map || map._currentStyleId === mapStyleId) return;
    let cancelled = false;
    (async () => {
      setStyleLoading(true);
      if (styleTimeoutRef.current) clearTimeout(styleTimeoutRef.current);

      const forceRaster = fallbackUsedRef.current.has(mapStyleId);
      const nextStyle = await resolveMapStyle(mapStyleId, forceRaster);
      if (cancelled || !mapRef.current) return;

      map._currentStyleId = mapStyleId;
      map.setStyle(nextStyle, { diff: false });

      // Bulletproof fallback watcher in case browser caches tiles synchronously
      styleTimeoutRef.current = setTimeout(() => {
        if (!cancelled && mapRef.current) {
          attachOverlayLayers(mapRef.current);
          setStyleLoading(false);
          setStyleVersion((v) => v + 1);
        }
      }, 1600);
    })();

    return () => {
      cancelled = true;
    };
  }, [mapStyleId, attachOverlayLayers]);

  // Update route paint dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('route-active-layer')) {
      map.setPaintProperty('route-active-layer', 'line-color', routeColor);
      map.setPaintProperty('route-active-layer', 'line-width', routeWidth);
    }
    if (map.getLayer('route-casing-layer')) {
      map.setPaintProperty('route-casing-layer', 'line-width', routeWidth + 3);
    }
  }, [routeColor, routeWidth, mapReady, styleVersion]);

  // Toggle heatmap layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('route-heat-layer')) {
      map.setLayoutProperty('route-heat-layer', 'visibility', showHeatmap ? 'visible' : 'none');
    }
  }, [showHeatmap, mapReady, styleVersion]);

  const fitRouteBounds = useCallback(
    (duration = 1000) => {
      const map = mapRef.current;
      if (!map || !points || points.length < 2) return;
      const bounds = new maplibregl.LngLatBounds();
      points.forEach((p) => bounds.extend([p.lng, p.lat]));
      map.fitBounds(bounds, {
        padding: { top: 70, bottom: 70, left: 55, right: 55 },
        maxZoom: 14.5,
        duration,
        pitch: cameraMode === 'travel' ? 22 : cameraMode === 'follow3d' ? 40 : 0,
        bearing: 0,
      });
    },
    [points, cameraMode]
  );

  // Sync background route & heatmap when points or trailMode change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!map.getSource('route-bg')) attachOverlayLayers(map);

    const bgSrc = map.getSource('route-bg');
    if (bgSrc) {
      bgSrc.setData({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: !points || points.length < 2 || trailMode === 'comet' ? [] : points.map((p) => [p.lng, p.lat]),
        },
      });
    }

    const heatSrc = map.getSource('route-heat');
    if (heatSrc) {
      const features = [];
      if (points && points.length > 0) {
        const step = Math.max(1, Math.floor(points.length / 2200));
        for (let i = 0; i < points.length; i += step) {
          features.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [points[i].lng, points[i].lat] },
            properties: {},
          });
        }
      }
      heatSrc.setData({ type: 'FeatureCollection', features });
    }

    if (!points || points.length === 0) {
      const activeSrc = map.getSource('route-active');
      if (activeSrc) {
        activeSrc.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: [] } });
      }
      setFinaleActive(false);
      return;
    }

    smoothCamRef.current = { lng: points[0].lng, lat: points[0].lat, bearing: 0, zoom: null };
    setFinaleActive(false);
    fitRouteBounds(850);
  }, [points, trailMode, mapReady, fitRouteBounds, attachOverlayLayers]);

  // Resize map smoothly on aspectRatio/fullscreen change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => map.resize(), 140);
    return () => clearTimeout(t);
  }, [aspectRatio, isFullscreen]);

  const computeFollowZoom = useCallback(() => {
    if (!points || points.length < 2) return 11;
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    for (const p of points) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    }
    const spanDeg = Math.max(maxLat - minLat, maxLng - minLng);
    if (spanDeg > 6) return 6.7;
    if (spanDeg > 2.5) return 7.8;
    if (spanDeg > 0.8) return 9.6;
    if (spanDeg > 0.25) return 11.4;
    return 13.0;
  }, [points]);

  // Render 60fps overlay canvas (3D Vehicle + TravelBoast floating red Km pill)
  const renderOverlayFrame = useCallback(() => {
    const map = mapRef.current;
    const overlay = overlayCanvasRef.current;
    if (!map || !overlay) return;

    const mapCanvas = map.getCanvas();
    const dpr = window.devicePixelRatio || 1;
    const w = mapCanvas.clientWidth;
    const h = mapCanvas.clientHeight;
    if (w === 0 || h === 0) return;

    if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
      overlay.width = Math.round(w * dpr);
      overlay.height = Math.round(h * dpr);
    }

    const ctx = overlay.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!hasData || !points || points.length === 0) return;

    const st = currentStateRef.current;
    const projected = map.project([st.lng, st.lat]);
    const relativeBearing = (st.bearing - map.getBearing() + 360) % 360;

    if (!finaleActive) {
      drawTravelBoastVehicle(ctx, projected.x, projected.y, relativeBearing, vehicleId, routeColor, vehicleScale);
    }

    if (showFloatingKm) {
      if (finaleActive) {
        drawFloatingKmPill(ctx, w - 74, h - 42, st.cumKm, routeColor, 1.15);
      } else {
        drawFloatingKmPill(ctx, projected.x, projected.y + 26 * vehicleScale, st.cumKm, routeColor, 1.0);
      }
    }

    // Composite frame onto MediaRecorder canvas if recording
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording' && recordCanvasRef.current) {
      const rc = recordCanvasRef.current;
      if (rc.width !== mapCanvas.width || rc.height !== mapCanvas.height) {
        rc.width = mapCanvas.width;
        rc.height = mapCanvas.height;
      }
      const rctx = rc.getContext('2d');
      rctx.clearRect(0, 0, rc.width, rc.height);
      try {
        rctx.drawImage(mapCanvas, 0, 0, rc.width, rc.height);
      } catch {
        // ignore transient WebGL read error
      }
      rctx.drawImage(overlay, 0, 0, rc.width, rc.height);

      if (showTitleOnVideo && tripTitle) {
        rctx.save();
        rctx.font = `900 ${Math.round(22 * dpr)}px Cairo, sans-serif`;
        rctx.textAlign = 'center';
        rctx.direction = 'rtl';
        const tw = rctx.measureText(tripTitle).width + 36 * dpr;
        const th = 42 * dpr;
        rctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        rctx.beginPath();
        rctx.roundRect((rc.width - tw) / 2, 16 * dpr, tw, th, th / 2);
        rctx.fill();
        rctx.fillStyle = '#ffffff';
        rctx.fillText(tripTitle, rc.width / 2, 44 * dpr);
        rctx.restore();
      }
    }
  }, [hasData, points, vehicleId, vehicleScale, routeColor, showFloatingKm, finaleActive, showTitleOnVideo, tripTitle]);

  // Sync map trail & smooth camera to progress
  const syncMapToProgress = useCallback(
    (p, dtSec = 0.016, moveCamera = true) => {
      const map = mapRef.current;
      if (!map || !mapReady || !hasData || !points || points.length === 0) {
        renderOverlayFrame();
        return;
      }

      // Self-heal if style just finished reloading
      if (!map.getSource('route-active')) {
        attachOverlayLayers(map);
      }

      const sample = sampleRoute(p);
      if (!sample) return;
      currentStateRef.current = sample;

      const totalPts = points.length;
      let startIdx = 0;
      if (trailMode === 'comet') {
        const tailLen = Math.max(18, Math.min(120, Math.round(totalPts * 0.1)));
        startIdx = Math.max(0, sample.idx - tailLen);
      }

      const trailCoords = [];
      for (let i = startIdx; i <= sample.idx; i++) {
        trailCoords.push([points[i].lng, points[i].lat]);
      }
      trailCoords.push([sample.lng, sample.lat]);

      const activeSrc = map.getSource('route-active');
      if (activeSrc) {
        activeSrc.setData({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: trailCoords },
        });
      }

      if (moveCamera && (cameraMode === 'travel' || cameraMode === 'follow3d')) {
        const cam = smoothCamRef.current;
        const targetZoom = computeFollowZoom();
        const smoothFactor = 1 - Math.exp(-4.2 * Math.max(0.008, dtSec));
        const bearingFactor = 1 - Math.exp(-2.2 * Math.max(0.008, dtSec));

        if (cam.lng === null) {
          cam.lng = sample.lng;
          cam.lat = sample.lat;
          cam.bearing = cameraMode === 'follow3d' ? sample.bearing : 0;
          cam.zoom = targetZoom;
        } else {
          cam.lng = lerp(cam.lng, sample.lng, smoothFactor);
          cam.lat = lerp(cam.lat, sample.lat, smoothFactor);
          cam.zoom = lerp(cam.zoom ?? targetZoom, targetZoom, smoothFactor * 0.5);
          cam.bearing = cameraMode === 'follow3d' ? lerpAngle(cam.bearing, sample.bearing, bearingFactor) : 0;
        }

        map.jumpTo({
          center: [cam.lng, cam.lat],
          zoom: cam.zoom,
          pitch: cameraMode === 'travel' ? 32 : 50,
          bearing: cameraMode === 'travel' ? 0 : cam.bearing,
        });
      }

      renderOverlayFrame();
    },
    [hasData, points, mapReady, sampleRoute, trailMode, cameraMode, computeFollowZoom, renderOverlayFrame, attachOverlayLayers]
  );

  // Redraw overlay whenever user pans/zooms
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const onRender = () => renderOverlayFrame();
    map.on('render', onRender);
    return () => map.off('render', onRender);
  }, [mapReady, renderOverlayFrame]);

  // Re-sync trail immediately on scrub OR right after switching map style!
  useEffect(() => {
    if (mapReady) {
      if (progress < 0.99) setFinaleActive(false);
      syncMapToProgress(progressRef.current, 0.05, !isPlaying && cameraMode !== 'overview' && progressRef.current > 0);
    }
  }, [progress, isPlaying, mapReady, styleVersion, trailMode, syncMapToProgress, cameraMode]);

  // 60fps playback loop with TravelBoast finale zoom-out
  useEffect(() => {
    if (!isPlaying || !hasData || !points || points.length < 2) return;
    setFinaleActive(false);

    let rafId = null;
    let lastTs = performance.now();

    const tick = (now) => {
      const dtSec = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;

      const effectiveDuration = Math.max(6, durationSec / speedMultiplier);
      const nextP = progressRef.current + dtSec / effectiveDuration;

      if (nextP >= 1) {
        progressRef.current = 1;
        syncMapToProgress(1, dtSec, false);
        onProgressChange(1);
        setFinaleActive(true);
        fitRouteBounds(1900);
        setTimeout(() => {
          onPlaybackEnd();
        }, 2100);
        return;
      }

      progressRef.current = nextP;
      syncMapToProgress(nextP, dtSec, true);
      onProgressChange(nextP);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, hasData, points, durationSec, speedMultiplier, syncMapToProgress, onProgressChange, onPlaybackEnd, fitRouteBounds]);

  // Video Recorder
  const beginRecording = () => {
    const map = mapRef.current;
    if (!map) return;

    const mapCanvas = map.getCanvas();
    const recCanvas = document.createElement('canvas');
    recCanvas.width = mapCanvas.width;
    recCanvas.height = mapCanvas.height;
    recordCanvasRef.current = recCanvas;

    const stream = recCanvas.captureStream(30);
    const mimeTypes = [
      'video/mp4;codecs=avc1',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeTypes.find((m) => window.MediaRecorder?.isTypeSupported(m)) || 'video/webm';

    try {
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 7_000_000,
      });
      recordChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordChunksRef.current, { type: mimeType });
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `masarak-travel-${Date.now()}.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        onRecordingChange(false);
      };
      recorder.start(250);
      mediaRecorderRef.current = recorder;
      onRecordingChange(true);
    } catch {
      alert('متصفحك لم يسمح بتسجيل الفيديو مباشرة. جرّب Chrome أو Edge على الكمبيوتر.');
      onRecordingChange(false);
    }
  };

  const finishRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  useImperativeHandle(ref, () => ({
    flyTo(lng, lat, zoom = 15) {
      mapRef.current?.flyTo({ center: [lng, lat], zoom, pitch: 35, duration: 1200 });
    },
    fitBounds() {
      fitRouteBounds(900);
    },
    startRecording() {
      beginRecording();
    },
    stopRecording() {
      finishRecording();
    },
  }));

  const toggleFullscreen = () => {
    if (!stageWrapperRef.current) return;
    if (!document.fullscreenElement) {
      stageWrapperRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const aspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] h-[72vh] max-h-[760px] mx-auto'
      : aspectRatio === '1:1'
      ? 'aspect-square h-[70vh] max-h-[700px] mx-auto'
      : 'w-full h-[64vh] min-h-[430px] max-h-[740px]';

  const currentSample = hasData ? sampleRoute(progress) || { cumKm: 0, timeMs: 0 } : null;

  return (
    <div
      ref={stageWrapperRef}
      className={`relative rounded-3xl overflow-hidden border border-slate-800/90 bg-slate-900 shadow-2xl transition-all duration-300 ${
        isFullscreen ? 'w-screen h-screen rounded-none' : aspectClass
      }`}
    >
      {/* MapLibre Canvas */}
      <div ref={containerRef} className="w-full h-full" />

      {/* 60fps Vehicle & TravelBoast Floating Km Pill Overlay */}
      <canvas ref={overlayCanvasRef} className="pointer-events-none absolute inset-0 w-full h-full z-10" />

      {/* Empty Welcome Card when no file is loaded yet */}
      {!hasData && !styleLoading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-[2px]">
          <div className="bg-slate-950/90 border border-slate-700/80 rounded-3xl p-6 sm:p-7 max-w-md w-full text-center shadow-2xl space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
              <Upload className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">ارفع ملف التايم لاين الخاص بك</h2>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                اسحب ملف <span className="text-slate-200 font-bold">Timeline.json</span> أو{' '}
                <span className="text-slate-200 font-bold">GPX</span> للبدء. تُعالج بياناتك داخل جهازك فقط بخصوصية 100%.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                onClick={onRequestUpload}
                className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition shadow-lg shadow-rose-600/25"
              >
                <Upload className="w-4 h-4" />
                اختيار ملف من جهازي
              </button>
              <button
                onClick={onRequestDemo}
                className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold transition"
              >
                <Sparkles className="w-4 h-4" />
                مسار تجريبي
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Subtle Loading Pill during style switch */}
      {styleLoading && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="flex items-center gap-2 bg-slate-950/90 text-white text-xs font-bold px-4 py-2 rounded-full border border-slate-700 shadow-lg">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
            جاري تبديل الخريطة...
          </div>
        </div>
      )}

      {/* Floating Map Style Switcher (Top Center) */}
      <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 bg-slate-950/82 backdrop-blur-xl p-1.5 rounded-2xl border border-white/10 shadow-xl max-w-[94%] overflow-x-auto">
        {MAP_STYLES.map((st) => (
          <button
            key={st.id}
            onClick={() => onMapStyleChange(st.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all ${
              mapStyleId === st.id
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span>{st.icon}</span>
            <span>{st.label}</span>
          </button>
        ))}
      </div>

      {/* Optional Video Title Banner */}
      {hasData && showTitleOnVideo && tripTitle && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="bg-slate-950/75 backdrop-blur-md text-white px-5 py-1.5 rounded-full text-sm sm:text-base font-black border border-white/15 shadow-lg">
            {tripTitle}
          </div>
        </div>
      )}

      {/* Live Date Pill */}
      {hasData && currentSample?.timeMs > 0 && !finaleActive && (
        <div className="absolute bottom-4 right-4 z-20 bg-slate-950/75 backdrop-blur-md text-slate-200 px-3 py-1 rounded-full text-[11px] font-bold border border-white/10 pointer-events-none">
          {formatArabicDate(currentSample.timeMs)}
        </div>
      )}

      {/* Recording Indicator */}
      {isRecording && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-rose-600 text-white px-4 py-1.5 rounded-full text-xs font-extrabold shadow-xl animate-pulse">
          <span className="w-2.5 h-2.5 rounded-full bg-white" />
          جاري تسجيل الفيديو...
          <button
            onClick={finishRecording}
            className="mr-1 bg-black/25 hover:bg-black/40 px-2.5 py-0.5 rounded-full flex items-center gap-1"
          >
            <Square className="w-3 h-3 fill-current" />
            إيقاف وحفظ
          </button>
        </div>
      )}

      {/* Floating Map Controls (Bottom Left) */}
      <div className="absolute bottom-4 left-3.5 z-20 flex flex-col gap-1 bg-slate-950/80 backdrop-blur-xl p-1.5 rounded-2xl border border-white/10 shadow-lg">
        <button
          onClick={() => mapRef.current?.zoomIn()}
          title="تكبير"
          className="p-2 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white transition"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          onClick={() => mapRef.current?.zoomOut()}
          title="تصغير"
          className="p-2 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white transition"
        >
          <Minus className="w-4 h-4" />
        </button>
        <div className="h-px bg-white/10 my-0.5" />
        {hasData && (
          <>
            <button
              onClick={() => fitRouteBounds(900)}
              title="عرض كامل المسار"
              className="p-2 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white transition"
            >
              <Focus className="w-4 h-4" />
            </button>
            <button
              onClick={onToggleHeatmap}
              title="الخريطة الحرارية"
              className={`p-2 rounded-xl transition ${
                showHeatmap ? 'bg-amber-500/25 text-amber-400' : 'text-slate-200 hover:bg-white/10 hover:text-amber-300'
              }`}
            >
              <Flame className="w-4 h-4" />
            </button>
          </>
        )}
        <button
          onClick={toggleFullscreen}
          title="ملء الشاشة"
          className="p-2 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white transition"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
});

export default MapStage;
