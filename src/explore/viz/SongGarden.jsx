// Song garden: your top songs as flowers planted in rows.
//   stem   = how long you've known the song (sqrt scale)      petals = months (a year) or years (All time)
//   petal length = streams that month / year (sqrt)           petal color = usual time of day
//   center = cover art, bigger = more streams                 leaf = skipped a lot      grey and drooping = binged, then abandoned
// The flowers are one tab stop with roving focus (arrows move, Home / End jump, Enter opens the song in Search).
// Hovering or focusing lifts a flower to 1.6x: a <use> clone is drawn on top so it is never hidden by its neighbors.
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Art, artKey, useArtMeta } from '../../components/Art.jsx';
import { useViz } from '../../data/load.js';
import { colorFor } from '../../lib/color.js';
import * as f from '../../lib/format.js';
import { gradientHues, hash } from '../../lib/hash.js';
import { usePrefersReducedMotion } from '../../lib/motion.js';
import { BAND, T } from '../theme.js';
import { Empty, Segmented, useTip } from '../ui.jsx';
import VizFrame from './VizFrame.jsx';

const MOBILE_W = 520;
const LIFT = 1.6;
const STEM = '#6f9a78';
const LEAF = '#4caf72';
const BANDS = ['dawn', 'day', 'dusk', 'night', 'any'];
const BAND_TEXT = {
  dawn: { label: 'Dawn', range: '5am–10am', phrase: 'usually in the morning' },
  day: { label: 'Day', range: '10am–5pm', phrase: 'usually in the daytime' },
  dusk: { label: 'Dusk', range: '5pm–10pm', phrase: 'usually in the evening' },
  night: { label: 'Night', range: '10pm–5am', phrase: 'usually at night' },
  any: { label: 'Any time', range: 'no lean', phrase: 'any time of day' },
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const bandWhen = (fl) => (fl.band === 'any' ? 'any time of day' : `leans ${fl.band}: +${fl.lean} pts vs your usual`);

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

/** "9 days", "5 months", "2.4 years". */
export function knownText(days) {
  if (days < 60) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 730) return `${Math.round(days / 30.4)} months`;
  return `${f.one(days / 365.25)} years`;
}

/** Pixel geometry shared by every flower in a layout. */
function geometry(cellW, petalScale, stemScale) {
  const coreMax = cellW * 0.17;
  return {
    cellW,
    coreMin: cellW * 0.075,
    coreMax,
    R: Math.max(cellW * 0.46 * petalScale, coreMax + 6),
    stemMax: cellW * 1.05 * stemScale,
    stemMin: cellW * 0.22 * stemScale,
  };
}

const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** One path with every petal (teardrops pointing out from the center, first petal at 12 o'clock). */
function petalsPath(petals, maxPetal, core, g) {
  const n = petals.length;
  const base = core * 0.5;
  const nub = Math.max(2.5, g.cellW * 0.03);
  let d = '';
  for (let i = 0; i < n; i++) {
    const tip = core + nub + (g.R - core - nub) * Math.sqrt(petals[i] / maxPetal);
    const L = tip - base;
    const hw = Math.min(((base + tip) / 2) * (Math.PI / n) * 0.92, L * 0.36);
    const a = (i / n) * Math.PI * 2;
    const P = (x, y) => rot(x, -y, a).map((v) => v.toFixed(1)).join(' ');
    d += `M${P(0, base)}C${P(hw * 1.3, base + L * 0.2)} ${P(hw * 1.1, base + L * 0.85)} ${P(0, tip)}C${P(-hw * 1.1, base + L * 0.85)} ${P(-hw * 1.3, base + L * 0.2)} ${P(0, base)}Z`;
  }
  return d;
}

/** Where the flower head sits and how far its petals reach (also used to place the tooltip). */
function layoutOf(fl, maxima, g, dir) {
  const h = g.stemMin + (g.stemMax - g.stemMin) * Math.sqrt(clamp(fl.knownDays / Math.max(1, maxima.knownDays), 0, 1));
  const core = g.coreMin + (g.coreMax - g.coreMin) * Math.sqrt(clamp(fl.streams / Math.max(1, maxima.streams), 0, 1));
  const maxP = Math.max(1, maxima.petal);
  const reach = Math.max(core + 3, core + Math.max(2.5, g.cellW * 0.03) + (g.R - core - Math.max(2.5, g.cellW * 0.03)) * Math.sqrt(Math.max(0, ...fl.petals) / maxP));
  const hx = fl.wilted ? dir * h * 0.3 : 0;
  const hy = fl.wilted ? -h * 0.74 : -h;
  return { h, core, maxP, reach, hx, hy };
}

/**
 * One flower in local coordinates (0,0 = the soil point under its stem). Draws its own gradient / clip defs.
 * @param {{ fl: any, maxima: any, g: ReturnType<typeof geometry>, id: string, src?: string | null, dir?: number }} p
 */
export const FlowerMark = memo(function FlowerMark({ fl, maxima, g, id, src, dir }) {
  const sway = dir ?? (hash(fl.k) % 2 ? 1 : -1);
  const L = layoutOf(fl, maxima, g, sway);
  const { h, core, maxP, hx, hy } = L;
  const color = BAND[fl.band] ?? BAND.day;
  const ring = colorFor({ k: fl.k, name: fl.n, artist: fl.a }, 'tracks').light;
  const { h1, h2, angle } = gradientHues(artKey('tracks', { k: fl.k, name: fl.n, artist: fl.a }));
  const rad = ((angle - 90) * Math.PI) / 180;
  const stemD = fl.wilted ? `M0 0Q0 ${(-h * 0.9).toFixed(1)} ${hx.toFixed(1)} ${hy.toFixed(1)}` : `M0 0Q${(sway * g.cellW * 0.06).toFixed(1)} ${(-h * 0.5).toFixed(1)} 0 ${-h.toFixed(1)}`;
  let leaf = null;
  if (fl.leaf) {
    const t = 0.42;
    const cx = fl.wilted ? 0 : sway * g.cellW * 0.06;
    const cy = fl.wilted ? -h * 0.9 : -h * 0.5;
    const px = 2 * (1 - t) * t * cx + t * t * hx;
    const py = 2 * (1 - t) * t * cy + t * t * hy;
    const d = -sway;
    const s = g.cellW * 0.2;
    leaf = `M${px.toFixed(1)} ${py.toFixed(1)}c${(d * s * 0.3).toFixed(1)} ${(-s * 0.55).toFixed(1)} ${(d * s * 0.9).toFixed(1)} ${(-s * 0.45).toFixed(1)} ${(d * s).toFixed(1)} ${(-s * 0.2).toFixed(1)}c${(-d * s * 0.2).toFixed(1)} ${(s * 0.3).toFixed(1)} ${(-d * s * 0.7).toFixed(1)} ${(s * 0.25).toFixed(1)} ${(-d * s).toFixed(1)} ${(s * 0.2).toFixed(1)}z`;
  }
  return (
    <>
      <defs>
        <linearGradient id={`${id}-lg`} gradientUnits="objectBoundingBox" x1={0.5 - Math.cos(rad) / 2} y1={0.5 - Math.sin(rad) / 2} x2={0.5 + Math.cos(rad) / 2} y2={0.5 + Math.sin(rad) / 2}>
          <stop offset="0" stopColor={`hsl(${h1} 80% 48%)`} />
          <stop offset="1" stopColor={`hsl(${h2} 85% 38%)`} />
        </linearGradient>
        <radialGradient id={`${id}-rg`} cx="0.28" cy="0.22" r="0.7">
          <stop offset="0" stopColor={`hsl(${h1} 95% 72%)`} stopOpacity="0.95" />
          <stop offset="0.55" stopColor={`hsl(${h1} 95% 72%)`} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-cp`}>
          <circle r={core} />
        </clipPath>
      </defs>
      <g id={id} style={fl.wilted ? { filter: 'grayscale(1)' } : undefined}>
        <path d={stemD} fill="none" stroke={STEM} strokeWidth={Math.max(1.5, g.cellW * 0.022)} strokeLinecap="round" />
        {leaf && <path d={leaf} fill={LEAF} stroke={T.page} strokeWidth="0.75" />}
        <g transform={`translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${fl.wilted ? sway * 38 : 0})`}>
          <path d={petalsPath(fl.petals, maxP, core, g)} fill={color} fillOpacity={fl.wilted ? 0.55 : 1} stroke={T.page} strokeWidth="0.75" strokeLinejoin="round" />
          <circle r={core} fill={`url(#${id}-lg)`} />
          <circle r={core} fill={`url(#${id}-rg)`} />
          {src && <image href={src} x={-core} y={-core} width={core * 2} height={core * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}-cp)`} referrerPolicy="no-referrer" />}
          <circle r={core} fill="none" stroke={ring} strokeWidth="1.25" />
        </g>
      </g>
    </>
  );
});

/** The lifted clone: scales up from the soil point (instantly under reduced motion). */
function Lift({ href, x, y, reduced }) {
  const [on, setOn] = useState(reduced);
  useEffect(() => {
    if (reduced) return undefined;
    const r = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(r);
  }, [reduced]);
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true">
      <use href={href} style={{ transform: `scale(${reduced || on ? LIFT : 1})`, transformOrigin: '0 0', transition: reduced ? 'none' : 'transform 140ms ease-out' }} />
    </g>
  );
}

function PetalBars({ fl, labels, color }) {
  const max = Math.max(1, ...fl.petals);
  const label = (s) => (labels.length > 12 ? '' : labels.length === 12 ? s[0] : `’${s.slice(2)}`);
  return (
    <span aria-hidden="true" className="flex items-end gap-0.5">
      {fl.petals.map((c, i) => (
        <span key={i} className="flex w-3 flex-col items-center gap-0.5">
          <span className="block w-full rounded-sm" style={{ height: Math.max(2, (c / max) * 28), background: color, opacity: c ? 1 : 0.3 }} />
          <span className="text-[9px] leading-none text-[#9c9c9c]">{label(labels[i] ?? '')}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * The garden itself.
 * @param {{
 *   data: any, count?: 50|100, sort?: 'first'|'streams', columns?: number, petalScale?: number, stemScale?: number,
 *   showLabels?: boolean, onPickSong?: (item: { key: string, name: string, artist?: string }) => void, summary?: string
 * }} p
 */
export function GardenChart({ data, count = 50, sort = 'first', columns, petalScale = 1, stemScale = 1, showLabels, onPickSong, summary }) {
  const tip = useTip();
  const reduced = usePrefersReducedMotion();
  const meta = useArtMeta();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [wrapRef, width] = useWidth();
  const svgRef = useRef(null);
  const nodes = useRef(new Map());
  const [hover, setHover] = useState(null);
  const [touchSel, setTouchSel] = useState(null);
  const [cur, setCur] = useState(0);
  const [focused, setFocused] = useState(false);
  const kbd = useRef(false);
  const ptr = useRef('mouse');
  const armed = useRef(null);
  const lastTip = useRef(-1);

  const items = useMemo(() => {
    const top = data.flowers.filter((x) => x.rank <= count);
    return sort === 'streams' ? [...top].sort((a, b) => a.rank - b.rank) : top;
  }, [data, count, sort]);
  const N = items.length;
  const small = width < MOBILE_W;
  const W = Math.max(240, width);
  const cols = clamp(columns ? Math.round(columns) : Math.floor(W / (small ? 62 : 92)), 2, 24);
  const cellW = W / cols;
  const labelsOn = showLabels ?? (!small && count <= 50);
  const g = useMemo(() => geometry(cellW, clamp(petalScale, 0.5, 1.5), clamp(stemScale, 0.4, 1.6)), [cellW, petalScale, stemScale]);
  const rows = Math.ceil(N / cols);
  const rowH = 6 + g.R + g.stemMax + 8 + (labelsOn ? 16 : 4);
  const H = rows * rowH + 4;
  const soilY = (r) => r * rowH + 6 + g.R + g.stemMax;
  const cellX = (i) => (i % cols) * cellW + cellW / 2;
  const maxima = data.maxima;
  const labels = data.petalLabels ?? [];
  const cur0 = clamp(cur, 0, N - 1);

  const srcOf = (fl) => {
    const m = meta?.tracks?.[artKey('tracks', { k: fl.k, name: fl.n, artist: fl.a })];
    return m ? (m.imgSm ?? m.img ?? null) : null;
  };

  const showTip = (i) => {
    const r = svgRef.current?.getBoundingClientRect();
    const fl = items[i];
    if (!r || !fl || lastTip.current === i) return;
    lastTip.current = i;
    const L = layoutOf(fl, maxima, g, 1);
    const top = soilY(Math.floor(i / cols)) - (Math.abs(L.hy) + L.reach) * LIFT;
    const at = { left: r.left + cellX(i), top: r.top + Math.max(0, top), width: 0 };
    tip(
      `${f.int(fl.streams)} streams`,
      <span className="flex max-w-60 flex-col gap-1.5">
        <span className="flex items-center gap-2">
          <Art kind="tracks" item={{ k: fl.k, name: fl.n, artist: fl.a }} small className="h-9 w-9 shrink-0 rounded" />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-[#efefef]">{fl.n}</span>
            <span className="block truncate text-xs">{fl.a}</span>
          </span>
        </span>
        <span>First heard {f.dateMed(fl.firstEver)}, known for {knownText(fl.knownDays)}</span>
        <span>Average play time ~{f.hourLabel(Math.round(fl.hour) % 24)}</span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: BAND[fl.band] }} />
          {bandWhen(fl)}
        </span>
        {fl.leaf && <span>Skipped {Math.round(fl.skipRate * 100)}% of the time ({f.int(fl.plays)} plays)</span>}
        {fl.wilted && <span>Binged, then abandoned</span>}
        <PetalBars fl={fl} labels={labels} color={BAND[fl.band]} />
      </span>,
    ).onMouseEnter({ currentTarget: { getBoundingClientRect: () => at } });
  };
  const hideTip = () => {
    lastTip.current = -1;
    tip().onMouseLeave();
  };

  const pickOf = (i) => onPickSong?.({ key: items[i].k, name: items[i].n, artist: items[i].a });
  const focusAt = (i) => {
    const j = clamp(i, 0, N - 1);
    setCur(j);
    nodes.current.get(j)?.focus();
  };
  const onKeyDown = (e) => {
    kbd.current = true;
    const keys = {
      ArrowLeft: () => focusAt(cur0 - 1),
      ArrowRight: () => focusAt(cur0 + 1),
      ArrowUp: () => focusAt(cur0 - cols),
      ArrowDown: () => focusAt(cur0 + cols),
      Home: () => focusAt(0),
      End: () => focusAt(N - 1),
      Enter: () => pickOf(cur0),
      ' ': () => pickOf(cur0),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  const active = hover ?? (focused && kbd.current ? cur0 : null) ?? touchSel;
  const ids = (i) => `${uid}f${i}`;

  return (
    <div ref={wrapRef} className="w-full">
      <svg
        ref={svgRef}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label={summary}
        className="block select-none overflow-visible"
        style={{ touchAction: 'manipulation' }}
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
          {Array.from({ length: rows }, (_, r) => (
            <line key={r} x1="0" x2={W} y1={soilY(r)} y2={soilY(r)} stroke={T.axis} strokeWidth="1.5" strokeLinecap="round" />
          ))}
        </g>

        <g aria-hidden="true" pointerEvents="none">
          {items.map((fl, i) => (
            <g key={fl.k} transform={`translate(${cellX(i)} ${soilY(Math.floor(i / cols))})`}>
              <FlowerMark fl={fl} maxima={maxima} g={g} id={ids(i)} src={srcOf(fl)} />
            </g>
          ))}
        </g>

        {active != null && items[active] && <Lift key={`${active}-${cols}-${count}-${sort}`} href={`#${ids(active)}`} x={cellX(active)} y={soilY(Math.floor(active / cols))} reduced={reduced} />}

        {labelsOn && (
          <g aria-hidden="true" pointerEvents="none" fontSize="10" textAnchor="middle" fill={T.text2}>
            {items.map((fl, i) => {
              const chars = Math.max(3, Math.floor((cellW - 4) / 5.2));
              const text = fl.n.length <= chars ? fl.n : `${fl.n.slice(0, chars - 1).trimEnd()}…`;
              return (
                <text key={fl.k} x={cellX(i)} y={soilY(Math.floor(i / cols)) + 13} opacity={active != null && active !== i ? 0.5 : 1}>
                  {text}
                </text>
              );
            })}
          </g>
        )}

        <g role="group" aria-label="Songs. Arrow keys move between flowers, Enter opens the song." onKeyDown={onKeyDown}>
          {items.map((fl, i) => {
            const x = cellX(i) - cellW / 2;
            const top = soilY(Math.floor(i / cols)) - g.stemMax - g.R;
            return (
              <g
                key={fl.k}
                ref={(el) => {
                  if (el) nodes.current.set(i, el);
                  else nodes.current.delete(i);
                }}
                role="button"
                tabIndex={cur0 === i ? 0 : -1}
                aria-label={`${fl.rank <= 50 ? `Number ${fl.rank}, ` : ''}${fl.n} by ${fl.a ?? 'unknown artist'}, ${f.int(fl.streams)} streams, first heard ${f.dateMed(fl.firstEver)}, ${bandWhen(fl)}${fl.leaf ? ', often skipped' : ''}${fl.wilted ? ', binged then abandoned' : ''}`}
                style={{ outline: 'none', cursor: onPickSong ? 'pointer' : 'default' }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'touch') return;
                  setHover(i);
                  showTip(i);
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
                  setCur(i);
                  showTip(i);
                }}
                onBlur={() => {
                  setFocused(false);
                  armed.current = null;
                  hideTip();
                }}
                onClick={() => {
                  if (ptr.current === 'touch' && armed.current !== i) {
                    // first tap lifts the flower and shows its tooltip, a second tap opens the song
                    armed.current = i;
                    setTouchSel(i);
                    setCur(i);
                    lastTip.current = -1;
                    showTip(i);
                    return;
                  }
                  armed.current = null;
                  pickOf(i);
                }}
              >
                <rect x={x} y={top} width={cellW} height={soilY(Math.floor(i / cols)) + (labelsOn ? 18 : 6) - top} fill="transparent" />
              </g>
            );
          })}
        </g>

        {focused && kbd.current && items[cur0] && (
          <g pointerEvents="none">
            <rect x={cellX(cur0) - cellW / 2 + 1} y={soilY(Math.floor(cur0 / cols)) - g.stemMax - g.R} width={cellW - 2} height={g.stemMax + g.R + (labelsOn ? 18 : 6)} rx="8" fill="none" stroke="#0b0b0b" strokeWidth="5" />
            <rect x={cellX(cur0) - cellW / 2 + 1} y={soilY(Math.floor(cur0 / cols)) - g.stemMax - g.R} width={cellW - 2} height={g.stemMax + g.R + (labelsOn ? 18 : 6)} rx="8" fill="none" stroke="#fff" strokeWidth="2.5" />
          </g>
        )}
      </svg>
      <p role="status" className="sr-only">
        {focused && items[cur0] ? `${items[cur0].n}, ${f.int(items[cur0].streams)} streams` : ''}
      </p>
    </div>
  );
}

function Row({ item, onPick, children }) {
  const body = (
    <>
      <Art kind="tracks" item={{ k: item.k, name: item.n, artist: item.a }} small className="h-10 w-10 shrink-0 rounded" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-[#efefef]">{item.n}</span>
        <span className="block text-xs text-pretty text-[#9c9c9c]">{children}</span>
      </span>
    </>
  );
  return onPick ? (
    <button type="button" onClick={() => onPick({ key: item.k, name: item.n, artist: item.a })} className="flex w-full items-center gap-3 text-left hover:underline">
      {body}
    </button>
  ) : (
    <div className="flex w-full items-center gap-3">{body}</div>
  );
}

function Insights({ data, onPick }) {
  const ins = data.insights ?? {};
  const bands = ins.bands ?? {};
  return (
    <ol className="flex flex-col gap-4">
      {ins.oldest && (
        <li>
          <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#9c9c9c]">Oldest friend</h4>
          <Row item={ins.oldest} onPick={onPick}>
            Known for {knownText(ins.oldest.knownDays)}, since {f.dateMed(ins.oldest.firstEver)}
          </Row>
        </li>
      )}
      {ins.mostSkipped && (
        <li>
          <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#9c9c9c]">Most skipped, still a favorite</h4>
          <Row item={ins.mostSkipped} onPick={onPick}>
            Skipped {Math.round(ins.mostSkipped.skipRate * 100)}% of {f.int(ins.mostSkipped.plays)} plays
          </Row>
        </li>
      )}
      <li>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#9c9c9c]">What they lean toward</h4>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
          {BANDS.map((b) => (
            <li key={b} className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: BAND[b] }} />
              <span className="text-[#efefef] tabular-nums">{bands[b] ?? 0}</span> {b === 'any' ? 'no lean' : BAND_TEXT[b].label.toLowerCase()}
            </li>
          ))}
        </ul>
      </li>
    </ol>
  );
}

const EX = { k: 'example|flower', n: 'Example', petals: [2, 5, 9, 4, 1, 0, 3, 7, 12, 6, 2, 1], band: 'dusk', streams: 40, knownDays: 900, leaf: true, wilted: false };
const EX_MAX = { streams: 60, petal: 12, knownDays: 1200 };

function Legend({ data }) {
  const unit = data.kind === 'all' ? 'years' : 'months';
  const g = useMemo(() => geometry(100, 1, 1), []);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const Line = ({ x1, y1, x2, y2 }) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={T.axis} strokeWidth="1" />;
  const Text = ({ x, y, anchor, lines }) => (
    <text x={x} y={y} textAnchor={anchor} fontSize="11" fill={T.text2}>
      {lines.map((t, i) => (
        <tspan key={t} x={x} dy={i ? 14 : 0}>
          {t}
        </tspan>
      ))}
    </text>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <svg viewBox="0 0 520 230" width="520" role="img" aria-label={`An example flower: petals are ${unit}, petal length is plays, petal color is the time of day the song leans toward, the stem is how long you have known the song, the center is the cover, a leaf means it is often skipped.`} className="max-w-full">
          <line x1="150" x2="370" y1="210" y2="210" stroke={T.axis} strokeWidth="1.5" strokeLinecap="round" />
          <g transform="translate(260 210)">
            <FlowerMark fl={EX} maxima={EX_MAX} g={g} id={`${uid}ex`} dir={-1} />
          </g>
          <Text x="150" y="58" anchor="end" lines={[`Petals: one per ${unit.slice(0, -1)}`, 'Longer petal = more plays']} />
          <Line x1="156" y1="62" x2="232" y2="90" />
          <Text x="150" y="124" anchor="end" lines={['Petal color = time of day', 'it leans toward']} />
          <Line x1="156" y1="120" x2="222" y2="116" />
          <Text x="150" y="172" anchor="end" lines={["Stem = how long", "you've known it"]} />
          <Line x1="156" y1="168" x2="258" y2="168" />
          <Text x="335" y="96" anchor="start" lines={['Center = cover art', 'Bigger = more streams']} />
          <Line x1="330" y1="100" x2="272" y2="116" />
          <Text x="335" y="164" anchor="start" lines={['Leaf = skipped a lot']} />
          <Line x1="330" y1="160" x2="294" y2="164" />
        </svg>
        <figure className="m-0">
          <svg viewBox="-55 -135 110 150" width="110" height="150" role="img" aria-label="A grey, drooping flower">
            <line x1="-50" x2="50" y1="0" y2="0" stroke={T.axis} strokeWidth="1.5" strokeLinecap="round" />
            <FlowerMark fl={{ ...EX, k: 'example|wilted', leaf: false, wilted: true, petals: [6, 8, 5, 7, 4, 6, 8, 5, 6, 7, 4, 5], band: 'night' }} maxima={EX_MAX} g={geometry(100, 1, 0.8)} id={`${uid}wi`} dir={1} />
          </svg>
          <figcaption className="text-center text-xs">Grey and drooping = binged, then abandoned</figcaption>
        </figure>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        {BANDS.map((b) => (
          <li key={b} className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full" style={{ background: BAND[b] }} />
            <span className="text-[#efefef]">{BAND_TEXT[b].label}</span> {BAND_TEXT[b].range}
          </li>
        ))}
      </ul>
      <p>Petal color is the time of day this song leans toward, compared with your usual listening. Lilac means no lean.</p>
      <p>Hover, focus or tap a flower to lift it and see the details. Click, press Enter or tap twice to open the song. Keyboard: arrows move between flowers.</p>
    </div>
  );
}

/** Per-scope garden data: null in `data` when the viz file is missing (run `npm run build:data`). */
export function useGardenData(scopeId) {
  return useViz(`garden-${scopeId}`);
}

/**
 * The framed song garden (headline, controls, insights, legend, table).
 * @param {{ data: any, onPickSong?: (item: { key: string, name: string, artist?: string }) => void } & Omit<Parameters<typeof GardenChart>[0], 'data' | 'summary'>} p
 */
export default function SongGarden({ data, onPickSong, count: countProp = 50, sort: sortProp = 'first', ...chart }) {
  const [count, setCount] = useState(Number(countProp));
  const [sort, setSort] = useState(sortProp);
  useEffect(() => setCount(Number(countProp)), [countProp]);
  useEffect(() => setSort(sortProp), [sortProp]);
  if (!data?.flowers?.length) return <Empty>No song garden for this period.</Empty>;
  const many = data.flowers.length > 50;
  const shown = Math.min(count, data.flowers.length);
  const head = data.headline?.text ?? 'Your song garden';
  const summary = `Song garden: your top ${shown} songs as flowers. ${head}.`;
  const rows = [...data.flowers].filter((x) => x.rank <= shown).sort((a, b) => a.rank - b.rank);
  return (
    <VizFrame
      id="song-garden"
      height="40rem"
      headline={head}
      sub={`Your top ${shown} songs, ${sort === 'first' ? 'in the order you first heard them' : 'most streamed first'}`}
      controls={
        <div className="flex flex-wrap gap-2">
          {many && (
            <Segmented
              label="Number of songs"
              options={[
                [50, 'Top 50'],
                [100, 'Top 100'],
              ]}
              value={count}
              onChange={setCount}
            />
          )}
          <Segmented
            label="Sort"
            options={[
              ['first', 'By first heard'],
              ['streams', 'By streams'],
            ]}
            value={sort}
            onChange={setSort}
          />
        </div>
      }
      insight={<Insights data={data} onPick={onPickSong} />}
      legend={<Legend data={data} />}
      table={{
        caption: 'Top songs with when you first heard them and when you play them',
        columns: [
          { key: 'rank', label: 'Rank', align: 'right' },
          { key: 'song', label: 'Song' },
          { key: 'artist', label: 'Artist' },
          { key: 'streams', label: 'Streams', align: 'right' },
          { key: 'first', label: 'First heard' },
          { key: 'known', label: 'Known (days)', align: 'right' },
          { key: 'band', label: 'Leans' },
          { key: 'skip', label: 'Skip rate', align: 'right' },
          { key: 'wilted', label: 'Binged then abandoned' },
        ],
        rows: rows.map((x) => ({
          rank: x.rank,
          song: x.n,
          artist: x.a ?? '',
          streams: f.int(x.streams),
          first: f.dateMed(x.firstEver),
          known: f.int(x.knownDays),
          band: x.band === 'any' ? 'Any time' : `${BAND_TEXT[x.band].label} (+${x.lean} pts)`,
          skip: `${Math.round(x.skipRate * 100)}%`,
          wilted: x.wilted ? 'Yes' : 'No',
        })),
      }}
    >
      <GardenChart data={data} count={count} sort={sort} onPickSong={onPickSong} summary={summary} {...chart} />
    </VizFrame>
  );
}

/** Top music entry: loads the scope's garden file and shows a hint when it has not been built. */
export function GardenPanel({ scopeId, onPick }) {
  const { loading, data } = useGardenData(scopeId);
  if (loading) return null;
  if (!data) return <Empty>The song garden needs its data file. Run npm run build:data to create it.</Empty>;
  return <SongGarden data={data} onPickSong={(x) => onPick?.(x, 'tracks')} />;
}
