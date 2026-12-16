// Dev-only playground (#/lab, #/lab/<vizId>/<scope>). Not included in production builds.
import { Suspense, useEffect, useState } from 'react';
import { navigate } from '../../lib/route.js';
import { TipLayer } from '../ui.jsx';
import { VIZ_REGISTRY } from './registry.js';

const field = 'rounded-lg border border-strong/10 bg-surface px-2 py-1 text-sm text-fg';

export default function Lab({ index, vizId, scopeId }) {
  const entry = VIZ_REGISTRY.find((v) => v.id === vizId) ?? VIZ_REGISTRY[0];
  const scope = index.scopes.some((s) => s.id === scopeId) ? scopeId : index.scopes.at(-1)?.id;
  const [values, setValues] = useState({});
  const [data, setData] = useState({ loading: true, value: null });

  useEffect(() => {
    setValues({ ...(entry?.defaultProps ?? {}) });
  }, [entry?.id]);

  useEffect(() => {
    if (!entry) return undefined;
    let live = true;
    setData({ loading: true, value: null });
    Promise.resolve(entry.load(scope)).then((value) => live && setData({ loading: false, value }));
    return () => {
      live = false;
    };
  }, [entry, scope]);

  const Comp = entry?.component;
  const set = (name, v) => setValues((s) => ({ ...s, [name]: v }));
  return (
    <div className="min-h-full bg-page p-6 text-fg">
      <h1 className="text-xl font-bold">Viz lab (dev only)</h1>
      {!entry ? (
        <p className="mt-4 text-sm text-muted">No visualizations registered yet. Add one to src/explore/viz/registry.js.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              Viz
              <select className={field} value={entry.id} onChange={(e) => navigate('lab', e.target.value, scope)}>
                {VIZ_REGISTRY.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              Scope
              <select className={field} value={scope} onChange={(e) => navigate('lab', entry.id, e.target.value)}>
                {index.scopes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}
                  </option>
                ))}
              </select>
            </label>
            {(entry.props ?? []).map((p) => (
              <label key={p.name} className="flex items-center gap-2">
                {p.name}
                {p.type === 'select' ? (
                  <select className={field} value={values[p.name] ?? ''} onChange={(e) => set(p.name, e.target.value)}>
                    {p.options.map((o) => (
                      <option key={String(o)} value={o}>
                        {String(o)}
                      </option>
                    ))}
                  </select>
                ) : p.type === 'boolean' ? (
                  <input type="checkbox" checked={Boolean(values[p.name])} onChange={(e) => set(p.name, e.target.checked)} />
                ) : (
                  <input
                    type="number"
                    className={`${field} w-20`}
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    value={values[p.name] ?? ''}
                    onChange={(e) => set(p.name, e.target.value === '' ? undefined : Number(e.target.value))}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="mt-6 rounded-2xl border border-strong/10 bg-surface p-5">
            <TipLayer>
              <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
                {data.loading ? null : data.value == null ? (
                  <p className="text-sm text-muted">No data for this scope.</p>
                ) : (
                  <Comp data={data.value} scope={scope} {...values} />
                )}
              </Suspense>
            </TipLayer>
          </div>
        </>
      )}
    </div>
  );
}
