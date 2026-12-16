// Song garden: your top 100 songs as flowers. Output file per scope: viz/garden-<scopeId>.json.
//
// Songs = music plays only (kind 'track', not unknown). Ranked by streams in scope (a stream is a play of at least
// STREAM_MS), ties broken by minutes. Per flower:
//   petals   stream counts: a year scope = 12 months; All time = one petal per VISIBLE year (oldest first, see petalLabels)
//   hour     minutes-weighted circular mean of the streams' end hour (reuses clock.js); shown in the tooltip only
//   band     the time of day the song LEANS toward relative to the scope's own listening: per band
//            excess = (song minutes in band / song minutes) - (all music minutes in band / all music minutes), with
//            dawn 5-10, day 10-17, dusk 17-22, night 22-5. band = argmax excess, or 'any' when the best excess is
//            under 0.10 (10 percentage points). `lean` = that excess in whole percentage points
//   skipRate skipped plays / plays in scope; leaf = skipRate >= 0.30 with >= 10 plays
//   wilted   the song is in this scope's bingedAbandoned stat (matched by itemKey(artist, name))
// Flowers are sorted by firstEver (oldest first), then streams; `rank` is the 1-based streams rank.
//
// Headline over the top 50 by streams: first rule that fires.
//   night     - >= 25% of the flowers lean night or dusk
//   new       - year scope only, and not the first year of music data: >= 80% were first heard in this year
//   oldFriend - the flower with the largest knownDays is >= 3 years old
//   wilted    - >= 3 wilted flowers
//   fallback  - song and stream count
// night / new need at least 10 flowers so a tiny garden does not shout a percentage.
import { STREAM_MS } from '../config.js';
import { itemKey } from '../normalize.js';
import { circularMeanHour } from './clock.js';

const TOP = 100;
const HEAD_N = 50;
const MIN_FLOWERS = 10;
const NIGHT_SHARE = 0.25;
const NEW_SHARE = 0.8;
const MIN_EXCESS = 0.1;
const BAND_IDS = ['dawn', 'day', 'dusk', 'night'];
const OLD_DAYS = 3 * 365;
const WILT_MIN = 3;
const LEAF_RATE = 0.3;
const LEAF_PLAYS = 10;
const EPS = 1e-6;
const DAY = 86400000;
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const r1 = (n) => Math.round(n * 10) / 10;
const r3 = (n) => Math.round(n * 1000) / 1000;
const dayNum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY;

/** dawn 5-10, day 10-17, dusk 17-22, night 22-5 for a fractional hour 0-24. */
export function bandOf(hour) {
  const h = (((hour + EPS) % 24) + 24) % 24;
  if (h >= 22 || h < 5) return 'night';
  if (h < 10) return 'dawn';
  if (h < 17) return 'day';
  return 'dusk';
}

const isSong = (p) => p.kind === 'track' && !p.unknown && p.track;
/** A song that can be a flower: hidden songs (data/hidden.local.json) still count in the baseline. */
const isFlower = (p) => isSong(p) && !p.hidden;

/**
 * @param {{ id: string, year?: number }} scope
 * @param {import('../adapters.js').Play[]} plays  plays in scope
 * @param {any} [outputs]  buildOutputs() result: index.scopes lists the visible years, stats[scope].quirks.bingedAbandoned
 * @param {import('../adapters.js').Play[]} [allPlays]  every play (lifetime first / last); defaults to `plays`
 */
export function buildGarden(scope, plays, outputs, allPlays = plays) {
  const isAll = scope.id === 'all';
  const visible = outputs?.index?.scopes ? new Set(outputs.index.scopes.map((s) => s.id)) : null;
  const years = [...new Set(plays.filter((p) => !visible || visible.has(String(p.year))).map((p) => p.year))].sort((a, b) => a - b);
  const slot = isAll ? new Map(years.map((y, i) => [y, i])) : null;
  const nPetals = isAll ? years.length : 12;

  const base = { dawn: 0, day: 0, dusk: 0, night: 0 };
  let baseMs = 0;
  const songs = new Map();
  for (const p of plays) {
    if (!isSong(p)) continue;
    const pb = bandOf(p.hour + (p.minute ?? 0) / 60);
    base[pb] += p.msPlayed;
    baseMs += p.msPlayed;
    if (p.hidden) continue;
    let s = songs.get(p.trackKey);
    if (!s) {
      s = { k: p.trackKey, n: p.track, a: p.artist, streams: 0, ms: 0, plays: 0, skips: 0, petals: new Array(nPetals).fill(0), hours: [], bandMs: { dawn: 0, day: 0, dusk: 0, night: 0 }, first: p.date };
      songs.set(p.trackKey, s);
    }
    s.plays++;
    s.ms += p.msPlayed;
    s.bandMs[pb] += p.msPlayed;
    if (p.skipped) s.skips++;
    if (p.date < s.first) s.first = p.date;
    if (p.msPlayed >= STREAM_MS) {
      s.streams++;
      const i = isAll ? slot.get(p.year) : p.month - 1;
      if (i != null && i >= 0) s.petals[i]++;
      s.hours.push([p.hour + (p.minute ?? 0) / 60, p.msPlayed]);
    }
  }
  const ranked = [...songs.values()]
    .filter((s) => s.streams > 0)
    .sort((a, b) => b.streams - a.streams || b.ms - a.ms)
    .slice(0, TOP);
  if (!ranked.length) return null;

  const life = new Map();
  const wanted = new Set(ranked.map((s) => s.k));
  for (const p of allPlays) {
    if (!wanted.has(p.trackKey) || !isFlower(p)) continue;
    const e = life.get(p.trackKey);
    if (!e) life.set(p.trackKey, { first: p.date, last: p.date });
    else {
      if (p.date < e.first) e.first = p.date;
      if (p.date > e.last) e.last = p.date;
    }
  }
  const binged = new Set((outputs?.stats?.[scope.id]?.quirks?.bingedAbandoned ?? []).map((b) => itemKey(b.artist, b.name)));

  const flowers = ranked.map((s, i) => {
    const exact = circularMeanHour(s.hours, true) ?? s.hours[0][0];
    const l = life.get(s.k) ?? { first: s.first, last: s.first };
    const skipRate = r3(s.skips / s.plays);
    const hour = r1(exact);
    const { band, lean } = leanOf(s.bandMs, s.ms, base, baseMs);
    return {
      k: s.k,
      n: s.n,
      ...(s.a ? { a: s.a } : {}),
      rank: i + 1,
      streams: s.streams,
      plays: s.plays,
      minutes: r1(s.ms / 60000),
      petals: s.petals,
      hour: hour >= 24 ? 0 : hour,
      band,
      lean,
      firstEver: l.first,
      lastEver: l.last,
      knownDays: dayNum(l.last) - dayNum(l.first),
      firstInScope: s.first,
      skipRate,
      leaf: s.skips / s.plays >= LEAF_RATE - 1e-9 && s.plays >= LEAF_PLAYS,
      wilted: binged.has(itemKey(s.a, s.n)),
    };
  });
  const top = flowers.slice(0, HEAD_N);
  flowers.sort((a, b) => (a.firstEver < b.firstEver ? -1 : a.firstEver > b.firstEver ? 1 : b.streams - a.streams || a.rank - b.rank));

  const bands = { dawn: 0, day: 0, dusk: 0, night: 0, any: 0 };
  for (const f of top) bands[f.band]++;
  const oldest = top.reduce((m, f) => (f.knownDays > m.knownDays ? f : m), top[0]);
  const leaves = top.filter((f) => f.leaf).sort((a, b) => b.skipRate - a.skipRate || b.plays - a.plays);
  const pick = (f, extra) => ({ k: f.k, n: f.n, ...(f.a ? { a: f.a } : {}), ...extra });
  const insights = {
    oldest: pick(oldest, { knownDays: oldest.knownDays, firstEver: oldest.firstEver }),
    mostSkipped: leaves[0] ? pick(leaves[0], { skipRate: leaves[0].skipRate, plays: leaves[0].plays }) : null,
    bands,
  };

  return {
    kind: isAll ? 'all' : 'year',
    petalLabels: isAll ? years.map(String) : MONTH_LABELS,
    flowers,
    maxima: {
      streams: Math.max(...flowers.map((f) => f.streams)),
      petal: Math.max(1, ...flowers.flatMap((f) => f.petals)),
      knownDays: Math.max(...flowers.map((f) => f.knownDays)),
    },
    insights,
    headline: headlineFor(scope, top, bands, oldest, allPlays),
  };
}

/** Which band a song leans toward (see the header) and by how many percentage points. */
export function leanOf(bandMs, ms, base, baseMs) {
  if (!(ms > 0) || !(baseMs > 0)) return { band: 'any', lean: 0 };
  let best = null;
  for (const b of BAND_IDS) {
    const excess = bandMs[b] / ms - base[b] / baseMs;
    if (!best || excess > best.excess + 1e-12) best = { band: b, excess };
  }
  const pts = Math.round(best.excess * 100);
  return { band: best.excess >= MIN_EXCESS - 1e-9 ? best.band : 'any', lean: pts };
}

function headlineFor(scope, top, bands, oldest, allPlays) {
  const n = top.length;
  const enough = n >= MIN_FLOWERS;
  const dark = bands.night + bands.dusk;
  if (enough && dark / n >= NIGHT_SHARE) return { text: `${dark} of your top ${n} lean after dark`, rule: 'night' };
  const year = scope.id === 'all' ? null : scope.year ?? +scope.id;
  const hasEarlier = year != null && allPlays.some((p) => isSong(p) && p.year < year);
  if (enough && hasEarlier) {
    const ys = String(year);
    const fresh = top.filter((f) => f.firstEver.slice(0, 4) === ys).length;
    if (fresh / n >= NEW_SHARE) return { text: `${fresh} of your top ${n} were brand new this year`, rule: 'new' };
  }
  if (oldest.knownDays >= OLD_DAYS) return { text: `${oldest.n} has been growing since ${oldest.firstEver.slice(0, 4)}`, rule: 'oldFriend', k: oldest.k };
  const wilted = top.filter((f) => f.wilted).length;
  if (wilted >= WILT_MIN) return { text: `${wilted} flowers wilted: binged, then dropped`, rule: 'wilted' };
  return { text: `Your garden: ${n} songs, ${top.reduce((s, f) => s + f.streams, 0)} streams`, rule: 'fallback' };
}

export default {
  id: 'garden',
  perScope: true,
  build({ scope, plays, outputs, allPlays }) {
    return buildGarden(scope, plays, outputs, allPlays);
  },
};
