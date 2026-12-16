// Vinyl record: a year of listening as one record. Each day is a stretch of groove on a spiral with exactly one
// turn per month: it starts at 12 o'clock on the rim on Jan 1, every month starts at 12 o'clock again, and Dec 31
// ends innermost next to the label. Thicker and brighter = more minutes.
// Canvas draws the record (devicePixelRatio aware, redrawn on resize); the center label (album art), the tonearm
// and the tooltip are DOM / SVG on top. d3-scale does the scales; React owns the state.
//
// Interaction: hover moves the needle to the day under the pointer; the arm's head can be dragged (pointer capture);
// the record is one tab stop (arrows = day, PageUp / PageDown = month, shift = week, Home / End, Enter opens);
// on touch the first tap moves the needle and shows the tooltip, a second tap on the same day opens it.
// "Open" calls onPickDay(isoDate, item) where item is the day's top song ({ key, name, artist }) or null.
// All time shows a shelf of sleeves; pulling a record out loads that year's vinyl-<year>.json.
import { scaleSqrt } from 'd3-scale';
import { interpolateRgbBasis } from 'd3-interpolate';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Art, GradientArt } from '../../components/Art.jsx';
import { useViz } from '../../data/load.js';
import * as f from '../../lib/format.js';
import { usePrefersReducedMotion } from '../../lib/motion.js';
import { DARK } from '../theme.js';
import { Empty, Segmented, useTip } from '../ui.jsx';
import VizFrame from './VizFrame.jsx';

const TAU = Math.PI * 2;
const MONTHS3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MARGIN = 24; // room around the record for month labels
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// The record is a black disc in both color schemes, so everything drawn on it uses the dark palette.
const RAMPS = {
  music: interpolateRgbBasis(DARK.seq),
  podcasts: interpolateRgbBasis(['#4a2008', '#a14414', DARK.series[1], '#f4a77c', '#fbd9c5']),
};
RAMPS.both = RAMPS.music;
const MODES = { music: 'music', podcasts: 'podcasts', podcast: 'podcasts', both: 'both' };

const valueOf = (day, mode) => (mode === 'music' ? day.m : mode === 'podcasts' ? day.p : day.m + day.p);
const dateOf = (year, d) => new Date(`${year}-${d}T12:00:00Z`);
const dayText = (year, d) => dateOf(year, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const dayLong = (year, d) => dateOf(year, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const shortMD = (year, d) => f.dateShort(`${year}-${d}`);
const minText = (min) => `${f.one(min)} min`;

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(560);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth || 560);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 560));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/**
 * Spiral geometry for a record of side S. One turn per month: day k of a month with D days spans angle
 * [k, k+1] * 360/D clockwise from 12 o'clock, and the radius shrinks linearly by one pitch per month.
 * `days` only needs `.d` ("MM-DD") in calendar order.
 */
export function makeGeo(S, days) {
  const N = days.length;
  const c = S / 2;
  const R = S / 2 - MARGIN;
  const rOuter = R * 0.97;
  const rInner = R * 0.37;
  const rLabel = R * 0.31;
  const pitch = (rOuter - rInner) / 12;
  const month = days.map((d) => Number(d.d.slice(0, 2)) - 1);
  const dim = Array(12).fill(0);
  month.forEach((m) => dim[m]++);
  const dom = [];
  const seen = Array(12).fill(0);
  month.forEach((m) => dom.push(seen[m]++));
  /** radius at the start of month m (u = 0) */
  const monthR = (m) => rOuter - pitch * m;
  /** point on the groove: day i, fraction f (0..1) through that day */
  const at = (i, f) => {
    const m = month[i];
    const u = (dom[i] + f) / dim[m];
    const phi = TAU * u;
    const r = monthR(m) - pitch * u;
    return [c + r * Math.sin(phi), c - r * Math.cos(phi)];
  };
  const centers = Array.from({ length: N }, (_, i) => at(i, 0.5));
  const pivot = [S - 20, 20];
  const dx = pivot[0] - c;
  const dy = pivot[1] - c;
  const len = Math.hypot(dx, dy) || 1;
  const park = [c + (dx / len) * (R + 10), c + (dy / len) * (R + 10)];
  return { S, c, R, rOuter, rInner, rLabel, N, at, centers, pivot, park, pitch, monthR };
}

/** Nearest day center to (x, y) in record coordinates. */
function nearest(geo, x, y) {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < geo.centers.length; i++) {
    const d = (geo.centers[i][0] - x) ** 2 + (geo.centers[i][1] - y) ** 2;
    if (d < bd) [best, bd] = [i, d];
  }
  return best;
}

function drawRecord(ctx, { geo, days, mode, range, sheen, labels, busiest, monthStarts }) {
  const { S, c, R, rInner, N, at, pitch } = geo;
  ctx.clearRect(0, 0, S, S);

  // body
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  const body = ctx.createRadialGradient(c, c, rInner * 0.5, c, c, R);
  body.addColorStop(0, '#0d0d0d');
  body.addColorStop(0.9, '#050505');
  body.addColorStop(1, '#161616');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.stroke();

  // fine grooves between the turns
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.028)';
  for (let r = rInner - 2; r < R - 2; r += 2.6) {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, TAU);
    ctx.stroke();
  }

  // thin dark separator along the spiral, halfway between neighbouring turns
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    for (let k = 0; k <= 4; k++) {
      const [x, y] = at(i, k / 4);
      const dxr = x - c;
      const dyr = y - c;
      const rr = Math.hypot(dxr, dyr) || 1;
      const q = (rr + pitch / 2) / rr;
      if (i === 0 && k === 0) ctx.moveTo(c + dxr * q, c + dyr * q);
      else ctx.lineTo(c + dxr * q, c + dyr * q);
    }
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#000';
  ctx.stroke();

  // the spiral, one stretch per day
  const vals = days.map((d) => valueOf(d, mode));
  const max = Math.max(1, ...vals);
  const s = scaleSqrt().domain([0, max]).range([0, 1]).clamp(true);
  const ramp = RAMPS[mode] ?? RAMPS.music;
  const maxW = Math.max(2, pitch * 0.82);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  const SUB = 4;
  for (let i = 0; i < N; i++) {
    const inRange = !range || (days[i].d >= range.first && days[i].d <= range.last);
    ctx.beginPath();
    for (let k = 0; k <= SUB; k++) {
      const [x, y] = at(i, k / SUB);
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    if (!inRange) {
      ctx.setLineDash([1.2, 3.2]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#3a3a3a';
    } else if (vals[i] <= 0) {
      ctx.setLineDash([]);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = '#1f1f1f';
    } else {
      const u = s(vals[i]);
      ctx.setLineDash([]);
      ctx.lineWidth = 1 + u * (maxW - 1);
      ctx.strokeStyle = ramp(0.12 + 0.88 * u);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // month labels: a column along the 12 o'clock axis, one per turn, just left of the axis
  if (labels) {
    ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(5,5,5,0.9)';
    ctx.fillStyle = DARK.text2;
    MONTHS3.forEach((name, m) => {
      const y = c - (geo.monthR(m) - pitch / 2);
      ctx.strokeText(name, c - 4, y);
      ctx.fillText(name, c - 4, y);
    });
  }

  // vinyl sheen: soft conic highlights
  if (sheen && typeof ctx.createConicGradient === 'function') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R, 0, TAU);
    ctx.arc(c, c, rInner * 0.9, 0, TAU, true);
    ctx.clip('evenodd');
    const g = ctx.createConicGradient(-Math.PI / 2 + 0.5, c, c);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.06, 'rgba(255,255,255,0.11)');
    g.addColorStop(0.14, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(0.56, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.64, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  }

  // busiest day marker
  if (busiest != null) {
    const [x, y] = geo.centers[busiest];
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, TAU);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#050505';
    ctx.stroke();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }
}

const topOf = (data, day) => (day && day.t >= 0 ? data.tracks[day.t] : null);
const itemOf = (t) => (t ? { key: t.k, name: t.n, ...(t.a ? { artist: t.a } : {}) } : null);

/**
 * The record itself (canvas, label, tonearm, tooltip, keyboard). Controlled: `cur` is the day index under the needle
 * (null = arm parked off the record).
 * @param {{
 *   data: any, mode?: 'music'|'podcasts'|'both', cur: number | null, onCur: (i: number) => void,
 *   onPickDay?: (iso: string, item: { key: string, name: string, artist?: string } | null) => void,
 *   minWidth?: number, maxWidth?: number, sheen?: boolean, showMonthLabels?: boolean, spinOnHover?: boolean, summary?: string
 * }} p
 */
export function VinylChart({ data, mode = 'music', cur, onCur, onPickDay, minWidth = 300, maxWidth = 560, sheen = true, showMonthLabels = true, spinOnHover = true, summary }) {
  const tip = useTip();
  const reduced = usePrefersReducedMotion();
  const [outerRef, width] = useWidth();
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const armRef = useRef(null);
  const shadowRef = useRef(null);
  const counterRef = useRef(null);
  const headRef = useRef(null);
  const grabRef = useRef(null);
  const needle = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0 });
  const lastTip = useRef('');
  const armed = useRef(null);
  const dragging = useRef(false);
  const [focused, setFocused] = useState(false);
  const [hovering, setHovering] = useState(false);

  const days = data.days;
  const N = days.length;
  const S = Math.round(clamp(width, Math.min(minWidth, width), maxWidth));
  const geo = useMemo(() => makeGeo(S, days), [S, days]);
  const monthStarts = useMemo(() => MONTHS3.map((_, m) => days.findIndex((d) => d.d.startsWith(String(m + 1).padStart(2, '0')))), [days]);
  const busiestIdx = useMemo(() => {
    const i = days.findIndex((d) => d.d === data.stats.busiest?.d);
    return i >= 0 ? i : null;
  }, [days, data]);

  // canvas
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(S * dpr);
    cv.height = Math.round(S * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawRecord(ctx, { geo, days, mode, range: data.range, sheen, labels: showMonthLabels, busiest: busiestIdx, monthStarts });
  }, [geo, days, mode, data.range, sheen, showMonthLabels, busiestIdx, monthStarts, S]);

  // needle: write straight to the DOM (no re-render per frame), ease toward the target
  const place = useCallback(
    (x, y) => {
      const [px, py] = geo.pivot;
      const ang = (Math.atan2(y - py, x - px) * 180) / Math.PI;
      for (const l of [armRef.current, shadowRef.current]) {
        l?.setAttribute('x2', x.toFixed(1));
        l?.setAttribute('y2', y.toFixed(1));
      }
      const cw = counterRef.current;
      if (cw) {
        const ux = Math.cos((ang * Math.PI) / 180);
        const uy = Math.sin((ang * Math.PI) / 180);
        cw.setAttribute('x2', (px - ux * 18).toFixed(1));
        cw.setAttribute('y2', (py - uy * 18).toFixed(1));
      }
      headRef.current?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
      if (grabRef.current) grabRef.current.style.transform = `translate(${(x - 20).toFixed(1)}px, ${(y - 20).toFixed(1)}px)`;
    },
    [geo],
  );
  useEffect(() => {
    const n = needle.current;
    const [tx, ty] = cur == null ? geo.park : geo.centers[clamp(cur, 0, N - 1)];
    n.tx = tx;
    n.ty = ty;
    cancelAnimationFrame(n.raf);
    const first = n.x === 0 && n.y === 0;
    if (reduced || first) {
      n.x = tx;
      n.y = ty;
      place(tx, ty);
      return undefined;
    }
    const step = () => {
      n.x += (n.tx - n.x) * 0.28;
      n.y += (n.ty - n.y) * 0.28;
      const done = Math.hypot(n.tx - n.x, n.ty - n.y) < 0.4;
      if (done) [n.x, n.y] = [n.tx, n.ty];
      place(n.x, n.y);
      if (!done) n.raf = requestAnimationFrame(step);
    };
    n.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(n.raf);
  }, [cur, geo, reduced, place, N]);

  // tooltip, anchored at the needle tip
  const tipFor = (i) => {
    const day = days[i];
    const t = topOf(data, day);
    const v = valueOf(day, mode);
    const label = (
      <span className="flex flex-col gap-1">
        <span className="font-semibold text-fg">{dayText(data.year, day.d)}</span>
        {mode === 'both' && (day.m > 0 || day.p > 0) && (
          <span>
            {minText(day.m)} music · {minText(day.p)} podcasts
          </span>
        )}
        {t && (
          <span className="flex items-center gap-2">
            <Art kind="tracks" item={{ k: t.k, name: t.n, artist: t.a }} small className="h-6 w-6 shrink-0 rounded" />
            <span className="max-w-48 truncate">
              {t.n}
              {t.a ? ` · ${t.a}` : ''}
            </span>
          </span>
        )}
      </span>
    );
    return tip(v > 0 ? minText(v) : 'No listening', label);
  };
  const showTip = (i) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || i == null) return;
    const key = `${i}:${mode}`;
    if (lastTip.current === key) return;
    lastTip.current = key;
    const [x, y] = geo.centers[i];
    const at = { left: r.left + x, top: r.top + y, width: 0 };
    tipFor(i).onMouseEnter({ currentTarget: { getBoundingClientRect: () => at } });
  };
  const hideTip = () => {
    lastTip.current = '';
    tip().onMouseLeave();
  };
  useEffect(() => {
    lastTip.current = '';
    if (cur != null) showTip(cur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, mode, geo]);
  useEffect(() => hideTip, []); // eslint-disable-line react-hooks/exhaustive-deps

  const local = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const dayAt = (e, bounded) => {
    const [x, y] = local(e);
    const d = Math.hypot(x - geo.c, y - geo.c);
    if (bounded && (d > geo.R + 2 || d < geo.rInner * 0.92)) return null;
    return nearest(geo, x, y);
  };
  const pickAt = (i) => onPickDay?.(`${data.year}-${days[i].d}`, itemOf(topOf(data, days[i])));

  const monthShift = (i, dir) => {
    const m = clamp(Number(days[i].d.slice(0, 2)) - 1 + dir, 0, 11);
    const dom = i - monthStarts[months(i)];
    const end = (m < 11 ? monthStarts[m + 1] : N) - 1;
    return Math.min(monthStarts[m] + dom, end);
  };
  const months = (i) => Number(days[i].d.slice(0, 2)) - 1;
  const firstIdx = Math.max(0, days.findIndex((d) => d.d === data.range?.first));
  const onKeyDown = (e) => {
    const at = cur ?? firstIdx;
    const keys = {
      ArrowRight: () => clamp(cur == null ? firstIdx : at + 1, 0, N - 1),
      ArrowLeft: () => clamp(cur == null ? firstIdx : at - 1, 0, N - 1),
      PageDown: () => (e.shiftKey ? clamp(at + 7, 0, N - 1) : monthShift(at, 1)),
      PageUp: () => (e.shiftKey ? clamp(at - 7, 0, N - 1) : monthShift(at, -1)),
      Home: () => 0,
      End: () => N - 1,
    };
    if (keys[e.key]) {
      e.preventDefault();
      onCur(keys[e.key]());
    } else if ((e.key === 'Enter' || e.key === ' ') && cur != null) {
      e.preventDefault();
      pickAt(cur);
    } else if (e.key === 'Escape') hideTip();
  };

  const here = cur != null ? days[cur] : null;
  const hereTop = topOf(data, here);
  const live = here ? `${dayLong(data.year, here.d)}: ${f.one(valueOf(here, mode))} minutes${hereTop ? `, top song ${hereTop.n}${hereTop.a ? ` by ${hereTop.a}` : ''}` : ''}` : '';
  const spin = spinOnHover && hovering && !reduced;
  const R = geo.R;

  return (
    <div ref={outerRef} className="w-full">
      <div ref={boxRef} className="relative mx-auto select-none" style={{ width: S, height: S }}>
        <canvas ref={canvasRef} role="img" aria-label={summary} style={{ width: S, height: S, display: 'block' }} />

        {/* center label: album art with the year, spindle hole */}
        <div aria-hidden="true" className="pointer-events-none absolute" style={{ left: geo.c - geo.rLabel, top: geo.c - geo.rLabel, width: geo.rLabel * 2, height: geo.rLabel * 2 }}>
          <div className="relative h-full w-full overflow-hidden rounded-full ring-2 ring-black" style={spin ? { animation: 'vinyl-spin 8s linear infinite' } : undefined}>
            {data.album ? (
              <Art kind="albums" item={{ k: data.album.k, name: data.album.n, artist: data.album.a }} round priority className="h-full w-full" />
            ) : (
              <GradientArt seed={String(data.year)} label={String(data.year)} round className="h-full w-full" />
            )}
            <span className="absolute inset-0 rounded-full bg-black/20" />
          </div>
          <span className="absolute bottom-[16%] left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-2 py-0.5 font-display text-sm font-extrabold tabular-nums text-white">{data.year}</span>
          <span className="absolute top-1/2 left-1/2 h-[7%] w-[7%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#191919] ring-1 ring-white/30" />
        </div>

        {/* keyboard + pointer surface over the record */}
        <div
          tabIndex={0}
          role="application"
          aria-roledescription="record"
          aria-label={`Your ${data.year} on vinyl, one day per stretch of groove. Left and right arrows move a day, Page Up and Page Down a month, Home and End the ends of the year, Enter opens the day's top song.`}
          className="absolute rounded-full outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-strong"
          style={{ left: geo.c - R, top: geo.c - R, width: R * 2, height: R * 2, touchAction: 'pan-y', cursor: 'crosshair' }}
          onKeyDown={onKeyDown}
          onFocus={() => {
            setFocused(true);
            lastTip.current = '';
            if (cur != null) showTip(cur);
          }}
          onBlur={() => {
            setFocused(false);
            armed.current = null;
            hideTip();
          }}
          onPointerEnter={(e) => e.pointerType !== 'touch' && setHovering(true)}
          onPointerMove={(e) => {
            if (e.pointerType === 'touch') return;
            const i = dayAt(e, true);
            if (i != null && i !== cur) onCur(i);
          }}
          onPointerLeave={(e) => {
            setHovering(false);
            if (e.pointerType !== 'touch') hideTip();
          }}
          onClick={(e) => {
            const i = dayAt(e, true);
            if (i == null) return;
            const touch = e.nativeEvent.pointerType === 'touch' || e.nativeEvent.sourceCapabilities?.firesTouchEvents;
            if (touch && armed.current !== i) {
              // first tap: needle + tooltip, second tap on the same day opens it
              armed.current = i;
              lastTip.current = '';
              onCur(i);
              showTip(i);
              return;
            }
            armed.current = null;
            if (i !== cur) onCur(i);
            pickAt(i);
          }}
        />

        {/* tonearm */}
        <svg aria-hidden="true" width={S} height={S} viewBox={`0 0 ${S} ${S}`} className="pointer-events-none absolute inset-0 overflow-visible">
          <line ref={counterRef} x1={geo.pivot[0]} y1={geo.pivot[1]} x2={geo.pivot[0] + 16} y2={geo.pivot[1] - 4} stroke="#6b6b6b" strokeWidth="9" strokeLinecap="round" />
          <line ref={shadowRef} x1={geo.pivot[0]} y1={geo.pivot[1]} x2={geo.park[0]} y2={geo.park[1]} stroke="#000" strokeOpacity="0.45" strokeWidth="6" strokeLinecap="round" transform="translate(2 3)" />
          <line ref={armRef} x1={geo.pivot[0]} y1={geo.pivot[1]} x2={geo.park[0]} y2={geo.park[1]} stroke="#cfcfcf" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx={geo.pivot[0]} cy={geo.pivot[1]} r="11" fill="#2b2b2b" stroke="#8a8a8a" strokeWidth="1.5" />
          <circle cx={geo.pivot[0]} cy={geo.pivot[1]} r="4" fill="#bdbdbd" />
          <g ref={headRef}>
            <rect x="-13" y="-4.5" width="15" height="9" rx="2" fill="#d9d9d9" stroke="#0b0b0b" strokeWidth="1" />
            <circle cx="0" cy="0" r="2.2" fill="#fff" stroke="#0b0b0b" strokeWidth="1" />
          </g>
        </svg>
        {/* draggable arm head */}
        <div
          ref={grabRef}
          aria-hidden="true"
          className="absolute top-0 left-0 h-10 w-10 cursor-grab rounded-full active:cursor-grabbing"
          // While the mouse is over the record, hovering already moves the needle; the head follows the
          // needle under the cursor, so it must not take the pointer (that fired pointerleave and hid the tip).
          style={{ touchAction: 'none', pointerEvents: hovering ? 'none' : 'auto' }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragging.current) return;
            const [x, y] = local(e);
            const i = nearest(geo, x, y);
            if (i !== cur) onCur(i);
          }}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onLostPointerCapture={() => {
            dragging.current = false;
          }}
        />
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {focused ? live : ''}
      </p>
    </div>
  );
}

function Fact({ title, children, onClick }) {
  const body = (
    <>
      <span className="block text-xs font-semibold tracking-wider text-muted uppercase">{title}</span>
      {children}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="block w-full rounded-lg text-left hover:bg-strong/[0.05] focus-visible:outline-3 focus-visible:outline-strong">
      {body}
    </button>
  ) : (
    <div>{body}</div>
  );
}

function Insights({ data, goTo }) {
  const st = data.stats;
  const idx = (d) => data.days.findIndex((x) => x.d === d);
  const y = data.year;
  return (
    <>
      <Fact title="Busiest day" onClick={() => goTo(idx(st.busiest.d))}>
        <span className="mt-1 block font-display text-3xl font-extrabold text-fg">{shortMD(y, st.busiest.d)}</span>
        <span className="block text-pretty">{f.duration(st.busiest.m)} of listening. Marked on the record.</span>
      </Fact>
      {st.longestStreak && (
        <Fact title="Longest streak" onClick={() => goTo(idx(st.longestStreak.from))}>
          <span className="mt-1 block font-display text-3xl font-extrabold text-fg">{f.plural(st.longestStreak.days, 'day')}</span>
          <span className="block">
            {shortMD(y, st.longestStreak.from)} to {shortMD(y, st.longestStreak.to)}
          </span>
        </Fact>
      )}
      {st.longestSilence && (
        <Fact title="Longest silence" onClick={() => goTo(idx(st.longestSilence.from))}>
          <span className="mt-1 block font-display text-3xl font-extrabold text-fg">{f.plural(st.longestSilence.days, 'day')}</span>
          <span className="block">
            {shortMD(y, st.longestSilence.from)} to {shortMD(y, st.longestSilence.to)}
          </span>
        </Fact>
      )}
      <Fact title="First play" onClick={() => goTo(idx(st.firstPlay))}>
        <span className="mt-1 block font-display text-3xl font-extrabold text-fg">{shortMD(y, st.firstPlay)}</span>
        <span className="block">The first day of your {y} data.</span>
      </Fact>
    </>
  );
}

function Legend() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <svg viewBox="-50 -50 100 100" width="96" height="96" aria-hidden="true" className="shrink-0">
        <circle r="46" fill="#050505" stroke="#303030" />
        <path d="M0 -40 A40 40 0 1 1 -40 0" fill="none" stroke={DARK.seq[3]} strokeWidth="6" />
        <path d="M-36 0 A36 36 0 0 1 0 -31" fill="none" stroke={DARK.seq[1]} strokeWidth="2.5" />
        <path d="M0 -26 A26 26 0 0 1 22 -14" fill="none" stroke="#3a3a3a" strokeWidth="1.2" strokeDasharray="1.2 3" />
        <circle r="12" fill="#444" />
      </svg>
      <ul className="list-disc space-y-1 pl-5">
        <li>The groove starts at 12 o'clock on the rim on Jan 1 and spirals in to the label on Dec 31. Each day is one stretch of it.</li>
        <li>Thicker and brighter means more minutes that day. A thin dark line is a day with no listening.</li>
        <li>Dotted groove is a day with no data, before your first play or after your last.</li>
        <li>The ring marks your busiest day. Each ring of groove is a month, January at the rim to December by the label; the names down the 12 o'clock line mark where each month starts.</li>
        <li>Drag the arm, or hover the record, to move the needle. Click or tap twice to open the day's top song.</li>
        <li>Keyboard: arrows move a day, Page Up and Page Down a month (with Shift, a week), Home and End jump to the ends, Enter opens.</li>
      </ul>
    </div>
  );
}

/** Rows for the table view: one per month. */
function monthRows(data, mode) {
  return MONTHS3.map((name, m) => {
    const ds = data.days.filter((d) => Number(d.d.slice(0, 2)) === m + 1);
    const vals = ds.map((d) => valueOf(d, mode));
    let b = -1;
    vals.forEach((v, i) => {
      if (v > 0 && (b < 0 || v > vals[b])) b = i;
    });
    return {
      month: name,
      minutes: f.int(vals.reduce((n, v) => n + v, 0)),
      active: vals.filter((v) => v > 0).length,
      busiest: b >= 0 ? `${shortMD(data.year, ds[b].d)} (${f.int(vals[b])} min)` : '-',
    };
  });
}

/**
 * The framed year record (headline, Music/Podcasts/Both, insights, legend, table).
 * @param {{ data: any, kind?: string, onPickDay?: (iso: string, item: any) => void } & Omit<Parameters<typeof VinylChart>[0], 'data' | 'mode' | 'cur' | 'onCur' | 'summary'>} p
 */
export function VinylYear({ data, kind, onPickDay, ...chart }) {
  const [mode, setMode] = useState(MODES[kind] ?? 'music');
  const [cur, setCur] = useState(null);
  useEffect(() => {
    if (MODES[kind]) setMode(MODES[kind]);
  }, [kind]);
  useEffect(() => setCur(null), [data]);
  const hasPod = useMemo(() => data?.days?.some((d) => d.p > 0), [data]);
  if (!data?.days?.length) return <Empty>No record for this period.</Empty>;
  const m = !hasPod && mode !== 'music' ? 'music' : mode;
  const head = data.headline?.text ?? `Your ${data.year} on vinyl`;
  const summary = `Your ${data.year} as a vinyl record, one day per stretch of groove, one ring per month, January at the rim to December at the label. ${head}.`;
  return (
    <VizFrame
      id="vinyl-record"
      height="42rem"
      headline={head}
      sub="Every day is a stretch of groove and every ring is a month, from the rim on Jan 1 to the label on Dec 31. Hover the record or drag the arm."
      controls={hasPod ? <Segmented label="Show" options={[['music', 'Music'], ['podcasts', 'Podcasts'], ['both', 'Both']]} value={m} onChange={setMode} /> : null}
      insight={<Insights data={data} goTo={(i) => i >= 0 && setCur(i)} />}
      legend={<Legend />}
      table={{
        caption: `${data.year} listening minutes by month`,
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'minutes', label: 'Minutes', align: 'right' },
          { key: 'active', label: 'Active days', align: 'right' },
          { key: 'busiest', label: 'Busiest day', align: 'right' },
        ],
        rows: monthRows(data, m),
      }}
    >
      <VinylChart data={data} mode={m} cur={cur} onCur={setCur} onPickDay={onPickDay} summary={summary} {...chart} />
    </VizFrame>
  );
}

/**
 * Shelf layout math. Sleeve side s from the container width W; step = distance between neighbouring sleeve left edges.
 * Fit: step = (W - s - 2*shift) / (n - 1), capped at 0.7 s (about 30% overlap) so a short shelf does not spread out.
 * If the fit step would drop under the minimum visible slice (0.2 s) the slice is kept and the shelf scrolls sideways.
 */
export function shelfLayout(W, n) {
  const s = clamp(Math.round(W * (W < 520 ? 0.34 : 0.2)), 96, 168);
  const shift = Math.round(s * 0.2); // neighbours of the active sleeve slide apart by this much
  const minStep = s * 0.2;
  const maxStep = s * 0.7;
  const out = Math.round(s * 0.22); // room for the active disc sliding out to the right of the last sleeve
  const fit = n > 1 ? (W - s - 2 * shift - out) / (n - 1) : maxStep;
  const step = clamp(fit, minStep, maxStep);
  const width = Math.round(s + 2 * shift + out + step * Math.max(0, n - 1));
  return { s, shift, step, out, width, scroll: width > W + 1 };
}

/** Fixed height of the hover label and the gap between it and the sleeves. The shelf wall reserves both. */
export const LABEL_H = 64;
export const LABEL_GAP = 10;

/**
 * Which sleeve is under pointer x (relative to the track's left edge). Uses the UNSHIFTED layout: sleeve i spans
 * [shift + i*step, shift + i*step + s] and later sleeves are on top, so the answer is the last sleeve whose left
 * edge is at or before x. Null outside the track.
 */
export function shelfIndexAt(x, lay, n) {
  if (!(n > 0) || x < lay.shift || x > lay.shift + (n - 1) * lay.step + lay.s) return null;
  return clamp(Math.floor((x - lay.shift) / lay.step), 0, n - 1);
}

/** Hover label: x of its centre, clamped so a label of width w stays inside a shelf of the given width. */
export function labelX(center, w, total, pad = 4) {
  const half = w / 2 + pad;
  return clamp(center, half, Math.max(half, total - half));
}

/** Deterministic lean (about 2 to 4 degrees) from the year, alternating side. */
export const leanFor = (year, i) => (i % 2 ? 1 : -1) * (2 + ((Math.abs(year) * 37) % 21) / 10);

/** One record on the shelf: a standing sleeve with the disc peeking out of its top edge. */
function Sleeve({ entry, i, n, lay, act, tabIndex, onOpen, onKeyDown, innerRef, spinOnHover, onAct }) {
  const album = entry.album;
  const active = act === i;
  const art = album ? <Art kind="albums" item={{ k: album.k, name: album.n, artist: album.a }} className="h-full w-full" /> : <GradientArt seed={String(entry.year)} label={String(entry.year)} className="h-full w-full" />;
  const { s, shift, step } = lay;
  const side = Math.sign(i - (n - 1) / 2);
  const dx = act == null ? 0 : i < act ? -shift : i > act ? shift : 0;
  const x = shift + i * step + dx;
  const tf = active ? 'translateY(-4%) scale(1.03) rotate(0deg) rotateY(0deg)' : `rotate(${leanFor(entry.year, i)}deg) rotateY(${side * 6}deg)`;
  return (
    <li className="shelf-item absolute bottom-0" style={{ left: x, width: s, height: s, zIndex: active ? n + 2 : i, transform: tf, transformOrigin: '50% 100%' }}>
      <button
        ref={innerRef}
        type="button"
        tabIndex={tabIndex}
        onClick={onOpen}
        onKeyDown={onKeyDown}
        onFocus={() => onAct(i)}
        onBlur={() => onAct(null, i)}
        aria-label={`${entry.year} record, ${f.int(entry.totalMin / 60)} hours. ${entry.headline.text}. Pull it out.`}
        className="group relative block h-full w-full cursor-pointer rounded-sm text-left outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-strong"
      >
        <span
          aria-hidden="true"
          className="shelf-disc absolute rounded-full bg-[#050505] ring-1 ring-white/15"
          style={{ left: '4%', width: '92%', aspectRatio: '1', top: 0, transform: active ? 'translate(40%, -17%)' : 'translate(0, -17%)' }}
        >
          <span className={`absolute inset-0 block rounded-full ${active && spinOnHover ? 'shelf-spin' : ''}`} style={{ background: 'repeating-radial-gradient(circle at center, #0a0a0a 0 2px, #151515 2px 3px)' }}>
            <span className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 30deg, transparent 0 8%, rgba(255,255,255,.12) 12%, transparent 18% 55%, rgba(255,255,255,.08) 60%, transparent 66%)' }} />
            <span className="absolute top-1/2 left-1/2 h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full ring-2 ring-black">
              <GradientArt seed={album ? `${album.k}` : String(entry.year)} label={String(entry.year)} round className="h-full w-full" />
            </span>
          </span>
        </span>
        <span aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-sm bg-surface shadow-[0_6px_14px_rgba(0,0,0,.55)] ring-1 ring-strong/10">
          {art}
          <span className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/45 to-transparent" />
          <span className="absolute bottom-1.5 left-1.5 rounded-[3px] bg-[#efefef] px-1 py-px font-display text-[11px] leading-none font-extrabold text-[#0b0b0b] tabular-nums shadow-sm shadow-black/40">{entry.year}</span>
        </span>
      </button>
    </li>
  );
}

function PulledYear({ year, onClose, onPickDay, ...chart }) {
  const { loading, data } = useViz(`vinyl-${year}`);
  const closeRef = useRef(null);
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-display text-2xl font-extrabold text-fg tabular-nums">{year}</h3>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="rounded-full border border-strong/15 px-3.5 py-1.5 text-sm font-semibold text-fg hover:bg-strong/10 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-strong"
        >
          Back to the shelf <span aria-hidden="true">✕</span>
          <span className="sr-only"> (Escape)</span>
        </button>
      </div>
      {loading ? <p className="text-sm text-muted">Loading the record...</p> : !data ? <Empty>This record needs its data file. Run npm run build:data to create it.</Empty> : <VinylYear data={data} onPickDay={onPickDay} {...chart} />}
    </div>
  );
}

/**
 * All time: a shelf of year records. Pull one out (click or Enter) to see the full record; Esc or the button puts it back.
 * @param {{ data: any, onPickDay?: (iso: string, item: any) => void, spinOnHover?: boolean } & Record<string, any>} p
 */
export function VinylShelf({ data, onPickDay, spinOnHover = true, ...chart }) {
  const [open, setOpen] = useState(null);
  const [rove, setRove] = useState(0);
  const [act, setAct] = useState(null); // hovered / focused / tapped sleeve index
  const [wrapRef, W] = useWidth();
  const btns = useRef([]);
  const back = useRef(null);
  const ptype = useRef('mouse'); // pointer type of the last pointerdown on the track
  const track = useRef(null);
  const shelf = data?.shelf ?? [];
  useEffect(() => {
    if (open == null) return undefined;
    const on = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  function close() {
    back.current = open;
    setOpen(null);
    const i = shelf.findIndex((s) => s.year === back.current);
    setTimeout(() => btns.current[i]?.focus({ preventScroll: true }), 0);
  }
  if (!shelf.length) return <Empty>No records on the shelf yet.</Empty>;
  if (open != null) return <PulledYear year={open} onClose={close} onPickDay={onPickDay} spinOnHover={spinOnHover} {...chart} />;

  const n = shelf.length;
  const lay = shelfLayout(W, n);
  const move = (i) => {
    const j = clamp(i, 0, n - 1);
    setRove(j);
    btns.current[j]?.focus();
  };
  const keyFor = (i) => (e) => {
    const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
    if (k != null) {
      e.preventDefault();
      move(k);
    }
  };
  const onAct = (i, from) => setAct((cur) => (i != null ? i : cur === from ? null : cur));
  const total = shelf.reduce((t, s) => t + s.totalMin, 0);
  const active = act != null ? shelf[act] : null;
  const labW = Math.min(256, Math.max(120, lay.width - 8));
  const labC = lay.shift + (act ?? 0) * lay.step + lay.s / 2; // sleeve centre
  const labX = labelX(labC, labW, lay.width);
  const caretX = clamp(labC - (labX - labW / 2), 14, labW - 14);
  const scrolls = lay.width > W + 1;
  const trackH = Math.round(lay.s * 1.2); // sleeve + the disc peeking above it
  const idxAt = (e) => {
    const r = track.current?.getBoundingClientRect();
    return r ? shelfIndexAt(e.clientX - r.left, lay, n) : null;
  };
  return (
    <div>
      <p className="font-display text-3xl font-extrabold text-balance text-fg @3xl:text-4xl">
        {f.plural(n, 'record')}, {f.int(total / 60)} hours
      </p>
      <p className="mt-1 text-sm text-pretty text-muted">One record per year, with its top album on the sleeve. Hover to peek, click or press Enter to pull one out.</p>
      <div ref={wrapRef} className={`shelf-wall mt-4 rounded-lg ${scrolls ? 'overflow-x-auto overflow-y-hidden' : 'overflow-visible'}`} style={{ overscrollBehaviorX: 'contain', paddingTop: LABEL_H + LABEL_GAP + 6 }}>
        <div className="relative mx-auto" style={{ width: lay.width, perspective: 900, perspectiveOrigin: '50% 60%' }}>
          <ul
            ref={track}
            className="relative z-10 -mb-2"
            style={{ height: trackH }}
            aria-label="Your records, oldest first. Left and right arrows move along the shelf."
            onPointerDown={(e) => {
              ptype.current = e.pointerType;
            }}
            onPointerMove={(e) => {
              if (e.pointerType === 'touch') return;
              setAct(idxAt(e));
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') setAct(null);
            }}
            onClick={(e) => {
              if (e.detail === 0) return; // keyboard activation is handled by the focused button
              const i = idxAt(e);
              if (i == null) return;
              setRove(i);
              if (ptype.current === 'touch' && act !== i) {
                setAct(i); // first tap raises it, a second tap on the same one opens it
                return;
              }
              setOpen(shelf[i].year);
            }}
          >
            {shelf.map((e, i) => (
              <Sleeve
                key={e.year}
                entry={e}
                i={i}
                n={n}
                lay={lay}
                act={act}
                tabIndex={rove === i ? 0 : -1}
                spinOnHover={spinOnHover}
                innerRef={(el) => {
                  btns.current[i] = el;
                }}
                onAct={onAct}
                onOpen={(ev) => {
                  if (ev.detail !== 0) return; // pointer clicks are handled on the track
                  setRove(i);
                  setOpen(e.year);
                }}
                onKeyDown={keyFor(i)}
              />
            ))}
          </ul>
          {active && (
            <div aria-hidden="true" className="pointer-events-none absolute z-50" style={{ left: labX - labW / 2, width: labW, height: LABEL_H, top: -(LABEL_H + LABEL_GAP) }}>
              <div className="shelf-label relative h-full overflow-hidden rounded-lg border border-strong/10 bg-surface px-3 py-1.5 text-xs leading-snug text-muted shadow-lg shadow-black/50">
                <p className="truncate text-fg tabular-nums">
                  <span className="font-bold">{active.year}</span> · {f.int(active.totalMin / 60)} h
                </p>
                <p className="mt-0.5 line-clamp-2 text-pretty">{active.headline.text}</p>
              </div>
              <span className="absolute -bottom-[5px] size-2.5 rotate-45 border-r border-b border-strong/10 bg-surface" style={{ left: caretX - 5 }} />
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {active ? `${active.year}, ${f.int(active.totalMin / 60)} hours. ${active.headline.text}` : ''}
          </p>
          <div className="shelf-plank relative z-0" aria-hidden="true">
            <div className="shelf-top" />
            <div className="shelf-front" />
          </div>
        </div>
      </div>
      <details className="mt-3 text-sm text-muted">
        <summary className="cursor-pointer select-none hover:text-fg">Show as table</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-strong/10">
          <table className="w-full text-left tabular-nums">
            <caption className="sr-only">Listening per year</caption>
            <thead className="sticky top-0 bg-surface">
              <tr>
                {['Year', 'Hours', 'Active days', 'Top album', 'Headline'].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 font-semibold text-fg">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shelf.map((s) => (
                <tr key={s.year} className="border-t border-strong/5">
                  <td className="px-3 py-1.5">{s.year}</td>
                  <td className="px-3 py-1.5">{f.int(s.totalMin / 60)}</td>
                  <td className="px-3 py-1.5">{s.activeDays}</td>
                  <td className="px-3 py-1.5">{s.album?.n ?? '-'}</td>
                  <td className="px-3 py-1.5">{s.headline.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Per-scope vinyl data: null in `data` when the viz file is missing (run `npm run build:data`). */
export function useVinylData(scopeId) {
  return useViz(`vinyl-${scopeId}`);
}

/**
 * Year data -> the record; all-time data -> the shelf.
 * @param {{ data: any, kind?: 'music'|'podcasts'|'both', onPickDay?: (iso: string, item: any) => void } & Record<string, any>} p
 */
export default function VinylRecord({ data, ...rest }) {
  if (data?.kind === 'all') return <VinylShelf data={data} {...rest} />;
  if (data?.days?.length) return <VinylYear data={data} {...rest} />;
  return <Empty>No vinyl record for this period.</Empty>;
}

/** Habits-tab entry. `onPick(item, 'tracks')` opens the day's top song; swap `onPickDay` here when a Day page exists. */
export function VinylPanel({ scopeId, onPick }) {
  const { loading, data } = useVinylData(scopeId);
  if (loading) return null;
  if (!data) return <Empty>The vinyl record needs its data file. Run npm run build:data to create it.</Empty>;
  return <VinylRecord data={data} onPickDay={(_iso, item) => item && onPick?.(item, 'tracks')} />;
}
