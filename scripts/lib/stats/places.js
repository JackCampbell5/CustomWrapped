// "Places": where you listened (from conn_country only; IP addresses are never read) and
// a soundtrack for each trip away from your home country.
import { countryName } from '../normalize.js';
import { daysBetween } from '../time.js';
import { isStream, sum, toMin, topArtists, topItems } from './common.js';

/** Plays in another country this many days apart (or less) belong to the same trip. */
export const TRIP_GAP_DAYS = 7;
/** Trips with less listening than this are left out. */
export const TRIP_MIN_MINUTES = 10;

/**
 * @param {import('../adapters.js').Play[]} plays  plays in scope, sorted by time
 * @param {{ home?: string }} [opts]  home country code; defaults to the one with the most listening
 *   (pass the all-time home so a year spent abroad still counts as a trip)
 */
export function computePlaces(plays, { home } = {}) {
  const ext = plays.filter((p) => p.source === 'extended' && p.country);
  if (!ext.length) return null;

  const byCountry = new Map();
  for (const p of ext) {
    const e = byCountry.get(p.country) ?? { code: p.country, ms: 0, plays: 0, first: p.date, last: p.date, days: new Set() };
    e.ms += p.msPlayed;
    e.plays++;
    e.last = p.date;
    e.days.add(p.date);
    byCountry.set(p.country, e);
  }
  const countries = [...byCountry.values()]
    .sort((a, b) => b.ms - a.ms)
    .map((e) => ({ code: e.code, name: countryName(e.code), minutes: toMin(e.ms), plays: e.plays, first: e.first, last: e.last, days: e.days.size }));
  const homeCode = home ?? countries[0].code;

  // Trips: runs of plays outside the home country, split when the country changes or the gap is long.
  const runs = [];
  let cur = null;
  for (const p of ext) {
    if (p.country === homeCode) continue;
    if (cur && cur.code === p.country && daysBetween(cur.end, p.date) <= TRIP_GAP_DAYS) {
      cur.end = p.date;
      cur.items.push(p);
    } else {
      cur = { code: p.country, start: p.date, end: p.date, items: [p] };
      runs.push(cur);
    }
  }
  const trips = runs
    .map((t) => ({ ...t, ms: sum(t.items, (p) => p.msPlayed) }))
    .filter((t) => t.ms >= TRIP_MIN_MINUTES * 60_000)
    .map((t) => {
      const music = t.items.filter((p) => p.kind === 'track' && isStream(p));
      return {
        code: t.code,
        name: countryName(t.code),
        start: t.start,
        end: t.end,
        days: daysBetween(t.start, t.end) + 1,
        minutes: toMin(t.ms),
        plays: t.items.length,
        topTracks: topItems(music, 5),
        topArtists: topArtists(music, 3),
      };
    });

  const abroad = ext.filter((p) => p.country !== homeCode);
  return {
    home: { code: homeCode, name: countryName(homeCode) },
    countries,
    abroadMinutes: toMin(sum(abroad, (p) => p.msPlayed)),
    trips,
  };
}
