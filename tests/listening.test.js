// Unit tests for the "How you listen" and "Places" stats, on hand-made extended rows.
import { describe, it, expect } from 'vitest';
import { fromExtended } from '../scripts/lib/adapters.js';
import { deviceName } from '../scripts/lib/normalize.js';
import { computeListening } from '../scripts/lib/stats/listening.js';
import { computePlaces } from '../scripts/lib/stats/places.js';

let n = 0;
const row = (o = {}) => ({
  ts: `2024-06-${String(10 + Math.floor(n / 40)).padStart(2, '0')}T12:${String(n++ % 40).padStart(2, '0')}:00Z`,
  ms_played: 180000,
  master_metadata_track_name: 'Song A',
  master_metadata_album_artist_name: 'Artist A',
  master_metadata_album_album_name: 'Album A',
  spotify_track_uri: 'spotify:track:a',
  reason_start: 'trackdone',
  reason_end: 'trackdone',
  shuffle: false,
  offline: false,
  incognito_mode: false,
  platform: 'android',
  conn_country: 'US',
  ...o,
});
const plays = (rows) => rows.map(fromExtended).sort((a, b) => a.tsUtc - b.tsUtc);

describe('deviceName', () => {
  it('names phones by model while Spotify logged it, generic devices after', () => {
    expect(deviceName('Android OS 12 API 31 (samsung, SM-G991U)')).toBe('Galaxy S21');
    expect(deviceName('Android OS 8.0.0 API 26 (samsung, SAMSUNG-SM-A536U)')).toBe('Galaxy A53');
    expect(deviceName('Android OS 14 API 34 (Fakeco, FK-1)')).toBe('Fakeco FK-1');
    expect(deviceName('android')).toBe('Android phone');
    expect(deviceName('Windows 10 (10.0.19045; x64; AppX)')).toBe('Windows 10 PC');
    expect(deviceName('Partner google cast;Google_Home_Mini;;2.0')).toBe('Google Home Mini');
    expect(deviceName('web_player chrome ;chrome 71.0;desktop')).toBe('Web player');
  });
});

describe('computeListening', () => {
  const ps = plays([
    row({ reason_start: 'clickrow' }),
    row({ reason_start: 'clickrow' }),
    row({ reason_start: 'trackdone', reason_end: 'fwdbtn', ms_played: 4000, master_metadata_track_name: 'Song B', spotify_track_uri: 'spotify:track:b' }),
    row({ reason_start: 'fwdbtn', reason_end: 'fwdbtn', ms_played: 20000, master_metadata_track_name: 'Song B', spotify_track_uri: 'spotify:track:b', shuffle: true }),
    row({ reason_start: 'backbtn', shuffle: true }),
    row({ reason_start: 'backbtn', reason_end: 'endplay', offline: true }),
    row({ reason_start: 'remote', reason_end: 'remote', incognito_mode: true, platform: 'Windows 10 (10.0.19045; x64)' }),
  ]);
  const L = computeListening(ps, { by: 'month' });

  it('groups why songs started and ended', () => {
    expect(L.starts.map((g) => [g.id, g.count])).toEqual([
      ['picked', 2],
      ['next', 1],
      ['skippedTo', 1],
      ['back', 2],
      ['remote', 1],
    ]);
    expect(L.ends.find((g) => g.id === 'skipped').count).toBe(2);
    expect(L.picked.top[0]).toMatchObject({ name: 'Song A', count: 2 });
    expect(L.wentBack[0]).toMatchObject({ name: 'Song A', count: 2 });
    expect(L.remote.plays).toBe(1);
  });

  it('measures how long you wait before skipping', () => {
    expect(L.skips.count).toBe(2);
    expect(L.skips.medianSeconds).toBe(20); // 4s and 20s; the upper middle
    expect(L.skips.buckets.map((b) => b.count)).toEqual([1, 0, 1, 0, 0]);
  });

  it('compares skipping on and off shuffle', () => {
    expect(L.shuffle.pct).toBe(28.6); // 2 of 7
    expect(L.shuffle.skipRateOn).toBe(50);
    expect(L.shuffle.byPeriod).toEqual([{ period: '2024-06', pct: 28.6, plays: 7 }]);
  });

  it('counts devices, offline, private and video plays', () => {
    expect(L.devices.count).toBe(2);
    expect(L.devices.byPeriod.families).toEqual(['Android', 'Windows']);
    expect(L.offline.plays).toBe(1);
    expect(L.private.plays).toBe(1);
    expect(L.video.plays).toBe(0);
  });

  it('is null without extended history', () => {
    expect(computeListening([], { by: 'year' })).toBe(null);
  });
});

describe('computePlaces', () => {
  const ps = plays([
    row({ ts: '2024-07-01T12:00:00Z', ms_played: 3_600_000 }), // most listening is at home
    row({ ts: '2024-07-05T12:00:00Z', conn_country: 'IS', ms_played: 240000 }),
    row({ ts: '2024-07-09T12:00:00Z', conn_country: 'IS', ms_played: 240000, master_metadata_track_name: 'Beach Song', spotify_track_uri: 'spotify:track:c' }),
    row({ ts: '2024-07-09T13:00:00Z', conn_country: 'IS', ms_played: 240000, master_metadata_track_name: 'Beach Song', spotify_track_uri: 'spotify:track:c' }),
    row({ ts: '2024-07-20T12:00:00Z' }),
    row({ ts: '2024-09-01T12:00:00Z', conn_country: 'FR', ms_played: 60000 }), // too little listening to be a trip
    row({ ts: '2024-09-02T12:00:00Z', conn_country: 'ZZ' }), // placeholder -> home
  ]);
  const P = computePlaces(ps);

  it('finds home and the countries', () => {
    expect(P.home).toEqual({ code: 'US', name: 'United States' });
    expect(P.countries.map((c) => c.code)).toEqual(['US', 'IS', 'FR']);
  });

  it('groups plays abroad into trips with a soundtrack', () => {
    expect(P.trips).toHaveLength(1);
    expect(P.trips[0]).toMatchObject({ code: 'IS', name: 'Iceland', start: '2024-07-05', end: '2024-07-09', days: 5, plays: 3 });
    expect(P.trips[0].topTracks[0]).toMatchObject({ name: 'Beach Song', count: 2 });
  });

  it('uses the home it is given (so a year spent abroad still counts as a trip)', () => {
    const away = computePlaces(ps.filter((p) => p.country === 'IS'), { home: 'US' });
    expect(away.home.code).toBe('US');
    expect(away.trips).toHaveLength(1);
  });
});
