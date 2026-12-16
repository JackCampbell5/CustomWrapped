// Listening clock: rings (months of a year, or each year) around a 24-hour dial, colored by minutes.
// Hour 0 is at the top and hours run clockwise. d3-shape and d3-scale do the math only; React draws the SVG.
// The cells are one tab stop with roving focus (arrows move, Enter opens the top song or show in Search).
import { arc } from 'd3-shape';
import { scaleSqrt } from 'd3-scale';
import { interpolateRgbBasis } from 'd3-interpolate';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Art } from '../../components/Art.jsx';
import { useViz } from '../../data/load.js';
import * as f from '../../lib/format.js';
import { usePrefersReducedMotion } from '../../lib/motion.js';
import { useScheme } from '../../lib/scheme.js';
import { centerClock } from '../tabs/shared.js';
import { T, seqScale } from '../theme.js';
import { Empty, Segmented, useTip } from '../ui.jsx';
import VizFrame from './VizFrame.jsx';

const V = 640; // viewBox side; text and margins are scaled by k so they stay the same size on screen
const TAU = Math.PI * 2;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const pt = (a, r) => [r * Math.sin(a), -r * Math.cos(a)];

/** "9-10pm", "11am-12pm" (en dash). */
export function hourRange(h) {
  const e = (h + 1) % 24;
  const h12 = (x) => x % 12 || 12;
  const m = (x) => (x < 12 ? 'am' : 'pm');
  return m(h) === m(e) ? `${h12(h)}–${h12(e)}${m(e)}` : `${h12(h)}${m(h)}–${h12(e)}${m(e)}`;
}

/** Color function over one kind's whole grid. mode 'quantile' = 5 bins by quantile, 'sqrt' = smooth ramp. */
export function makeColor(grid, mode) {
  const values = grid.flat();
  const nz = values.filter((v) => v > 0);
  const max = nz.length ? Math.max(...nz) : 0;
  const min = nz.length ? Math.min(...nz) : 0;
  if (mode === 'sqrt') {
    const ramp = interpolateRgbBasis(T.seq);
    const s = scaleSqrt().domain([0, max || 1]).range([0, 1]).clamp(true);
    const color = (v) => (v > 0 ? ramp(s(v)) : T.empty);
    return { color, min, max, swatches: Array.from({ length: 9 }, (_, i) => ramp(i / 8)) };
  }
  return { color: seqScale(values), min, max, swatches: T.seq };
}

const ringName = (data, i) => (data.kind === 'year' ? f.monthYear(data.rings[i].id) : data.rings[i].label);

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(V);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth || V);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || V));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/**
 * The dial itself.
 * @param {{
 *   data: any, kind: 'music'|'podcast', innerRadius?: number, ringGap?: number, padAngle?: number,
 *   colorScale?: 'quantile'|'sqrt', showNeedle?: boolean, showLabels?: boolean, size?: number,
 *   onPickItem?: (item: any, kind: string) => void, summary?: string
 * }} p
 */
export function ClockChart({ data, kind, innerRadius = 0.24, ringGap = 1.5, padAngle = 0.012, colorScale = 'quantile', showNeedle = true, showLabels = true, size = 640, onPickItem, summary }) {
  const uid = useId();
  const tip = useTip();
  const reduced = usePrefersReducedMotion();
  const [wrapRef, width] = useWidth();
  const [shown, setShown] = useState(false);
  const [cur, setCur] = useState({ ring: 0, hour: 0 });
  const [focused, setFocused] = useState(false);
  const kbd = useRef(false);
  const ptr = useRef('mouse');
  const armed = useRef(null);
  const cells = useRef(new Map());
  useEffect(() => setShown(true), []);

  const grid = data[kind];
  const N = data.rings.length;
  const scheme = useScheme(); // the ramp flips between light and dark
  const { color } = useMemo(() => makeColor(grid, colorScale), [grid, colorScale, scheme]); // eslint-disable-line react-hooks/exhaustive-deps
  const px = Math.max(240, Math.min(width, size));
  const k = V / px;
  const small = px < 460;
  const fs = 11 * k;
  const margin = showLabels ? 30 * k : 6 * k;
  const R = V / 2 - margin;
  const r0 = innerRadius * R;
  const th = (R - r0) / N;
  const cellArc = (i, h) =>
    arc()({ innerRadius: r0 + i * th + ringGap / 2, outerRadius: r0 + (i + 1) * th - ringGap / 2, startAngle: (h / 24) * TAU, endAngle: ((h + 1) / 24) * TAU, padAngle });
  const paths = useMemo(() => grid.map((row, i) => row.map((_, h) => cellArc(i, h))), [grid, N, r0, th, ringGap, padAngle]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusPath = (i, h) => arc()({ innerRadius: r0 + i * th + ringGap / 2, outerRadius: r0 + (i + 1) * th - ringGap / 2, startAngle: (h / 24) * TAU, endAngle: ((h + 1) / 24) * TAU });

  const headRing = data.headline?.[kind]?.ringIdx;
  const center = data.center?.overall?.[kind];
  const itemOf = (i, h) => {
    const x = data.top?.[kind]?.[i]?.[h];
    return x >= 0 ? data.items[x] : null;
  };
  const pick = (i, h) => {
    const it = itemOf(i, h);
    if (it && onPickItem) onPickItem({ ...it, key: it.k, name: it.n, artist: it.a }, it.kind);
  };

  const move = (i, h) => {
    const ni = Math.max(0, Math.min(N - 1, i));
    const nh = (h + 24) % 24;
    setCur({ ring: ni, hour: nh });
    cells.current.get(ni * 24 + nh)?.focus();
  };
  const onKeyDown = (e) => {
    kbd.current = true;
    const { ring, hour } = cur;
    const keys = {
      ArrowRight: () => move(ring, hour + 1),
      ArrowLeft: () => move(ring, hour - 1),
      ArrowUp: () => move(ring + 1, hour),
      ArrowDown: () => move(ring - 1, hour),
      Home: () => move(ring, 0),
      End: () => move(ring, 23),
      Enter: () => pick(ring, hour),
      ' ': () => pick(ring, hour),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  const cellTip = (i, h) => {
    const m = grid[i][h];
    const it = itemOf(i, h);
    const label = (
      <span className="flex flex-col gap-1">
        <span>
          {ringName(data, i)} &middot; {hourRange(h)}
        </span>
        {it && (
          <span className="flex items-center gap-2">
            <Art kind={it.kind} item={{ k: it.k, name: it.n, artist: it.a }} small className="h-6 w-6 shrink-0 rounded" />
            <span className="max-w-56 truncate">
              Top {it.kind === 'shows' ? 'show' : 'song'}: {it.n}
              {it.a ? ` · ${it.a}` : ''}
            </span>
          </span>
        )}
      </span>
    );
    return tip(m > 0 ? `${f.one(m)} min` : 'No listening', label);
  };

  // Ring labels along the 12 o'clock axis, thinned out when the rings are thin.
  const step = Math.max(1, Math.ceil(13 / (th / k)));
  const ringLabelAt = (i) => (i % step === 0 || i === N - 1) && (i === N - 1 || N - 1 - i >= Math.ceil(step / 2));
  const shortRing = (i) => (data.kind === 'year' ? f.monthName(data.rings[i].id, 'short') : data.rings[i].label);
  const hourEvery = small ? 3 : 1;
  const labelR = R + 8 * k;
  const d = 0.2;

  return (
    <div ref={wrapRef} className="mx-auto w-full" style={{ maxWidth: size }}>
      <svg
        viewBox={`0 0 ${V} ${V}`}
        width="100%"
        role="group"
        aria-label={summary}
        className="block h-auto select-none"
        style={{ opacity: reduced || shown ? 1 : 0, transition: reduced ? 'none' : 'opacity 400ms ease-out' }}
        onPointerDown={() => {
          kbd.current = false;
        }}
      >
        <g transform={`translate(${V / 2} ${V / 2})`}>
          <g role="grid" aria-label={`${kind === 'music' ? 'Music' : 'Podcast'} minutes by ${data.kind === 'year' ? 'month' : 'year'} and hour. Arrow keys move, Enter opens the top item.`} aria-rowcount={N} aria-colcount={24} onKeyDown={onKeyDown}>
            {grid.map((row, i) => (
              <g key={i} role="row" aria-rowindex={i + 1}>
                {row.map((m, h) => {
                  const here = cur.ring === i && cur.hour === h;
                  const it = itemOf(i, h);
                  const key = i * 24 + h;
                  const t = cellTip(i, h);
                  return (
                    <path
                      key={h}
                      ref={(el) => {
                        if (el) cells.current.set(key, el);
                        else cells.current.delete(key);
                      }}
                      role="gridcell"
                      aria-colindex={h + 1}
                      aria-label={`${ringName(data, i)}, ${hourRange(h)}: ${m > 0 ? `${f.one(m)} minutes` : 'no listening'}${it ? `, top ${it.kind === 'shows' ? 'show' : 'song'} ${it.n}` : ''}`}
                      tabIndex={here ? 0 : -1}
                      d={paths[i][h]}
                      fill={color(m)}
                      style={{ outline: 'none', cursor: it ? 'pointer' : 'default' }}
                      {...t}
                      onFocus={(e) => {
                        t.onFocus(e);
                        setCur({ ring: i, hour: h });
                        setFocused(true);
                      }}
                      onBlur={(e) => {
                        t.onBlur(e);
                        setFocused(false);
                        armed.current = null;
                      }}
                      onPointerDown={(e) => {
                        ptr.current = e.pointerType;
                      }}
                      onClick={(e) => {
                        if (ptr.current === 'touch' && armed.current !== key) {
                          // first tap shows the tooltip, a second tap on the same cell opens it
                          armed.current = key;
                          e.currentTarget.focus();
                          return;
                        }
                        armed.current = null;
                        pick(i, h);
                      }}
                    />
                  );
                })}
              </g>
            ))}
          </g>

          {headRing != null && (
            <path
              d={arc()({ innerRadius: r0 + headRing * th, outerRadius: r0 + (headRing + 1) * th, startAngle: 0, endAngle: TAU - 1e-6 })}
              fill="none"
              stroke={T.text}
              strokeWidth={2 * k}
              pointerEvents="none"
            />
          )}

          {focused && kbd.current && (
            <path d={focusPath(cur.ring, cur.hour)} fill="none" stroke="#0b0b0b" strokeWidth={5 * k} pointerEvents="none" />
          )}
          {focused && kbd.current && <path d={focusPath(cur.ring, cur.hour)} fill="none" stroke="#fff" strokeWidth={2.5 * k} pointerEvents="none" />}

          {showNeedle && center != null && (
            <g pointerEvents="none">
              {(() => {
                const a = (center / 24) * TAU;
                const [x1, y1] = pt(a, r0);
                const [x2, y2] = pt(a, R);
                return (
                  <>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={T.page} strokeWidth={5 * k} strokeLinecap="round" />
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={T.text} strokeWidth={2 * k} strokeLinecap="round" />
                    <circle cx={x2} cy={y2} r={4 * k} fill={T.text} stroke={T.page} strokeWidth={1.5 * k} />
                  </>
                );
              })()}
              {r0 > 34 * k && (
                <text textAnchor="middle" fill={T.text2} fontSize={fs}>
                  <tspan x="0" y={-2 * k} fill={T.text} fontWeight="700" fontSize={fs * 1.15}>
                    {centerClock(center).replace(' ', '').toLowerCase()}
                  </tspan>
                  <tspan x="0" dy={fs * 1.25}>
                    center
                  </tspan>
                </text>
              )}
            </g>
          )}

          {showLabels && (
            <g aria-hidden="true" pointerEvents="none" fill={T.text2} fontSize={fs}>
              {HOURS.filter((h) => h % hourEvery === 0).map((h) => {
                const a = ((h + 0.5) / 24) * TAU;
                const top = Math.cos(a) >= 0;
                const r = top ? labelR : labelR + fs * 0.75;
                const [ax, ay] = pt(a - (top ? d : -d), r);
                const [bx, by] = pt(a + (top ? d : -d), r);
                const id = `${uid}-h${h}`;
                return (
                  <g key={h}>
                    <path id={id} d={`M${ax} ${ay}A${r} ${r} 0 0 ${top ? 1 : 0} ${bx} ${by}`} fill="none" />
                    <text textAnchor="middle">
                      <textPath href={`#${id}`} startOffset="50%">
                        {f.hourLabel(h)}
                      </textPath>
                    </text>
                  </g>
                );
              })}
              {grid.map((_, i) =>
                ringLabelAt(i) ? (
                  <text key={i} x="0" y={-(r0 + (i + 0.5) * th) + fs * 0.35} textAnchor="middle" fill={T.text} fontSize={fs * 0.9} fontWeight="600" stroke={T.page} strokeWidth={3 * k} paintOrder="stroke" strokeLinejoin="round">
                    {shortRing(i)}
                  </text>
                ) : null,
              )}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}

function Fact({ big, children }) {
  return (
    <div>
      <p className="font-display text-3xl font-extrabold tabular-nums text-fg">{big}</p>
      <p className="mt-1 text-pretty">{children}</p>
    </div>
  );
}

function Insights({ data, kind }) {
  const ins = data.insights?.[kind];
  if (!ins?.peak) return null;
  const noun = kind === 'music' ? 'music' : 'podcast';
  return (
    <>
      <Fact big={f.hourLabel(ins.peak.hour)}>
        Your peak hour: {f.one(ins.peak.share)}% of your {noun} minutes land there.
      </Fact>
      {ins.latest && (
        <Fact big={ins.latest.label}>Latest nights: your {noun} was centered around {centerClock(ins.latest.hour).toLowerCase()}.</Fact>
      )}
      {ins.quiet && (ins.quiet.never ? <Fact big="Never silent">Every hour of the day has some {noun}.</Fact> : <Fact big={f.hourLabel(ins.quiet.hour)}>Your quietest waking hour (7am to 10pm).</Fact>)}
    </>
  );
}

function Legend({ data, kind, colorScale }) {
  const { min, max, swatches } = makeColor(data[kind], colorScale);
  const unit = data.kind === 'year' ? 'months' : 'years';
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <svg viewBox="-50 -50 100 100" width="96" height="96" aria-hidden="true" className="shrink-0">
        {[14, 24, 34].map((r) => (
          <circle key={r} r={r} fill="none" stroke={T.seq[Math.round(r / 17)]} strokeWidth="8" />
        ))}
        <line x1="0" y1="-12" x2="0" y2="-44" stroke={T.text} strokeWidth="2" />
        <line x1="0" y1="-12" x2="30" y2="-36" stroke={T.text2} strokeWidth="1.5" strokeDasharray="3 2" />
        <text x="0" y="-45.5" textAnchor="middle" fontSize="7" fill={T.text2}>
          12am
        </text>
      </svg>
      <div className="min-w-0">
        <ul className="list-disc space-y-1 pl-5">
          <li>Each ring is one of your {unit}. The inner ring is the earliest.</li>
          <li>Going around the dial is the hour of the day, starting at 12am at the top and running clockwise.</li>
          <li>Darker to lighter means more minutes. Gray means none.</li>
          <li>The needle points at your center hour, the average hour weighted by minutes. It wraps around midnight.</li>
          <li>Keyboard: arrows move between cells, up goes to an outer ring, Enter opens the top {kind === 'music' ? 'song' : 'show'}.</li>
        </ul>
        <div className="mt-3 flex items-center gap-2 text-xs tabular-nums">
          <span>{f.one(min)} min</span>
          <span className="flex overflow-hidden rounded">
            {swatches.map((c, i) => (
              <span key={i} className="h-3 w-5" style={{ background: c }} />
            ))}
          </span>
          <span>{f.one(max)} min</span>
        </div>
      </div>
    </div>
  );
}

/** Per-scope clock data: null in `data` when the viz file is missing (run `npm run build:data`). */
export function useClockData(scopeId) {
  return useViz(`clock-${scopeId}`);
}

/**
 * The framed listening clock (headline, music/podcast toggle, insights, legend, table).
 * @param {{
 *   data: any, kind?: 'music'|'podcast', onKindChange?: (k: string) => void, onPickItem?: (item: any, kind: string) => void,
 *   innerRadius?: number, ringGap?: number, padAngle?: number, colorScale?: 'quantile'|'sqrt', showNeedle?: boolean, showLabels?: boolean, size?: number
 * }} p
 */
export default function ListeningClock({ data, kind: kindProp, onKindChange, onPickItem, ...chart }) {
  const [kind, setKind] = useState(kindProp ?? 'music');
  useEffect(() => {
    if (kindProp) setKind(kindProp);
  }, [kindProp]);
  if (!data?.rings?.length) return <Empty>No listening clock for this period.</Empty>;
  const sum = (g) => g.reduce((n, r) => n + r.reduce((a, b) => a + b, 0), 0);
  const hasPodcast = sum(data.podcast) > 0;
  const k = kind === 'podcast' && !hasPodcast ? 'music' : kind;
  const head = data.headline?.[k]?.text;
  const unit = data.kind === 'year' ? 'month' : 'year';
  const summary = `Listening clock for ${k === 'music' ? 'music' : 'podcasts'}. ${head ?? ''} Rings are ${unit}s, slices are hours of the day.`.replace(/\s+/g, ' ');
  const set = (v) => {
    setKind(v);
    onKindChange?.(v);
  };
  return (
    <VizFrame
      id="listening-clock"
      height="40rem"
      headline={head ?? 'Your listening clock'}
      sub={`Each ring is a ${unit}, each slice an hour of the day. Hover or focus a slice for its minutes and top ${k === 'music' ? 'song' : 'show'}.`}
      controls={hasPodcast ? <Segmented label="Show" options={[['music', 'Music'], ['podcast', 'Podcasts']]} value={k} onChange={set} /> : null}
      insight={<Insights data={data} kind={k} />}
      legend={<Legend data={data} kind={k} colorScale={chart.colorScale ?? 'quantile'} />}
      table={{
        caption: `${k === 'music' ? 'Music' : 'Podcast'} minutes by ${unit} and hour of day`,
        columns: [{ key: 'ring', label: unit === 'month' ? 'Month' : 'Year' }, ...HOURS.map((h) => ({ key: `h${h}`, label: f.hourLabel(h), align: 'right' }))],
        rows: data[k].map((row, i) => ({ ring: ringName(data, i), ...Object.fromEntries(row.map((m, h) => [`h${h}`, m ? f.one(m) : '-'])) })),
      }}
    >
      <ClockChart data={data} kind={k} onPickItem={onPickItem} summary={summary} {...chart} />
    </VizFrame>
  );
}

/** Habits-tab entry: loads the scope's clock file and shows a hint when it has not been built. */
export function ClockPanel({ scopeId, onPick }) {
  const { loading, data } = useClockData(scopeId);
  if (loading) return null;
  if (!data) return <Empty>The listening clock needs its data file. Run npm run build:data to create it.</Empty>;
  return <ListeningClock data={data} onPickItem={onPick} />;
}
