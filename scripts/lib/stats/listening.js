// "How you listen": why plays started and ended, shuffle, devices, offline, private sessions,
// video and remote control. Uses extended-history fields only; returns null without them.
import { daysBetween } from '../time.js';
import { grouped, isStream, pct, periodOf, sum, toMin, topItems } from './common.js';

/** reason_start -> who or what started the song. Order is the display order. */
export const START_GROUPS = [
  ['picked', 'You picked it'],
  ['next', 'Played next on its own'],
  ['skippedTo', 'You skipped to it'],
  ['back', 'You went back to it'],
  ['remote', 'Started from another device'],
  ['appload', 'Resumed when the app opened'],
  ['other', 'Other or not logged'],
];
const startGroup = (r) =>
  r === 'clickrow' || r === 'playbtn' ? 'picked' : r === 'trackdone' ? 'next' : r === 'fwdbtn' ? 'skippedTo' : r === 'backbtn' ? 'back' : r === 'remote' ? 'remote' : r === 'appload' ? 'appload' : 'other';

/** reason_end -> how the song stopped. */
export const END_GROUPS = [
  ['finished', 'Played to the end'],
  ['skipped', 'Skipped forward'],
  ['stopped', 'Stopped, or picked something else'],
  ['back', 'Went back a song'],
  ['closed', 'App closed or signed out'],
  ['remote', 'Taken over by another device'],
  ['other', 'Other or not logged'],
];
const endGroup = (r) =>
  r === 'trackdone'
    ? 'finished'
    : r === 'fwdbtn'
      ? 'skipped'
      : r === 'endplay' || r === 'clickrow'
        ? 'stopped'
        : r === 'backbtn'
          ? 'back'
          : r === 'logout' || String(r).startsWith('unexpected-exit')
            ? 'closed'
            : r === 'remote'
              ? 'remote'
              : 'other';

/** How long a skipped song played before you moved on. */
const SKIP_BUCKETS = [
  [5, 'Under 5 seconds'],
  [15, '5 to 15 seconds'],
  [30, '15 to 30 seconds'],
  [60, '30 seconds to a minute'],
  [Infinity, 'Over a minute'],
];

/** A song you never skipped needs at least this many plays to count. */
export const NEVER_SKIPPED_MIN_PLAYS = 10;

const median = (sorted) => (sorted.length ? sorted[Math.floor(sorted.length / 2)] : null);

/**
 * @param {import('../adapters.js').Play[]} plays  plays in scope, sorted by time
 * @param {{ by: 'year'|'month' }} opts  period for the over-time series
 */
export function computeListening(plays, { by }) {
  const ext = plays.filter((p) => p.source === 'extended');
  if (!ext.length) return null;
  const music = ext.filter((p) => p.kind === 'track' && !p.unknown);

  // ---- who picked the music
  const starts = grouped(music, (p) => startGroup(p.reasonStart), START_GROUPS);
  const ends = grouped(music, (p) => endGroup(p.reasonEnd), END_GROUPS);
  const picked = music.filter((p) => startGroup(p.reasonStart) === 'picked');
  const wentBack = music.filter((p) => p.reasonStart === 'backbtn');

  // ---- skips
  const skipped = music.filter((p) => p.skipped);
  const skipSecs = skipped.map((p) => p.msPlayed / 1000).sort((a, b) => a - b);
  const bucketCounts = SKIP_BUCKETS.map(() => 0);
  for (const s of skipSecs) bucketCounts[SKIP_BUCKETS.findIndex(([max]) => s < max)]++;
  const perTrack = new Map();
  for (const p of music) {
    const e = perTrack.get(p.trackKey) ?? { plays: 0, skips: 0 };
    e.plays++;
    if (p.skipped) e.skips++;
    perTrack.set(p.trackKey, e);
  }
  const neverSkippedKeys = new Set([...perTrack].filter(([, e]) => e.skips === 0 && e.plays >= NEVER_SKIPPED_MIN_PLAYS).map(([k]) => k));
  const neverSkippedPlays = music.filter((p) => neverSkippedKeys.has(p.trackKey));

  // ---- shuffle
  const withShuffle = music.filter((p) => p.shuffle !== undefined);
  const on = withShuffle.filter((p) => p.shuffle);
  const off = withShuffle.filter((p) => !p.shuffle);
  const shuffleByPeriod = new Map();
  for (const p of withShuffle) {
    const k = periodOf(p, by);
    const e = shuffleByPeriod.get(k) ?? { period: k, on: 0, n: 0 };
    e.n++;
    if (p.shuffle) e.on++;
    shuffleByPeriod.set(k, e);
  }

  // ---- devices: eras (first to last use of each device) and family share over time
  const devMap = new Map();
  for (const p of ext) {
    if (!p.device) continue;
    const e = devMap.get(p.device) ?? { name: p.device, family: p.platform, first: p.date, last: p.date, ms: 0, plays: 0, days: [] };
    e.last = p.date;
    e.ms += p.msPlayed;
    e.plays++;
    e.days.push([p.date, p.msPlayed]);
    devMap.set(p.device, e);
  }
  // An old phone picked up once years later shouldn't stretch its era: the main span is where
  // the middle 90% of its listening happened (5th to 95th percentile of minutes).
  const mainSpan = (days, total) => {
    let acc = 0;
    let from = days[0][0];
    let to = days.at(-1)[0];
    let seenFrom = false;
    for (const [d, ms] of days) {
      acc += ms;
      if (!seenFrom && acc >= total * 0.05) {
        from = d;
        seenFrom = true;
      }
      if (acc >= total * 0.95) {
        to = d;
        break;
      }
    }
    return { from, to };
  };
  const eras = [...devMap.values()]
    .filter((e) => e.ms >= 3_600_000) // an hour or more
    .map(({ ms, days, ...e }) => {
      const main = mainSpan(days, ms);
      return { ...e, hours: Math.round(ms / 360_000) / 10, mainFrom: main.from, mainTo: main.to, spanDays: daysBetween(main.from, main.to) + 1 };
    })
    .sort((a, b) => a.mainFrom.localeCompare(b.mainFrom) || b.hours - a.hours);

  const famMs = new Map();
  for (const p of ext) if (p.platform) famMs.set(p.platform, (famMs.get(p.platform) ?? 0) + p.msPlayed);
  const families = [...famMs.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  const shown = families.slice(0, 5);
  const hasOther = families.length > shown.length;
  const famRows = new Map();
  for (const p of ext) {
    if (!p.platform) continue;
    const k = periodOf(p, by);
    const row = famRows.get(k) ?? { period: k };
    const f = shown.includes(p.platform) ? p.platform : 'Other';
    row[f] = (row[f] ?? 0) + p.msPlayed;
    famRows.set(k, row);
  }

  // ---- offline, private sessions, video, remote control
  const offline = ext.filter((p) => p.offline);
  const privatePlays = ext.filter((p) => p.incognito);
  const video = ext.filter((p) => p.video);
  const remote = ext.filter((p) => p.reasonStart === 'remote' || p.reasonEnd === 'remote');
  const msAll = sum(ext, (p) => p.msPlayed);

  return {
    plays: music.length,
    starts,
    ends,
    picked: { pct: pct(picked.length, music.length), top: topItems(picked, 10) },
    wentBack: topItems(wentBack, 10, { minCount: 2 }),
    skips: {
      count: skipped.length,
      ratePct: pct(skipped.length, music.length),
      medianSeconds: skipSecs.length ? Math.round(median(skipSecs)) : null,
      buckets: SKIP_BUCKETS.map(([, label], i) => ({ label, count: bucketCounts[i], pct: pct(bucketCounts[i], skipSecs.length) })),
      neverSkipped: topItems(neverSkippedPlays, 10),
      neverSkippedCount: neverSkippedKeys.size,
    },
    shuffle: withShuffle.length
      ? {
          pct: pct(on.length, withShuffle.length),
          skipRateOn: pct(on.filter((p) => p.skipped).length, on.length),
          skipRateOff: pct(off.filter((p) => p.skipped).length, off.length),
          byPeriod: [...shuffleByPeriod.values()].sort((a, b) => a.period.localeCompare(b.period)).map((e) => ({ period: e.period, pct: pct(e.on, e.n), plays: e.n })),
        }
      : null,
    devices: {
      eras,
      count: devMap.size,
      byPeriod: {
        by,
        families: hasOther ? [...shown, 'Other'] : shown,
        rows: [...famRows.values()]
          .sort((a, b) => a.period.localeCompare(b.period))
          .map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'period' ? v : toMin(v)]))),
      },
    },
    offline: { plays: offline.length, minutes: toMin(sum(offline, (p) => p.msPlayed)), pct: pct(sum(offline, (p) => p.msPlayed), msAll), top: topItems(offline.filter(isStream), 5) },
    private: { plays: privatePlays.length, minutes: toMin(sum(privatePlays, (p) => p.msPlayed)), top: topItems(privatePlays.filter(isStream), 5) },
    video: {
      plays: video.length,
      minutes: toMin(sum(video, (p) => p.msPlayed)),
      musicMinutes: toMin(sum(video, (p) => (p.kind === 'track' ? p.msPlayed : 0))),
      podcastMinutes: toMin(sum(video, (p) => (p.kind === 'episode' ? p.msPlayed : 0))),
      top: topItems(video.filter(isStream), 5),
    },
    remote: { plays: remote.length, pct: pct(remote.length, ext.length) },
  };
}
