// Artist river: a streamgraph of your top artists' minutes, month by month (All time) or week by week (a year).
// d3-shape stacks and draws the areas, d3-scale does x / y; React draws the SVG.
// Hover or focus isolates one stream. The streams are one tab stop with roving focus:
// up / down change stream, left / right move along the time axis, Enter opens the artist in Search.
import { area, curveBasis, curveMonotoneX, curveStep, stack, stackOffsetExpand, stackOffsetSilhouette, stackOffsetWiggle, stackOrderInsideOut } from 'd3-shape';
import { scaleLinear } from 'd3-scale';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Art } from '../../components/Art.jsx';
import { useViz } from '../../data/load.js';
import { colorFor } from '../../lib/color.js';
import * as f from '../../lib/format.js';
import { usePrefersReducedMotion } from '../../lib/motion.js';
import { T } from '../theme.js';
import { Empty, useTip } from '../ui.jsx';
import VizFrame from './VizFrame.jsx';

const OFFSETS = { wiggle: stackOffsetWiggle, silhouette: stackOffsetSilhouette, expand: stackOffsetExpand };
const CURVES = { basis: curveBasis, monotone: curveMonotoneX, step: curveStep };
const MARGIN = { top: 8, right: 10, bottom: 24, left: 10 };
const FS = 11;
const MOBILE_W = 520;
const MOBILE_LABELS = 8;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth || 720);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 720));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Same rule as the build step: a bin is active at >= max(10 min, 5% of the artist's peak bin). */
const activeCount = (values) => {
  const thr = Math.max(10, 0.05 * Math.max(0, ...values));
  return values.filter((v) => v >= thr - 1e-9).length;
};

const binText = (data, i) => (data.kind === 'all' ? f.monthYear(data.bins[i]) : `Week of ${f.dateShort(data.bins[i])}`);
const unitOf = (data) => (data.kind === 'all' ? 'month' : 'week');

function Sparkline({ values, bin, color, w = 120, h = 28 }) {
  const max = Math.max(1, ...values);
  const X = (i) => (values.length > 1 ? 2 + (i / (values.length - 1)) * (w - 4) : w / 2);
  const Y = (v) => h - 2 - (v / max) * (h - 4);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="block">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
      {bin != null && <circle cx={X(bin)} cy={Y(values[bin])} r="3" fill={T.text} stroke="#0b0b0b" strokeWidth="1" />}
    </svg>
  );
}

/**
 * The streamgraph itself.
 * @param {{
 *   data: any, topN?: number, offset?: 'wiggle'|'silhouette'|'expand', curve?: 'basis'|'monotone'|'step',
 *   labelMinThickness?: number, height?: number, focusKey?: string | null,
 *   onPickArtist?: (item: { key: string, name: string }) => void, summary?: string
 * }} p
 */
export function RiverChart({ data, topN = 25, offset = 'wiggle', curve = 'basis', labelMinThickness = 14, height = 420, focusKey = null, onPickArtist, summary }) {
  const tip = useTip();
  const reduced = usePrefersReducedMotion();
  const [wrapRef, width] = useWidth();
  const svgRef = useRef(null);
  const paths = useRef(new Map());
  const [shown, setShown] = useState(false);
  const [hover, setHover] = useState(null);
  const [touchSel, setTouchSel] = useState(null);
  const [cur, setCur] = useState({ s: 0, bin: 0 });
  const [focused, setFocused] = useState(false);
  const kbd = useRef(false);
  const ptr = useRef('mouse');
  const armed = useRef(null);
  const lastTip = useRef('');
  useEffect(() => setShown(true), []);

  const S = useMemo(() => data.series.slice(0, clamp(Math.round(topN) || 1, 1, 25)), [data, topN]);
  const N = data.bins.length;
  const small = width < MOBILE_W;
  const H = small ? Math.min(height, 300) : height;
  const W = Math.max(240, width);
  const colors = useMemo(() => S.map((s) => colorFor({ k: s.k, name: s.n }, 'artists')), [S]);

  const geo = useMemo(() => {
    const rows = Array.from({ length: N }, (_, b) => Object.fromEntries(S.map((s, i) => [i, s.values[b] ?? 0])));
    const layers = stack()
      .keys(S.map((_, i) => i))
      .value((d, k) => d[k])
      .order(stackOrderInsideOut)
      .offset(OFFSETS[offset] ?? stackOffsetWiggle)(rows);
    let lo = Infinity;
    let hi = -Infinity;
    for (const l of layers) for (const p of l) [lo, hi] = [Math.min(lo, p[0], p[1]), Math.max(hi, p[0], p[1])];
    if (!(hi > lo)) [lo, hi] = [0, 1];
    const x = scaleLinear().domain([0, Math.max(1, N - 1)]).range([MARGIN.left, W - MARGIN.right]);
    const y = scaleLinear().domain([lo, hi]).range([H - MARGIN.bottom, MARGIN.top]);
    const gen = area().x((_, i) => x(i)).y0((p) => y(p[0])).y1((p) => y(p[1])).curve(CURVES[curve] ?? curveBasis);
    const byIdx = [];
    for (const l of layers) byIdx[l.key] = l;
    return { layers: byIdx, x, y, gen, unit: Math.abs(y(0) - y(1)) };
  }, [S, N, offset, curve, W, H]);
  const { layers, x, y, gen, unit } = geo;
  const thick = (si, b) => (layers[si][b][1] - layers[si][b][0]) * unit;

  // Streams top to bottom at a bin (what up / down walks through).
  const order = (b) =>
    S.map((_, i) => i).sort((p, q) => (layers[q][b][0] + layers[q][b][1]) / 2 - (layers[p][b][0] + layers[p][b][1]) / 2);

  const pickOf = (si) => onPickArtist?.({ key: S[si].k, name: S[si].n });

  const tipFor = (si, b) => {
    const s = S[si];
    const label = (
      <span className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2">
          <Art kind="artists" item={{ k: s.k, name: s.n }} small round className="h-6 w-6 shrink-0" />
          <span className="max-w-48 truncate font-semibold text-[#efefef]">{s.n}</span>
        </span>
        <span>
          {f.int(s.total)} min in total · {binText(data, b)}: {f.one(s.values[b])} min
        </span>
        <Sparkline values={s.values} bin={b} color={colors[si].light} />
      </span>
    );
    return tip(`${f.one(s.values[b])} min`, label);
  };
  const showTip = (si, b) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const key = `${si}:${b}`;
    if (lastTip.current === key) return;
    lastTip.current = key;
    const at = { left: r.left + x(b), top: r.top + y(layers[si][b][1]), width: 0 };
    tipFor(si, b).onMouseEnter({ currentTarget: { getBoundingClientRect: () => at } });
  };
  const hideTip = () => {
    lastTip.current = '';
    tip().onMouseLeave();
  };
  const binAt = (clientX) => {
    const r = svgRef.current?.getBoundingClientRect();
    return r ? clamp(Math.round(x.invert(clientX - r.left)), 0, N - 1) : 0;
  };

  const focusStream = (si, b) => {
    setCur({ s: si, bin: b });
    paths.current.get(si)?.focus();
    showTip(si, b);
  };
  const onKeyDown = (e) => {
    kbd.current = true;
    const { s, bin } = cur;
    const walk = (dir) => {
      const o = order(bin);
      const j = clamp(o.indexOf(s) + dir, 0, o.length - 1);
      focusStream(o[j], bin);
    };
    const keys = {
      ArrowUp: () => walk(-1),
      ArrowDown: () => walk(1),
      ArrowLeft: () => {
        const b = clamp(bin - 1, 0, N - 1);
        setCur({ s, bin: b });
        showTip(s, b);
      },
      ArrowRight: () => {
        const b = clamp(bin + 1, 0, N - 1);
        setCur({ s, bin: b });
        showTip(s, b);
      },
      Home: () => {
        setCur({ s, bin: 0 });
        showTip(s, 0);
      },
      End: () => {
        setCur({ s, bin: N - 1 });
        showTip(s, N - 1);
      },
      Enter: () => pickOf(s),
      ' ': () => pickOf(s),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  const focusIdx = focusKey ? S.findIndex((s) => s.k === focusKey) : -1;
  const active = hover ?? (focused && kbd.current ? cur.s : null) ?? touchSel ?? (focusIdx >= 0 ? focusIdx : null);
  const trans = reduced ? 'none' : 'opacity 150ms ease-out, fill 150ms ease-out';

  // Labels: at each stream's thickest bin, when it is thick enough, fitted to the width where it stays thick.
  const labels = useMemo(() => {
    const out = [];
    const cap = small ? Math.min(MOBILE_LABELS, S.length) : S.length;
    for (let si = 0; si < cap; si++) {
      let b = 0;
      for (let i = 1; i < N; i++) if (thick(si, i) > thick(si, b)) b = i;
      if (thick(si, b) < labelMinThickness) continue;
      const ok = (i) => thick(si, i) >= Math.max(labelMinThickness * 0.7, 6);
      let l = b;
      let r = b;
      while (l > 0 && ok(l - 1)) l--;
      while (r < N - 1 && ok(r + 1)) r++;
      const span = Math.max(x(r) - x(l), (W - MARGIN.left - MARGIN.right) / Math.max(1, N - 1));
      const chars = Math.floor((span - 6) / (FS * 0.58));
      if (chars < 3) continue;
      const name = S[si].n;
      const text = name.length <= chars ? name : `${name.slice(0, Math.max(1, chars - 1)).trimEnd()}…`;
      const half = (text.length * FS * 0.58) / 2;
      const cx = clamp(x(b), MARGIN.left + half + 2, W - MARGIN.right - half - 2);
      out.push({ si, text, x: cx, y: y((layers[si][b][0] + layers[si][b][1]) / 2) + FS * 0.35 });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, S, small, labelMinThickness]);

  // X axis ticks: years (all time) or months (a year).
  const ticks = useMemo(() => {
    const t = [];
    data.bins.forEach((b, i) => {
      if (data.kind === 'all') {
        if (b.endsWith('-01') || i === 0) t.push({ i, text: b.slice(0, 4), edge: b.endsWith('-01') });
      } else if (i === 0 || b.slice(5, 7) !== data.bins[i - 1].slice(5, 7)) t.push({ i, text: f.monthName(b, 'short'), edge: true });
    });
    const room = Math.max(1, Math.floor((W - 20) / 44));
    const every = Math.ceil(t.length / room);
    const kept = t.filter((_, j) => j % every === 0);
    // the first tick of an all-time river may be a partial year: drop it when it would crowd the next one
    return kept.length > 1 && x(kept[1].i) - x(kept[0].i) < 36 ? kept.slice(1) : kept;
  }, [data, W, x]);

  const here = S[cur.s];
  const ring = (si) => gen(layers[si]);

  return (
    <div ref={wrapRef} className="w-full">
      <svg
        ref={svgRef}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label={summary}
        className="block select-none"
        style={{ opacity: reduced || shown ? 1 : 0, transition: reduced ? 'none' : 'opacity 400ms ease-out', touchAction: 'manipulation' }}
        onPointerDown={() => {
          kbd.current = false;
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setTouchSel(null);
            armed.current = null;
            hideTip();
          }
        }}
      >
        <g aria-hidden="true" pointerEvents="none">
          {ticks.map((t) => (
            <g key={t.i}>
              <line x1={x(t.i)} x2={x(t.i)} y1={MARGIN.top} y2={H - MARGIN.bottom} stroke={T.grid} strokeWidth="1" opacity={t.edge ? 0.7 : 0.3} />
              <text x={x(t.i)} y={H - 7} textAnchor={t.i === 0 ? 'start' : 'middle'} fontSize={FS} fill={T.text2}>
                {t.text}
              </text>
            </g>
          ))}
        </g>

        <g role="group" aria-label="Artist streams. Up and down change artist, left and right move in time, Enter opens the artist." onKeyDown={onKeyDown}>
          {S.map((s, si) => {
            const on = active === si;
            const dim = active != null && !on;
            return (
              <path
                key={s.k}
                ref={(el) => {
                  if (el) paths.current.set(si, el);
                  else paths.current.delete(si);
                }}
                role="button"
                tabIndex={cur.s === si ? 0 : -1}
                aria-label={`${s.n}, ${f.int(s.total)} minutes. ${binText(data, cur.bin)}: ${f.one(s.values[cur.s === si ? cur.bin : 0])} minutes.`}
                d={ring(si)}
                fill={on ? colors[si].light : colors[si].base}
                stroke={T.page}
                strokeWidth="0.75"
                strokeLinejoin="round"
                opacity={dim ? 0.25 : 1}
                style={{ outline: 'none', cursor: onPickArtist ? 'pointer' : 'default', transition: trans }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'touch') return;
                  setHover(si);
                  showTip(si, binAt(e.clientX));
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === 'touch') return;
                  const b = binAt(e.clientX);
                  setCur((c) => (c.s === si && c.bin === b ? c : { s: si, bin: b }));
                  showTip(si, b);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'touch') return;
                  setHover(null);
                  hideTip();
                }}
                onPointerDown={(e) => {
                  ptr.current = e.pointerType;
                }}
                onFocus={() => {
                  setFocused(true);
                  setCur((c) => ({ s: si, bin: c.bin }));
                  showTip(si, cur.bin);
                }}
                onBlur={() => {
                  setFocused(false);
                  armed.current = null;
                  hideTip();
                }}
                onClick={(e) => {
                  if (ptr.current === 'touch' && armed.current !== si) {
                    // first tap isolates the stream and shows its tooltip, a second tap opens the artist
                    armed.current = si;
                    const b = binAt(e.clientX);
                    setTouchSel(si);
                    setCur({ s: si, bin: b });
                    lastTip.current = '';
                    showTip(si, b);
                    return;
                  }
                  armed.current = null;
                  pickOf(si);
                }}
              />
            );
          })}
        </g>

        {focused && kbd.current && here && (
          <g pointerEvents="none">
            <path d={ring(cur.s)} fill="none" stroke="#0b0b0b" strokeWidth="5" strokeLinejoin="round" />
            <path d={ring(cur.s)} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
            <line x1={x(cur.bin)} x2={x(cur.bin)} y1={y(layers[cur.s][cur.bin][0])} y2={y(layers[cur.s][cur.bin][1])} stroke="#0b0b0b" strokeWidth="5" strokeLinecap="round" />
            <line x1={x(cur.bin)} x2={x(cur.bin)} y1={y(layers[cur.s][cur.bin][0])} y2={y(layers[cur.s][cur.bin][1])} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}

        <g aria-hidden="true" pointerEvents="none" fontSize={FS} fontWeight="600" textAnchor="middle">
          {labels.map((l) => (
            <text key={l.si} x={l.x} y={l.y} fill={active === l.si ? '#111' : colors[l.si].text} opacity={active != null && active !== l.si ? 0.35 : 1} style={{ transition: reduced ? 'none' : 'opacity 150ms ease-out' }}>
              {l.text}
            </text>
          ))}
        </g>
      </svg>
      <p role="status" className="sr-only">
        {focused && here ? `${here.n}, ${binText(data, cur.bin)}: ${f.one(here.values[cur.bin])} minutes` : ''}
      </p>
    </div>
  );
}

function Row({ item, onPick, children }) {
  const body = (
    <>
      <Art kind="artists" item={{ k: item.k, name: item.n }} small round className="h-10 w-10 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-[#efefef]">{item.n}</span>
        <span className="block text-xs text-pretty text-[#9c9c9c]">{children}</span>
      </span>
    </>
  );
  return onPick ? (
    <button type="button" onClick={() => onPick({ key: item.k, name: item.n })} className="flex w-full items-center gap-3 text-left hover:underline">
      {body}
    </button>
  ) : (
    <div className="flex w-full items-center gap-3">{body}</div>
  );
}

function Insights({ data, onPick }) {
  const ins = data.insights ?? {};
  const unit = unitOf(data);
  const rows = [
    ins.longest && { id: 'longest', title: 'Longest-running', item: ins.longest, text: `Active in ${ins.longest.activeBins} of ${ins.longest.bins} ${unit}s` },
    ins.spike && {
      id: 'spike',
      title: 'Biggest spike',
      item: ins.spike,
      text: `${f.int(ins.spike.min)} min in ${data.kind === 'all' ? f.monthYear(ins.spike.label) : `the week of ${f.dateShort(ins.spike.label)}`}${ins.spike.multiple > 1 ? `, ${f.one(ins.spike.multiple)}× their usual ${unit}` : ''}`,
    },
    ins.eras && { id: 'eras', title: 'Most comebacks', item: ins.eras, text: `${ins.eras.eras} separate eras` },
  ].filter(Boolean);
  if (!rows.length) return null;
  return (
    <ol className="flex flex-col gap-4">
      {rows.map((r) => (
        <li key={r.id}>
          <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#9c9c9c]">{r.title}</h4>
          <Row item={r.item} onPick={onPick}>
            {r.text}
          </Row>
        </li>
      ))}
    </ol>
  );
}

function Legend({ data }) {
  const unit = unitOf(data);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <svg viewBox="0 0 96 48" width="96" height="48" aria-hidden="true" className="shrink-0">
        <path d="M0 24 C20 14 30 10 48 18 S80 30 96 22 L96 34 C80 42 62 36 48 34 S16 38 0 36Z" fill={T.series[0]} />
        <path d="M0 14 C20 6 30 4 48 10 S80 18 96 12 L96 22 C80 30 62 24 48 18 S16 14 0 24Z" fill={T.series[3]} opacity="0.9" />
      </svg>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Each colored stream is one artist. How thick it is at a point is the minutes you played them that {unit}.
        </li>
        <li>The streams are centered around the middle, so how high or low a stream sits means nothing. Only its thickness does.</li>
        <li>The biggest streams are stacked in the middle, the smaller ones toward the edges.</li>
        <li>Hover, focus or tap a stream to isolate it and see its minutes. Click, press Enter or tap twice to open the artist.</li>
        <li>Keyboard: up and down change artist, left and right move through time.</li>
      </ul>
    </div>
  );
}

/** Per-scope river data: null in `data` when the viz file is missing (run `npm run build:data`). */
export function useRiverData(scopeId) {
  return useViz(`river-${scopeId}`);
}

/**
 * The framed artist river (headline, insights, legend, table).
 * @param {{ data: any, onPickArtist?: (item: { key: string, name: string }) => void } & Omit<Parameters<typeof RiverChart>[0], 'data' | 'summary'>} p
 */
export default function ArtistRiver({ data, onPickArtist, ...chart }) {
  if (!data?.series?.length || (data.bins?.length ?? 0) < 2) return <Empty>No artist river for this period.</Empty>;
  const unit = unitOf(data);
  const head = data.headline?.text ?? 'Your artist river';
  const shown = Math.min(chart.topN ?? 25, data.series.length);
  const summary = `Artist river: your top ${shown} artists by ${unit}. ${head}.`;
  return (
    <VizFrame
      id="artist-river"
      height="32rem"
      headline={head}
      sub={`Your top ${shown} artists, ${data.kind === 'all' ? 'month by month' : 'week by week'}`}
      insight={<Insights data={data} onPick={onPickArtist} />}
      legend={<Legend data={data} />}
      table={{
        caption: `Top artists by minutes, ${unit} by ${unit}`,
        columns: [
          { key: 'artist', label: 'Artist' },
          { key: 'total', label: 'Total min', align: 'right' },
          { key: 'peak', label: `Peak ${unit}`, align: 'right' },
          { key: 'active', label: `Active ${unit}s`, align: 'right' },
          { key: 'eras', label: 'Eras', align: 'right' },
        ],
        rows: data.series.slice(0, shown).map((s) => ({
          artist: s.n,
          total: f.int(s.total),
          peak: `${binText(data, s.peak.bin).replace('Week of ', '')} · ${f.one(s.peak.min)} min`,
          active: activeCount(s.values),
          eras: s.eras.length,
        })),
      }}
    >
      <RiverChart data={data} onPickArtist={onPickArtist} summary={summary} {...chart} />
    </VizFrame>
  );
}

/** "Over the years" entry: loads the scope's river file and shows a hint when it has not been built. */
export function RiverPanel({ scopeId, onPick }) {
  const { loading, data } = useRiverData(scopeId);
  if (loading) return null;
  if (!data) return <Empty>The artist river needs its data file. Run npm run build:data to create it.</Empty>;
  return <ArtistRiver data={data} onPickArtist={(x) => onPick?.(x, 'artists')} />;
}
