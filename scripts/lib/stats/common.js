// Small helpers shared by the stats modules in this folder.
import { STREAM_MS } from '../config.js';

export const toMin = (ms) => Math.round(ms / 6000) / 10;
export const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
export const isStream = (p) => p.msPlayed >= STREAM_MS;
export const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);

/** Display fields for a play: a song or an episode. */
export const describe = (p) =>
  p.kind === 'episode' ? { kind: 'episode', name: p.episode, show: p.show, uri: p.episodeUri } : { kind: 'track', name: p.track, artist: p.artist, uri: p.trackUri };

/**
 * Top items among `plays`, counted by rows (every play counts, even short ones), then minutes.
 * @returns {{ key: string, name: string, artist?: string, show?: string, uri?: string, count: number, minutes: number }[]}
 */
export function topItems(plays, n = 10, { minCount = 1 } = {}) {
  const m = new Map();
  for (const p of plays) {
    if (p.unknown || p.hidden) continue; // hidden songs (data/hidden.local.json) are never named
    let e = m.get(p.trackKey);
    if (!e) m.set(p.trackKey, (e = { key: p.trackKey, ...describe(p), count: 0, ms: 0 }));
    e.uri ??= p.kind === 'episode' ? p.episodeUri : p.trackUri;
    e.count++;
    e.ms += p.msPlayed;
  }
  return [...m.values()]
    .filter((e) => e.count >= minCount)
    .sort((a, b) => b.count - a.count || b.ms - a.ms)
    .slice(0, n)
    .map(({ ms, ...e }) => {
      for (const k of Object.keys(e)) if (e[k] == null) delete e[k];
      return { ...e, minutes: toMin(ms) };
    });
}

/** Top artists among music plays, by minutes. */
export function topArtists(plays, n = 5) {
  const m = new Map();
  for (const p of plays) {
    if (p.kind !== 'track' || p.unknown) continue;
    const e = m.get(p.artistKey) ?? { key: p.artistKey, name: p.artist, ms: 0 };
    e.ms += p.msPlayed;
    m.set(p.artistKey, e);
  }
  return [...m.values()]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, n)
    .map(({ ms, ...e }) => ({ ...e, minutes: toMin(ms) }));
}

/** Count plays into named groups, keeping `order`, with share of the total. */
export function grouped(plays, groupOf, order) {
  const counts = new Map(order.map(([id]) => [id, 0]));
  for (const p of plays) {
    const g = groupOf(p);
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  return order
    .map(([id, label]) => ({ id, label, count: counts.get(id) ?? 0, pct: pct(counts.get(id) ?? 0, plays.length) }))
    .filter((g) => g.count > 0);
}

/** "2024" for an all-time scope, "2024-06" for a single year. */
export const periodOf = (p, by) => (by === 'year' ? String(p.year) : p.date.slice(0, 7));
