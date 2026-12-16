// "Your history": facts that only make sense across every year. Built once, for the All-time scope,
// and written to its own file (history.json) so year pages never load it.
import { addDays, daysBetween } from '../time.js';
import { isStream, pct, sum, toMin } from './common.js';

/** Stream-count milestones; past the list, every 50,000. */
const STREAM_MILESTONES = [1, 1_000, 10_000, 25_000, 50_000, 100_000, 150_000];
/** Minutes-of-music milestones. */
const MINUTE_MILESTONES = [10_000, 50_000, 100_000, 250_000, 500_000, 750_000, 1_000_000];

/** A comeback: a song you'd streamed at least this often, silent for a year or more, then back. */
export const COMEBACK = { before: 3, gapDays: 365, after: 3, withinDays: 60 };
/** Seasonal songs: most of their streams fall in the season, across at least two years. */
export const SEASONS = [
  { id: 'holidays', label: 'Holiday season', note: 'Nov 15 – Dec 31', test: (m, d) => (m === 11 && d >= 15) || m === 12 },
  { id: 'summer', label: 'Summer', note: 'Jun – Aug', test: (m) => m >= 6 && m <= 8 },
];
const SEASON_MIN = { streams: 12, share: 0.7, years: 2 };
/** Rising / faded compare the last 365 days of data with the 365 before. */
const WINDOW_DAYS = 365;

const describeTrack = (p) => ({ name: p.track, artist: p.artist, uri: p.trackUri });
/** A one-off mention of a specific play (a milestone): a hidden song keeps only its artist. */
const describePlay = (p) => (p.hidden ? { artist: p.artist } : describeTrack(p));

/**
 * @param {import('../adapters.js').Play[]} plays  all plays, sorted by time
 * @param {{ globals: { artistFirst: Map<string, {date: string, track: string}> } }} ctx
 */
export function computeHistory(plays, { globals }) {
  const music = plays.filter((p) => p.kind === 'track' && !p.unknown);
  const streams = music.filter(isStream);
  if (!streams.length) return null;
  // Hidden songs (data/hidden.local.json) count in every total but never appear by name.
  const namedStreams = streams.filter((p) => !p.hidden);
  const lastDate = plays.at(-1).date;

  // ---------------------------------------------------------------- per-year timeline
  const yearMap = new Map();
  for (const p of music) {
    let y = yearMap.get(p.year);
    if (!y) yearMap.set(p.year, (y = { ms: 0, streams: 0, artists: new Map(), tracks: new Map(), first: p.date, last: p.date }));
    y.ms += p.msPlayed;
    y.last = p.date;
    const a = y.artists.get(p.artistKey) ?? { key: p.artistKey, name: p.artist, ms: 0 };
    a.ms += p.msPlayed;
    y.artists.set(p.artistKey, a);
    if (isStream(p)) {
      y.streams++;
      if (p.hidden) continue;
      const t = y.tracks.get(p.trackKey) ?? { key: p.trackKey, ...describeTrack(p), plays: 0 };
      t.plays++;
      y.tracks.set(p.trackKey, t);
    }
  }
  const years = [...yearMap.keys()].sort((a, b) => a - b);
  const rankedArtists = (y) => [...yearMap.get(y).artists.values()].sort((a, b) => b.ms - a.ms);
  const timeline = years.map((year) => {
    const y = yearMap.get(year);
    const artists = rankedArtists(year);
    const topTrack = [...y.tracks.values()].sort((a, b) => b.plays - a.plays)[0] ?? null;
    const newArtists = artists.filter((a) => globals.artistFirst.get(a.key)?.date.startsWith(String(year)));
    return {
      year,
      first: y.first,
      last: y.last,
      minutes: toMin(y.ms),
      streams: y.streams,
      topArtists: artists.slice(0, 3).map((a) => ({ key: a.key, name: a.name, minutes: toMin(a.ms) })),
      topTrack,
      newArtistCount: newArtists.length,
      topNewArtist: newArtists[0] ? { key: newArtists[0].key, name: newArtists[0].name, minutes: toMin(newArtists[0].ms) } : null,
    };
  });

  // ---------------------------------------------------------------- artist arcs (minutes per year)
  const arcKeys = new Set(years.flatMap((y) => rankedArtists(y).slice(0, 5).map((a) => a.key)));
  const arcs = [...arcKeys]
    .map((key) => {
      const perYear = years.map((y) => yearMap.get(y).artists.get(key)?.ms ?? 0);
      const name = years.map((y) => yearMap.get(y).artists.get(key)?.name).find(Boolean);
      const peakIdx = perYear.indexOf(Math.max(...perYear));
      return { key, name, minutes: perYear.map(toMin), total: toMin(sum(perYear, (x) => x)), peakYear: years[peakIdx] };
    })
    .sort((a, b) => a.peakYear - b.peakYear || b.total - a.total);

  // ---------------------------------------------------------------- rising and faded (last 365 days vs the 365 before)
  const recentFrom = addDays(lastDate, -WINDOW_DAYS + 1);
  const priorFrom = addDays(recentFrom, -WINDOW_DAYS);
  const recent = new Map();
  const prior = new Map();
  for (const p of music) {
    const m = p.date >= recentFrom ? recent : p.date >= priorFrom ? prior : null;
    if (!m) continue;
    const e = m.get(p.artistKey) ?? { key: p.artistKey, name: p.artist, ms: 0 };
    e.ms += p.msPlayed;
    m.set(p.artistKey, e);
  }
  const rising = [...recent.values()]
    .map((e) => ({ key: e.key, name: e.name, recent: toMin(e.ms), before: toMin(prior.get(e.key)?.ms ?? 0) }))
    .filter((e) => e.recent >= 60 && e.recent >= e.before * 2)
    .sort((a, b) => b.recent - b.before - (a.recent - a.before))
    .slice(0, 10);

  // Faded: a top-10 artist in some year, now at under 10% of that peak year's minutes.
  const peaks = new Map();
  for (const y of years) {
    rankedArtists(y)
      .slice(0, 10)
      .forEach((a, i) => {
        const cur = peaks.get(a.key);
        if (!cur || a.ms > cur.ms) peaks.set(a.key, { key: a.key, name: a.name, ms: a.ms, year: y, rank: i + 1 });
      });
  }
  const faded = [...peaks.values()]
    .map((e) => ({ key: e.key, name: e.name, peakYear: e.year, peakRank: e.rank, peakMinutes: toMin(e.ms), recent: toMin(recent.get(e.key)?.ms ?? 0) }))
    .filter((e) => e.peakYear < +lastDate.slice(0, 4) && e.recent < e.peakMinutes * 0.1)
    .sort((a, b) => b.peakMinutes - a.peakMinutes)
    .slice(0, 10);

  // ---------------------------------------------------------------- comebacks
  const dates = new Map();
  for (const p of namedStreams) {
    if (!dates.has(p.trackKey)) dates.set(p.trackKey, { ...describeTrack(p), d: [] });
    dates.get(p.trackKey).d.push(p.date);
  }
  const comebacks = [];
  for (const [key, t] of dates) {
    const d = t.d;
    let best = null;
    for (let i = COMEBACK.before; i < d.length; i++) {
      const gap = daysBetween(d[i - 1], d[i]);
      if (gap < COMEBACK.gapDays) continue;
      let after = 0;
      for (let j = i; j < d.length && daysBetween(d[i], d[j]) <= COMEBACK.withinDays; j++) after++;
      if (after >= COMEBACK.after && (!best || gap > best.gapDays)) best = { gapDays: gap, wentQuiet: d[i - 1], cameBack: d[i], playsBefore: i, playsAfter: d.length - i };
    }
    if (best) comebacks.push({ key, name: t.name, artist: t.artist, uri: t.uri, ...best });
  }
  comebacks.sort((a, b) => b.gapDays - a.gapDays);

  // ---------------------------------------------------------------- milestones
  const milestones = [];
  const streamTargets = [...STREAM_MILESTONES];
  for (let n = 200_000; n <= streams.length; n += 50_000) streamTargets.push(n);
  for (const n of streamTargets) {
    const p = streams[n - 1];
    if (p) milestones.push({ kind: 'streams', n, date: p.date, ...describePlay(p) });
  }
  let acc = 0;
  let mi = 0;
  for (const p of music) {
    acc += p.msPlayed;
    while (mi < MINUTE_MILESTONES.length && acc >= MINUTE_MILESTONES[mi] * 60_000) {
      milestones.push({ kind: 'minutes', n: MINUTE_MILESTONES[mi], date: p.date, ...describePlay(p) });
      mi++;
    }
  }
  milestones.sort((a, b) => a.date.localeCompare(b.date) || a.n - b.n);

  // ---------------------------------------------------------------- anniversaries: when you first heard your all-time favourites
  const allArtists = new Map();
  for (const p of music) allArtists.set(p.artistKey, { key: p.artistKey, name: p.artist, ms: (allArtists.get(p.artistKey)?.ms ?? 0) + p.msPlayed });
  const firstHeard = [...allArtists.values()]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 12)
    .map((a, i) => ({ key: a.key, name: a.name, rank: i + 1, minutes: toMin(a.ms), first: globals.artistFirst.get(a.key) ?? null }))
    .filter((a) => a.first);

  // ---------------------------------------------------------------- on this day: the top song of each date, every year
  const byDate = new Map();
  for (const p of namedStreams) {
    const m = byDate.get(p.date) ?? new Map();
    const t = m.get(p.trackKey) ?? { ...describeTrack(p), plays: 0 };
    t.plays++;
    m.set(p.trackKey, t);
    byDate.set(p.date, m);
  }
  const onThisDay = {};
  for (const [date, m] of byDate) {
    const top = [...m.values()].sort((a, b) => b.plays - a.plays)[0];
    (onThisDay[date.slice(5)] ??= []).push({ year: +date.slice(0, 4), ...top });
  }

  // ---------------------------------------------------------------- seasonal songs
  const seasonal = SEASONS.map((season) => {
    const stats = new Map();
    for (const p of namedStreams) {
      const e = stats.get(p.trackKey) ?? { key: p.trackKey, ...describeTrack(p), total: 0, inSeason: 0, years: new Set() };
      e.total++;
      if (season.test(p.month, +p.date.slice(8, 10))) {
        e.inSeason++;
        e.years.add(p.year);
      }
      stats.set(p.trackKey, e);
    }
    const songs = [...stats.values()]
      .filter((e) => e.inSeason >= SEASON_MIN.streams && e.inSeason / e.total >= SEASON_MIN.share && e.years.size >= SEASON_MIN.years)
      .sort((a, b) => b.inSeason - a.inSeason)
      .slice(0, 10)
      .map(({ years: ys, total, ...e }) => ({ ...e, sharePct: pct(e.inSeason, total), years: [...ys].sort() }));
    return { id: season.id, label: season.label, note: season.note, songs };
  });

  return {
    firstDate: plays[0].date,
    lastDate,
    years,
    timeline,
    arcs,
    rising,
    faded,
    windowDays: WINDOW_DAYS,
    comebacks: comebacks.slice(0, 12),
    comebackCount: comebacks.length,
    milestones,
    firstHeard,
    onThisDay,
    seasonal,
  };
}
