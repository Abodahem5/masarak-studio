export const MAP_STYLES = [
  { id: 'travel', label: 'Travel', icon: '✈️', isLight: true, desc: 'نمط TravelBoast' },
  { id: 'satellite', label: 'أقمار صناعية', icon: '🛰️', isLight: false, desc: 'قمر صناعي هجين' },
  { id: 'streets', label: 'شوارع', icon: '🗺️', isLight: true, desc: 'شوارع تفصيلية' },
  { id: 'topo', label: 'تضاريس', icon: '⛰️', isLight: true, desc: 'جبال وطرق' },
  { id: 'dark', label: 'ليلي', icon: '🌙', isLight: false, desc: 'داكن سينمائي' },
  { id: 'atlas', label: 'أطلس', icon: '🧭', isLight: true, desc: 'أطلس عالمي' },
];

const styleCache = new Map();

function buildEsriRasterStyle(styleId) {
  if (styleId === 'satellite') {
    return {
      version: 8,
      sources: {
        sat: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 17,
          attribution: '© Esri World Imagery',
        },
        roads: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16,
        },
        labels: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16,
        },
      },
      layers: [
        { id: 'base-sat', type: 'raster', source: 'sat' },
        { id: 'base-sat-roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.8 } },
        { id: 'base-sat-labels', type: 'raster', source: 'labels' },
      ],
    };
  }

  if (styleId === 'topo') {
    return {
      version: 8,
      sources: {
        topo: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16,
          attribution: '© Esri World Topo',
        },
      },
      layers: [{ id: 'base-topo', type: 'raster', source: 'topo' }],
    };
  }

  if (styleId === 'atlas') {
    return {
      version: 8,
      sources: {
        atlas: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 15,
          attribution: '© Esri / National Geographic',
        },
      },
      layers: [{ id: 'base-atlas', type: 'raster', source: 'atlas' }],
    };
  }

  if (styleId === 'dark') {
    return {
      version: 8,
      sources: {
        darkBase: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 15,
          attribution: '© Esri Dark Canvas',
        },
        darkRef: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 15,
        },
      },
      layers: [
        { id: 'base-dark', type: 'raster', source: 'darkBase' },
        { id: 'base-dark-ref', type: 'raster', source: 'darkRef' },
      ],
    };
  }

  if (styleId === 'streets') {
    return {
      version: 8,
      sources: {
        streets: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16,
          attribution: '© Esri World Street Map',
        },
      },
      layers: [{ id: 'base-streets', type: 'raster', source: 'streets' }],
    };
  }

  // Fallback for 'travel' if vector tiles are unreachable
  return {
    version: 8,
    sources: {
      lightBase: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 15,
        attribution: '© Esri Light Canvas',
      },
      lightRef: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 15,
      },
    },
    layers: [
      {
        id: 'base-travel-fallback',
        type: 'raster',
        source: 'lightBase',
        paint: { 'raster-saturation': 0.25, 'raster-contrast': 0.08 },
      },
      { id: 'base-travel-ref', type: 'raster', source: 'lightRef' },
    ],
  };
}

function applyArabicLabels(layer) {
  if (layer.type !== 'symbol' || !layer.layout || !layer.layout['text-field']) return;
  const id = (layer.id || '').toLowerCase();
  // Keep highway shields numeric
  if (id.includes('shield') || id.includes('housenumber') || id.includes('ref')) return;
  layer.layout['text-field'] = ['coalesce', ['get', 'name:ar'], ['get', 'name:latin'], ['get', 'name']];
}

function styleAsTravelBoast(rawStyle) {
  const style = JSON.parse(JSON.stringify(rawStyle));
  style.layers = (style.layers || [])
    .filter((layer) => {
      const id = (layer.id || '').toLowerCase();
      // Remove noisy POIs & 3D clutter for pure TravelBoast aesthetic
      if (id.includes('poi') || id.includes('aeroway_label') || id.includes('housenumber')) return false;
      return true;
    })
    .map((layer) => {
      const id = (layer.id || '').toLowerCase();
      layer.paint = layer.paint || {};
      layer.layout = layer.layout || {};

      if (layer.type === 'background') {
        layer.paint['background-color'] = '#f2f1ec';
      } else if (id.includes('water') && layer.type === 'fill') {
        layer.paint['fill-color'] = '#74c6ef';
        layer.paint['fill-opacity'] = 1;
      } else if (id.includes('waterway') && layer.type === 'line') {
        layer.paint['line-color'] = '#74c6ef';
      } else if (
        (id.includes('park') || id.includes('wood') || id.includes('forest') || id.includes('grass') || id.includes('landcover')) &&
        layer.type === 'fill'
      ) {
        layer.paint['fill-color'] = '#e7ecdf';
        layer.paint['fill-opacity'] = 0.65;
      } else if (id.includes('building') && (layer.type === 'fill' || layer.type === 'fill-extrusion')) {
        layer.minzoom = Math.max(layer.minzoom || 13, 14);
        if (layer.type === 'fill') {
          layer.paint['fill-color'] = '#e5e3dc';
          layer.paint['fill-opacity'] = 0.45;
        }
      } else if ((id.includes('boundary') || id.includes('admin')) && layer.type === 'line') {
        layer.paint['line-color'] = '#9ca3af';
        layer.paint['line-opacity'] = 0.7;
      } else if (
        (id.includes('road') || id.includes('highway') || id.includes('motorway') || id.includes('trunk') || id.includes('tunnel') || id.includes('bridge')) &&
        layer.type === 'line'
      ) {
        // Keep roads super clean and subtle so the red TravelBoast route pops
        if (id.includes('motorway') || id.includes('trunk') || id.includes('primary')) {
          layer.minzoom = Math.max(layer.minzoom || 5, 6);
          layer.paint['line-color'] = '#dedbd2';
        } else {
          layer.minzoom = Math.max(layer.minzoom || 10, 11);
          layer.paint['line-color'] = '#e8e6df';
        }
      }

      if (layer.type === 'symbol') {
        applyArabicLabels(layer);
        if (id.includes('water')) {
          layer.paint['text-color'] = '#256fa1';
          layer.paint['text-halo-color'] = 'rgba(255,255,255,0.65)';
          layer.paint['text-halo-width'] = 1.2;
        } else {
          layer.paint['text-color'] = '#1f2937';
          layer.paint['text-halo-color'] = '#ffffff';
          layer.paint['text-halo-width'] = 1.8;
        }
      }

      return layer;
    });

  return style;
}

function styleAsArabicStreets(rawStyle) {
  const style = JSON.parse(JSON.stringify(rawStyle));
  style.layers = (style.layers || []).map((layer) => {
    if (layer.type === 'symbol') {
      applyArabicLabels(layer);
    }
    return layer;
  });
  return style;
}

function styleAsArabicDark(rawStyle) {
  const style = JSON.parse(JSON.stringify(rawStyle));
  style.layers = (style.layers || [])
    .filter((l) => !(l.id || '').toLowerCase().includes('poi'))
    .map((layer) => {
      const id = (layer.id || '').toLowerCase();
      layer.paint = layer.paint || {};
      if (layer.type === 'background') {
        layer.paint['background-color'] = '#0b1220';
      } else if (id.includes('water') && layer.type === 'fill') {
        layer.paint['fill-color'] = '#14294a';
      } else if (id.includes('waterway') && layer.type === 'line') {
        layer.paint['line-color'] = '#14294a';
      } else if (layer.type === 'fill' && (id.includes('land') || id.includes('park') || id.includes('building'))) {
        layer.paint['fill-color'] = id.includes('building') ? '#1e293b' : '#111a2e';
      } else if (layer.type === 'line' && (id.includes('road') || id.includes('highway') || id.includes('motorway'))) {
        layer.paint['line-color'] = id.includes('motorway') || id.includes('trunk') ? '#334155' : '#1e293b';
      } else if (layer.type === 'line' && (id.includes('boundary') || id.includes('admin'))) {
        layer.paint['line-color'] = '#475569';
      } else if (layer.type === 'symbol') {
        applyArabicLabels(layer);
        layer.paint['text-color'] = id.includes('water') ? '#60a5fa' : '#e2e8f0';
        layer.paint['text-halo-color'] = '#020617';
        layer.paint['text-halo-width'] = 1.6;
      }
      return layer;
    });
  return style;
}

async function fetchJsonWithTimeout(url, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveMapStyle(styleId, forceRasterFallback = false) {
  const cacheKey = `${styleId}:${forceRasterFallback ? 'raster' : 'auto'}`;
  if (styleCache.has(cacheKey)) {
    return JSON.parse(JSON.stringify(styleCache.get(cacheKey)));
  }

  // Esri-native styles (proven fast & reliable)
  if (forceRasterFallback || styleId === 'satellite' || styleId === 'topo' || styleId === 'atlas') {
    const raster = buildEsriRasterStyle(styleId);
    styleCache.set(cacheKey, raster);
    return raster;
  }

  // Vector styles via OpenFreeMap (Arabic labels + exact TravelBoast look) with automatic Esri fallback
  try {
    const endpoint =
      styleId === 'streets'
        ? 'https://tiles.openfreemap.org/styles/liberty'
        : 'https://tiles.openfreemap.org/styles/positron';

    const raw = await fetchJsonWithTimeout(endpoint, 4000);
    let styled;
    if (styleId === 'travel') styled = styleAsTravelBoast(raw);
    else if (styleId === 'dark') styled = styleAsArabicDark(raw);
    else styled = styleAsArabicStreets(raw);

    styleCache.set(cacheKey, styled);
    return JSON.parse(JSON.stringify(styled));
  } catch (err) {
    console.warn(`Vector style (${styleId}) unavailable, switching seamlessly to Esri raster:`, err?.message);
    const fallback = buildEsriRasterStyle(styleId);
    styleCache.set(cacheKey, fallback);
    return fallback;
  }
}
