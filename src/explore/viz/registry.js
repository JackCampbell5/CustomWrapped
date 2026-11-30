import { lazy } from 'react';
import { loadViz } from '../../data/load.js';

// Dev lab registry. Add one entry per visualization:
// {
//   id: 'my-viz',
//   label: 'My viz',
//   component: lazy(() => import('./MyViz.jsx')),   // receives { data, scope, ...props }
//   load: (scope) => loadViz('my-viz').then((d) => d?.byScope?.[scope] ?? null),
//   defaultProps: { metric: 'minutes' },
//   props: [{ name: 'metric', type: 'select', options: ['minutes', 'streams'] },
//           { name: 'top', type: 'number', min: 1, max: 50, step: 1 },
//           { name: 'showLabels', type: 'boolean' }],
// }
/** @type {{ id: string, label: string, component: any, load: (scope: string) => Promise<any>, defaultProps?: object, props?: { name: string, type: 'number'|'select'|'boolean', min?: number, max?: number, step?: number, options?: any[] }[] }[]} */
export const VIZ_REGISTRY = [
  {
    id: 'clock',
    label: 'Listening clock',
    component: lazy(() => import('./ListeningClock.jsx')),
    load: (scope) => loadViz(`clock-${scope}`),
    defaultProps: { kind: 'music', innerRadius: 0.24, ringGap: 1.5, padAngle: 0.012, colorScale: 'quantile', showNeedle: true, showLabels: true },
    props: [
      { name: 'kind', type: 'select', options: ['music', 'podcast'] },
      { name: 'innerRadius', type: 'number', min: 0, max: 0.7, step: 0.02 },
      { name: 'ringGap', type: 'number', min: 0, max: 8, step: 0.5 },
      { name: 'padAngle', type: 'number', min: 0, max: 0.1, step: 0.004 },
      { name: 'colorScale', type: 'select', options: ['quantile', 'sqrt'] },
      { name: 'showNeedle', type: 'boolean' },
      { name: 'showLabels', type: 'boolean' },
    ],
  },
  {
    id: 'river',
    label: 'Artist river',
    component: lazy(() => import('./ArtistRiver.jsx')),
    load: (scope) => loadViz(`river-${scope}`),
    defaultProps: { topN: 25, offset: 'wiggle', curve: 'basis', labelMinThickness: 14, height: 420 },
    props: [
      { name: 'topN', type: 'number', min: 3, max: 25, step: 1 },
      { name: 'offset', type: 'select', options: ['wiggle', 'silhouette', 'expand'] },
      { name: 'curve', type: 'select', options: ['basis', 'monotone', 'step'] },
      { name: 'labelMinThickness', type: 'number', min: 8, max: 40, step: 1 },
      { name: 'height', type: 'number', min: 200, max: 800, step: 20 },
    ],
  },
  {
    id: 'vinyl',
    label: 'Vinyl record',
    component: lazy(() => import('./VinylRecord.jsx')),
    load: (scope) => loadViz(`vinyl-${scope}`),
    defaultProps: { kind: 'music', turns: 6, minWidth: 300, maxWidth: 560, sheen: true, showMonthLabels: true, spinOnHover: true },
    props: [
      { name: 'kind', type: 'select', options: ['music', 'podcasts', 'both'] },
      { name: 'turns', type: 'number', min: 3, max: 12, step: 1 },
      { name: 'minWidth', type: 'number', min: 200, max: 500, step: 20 },
      { name: 'maxWidth', type: 'number', min: 320, max: 900, step: 20 },
      { name: 'sheen', type: 'boolean' },
      { name: 'showMonthLabels', type: 'boolean' },
      { name: 'spinOnHover', type: 'boolean' },
    ],
  },
  {
    id: 'garden',
    label: 'Song garden',
    component: lazy(() => import('./SongGarden.jsx')),
    load: (scope) => loadViz(`garden-${scope}`),
    defaultProps: { count: 50, sort: 'first', petalScale: 1, stemScale: 1, showLabels: true, columns: 0 },
    props: [
      { name: 'count', type: 'select', options: [50, 100] },
      { name: 'sort', type: 'select', options: ['first', 'streams'] },
      { name: 'petalScale', type: 'number', min: 0.5, max: 1.5, step: 0.1 },
      { name: 'stemScale', type: 'number', min: 0.4, max: 1.6, step: 0.1 },
      { name: 'showLabels', type: 'boolean' },
      { name: 'columns', type: 'number', min: 0, max: 24, step: 1 },
    ],
  },
];
