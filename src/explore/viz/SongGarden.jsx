// Song garden: your top songs as flowers in one garden bed, planted in staggered depth rows (back rows are smaller and dimmer only for depth).
//   stem   = how long you've known the song (sqrt scale)      petals = months (a year) or years (All time)
//   petal length = streams that month / year (sqrt)           petal color = usual time of day
//   center = cover art, bigger = more streams                 leaf = skipped a lot      grey and drooping = binged, then abandoned
// The flowers are one tab stop with roving focus (left / right follow the scene, up / down change depth row, Home / End jump, Enter opens the song in Search).
// Hovering or focusing lifts just the flower head (1.35x, with a dark halo) on top of everything, clamped inside the viewBox so it is never clipped.
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Art, artKey, useArtMeta } from '../../components/Art.jsx';
import { useViz } from '../../data/load.js';
import { colorFor } from '../../lib/color.js';
import * as f from '../../lib/format.js';
import { gradientHues, hash } from '../../lib/hash.js';
import { usePrefersReducedMotion } from '../../lib/motion.js';
import { BAND, DARK, T } from '../theme.js';
import { Empty, Segmented, useTip } from '../ui.jsx';
import VizFrame from './VizFrame.jsx';

const MOBILE_W = 520;
const TARGET_CELL = 125; // desktop head cell width the layout aims for
const TARGET_CELL_SMALL = 40;
const LIFT = 1.35;
const LIFT_PAD = 8;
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
 * @param {{ fl: any, maxima: any, g: ReturnType<typeof geometry>, id: string, src?: string | null, dir?: number, part?: 'all'|'head' }} p  part 'head' draws only petals, center, art and ring (no stem or leaf)
 */
export const FlowerMark = memo(function FlowerMark({ fl, maxima, g, id, src, dir, part = 'all' }) {
  const sway = dir ?? (hash(fl.k) % 2 ? 1 : -1);
  const L = layoutOf(fl, maxima, g, sway);
  const { h, core, maxP, hx, hy } = L;
  const color = BAND[fl.band] ?? BAND.day;
  const ring = colorFor({ k: fl.k, name: fl.n, artist: fl.a }, 'tracks').light;
  const { h1, h2, angle } = gradientHues(artKey('tracks', { k: fl.k, name: fl.n, artist: fl.a }));
  const rad = ((angle - 90) * Math.PI) / 180;
  const stemD = fl.wilted ? `M0 0Q0 ${(-h * 0.9).toFixed(1)} ${hx.toFixed(1)} ${hy.toFixed(1)}` : `M0 0Q${(sway * g.cellW * 0.06).toFixed(1)} ${(-h * 0.5).toFixed(1)} 0 ${-h.toFixed(1)}`;
  let leaf = null;
  if (fl.leaf && part !== 'head') {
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
        {part !== 'head' && <path d={stemD} fill="none" stroke={STEM} strokeWidth={Math.max(1.5, g.cellW * 0.022)} strokeLinecap="round" />}
        {leaf && <path d={leaf} fill={LEAF} stroke={DARK.page} strokeWidth="0.75" />}
        <g transform={`translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${fl.wilted ? sway * 38 : 0})`}>
          <path d={petalsPath(fl.petals, maxP, core, g)} fill={color} fillOpacity={fl.wilted ? 0.55 : 1} stroke={DARK.page} strokeWidth="0.75" strokeLinejoin="round" />
          <circle r={core} fill={`url(#${id}-lg)`} />
          <circle r={core} fill={`url(#${id}-rg)`} />
          {src && <image href={src} x={-core} y={-core} width={core * 2} height={core * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}-cp)`} referrerPolicy="no-referrer" />}
          <circle r={core} fill="none" stroke={ring} strokeWidth="1.25" />
        </g>
      </g>
    </>
  );
});

const SOIL_TOP = '#4a3828';
const SOIL_BOT = '#17120e';
const GRASS = ['#2c5a3a', '#3f7a4c', '#5a9a5e'];
const jit = (k, tag) => (hash(`${k}|${tag}`) % 2001) / 1000 - 1; // deterministic -1..1
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Row visiting order that puts consecutive songs on well separated depths, e.g. 5 rows -> 0 3 1 4 2. */
function interleave(n) {
  if (n < 3) return Array.from({ length: n }, (_, i) => i);
  let step = Math.round(n / 2);
  while (gcd(step, n) !== 1) step++;
  return Array.from({ length: n }, (_, i) => (i * step) % n);
}

/**
 * Pure layout of the garden bed: which depth row each flower is planted in, where, how big, how far it leans.
 * Rows are numbered 0 = back (higher on the bed, smaller, dimmer) to rows - 1 = front (full size).
 * 'first': flower i keeps its place in time (global x), depth rotates through the rows so neighbours overlap.
 * 'streams': biggest songs fill the front row first, and inside a row the biggest sit nearest the center.
 * @param {{ items: any[], maxima: any, sort: 'first'|'streams', W: number, small: boolean, columns?: number, petalScale?: number, stemScale?: number, labelsOn?: boolean }} p
 */
export function gardenLayout({ items, maxima, sort, W, small, columns, petalScale = 1, stemScale = 1, labelsOn = false }) {
  const N = items.length;
  const wantPer = Math.max(4, Math.floor((W * 1.35) / (small ? TARGET_CELL_SMALL : TARGET_CELL)));
  let rows = columns ? Math.ceil(N / clamp(Math.round(columns), 2, 40)) : clamp(Math.ceil(N / wantPer), 3, small ? 9 : 8);
  rows = clamp(rows, 1, Math.max(1, Math.ceil(N / 3)));
  const perRow = Math.max(1, Math.ceil(N / rows));
  const cellW = clamp((W / perRow) * 1.35, small ? 36 : 40, 150);
  const g = geometry(cellW, clamp(petalScale, 0.5, 1.5), clamp(stemScale, 0.4, 1.6));
  const ext = g.stemMax + g.R;
  const sBack = small ? 0.8 : 0.78;
  const scaleOf = (r) => (rows > 1 ? sBack + ((1 - sBack) * r) / (rows - 1) : 1);
  const dimOf = (r) => (rows > 1 ? 0.7 + (0.3 * r) / (rows - 1) : 1);
  const topPad = 14 + Math.ceil(g.R * 0.4); // room for the lifted head of a back-row flower
  const y0 = topPad + ext * scaleOf(0);
  const gap = clamp(ext * 0.3, 14, 44);
  const gyOf = (r) => y0 + r * gap;
  const foot = labelsOn ? 40 : 30;
  const H = Math.round(gyOf(rows - 1) + foot);
  const m = Math.max(cellW * 0.5, 14);
  const inner = Math.max(40, W - 2 * m);
  const slotRow = inner / perRow;

  const rowOf = new Array(N);
  const xOf = new Array(N);
  if (sort === 'streams') {
    const base = Math.floor(N / rows);
    const extra = N % rows;
    let at = 0;
    for (let fr = 0; fr < rows; fr++) {
      const r = rows - 1 - fr;
      const n = base + (fr < extra ? 1 : 0);
      const ids = Array.from({ length: n }, (_, k) => at + k);
      at += n;
      const slot = inner / Math.max(1, n);
      const shift = n > 1 ? (r % 2 ? 0.2 : -0.2) * slot : 0;
      const xs = Array.from({ length: n }, (_, j) => m + slot * (j + 0.5) + shift).sort((a, b) => Math.abs(a - W / 2) - Math.abs(b - W / 2));
      ids.forEach((i, k) => {
        rowOf[i] = r;
        xOf[i] = xs[k] + jit(items[i].k, 'x') * slot * 0.25;
      });
    }
  } else {
    const order = interleave(rows);
    items.forEach((fl, i) => {
      rowOf[i] = order[i % rows];
      xOf[i] = m + ((i + 0.5) / N) * inner + jit(fl.k, 'x') * slotRow * 0.3;
    });
  }

  const pts = items.map((fl, i) => {
    const r = rowOf[i];
    const s = scaleOf(r);
    const x = clamp(xOf[i], m * 0.6, W - m * 0.6);
    const gy = gyOf(r) + jit(fl.k, 'y') * 2.5;
    const lean = jit(fl.k, 'lean') * 6;
    const sway = hash(fl.k) % 2 ? 1 : -1;
    const L = layoutOf(fl, maxima, g, sway);
    const [rx, ry] = rot(L.hx, L.hy, (lean * Math.PI) / 180);
    return { x, gy, r, s, lean, hx: x + rx * s, hy: gy + ry * s, rx, ry, reach: L.reach, rr: Math.max(10, L.reach * s + 3) };
  });
  const byX = (a, b) => pts[a].x - pts[b].x || pts[a].r - pts[b].r;
  const seq = pts.map((_, i) => i).sort(byX);
  const rowIds = Array.from({ length: rows }, (_, r) => seq.filter((i) => pts[i].r === r));
  return { N, rows, perRow, cellW, g, H, ext, y0, gap, foot, m, scaleOf, dimOf, gyOf, pts, seq, rowIds };
}

/** One wavy line across the full width (soil edge), seeded so it is stable. */
const wave = (x, y, seed) => y + 2.6 * Math.sin(x / 41 + seed) + 1.6 * Math.sin(x / 17 + seed * 2.3);

/** A tuft of grass blades as path data, split in two shades by blade. */
function tuft(x, y, key, sc) {
  const out = ['', ''];
  const n = 3 + (hash(`${key}n`) % 3);
  for (let b = 0; b < n; b++) {
    const hh = hash(`${key}b${b}`);
    const bx = x + (b - (n - 1) / 2) * 2.4 * sc + ((hh % 7) - 3) * 0.3 * sc;
    const h = (6 + (hh % 10)) * sc;
    const lean = (((hh >> 4) % 100) / 100 - 0.5) * h * 0.9;
    const w = 1.2 * sc;
    out[hh & 1] += `M${(bx - w).toFixed(1)} ${y.toFixed(1)}Q${bx.toFixed(1)} ${(y - h * 0.6).toFixed(1)} ${(bx + lean).toFixed(1)} ${(y - h).toFixed(1)}Q${(bx + 0.5 * sc).toFixed(1)} ${(y - h * 0.5).toFixed(1)} ${(bx + w).toFixed(1)} ${y.toFixed(1)}Z`;
  }
  return out;
}

/** A few year labels along the front edge: [{ year, x }] at the first flower heard that year. */
function yearMarks(items, pts, W) {
  const firstAt = new Map();
  items.forEach((fl, i) => {
    const y = String(fl.firstEver ?? '').slice(0, 4);
    if (/^\d{4}$/.test(y) && (!firstAt.has(y) || pts[i].x < firstAt.get(y))) firstAt.set(y, pts[i].x);
  });
  const all = [...firstAt].sort((a, b) => a[0].localeCompare(b[0]));
  if (all.length < 2) return [];
  const want = Math.min(6, Math.max(3, Math.floor(W / 130)), all.length);
  const picked = [];
  for (let k = 0; k < want; k++) {
    const [year, x] = all[Math.round((k * (all.length - 1)) / Math.max(1, want - 1))];
    if (!picked.length || x - picked[picked.length - 1].x >= 44) picked.push({ year, x: Math.max(x, 14) });
  }
  return picked;
}

/**
 * Geometry of the lifted head: it scales by LIFT around its own center (the rendered head position) and is
 * nudged just enough that the enlarged head plus its halo stays inside the 0..W x 0..H viewBox.
 * @param {{ hx: number, hy: number, reach: number, s: number }} p  a planted flower from gardenLayout
 * @returns {{ cx: number, cy: number, r: number, R: number, k: number, dx: number, dy: number, x: number, y: number }}
 */
export function liftGeometry(p, W, H) {
  const r = p.reach * p.s;
  const R = r * LIFT;
  const m = R + LIFT_PAD;
  const x = clamp(p.hx, m, Math.max(m, W - m));
  const y = clamp(p.hy, m, Math.max(m, H - m));
  return { cx: p.hx, cy: p.hy, r, R, k: LIFT, dx: x - p.hx, dy: y - p.hy, x, y };
}

/** The lifted head drawn on top: fades in (instantly under reduced motion). */
function LiftedHead({ fl, maxima, g, id, src, p, lg, reduced }) {
  const [on, setOn] = useState(reduced);
  useEffect(() => {
    if (reduced) return undefined;
    const r = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(r);
  }, [reduced]);
  const sway = hash(fl.k) % 2 ? 1 : -1;
  return (
    <g pointerEvents="none" aria-hidden="true" data-lift="" style={{ opacity: on ? 1 : 0, transition: reduced ? 'none' : 'opacity 120ms ease-out' }}>
      <circle cx={lg.x} cy={lg.y} r={lg.R + LIFT_PAD} fill={`url(#${id}-halo)`} />
      <g transform={`translate(${lg.dx.toFixed(1)} ${lg.dy.toFixed(1)}) translate(${lg.cx.toFixed(1)} ${lg.cy.toFixed(1)}) scale(${lg.k}) translate(${(-lg.cx).toFixed(1)} ${(-lg.cy).toFixed(1)}) translate(${p.x.toFixed(1)} ${p.gy.toFixed(1)}) rotate(${p.lean.toFixed(2)}) scale(${p.s.toFixed(3)})`}>
        <FlowerMark fl={fl} maxima={maxima} g={g} id={`${id}-head`} src={src} dir={sway} part="head" />
      </g>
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
          <span className="text-[9px] leading-none text-muted">{label(labels[i] ?? '')}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * The garden itself: one bed, flowers in staggered depth rows (back rows higher, smaller, dimmer).
 * @param {{
 *   data: any, count?: 50|100, sort?: 'first'|'streams', columns?: number, petalScale?: number, stemScale?: number,
 *   showLabels?: boolean, onPickSong?: (item: { key: string, name: string, artist?: string }) => void, summary?: string
 * }} p  columns = flowers per depth row (Lab knob); showLabels names the front row only (off by default)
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
  const labelsOn = Boolean(showLabels);
  const maxima = data.maxima;
  const labels = data.petalLabels ?? [];
  const lay = useMemo(
    () => gardenLayout({ items, maxima, sort, W, small, columns, petalScale, stemScale, labelsOn }),
    [items, maxima, sort, W, small, columns, petalScale, stemScale, labelsOn],
  );
  const { g, H, pts, seq, rowIds, rows } = lay;
  const cur0 = clamp(cur, 0, Math.max(0, N - 1));

  const bed = useMemo(() => {
    const seed = (hash(items[0]?.k ?? 'garden') % 628) / 100;
    const top = lay.y0 - 9;
    let edge = '';
    for (let x = 0; x <= W + 8; x += 8) edge += `${x ? 'L' : 'M'}${x} ${wave(x, top, seed).toFixed(1)}`;
    const soil = `${edge}L${W} ${H}L0 ${H}Z`;
    let specks = '';
    const nSp = Math.round(W / 9);
    for (let k = 0; k < nSp; k++) {
      const hh = hash(`${items[0]?.k ?? 'garden'}|sp${k}`);
      const x = ((hh % 1000) / 1000) * W;
      const y = top + 8 + (((hh >> 10) % 1000) / 1000) * (H - top - 12);
      specks += `M${x.toFixed(1)} ${y.toFixed(1)}h${1 + (hh % 3)}`;
    }
    const lines = Array.from({ length: rows }, (_, r) => {
      let d = '';
      const y = lay.gyOf(r) + 3;
      for (let x = 0; x <= W + 12; x += 12) d += `${x ? 'L' : 'M'}${x} ${wave(x, y, seed + r).toFixed(1)}`;
      return d;
    });
    const grass = Array.from({ length: rows }, (_, r) => {
      const sc = lay.scaleOf(r) * clamp(lay.cellW / 62, 0.55, 1.2);
      let dark = '';
      let light = '';
      const add = (x, y, key) => {
        const [a, b] = tuft(x, y, key, sc);
        dark += a;
        light += b;
      };
      rowIds[r].forEach((i) => {
        add(pts[i].x + jit(items[i].k, 'g1') * lay.cellW * 0.22, pts[i].gy + 1, `${items[i].k}|g1`);
        add(pts[i].x + 6 + jit(items[i].k, 'g2') * lay.cellW * 0.4, pts[i].gy + 2, `${items[i].k}|g2`);
      });
      const extras = Math.round(W / (small ? 46 : 64));
      for (let k = 0; k < extras; k++) {
        const hh = hash(`${seed}|r${r}x${k}`);
        add(((hh % 1000) / 1000) * W, lay.gyOf(r) + 1 + ((hh >> 12) % 4), `${seed}|r${r}x${k}`);
      }
      return { dark, light };
    });
    return { soil, specks, lines, grass };
  }, [lay, items, W, small, H, pts, rowIds, rows]);
  const years = useMemo(() => (sort === 'first' ? yearMarks(items, pts, W) : []), [sort, items, pts, W]);

  const srcOf = (fl) => {
    const m = meta?.tracks?.[artKey('tracks', { k: fl.k, name: fl.n, artist: fl.a })];
    return m ? (m.imgSm ?? m.img ?? null) : null;
  };


  const showTip = (i) => {
    const r = svgRef.current?.getBoundingClientRect();
    const fl = items[i];
    const p = pts[i];
    if (!r || !fl || !p || lastTip.current === i) return;
    lastTip.current = i;
    const lg = liftGeometry(p, W, H);
    const at = { left: r.left + lg.x, top: r.top + Math.max(0, lg.y - lg.R), width: 0 };
    tip(
      `${f.int(fl.streams)} streams`,
      <span className="flex max-w-60 flex-col gap-1.5">
        <span className="flex items-center gap-2">
          <Art kind="tracks" item={{ k: fl.k, name: fl.n, artist: fl.a }} small className="h-9 w-9 shrink-0 rounded" />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-fg">{fl.n}</span>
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
  const focusItem = (i) => {
    if (i == null || !items[i]) return;
    setCur(i);
    nodes.current.get(i)?.focus();
  };
  const stepSeq = (d) => focusItem(seq[clamp(seq.indexOf(cur0) + d, 0, N - 1)]);
  // up / down: the nearest flower (by x) in the next row that has one
  const stepRow = (d) => {
    const here = pts[cur0];
    for (let r = here.r + d; r >= 0 && r < rows; r += d) {
      if (!rowIds[r].length) continue;
      focusItem(rowIds[r].reduce((best, i) => (Math.abs(pts[i].x - here.x) < Math.abs(pts[best].x - here.x) ? i : best)));
      return;
    }
  };
  const onKeyDown = (e) => {
    kbd.current = true;
    const keys = {
      ArrowLeft: () => stepSeq(-1),
      ArrowRight: () => stepSeq(1),
      ArrowUp: () => stepRow(-1),
      ArrowDown: () => stepRow(1),
      Home: () => focusItem(seq[0]),
      End: () => focusItem(seq[N - 1]),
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
  const front = rows - 1;
  const ringG = focused && kbd.current && pts[cur0] ? liftGeometry(pts[cur0], W, H) : null;
  const ring = ringG ? { x: ringG.x, y: ringG.y, r: ringG.R + 5 } : null;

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
        <defs>
          <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1a2238" stopOpacity="0.55" />
            <stop offset="0.7" stopColor="#1a2238" stopOpacity="0.12" />
            <stop offset="1" stopColor="#1a2238" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}soil`} gradientUnits="userSpaceOnUse" x1="0" y1={lay.y0 - 10} x2="0" y2={H}>
            <stop offset="0" stopColor={SOIL_TOP} />
            <stop offset="1" stopColor={SOIL_BOT} />
          </linearGradient>
          <radialGradient id={`${uid}lift-halo`}>
            <stop offset="0" stopColor="#000" stopOpacity="0.7" />
            <stop offset="0.7" stopColor="#000" stopOpacity="0.55" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${uid}bedclip`}>
            <rect x="0" y="0" width={W} height={H} rx="12" />
          </clipPath>
        </defs>

        <g aria-hidden="true" pointerEvents="none" clipPath={`url(#${uid}bedclip)`}>
          {/* The garden is a night scene in both color schemes: its own dark backdrop (invisible on the dark page). */}
          <rect x="0" y="0" width={W} height={H} fill={DARK.page} />
          <rect x="0" y="0" width={W} height={H} fill={`url(#${uid}sky)`} />
          <path d={bed.soil} fill={`url(#${uid}soil)`} />
          <path d={bed.specks} stroke="#6b5640" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          {bed.lines.map((d, r) => (
            <path key={r} d={d} stroke="#0b0805" strokeOpacity="0.28" strokeWidth="1.5" fill="none" />
          ))}
        </g>

        <g aria-hidden="true" pointerEvents="none">
          {rowIds.map((rowItems, r) => (
            <g key={r} opacity={lay.dimOf(r)}>
              {rowItems.map((i) => (
                <g key={items[i].k} transform={`translate(${pts[i].x.toFixed(1)} ${pts[i].gy.toFixed(1)}) rotate(${pts[i].lean.toFixed(2)}) scale(${pts[i].s.toFixed(3)})`}>
                  <FlowerMark fl={items[i]} maxima={maxima} g={g} id={ids(i)} src={srcOf(items[i])} />
                </g>
              ))}
              <path d={bed.grass[r].dark} fill={GRASS[0]} />
              <path d={bed.grass[r].light} fill={GRASS[r === front ? 2 : 1]} />
            </g>
          ))}
        </g>

        {years.length > 0 && (
          <g aria-hidden="true" pointerEvents="none" fontSize="10" fill="#b9a58c" fillOpacity="0.65">
            {years.map((y) => (
              <g key={y.year}>
                <line x1={y.x} x2={y.x} y1={lay.gyOf(front) + (labelsOn ? 20 : 8)} y2={lay.gyOf(front) + (labelsOn ? 25 : 13)} stroke="#b9a58c" strokeOpacity="0.4" />
                <text x={y.x} y={lay.gyOf(front) + (labelsOn ? 36 : 25)} textAnchor="middle">
                  {y.year}
                </text>
              </g>
            ))}
          </g>
        )}

        {labelsOn && (
          <g aria-hidden="true" pointerEvents="none" fontSize="10" textAnchor="middle" fill={DARK.text2}>
            {rowIds[front].map((i) => {
              const fl = items[i];
              const chars = Math.max(3, Math.floor(W / lay.perRow / 5.2));
              const text = fl.n.length <= chars ? fl.n : `${fl.n.slice(0, chars - 1).trimEnd()}…`;
              return (
                <text key={fl.k} x={pts[i].x} y={pts[i].gy + 14} opacity={active != null && active !== i ? 0.5 : 1}>
                  {text}
                </text>
              );
            })}
          </g>
        )}

        <g role="group" aria-label="Songs. Arrow keys move between flowers, up and down between rows, Enter opens the song." onKeyDown={onKeyDown}>
          {rowIds.flat().map((i) => {
            const fl = items[i];
            const p = pts[i];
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
                  setHover(null);
                  setTouchSel(null);
                  hideTip();
                  pickOf(i);
                }}
              >
                <line x1={p.x} y1={p.gy + 2} x2={p.hx} y2={p.hy} stroke="transparent" strokeWidth={Math.max(8, 12 * p.s)} strokeLinecap="round" />
                <circle cx={p.hx} cy={p.hy} r={p.rr} fill="transparent" />
              </g>
            );
          })}
        </g>

        {active != null && items[active] && (
          <LiftedHead key={`${active}-${W}-${count}-${sort}`} fl={items[active]} maxima={maxima} g={g} id={`${uid}lift`} src={srcOf(items[active])} p={pts[active]} lg={liftGeometry(pts[active], W, H)} reduced={reduced} />
        )}

        {ring && (
          <g pointerEvents="none">
            <circle cx={ring.x} cy={ring.y} r={ring.r} fill="none" stroke="#0b0b0b" strokeWidth="5" />
            <circle cx={ring.x} cy={ring.y} r={ring.r} fill="none" stroke="#fff" strokeWidth="2.5" />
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
        <span className="block truncate font-semibold text-fg">{item.n}</span>
        <span className="block text-xs text-pretty text-muted">{children}</span>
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

function Insights({ data, onPick, row }) {
  const ins = data.insights ?? {};
  const bands = ins.bands ?? {};
  return (
    <ol className={row ? 'grid gap-4 @2xl:grid-cols-3' : 'flex flex-col gap-4'}>
      {ins.oldest && (
        <li>
          <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Oldest friend</h4>
          <Row item={ins.oldest} onPick={onPick}>
            Known for {knownText(ins.oldest.knownDays)}, since {f.dateMed(ins.oldest.firstEver)}
          </Row>
        </li>
      )}
      {ins.mostSkipped && (
        <li>
          <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Most skipped, still a favorite</h4>
          <Row item={ins.mostSkipped} onPick={onPick}>
            Skipped {Math.round(ins.mostSkipped.skipRate * 100)}% of {f.int(ins.mostSkipped.plays)} plays
          </Row>
        </li>
      )}
      <li>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">What they lean toward</h4>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
          {BANDS.map((b) => (
            <li key={b} className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: BAND[b] }} />
              <span className="text-fg tabular-nums">{bands[b] ?? 0}</span> {b === 'any' ? 'no lean' : BAND_TEXT[b].label.toLowerCase()}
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
            <span className="text-fg">{BAND_TEXT[b].label}</span> {BAND_TEXT[b].range}
          </li>
        ))}
      </ul>
      <p>Petal color is the time of day this song leans toward, compared with your usual listening. Lilac means no lean.</p>
      <p>By first heard, the garden reads left to right as time: the songs you met first are on the left, the newest on the right. By streams, the most played are at the front and center. Back rows are smaller only for depth.</p>
      <p>Hover, focus or tap a flower to lift it and see the details. Click, press Enter or tap twice to open the song. Keyboard: left and right arrows walk across the garden, up and down move between rows.</p>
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
      height="56rem"
      insightPlacement="below"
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
      insight={<Insights data={data} onPick={onPickSong} row />}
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
