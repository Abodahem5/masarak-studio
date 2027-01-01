// Pure client-side parser for Google Maps Timeline.json, Records.json, and GPX

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function calcBearing(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function parseDegreeLatLng(str) {
  if (!str || typeof str !== 'string') return null;
  const matches = str.match(/-?\d+(?:\.\d+)?/g);
  if (!matches || matches.length < 2) return null;
  const lat = parseFloat(matches[0]);
  const lng = parseFloat(matches[1]);
  if (Number.isNaN(lat) || Number.isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

function parseTimeMs(t) {
  if (!t) return null;
  if (typeof t === 'number') return t;
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? null : ms;
}

function formatDateKey(ms) {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseTimelineFile(fileName, textContent) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.gpx') || textContent.trim().startsWith('<')) {
    return parseGpxText(textContent);
  }
  const json = JSON.parse(textContent);
  return parseTimelineJson(json);
}

function parseGpxText(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const nodes = Array.from(doc.querySelectorAll('trkpt, rtept'));
  const rawPoints = [];
  for (const node of nodes) {
    const lat = parseFloat(node.getAttribute('lat'));
    const lng = parseFloat(node.getAttribute('lon'));
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
    const timeEl = node.querySelector('time');
    const timeMs = timeEl ? parseTimeMs(timeEl.textContent) : null;
    rawPoints.push({
      lat,
      lng,
      timeMs: timeMs || Date.now() + rawPoints.length * 60000,
    });
  }
  rawPoints.sort((a, b) => a.timeMs - b.timeMs);
  return {
    rawPoints,
    rawVisits: inferVisitsFromPoints(rawPoints),
    rawActivities: [],
    format: 'GPX',
  };
}

function parseTimelineJson(data) {
  const rawPoints = [];
  const rawVisits = [];
  const rawActivities = [];

  // 1) Modern Google Maps on-device export (semanticSegments)
  if (Array.isArray(data.semanticSegments)) {
    for (const seg of data.semanticSegments) {
      if (Array.isArray(seg.timelinePath)) {
        for (const p of seg.timelinePath) {
          const coords = parseDegreeLatLng(p.point);
          const timeMs = parseTimeMs(p.time);
          if (coords && timeMs) {
            rawPoints.push({ lat: coords.lat, lng: coords.lng, timeMs });
          }
        }
      }
      if (seg.visit && seg.visit.topCandidate) {
        const tc = seg.visit.topCandidate;
        const coords = parseDegreeLatLng(tc.placeLocation?.latLng);
        const startMs = parseTimeMs(seg.startTime);
        const endMs = parseTimeMs(seg.endTime);
        if (coords && startMs && endMs && (seg.visit.hierarchyLevel ?? 0) === 0) {
          rawVisits.push({
            placeId: tc.placeId || null,
            semanticType: tc.semanticType || 'UNKNOWN',
            lat: coords.lat,
            lng: coords.lng,
            startMs,
            endMs,
            durationMin: Math.max(1, Math.round((endMs - startMs) / 60000)),
          });
        }
      }
      if (seg.activity) {
        const startCoords = parseDegreeLatLng(seg.activity.start?.latLng);
        const endCoords = parseDegreeLatLng(seg.activity.end?.latLng);
        const startMs = parseTimeMs(seg.startTime);
        const endMs = parseTimeMs(seg.endTime);
        const distMeters = seg.activity.distanceMeters || 0;
        if (startMs && endMs && distMeters > 0) {
          rawActivities.push({
            startMs,
            endMs,
            distanceKm: distMeters / 1000,
            type: seg.activity.topCandidate?.type || 'IN_PASSENGER_VEHICLE',
            startCoords,
            endCoords,
          });
        }
      }
    }
  }

  // 2) Legacy Takeout Records.json
  if (rawPoints.length === 0 && Array.isArray(data.locations)) {
    for (const loc of data.locations) {
      if (loc.latitudeE7 != null && loc.longitudeE7 != null) {
        const lat = loc.latitudeE7 / 1e7;
        const lng = loc.longitudeE7 / 1e7;
        const timeMs = parseTimeMs(loc.timestamp || (loc.timestampMs ? Number(loc.timestampMs) : null));
        if (timeMs) rawPoints.push({ lat, lng, timeMs });
      }
    }
  }

  // 3) Legacy Takeout Semantic Location History monthly file
  if (rawPoints.length === 0 && Array.isArray(data.timelineObjects)) {
    for (const obj of data.timelineObjects) {
      if (obj.activitySegment) {
        const act = obj.activitySegment;
        const sMs = parseTimeMs(act.duration?.startTimestamp);
        const eMs = parseTimeMs(act.duration?.endTimestamp);
        const wp = act.waypointPath?.waypoints || [];
        if (act.startLocation?.latitudeE7 && sMs) {
          rawPoints.push({ lat: act.startLocation.latitudeE7 / 1e7, lng: act.startLocation.longitudeE7 / 1e7, timeMs: sMs });
        }
        wp.forEach((w, idx) => {
          if (w.latE7 != null && w.lngE7 != null && sMs && eMs) {
            const t = sMs + ((idx + 1) / (wp.length + 1)) * (eMs - sMs);
            rawPoints.push({ lat: w.latE7 / 1e7, lng: w.lngE7 / 1e7, timeMs: t });
          }
        });
        if (act.endLocation?.latitudeE7 && eMs) {
          rawPoints.push({ lat: act.endLocation.latitudeE7 / 1e7, lng: act.endLocation.longitudeE7 / 1e7, timeMs: eMs });
        }
      }
      if (obj.placeVisit?.location) {
        const loc = obj.placeVisit.location;
        const sMs = parseTimeMs(obj.placeVisit.duration?.startTimestamp);
        const eMs = parseTimeMs(obj.placeVisit.duration?.endTimestamp);
        if (loc.latitudeE7 && sMs && eMs) {
          rawVisits.push({
            placeId: loc.placeId || null,
            nameHint: loc.name || null,
            semanticType: loc.semanticType || 'UNKNOWN',
            lat: loc.latitudeE7 / 1e7,
            lng: loc.longitudeE7 / 1e7,
            startMs: sMs,
            endMs: eMs,
            durationMin: Math.max(1, Math.round((eMs - sMs) / 60000)),
          });
        }
      }
    }
  }

  rawPoints.sort((a, b) => a.timeMs - b.timeMs);

  return {
    rawPoints,
    rawVisits: rawVisits.length > 0 ? rawVisits : inferVisitsFromPoints(rawPoints),
    rawActivities,
    format: Array.isArray(data.semanticSegments) ? 'Timeline JSON' : 'Google Takeout',
  };
}

function inferVisitsFromPoints(points) {
  // Cluster dwell stops where user stays within 150m for >= 15 mins
  if (!points || points.length < 2) return [];
  const visits = [];
  let clusterStart = points[0];
  let clusterLast = points[0];

  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const dist = haversineMeters(clusterStart.lat, clusterStart.lng, p.lat, p.lng);
    if (dist <= 150) {
      clusterLast = p;
    } else {
      const durMin = Math.round((clusterLast.timeMs - clusterStart.timeMs) / 60000);
      if (durMin >= 15) {
        visits.push({
          placeId: null,
          semanticType: 'UNKNOWN',
          lat: clusterStart.lat,
          lng: clusterStart.lng,
          startMs: clusterStart.timeMs,
          endMs: clusterLast.timeMs,
          durationMin: durMin,
        });
      }
      clusterStart = p;
      clusterLast = p;
    }
  }
  return visits;
}

export function cleanAndProcessPoints(rawPoints, { startDate, endDate, minDistMeters = 50, smooth = true } = {}) {
  if (!rawPoints || rawPoints.length === 0) return [];
  const startMs = startDate ? new Date(`${startDate}T00:00:00`).getTime() : -Infinity;
  const endMs = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : Infinity;

  const filtered = [];
  for (const p of rawPoints) {
    if (p.timeMs < startMs || p.timeMs > endMs) continue;
    if (filtered.length === 0) {
      filtered.push(p);
    } else {
      const prev = filtered[filtered.length - 1];
      const d = haversineMeters(prev.lat, prev.lng, p.lat, p.lng);
      if (d >= minDistMeters) {
        filtered.push(p);
      }
    }
  }

  // Always include the last point within date range if missed
  const inRange = rawPoints.filter((p) => p.timeMs >= startMs && p.timeMs <= endMs);
  if (inRange.length > 0 && filtered.length > 0) {
    const lastRaw = inRange[inRange.length - 1];
    const lastKept = filtered[filtered.length - 1];
    if (lastRaw.timeMs !== lastKept.timeMs && haversineMeters(lastKept.lat, lastKept.lng, lastRaw.lat, lastRaw.lng) > 10) {
      filtered.push(lastRaw);
    }
  }

  const finalPts = smooth && filtered.length >= 4 && filtered.length <= 2500
    ? smoothRouteCatmullRom(filtered, 3)
    : filtered;

  // Attach cumulative distance in km
  let cumKm = 0;
  return finalPts.map((pt, idx) => {
    if (idx > 0) {
      const prev = finalPts[idx - 1];
      const segM = haversineMeters(prev.lat, prev.lng, pt.lat, pt.lng);
      // Skip impossible teleport jumps (> 120 km in < 2 minutes) from distance sum
      const dtMin = Math.max(0.1, (pt.timeMs - prev.timeMs) / 60000);
      if (!(segM > 120000 && dtMin < 2)) {
        cumKm += segM / 1000;
      }
    }
    return { ...pt, cumKm };
  });
}

function smoothRouteCatmullRom(pts, subdivisions = 3) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    out.push(p1);
    const segDist = haversineMeters(p1.lat, p1.lng, p2.lat, p2.lng);
    // Only subdivide curved moderate segments (not huge gaps or tiny jumps)
    if (segDist < 80 || segDist > 25000) continue;

    for (let s = 1; s < subdivisions; s++) {
      const t = s / subdivisions;
      const t2 = t * t;
      const t3 = t2 * t;
      const lat =
        0.5 *
        (2 * p1.lat +
          (-p0.lat + p2.lat) * t +
          (2 * p0.lat - 5 * p1.lat + 4 * p2.lat - p3.lat) * t2 +
          (-p0.lat + 3 * p1.lat - 3 * p2.lat + p3.lat) * t3);
      const lng =
        0.5 *
        (2 * p1.lng +
          (-p0.lng + p2.lng) * t +
          (2 * p0.lng - 5 * p1.lng + 4 * p2.lng - p3.lng) * t2 +
          (-p0.lng + 3 * p1.lng - 3 * p2.lng + p3.lng) * t3);
      const timeMs = Math.round(p1.timeMs + (p2.timeMs - p1.timeMs) * t);
      out.push({ lat, lng, timeMs });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function extractDaysAndTrips(rawPoints, rawActivities = []) {
  const dayMap = new Map();
  let prev = null;

  for (const p of rawPoints) {
    const key = formatDateKey(p.timeMs);
    if (!dayMap.has(key)) {
      dayMap.set(key, { date: key, km: 0, points: 0, startMs: p.timeMs, endMs: p.timeMs });
    }
    const entry = dayMap.get(key);
    entry.points += 1;
    entry.endMs = p.timeMs;
    if (prev && formatDateKey(prev.timeMs) === key) {
      const d = haversineMeters(prev.lat, prev.lng, p.lat, p.lng);
      if (d >= 30 && d < 150000) {
        entry.km += d / 1000;
      }
    }
    prev = p;
  }

  const days = Array.from(dayMap.values())
    .filter((d) => d.km >= 0.5)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Notable single trips (> 15 km)
  const trips = [];
  if (rawActivities.length > 0) {
    rawActivities
      .filter((a) => a.distanceKm >= 15)
      .sort((a, b) => b.distanceKm - a.distanceKm)
      .slice(0, 20)
      .forEach((a, idx) => {
        trips.push({
          id: `trip-${idx}-${a.startMs}`,
          date: formatDateKey(a.startMs),
          startMs: a.startMs - 120000,
          endMs: a.endMs + 120000,
          distanceKm: a.distanceKm,
          durationMin: Math.max(1, Math.round((a.endMs - a.startMs) / 60000)),
        });
      });
  }

  return { days, trips };
}

export function buildAnalytics(rawPoints, rawVisits = [], rawActivities = []) {
  // 1) Top visited places via placeId or 180m spatial clustering
  const clusters = [];
  for (const v of rawVisits) {
    let found = null;
    if (v.placeId) {
      found = clusters.find((c) => c.placeId === v.placeId);
    }
    if (!found) {
      found = clusters.find((c) => haversineMeters(c.lat, c.lng, v.lat, v.lng) <= 180);
    }
    if (found) {
      found.visits += 1;
      found.totalMinutes += v.durationMin;
      found.lat = (found.lat * (found.visits - 1) + v.lat) / found.visits;
      found.lng = (found.lng * (found.visits - 1) + v.lng) / found.visits;
      if (v.semanticType && v.semanticType !== 'UNKNOWN' && found.semanticType === 'UNKNOWN') {
        found.semanticType = v.semanticType;
      }
      if (v.nameHint && !found.nameHint) found.nameHint = v.nameHint;
      found.lastVisitMs = Math.max(found.lastVisitMs, v.endMs);
    } else {
      clusters.push({
        id: v.placeId || `loc_${v.lat.toFixed(4)}_${v.lng.toFixed(4)}`,
        placeId: v.placeId || null,
        semanticType: v.semanticType || 'UNKNOWN',
        nameHint: v.nameHint || null,
        lat: v.lat,
        lng: v.lng,
        visits: 1,
        totalMinutes: v.durationMin,
        lastVisitMs: v.endMs,
      });
    }
  }

  const topPlaces = clusters
    .sort((a, b) => b.visits - a.visits || b.totalMinutes - a.totalMinutes)
    .slice(0, 12)
    .map((c, idx) => {
      let defaultName = c.nameHint || `منطقة #${idx + 1}`;
      let tag = 'وجهة متكررة';
      if (c.semanticType === 'INFERRED_HOME' || c.semanticType === 'HOME') {
        defaultName = 'المنزل';
        tag = 'السكن';
      } else if (c.semanticType === 'INFERRED_WORK' || c.semanticType === 'WORK') {
        defaultName = 'العمل / الجامعة';
        tag = 'الدوام';
      }
      return {
        ...c,
        defaultName,
        tag,
        totalHours: +(c.totalMinutes / 60).toFixed(1),
      };
    });

  // 2) Activity by weekday (0=Sun .. 6=Sat) & by hour (0..23)
  const weekdayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const weekdayKm = Array(7).fill(0);
  const hourKm = Array(24).fill(0);
  const activeDaySet = new Set();
  let totalKm = 0;

  for (let i = 1; i < rawPoints.length; i++) {
    const p1 = rawPoints[i - 1];
    const p2 = rawPoints[i];
    const d = haversineMeters(p1.lat, p1.lng, p2.lat, p2.lng);
    if (d >= 35 && d < 120000) {
      const km = d / 1000;
      const dt = new Date(p2.timeMs);
      weekdayKm[dt.getDay()] += km;
      hourKm[dt.getHours()] += km;
      activeDaySet.add(formatDateKey(p2.timeMs));
      totalKm += km;
    }
  }

  const longestTripKm = rawActivities.reduce((mx, a) => Math.max(mx, a.distanceKm || 0), 0);
  const peakHour = hourKm.indexOf(Math.max(...hourKm));
  const peakWeekdayIdx = weekdayKm.indexOf(Math.max(...weekdayKm));

  return {
    totalKm: +totalKm.toFixed(1),
    activeDays: activeDaySet.size,
    avgDailyKm: activeDaySet.size > 0 ? +(totalKm / activeDaySet.size).toFixed(1) : 0,
    totalVisits: rawVisits.length,
    uniquePlaces: clusters.length,
    longestTripKm: +longestTripKm.toFixed(1),
    peakHour,
    peakWeekday: weekdayNames[peakWeekdayIdx] || '—',
    weekdayStats: weekdayNames.map((name, idx) => ({ name, km: +weekdayKm[idx].toFixed(1) })),
    hourStats: hourKm.map((km, hour) => ({ hour, km: +km.toFixed(1) })),
    topPlaces,
  };
}

export function exportPointsToGpx(points, title = 'Masarak Studio Route') {
  const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Masarak Studio" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${esc(title)}</name></metadata>`,
    '  <trk>',
    `    <name>${esc(title)}</name>`,
    '    <trkseg>',
  ];
  for (const p of points) {
    lines.push(
      `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lng.toFixed(7)}"><time>${new Date(p.timeMs).toISOString()}</time></trkpt>`
    );
  }
  lines.push('    </trkseg>', '  </trk>', '</gpx>');
  return lines.join('\n');
}

export function createDemoDataset() {
  // Realistic scenic road trip from Buraydah -> Al Ghat -> Majmaah -> Diriyah -> Riyadh
  const waypoints = [
    { lat: 26.3967, lng: 43.9527, label: 'بريدة — نقطة الانطلاق', stopMin: 40, type: 'INFERRED_HOME' },
    { lat: 26.3489, lng: 43.7686, label: 'جامعة القصيم', stopMin: 95, type: 'INFERRED_WORK' },
    { lat: 26.2575, lng: 44.0254, label: 'عنيزة', stopMin: 35, type: 'UNKNOWN' },
    { lat: 26.0592, lng: 44.5210, label: 'أم حزم', stopMin: 15, type: 'UNKNOWN' },
    { lat: 26.0268, lng: 44.9605, label: 'الغاط التراثية', stopMin: 45, type: 'UNKNOWN' },
    { lat: 25.9035, lng: 45.3441, label: 'المجمعة', stopMin: 25, type: 'UNKNOWN' },
    { lat: 25.5540, lng: 45.7520, label: 'روضة سدير', stopMin: 20, type: 'UNKNOWN' },
    { lat: 25.0950, lng: 46.1820, label: 'حريملاء', stopMin: 15, type: 'UNKNOWN' },
    { lat: 24.7341, lng: 46.5752, label: 'الدرعية — مطل البجيري', stopMin: 120, type: 'UNKNOWN' },
    { lat: 24.7117, lng: 46.6745, label: 'الرياض — برج المملكة', stopMin: 90, type: 'UNKNOWN' },
  ];

  const baseTime = new Date('2026-12-18T08:00:00+03:00').getTime();
  let cursorMs = baseTime;
  const rawPoints = [];
  const rawVisits = [];

  for (let i = 0; i < waypoints.length; i++) {
    const wp = waypoints[i];
    const visitStart = cursorMs;
    const visitEnd = cursorMs + wp.stopMin * 60000;
    rawVisits.push({
      placeId: `demo-${i}`,
      nameHint: wp.label,
      semanticType: wp.type,
      lat: wp.lat,
      lng: wp.lng,
      startMs: visitStart,
      endMs: visitEnd,
      durationMin: wp.stopMin,
    });
    rawPoints.push({ lat: wp.lat, lng: wp.lng, timeMs: visitStart });
    cursorMs = visitEnd;

    if (i < waypoints.length - 1) {
      const next = waypoints[i + 1];
      const steps = 16;
      const distKm = haversineMeters(wp.lat, wp.lng, next.lat, next.lng) / 1000;
      const driveMs = Math.max(12, Math.round((distKm / 95) * 60)) * 60000;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        // Subtle natural curve offset
        const curve = Math.sin(t * Math.PI) * 0.018 * (i % 2 === 0 ? 1 : -1);
        rawPoints.push({
          lat: wp.lat + (next.lat - wp.lat) * t + curve,
          lng: wp.lng + (next.lng - wp.lng) * t - curve * 0.6,
          timeMs: Math.round(cursorMs + driveMs * t),
        });
      }
      cursorMs += driveMs;
    }
  }

  return {
    rawPoints,
    rawVisits,
    rawActivities: [
      {
        startMs: baseTime,
        endMs: cursorMs,
        distanceKm: 398.4,
        type: 'IN_PASSENGER_VEHICLE',
      },
    ],
    format: 'مسار تجريبي',
  };
}
