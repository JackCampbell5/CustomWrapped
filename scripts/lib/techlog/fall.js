// "This fall": the personal stats in the technical logs. Most of these event types only cover the
// last ~90 days of the export, so they're a season of the year, not the whole year.
import { itemKey } from '../normalize.js';
import { localParts } from '../time.js';
import { countBy, dateOf, nameMerger, outputKind, outputName, pct, ranked, round, span, weekOf } from './common.js';

const MATCH_MS = 3000;

/** Songs per device model, sorted by time, for matching "a song ended on output X" to the song. */
function streamsByModel(rows) {
  const m = new Map();
  for (const r of rows ?? []) {
    if (!r.uri) continue;
    (m.get(r.model) ?? m.set(r.model, []).get(r.model)).push({ t: r.t, uri: r.uri, ms: r.ms ?? 0, used: false });
  }
  return m;
}

/** The closest unused song within MATCH_MS of t (lists are sorted by time). */
function nearest(list, t) {
  if (!list?.length) return null;
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  let best = null;
  for (let i = lo - 1; i >= 0 && t - list[i].t <= MATCH_MS; i--) if (!list[i].used) (best = list[i]), (i = -1);
  for (let i = lo; i < list.length && list[i].t - t <= MATCH_MS; i++) {
    if (list[i].used) continue;
    if (!best || list[i].t - t < t - best.t) best = list[i];
    break;
  }
  if (best) best.used = true;
  return best;
}

/** Top songs by count, named; the same song on two releases (two URIs) counts as one. */
export function topNamed(counts, lib, n = 5) {
  const merged = new Map();
  for (const [uri, count] of counts) {
    const x = lib.named(uri);
    if (!x) continue;
    const k = itemKey(x.artist, x.name);
    const cur = merged.get(k);
    if (cur) cur.count += count;
    else merged.set(k, { ...x, count });
  }
  return [...merged.values()].sort((a, b) => b.count - a.count).slice(0, n);
}

// ------------------------------------------------------------------ what you listened through
export function outputs(ev, lib) {
  const ends = (ev.AudioRouteSegmentEnd ?? []).filter((r) => r.reason === 'end_song');
  if (ends.length < 50) return null;
  const streams = streamsByModel(ev.RawCoreStream);
  const names = nameMerger();
  const groups = new Map();
  const weeks = new Map();
  for (const r of ends) {
    const label = outputName(r.route, r.routeType, r.devType) ?? 'Unknown output';
    const key = names.key(label);
    const g = groups.get(key) ?? groups.set(key, { songs: 0, matched: 0, ms: 0, tracks: new Map() }).get(key);
    g.songs++;
    const wk = weekOf(dateOf(r.t));
    const w = weeks.get(wk) ?? weeks.set(wk, {}).get(wk);
    const kind = outputKind(label);
    w[kind] = (w[kind] ?? 0) + 1;
    const m = nearest(streams.get(r.model), r.t);
    if (!m) continue;
    g.matched++;
    g.ms += m.ms;
    if (!m.uri.startsWith('spotify:track:')) continue;
    g.tracks.set(m.uri, (g.tracks.get(m.uri) ?? 0) + 1);
  }

  const total = ends.length;
  const all = [...groups].map(([key, g]) => {
    const label = names.label(key);
    return {
      label,
      kind: outputKind(label),
      songs: g.songs,
      pct: pct(g.songs, total),
      // Hours are estimated: average matched song length x songs on this output.
      hours: g.matched >= 5 ? round(((g.ms / g.matched) * g.songs) / 3_600_000) : null,
      top: topNamed(g.tracks, lib),
    };
  });
  all.sort((a, b) => b.songs - a.songs);
  const items = all.filter((x) => x.songs >= 5 && x.label !== 'Unknown output');
  const byKind = {};
  for (const x of all) byKind[x.kind] = (byKind[x.kind] ?? 0) + x.songs;

  // Switching output in the middle of a song (Buds -> headset...).
  const handoffs = countBy(
    (ev.AudioRouteSegmentEnd ?? []).filter((r) => r.reason === 'route_change'),
    (r) => {
      const from = outputName(r.prevRoute, r.prevRouteType, r.devType);
      const to = outputName(r.route, r.routeType, r.devType);
      return from && to && from.toLowerCase() !== to.toLowerCase() ? `${from}\u0000${to}` : null;
    },
  );

  const kinds = Object.keys(byKind).sort((a, b) => byKind[b] - byKind[a]);
  return {
    songs: total,
    items,
    byKind: kinds.map((k) => ({ kind: k, songs: byKind[k], pct: pct(byKind[k], total) })),
    byWeek: [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([period, w]) => ({ period, ...w })),
    kinds,
    handoffs: ranked(handoffs, 6).map(([k, count]) => {
      const [from, to] = k.split('\u0000');
      return { from, to, count };
    }),
  };
}

// ------------------------------------------------------------------ the buttons you press
const ACTIONS = { skip_to_next: 'skip', pause: 'pause', resume: 'play', skip_to_previous: 'back', seek_by_time: 'seek', seek_to_time: 'seek' };
export const ACTION_LABELS = { skip: 'Skip', pause: 'Pause', play: 'Play', back: 'Back', seek: 'Jump ahead/back' };

export function buttons(ev) {
  const rows = ev.ExternalAccessoryRemoteInteraction ?? [];
  if (rows.length < 20) return null;
  const names = nameMerger();
  const groups = new Map();
  for (const r of rows) {
    const action = ACTIONS[r.action];
    if (!action) continue;
    const label = outputName(r.accessory) ?? 'Watch, lock screen & apps';
    const key = names.key(label);
    const g = groups.get(key) ?? groups.set(key, { total: 0, actions: {} }).get(key);
    g.total++;
    g.actions[action] = (g.actions[action] ?? 0) + 1;
  }
  const devices = [...groups]
    .map(([key, g]) => {
      const label = names.label(key);
      const [signature, n] = Object.entries(g.actions).sort((a, b) => b[1] - a[1])[0];
      return { label, kind: label === 'Watch, lock screen & apps' ? 'other' : outputKind(label), total: g.total, actions: g.actions, signature, signaturePct: pct(n, g.total) };
    })
    .filter((d) => d.total >= 10)
    .sort((a, b) => b.total - a.total);
  const totals = {};
  for (const d of devices) for (const [a, n] of Object.entries(d.actions)) totals[a] = (totals[a] ?? 0) + n;
  return { presses: devices.reduce((a, d) => a + d.total, 0), devices, totals };
}

// ------------------------------------------------------------------ volume
const ROUTE_LABEL = { bluetooth: 'Bluetooth', 'built-in': 'Phone speaker', lineout: 'Wired' };

export function volume(ev) {
  const rows = (ev.SystemVolumeControl ?? []).filter((r) => typeof r.volume === 'number');
  if (rows.length < 50) return null;
  const avg = (list) => round((list.reduce((a, r) => a + r.volume, 0) / list.length) * 100, 0);
  const steps = Array(16).fill(0);
  const hours = Array.from({ length: 24 }, () => []);
  for (const r of rows) {
    steps[Math.max(0, Math.min(15, Math.round(r.volume * 15)))]++;
    hours[localParts(r.t).hour].push(r);
  }
  const byHour = hours.map((list, hour) => ({ hour, avg: list.length ? avg(list) : null, changes: list.length }));
  const busy = byHour.filter((h) => h.changes >= 30);
  const sortedBusy = [...busy].sort((a, b) => a.avg - b.avg);
  const byRoute = countBy(rows, (r) => ROUTE_LABEL[r.routeType] ?? null);
  return {
    changes: rows.length,
    avg: avg(rows),
    maxed: rows.filter((r) => r.volume >= 0.999).length,
    muted: rows.filter((r) => r.volume <= 0.001).length,
    favoriteStep: steps.indexOf(Math.max(...steps)),
    steps,
    byOutput: ranked(byRoute)
      .filter(([, n]) => n >= 30)
      .map(([label, n]) => ({ label, avg: avg(rows.filter((r) => ROUTE_LABEL[r.routeType] === label)), changes: n })),
    byHour,
    loudestHour: sortedBusy.at(-1)?.hour ?? null,
    quietestHour: sortedBusy[0]?.hour ?? null,
  };
}

// ------------------------------------------------------------------ daylists
const DAYPARTS = ['early morning', 'morning', 'afternoon', 'evening', 'night', 'late night'];

export function daylists(ev) {
  const rows = (ev.DaylistGenerated ?? []).filter((r) => r.title && r.title.toLowerCase() !== 'daylist');
  if (rows.length < 3) return null;
  const termsOf = (r) => (Array.isArray(r.terms) ? r.terms.map((x) => String(x).trim().toLowerCase()).filter(Boolean) : []);
  const terms = new Map();
  for (const r of rows) for (const x of termsOf(r)) terms.set(x, (terms.get(x) ?? 0) + 1);
  const dateOfRow = (r) => (typeof r.stamp === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.stamp) ? r.stamp.slice(0, 10) : dateOf(r.t));
  const all = rows.map((r) => ({ title: r.title, date: dateOfRow(r), daypart: r.daypart ?? null, terms: termsOf(r) }));
  const parts = DAYPARTS.map((daypart) => {
    const list = all.filter((x) => x.daypart === daypart);
    const c = new Map();
    for (const x of list) for (const t of x.terms) c.set(t, (c.get(t) ?? 0) + 1);
    return { daypart, count: list.length, top: ranked(c, 3).map(([term]) => term) };
  }).filter((x) => x.count);
  // One of a kind: none of its words showed up in any other daylist.
  const seen = new Set();
  const oneOfAKind = all
    .filter((x) => x.terms.length && x.terms.every((t) => terms.get(t) === 1))
    .reverse()
    .filter((x) => !seen.has(x.title) && seen.add(x.title))
    .slice(0, 12)
    .map(({ title, date, daypart }) => ({ title, date, daypart }));
  return {
    count: all.length,
    unique: new Set(all.map((x) => x.title.toLowerCase())).size,
    terms: ranked(terms, 24).map(([term, count]) => ({ term, count })),
    byDaypart: parts,
    oneOfAKind,
    names: ranked(countBy(all, (x) => x.title)).map(([title, count]) => ({ title, count })),
    span: span(ev.DaylistGenerated),
  };
}

// ------------------------------------------------------------------ the AI DJ
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'");
export const speech = (ssml) => unescape(String(ssml ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+([,.;!?])/g, '$1').replace(/\s+/g, ' ').trim();

export function dj(ev, lib) {
  const said = ev.DJNarrationServed ?? [];
  const served = ev.DJTrackServed ?? [];
  if (!said.length && !served.length) return null;
  const seen = new Set();
  const quotes = [];
  for (const r of said) {
    const text = speech(r.text);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    quotes.push({ text, date: dateOf(r.t), position: r.position ?? null });
  }
  const artists = new Map();
  for (const r of served) {
    const artist = lib.artistOf(r.uri);
    if (artist) artists.set(artist, (artists.get(artist) ?? 0) + 1);
  }
  return {
    sessions: new Set(served.map((r) => r.decision).filter(Boolean)).size || new Set(said.map((r) => dateOf(r.t))).size,
    days: new Set([...said, ...served].map((r) => dateOf(r.t))).size,
    tracks: new Set(served.map((r) => r.uri).filter(Boolean)).size,
    quotes: quotes.slice(-12),
    topArtists: ranked(artists, 5).map(([name, count]) => ({ name, count })),
    span: span([...said, ...served].sort((a, b) => a.t - b.t)),
  };
}

// ------------------------------------------------------------------ lyrics and Canvas
const LYRICS_VIEW = { card: 'Lyrics card under the player', npv: 'Now playing screen', fullscreen: 'Full screen', cinema: 'Cinema mode' };

export function lyrics(ev, lib) {
  const rows = ev.MinimumLyricsCharactersSeen ?? [];
  if (rows.length < 5) return null;
  return {
    views: rows.length,
    songs: new Set(rows.map((r) => r.uri)).size,
    top: topNamed(countBy(rows, (r) => r.uri), lib),
    formats: ranked(countBy(rows, (r) => LYRICS_VIEW[r.format] ?? 'Other')).map(([label, n]) => ({ label, pct: pct(n, rows.length) })),
    span: span(rows),
  };
}

export function canvas(ev, lib) {
  const rows = (ev.CanvasState ?? []).filter((r) => r.load === 'loaded' && r.audio === 'playing' && r.uri?.startsWith('spotify:track:'));
  if (rows.length < 5) return null;
  const days = new Map();
  for (const r of rows) (days.get(r.uri) ?? days.set(r.uri, new Set()).get(r.uri)).add(dateOf(r.t));
  return {
    songs: days.size,
    top: topNamed(new Map([...days].map(([uri, d]) => [uri, d.size])), lib),
    span: span(rows),
  };
}

// ------------------------------------------------------------------ podcasts: skip 15, speed
export function podcastControls(ev) {
  const cmds = ev.ContextPlayerCommandEvent ?? [];
  const seeks = cmds.filter((r) => r.command === 'seek_to');
  const fwd = seeks.filter((r) => r.relative === 'current' && r.position > 0).length;
  const back = seeks.filter((r) => r.relative === 'current' && r.position < 0).length;
  const scrubs = seeks.length - fwd - back;
  const speeds = new Map();
  for (const r of ev.PlaybackSettingsPersistedSetting ?? []) {
    const m = /PLAYBACK_SPEED=([\d.]+)/.exec(r.settings ?? '');
    if (m) speeds.set(`${+m[1]}×`, (speeds.get(`${+m[1]}×`) ?? 0) + 1);
  }
  const ep = cmds.filter((r) => r.trackUri?.startsWith('spotify:episode:') && r.speed > 0);
  if (!seeks.length && !speeds.size) return null;
  return {
    forward: fwd,
    back,
    scrubs,
    speedChanges: ranked(speeds).map(([speed, count]) => ({ speed, count })),
    fastPct: ep.length >= 20 ? pct(ep.filter((r) => r.speed > 1).length, ep.length) : null,
    span: span(cmds),
  };
}

// ------------------------------------------------------------------ where your saves came from
function sourceLabel(view) {
  const v = String(view ?? '');
  if (/watch-feed:playlist:37i9dQZEVXb/.test(v)) return 'Release Radar';
  if (/watch-feed:playlist:37i9dQZEVXc/.test(v)) return 'Discover Weekly';
  if (/now-playing/.test(v)) return 'Now playing screen';
  if (/assisted-curation/.test(v)) return 'Suggested songs';
  if (/^spotify:playlist:/.test(v)) return 'Another playlist';
  if (/search/.test(v)) return 'Search';
  if (/album/.test(v)) return 'An album';
  if (/artist/.test(v)) return 'An artist page';
  return 'Elsewhere';
}

export function saves(ev, lib) {
  const adds = ev.AddToPlaylist ?? [];
  const coll = ev.AddedToCollection ?? [];
  if (!adds.length && !coll.length) return null;
  const songs = adds.reduce((a, r) => a + (Array.isArray(r.items) ? r.items.length : 1), 0);
  // Which of your playlists got them: the playlist holding that song, added that day (Playlist*.json).
  const where = new Map();
  for (const r of adds) {
    const day = dateOf(r.t);
    for (const uri of r.items ?? []) {
      const p = lib.playlists.find((pl) => pl.items.some((it) => it.uri === uri && (!it.added || Math.abs(Date.parse(it.added) - Date.parse(day)) <= 2 * 86_400_000)));
      if (p) where.set(p.name, (where.get(p.name) ?? 0) + 1);
    }
  }
  const sets = countBy(coll, (r) => ({ collection: 'Liked songs & albums', listenlater: 'Your Episodes', show: 'Followed shows' })[r.set] ?? null);
  return {
    playlistAdds: songs,
    playlists: new Set(adds.map((r) => r.playlist).filter(Boolean)).size,
    sources: ranked(countBy(adds, (r) => sourceLabel(r.sourceView))).map(([label, count]) => ({ label, count })),
    topPlaylists: ranked(where, 5).map(([name, count]) => ({ name, count })),
    library: ranked(sets).map(([label, count]) => ({ label, count })),
    span: span([...adds, ...coll].sort((a, b) => a.t - b.t)),
  };
}

/**
 * Everything on the "This fall" page.
 * @param {Record<string, any[]>} ev  loadTechLog().events
 * @param {ReturnType<import('./common.js').buildLibrary>} lib
 */
export function buildFall(ev, lib) {
  const window = span(ev.AudioRouteSegmentEnd) ?? span(ev.SystemVolumeControl) ?? span(ev.ExternalAccessoryRemoteInteraction);
  if (!window) return null;
  const parts = {
    outputs: outputs(ev, lib),
    buttons: buttons(ev),
    volume: volume(ev),
    daylists: daylists(ev),
    dj: dj(ev, lib),
    lyrics: lyrics(ev, lib),
    canvas: canvas(ev, lib),
    podcasts: podcastControls(ev),
    saves: saves(ev, lib),
  };
  if (!Object.values(parts).some(Boolean)) return null;
  return { window, year: +window.last.slice(0, 4), ...parts };
}
