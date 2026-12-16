// Hidden songs: data/hidden.local.json (gitignored) lists songs whose NAME should never appear
// anywhere in the generated stats. Their plays still count everywhere a name isn't shown:
// minutes, streams, streaks, sessions, and their artist's totals and rank.
//
//   [ { "artist": "Some Artist", "track": "Some Song" }, ... ]
//
// Matching uses the same normalized "artist|track" key as the rest of the pipeline (case, accents,
// curly quotes and spacing don't matter), so every copy of that exact song is caught, but remixes,
// live versions etc. with a different title are not.
import fs from 'node:fs';
import { itemKey, norm } from './normalize.js';

/**
 * @param {string} file
 * @returns {{ entries: {artist: string, track: string, key: string}[], errors: string[] }}
 */
export function loadHidden(file) {
  if (!fs.existsSync(file)) return { entries: [], errors: [] };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    return { entries: [], errors: [`could not read it: ${e.message}`] };
  }
  if (!Array.isArray(data)) return { entries: [], errors: ['expected a list like [ { "artist": "...", "track": "..." } ]'] };
  return parseHidden(data);
}

/** Validate a parsed list (exported for tests). */
export function parseHidden(data) {
  const entries = [];
  const errors = [];
  data.forEach((x, i) => {
    const artist = typeof x?.artist === 'string' ? x.artist.trim() : '';
    const track = typeof x?.track === 'string' ? x.track.trim() : '';
    if (!artist || !track) errors.push(`entry ${i + 1} needs both "artist" and "track"`);
    else entries.push({ artist, track, key: itemKey(artist, track) });
  });
  return { entries, errors };
}

/**
 * Flag matching music plays in place:
 *   p.hidden     never name this song
 *   p.hideAlbum  also keep it out of album tallies, because the album is a single with the
 *                song's own title (an album entry would name it)
 * @returns {{ plays: number, unmatched: {artist: string, track: string}[] }}
 */
export function applyHidden(plays, entries) {
  if (!entries.length) return { plays: 0, unmatched: [] };
  const keys = new Set(entries.map((e) => e.key));
  const hit = new Set();
  let n = 0;
  for (const p of plays) {
    if (p.kind !== 'track' || !keys.has(p.trackKey)) continue;
    p.hidden = true;
    if (p.album && norm(p.album) === norm(p.track)) p.hideAlbum = true;
    hit.add(p.trackKey);
    n++;
  }
  return { plays: n, unmatched: entries.filter((e) => !hit.has(e.key)).map(({ artist, track }) => ({ artist, track })) };
}

/** A song that may be named: a real (not "Unknown Track") song that isn't hidden. */
export const isNamedSong = (p) => p.kind === 'track' && !p.unknown && !p.hidden;
