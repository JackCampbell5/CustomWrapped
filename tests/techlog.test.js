// Technical logs (optional extra export): loader allowlist, output naming, and the stats behind
// the "This fall" and "Behind the scenes" pages. All data here is synthetic.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTechLog } from '../scripts/lib/techlog/load.js';
import { buildLibrary, outputKind, outputName } from '../scripts/lib/techlog/common.js';
import { buttons, daylists, outputs, speech, volume } from '../scripts/lib/techlog/fall.js';
import { scorecard, shuffle, timeZones } from '../scripts/lib/techlog/scenes.js';
import { buildTechlog } from '../scripts/lib/techlog/index.js';
import { radar } from '../scripts/lib/techlog/radar.js';
import { ONCE_AT, noise, seenDistance, seenT, signalT } from '../src/explore/viz/radarLayout.js';

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const T0 = Date.parse('2026-10-01T16:00:00Z');
const at = (min) => T0 + min * 60_000;
const row = (t, o) => ({ t, model: 'FK-1', maker: 'fakeco', devType: 'mobile', version: '1.0', ...o });

const lib = buildLibrary({
  streaming: [
    {
      rows: [
        { ts: new Date(at(-10_000)).toISOString(), ms_played: 200_000, spotify_track_uri: 'spotify:track:old', master_metadata_track_name: 'Old Favorite', master_metadata_album_artist_name: 'The Placeholders' },
        { ts: new Date(at(10)).toISOString(), ms_played: 200_000, spotify_track_uri: 'spotify:track:new', master_metadata_track_name: 'Mock Beat', master_metadata_album_artist_name: 'DJ Fixture' },
        { ts: new Date(at(20)).toISOString(), ms_played: 200_000, spotify_track_uri: 'spotify:track:new', master_metadata_track_name: 'Mock Beat', master_metadata_album_artist_name: 'DJ Fixture' },
      ],
    },
  ],
  playlistFiles: [{ playlists: [{ name: 'Fixture Mix', items: Array.from({ length: 20 }, (_, i) => ({ track: { trackUri: `spotify:track:p${i}`, trackName: `Song ${i}`, artistName: 'A' } })) }] }],
});

describe('loadTechLog', () => {
  it('returns null when there are no technical logs (the build then changes nothing)', () => {
    expect(loadTechLog(fixtures)).toBe(null);
  });

  it('reads only allowlisted event types and only their listed fields', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'techlog-'));
    const base = { timestamp_utc: '2026-10-01T12:00:00Z', context_device_model: 'FK-1', context_ip_hash: 'secret' };
    fs.writeFileSync(path.join(dir, 'SystemVolumeControl.json'), JSON.stringify([{ ...base, message_volume: 0.5, message_bluetooth_mac_id: 'AA:BB:CC:DD:EE:FF' }]));
    fs.writeFileSync(path.join(dir, 'SystemVolumeControl_1.json'), JSON.stringify([{ ...base, message_volume: 0.2 }]));
    fs.writeFileSync(path.join(dir, 'AccessoryStateEvent.json'), JSON.stringify([{ ...base, message_bluetooth_mac_id: 'AA:BB' }]));
    const t = loadTechLog(dir);
    fs.rmSync(dir, { recursive: true });
    expect(Object.keys(t.events)).toEqual(['SystemVolumeControl']);
    expect(t.events.SystemVolumeControl).toHaveLength(2);
    expect(t.kinds).toBe(2);
    const text = JSON.stringify(t.events);
    expect(text).not.toContain('AA:BB');
    expect(text).not.toContain('secret');
  });
});

describe('outputs', () => {
  it('names outputs the way people know them', () => {
    expect(outputName('Headphones (Fixture Buds)')).toBe('Fixture Buds');
    expect(outputName('Speakers (Realtek(R) Audio)')).toBe('Laptop speakers');
    expect(outputName('Headphones (Realtek(R) Audio)')).toBe('Wired headphones');
    expect(outputName(null, '2', 'mobile')).toBe('Phone speaker');
    expect(outputName('12345')).toBe('Unnamed Bluetooth device');
    expect(outputKind('TOYOTA Camry')).toBe('car');
    expect(outputKind('Soundcore Motion B')).toBe('speaker');
    expect(outputKind('Fixture Buds')).toBe('headphones');
    expect(outputKind('Phone speaker')).toBe('phone');
  });

  it('counts songs per output, merges spellings, and finds each one’s top song', () => {
    const ends = [];
    const streams = [];
    for (let i = 0; i < 60; i++) {
      const name = i < 40 ? (i % 2 ? 'Fixture Buds' : 'Headphones (Fixture Buds)') : null;
      ends.push(row(at(i * 4), { reason: 'end_song', route: name, routeType: name ? '8' : '2' }));
      streams.push(row(at(i * 4) - 500, { uri: 'spotify:track:new', ms: 180_000 }));
    }
    ends.push(row(at(500), { reason: 'route_change', prevRoute: 'Fixture Buds', route: null, routeType: '2' }));
    const o = outputs({ AudioRouteSegmentEnd: ends, RawCoreStream: streams }, lib);
    expect(o.items.map((x) => [x.label, x.songs])).toEqual([
      ['Fixture Buds', 40],
      ['Phone speaker', 20],
    ]);
    expect(o.items[0].top[0]).toMatchObject({ name: 'Mock Beat', count: 40 });
    expect(o.items[0].hours).toBe(2);
    expect(o.handoffs).toEqual([{ from: 'Fixture Buds', to: 'Phone speaker', count: 1 }]);
  });
});

describe('fall stats', () => {
  it('finds what each device’s buttons are for', () => {
    const rows = [...Array(15).fill({ action: 'pause', accessory: 'Fixture Buds' }), ...Array(5).fill({ action: 'skip_to_next', accessory: 'Fixture Buds' }), ...Array(12).fill({ action: 'skip_to_next', accessory: null })].map((x, i) => row(at(i), x));
    const b = buttons({ ExternalAccessoryRemoteInteraction: rows });
    expect(b.devices[0]).toMatchObject({ label: 'Fixture Buds', signature: 'pause', signaturePct: 75 });
    expect(b.devices[1]).toMatchObject({ label: 'Watch, lock screen & apps', signature: 'skip' });
    expect(b.totals.skip).toBe(17);
  });

  it('averages volume and buckets it into the phone’s 15 steps', () => {
    const rows = Array.from({ length: 60 }, (_, i) => row(at(i), { volume: i < 40 ? 7 / 15 : 1, routeType: 'bluetooth' }));
    const v = volume({ SystemVolumeControl: rows });
    expect(v.favoriteStep).toBe(7);
    expect(v.maxed).toBe(20);
    expect(v.avg).toBe(64);
  });

  it('keeps daylist words and finds the one-of-a-kind names', () => {
    const d = daylists({
      DaylistGenerated: [
        row(at(0), { title: 'cozy fixture monday morning', terms: ['cozy', 'fixture'], daypart: 'morning' }),
        row(at(1), { title: 'cozy beats tuesday night', terms: ['cozy', 'beats'], daypart: 'night' }),
        row(at(2), { title: 'pink pilates friday night', terms: ['pink pilates'], daypart: 'night' }),
        row(at(3), { title: 'daylist', terms: [] }),
      ],
    });
    expect(d.count).toBe(3);
    expect(d.terms[0]).toEqual({ term: 'cozy', count: 2 });
    expect(d.oneOfAKind.map((x) => x.title)).toEqual(['pink pilates friday night']);
  });

  it('turns the DJ’s speech markup into plain text', () => {
    expect(speech('<speak xml:lang="en-US">Closing that one with <entity type="artist" uri="x">The Placeholders &amp; Co</entity>.</speak>')).toBe('Closing that one with The Placeholders & Co.');
  });
});

describe('behind the scenes', () => {
  it('grades served songs: new to you, played afterwards', () => {
    const card = scorecard(
      [
        { uri: 'spotify:track:new', t: at(0) },
        { uri: 'spotify:track:old', t: at(0) },
        { uri: 'spotify:track:never', t: at(0) },
      ],
      lib,
    );
    expect(card).toMatchObject({ served: 3, fresh: 2, played: 1, freshPlayed: 1 });
    expect(card.finds[0]).toMatchObject({ name: 'Mock Beat', count: 2 });
  });

  it('measures shuffle positions against the whole list, not the logged slice', () => {
    const seq = (first) => ({ context: 'spotify:playlist:fx', trigger: 'play', firstSelected: false, sequence: ['a', 'b'], original: [first, 3], length: 100 });
    const rows = Array.from({ length: 12 }, (_, i) => row(at(i), seq(i < 6 ? 5 : 95)));
    const s = shuffle({ ShuffleSequenceEvent: rows }, lib);
    expect(s.firstPick[0]).toBe(6);
    expect(s.firstPick[9]).toBe(6);
    expect(s.sample).toBe(null); // only ~2 of 100 songs logged: nothing honest to draw
  });

  it('finds time away from your home time zone', () => {
    const days = Array.from({ length: 20 }, (_, i) => new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10));
    const ev = { BLEDeviceDiscoverySnapshot: days.map((d, i) => row(at(i), { localTime: `${d}T10:00:00-04:00`, tz: i >= 5 && i < 9 ? 'America/Los_Angeles' : 'America/New_York' })) };
    const z = timeZones(ev, lib);
    expect(z.home).toBe('Eastern');
    expect(z.stretches).toMatchObject([{ zone: 'Pacific', first: days[5], last: days[8], days: 4 }]);
  });

  it('builds nothing from logs with nothing usable', () => {
    expect(buildTechlog({ events: {}, kinds: 1 }, { streaming: [] })).toBe(null);
  });
});

describe('Spotify’s radar', () => {
  const name = (brand, model) => (/ps5/i.test(model ?? '') ? 'PlayStation' : /home mini/i.test(model ?? '') ? 'Google Home Mini' : null);
  // 30 one-time Bluetooth strangers, one close repeat visitor, a speaker seen often, a console, two Jam users.
  const ev = {
    BLEDeviceDiscoverySnapshot: [
      ...Array.from({ length: 30 }, (_, i) => row(at(i * 7), { id: `AA:BB:CC:00:00:${String(i).padStart(2, '0')}`, rssi: -90, bleType: i % 2 ? 'ios_like' : 'unknown', localTime: '2026-10-01T12:00:00-04:00' })),
      ...[0, 1, 2].map((d) => row(at(d * 1440 + 5), { id: 'SECRET-MAC', rssi: -50 - d, bleType: 'unknown', localTime: '2026-10-01T12:05:00-04:00' })),
    ],
    ConnectDeviceDiscovered: [
      ...Array.from({ length: 12 }, (_, i) => row(at(i * 60), { id: 'speaker-secret-id', model: 'Google Home Mini', type: 'cast_audio' })),
      row(at(30), { id: 'console-secret-id', model: 'ps5', type: 'game_console' }),
      ...Array.from({ length: 16 }, (_, i) => row(at(i), { id: `tv-${i}`, model: 'Stream TV', type: 'tv' })),
    ],
    JamNearbyBroadcastTokenDetected: [row(at(1), { token: 'TOKEN-A' }), row(at(2), { token: 'TOKEN-A' }), row(at(3), { token: 'TOKEN-B' })],
    PeriodicLocationPermissionsCheck: Array.from({ length: 12 }, (_, i) => row(at(i), { status: 'NOT_GRANTED' })),
  };
  const r = radar(ev, name);

  it('never writes out a device id, MAC address or Jam token', () => {
    const json = JSON.stringify(r);
    for (const secret of ['SECRET-MAC', 'AA:BB:CC', 'speaker-secret-id', 'console-secret-id', 'TOKEN-A', 'TOKEN-B', 'tv-1']) expect(json).not.toContain(secret);
  });

  it('counts each device once and keeps its strongest signal', () => {
    expect(r.near.counts).toEqual([18, 2]);
    expect(r.ble.count).toBe(31);
    expect(r.ble.once).toBe(30);
    expect(r.ble.apple).toBe(15);
    expect(r.locationChecks).toBe(12);
    const repeat = r.ble.points.find((p) => p[2] === 3);
    expect(repeat[3]).toBe(-50);
    expect(repeat[5]).toBe(3); // seen on three days
  });

  it('highlights the most-logged device, a console, the closest and most-seen Bluetooth devices', () => {
    const near = r.near.highlights.map((h) => [h.why, r.near.names[r.near.points[h.i][4]] ?? 'user']);
    expect(near[0]).toEqual(['Logged most often', 'Google Home Mini']);
    expect(near[1]).toEqual(['A game console on a network I joined', 'PlayStation']);
    expect(near[2][0]).toBe('The Spotify user near me most');
    const ble = r.ble.highlights;
    expect(ble[0].why).toBe('Closest to me');
    expect(r.ble.points[ble[0].i][3]).toBe(-50);
    expect(new Set(ble.map((h) => h.i)).size).toBe(ble.length); // one device never fills two slots
  });
});

describe('radar layout', () => {
  it('puts seen-once in the outer band and more often closer in', () => {
    for (let i = 0; i < 50; i++) expect(seenDistance(1, i)).toBeGreaterThanOrEqual(ONCE_AT);
    expect(seenDistance(2, 0)).toBeLessThanOrEqual(ONCE_AT);
    expect(seenT(10)).toBeLessThan(seenT(3));
    expect(seenT(1000)).toBeCloseTo(0, 2);
  });

  it('maps strong Bluetooth signals to the middle', () => {
    expect(signalT(-40)).toBe(0);
    expect(signalT(-100)).toBe(1);
    expect(signalT(-30)).toBe(0);
    expect(signalT(-70)).toBeCloseTo(0.5);
  });

  it('is deterministic', () => {
    expect(noise(7, 1)).toBe(noise(7, 1));
    expect(noise(7, 1)).not.toBe(noise(8, 1));
  });
});
