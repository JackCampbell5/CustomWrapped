// Listening clock: for each scope, rings (months of a year, or each year for "all") x 24 hours of minutes,
// split into music and podcasts, with the top song / show per cell and a plain-language headline.
//
// Hour = the local hour of the play's END time (Play.hour). Output file per scope: viz/clock-<scopeId>.json.
//
// Center hour is a minutes-weighted CIRCULAR mean (unit vectors on the 24h circle), not the linear mean
// used by the persona stat (that one measures on a day that starts at 5am). A linear mean over 0-24 would
// put a listener split between 23h and 1h at noon; the circular mean correctly says midnight. It also has
// no arbitrary day boundary, so rings can be compared with a signed circular difference.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NIGHT = new Set([22, 23, 0, 1, 2, 3]);
const MORNING = new Set([5, 6, 7, 8, 9, 10]);
const MIN_SHARE = 0.02; // a ring needs at least 2% of the scope's minutes (per kind)...
const MIN_MINUTES = 60; // ...and at least an hour, to count in the headline and insights
const MIN_SIDE_ALL = 2; // rings needed on each side of a changepoint
const MIN_SIDE_YEAR = 3;
const STEP_ALL = 0.08; // minimum change in band share across a changepoint
const STEP_YEAR = 0.12;
const TREND_R2 = 0.6;
const TREND_PREFER_R2 = 0.75;
const TREND_RISE = 0.08;
const SHIFT_HOURS = 1.5;
const TAU = Math.PI * 2;
const EPS = 1e-9;

const r1 = (n) => Math.round(n * 10) / 10;

/** Center hour (0-24, 1 decimal) from accumulated sin / cos / weight, or null when empty or the vectors cancel. */
function centerOf(s, c, w, exact = false) {
  if (!w || Math.hypot(s, c) / w < EPS) return null;
  const raw = ((Math.atan2(s, c) / TAU) * 24 + 24) % 24;
  if (exact) return raw;
  const x = r1(raw);
  return x >= 24 ? 0 : x;
}

/** Weighted circular mean of [hour, weight] samples. 23h + 1h gives 0h, not 12h. `exact` skips the 1-decimal rounding. */
export function circularMeanHour(samples, exact = false) {
  let s = 0;
  let c = 0;
  let w = 0;
  for (const [hour, weight] of samples) {
    const a = (hour / 24) * TAU;
    s += Math.sin(a) * weight;
    c += Math.cos(a) * weight;
    w += weight;
  }
  return centerOf(s, c, w, exact);
}

/** Signed circular difference b - a in hours, in (-12, 12]. Positive = later. */
export function circularDiff(a, b) {
  let d = (((b - a) % 24) + 24) % 24;
  if (d > 12) d -= 24;
  return d;
}

const hourText = (h) => (h === 0 ? '12am' : h < 12 ? `${h}am` : h === 12 ? '12pm' : `${h - 12}pm`);
const hoursText = (n) => `${n} ${n === 1 ? 'hour' : 'hours'}`;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const sumRow = (row) => row.reduce((n, v) => n + v, 0);

function eligibleRings(grid, totalMin) {
  const out = [];
  grid.forEach((row, i) => {
    const m = sumRow(row);
    if (m >= MIN_MINUTES && m >= MIN_SHARE * totalMin) out.push(i);
  });
  return out;
}

const BANDS = [
  { set: NIGHT, became: 'You became a night listener in', gone: 'Your late nights faded after', minAfter: 0.12, minBefore: 0.15 },
  { set: MORNING, became: 'You became a morning listener in', gone: 'Your mornings went quiet after', minAfter: 0.12, minBefore: 0.15 },
];

/**
 * Headline, evaluated over eligible rings only (so single noisy months or tiny years never count).
 * 1. step: best changepoint of the night / morning share (minutes-weighted before/after means).
 * 2. trend (all scope): a steady linear climb of that share, preferred over a step when r2 >= 0.75.
 * 3. shift: best changepoint of the circular center hour.
 * 4. peak: the overall peak hour.
 */
function headlineFor(grid, hourTotals, centers, labels, totalMin, isAll) {
  if (!totalMin) return { text: null, ringIdx: null, rule: null };
  const el = eligibleRings(grid, totalMin);
  const ringMin = grid.map(sumRow);
  const bandMin = (i, set) => grid[i].reduce((n, v, h) => n + (set.has(h) ? v : 0), 0);
  const wmean = (idxs, set) => idxs.reduce((n, i) => n + bandMin(i, set), 0) / idxs.reduce((n, i) => n + ringMin[i], 0);
  const minSide = isAll ? MIN_SIDE_ALL : MIN_SIDE_YEAR;

  // 1. step change
  let step = null;
  for (const b of BANDS) {
    for (let p = minSide; p <= el.length - minSide; p++) {
      const before = wmean(el.slice(0, p), b.set);
      const after = wmean(el.slice(p), b.set);
      const d = after - before;
      // robustness: the medians must move the same way by at least half the threshold, so one odd ring can't create a step
      const dm = median(el.slice(p).map((i) => bandMin(i, b.set) / ringMin[i])) - median(el.slice(0, p).map((i) => bandMin(i, b.set) / ringMin[i]));
      if (Math.sign(dm) !== Math.sign(d) || Math.abs(dm) < (isAll ? STEP_ALL : STEP_YEAR) / 2 - EPS) continue;
      if (!step || Math.abs(d) >= Math.abs(step.d) - EPS) step = { b, p, d, before, after };
    }
  }
  const T = isAll ? STEP_ALL : STEP_YEAR;
  let stepHead = null;
  if (step && Math.abs(step.d) >= T - EPS) {
    const { b, p, d, before, after } = step;
    if (d > 0 && after >= b.minAfter - EPS) stepHead = { text: `${b.became} ${labels[el[p]]}`, ringIdx: el[p], rule: 'step' };
    else if (d < 0 && before >= b.minBefore - EPS) stepHead = { text: `${b.gone} ${labels[el[p - 1]]}`, ringIdx: el[p - 1], rule: 'step' };
  }

  // 2. trend (all scope): least-squares line through the per-ring share over ring index
  let trend = null;
  if (isAll && el.length >= 4) {
    for (const b of [
      { set: NIGHT, text: (now, was, label) => `Your nights got later every year: ${now}% after 10pm now, up from ${was}% in ${label}` },
      { set: MORNING, text: (now, was, label) => `Your mornings grew every year: ${now}% before 11am now, up from ${was}% in ${label}` },
    ]) {
      const xs = el;
      const ys = el.map((i) => bandMin(i, b.set) / ringMin[i]);
      const n = xs.length;
      const mx = sumRow(xs) / n;
      const my = sumRow(ys) / n;
      const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
      const syy = ys.reduce((a, y) => a + (y - my) ** 2, 0);
      const sxy = xs.reduce((a, x, j) => a + (x - mx) * (ys[j] - my), 0);
      if (!sxx || !syy) continue;
      const r2 = (sxy * sxy) / (sxx * syy);
      const rise = (sxy / sxx) * (xs[n - 1] - xs[0]);
      if (r2 >= TREND_R2 - EPS && rise >= TREND_RISE - EPS && (!trend || rise > trend.rise)) {
        trend = { rise, r2, ringIdx: el[n - 1], text: b.text(Math.round(ys[n - 1] * 100), Math.round(ys[0] * 100), labels[el[0]]) };
      }
    }
  }
  if (trend && (!stepHead || trend.r2 >= TREND_PREFER_R2 - EPS)) return { text: trend.text, ringIdx: trend.ringIdx, rule: 'trend' };
  if (stepHead) return stepHead;

  // 3. center-hour step (circular means of each side, weighted by ring minutes)
  let shift = null;
  const cs = el.filter((i) => centers[i] != null);
  const sideCenter = (idxs) => circularMeanHour(idxs.map((i) => [centers[i], ringMin[i]]));
  const medianCenter = (idxs) => {
    const base = sideCenter(idxs);
    return (((base ?? 0) + median(idxs.map((i) => circularDiff(base ?? 0, centers[i])))) % 24 + 24) % 24;
  };
  for (let p = minSide; p <= cs.length - minSide; p++) {
    const a = sideCenter(cs.slice(0, p));
    const b = sideCenter(cs.slice(p));
    if (a == null || b == null) continue;
    const d = circularDiff(a, b);
    const dm = circularDiff(medianCenter(cs.slice(0, p)), medianCenter(cs.slice(p)));
    if (Math.sign(dm) !== Math.sign(d) || Math.abs(dm) < SHIFT_HOURS / 2 - EPS) continue;
    if (Math.abs(d) >= SHIFT_HOURS - EPS && (!shift || Math.abs(d) >= Math.abs(shift.d) - EPS)) shift = { d, idx: cs[p] };
  }
  if (shift) {
    return { text: `Your listening moved ${hoursText(r1(Math.abs(shift.d)))} ${shift.d > 0 ? 'later' : 'earlier'} in ${labels[shift.idx]}`, ringIdx: shift.idx, rule: 'shift' };
  }

  // 4. fallback
  return { text: `Your hour is ${hourText(hourTotals.indexOf(Math.max(...hourTotals)))}`, ringIdx: null, rule: 'peak' };
}

function insightsFor(grid, hourTotals, centers, labels, totalMin) {
  if (!totalMin) return { peak: null, latest: null, quiet: null };
  const peak = hourTotals.indexOf(Math.max(...hourTotals));
  const eligible = eligibleRings(grid, totalMin).filter((i) => centers[i] != null);
  // "Latest" ranks on a day that starts at 5am, so 1am is later than 11pm.
  const late = (i) => (centers[i] - 5 + 24) % 24;
  let latest = null;
  if (eligible.length >= 2) {
    const i = eligible.reduce((b, k) => (late(k) >= late(b) ? k : b));
    latest = { ringIdx: i, label: labels[i], hour: centers[i] };
  }
  const never = hourTotals.every((v) => v > 0);
  let quiet = { hour: null, never };
  if (!never) {
    let q = 7;
    for (let h = 7; h <= 21; h++) if (hourTotals[h] < hourTotals[q]) q = h;
    quiet = { hour: q, never: false };
  }
  return { peak: { hour: peak, share: r1((hourTotals[peak] / totalMin) * 100) }, latest, quiet };
}

/**
 * @param {{ id: string, year?: number }} scope
 * @param {import('../adapters.js').Play[]} plays  plays in scope
 * @returns {any | null}
 */
export function buildClock(scope, plays) {
  if (!plays.length) return null;
  const isAll = scope.id === 'all';
  let rings;
  if (isAll) {
    const years = [...new Set(plays.map((p) => p.year))].sort((a, b) => a - b);
    rings = years.map((y) => ({ id: String(y), label: String(y) }));
  } else {
    rings = MONTHS.map((m, i) => ({ id: `${scope.id}-${String(i + 1).padStart(2, '0')}`, label: m }));
  }
  const yearIdx = isAll ? new Map(rings.map((r, i) => [r.id, i])) : null;
  const N = rings.length;
  const mk = () => ({
    ms: Array.from({ length: N }, () => new Array(24).fill(0)),
    vec: Array.from({ length: N }, () => [0, 0, 0]),
    cells: Array.from({ length: N }, () => new Map()),
  });
  const kinds = { music: mk(), podcast: mk() };
  const items = [];
  const itemIdx = new Map();
  const refOf = (p, kind) => {
    const key = `${kind}|${kind === 'tracks' ? p.trackKey : p.artistKey}`;
    let i = itemIdx.get(key);
    if (i == null) {
      i = items.length;
      itemIdx.set(key, i);
      items.push(kind === 'tracks' ? { k: p.trackKey, n: p.track, ...(p.artist ? { a: p.artist } : {}), kind } : { k: p.artistKey, n: p.show, kind });
    }
    return i;
  };

  for (const p of plays) {
    const ri = isAll ? yearIdx.get(String(p.year)) : p.month - 1;
    if (ri == null || ri < 0 || ri >= N) continue;
    const episode = p.kind === 'episode';
    const g = episode ? kinds.podcast : kinds.music;
    g.ms[ri][p.hour] += p.msPlayed;
    const a = ((p.hour + (p.minute || 0) / 60) / 24) * TAU;
    const v = g.vec[ri];
    v[0] += Math.sin(a) * p.msPlayed;
    v[1] += Math.cos(a) * p.msPlayed;
    v[2] += p.msPlayed;
    // Hidden songs (data/hidden.local.json) add their minutes but never win a cell.
    if (episode ? p.show : !p.unknown && !p.hidden && p.track) {
      const cell = g.cells[ri];
      let m = cell.get(p.hour);
      if (!m) cell.set(p.hour, (m = new Map()));
      const ref = refOf(p, episode ? 'shows' : 'tracks');
      m.set(ref, (m.get(ref) ?? 0) + p.msPlayed);
    }
  }

  // Only cell winners are kept: compact `items` to the referenced ones and renumber.
  const used = [];
  const remap = new Map();
  const renum = (i) => {
    if (i < 0) return -1;
    if (!remap.has(i)) {
      remap.set(i, used.length);
      used.push(items[i]);
    }
    return remap.get(i);
  };

  const labels = rings.map((r) => r.label);
  const out = { kind: isAll ? 'all' : 'year', rings, music: null, podcast: null, top: {}, items, center: { overall: {} }, insights: {}, headline: {} };
  for (const name of ['music', 'podcast']) {
    const g = kinds[name];
    const grid = g.ms.map((row) => row.map((ms) => r1(ms / 60000)));
    out[name] = grid;
    out.top[name] = g.cells.map((cell) =>
      Array.from({ length: 24 }, (_, h) => {
        let bi = -1;
        let bv = -1;
        for (const [k, v] of cell.get(h) ?? []) if (v > bv) [bi, bv] = [k, v];
        return renum(bi);
      }),
    );
    const centers = g.vec.map(([s, c, w]) => centerOf(s, c, w));
    out.center[name] = centers;
    const tot = g.vec.reduce((t, [s, c, w]) => [t[0] + s, t[1] + c, t[2] + w], [0, 0, 0]);
    out.center.overall[name] = centerOf(...tot);
    const hourTotals = Array.from({ length: 24 }, (_, h) => grid.reduce((n, row) => n + row[h], 0));
    const totalMin = sumRow(hourTotals);
    out.headline[name] = headlineFor(grid, hourTotals, centers, labels, totalMin, isAll);
    out.insights[name] = insightsFor(grid, hourTotals, centers, labels, totalMin);
  }
  out.items = used;
  return out;
}

export default {
  id: 'clock',
  perScope: true,
  build({ scope, plays }) {
    return buildClock(scope, plays);
  },
};
