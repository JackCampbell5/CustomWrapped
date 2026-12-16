// Helpers shared by the technical-log stats.
import { STREAM_MS } from '../config.js';
import { localParts, daysBetween, addDays, dowOfDate } from '../time.js';
import { itemKey } from '../normalize.js';

export const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
export const pct = (a, b) => (b ? round((a / b) * 100) : 0);
export const GB = (bytes) => round(bytes / 1e9, 2);

/** Count rows by key (null keys skipped). */
export function countBy(rows, keyOf) {
  const m = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    if (k != null) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}
/** A Map's entries, biggest value first. */
export const ranked = (m, n = Infinity) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);

export const dateOf = (t) => localParts(t).date;

/** First and last local date of some rows (rows are sorted by time). */
export function span(rows) {
  if (!rows?.length) return null;
  const first = dateOf(rows[0].t);
  const last = dateOf(rows.at(-1).t);
  return { first, last, days: daysBetween(first, last) + 1 };
}

/** Monday of the week a local date falls in ("2026-09-07"). */
export function weekOf(date) {
  return addDays(date, -((dowOfDate(date) + 6) % 7));
}

// ------------------------------------------------------------------ audio outputs (headphones, speakers, cars)
const WRAP = /^(?:Headphones|Headset Earphone|Headset Microphone|Headset|Earphones?|Speakers?|Line Out)\s*\((.+)\)$/i;
const SOUND_CARD = /realtek|high definition audio|intel\b|conexant|cirrus|\bsst\b/i;

/** A readable name for an audio output, merging the forms Windows and Android give the same device. */
export function outputName(name, routeType, devType) {
  if (!name) {
    if (routeType === '2' || routeType === 'built-in') return devType === 'tablet' ? 'Tablet speaker' : devType === 'desktop' ? 'Computer speakers' : 'Phone speaker';
    return null;
  }
  const s = String(name).trim();
  if (/display audio/i.test(s)) return 'External display';
  const m = WRAP.exec(s);
  if (m) {
    if (SOUND_CARD.test(m[1])) return /^speakers?/i.test(s) ? 'Laptop speakers' : 'Wired headphones';
    return m[1].trim();
  }
  if (/^\d+$/.test(s)) return 'Unnamed Bluetooth device';
  return s;
}

const CAR = /camry|corolla|rav4|toyota|honda|handsfreelink|\bford\b|\bsync\b|uconnect|carplay|android auto|\bcar\b|chevrolet|nissan|subaru|hyundai|\bkia\b|mazda|\bbmw\b|\baudi\b|lexus|jeep|tesla|volvo/i;
const SPEAKER = /speaker|\bmotion\b|\bflip\b|\bcharge\b|boom|soundlink|sonos|\becho\b|\bhome\b|soundbar|\bjbl go\b/i;

/** headphones | speaker | phone | computer | car | display | other */
export function outputKind(label) {
  if (/^(phone|tablet) speaker$/i.test(label)) return 'phone';
  if (/^(laptop|computer) speakers$/i.test(label)) return 'computer';
  if (/display/i.test(label)) return 'display';
  if (CAR.test(label)) return 'car';
  if (SPEAKER.test(label)) return 'speaker';
  if (/adapter|receiver|transmitter|unnamed/i.test(label)) return 'other';
  return 'headphones';
}

/** Merge names that differ only in case; the most common spelling wins. */
export function nameMerger() {
  const spellings = new Map();
  return {
    key(label) {
      const k = label.toLowerCase();
      const s = spellings.get(k) ?? new Map();
      s.set(label, (s.get(label) ?? 0) + 1);
      spellings.set(k, s);
      return k;
    },
    label: (k) => ranked(spellings.get(k) ?? new Map([[k, 1]]))[0][0],
  };
}

// ------------------------------------------------------------------ your library: names and play times from the streaming history
/**
 * @param {{ streaming: {rows: any[]}[], playlistFiles?: any[] }} raw  from loadRaw()
 * @returns {{ named: (uri: string) => ({name: string, artist: string, uri: string} | null), playsOf: (uri: string) => number[], streams: {t: number, uri: string}[], playlists: {name: string, items: {uri: string, added: string}[]}[] }}
 */
export function buildLibrary(raw, { hiddenKeys } = {}) {
  const names = new Map();
  const plays = new Map();
  const streams = [];
  for (const f of raw.streaming ?? []) {
    for (const r of f.rows) {
      if (!r || typeof r !== 'object' || !('ts' in r)) continue;
      const track = r.spotify_track_uri;
      const ep = r.spotify_episode_uri;
      if (track && r.master_metadata_track_name && !names.has(track)) names.set(track, { name: r.master_metadata_track_name, artist: r.master_metadata_album_artist_name ?? '' });
      if (ep && r.episode_name && !names.has(ep)) names.set(ep, { name: r.episode_name, artist: r.episode_show_name ?? '', episode: true });
      const uri = track ?? ep;
      const t = Date.parse(r.ts);
      if (uri && Number.isFinite(t) && (r.ms_played ?? 0) >= STREAM_MS) {
        (plays.get(uri) ?? plays.set(uri, []).get(uri)).push(t);
        if (track) streams.push({ t, uri });
      }
    }
  }
  for (const list of plays.values()) list.sort((a, b) => a - b);
  streams.sort((a, b) => a.t - b.t);

  const playlists = [];
  for (const file of raw.playlistFiles ?? []) {
    for (const p of file?.playlists ?? []) {
      const items = [];
      for (const it of p.items ?? []) {
        const tr = it.track;
        if (!tr?.trackUri) continue;
        items.push({ uri: tr.trackUri, added: it.addedDate ?? null });
        if (!names.has(tr.trackUri) && tr.trackName) names.set(tr.trackUri, { name: tr.trackName, artist: tr.artistName ?? '' });
      }
      if (p.name && items.length) playlists.push({ name: p.name, items });
    }
  }

  return {
    // Hidden songs (data/hidden.local.json) are never named; artistOf still credits their artist.
    named: (uri) => {
      const n = uri && names.get(uri);
      return n && !(hiddenKeys?.has(itemKey(n.artist, n.name)) && !n.episode) ? { name: n.name, artist: n.artist, uri } : null;
    },
    artistOf: (uri) => (uri && names.get(uri)?.artist) || null,
    playsOf: (uri) => plays.get(uri) ?? [],
    streams,
    playlists,
  };
}

/** Plays of a song strictly after time t (binary search on the sorted list). */
export function playsAfter(list, t) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return list.length - lo;
}
