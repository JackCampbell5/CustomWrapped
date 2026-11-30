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
export const VIZ_REGISTRY = [];
