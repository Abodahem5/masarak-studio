import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Clock,
  Route,
  Calendar,
  Flame,
  Download,
  Edit3,
  Check,
  Navigation,
  Sparkles,
  BarChart3,
} from 'lucide-react';
import { downloadSummaryCard } from '../utils/summaryCard';

async function reverseGeocodeArabic(lat, lng) {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=ar`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const parts = [data.locality, data.city, data.principalSubdivision].filter(Boolean);
    const unique = [...new Set(parts)];
    return unique.slice(0, 2).join(' — ') || null;
  } catch {
    return null;
  }
}

export default function AnalyticsPanel({
  analytics,
  customNames,
  onSaveCustomName,
  onFlyToPlace,
  showHeatmap,
  onToggleHeatmap,
  tripTitle,
  dateRange,
}) {
  const [resolvedNames, setResolvedNames] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [loadingGeo, setLoadingGeo] = useState(false);

  // Resolve Arabic area names on demand (rate-friendly client-side)
  useEffect(() => {
    let cancelled = false;
    async function loadNames() {
      if (!analytics?.topPlaces?.length) return;
      setLoadingGeo(true);
      const next = {};
      for (const place of analytics.topPlaces.slice(0, 8)) {
        if (cancelled) return;
        if (place.nameHint || customNames[place.id]) continue;
        const name = await reverseGeocodeArabic(place.lat, place.lng);
        if (name) {
          next[place.id] = name;
          setResolvedNames((prev) => ({ ...prev, [place.id]: name }));
        }
      }
      if (!cancelled) setLoadingGeo(false);
    }
    loadNames();
    return () => {
      cancelled = true;
    };
  }, [analytics?.topPlaces]);

  if (!analytics) return null;

  const maxWeekdayKm = Math.max(1, ...analytics.weekdayStats.map((w) => w.km));
  const maxHourKm = Math.max(1, ...analytics.hourStats.map((h) => h.km));

  const enrichedAnalytics = {
    ...analytics,
    topPlaces: analytics.topPlaces.map((p) => ({
      ...p,
      resolvedName: resolvedNames[p.id] || null,
    })),
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            إحصائيات رحلاتك وأكثر المناطق زيارة
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            تحليل فوري لمسارك بالكامل داخل جهازك • اضغط على أي مكان للانتقال إليه على الخريطة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onToggleHeatmap}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition ${
              showHeatmap
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Flame className="w-4 h-4" />
            {showHeatmap ? 'الخريطة الحرارية مفعّلة' : 'عرض الخريطة الحرارية'}
          </button>

          <button
            onClick={() =>
              downloadSummaryCard({
                analytics: enrichedAnalytics,
                customNames,
                tripTitle,
                dateRange,
              })
            }
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition shadow-lg shadow-emerald-500/20"
          >
            <Download className="w-4 h-4" />
            تحميل بطاقة ملخص رحلاتي (PNG)
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          icon={<Route className="w-5 h-5 text-emerald-400" />}
          label="إجمالي المسافة"
          value={`${analytics.totalKm.toLocaleString('en-US')} كم`}
          sub={`أطول رحلة: ${analytics.longestTripKm} كم`}
        />
        <KpiCard
          icon={<Calendar className="w-5 h-5 text-cyan-400" />}
          label="الأيام النشطة"
          value={`${analytics.activeDays} يوم`}
          sub={`المتوسط: ${analytics.avgDailyKm} كم / يوم`}
        />
        <KpiCard
          icon={<MapPin className="w-5 h-5 text-amber-400" />}
          label="الزيارات المسجلة"
          value={`${analytics.totalVisits} زيارة`}
          sub={`${analytics.uniquePlaces} موقع مختلف`}
        />
        <KpiCard
          icon={<Clock className="w-5 h-5 text-purple-400" />}
          label="وقت الذروة"
          value={`${String(analytics.peakHour).padStart(2, '0')}:00`}
          sub={`أنشط يوم: ${analytics.peakWeekday}`}
        />
      </div>

      {/* Main Grid: Top Places + Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Top Visited Places */}
        <div className="lg:col-span-7 bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              أكثر 10 مناطق ترددت عليها
            </h3>
            {loadingGeo && (
              <span className="text-[11px] text-cyan-400 animate-pulse">جاري جلب أسماء الأحياء بالعربي...</span>
            )}
          </div>

          {analytics.topPlaces.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              لم يتم العثور على زيارات كافية في هذا الملف.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[470px] overflow-y-auto pl-1">
              {analytics.topPlaces.slice(0, 10).map((place, index) => {
                const displayName =
                  customNames[place.id] ||
                  (place.semanticType === 'INFERRED_HOME'
                    ? `المنزل${resolvedNames[place.id] ? ` (${resolvedNames[place.id]})` : ''}`
                    : place.semanticType === 'INFERRED_WORK'
                    ? `العمل / الجامعة${resolvedNames[place.id] ? ` (${resolvedNames[place.id]})` : ''}`
                    : resolvedNames[place.id] || place.defaultName);

                const isEditing = editingId === place.id;
                const pct = Math.min(100, Math.round((place.visits / analytics.topPlaces[0].visits) * 100));

                return (
                  <div
                    key={place.id}
                    className="group bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800/90 rounded-xl p-3 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-black text-sm flex items-center justify-center shrink-0">
                          {index + 1}
                        </div>

                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={draftName}
                                onChange={(e) => setDraftName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    onSaveCustomName(place.id, draftName.trim());
                                    setEditingId(null);
                                  }
                                }}
                                autoFocus
                                className="w-full bg-slate-900 border border-emerald-500/60 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                                placeholder="اكتب اسماً مخصصاً للمكان..."
                              />
                              <button
                                onClick={() => {
                                  onSaveCustomName(place.id, draftName.trim());
                                  setEditingId(null);
                                }}
                                className="p-1.5 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-slate-100 truncate">{displayName}</span>
                              <button
                                onClick={() => {
                                  setEditingId(place.id);
                                  setDraftName(customNames[place.id] || displayName);
                                }}
                                title="تعديل اسم المكان"
                                className="opacity-60 hover:opacity-100 text-slate-400 hover:text-emerald-400 transition"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5">
                            <span className="text-emerald-400 font-bold">{place.visits} زيارة</span>
                            <span>•</span>
                            <span>{place.totalHours} ساعة إجمالاً</span>
                            <span className="hidden sm:inline text-slate-600">
                              ({place.lat.toFixed(4)}, {place.lng.toFixed(4)})
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => onFlyToPlace(place)}
                        className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-200 text-xs font-bold transition"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        على الخريطة
                      </button>
                    </div>

                    {/* Visual frequency bar */}
                    <div className="mt-2.5 h-1.5 w-full bg-slate-800/80 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-l from-emerald-400 to-cyan-400 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Charts Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Weekday Activity Chart */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
            <h3 className="text-sm font-extrabold text-white mb-4">نشاطك حسب أيام الأسبوع (كم)</h3>
            <div className="space-y-2.5">
              {analytics.weekdayStats.map((item) => {
                const pct = Math.max(3, Math.round((item.km / maxWeekdayKm) * 100));
                return (
                  <div key={item.name} className="flex items-center gap-3 text-xs">
                    <span className="w-16 text-slate-300 font-bold shrink-0">{item.name}</span>
                    <div className="flex-1 h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-800/70">
                      <div
                        className="h-full bg-gradient-to-l from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-16 text-left text-slate-400 font-bold tabular-nums">{item.km} كم</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Peak Driving Hours Chart */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
            <h3 className="text-sm font-extrabold text-white mb-4">ساعات الذروة في التنقل (00 – 23)</h3>
            <div className="flex items-end gap-1 h-36 pt-2">
              {analytics.hourStats.map((h) => {
                const heightPct = Math.max(4, Math.round((h.km / maxHourKm) * 100));
                const isPeak = h.hour === analytics.peakHour;
                return (
                  <div key={h.hour} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute -top-7 bg-slate-950 text-[10px] text-emerald-300 font-bold px-1.5 py-0.5 rounded border border-slate-700 whitespace-nowrap z-10">
                      {h.hour}:00 ({h.km} كم)
                    </div>
                    <div
                      className={`w-full rounded-t-sm transition-all ${
                        isPeak ? 'bg-amber-400' : 'bg-cyan-500/75 group-hover:bg-emerald-400'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-2 font-bold">
              <span>12 ص</span>
              <span>6 ص</span>
              <span>12 م</span>
              <span>6 م</span>
              <span>11 م</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ icon, label, value, sub }) {
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold text-slate-400">{label}</span>
        {icon}
      </div>
      <div className="text-xl sm:text-2xl font-black text-white tabular-nums">{value}</div>
      <div className="text-[11px] text-slate-400 mt-1">{sub}</div>
    </div>
  );
}
