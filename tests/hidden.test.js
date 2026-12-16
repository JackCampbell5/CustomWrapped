// Hidden songs (data/hidden.local.json): never named anywhere, but still counted in totals and for
// their artist. Runs the full pipeline on the synthetic fixtures with and without a hidden list.
import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRaw } from '../scripts/lib/load.js';
import { preparePlays, buildOutputs } from '../scripts/lib/pipeline.js';
import { buildViz } from '../scripts/lib/viz/index.js';
import { collectTargets } from '../scripts/lib/enrich.js';
import { applyHidden, parseHidden } from '../scripts/lib/hidden.js';
import { buildLibrary } from '../scripts/lib/techlog/common.js';
import { itemKey } from '../scripts/lib/normalize.js';

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const opts = { now: new Date('2026-01-01T00:00:00Z'), minYearSpanDays: 0 };

// "Segfault Serenade" is the fixtures' #1 song and its artist's first play; "Retro Fake" is stream #1.
// Odd casing and spacing on purpose: matching is normalized.
const HIDDEN = parseHidden([
  { artist: 'null pointer', track: 'SEGFAULT  serenade' },
  { artist: 'Mock Turtle', track: 'Retro Fake' },
  { artist: 'Nobody', track: 'Not In The Fixtures' },
]);
const NAMES = ['Segfault Serenade', 'Retro Fake'];

let base;
let hid;
let prepared;
let viz;

function build(hidden) {
  const raw = loadRaw(fixtures);
  const p = preparePlays(raw, { hidden });
  return { prepared: p, out: buildOutputs(p, raw, opts) };
}

beforeAll(() => {
  base = build([]).out;
  ({ prepared, out: hid } = build(HIDDEN.entries));
  viz = buildViz(prepared, hid);
});

describe('hidden list', () => {
  it('reports matched plays and entries that matched nothing', () => {
    expect(HIDDEN.errors).toEqual([]);
    expect(prepared.report.hidden.plays).toBeGreaterThan(0);
    expect(prepared.report.hidden.unmatched).toEqual([{ artist: 'Nobody', track: 'Not In The Fixtures' }]);
  });

  it('rejects entries without both artist and track', () => {
    const { entries, errors } = parseHidden([{ artist: 'A' }, { track: 'B' }, { artist: 'A', track: 'B' }]);
    expect(entries).toHaveLength(1);
    expect(errors).toHaveLength(2);
  });

  it('never names a hidden song in any output, viz file or Spotify lookup', () => {
    for (const name of NAMES) {
      expect(JSON.stringify(base)).toContain(name); // sanity: the fixtures do name it without the list
      expect(JSON.stringify(hid)).not.toContain(name);
      expect(JSON.stringify(viz)).not.toContain(name);
    }
    const targets = collectTargets(prepared.plays, hid.stats);
    expect([...targets.tracks.values()].some((t) => NAMES.includes(t.name))).toBe(false);
  });

  it('keeps totals and artist credit, and moves the next song up', () => {
    for (const id of Object.keys(base.stats)) {
      expect(hid.stats[id].totals).toEqual(base.stats[id].totals);
      expect(hid.stats[id].top.artists).toEqual(base.stats[id].top.artists);
    }
    expect(base.stats.all.top.tracks.byPlays[0].name).toBe('Segfault Serenade');
    expect(hid.stats.all.top.tracks.byPlays[0].name).toBe(base.stats.all.top.tracks.byPlays[1].name);
    // "Core Dump" is an album, not a single titled like the song, so it still counts.
    expect(hid.stats.all.top.albums).toEqual(base.stats.all.top.albums);
  });

  it('keeps the date and artist of one-off mentions but drops the song', () => {
    const first = hid.history.milestones.find((m) => m.kind === 'streams' && m.n === 1);
    expect(first).toMatchObject({ date: '2024-06-15', artist: 'Mock Turtle' });
    expect(first.name).toBeUndefined();
    expect(hid.stats.all.topArtist.firstPlayEver).toEqual({ date: '2024-08-01' });
  });
});

describe('applyHidden', () => {
  it('keeps a hidden single out of albums, but not a hidden album track', () => {
    const play = (track, album) => ({ kind: 'track', artist: 'A', track, album, trackKey: itemKey('A', track) });
    const single = play('Song', 'Song');
    const albumTrack = play('Other', 'Big Album');
    applyHidden([single, albumTrack], parseHidden([{ artist: 'A', track: 'Song' }, { artist: 'A', track: 'Other' }]).entries);
    expect(single).toMatchObject({ hidden: true, hideAlbum: true });
    expect(albumTrack.hidden).toBe(true);
    expect(albumTrack.hideAlbum).toBeUndefined();
  });

  it('never flags podcast episodes', () => {
    const ep = { kind: 'episode', show: 'A', episode: 'Song', trackKey: itemKey('A', 'Song') };
    applyHidden([ep], parseHidden([{ artist: 'A', track: 'Song' }]).entries);
    expect(ep.hidden).toBeUndefined();
  });
});

describe('technical logs', () => {
  it('never names a hidden song, but still knows its artist', () => {
    const uri = 'spotify:track:hidden0000000000000001';
    const raw = { streaming: [{ rows: [{ ts: '2025-10-01T12:00:00Z', ms_played: 60_000, spotify_track_uri: uri, master_metadata_track_name: 'Song', master_metadata_album_artist_name: 'A' }] }] };
    const lib = buildLibrary(raw, { hiddenKeys: new Set([itemKey('A', 'Song')]) });
    expect(lib.named(uri)).toBeNull();
    expect(lib.artistOf(uri)).toBe('A');
    expect(buildLibrary(raw).named(uri)).toMatchObject({ name: 'Song', artist: 'A' });
  });
});
