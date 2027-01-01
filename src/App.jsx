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
} from 'lucide-react';
import MapStage, { VEHICLES } from './components/MapStage';
import AnalyticsPanel from './components/AnalyticsPanel';
import {
  parseTimelineFile,
  cleanAndProcessPoints,
  extractDaysAndTrips,
  buildAnalytics,
  exportPointsToGpx,
  createDemoDataset,
} from './utils/timelineParser';

const ROUTE_COLORS = [
  { name: 'زمردي', hex: '#10b981' },
  { name: 'سماوي', hex: '#06b6d4' },
  { name: 'أزرق', hex: '#3b82f6' },
  { name: 'برتقالي', hex: '#f59e0b' },
  { name: 'أحمر', hex: '#ef4444' },
  { name: 'بنفسجي', hex: '#a855f7' },
];

const SPEEDS = [0.25, 0.5, 1, 2, 4];

export default function App() {
  const mapStageRef = useRef(null);
  const fileInputRef = useRef(null);

  // Loaded dataset (defaults to scenic demo so site is alive immediately)
  const [dataset, setDataset] = useState(() => createDemoDataset());
  const [fileLabel, setFileLabel] = useState('مسار تجريبي (القصيم ← الرياض)');
  const [errorMsg, setErrorMsg] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Navigation
  const [activeView, setActiveView] = useState('studio'); // 'studio' | 'analytics'
  const [sidebarTab, setSidebarTab] = useState('file'); // 'file' | 'style' | 'export'

  // Filters & active selection
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedTripFilter, setSelectedTripFilter] = useState(null); // { startMs, endMs, label }
  const [minDistMeters, setMinDistMeters] = useState(50);
  const [smoothRoute, setSmoothRoute] = useState(true);

  // Customization (TravelBoast style)
  const [mapStyleId, setMapStyleId] = useState('streets');
  const [routeColor, setRouteColor] = useState('#10b981');
  const [routeWidth, setRouteWidth] = useState(5);
  const [trailMode, setTrailMode] = useState('full'); // 'comet' | 'full'
  const [cameraMode, setCameraMode] = useState('follow3d'); // 'follow3d' | 'follow2d' | 'overview'
  const [vehicleId, setVehicleId] = useState('suv');
  const [vehicleScale, setVehicleScale] = useState(1.1);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [tripTitle, setTripTitle] = useState('رحلة القصيم ← الرياض');
  const [showHud, setShowHud] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);

  // Playback
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [durationSec, setDurationSec] = useState(30);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [isRecording, setIsRecording] = useState(false);

  // Persisted custom names for top visited places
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
        // Ignore storage errors
      }
      return next;
    });
  };

  // Derived trips, days & full analytics
  const { days, trips } = useMemo(
    () => extractDaysAndTrips(dataset.rawPoints, dataset.rawActivities),
    [dataset]
  );

  const analytics = useMemo(
    () => buildAnalytics(dataset.rawPoints, dataset.rawVisits, dataset.rawActivities),
    [dataset]
  );

  // Active points filtered by selected trip or date range
  const activePoints = useMemo(() => {
    let source = dataset.rawPoints;
    if (selectedTripFilter) {
      source = dataset.rawPoints.filter(
        (p) => p.timeMs >= selectedTripFilter.startMs && p.timeMs <= selectedTripFilter.endMs
      );
      return cleanAndProcessPoints(source, { minDistMeters: Math.min(minDistMeters, 35), smooth: smoothRoute });
    }
    return cleanAndProcessPoints(source, {
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      minDistMeters,
      smooth: smoothRoute,
    });
  }, [dataset.rawPoints, selectedTripFilter, startDate, endDate, minDistMeters, smoothRoute]);

  const activeTotalKm = activePoints.length > 0 ? activePoints[activePoints.length - 1].cumKm : 0;

  const dateRangeStr = useMemo(() => {
    if (!dataset.rawPoints.length) return '';
    const s = new Date(dataset.rawPoints[0].timeMs).toISOString().slice(0, 10);
    const e = new Date(dataset.rawPoints[dataset.rawPoints.length - 1].timeMs).toISOString().slice(0, 10);
    return `${s} ← ${e}`;
  }, [dataset.rawPoints]);

  // Handle file upload
  const processUploadedFile = useCallback(async (file) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = parseTimelineFile(file.name, text);
      if (!parsed.rawPoints || parsed.rawPoints.length < 2) {
        setErrorMsg('لم يتم العثور على نقاط مسار صالحة في هذا الملف. تأكد أنه ملف Timeline.json أو GPX.');
        return;
      }

      setIsPlaying(false);
      setProgress(0);
      setSelectedTripFilter(null);
      setDataset(parsed);
      setFileLabel(`${file.name} (${parsed.format})`);

      const firstDate = new Date(parsed.rawPoints[0].timeMs).toISOString().slice(0, 10);
      const lastDate = new Date(parsed.rawPoints[parsed.rawPoints.length - 1].timeMs).toISOString().slice(0, 10);
      setStartDate(firstDate);
      setEndDate(lastDate);

      // Smart TravelBoast defaults for multi-day vs single-day files
      const spanDays = (parsed.rawPoints[parsed.rawPoints.length - 1].timeMs - parsed.rawPoints[0].timeMs) / 86400000;
      if (spanDays > 2) {
        setTrailMode('comet'); // Prevent spiderweb tangling!
        setDurationSec(65);
        setTripTitle(`مسار رحلاتي (${firstDate})`);
      } else {
        setTrailMode('full');
        setDurationSec(28);
        setTripTitle(`رحلة ${firstDate}`);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('تعذّرت قراءة الملف. تأكد من صحة صيغة JSON أو GPX.');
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
    setFileLabel('مسار تجريبي (القصيم ← الرياض)');
    setTripTitle('رحلة القصيم ← الرياض');
    setTrailMode('full');
    setDurationSec(28);
    setSpeedMultiplier(1);
    setCameraMode('follow3d');
  };

  const playSingleDay = (day) => {
    setSelectedTripFilter(null);
    setStartDate(day.date);
    setEndDate(day.date);
    setTrailMode('full');
    setCameraMode('follow3d');
    setTripTitle(`رحلة يوم ${day.date}`);
    setDurationSec(Math.max(18, Math.min(45, Math.round(day.km * 0.55))));
    setProgress(0);
    setActiveView('studio');
    setTimeout(() => setIsPlaying(true), 250);
  };

  const playSingleTrip = (trip) => {
    setSelectedTripFilter({
      startMs: trip.startMs,
      endMs: trip.endMs,
      label: `رحلة ${trip.date} (${trip.distanceKm.toFixed(1)} كم)`,
    });
    setTrailMode('full');
    setCameraMode('follow3d');
    setTripTitle(`رحلة ${trip.date}`);
    setDurationSec(Math.max(20, Math.min(45, Math.round(trip.distanceKm * 0.45))));
    setProgress(0);
    setActiveView('studio');
    setTimeout(() => setIsPlaying(true), 250);
  };

  const resetToFullTimeline = () => {
    setSelectedTripFilter(null);
    if (dataset.rawPoints.length > 0) {
      setStartDate(new Date(dataset.rawPoints[0].timeMs).toISOString().slice(0, 10));
      setEndDate(new Date(dataset.rawPoints[dataset.rawPoints.length - 1].timeMs).toISOString().slice(0, 10));
    }
    setTrailMode('comet');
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
    }, 200);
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
      setTimeout(() => mapStageRef.current?.stopRecording(), 400);
    }
  }, [isRecording]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-slate-950/85 backdrop-blur-lg border-b border-slate-800/80">
        <div className="max-w-[1560px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Compass className="w-6 h-6 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-lg font-black text-white leading-tight">مسارك ستوديو</h1>
              <p className="text-[11px] text-slate-400">فيديوهات الخرائط السينمائية وإحصائيات التايم لاين</p>
            </div>
          </div>

          {/* Center View Switcher */}
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1">
            <button
              onClick={() => setActiveView('studio')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                activeView === 'studio'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              الاستوديو والخريطة
            </button>
            <button
              onClick={() => setActiveView('analytics')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                activeView === 'analytics'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              إحصائياتي والمناطق
            </button>
          </div>

          {/* Right Badges & Demo */}
          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              خصوصية 100% — ملفك يُعالج داخل جهازك فقط
            </div>
            <button
              onClick={handleLoadDemo}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-bold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              مسار تجريبي
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1560px] w-full mx-auto p-4">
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
              setTimeout(() => mapStageRef.current?.flyTo(place.lng, place.lat, 15.8), 180);
            }}
            tripTitle={tripTitle}
            dateRange={dateRangeStr}
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Sidebar (Right in RTL) */}
            <aside className="xl:col-span-4 bg-slate-900/80 border border-slate-800/90 rounded-2xl p-4 space-y-4">
              {/* Sidebar Tabs */}
              <div className="grid grid-cols-3 gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-800">
                {[
                  { id: 'file', label: 'الملف والرحلات', icon: Upload },
                  { id: 'style', label: 'التخصيص', icon: Sliders },
                  { id: 'export', label: 'التصدير', icon: Download },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setSidebarTab(t.id)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-extrabold transition ${
                        sidebarTab === t.id
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: FILE & TRIPS */}
              {sidebarTab === 'file' && (
                <div className="space-y-4">
                  {/* Dropzone */}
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
                    className={`cursor-pointer border-2 border-dashed rounded-2xl p-5 text-center transition ${
                      isDragging
                        ? 'border-emerald-400 bg-emerald-500/10'
                        : 'border-slate-700 hover:border-emerald-500/70 bg-slate-950/50'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.gpx"
                      className="hidden"
                      onChange={(e) => processUploadedFile(e.target.files?.[0])}
                    />
                    <div className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto mb-2">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-extrabold text-white">اسحب وأفلت ملف التايم لاين هنا</p>
                    <p className="text-[11px] text-slate-400 mt-1">يدعم Timeline.json و Records.json و GPX</p>
                    <span className="inline-block mt-2.5 px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-emerald-300">
                      {fileLabel}
                    </span>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold">
                      {errorMsg}
                    </div>
                  )}

                  {/* Quick Stats */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] text-slate-400">المسافة المعروضة</div>
                      <div className="text-lg font-black text-emerald-400 tabular-nums">
                        {activeTotalKm.toFixed(1)} كم
                      </div>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] text-slate-400">نقاط المسار</div>
                      <div className="text-lg font-black text-cyan-400 tabular-nums">
                        {activePoints.length.toLocaleString('en-US')} نقطة
                      </div>
                    </div>
                  </div>

                  {/* Date Range Filter */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-200 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                        فلترة حسب التاريخ
                      </span>
                      <button
                        onClick={resetToFullTimeline}
                        className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300"
                      >
                        كامل الفترة
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">من تاريخ</label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => {
                            setSelectedTripFilter(null);
                            setStartDate(e.target.value);
                            setProgress(0);
                          }}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">إلى تاريخ</label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => {
                            setSelectedTripFilter(null);
                            setEndDate(e.target.value);
                            setProgress(0);
                          }}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Notable Long Trips (Best for TravelBoast!) */}
                  {trips.length > 0 && (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-amber-300">
                          أبرز الرحلات الطويلة (الأجمل لـ TravelBoast)
                        </span>
                        <span className="text-[10px] text-slate-400">{trips.length} رحلة</span>
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pl-1">
                        {trips.map((tr) => (
                          <div
                            key={tr.id}
                            className="flex items-center justify-between gap-2 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 rounded-lg px-2.5 py-2"
                          >
                            <div className="text-xs">
                              <span className="font-bold text-white">{tr.date}</span>
                              <span className="text-slate-400 mx-1.5">•</span>
                              <span className="text-emerald-400 font-bold">{tr.distanceKm.toFixed(1)} كم</span>
                              <span className="text-slate-500 text-[10px] mr-1.5">({tr.durationMin} د)</span>
                            </div>
                            <button
                              onClick={() => playSingleTrip(tr)}
                              className="px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 text-[11px] font-extrabold transition"
                            >
                              تشغيل 🎬
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Active Days List */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-200">الأيام النشطة المكتشفة</span>
                      <span className="text-[11px] text-slate-400">{days.length} يوم</span>
                    </div>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pl-1">
                      {days.map((d) => (
                        <button
                          key={d.date}
                          onClick={() => playSingleDay(d)}
                          className="w-full flex items-center justify-between bg-slate-900/70 hover:bg-slate-800 border border-slate-800/80 rounded-lg px-3 py-2 text-xs transition"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-100">{d.date}</span>
                            {d.km >= 50 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                رحلة طويلة
                              </span>
                            )}
                          </div>
                          <span className="font-extrabold text-emerald-400 tabular-nums">{d.km.toFixed(1)} كم</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CUSTOMIZATION */}
              {sidebarTab === 'style' && (
                <div className="space-y-4">
                  {/* Trail Mode */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2">
                    <label className="text-xs font-extrabold text-slate-200 block">نمط رسم الخط</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setTrailMode('comet')}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                          trailMode === 'comet'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        ☄️ ذيل متلاشي (للمسارات الطويلة)
                      </button>
                      <button
                        onClick={() => setTrailMode('full')}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                          trailMode === 'full'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        〰️ المسار كامل (لرحلة واحدة)
                      </button>
                    </div>
                  </div>

                  {/* Camera Mode */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2">
                    <label className="text-xs font-extrabold text-slate-200 block">حركة الكاميرا</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'follow3d', label: 'متابعة 3D' },
                        { id: 'follow2d', label: 'متابعة علوية' },
                        { id: 'overview', label: 'كامل الخريطة' },
                      ].map((cm) => (
                        <button
                          key={cm.id}
                          onClick={() => setCameraMode(cm.id)}
                          className={`py-2 rounded-xl text-xs font-bold border transition ${
                            cameraMode === cm.id
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-slate-900 border-slate-800 text-slate-300'
                          }`}
                        >
                          {cm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Vehicle Picker */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                    <label className="text-xs font-extrabold text-slate-200 block">المركبة المتحركة</label>
                    <div className="grid grid-cols-3 gap-2">
                      {VEHICLES.map((v) => (
                        <button
                          key={v.id}
                          onClick={() => setVehicleId(v.id)}
                          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border transition ${
                            vehicleId === v.id
                              ? 'bg-emerald-500/20 border-emerald-500 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span>{v.emoji}</span>
                          <span>{v.label}</span>
                        </button>
                      ))}
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>حجم المركبة</span>
                        <span className="text-emerald-400 font-bold">{vehicleScale.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.7"
                        max="1.8"
                        step="0.1"
                        value={vehicleScale}
                        onChange={(e) => setVehicleScale(parseFloat(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Route Color & Width */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    <label className="text-xs font-extrabold text-slate-200 block">لون وسماكة المسار</label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {ROUTE_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          onClick={() => setRouteColor(c.hex)}
                          title={c.name}
                          className={`w-7 h-7 rounded-full border-2 transition ${
                            routeColor === c.hex ? 'border-white scale-110' : 'border-transparent opacity-75'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>سماكة الخط</span>
                        <span className="text-emerald-400 font-bold">{routeWidth}px</span>
                      </div>
                      <input
                        type="range"
                        min="2"
                        max="10"
                        value={routeWidth}
                        onChange={(e) => setRouteWidth(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Duration & Cleaning */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-bold text-slate-200 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-emerald-400" />
                          مدة الفيديو الأساسية
                        </span>
                        <span className="text-emerald-400 font-extrabold">{durationSec} ثانية</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="180"
                        step="5"
                        value={durationSec}
                        onChange={(e) => setDurationSec(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-bold text-slate-200">تنظيف التوقفات والاهتزاز</span>
                        <span className="text-cyan-400 font-extrabold">{minDistMeters} متر</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="300"
                        step="10"
                        value={minDistMeters}
                        onChange={(e) => setMinDistMeters(Number(e.target.value))}
                        className="w-full accent-cyan-500"
                      />
                    </div>

                    <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1">
                      <span>تنعيم المنعطفات (Spline)</span>
                      <input
                        type="checkbox"
                        checked={smoothRoute}
                        onChange={(e) => setSmoothRoute(e.target.checked)}
                        className="w-4 h-4 accent-emerald-500"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 3: EXPORT */}
              {sidebarTab === 'export' && (
                <div className="space-y-4">
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    <div>
                      <label className="text-xs font-extrabold text-slate-200 block mb-1.5">عنوان الرحلة على الفيديو</label>
                      <input
                        type="text"
                        value={tripTitle}
                        onChange={(e) => setTripTitle(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                        placeholder="مثال: رحلة القصيم ← الرياض"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-extrabold text-slate-200 block mb-1.5">أبعاد الفيديو</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: '16:9', label: '16:9 عرضي' },
                          { id: '9:16', label: '9:16 ريلز/تيك توك' },
                          { id: '1:1', label: '1:1 مربع' },
                        ].map((ar) => (
                          <button
                            key={ar.id}
                            onClick={() => setAspectRatio(ar.id)}
                            className={`py-2 px-1 rounded-xl text-[11px] font-bold border transition ${
                              aspectRatio === ar.id
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-slate-900 border-slate-800 text-slate-300'
                            }`}
                          >
                            {ar.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                      <span>إظهار عداد المسافة والتاريخ (HUD)</span>
                      <input
                        type="checkbox"
                        checked={showHud}
                        onChange={(e) => setShowHud(e.target.checked)}
                        className="w-4 h-4 accent-emerald-500"
                      />
                    </label>
                  </div>

                  <button
                    onClick={handleRecordVideo}
                    className={`w-full py-3.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-lg ${
                      isRecording
                        ? 'bg-red-600 hover:bg-red-500 text-white'
                        : 'bg-gradient-to-l from-emerald-500 to-cyan-500 hover:opacity-95 text-slate-950'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    {isRecording ? 'إيقاف وحفظ الفيديو الآن' : 'تسجيل وتصدير الفيديو من البداية'}
                  </button>

                  <button
                    onClick={handleExportGpx}
                    className="w-full py-3 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 flex items-center justify-center gap-2 transition"
                  >
                    <FileDown className="w-4 h-4 text-cyan-400" />
                    تصدير المسار الحالي بصيغة GPX (لـ TravelBoast)
                  </button>
                </div>
              )}
            </aside>

            {/* Map Stage + Bottom Cinema Controls (Left in RTL) */}
            <section className="xl:col-span-8 space-y-3">
              {selectedTripFilter && (
                <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2 text-xs">
                  <span className="font-bold text-emerald-300">تعرض الآن: {selectedTripFilter.label}</span>
                  <button
                    onClick={resetToFullTimeline}
                    className="text-slate-200 hover:text-white underline font-bold"
                  >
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
                showHud={showHud}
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
                topPlaces={analytics.topPlaces}
                customNames={customNames}
              />

              {/* Cinema Playback Bar */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3">
                {/* Play/Pause & Restart */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (progress >= 0.999) setProgress(0);
                      setIsPlaying((p) => !p);
                    }}
                    className="w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center transition shadow-md"
                  >
                    {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
                  </button>
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      setProgress(0);
                    }}
                    title="إعادة من البداية"
                    className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                {/* Progress Scrubber */}
                <div className="flex-1 min-w-[160px] flex items-center gap-3">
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
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-extrabold text-slate-300 tabular-nums w-12 text-left">
                    {Math.round(progress * 100)}%
                  </span>
                </div>

                {/* Speed Pills */}
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      onClick={() => setSpeedMultiplier(sp)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition ${
                        speedMultiplier === sp
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                {/* Quick Record Button */}
                <button
                  onClick={handleRecordVideo}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition ${
                    isRecording
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300'
                  }`}
                >
                  <Video className="w-4 h-4" />
                  {isRecording ? 'إيقاف وحفظ' : 'تسجيل فيديو'}
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
