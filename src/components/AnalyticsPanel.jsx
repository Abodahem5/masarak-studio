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
  Upload,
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
  hasData,
  onRequestUpload,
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

  useEffect(() => {
    let cancelled = false;
    async function loadNames() {
      if (!hasData || !analytics?.topPlaces?.length) return;
      setLoadingGeo(true);
      for (const place of analytics.topPlaces.slice(0, 8)) {
        if (cancelled) return;
        if (place.nameHint || customNames[place.id]) continue;
        const name = await reverseGeocodeArabic(place.lat, place.lng);
        if (name && !cancelled) {
          setResolvedNames((prev) => ({ ...prev, [place.id]: name }));
        }
      }
      if (!cancelled) setLoadingGeo(false);
    }
    loadNames();
    return () => {
      cancelled = true;
    };
  }, [hasData, analytics?.topPlaces]);

  if (!hasData || !analytics) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
            <BarChart3 className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-black text-white">لا توجد بيانات إحصائية بعد</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            ارفع ملف التايم لاين الخاص بك (<span className="text-slate-200 font-bold">Timeline.json</span> أو{' '}
            <span className="text-slate-200 font-bold">GPX</span>) لعرض أكثر المناطق التي زرتها، والخريطة الحرارية، وساعات الذروة.
          </p>
          <button
            onClick={onRequestUpload}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition shadow-lg shadow-rose-600/25"
          >
            <Upload className="w-4 h-4" />
            رفع ملف التايم لاين الآن
          </button>
        </div>
      </div>
    );
  }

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
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/75 border border-slate-800/90 rounded-3xl p-5">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-rose-500" />
            إحصائيات سفراتك وأكثر المناطق زيارة
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            تحليل كامل داخل متصفحك فقط • اضغط على أي منطقة للانتقال إليها مباشرة على الخريطة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onToggleHeatmap}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold border transition ${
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
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-500 text-white transition shadow-lg shadow-rose-600/25"
          >
            <Download className="w-4 h-4" />
            تحميل بطاقة ملخص سفراتي (PNG)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          icon={<Route className="w-5 h-5 text-rose-400" />}
          label="إجمالي المسافة"
          value={`${analytics.totalKm.toLocaleString('en-US')} km`}
          sub={`أطول رحلة: ${analytics.longestTripKm} km`}
          ltrValue
        />
        <KpiCard
          icon={<Calendar className="w-5 h-5 text-sky-400" />}
          label="الأيام النشطة"
          value={`${analytics.activeDays} يوم`}
          sub={`المتوسط: ${analytics.avgDailyKm} km / يوم`}
        />
        <KpiCard
          icon={<MapPin className="w-5 h-5 text-amber-400" />}
          label="الزيارات المسجلة"
          value={`${analytics.totalVisits} زيارة`}
          sub={`${analytics.uniquePlaces} موقع مختلف`}
        />
        <KpiCard
          icon={<Clock className="w-5 h-5 text-emerald-400" />}
          label="وقت الذروة"
          value={`${String(analytics.peakHour).padStart(2, '0')}:00`}
          sub={`أنشط يوم: ${analytics.peakWeekday}`}
          ltrValue
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-slate-900/75 border border-slate-800/90 rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rose-400" />
              أكثر 10 مناطق زرتها
            </h3>
            {loadingGeo && <span className="text-[11px] text-sky-400 animate-pulse">جاري جلب أسماء المناطق...</span>}
          </div>

          {analytics.topPlaces.length === 0 ? (
            <p className="text-sm text-slate-400 py-10 text-center">لم يتم العثور على زيارات في هذا الملف.</p>
          ) : (
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto pl-1">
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
                    className="bg-slate-950/60 hover:bg-slate-800/60 border border-slate-800/80 rounded-2xl p-3.5 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-black text-sm flex items-center justify-center shrink-0">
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
                                className="w-full bg-slate-900 border border-rose-500/60 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                                placeholder="اسم مخصص للمكان..."
                              />
                              <button
                                onClick={() => {
                                  onSaveCustomName(place.id, draftName.trim());
                                  setEditingId(null);
                                }}
                                className="p-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-500"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-white truncate">{displayName}</span>
                              <button
                                onClick={() => {
                                  setEditingId(place.id);
                                  setDraftName(customNames[place.id] || displayName);
                                }}
                                title="تعديل الاسم"
                                className="opacity-50 hover:opacity-100 text-slate-300 hover:text-rose-400 transition"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <div className="flex items-center gap-2.5 text-[11px] text-slate-400 mt-0.5">
                            <span className="text-rose-400 font-bold">{place.visits} زيارة</span>
                            <span>•</span>
                            <span>{place.totalHours} ساعة إجمالاً</span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => onFlyToPlace(place)}
                        className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-100 text-xs font-bold transition"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        الموقع
                      </button>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full bg-slate-800/80 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-l from-rose-500 to-amber-400 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-slate-900/75 border border-slate-800/90 rounded-3xl p-5">
            <h3 className="text-sm font-extrabold text-white mb-4">المسافة حسب أيام الأسبوع</h3>
            <div className="space-y-3">
              {analytics.weekdayStats.map((item) => {
                const pct = Math.max(4, Math.round((item.km / maxWeekdayKm) * 100));
                return (
                  <div key={item.name} className="flex items-center gap-3 text-xs">
                    <span className="w-16 text-slate-300 font-bold shrink-0">{item.name}</span>
                    <div className="flex-1 h-2.5 bg-slate-950 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-l from-rose-500 to-orange-400 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span dir="ltr" className="w-20 text-left text-slate-400 font-bold tabular-nums">
                      {item.km} km
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-900/75 border border-slate-800/90 rounded-3xl p-5">
            <h3 className="text-sm font-extrabold text-white mb-4">ساعات الذروة في التنقل</h3>
            <div className="flex items-end gap-1 h-36 pt-2">
              {analytics.hourStats.map((h) => {
                const heightPct = Math.max(5, Math.round((h.km / maxHourKm) * 100));
                const isPeak = h.hour === analytics.peakHour;
                return (
                  <div key={h.hour} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                    <div
                      dir="ltr"
                      className="opacity-0 group-hover:opacity-100 pointer-events-none absolute -top-7 bg-slate-950 text-[10px] text-white font-bold px-2 py-0.5 rounded-md border border-slate-700 whitespace-nowrap z-10"
                    >
                      {h.hour}:00 ({h.km} km)
                    </div>
                    <div
                      className={`w-full rounded-t-sm transition-all ${
                        isPeak ? 'bg-rose-500' : 'bg-sky-500/70 group-hover:bg-rose-400'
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

function KpiCard({ icon, label, value, sub, ltrValue = false }) {
  return (
    <div className="bg-slate-900/75 border border-slate-800/90 rounded-3xl p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold text-slate-400">{label}</span>
        {icon}
      </div>
      <div dir={ltrValue ? 'ltr' : 'rtl'} className="text-xl sm:text-2xl font-black text-white tabular-nums text-right">
        {value}
      </div>
      <div className="text-[11px] text-slate-400 mt-1">{sub}</div>
    </div>
  );
}
