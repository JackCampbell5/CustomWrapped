// Unit tests for "Your history" on hand-made extended rows.
import { describe, it, expect } from 'vitest';
import { fromExtended } from '../scripts/lib/adapters.js';
import { buildGlobals } from '../scripts/lib/aggregate.js';
import { computeHistory } from '../scripts/lib/stats/history.js';

const row = (ts, track = 'Song A', artist = 'Artist A', ms = 180000) => ({
  ts,
  ms_played: ms,
  master_metadata_track_name: track,
  master_metadata_album_artist_name: artist,
  spotify_track_uri: `spotify:track:${track.replace(/\W/g, '')}`,
  reason_start: 'trackdone',
  reason_end: 'trackdone',
  platform: 'android',
  conn_country: 'US',
});

const rows = [
  // 2020: Song A x4, Artist B once
  row('2020-03-01T15:00:00Z'),
  row('2020-03-02T15:00:00Z'),
  row('2020-03-03T15:00:00Z'),
  row('2020-12-20T15:00:00Z', 'Jingle', 'Artist B'),
  // 2021: Artist B takes over; Jingle again at the holidays
  row('2021-06-01T15:00:00Z', 'Song B', 'Artist B'),
  row('2021-06-02T15:00:00Z', 'Song B', 'Artist B'),
  row('2021-12-10T15:00:00Z', 'Jingle', 'Artist B'),
  // 2022: Song A comes back after more than a year, three plays in two months
  row('2022-05-01T15:00:00Z'),
  row('2022-05-02T15:00:00Z'),
  row('2022-06-01T15:00:00Z'),
  row('2022-12-24T15:00:00Z', 'Jingle', 'Artist B'),
];
const plays = rows.map(fromExtended).sort((a, b) => a.tsUtc - b.tsUtc);
const h = computeHistory(plays, { globals: buildGlobals(plays) });

describe('computeHistory', () => {
  it('builds a year-by-year timeline', () => {
    expect(h.years).toEqual([2020, 2021, 2022]);
    expect(h.timeline.map((t) => t.topArtists[0].name)).toEqual(['Artist A', 'Artist B', 'Artist A']);
    expect(h.timeline[1]).toMatchObject({ year: 2021, streams: 3, newArtistCount: 0 });
    expect(h.timeline[0].topTrack).toMatchObject({ name: 'Song A', plays: 3 });
  });

  it('finds comebacks after a year or more of silence', () => {
    expect(h.comebacks).toHaveLength(1);
    expect(h.comebacks[0]).toMatchObject({ name: 'Song A', wentQuiet: '2020-03-03', cameBack: '2022-05-01', playsBefore: 3, playsAfter: 3 });
    expect(h.comebacks[0].gapDays).toBe(789);
  });

  it('marks milestones from the first stream', () => {
    expect(h.milestones[0]).toMatchObject({ kind: 'streams', n: 1, date: '2020-03-01', name: 'Song A' });
  });

  it('keeps one top song per date for "on this day"', () => {
    expect(h.onThisDay['03-01']).toEqual([{ year: 2020, name: 'Song A', artist: 'Artist A', uri: 'spotify:track:SongA', plays: 1 }]);
  });

  it('builds artist arcs with minutes per year', () => {
    const b = h.arcs.find((a) => a.name === 'Artist B');
    expect(b.minutes).toEqual([3, 9, 3]);
    expect(b.peakYear).toBe(2021);
  });

  it('is null without any streams', () => {
    expect(computeHistory([], { globals: buildGlobals([]) })).toBe(null);
  });
});
