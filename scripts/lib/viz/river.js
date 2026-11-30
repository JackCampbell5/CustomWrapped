// Artist river: a streamgraph of the top 25 artists' minutes per bin (music only).
//
// Bins: All time = calendar months from the first to the last month with listening ('YYYY-MM').
// A year = 7-day weeks counted from Jan 1 (bin = floor((dayOfYear - 1) / 7), up to 53 bins, from week 0 through
// the last week with listening; label = the week's start date 'YYYY-MM-DD', so Dec 31 lands in the last week).
// Output file per scope: viz/river-<scopeId>.json.
//
// An "active" bin is >= max(10 min, 5% of that artist's peak bin). Eras are runs of active bins merged across
// gaps shorter than G quiet bins (all: 3 months, year: 3 weeks); a one-bin era is dropped unless that bin holds
// at least 25% of the artist's total. firstBin / lastBin are the first and last bin with any minutes at all.

const TOP_N = 25;
const MIN_ACTIVE = 10;
const ACTIVE_SHARE = 0.05;
const GAP_ALL = 3;
const GAP_YEAR = 3;
const SINGLE_KEEP = 0.25;
const NEVER_SHARE = 0.85;
const NEVER_MIN_BINS = 6;
const COMEBACK_ERAS = 4;
const SPIKE_MULT = 8;
const DAY = 86400000;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const r1 = (n) => Math.round(n * 10) / 10;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

const utc = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
/** 0-based week of the year for 'YYYY-MM-DD' (7-day weeks from Jan 1). */
export function weekIndex(date) {
  const y = +date.slice(0, 4);
  return Math.floor((utc(date) - Date.UTC(y, 0, 1)) / DAY / 7);
}
/** Start date 'YYYY-MM-DD' of week `bin` in `year`. */
export function weekStart(year, bin) {
  return new Date(Date.UTC(year, 0, 1) + bin * 7 * DAY).toISOString().slice(0, 10);
}
/** Week bin used for years: 52 bins, the last one also takes Dec 30 / 31 (and Dec 29 in leap years). */
const weekOf = (date) => Math.min(51, weekIndex(date));
const monthIdx = (ym) => +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1;
const monthLabel = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

const activeThreshold = (values) => Math.max(MIN_ACTIVE, ACTIVE_SHARE * Math.max(0, ...values));

/** Eras for one artist's per-bin values: [[startBin, endBin]]. */
export function erasOf(values, gap) {
  const total = values.reduce((n, v) => n + v, 0);
  const thr = activeThreshold(values);
  const runs = [];
  values.forEach((v, i) => {
    if (v < thr - 1e-9) return;
    const last = runs[runs.length - 1];
    if (last && i - last[1] - 1 < gap) last[1] = i; // fewer than `gap` quiet bins between: same era
    else runs.push([i, i]);
  });
  return runs.filter(([a, b]) => a !== b || values[a] >= SINGLE_KEEP * total - 1e-9);
}

const activeBins = (values) => {
  const thr = activeThreshold(values);
  return values.map((v, i) => (v >= thr - 1e-9 ? i : -1)).filter((i) => i >= 0);
};

const longFor = (isAll, bins, i) => {
  if (isAll) return `${MONTHS[+bins[i].slice(5, 7) - 1]} ${bins[i].slice(0, 4)}`;
  const d = new Date(`${bins[i]}T12:00:00Z`);
  return `the week of ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
};

function insightsAndHeadline(series, bins, isAll) {
  const N = bins.length;
  const unit = isAll ? 'months' : 'weeks';
  const stats = series.map((s) => {
    const act = activeBins(s.values);
    const med = act.length ? median(act.map((i) => s.values[i])) : 0;
    const raw = med > 0 ? s.peak.min / med : 0;
    return { s, act: act.length, spike: { bin: s.peak.bin, min: s.peak.min, multiple: r1(raw), raw } };
  });
  const byTotal = (a, b) => b.s.total - a.s.total;
  const pickMax = (list, key) => [...list].sort((a, b) => key(b) - key(a) || byTotal(a, b))[0] ?? null;

  const lr = pickMax(stats, (x) => x.act);
  const sp = pickMax(stats, (x) => x.spike.min);
  const er = pickMax(stats.filter((x) => x.s.eras.length >= 2), (x) => x.s.eras.length);
  const insights = {
    longest: lr ? { k: lr.s.k, n: lr.s.n, activeBins: lr.act, bins: N } : null,
    spike: sp ? { k: sp.s.k, n: sp.s.n, bin: sp.spike.bin, label: bins[sp.spike.bin], min: sp.spike.min, multiple: sp.spike.multiple } : null,
    eras: er ? { k: er.s.k, n: er.s.n, eras: er.s.eras.length } : null,
  };

  // First rule that fires wins: spike (>= 8x the artist's median active bin, biggest in minutes), never-left
  // (active in >= 85% of >= 6 bins), comeback (>= 4 eras), fallback.
  let headline = { text: null, k: null, rule: null };
  const never = N >= NEVER_MIN_BINS ? pickMax(stats.filter((x) => x.act >= NEVER_SHARE * N - 1e-9), (x) => x.act) : null;
  const comeback = pickMax(stats.filter((x) => x.s.eras.length >= COMEBACK_ERAS), (x) => x.s.eras.length);
  const spiky = pickMax(stats.filter((x) => x.spike.raw >= SPIKE_MULT - 1e-9), (x) => x.spike.min);
  if (spiky) headline = { text: `${spiky.s.n} took over ${longFor(isAll, bins, spiky.spike.bin)}: ${Math.round(spiky.spike.raw)}× a usual ${isAll ? 'month' : 'week'}`, k: spiky.s.k, rule: 'spike' };
  else if (never) headline = { text: `${never.s.n} never left: ${never.act} of your ${N} ${unit}`, k: never.s.k, rule: 'never-left' };
  else if (comeback) headline = { text: `${comeback.s.n} kept coming back: ${comeback.s.eras.length} separate eras`, k: comeback.s.k, rule: 'comeback' };
  else if (series.length) {
    const sum = series.reduce((n, s) => n + s.total, 0);
    headline = { text: `${series[0].n} led your river with ${Math.round((series[0].total / sum) * 100)}% of these artists' minutes`, k: series[0].k, rule: 'fallback' };
  }
  return { insights, headline };
}

/**
 * @param {{ id: string, year?: number }} scope
 * @param {import('../adapters.js').Play[]} plays  plays in scope
 * @returns {any | null}
 */
export function buildRiver(scope, plays) {
  const music = plays.filter((p) => p.kind === 'track' && !p.unknown && p.artistKey && p.artist && p.msPlayed > 0);
  if (!music.length) return null;
  const isAll = scope.id === 'all';

  let bins;
  let binOf;
  if (isAll) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of music) {
      const m = monthIdx(p.date);
      if (m < lo) lo = m;
      if (m > hi) hi = m;
    }
    bins = Array.from({ length: hi - lo + 1 }, (_, i) => monthLabel(lo + i));
    binOf = (p) => monthIdx(p.date) - lo;
  } else {
    const year = scope.year ?? +scope.id;
    let first = 51;
    let last = 0;
    for (const p of music) {
      const w = weekOf(p.date);
      if (w < first) first = w;
      if (w > last) last = w;
    }
    bins = Array.from({ length: last - first + 1 }, (_, i) => weekStart(year, first + i));
    binOf = (p) => weekOf(p.date) - first;
  }

  const by = new Map();
  for (const p of music) {
    let a = by.get(p.artistKey);
    if (!a) by.set(p.artistKey, (a = { k: p.artistKey, n: p.artist, ms: new Array(bins.length).fill(0), total: 0 }));
    a.ms[binOf(p)] += p.msPlayed;
    a.total += p.msPlayed;
  }
  const gap = isAll ? GAP_ALL : GAP_YEAR;
  const series = [...by.values()]
    .sort((a, b) => b.total - a.total || (a.k < b.k ? -1 : 1))
    .slice(0, TOP_N)
    .map((a) => {
      const values = a.ms.map((ms) => r1(ms / 60000));
      let pk = 0;
      values.forEach((v, i) => {
        if (v > values[pk]) pk = i;
      });
      const nz = values.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
      return {
        k: a.k,
        n: a.n,
        values,
        total: r1(a.total / 60000),
        peak: { bin: pk, min: values[pk] },
        firstBin: nz.length ? nz[0] : 0,
        lastBin: nz.length ? nz[nz.length - 1] : 0,
        eras: erasOf(values, gap),
      };
    });
  const { insights, headline } = insightsAndHeadline(series, bins, isAll);
  return { kind: isAll ? 'all' : 'year', bins, series, insights, headline };
}

export default {
  id: 'river',
  perScope: true,
  build({ scope, plays }) {
    return buildRiver(scope, plays);
  },
};
