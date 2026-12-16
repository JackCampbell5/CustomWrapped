// Vinyl record: one record per year. Every day of the year is one segment of an Archimedean spiral groove
// (Jan 1 at the rim, Dec 31 at the label); the groove is thicker and brighter with more minutes.
//
// Year scope  -> viz/vinyl-<year>.json: every calendar day (zeros included, 365 or 366), the year's #1 album,
//                the top song per day, stats and a headline. `range` is the first / last day with any listening;
//                days outside it are drawn as unplayed groove by the UI.
// All scope   -> viz/vinyl-all.json: a shelf with one small entry per VISIBLE year (hidden years are skipped);
//                each record loads its own vinyl-<year>.json when pulled out.
//
// Minutes: m = music, p = podcasts (episodes). A day's top track is the music track with the most minutes that day.
// The #1 album is the music album with the most minutes, keyed like art.json / the top-albums stat
// (itemKey(artist, album)).
//
// Headline: first rule that fires.
//   everyday - no silent day anywhere in the coverage range, and the range is >= 90 days
//   streak  - a run of >= 60 consecutive days, each >= 60 min (music + podcasts)
//   busiest - the busiest day is >= 4x the median active day
//   silence - the longest silence (days with no listening) inside the coverage range is >= 14 days
//   active  - fallback: how many days had listening
import { itemKey } from '../normalize.js';

const STREAK_DAYS = 60;
const EVERYDAY_MIN_RANGE = 90;
const STREAK_MIN = 60;
const SILENCE_DAYS = 14;
const BUSY_MULT = 4;
const DAY = 86400000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const r1 = (n) => Math.round(n * 10) / 10;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** 'MM-DD' for every day of `year`. */
export function daysOfYear(year) {
  const out = [];
  for (let t = Date.UTC(year, 0, 1); new Date(t).getUTCFullYear() === year; t += DAY) out.push(new Date(t).toISOString().slice(5, 10));
  return out;
}

const shortDate = (d) => `${MONTHS[+d.slice(0, 2) - 1].slice(0, 3)} ${+d.slice(3, 5)}`;
const hm = (min) => {
  const t = Math.round(min);
  return `${Math.floor(t / 60)}h ${t % 60}m`;
};

/** Longest run of consecutive indexes in [lo, hi] where ok(i) is true: { from, to, len } (first wins ties), or null. */
function longestRun(lo, hi, ok) {
  let best = null;
  let start = -1;
  for (let i = lo; i <= hi + 1; i++) {
    if (i <= hi && ok(i)) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      const len = i - start;
      if (!best || len > best.len) best = { from: start, to: i - 1, len };
      start = -1;
    }
  }
  return best;
}

/** Headline from per-day total minutes (index = day of year) and the coverage index range. */
function headlineFor(year, dates, total, lo, hi, active, busiest) {
  const span = hi - lo + 1;
  if (span >= EVERYDAY_MIN_RANGE && active.length === span) {
    const whole = span === dates.length;
    return { text: `Not one silent day: you played something all ${span} days${whole ? ` of ${year}` : ''}`, rule: 'everyday', d: null };
  }
  const run = longestRun(0, dates.length - 1, (i) => total[i] >= STREAK_MIN);
  if (run && run.len >= STREAK_DAYS) return { text: `${run.len} days straight of at least an hour`, rule: 'streak', d: dates[run.from] };
  if (busiest && active.length && busiest.m >= BUSY_MULT * median(active.map((i) => total[i]))) {
    return { text: `${shortDate(busiest.d)} spun hardest: ${hm(busiest.m)}`, rule: 'busiest', d: busiest.d };
  }
  const quiet = lo <= hi ? longestRun(lo, hi, (i) => total[i] === 0) : null;
  if (quiet && quiet.len >= SILENCE_DAYS) {
    return { text: `Your record skipped for ${quiet.len} days in ${MONTHS[+dates[quiet.from].slice(0, 2) - 1]}`, rule: 'silence', d: dates[quiet.from] };
  }
  return { text: `${active.length} days on the record`, rule: 'active', d: null };
}

/**
 * One year's record. Returns null when there are no plays.
 * @param {number} year
 * @param {import('../adapters.js').Play[]} plays  plays of that year
 */
export function buildVinylYear(year, plays) {
  const dates = daysOfYear(year);
  const idx = new Map(dates.map((d, i) => [d, i]));
  const music = new Array(dates.length).fill(0);
  const pod = new Array(dates.length).fill(0);
  const tracks = dates.map(() => new Map());
  const albums = new Map();
  let any = false;
  for (const p of plays) {
    const i = idx.get(String(p.date).slice(5, 10));
    if (i == null || +String(p.date).slice(0, 4) !== year) continue;
    any = true;
    if (p.kind === 'episode') {
      pod[i] += p.msPlayed;
      continue;
    }
    music[i] += p.msPlayed;
    if (!p.unknown && p.track) {
      // Hidden songs (data/hidden.local.json) are never a day's song; their album still counts
      // unless it's a single with the song's own title.
      if (!p.hidden) {
        const t = tracks[i].get(p.trackKey) ?? { k: p.trackKey, n: p.track, ...(p.artist ? { a: p.artist } : {}), ms: 0 };
        t.ms += p.msPlayed;
        tracks[i].set(p.trackKey, t);
      }
      if (p.album && !p.hideAlbum) {
        const k = itemKey(p.artist, p.album);
        const a = albums.get(k) ?? { k, n: p.album, ...(p.artist ? { a: p.artist } : {}), ms: 0 };
        a.ms += p.msPlayed;
        albums.set(k, a);
      }
    }
  }
  if (!any) return null;

  const trackList = [];
  const trackIdx = new Map();
  const days = dates.map((d, i) => {
    let best = null;
    for (const t of tracks[i].values()) if (!best || t.ms > best.ms) best = t;
    let t = -1;
    if (best) {
      t = trackIdx.get(best.k) ?? -1;
      if (t < 0) {
        t = trackList.length;
        trackIdx.set(best.k, t);
        trackList.push({ k: best.k, n: best.n, ...(best.a ? { a: best.a } : {}) });
      }
    }
    return { d, m: r1(music[i] / 60000), p: r1(pod[i] / 60000), t };
  });

  const total = days.map((x) => x.m + x.p);
  const active = total.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  const lo = active[0];
  const hi = active[active.length - 1];
  let bi = active[0];
  for (const i of active) if (total[i] > total[bi]) bi = i;
  const busiest = { d: dates[bi], m: r1(total[bi]) };
  const quiet = longestRun(lo, hi, (i) => total[i] === 0);
  const streak = longestRun(0, dates.length - 1, (i) => total[i] > 0);
  let album = null;
  for (const a of albums.values()) if (!album || a.ms > album.ms) album = a;

  return {
    kind: 'year',
    year,
    album: album ? { k: album.k, n: album.n, ...(album.a ? { a: album.a } : {}) } : null,
    range: { first: dates[lo], last: dates[hi] },
    days,
    tracks: trackList,
    stats: {
      totalMin: r1(total.reduce((n, v) => n + v, 0)),
      activeDays: active.length,
      busiest,
      longestSilence: quiet ? { from: dates[quiet.from], to: dates[quiet.to], days: quiet.len } : null,
      longestStreak: streak ? { from: dates[streak.from], to: dates[streak.to], days: streak.len } : null,
      firstPlay: dates[lo],
    },
    headline: headlineFor(year, dates, total, lo, hi, active, busiest),
  };
}

/**
 * @param {{ id: string, year?: number }} scope
 * @param {import('../adapters.js').Play[]} plays  plays in scope
 * @param {any} [outputs]  buildOutputs() result; its index.scopes lists the visible years
 */
export function buildVinyl(scope, plays, outputs) {
  if (!plays.length) return null;
  if (scope.id !== 'all') return buildVinylYear(scope.year ?? +scope.id, plays);
  const visible = outputs?.index?.scopes ? new Set(outputs.index.scopes.map((s) => s.id)) : null;
  const byYear = new Map();
  for (const p of plays) {
    if (visible && !visible.has(String(p.year))) continue;
    if (!byYear.has(p.year)) byYear.set(p.year, []);
    byYear.get(p.year).push(p);
  }
  const shelf = [...byYear.keys()]
    .sort((a, b) => a - b)
    .map((year) => buildVinylYear(year, byYear.get(year)))
    .filter(Boolean)
    .map((y) => ({ year: y.year, album: y.album, totalMin: y.stats.totalMin, activeDays: y.stats.activeDays, headline: { text: y.headline.text, rule: y.headline.rule } }));
  return shelf.length ? { kind: 'all', shelf } : null;
}

export default {
  id: 'vinyl',
  perScope: true,
  build({ scope, plays, outputs }) {
    return buildVinyl(scope, plays, outputs);
  },
};
