import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Upload,
  Play,
  Pause,
  RotateCcw,
  Video,
  Download,
  Sliders,
  Map as MapIcon,
  BarChart3,
  ShieldCheck,
  Sparkles,
  Calendar,
  Compass,
  Clock,
  FileDown,
  Route,
} from 'lucide-react';
import MapStage, { VEHICLES } from './components/MapStage';
import AnalyticsPanel from './components/AnalyticsPanel';
import {
  parseTimelineFile,
  cleanAndProcessPoints,
  computeRecommendedDuration,
  extractDaysAndTrips,
  buildAnalytics,
  exportPointsToGpx,
  createDemoDataset,
} from './utils/timelineParser';

const ROUTE_COLORS = [
  { name: 'أحمر TravelBoast', hex: '#dc2626' },
  { name: 'زمردي', hex: '#10b981' },
  { name: 'أزرق سماوي', hex: '#0284c7' },
  { name: 'برتقالي', hex: '#f97316' },
  { name: 'بنفسجي', hex: '#9333ea' },
  { name: 'أسود أنيق', hex: '#0f172a' },
];

const SPEEDS = [
  { val: 0.25, label: '0.25x' },
  { val: 0.5, label: '0.5x' },
  { val: 1, label: '1x' },
  { val: 2, label: '2x' },
  { val: 4, label: '4x' },
];

export default function App() {
  const mapStageRef = useRef(null);
  const fileInputRef = useRef(null);

  // Dataset
  const [dataset, setDataset] = useState(() => createDemoDataset());
  const [fileLabel, setFileLabel] = useState('جولة المملكة التجريبية');
  const [errorMsg, setErrorMsg] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Navigation
  const [activeView, setActiveView] = useState('studio');
  const [panelTab, setPanelTab] = useState('trip'); // 'trip' | 'style' | 'export'

  // Filters & Route Simplification
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedTripFilter, setSelectedTripFilter] = useState(null);
  const [routeDetail, setRouteDetail] = useState('travel'); // 'travel' (smooth clean arcs) | 'detailed'

  // TravelBoast Default Visual Settings
  const [mapStyleId, setMapStyleId] = useState('travel');
  const [routeColor, setRouteColor] = useState('#dc2626');
  const [routeWidth, setRouteWidth] = useState(5);
  const [trailMode, setTrailMode] = useState('full'); // 'full' | 'comet'
  const [cameraMode, setCameraMode] = useState('travel'); // 'travel' | 'follow3d' | 'overview'
  const [vehicleId, setVehicleId] = useState('suv');
  const [vehicleScale, setVehicleScale] = useState(1.1);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [tripTitle, setTripTitle] = useState('سفراتي 2026');
  const [showFloatingKm, setShowFloatingKm] = useState(true);
  const [showTitleOnVideo, setShowTitleOnVideo] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(false);

  // Playback
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [durationSec, setDurationSec] = useState(45);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [isRecording, setIsRecording] = useState(false);

  // Custom names for top visited places
  const [customNames, setCustomNames] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('masarak_custom_names') || '{}');
    } catch {
      return {};
    }
  });

  const handleSaveCustomName = (id, name) => {
    setCustomNames((prev) => {
      const next = { ...prev, [id]: name };
      try {
        localStorage.setItem('masarak_custom_names', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const { days, trips } = useMemo(
    () => extractDaysAndTrips(dataset.rawPoints, dataset.rawActivities),
    [dataset]
  );

  const analytics = useMemo(
    () => buildAnalytics(dataset.rawPoints, dataset.rawVisits, dataset.rawActivities),
    [dataset]
  );

  const activePoints = useMemo(() => {
    let source = dataset.rawPoints;
    if (selectedTripFilter) {
      source = dataset.rawPoints.filter(
        (p) => p.timeMs >= selectedTripFilter.startMs && p.timeMs <= selectedTripFilter.endMs
      );
      return cleanAndProcessPoints(source, { minDistMeters: 45, routeDetail });
    }
    return cleanAndProcessPoints(source, {
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      minDistMeters: 60,
      routeDetail,
    });
  }, [dataset.rawPoints, selectedTripFilter, startDate, endDate, routeDetail]);

  const activeTotalKm = activePoints.length > 0 ? activePoints[activePoints.length - 1].cumKm : 0;

  const dateRangeStr = useMemo(() => {
    if (!dataset.rawPoints.length) return '';
    const s = new Date(dataset.rawPoints[0].timeMs).toISOString().slice(0, 10);
    const e = new Date(dataset.rawPoints[dataset.rawPoints.length - 1].timeMs).toISOString().slice(0, 10);
    return `${s} ← ${e}`;
  }, [dataset.rawPoints]);

  // Handle Timeline.json / GPX upload
  const processUploadedFile = useCallback(async (file) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = parseTimelineFile(file.name, text);
      if (!parsed.rawPoints || parsed.rawPoints.length < 2) {
        setErrorMsg('لم يتم العثور على مسار صالح في الملف. تأكد أنه Timeline.json أو GPX.');
        return;
      }

      setIsPlaying(false);
      setProgress(0);
      setSelectedTripFilter(null);
      setDataset(parsed);
      setFileLabel(file.name);

      const firstDate = new Date(parsed.rawPoints[0].timeMs).toISOString().slice(0, 10);
      const lastDate = new Date(parsed.rawPoints[parsed.rawPoints.length - 1].timeMs).toISOString().slice(0, 10);
      setStartDate(firstDate);
      setEndDate(lastDate);

      const spanDays = (parsed.rawPoints[parsed.rawPoints.length - 1].timeMs - parsed.rawPoints[0].timeMs) / 86400000;
      const previewPts = cleanAndProcessPoints(parsed.rawPoints, { routeDetail: 'travel' });
      setRouteDetail('travel');
      setDurationSec(computeRecommendedDuration(previewPts));
      setSpeedMultiplier(1);
      setTrailMode(spanDays > 5 ? 'comet' : 'full');
      setTripTitle(`سفراتي ${firstDate.slice(0, 4)}`);
    } catch {
      setErrorMsg('تعذّرت قراءة الملف. تأكد من سلامة صيغة JSON أو GPX.');
    }
  }, []);

  const handleLoadDemo = () => {
    setErrorMsg('');
    setIsPlaying(false);
    setProgress(0);
    setSelectedTripFilter(null);
    setStartDate('');
    setEndDate('');
    setDataset(createDemoDataset());
    setFileLabel('جولة المملكة التجريبية');
    setTripTitle('سفراتي 2026');
    setMapStyleId('travel');
    setRouteColor('#dc2626');
    setRouteDetail('travel');
    setTrailMode('full');
    setCameraMode('travel');
    setDurationSec(45);
    setSpeedMultiplier(1);
  };

  const playSingleDay = (day) => {
    setSelectedTripFilter(null);
    setStartDate(day.date);
    setEndDate(day.date);
    setTrailMode('full');
    setCameraMode('travel');
    setTripTitle(`رحلة ${day.date}`);
    setDurationSec(Math.max(18, Math.min(45, Math.round(day.km * 0.6))));
    setSpeedMultiplier(1);
    setProgress(0);
    setActiveView('studio');
    setTimeout(() => setIsPlaying(true), 300);
  };

  const playSingleTrip = (trip) => {
    setSelectedTripFilter({
      startMs: trip.startMs,
      endMs: trip.endMs,
      label: `رحلة ${trip.date} (${trip.distanceKm.toFixed(1)} km)`,
    });
    setTrailMode('full');
    setCameraMode('travel');
    setTripTitle(`رحلة ${trip.date}`);
    setDurationSec(Math.max(20, Math.min(50, Math.round(trip.distanceKm * 0.55))));
    setSpeedMultiplier(1);
    setProgress(0);
    setActiveView('studio');
    setTimeout(() => setIsPlaying(true), 300);
  };

  const resetToFullTimeline = () => {
    setSelectedTripFilter(null);
    if (dataset.rawPoints.length > 0) {
      setStartDate(new Date(dataset.rawPoints[0].timeMs).toISOString().slice(0, 10));
      setEndDate(new Date(dataset.rawPoints[dataset.rawPoints.length - 1].timeMs).toISOString().slice(0, 10));
    }
    setDurationSec(computeRecommendedDuration(activePoints));
    setProgress(0);
    setIsPlaying(false);
  };

  const handleRecordVideo = () => {
    if (isRecording) {
      mapStageRef.current?.stopRecording();
      setIsPlaying(false);
      return;
    }
    setActiveView('studio');
    setProgress(0);
    setTimeout(() => {
      mapStageRef.current?.startRecording();
      setIsPlaying(true);
    }, 250);
  };

  const handleExportGpx = () => {
    if (!activePoints.length) return;
    const gpx = exportPointsToGpx(activePoints, tripTitle || 'Masarak Route');
    const blob = new Blob([gpx], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `masarak-route-${Date.now()}.gpx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handlePlaybackEnd = useCallback(() => {
    setIsPlaying(false);
    if (isRecording) {
      setTimeout(() => mapStageRef.current?.stopRecording(), 350);
    }
  }, [isRecording]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Hidden Global File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.gpx"
        className="hidden"
        onChange={(e) => processUploadedFile(e.target.files?.[0])}
      />

      {/* Sleek Minimal Navbar */}
      <header className="sticky top-0 z-40 bg-slate-950/85 backdrop-blur-xl border-b border-slate-800/70">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shadow-lg shadow-rose-600/25">
              <Compass className="w-5 h-5 text-white stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-base font-black text-white leading-none">مسارك ستوديو</h1>
              <span className="text-[10px] text-slate-400 font-semibold">TravelBoast Web Edition</span>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="flex items-center bg-slate-900/90 border border-slate-800 rounded-xl p-1">
            <button
              onClick={() => setActiveView('studio')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                activeView === 'studio' ? 'bg-rose-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              الاستوديو
            </button>
            <button
              onClick={() => setActiveView('analytics')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                activeView === 'analytics' ? 'bg-rose-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              إحصائياتي والمناطق
            </button>
          </nav>

          {/* Header Actions */}
          <div className="flex items-center gap-2">
            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              خصوصية 100% — داخل جهازك فقط
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition shadow-md shadow-rose-600/20"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">رفع تايم لاين</span>
            </button>
            <button
              onClick={handleLoadDemo}
              title="تجربة مسار المملكة"
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden md:inline">تجريبي</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1560px] w-full mx-auto p-4 sm:p-5">
        {activeView === 'analytics' ? (
          <AnalyticsPanel
            analytics={analytics}
            customNames={customNames}
            onSaveCustomName={handleSaveCustomName}
            showHeatmap={showHeatmap}
            onToggleHeatmap={() => {
              setShowHeatmap((v) => !v);
              setActiveView('studio');
            }}
            onFlyToPlace={(place) => {
              setActiveView('studio');
              setIsPlaying(false);
              setTimeout(() => mapStageRef.current?.flyTo(place.lng, place.lat, 15), 200);
            }}
            tripTitle={tripTitle}
            dateRange={dateRangeStr}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Hero Map Stage + Clean Playback Dock (Left / Center — 8.5 cols) */}
            <section className="lg:col-span-8 xl:col-span-9 space-y-3.5 order-1">
              {selectedTripFilter && (
                <div className="flex items-center justify-between bg-rose-500/10 border border-rose-500/25 rounded-2xl px-4 py-2 text-xs">
                  <span className="font-bold text-rose-200">تعرض الآن: {selectedTripFilter.label}</span>
                  <button onClick={resetToFullTimeline} className="text-white hover:underline font-extrabold">
                    العودة لكامل التايم لاين
                  </button>
                </div>
              )}

              <MapStage
                ref={mapStageRef}
                points={activePoints}
                mapStyleId={mapStyleId}
                onMapStyleChange={setMapStyleId}
                routeColor={routeColor}
                routeWidth={routeWidth}
                trailMode={trailMode}
                cameraMode={cameraMode}
                vehicleId={vehicleId}
                vehicleScale={vehicleScale}
                aspectRatio={aspectRatio}
                tripTitle={tripTitle}
                showFloatingKm={showFloatingKm}
                showTitleOnVideo={showTitleOnVideo}
                showHeatmap={showHeatmap}
                onToggleHeatmap={() => setShowHeatmap((v) => !v)}
                isPlaying={isPlaying}
                progress={progress}
                onProgressChange={setProgress}
                onPlaybackEnd={handlePlaybackEnd}
                durationSec={durationSec}
                speedMultiplier={speedMultiplier}
                isRecording={isRecording}
                onRecordingChange={setIsRecording}
              />

              {/* Sleek Cinema Playback Bar */}
              <div className="bg-slate-900/80 border border-slate-800/90 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 shadow-lg">
                {/* Play / Restart */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (progress >= 0.995) setProgress(0);
                      setIsPlaying((p) => !p);
                    }}
                    className="w-10 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition shadow-md shadow-rose-600/25"
                  >
                    {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
                  </button>
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      setProgress(0);
                      mapStageRef.current?.fitBounds();
                    }}
                    title="إعادة من البداية"
                    className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrubber */}
                <div className="flex-1 min-w-[150px] flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.001"
                    value={progress}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setProgress(parseFloat(e.target.value));
                    }}
                    className="w-full accent-rose-500 cursor-pointer"
                  />
                  <span className="text-xs font-extrabold text-slate-300 tabular-nums w-10 text-left">
                    {Math.round(progress * 100)}%
                  </span>
                </div>

                {/* Speed Control Pills */}
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp.val}
                      onClick={() => setSpeedMultiplier(sp.val)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
                        speedMultiplier === sp.val
                          ? 'bg-rose-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>

                {/* Record Video Button */}
                <button
                  onClick={handleRecordVideo}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                    isRecording
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-white text-slate-950 hover:bg-slate-200'
                  }`}
                >
                  <Video className="w-4 h-4" />
                  {isRecording ? 'إيقاف وحفظ' : 'تصدير فيديو'}
                </button>
              </div>
            </section>

            {/* Clean Compact Control Panel (Right — 3.5 cols) */}
            <aside className="lg:col-span-4 xl:col-span-3 bg-slate-900/75 border border-slate-800/90 rounded-3xl p-4 space-y-4 order-2">
              {/* 3 Clean Tabs */}
              <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-2xl border border-slate-800/80">
                {[
                  { id: 'trip', label: 'الرحلة', icon: Route },
                  { id: 'style', label: 'المظهر', icon: Sliders },
                  { id: 'export', label: 'الفيديو', icon: Download },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setPanelTab(t.id)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-extrabold transition ${
                        panelTab === t.id ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: TRIP & FILE */}
              {panelTab === 'trip' && (
                <div className="space-y-4">
                  {/* Compact Dropzone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      processUploadedFile(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`cursor-pointer border border-dashed rounded-2xl p-4 text-center transition ${
                      isDragging
                        ? 'border-rose-400 bg-rose-500/10'
                        : 'border-slate-700 hover:border-rose-500/70 bg-slate-950/60'
                    }`}
                  >
                    <Upload className="w-5 h-5 text-rose-400 mx-auto mb-1.5" />
                    <p className="text-xs font-extrabold text-white">اسحب ملف Timeline.json أو GPX هنا</p>
                    <p className="text-[11px] text-slate-400 mt-1 truncate">{fileLabel}</p>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold">
                      {errorMsg}
                    </div>
                  )}

                  {/* Quick Summary Pill */}
                  <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800/80 rounded-2xl px-4 py-3">
                    <div>
                      <div className="text-[10px] text-slate-400 font-bold">المسافة المعروضة</div>
                      <div className="text-lg font-black text-rose-400 tabular-nums">
                        {Math.round(activeTotalKm).toLocaleString('en-US')} km
                      </div>
                    </div>
                    <div className="text-left">
                      <div className="text-[10px] text-slate-400 font-bold">الأيام النشطة</div>
                      <div className="text-sm font-extrabold text-white">{days.length} يوم</div>
                    </div>
                  </div>

                  {/* Clean TravelBoast vs Detailed Path */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-extrabold text-slate-400 block">دقة رسم المسار</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => setRouteDetail('travel')}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                          routeDetail === 'travel'
                            ? 'bg-rose-600/20 border-rose-500 text-rose-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        ✈️ ناعم (TravelBoast)
                      </button>
                      <button
                        onClick={() => setRouteDetail('detailed')}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                          routeDetail === 'detailed'
                            ? 'bg-rose-600/20 border-rose-500 text-rose-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        🛣️ شوارع تفصيلي
                      </button>
                    </div>
                  </div>

                  {/* Date Filter */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        الفترة الزمنية
                      </span>
                      <button onClick={resetToFullTimeline} className="text-[11px] font-bold text-rose-400 hover:underline">
                        كامل الملف
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setSelectedTripFilter(null);
                          setStartDate(e.target.value);
                          setProgress(0);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                          setSelectedTripFilter(null);
                          setEndDate(e.target.value);
                          setProgress(0);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Long Trips Quick Play */}
                  {trips.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[11px] font-extrabold text-amber-300 block">أبرز الرحلات الطويلة</span>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pl-1">
                        {trips.map((tr) => (
                          <div
                            key={tr.id}
                            className="flex items-center justify-between bg-slate-950/75 border border-slate-800/80 rounded-xl px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-bold text-white">{tr.date}</span>
                              <span className="text-rose-400 font-extrabold mr-2">{tr.distanceKm.toFixed(0)} km</span>
                            </div>
                            <button
                              onClick={() => playSingleTrip(tr)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white text-[11px] font-extrabold transition"
                            >
                              تشغيل
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Active Days */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-extrabold text-slate-400 block">تشغيل يوم محدد</span>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pl-1">
                      {days.map((d) => (
                        <button
                          key={d.date}
                          onClick={() => playSingleDay(d)}
                          className="w-full flex items-center justify-between bg-slate-950/60 hover:bg-slate-800 border border-slate-800/70 rounded-xl px-3 py-2 text-xs transition"
                        >
                          <span className="font-bold text-slate-200">{d.date}</span>
                          <span className="font-extrabold text-rose-400 tabular-nums">{d.km.toFixed(1)} km</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: APPEARANCE & SPEED */}
              {panelTab === 'style' && (
                <div className="space-y-4">
                  {/* Vehicle */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold text-slate-400 block">المركبة</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {VEHICLES.map((v) => (
                        <button
                          key={v.id}
                          onClick={() => setVehicleId(v.id)}
                          className={`flex flex-col items-center py-2 rounded-xl text-[11px] font-bold border transition ${
                            vehicleId === v.id
                              ? 'bg-rose-600/20 border-rose-500 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span className="text-lg">{v.emoji}</span>
                          <span className="mt-0.5">{v.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Route Color */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold text-slate-400 block">لون المسار والعداد</label>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {ROUTE_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          onClick={() => setRouteColor(c.hex)}
                          title={c.name}
                          className={`w-7 h-7 rounded-full border-2 transition ${
                            routeColor === c.hex ? 'border-white scale-110 shadow-md' : 'border-transparent opacity-75'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Camera Style */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold text-slate-400 block">حركة الكاميرا</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'travel', label: 'Travel ناعم' },
                        { id: 'follow3d', label: 'متابعة 3D' },
                        { id: 'overview', label: 'ثابت كامل' },
                      ].map((cm) => (
                        <button
                          key={cm.id}
                          onClick={() => setCameraMode(cm.id)}
                          className={`py-2 rounded-xl text-[11px] font-extrabold border transition ${
                            cameraMode === cm.id
                              ? 'bg-rose-600 text-white border-rose-500'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          {cm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Trail Type */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold text-slate-400 block">طريقة رسم الخط</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => setTrailMode('full')}
                        className={`py-2 rounded-xl text-xs font-bold border transition ${
                          trailMode === 'full'
                            ? 'bg-rose-600/20 border-rose-500 text-rose-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        خط كامل (TravelBoast)
                      </button>
                      <button
                        onClick={() => setTrailMode('comet')}
                        className={`py-2 rounded-xl text-xs font-bold border transition ${
                          trailMode === 'comet'
                            ? 'bg-rose-600/20 border-rose-500 text-rose-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        ذيل متلاشي
                      </button>
                    </div>
                  </div>

                  {/* Sliders: Duration, Route Width, Vehicle Scale */}
                  <div className="space-y-3 bg-slate-950/60 border border-slate-800/80 rounded-2xl p-3.5">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-bold text-slate-300 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-rose-400" />
                          مدة العرض (السرعة)
                        </span>
                        <span className="text-rose-400 font-extrabold">{durationSec} ثانية</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="240"
                        step="5"
                        value={durationSec}
                        onChange={(e) => setDurationSec(Number(e.target.value))}
                        className="w-full accent-rose-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-bold text-slate-300">حجم المركبة</span>
                        <span className="text-slate-200 font-bold">{vehicleScale.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.7"
                        max="1.8"
                        step="0.1"
                        value={vehicleScale}
                        onChange={(e) => setVehicleScale(parseFloat(e.target.value))}
                        className="w-full accent-rose-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-bold text-slate-300">سماكة المسار</span>
                        <span className="text-slate-200 font-bold">{routeWidth}px</span>
                      </div>
                      <input
                        type="range"
                        min="3"
                        max="10"
                        value={routeWidth}
                        onChange={(e) => setRouteWidth(Number(e.target.value))}
                        className="w-full accent-rose-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: VIDEO & EXPORT */}
              {panelTab === 'export' && (
                <div className="space-y-4">
                  <div className="space-y-3 bg-slate-950/60 border border-slate-800/80 rounded-2xl p-3.5">
                    <div>
                      <label className="text-[11px] font-extrabold text-slate-400 block mb-1.5">عنوان الفيديو</label>
                      <input
                        type="text"
                        value={tripTitle}
                        onChange={(e) => setTripTitle(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                        placeholder="سفراتي 2026"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-extrabold text-slate-400 block mb-1.5">مقاس الشاشة</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: '16:9', label: '16:9 عرضي' },
                          { id: '9:16', label: '9:16 تيك توك' },
                          { id: '1:1', label: '1:1 مربع' },
                        ].map((ar) => (
                          <button
                            key={ar.id}
                            onClick={() => setAspectRatio(ar.id)}
                            className={`py-2 rounded-xl text-[11px] font-bold border transition ${
                              aspectRatio === ar.id
                                ? 'bg-rose-600 text-white border-rose-500'
                                : 'bg-slate-900 border-slate-800 text-slate-300'
                            }`}
                          >
                            {ar.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1">
                      <span>عداد الكيلومترات أسفل المركبة</span>
                      <input
                        type="checkbox"
                        checked={showFloatingKm}
                        onChange={(e) => setShowFloatingKm(e.target.checked)}
                        className="w-4 h-4 accent-rose-500"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                      <span>إظهار العنوان أعلى الفيديو</span>
                      <input
                        type="checkbox"
                        checked={showTitleOnVideo}
                        onChange={(e) => setShowTitleOnVideo(e.target.checked)}
                        className="w-4 h-4 accent-rose-500"
                      />
                    </label>
                  </div>

                  <button
                    onClick={handleRecordVideo}
                    className={`w-full py-3.5 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-lg ${
                      isRecording
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/25'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    {isRecording ? 'إيقاف وحفظ الفيديو الآن' : 'تسجيل وتصدير الفيديو من البداية'}
                  </button>

                  <button
                    onClick={handleExportGpx}
                    className="w-full py-3 rounded-2xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 flex items-center justify-center gap-2 transition"
                  >
                    <FileDown className="w-4 h-4 text-sky-400" />
                    تصدير المسار بصيغة GPX
                  </button>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
