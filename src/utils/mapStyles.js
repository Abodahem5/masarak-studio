export const MAP_STYLES = [
  {
    id: 'streets',
    label: 'الشوارع',
    shortLabel: 'الشوارع',
    layers: ['base-streets'],
    badge: 'ملون',
  },
  {
    id: 'satellite',
    label: 'قمر صناعي هجين',
    shortLabel: 'قمر صناعي',
    layers: ['base-satellite', 'base-sat-roads', 'base-sat-labels'],
    badge: 'HD',
  },
  {
    id: 'esri_streets',
    label: 'شوارع تفصيلية',
    shortLabel: 'تفصيلي',
    layers: ['base-esri-streets'],
    badge: 'دقيق',
  },
  {
    id: 'topo',
    label: 'تضاريس السفر',
    shortLabel: 'تضاريس',
    layers: ['base-topo'],
    badge: 'TravelBoast',
  },
  {
    id: 'dark',
    label: 'ليلي سينمائي',
    shortLabel: 'ليلي',
    layers: ['base-dark'],
    badge: 'Dark',
  },
  {
    id: 'light',
    label: 'فاتح نظيف',
    shortLabel: 'فاتح',
    layers: ['base-light'],
    badge: 'Minimal',
  },
];

export function buildUnifiedMapStyle(initialStyleId = 'streets') {
  const activeStyle = MAP_STYLES.find((s) => s.id === initialStyleId) || MAP_STYLES[0];
  const vis = (layerId) => (activeStyle.layers.includes(layerId) ? 'visible' : 'none');

  return {
    version: 8,
    sources: {
      'src-carto-voyager': {
        type: 'raster',
        tiles: [
          'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
          'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
          'https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap © CARTO',
      },
      'src-esri-sat': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© Esri World Imagery',
      },
      'src-esri-roads': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
      },
      'src-esri-labels': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
      },
      'src-esri-streets': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© Esri World Street Map',
      },
      'src-esri-topo': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© Esri World Topo',
      },
      'src-carto-dark': {
        type: 'raster',
        tiles: [
          'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
          'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
          'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap © CARTO',
      },
      'src-carto-light': {
        type: 'raster',
        tiles: [
          'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
          'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
          'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap © CARTO',
      },
    },
    layers: [
      { id: 'base-streets', type: 'raster', source: 'src-carto-voyager', layout: { visibility: vis('base-streets') } },
      { id: 'base-satellite', type: 'raster', source: 'src-esri-sat', layout: { visibility: vis('base-satellite') } },
      { id: 'base-sat-roads', type: 'raster', source: 'src-esri-roads', layout: { visibility: vis('base-sat-roads') }, paint: { 'raster-opacity': 0.85 } },
      { id: 'base-sat-labels', type: 'raster', source: 'src-esri-labels', layout: { visibility: vis('base-sat-labels') } },
      { id: 'base-esri-streets', type: 'raster', source: 'src-esri-streets', layout: { visibility: vis('base-esri-streets') } },
      { id: 'base-topo', type: 'raster', source: 'src-esri-topo', layout: { visibility: vis('base-topo') } },
      { id: 'base-dark', type: 'raster', source: 'src-carto-dark', layout: { visibility: vis('base-dark') } },
      { id: 'base-light', type: 'raster', source: 'src-carto-light', layout: { visibility: vis('base-light') } },
    ],
  };
}

export const ALL_BASE_LAYER_IDS = [
  'base-streets',
  'base-satellite',
  'base-sat-roads',
  'base-sat-labels',
  'base-esri-streets',
  'base-topo',
  'base-dark',
  'base-light',
];
