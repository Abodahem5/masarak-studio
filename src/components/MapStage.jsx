import React, { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import maplibregl from 'maplibre-gl';
import {
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  Compass,
  Flame,
  Focus,
  Video,
  Square,
} from 'lucide-react';
import { MAP_STYLES, ALL_BASE_LAYER_IDS, buildUnifiedMapStyle } from '../utils/mapStyles';
import { calcBearing } from '../utils/timelineParser';

export const VEHICLES = [
  { id: 'suv', label: 'SUV', emoji: '🚙', color: '#10b981' },
  { id: 'sedan', label: 'سيدان', emoji: '🚗', color: '#3b82f6' },
  { id: 'sport', label: 'رياضية', emoji: '🏎️', color: '#ef4444' },
  { id: 'bike', label: 'دراجة', emoji: '🏍️', color: '#f59e0b' },
  { id: 'plane', label: 'طائرة', emoji: '✈️', color: '#06b6d4' },
  { id: 'walk', label: 'مشي', emoji: '🚶', color: '#a855f7' },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

function formatArabicDateTime(ms) {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function drawVehicleOnCanvas(ctx, x, y, angleDeg, vehicleId, size = 34) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angleDeg * Math.PI) / 180);

  // Outer glow halo
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
  ctx.fill();

  // White badge disc
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#34d399';
  ctx.stroke();

  // Sleek top-down vehicle arrow/body pointing UP (0 deg = North)
  if (vehicleId === 'plane') {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.34);
    ctx.lineTo(size * 0.1, -size * 0.06);
    ctx.lineTo(size * 0.36, size * 0.06);
    ctx.lineTo(size * 0.36, size * 0.14);
    ctx.lineTo(size * 0.08, size * 0.08);
    ctx.lineTo(size * 0.06, size * 0.28);
    ctx.lineTo(size * 0.18, size * 0.34);
    ctx.lineTo(0, size * 0.28);
    ctx.lineTo(-size * 0.18, size * 0.34);
    ctx.lineTo(-size * 0.06, size * 0.28);
    ctx.lineTo(-size * 0.08, size * 0.08);
    ctx.lineTo(-size * 0.36, size * 0.14);
    ctx.lineTo(-size * 0.36, size * 0.06);
    ctx.lineTo(-size * 0.1, -size * 0.06);
    ctx.closePath();
    ctx.fill();
  } else {
    const colorMap = {
      suv: '#10b981',
      sedan: '#3b82f6',
      sport: '#ef4444',
      bike: '#f59e0b',
      walk: '#a855f7',
    };
    const bodyColor = colorMap[vehicleId] || '#10b981';
    const w = vehicleId === 'bike' ? size * 0.18 : size * 0.28;
    const h = size * 0.56;

    // Car body
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 5);
    ctx.fill();

    // Windshield
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-w * 0.36, -h * 0.22, w * 0.72, h * 0.22, 2);
    ctx.fill();

    // Headlights
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-w * 0.38, -h / 2, w * 0.22, 2.5);
    ctx.fillRect(w * 0.16, -h / 2, w * 0.22, 2.5);
  }

  ctx.restore();
}

const MapStage = forwardRef(function MapStage(
  {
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
    showHud,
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
    topPlaces,
    customNames,
  },
  ref
) {
  const containerRef = useRef(null);
  const stageWrapperRef = useRef(null);
  const mapRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Smooth animation state stored in refs for 60fps zero-re-render performance
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const smoothCamRef = useRef({ lng: null, lat: null, bearing: 0 });
  const currentStateRef = useRef({
    lng: 43.9527,
    lat: 26.3967,
    bearing: 0,
    cumKm: 0,
    timeMs: 0,
  });

  // Recording refs
  const mediaRecorderRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordCanvasRef = useRef(null);

  // Helper: sample route by normalized progress [0..1] based on cumulative distance
  const sampleRoute = useCallback(
    (p) => {
      if (!points || points.length === 0) return null;
      if (points.length === 1) {
        return { lng: points[0].lng, lat: points[0].lat, bearing: 0, cumKm: 0, timeMs: points[0].timeMs, idx: 0 };
      }
      const totalKm = points[points.length - 1].cumKm || 0;
      const clamped = Math.max(0, Math.min(1, p));

      let idx = 0;
      let segT = 0;

      if (totalKm > 0.001) {
        const targetKm = clamped * totalKm;
        // Binary search
        let lo = 0;
        let hi = points.length - 1;
        while (lo < hi - 1) {
          const mid = (lo + hi) >> 1;
          if (points[mid].cumKm <= targetKm) lo = mid;
          else hi = mid;
        }
        idx = lo;
        const k1 = points[lo].cumKm;
        const k2 = points[hi].cumKm;
        segT = k2 > k1 ? (targetKm - k1) / (k2 - k1) : 0;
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

      // Look ahead slightly for smoother bearing
      const lookIdx = Math.min(points.length - 1, idx + 2);
      const bearing = calcBearing(lat, lng, points[lookIdx].lat, points[lookIdx].lng);

      return { lng, lat, bearing, cumKm, timeMs, idx };
    },
    [points]
  );

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildUnifiedMapStyle(mapStyleId),
      center: [43.9527, 26.3967],
      zoom: 11,
      pitch: 45,
      bearing: 0,
      antialias: true,
      preserveDrawingBuffer: true,
    });

    map.on('load', () => {
      // Background ghost route
      map.addSource('route-bg', {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } },
      });
      map.addLayer({
        id: 'route-bg-layer',
        type: 'line',
        source: 'route-bg',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 3,
          'line-opacity': 0.22,
        },
      });

      // Active animated trail glow
      map.addSource('route-active', {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } },
      });
      map.addLayer({
        id: 'route-glow-layer',
        type: 'line',
        source: 'route-active',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': routeColor,
          'line-width': routeWidth + 8,
          'line-opacity': 0.28,
          'line-blur': 6,
        },
      });
      map.addLayer({
        id: 'route-active-layer',
        type: 'line',
        source: 'route-active',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': routeColor,
          'line-width': routeWidth,
          'line-opacity': 0.96,
        },
      });

      // Heatmap source & layer
      map.addSource('route-heat', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'route-heat-layer',
        type: 'heatmap',
        source: 'route-heat',
        layout: { visibility: showHeatmap ? 'visible' : 'none' },
        paint: {
          'heatmap-weight': 1,
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 15, 2.4],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 6, 14, 15, 28],
          'heatmap-opacity': 0.78,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(0,0,0,0)',
            0.2, '#06b6d4',
            0.45, '#10b981',
            0.7, '#facc15',
            1, '#ef4444',
          ],
        },
      });

      setMapReady(true);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch map styles instantaneously without reloading style or losing layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const styleObj = MAP_STYLES.find((s) => s.id === mapStyleId) || MAP_STYLES[0];
    for (const lid of ALL_BASE_LAYER_IDS) {
      if (map.getLayer(lid)) {
        map.setLayoutProperty(lid, 'visibility', styleObj.layers.includes(lid) ? 'visible' : 'none');
      }
    }
  }, [mapStyleId, mapReady]);

  // Update route paint
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('route-active-layer')) {
      map.setPaintProperty('route-active-layer', 'line-color', routeColor);
      map.setPaintProperty('route-active-layer', 'line-width', routeWidth);
    }
    if (map.getLayer('route-glow-layer')) {
      map.setPaintProperty('route-glow-layer', 'line-color', routeColor);
      map.setPaintProperty('route-glow-layer', 'line-width', routeWidth + 8);
    }
  }, [routeColor, routeWidth, mapReady]);

  // Toggle Heatmap
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('route-heat-layer')) {
      map.setLayoutProperty('route-heat-layer', 'visibility', showHeatmap ? 'visible' : 'none');
    }
  }, [showHeatmap, mapReady]);

  // Fit bounds when points change
  const fitRouteBounds = useCallback(() => {
    const map = mapRef.current;
    if (!map || !points || points.length < 2) return;
    const bounds = new maplibregl.LngLatBounds();
    points.forEach((p) => bounds.extend([p.lng, p.lat]));
    map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 900, pitch: cameraMode === 'follow3d' ? 45 : 0 });
  }, [points, cameraMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !points || points.length === 0) return;

    const coords = points.map((p) => [p.lng, p.lat]);
    const bgSrc = map.getSource('route-bg');
    if (bgSrc) {
      bgSrc.setData({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: trailMode === 'comet' ? [] : coords,
        },
      });
    }

    const heatSrc = map.getSource('route-heat');
    if (heatSrc) {
      // Sample max 2500 points for smooth heatmap
      const step = Math.max(1, Math.floor(points.length / 2500));
      const features = [];
      for (let i = 0; i < points.length; i += step) {
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [points[i].lng, points[i].lat] },
          properties: {},
        });
      }
      heatSrc.setData({ type: 'FeatureCollection', features });
    }

    smoothCamRef.current = { lng: points[0].lng, lat: points[0].lat, bearing: 0 };
    fitRouteBounds();
  }, [points, trailMode, mapReady, fitRouteBounds]);

  // Resize map on aspectRatio change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => map.resize(), 120);
    return () => clearTimeout(t);
  }, [aspectRatio, isFullscreen]);

  // Expose imperative actions (flyTo, startRecording, stopRecording)
  useImperativeHandle(ref, () => ({
    flyTo(lng, lat, zoom = 15.5) {
      const map = mapRef.current;
      if (!map) return;
      map.flyTo({ center: [lng, lat], zoom, pitch: 45, duration: 1200 });
    },
    fitBounds() {
      fitRouteBounds();
    },
    startRecording() {
      beginRecording();
    },
    stopRecording() {
      finishRecording();
    },
  }));

  // Draw crisp HUD + vehicle on overlay canvas (and composite to recording canvas if active)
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

    const st = currentStateRef.current;
    if (points && points.length > 0) {
      const projected = map.project([st.lng, st.lat]);
      const relativeAngle = st.bearing - map.getBearing();
      drawVehicleOnCanvas(ctx, projected.x, projected.y, relativeAngle, vehicleId, 32 * vehicleScale);
    }

    // If recording, composite map WebGL canvas + overlay + HUD onto recordCanvas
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
        // Ignore transient WebGL frame errors
      }
      rctx.drawImage(overlay, 0, 0, rc.width, rc.height);

      if (showHud) {
        drawHudOnRecordCanvas(rctx, rc.width, rc.height, dpr, {
          tripTitle,
          km: st.cumKm,
          dateStr: formatArabicDateTime(st.timeMs),
        });
      }
    }
  }, [points, vehicleId, vehicleScale, showHud, tripTitle]);

  // Update map trail & camera for a given progress value
  const syncMapToProgress = useCallback(
    (p, animateCamera = true) => {
      const map = mapRef.current;
      if (!map || !mapReady || !points || points.length === 0) return;

      const sample = sampleRoute(p);
      if (!sample) return;
      currentStateRef.current = sample;

      // Build trail slice
      const totalPts = points.length;
      let startIdx = 0;
      if (trailMode === 'comet') {
        const tailLen = Math.max(12, Math.min(85, Math.round(totalPts * 0.06)));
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

      if (animateCamera && (cameraMode === 'follow3d' || cameraMode === 'follow2d')) {
        const cam = smoothCamRef.current;
        if (cam.lng === null) {
          cam.lng = sample.lng;
          cam.lat = sample.lat;
          cam.bearing = sample.bearing;
        } else {
          cam.lng = lerp(cam.lng, sample.lng, 0.14);
          cam.lat = lerp(cam.lat, sample.lat, 0.14);
          cam.bearing = lerpAngle(cam.bearing, sample.bearing, 0.06);
        }

        const totalKm = points[points.length - 1]?.cumKm || 10;
        const targetZoom = totalKm > 250 ? 11.2 : totalKm > 40 ? 12.6 : 13.8;

        map.jumpTo({
          center: [cam.lng, cam.lat],
          zoom: Math.max(9.5, Math.min(15.5, map.getZoom() === 11 ? targetZoom : lerp(map.getZoom(), targetZoom, 0.04))),
          pitch: cameraMode === 'follow3d' ? 52 : 0,
          bearing: cameraMode === 'follow3d' ? cam.bearing : 0,
        });
      }

      renderOverlayFrame();
    },
    [points, mapReady, sampleRoute, trailMode, cameraMode, renderOverlayFrame]
  );

  // Sync overlay whenever user drags/zooms map manually
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const onRender = () => renderOverlayFrame();
    map.on('render', onRender);
    return () => {
      map.off('render', onRender);
    };
  }, [mapReady, renderOverlayFrame]);

  // Sync when progress changes manually (scrubbing)
  useEffect(() => {
    if (!isPlaying) {
      syncMapToProgress(progress, cameraMode !== 'overview');
    }
  }, [progress, isPlaying, syncMapToProgress, cameraMode]);

  // Main 60fps animation loop
  useEffect(() => {
    if (!isPlaying || !points || points.length < 2) return;

    let rafId = null;
    let lastTs = performance.now();

    const tick = (now) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const effectiveDuration = Math.max(5, durationSec / speedMultiplier);
      const nextP = progressRef.current + dtSec / effectiveDuration;

      if (nextP >= 1) {
        progressRef.current = 1;
        syncMapToProgress(1, true);
        onProgressChange(1);
        onPlaybackEnd();
        return;
      }

      progressRef.current = nextP;
      syncMapToProgress(nextP, true);
      onProgressChange(nextP);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, points, durationSec, speedMultiplier, syncMapToProgress, onProgressChange, onPlaybackEnd]);

  // Video Recording logic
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
        videoBitsPerSecond: 6_000_000,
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
    } catch (err) {
      console.error('Recording error:', err);
      alert('متصفحك لم يسمح بتسجيل الفيديو مباشرة. جرّب متصفح Chrome أو Edge على الكمبيوتر.');
      onRecordingChange(false);
    }
  };

  const finishRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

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
      ? 'aspect-[9/16] max-h-[74vh] mx-auto'
      : aspectRatio === '1:1'
      ? 'aspect-square max-h-[74vh] mx-auto'
      : 'aspect-video w-full';

  const currentSample = sampleRoute(progress) || { cumKm: 0, timeMs: 0 };

  return (
    <div
      ref={stageWrapperRef}
      className={`relative rounded-2xl overflow-hidden border border-slate-800/90 bg-slate-900 shadow-2xl transition-all duration-300 ${
        isFullscreen ? 'w-screen h-screen rounded-none' : aspectClass
      }`}
    >
      {/* MapLibre container */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Crisp 60fps Vehicle Overlay */}
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
      />

      {/* Floating Map Style Switcher (Top Left) */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap gap-1.5 bg-slate-950/80 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/60 shadow-lg max-w-[72%]">
        {MAP_STYLES.map((st) => (
          <button
            key={st.id}
            onClick={() => onMapStyleChange(st.id)}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
              mapStyleId === st.id
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {st.shortLabel}
          </button>
        ))}
      </div>

      {/* Live TravelBoast HUD (Top Right) */}
      {showHud && (
        <div className="absolute top-3 right-3 z-20 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-2xl px-4 py-2.5 shadow-xl text-right pointer-events-none">
          {tripTitle && (
            <div className="text-[11px] font-bold text-slate-300 mb-0.5 truncate max-w-[200px]">
              {tripTitle}
            </div>
          )}
          <div className="text-xl sm:text-2xl font-black text-emerald-400 leading-tight tabular-nums">
            {currentSample.cumKm.toFixed(1)} <span className="text-xs font-bold text-emerald-300/80">كم</span>
          </div>
          <div className="text-[11px] text-slate-400 font-medium mt-0.5">
            {formatArabicDateTime(currentSample.timeMs)}
          </div>
        </div>
      )}

      {/* Recording Indicator */}
      {isRecording && (
        <div className="absolute bottom-4 right-4 z-30 flex items-center gap-2 bg-red-600/95 text-white px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow-lg animate-pulse">
          <span className="w-2.5 h-2.5 rounded-full bg-white" />
          جاري تسجيل الفيديو...
          <button
            onClick={finishRecording}
            className="mr-1 bg-white/20 hover:bg-white/30 px-2 py-0.5 rounded-full flex items-center gap-1"
          >
            <Square className="w-3 h-3 fill-current" />
            إيقاف وحفظ
          </button>
        </div>
      )}

      {/* Google-Maps-like Floating Controls (Bottom Left) */}
      <div className="absolute bottom-4 left-3 z-20 flex flex-col gap-1.5 bg-slate-950/80 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/60 shadow-lg">
        <button
          onClick={() => mapRef.current?.zoomIn()}
          title="تكبير"
          className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-emerald-400 transition"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          onClick={() => mapRef.current?.zoomOut()}
          title="تصغير"
          className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-emerald-400 transition"
        >
          <Minus className="w-4 h-4" />
        </button>
        <div className="h-px bg-slate-800 my-0.5" />
        <button
          onClick={() => {
            const m = mapRef.current;
            if (!m) return;
            m.easeTo({ pitch: m.getPitch() > 20 ? 0 : 52, duration: 500 });
          }}
          title="تبديل منظور ثلاثي الأبعاد 3D"
          className="p-2 rounded-lg text-xs font-black text-slate-200 hover:bg-slate-800 hover:text-emerald-400 transition"
        >
          3D
        </button>
        <button
          onClick={() => mapRef.current?.easeTo({ bearing: 0, duration: 400 })}
          title="اتجاه الشمال"
          className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-emerald-400 transition"
        >
          <Compass className="w-4 h-4" />
        </button>
        <button
          onClick={fitRouteBounds}
          title="عرض المسار بالكامل"
          className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-emerald-400 transition"
        >
          <Focus className="w-4 h-4" />
        </button>
        <button
          onClick={onToggleHeatmap}
          title="تفعيل/إخفاء الخريطة الحرارية"
          className={`p-2 rounded-lg transition ${
            showHeatmap
              ? 'bg-amber-500/25 text-amber-400'
              : 'text-slate-200 hover:bg-slate-800 hover:text-amber-400'
          }`}
        >
          <Flame className="w-4 h-4" />
        </button>
        <button
          onClick={toggleFullscreen}
          title="ملء الشاشة"
          className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-emerald-400 transition"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
});

function drawHudOnRecordCanvas(ctx, width, height, dpr, { tripTitle, km, dateStr }) {
  const pad = 16 * dpr;
  const boxW = 240 * dpr;
  const boxH = 82 * dpr;
  const x = width - boxW - pad;
  const y = pad;

  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 14 * dpr);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1 * dpr;
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  const rx = x + boxW - 14 * dpr;

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 ${12 * dpr}px Cairo, sans-serif`;
  ctx.fillText((tripTitle || 'مسارك ستوديو').slice(0, 26), rx, y + 22 * dpr);

  ctx.fillStyle = '#34d399';
  ctx.font = `900 ${24 * dpr}px Cairo, sans-serif`;
  ctx.fillText(`${km.toFixed(1)} كم`, rx, y + 52 * dpr);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 ${11 * dpr}px Cairo, sans-serif`;
  ctx.fillText(dateStr || '', rx, y + 71 * dpr);
  ctx.restore();
}

export default MapStage;
