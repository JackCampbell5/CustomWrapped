import { createContext, useCallback, useContext, useEffect, useId, useState } from 'react';
import { scopeLabel } from '../lib/format.js';
import { Icon } from './Nav.jsx';
import { T } from './theme.js';

/** "My picks" for every Section: { has(id), toggle(id), pinnable(id) }. Absent outside Explore. */
export const PicksContext = createContext(null);
/** On My picks: the scope a pin is locked to ('2024', 'all'), shown as a badge; null when it follows the year picker. */
export const PickScopeContext = createContext(null);

function PinButton({ id, title }) {
  const picks = useContext(PicksContext);
  if (!picks?.pinnable(id)) return null;
  const on = picks.has(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => picks.toggle(id)}
      title={on ? 'In My picks. Click to remove it.' : 'Add to My picks'}
      className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors ${
        on ? 'border-fg bg-fg text-inv hover:bg-strong' : 'border-strong/10 text-muted hover:border-strong/25 hover:text-fg'
      }`}
    >
      <Icon name="pin" filled={on} className="h-4 w-4" />
      Pin<span className="sr-only"> “{title}” to My picks</span>
    </button>
  );
}

export function Section({ id, title, subtitle, children, action }) {
  const locked = useContext(PickScopeContext);
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-36">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          {locked && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">{scopeLabel(locked)}</p>}
          <h2 id={`${id}-h`} tabIndex={-1} className="text-2xl font-bold tracking-tight text-balance text-fg focus:outline-none">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {action}
          <PinButton id={id} title={title} />
        </div>
      </div>
      {children}
    </section>
  );
}

export function Card({ title, subtitle, children, className = '' }) {
  return (
    <div className={`rounded-2xl border border-strong/10 bg-surface p-5 ${className}`}>
      {title && <h3 className="text-base font-semibold text-balance text-fg">{title}</h3>}
      {subtitle && <p className="mt-0.5 text-sm text-pretty text-muted">{subtitle}</p>}
      <div className={title || subtitle ? 'mt-4' : ''}>{children}</div>
    </div>
  );
}

/** label · value · optional note (sentence case, no trailing colon) */
export function StatTile({ label, value, note }) {
  return (
    <div className="rounded-2xl border border-strong/10 bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-fg">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

/** One-of-many picker built on native radios (arrow keys, grouping and counts come for free). */
export function Segmented({ label, options, value, onChange }) {
  const name = useId();
  return (
    <fieldset className="inline-flex flex-wrap rounded-3xl border border-strong/10 bg-surface p-1">
      <legend className="sr-only">{label}</legend>
      {options.map(([v, text]) => (
        <label
          key={v}
          className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-strong ${value === v ? 'bg-fg text-inv' : 'text-muted hover:text-fg'}`}
        >
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
          {text}
        </label>
      ))}
    </fieldset>
  );
}

export function Empty({ children }) {
  return <p className="rounded-xl border border-dashed border-strong/15 p-6 text-center text-sm text-muted">{children}</p>;
}

// A column is a label string, or { label, align?: 'left'|'right'|'center' }.
const colLabel = (c) => (typeof c === 'string' ? c : c.label);
const alignClass = (c) => (c && typeof c === 'object' && c.align === 'right' ? 'text-right' : c && typeof c === 'object' && c.align === 'center' ? 'text-center' : '');

export function TableView({ caption, columns, rows }) {
  return (
    <details className="mt-3 text-sm text-muted">
      <summary className="cursor-pointer select-none hover:text-fg">Show as table</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-strong/10">
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-surface">
            <tr>
              {columns.map((c) => (
                <th key={colLabel(c)} scope="col" className={`px-3 py-2 font-semibold text-fg ${alignClass(c)}`}>
                  {colLabel(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-strong/5">
                {r.map((c, j) => (
                  <td key={j} className={`px-3 py-1.5 ${alignClass(columns[j])}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------- shared hover tooltip for custom SVG/HTML marks
const TipCtx = createContext(() => {});
export function TipLayer({ children }) {
  const [tip, setTip] = useState(null);
  const show = useCallback((t) => setTip(t), []);
  // A click that navigates (e.g. opening a song in Search) unmounts the hovered mark without a
  // mouseleave/blur, so clear the tooltip on any route change.
  useEffect(() => {
    const clear = () => setTip(null);
    window.addEventListener('hashchange', clear);
    return () => window.removeEventListener('hashchange', clear);
  }, []);
  return (
    <TipCtx.Provider value={show}>
      {children}
      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg border border-strong/10 bg-page/95 px-3 py-2 text-sm shadow-xl"
          style={{ left: tip.x, top: tip.y }}
        >
          <div className="font-semibold tabular-nums text-fg">{tip.value}</div>
          <div className="text-xs text-muted">{tip.label}</div>
        </div>
      )}
    </TipCtx.Provider>
  );
}

/** Props to spread on a mark so hover and keyboard focus both show its tooltip. */
export function useTip() {
  const show = useContext(TipCtx);
  return (value, label) => ({
    onMouseEnter: (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      show({ x: r.left + r.width / 2, y: r.top, value, label });
    },
    onMouseLeave: () => show(null),
    onFocus: (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      show({ x: r.left + r.width / 2, y: r.top, value, label });
    },
    onBlur: () => show(null),
  });
}

/** Shows the shared tooltip at a screen point: show({ x, y, value, label }), or show(null) to hide.
 *  For charts with too many marks for per-mark handlers (one pointer handler finds the nearest). */
export function useShowTip() {
  return useContext(TipCtx);
}

/** Hides the shared tooltip (for marks that move away from the pointer, e.g. when a chart zooms). */
export function useHideTip() {
  const show = useContext(TipCtx);
  return useCallback(() => show(null), [show]);
}

/** Recharts tooltip in the same style: value leads, label follows, line keys. */
export function ChartTip({ active, payload, label, formatLabel, formatValue = (v) => v }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-strong/10 bg-page/95 px-3 py-2 text-sm shadow-xl">
      <p className="mb-1 text-xs text-muted">{formatLabel ? formatLabel(label) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2">
          <span className="inline-block h-0.5 w-3 rounded" style={{ background: p.color ?? p.fill }} />
          <span className="font-semibold tabular-nums text-fg">{formatValue(p.value)}</span>
          <span className="text-xs text-muted">{p.name}</span>
        </p>
      ))}
    </div>
  );
}

export const axisProps = {
  tick: { fill: T.text2, fontSize: 12 },
  axisLine: { stroke: T.axis },
  tickLine: false,
};
