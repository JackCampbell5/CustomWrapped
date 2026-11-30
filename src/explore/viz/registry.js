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
];
