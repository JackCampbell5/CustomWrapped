// "Behind the scenes": how Spotify itself worked for you, from the technical logs. Data used,
// how its playlists and DJ did, shuffle, notifications, time zones and your app's settings.
import { modelName } from '../normalize.js';
import { topNamed } from './fall.js';
import { radar } from './radar.js';
import { countBy, dateOf, GB, pct, playsAfter, ranked, round, span, weekOf } from './common.js';

const DAY = 86_400_000;

// ------------------------------------------------------------------ data used
export function dataUse(ev) {
  const rows = ev.Download ?? [];
  if (rows.length < 50) return null;
  const tot = { wifi: 0, cell: 0, ethernet: 0, cache: 0 };
  const byType = { music: 0, podcasts: 0, ads: 0 };
  const weeks = new Map();
  for (const r of rows) {
    const w = weeks.get(weekOf(dateOf(r.t))) ?? weeks.set(weekOf(dateOf(r.t)), { wifi: 0, cell: 0, ethernet: 0, cache: 0 }).get(weekOf(dateOf(r.t)));
    let all = 0;
    for (const k of Object.keys(tot)) {
      const b = Math.max(0, Number(r[k]) || 0);
      tot[k] += b;
      w[k] += b;
      all += b;
    }
    const type = r.contentType === 'music' ? 'music' : /show/.test(r.contentType ?? '') ? 'podcasts' : r.contentType === 'ad' ? 'ads' : null;
    if (type) byType[type] += all;
  }
  const streamed = tot.wifi + tot.cell + tot.ethernet;
  const plays = ev.RawCoreStream ?? [];
  const bitrates = countBy(ev.AudioStreamingSettingsReport ?? [], (r) => (r.bitrate > 0 ? r.bitrate : null));
  return {
    span: span(rows),
    streamedGB: GB(streamed),
    wifiGB: GB(tot.wifi),
    cellGB: GB(tot.cell),
    ethernetGB: GB(tot.ethernet),
    cacheGB: GB(tot.cache),
    fromStoragePct: pct(tot.cache, streamed + tot.cache),
    byType: Object.entries(byType)
      .filter(([, b]) => b >= 50e6)
      .map(([label, b]) => ({ label, gb: GB(b) })),
    byWeek: [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([period, w]) => ({ period, wifi: GB(w.wifi), cell: GB(w.cell), ethernet: GB(w.ethernet), cache: GB(w.cache) })),
    downloadedPct: plays.length >= 50 ? pct(plays.filter((r) => r.downloaded).length, plays.length) : null,
    bitrateKbps: bitrates.size ? ranked(bitrates)[0][0] / 1000 : null,
  };
}

// ------------------------------------------------------------------ the algorithm report card
/**
 * For songs Spotify served you (first time each), did you play them afterwards, and were they new to you?
 * @param {{uri: string, t: number}[]} served
 */
export function scorecard(served, lib) {
  const first = new Map();
  for (const s of served) if (s.uri?.startsWith('spotify:track:') && !(first.get(s.uri) <= s.t)) first.set(s.uri, s.t);
  if (!first.size) return null;
  let fresh = 0;
  let played = 0;
  let freshPlayed = 0;
  let favorites = 0;
  const finds = [];
  for (const [uri, t] of first) {
    const list = lib.playsOf(uri);
    const after = playsAfter(list, t);
    // "New to you" = no play before Spotify served it (a little slack for the play that served it).
    const isNew = list.length - after === 0 || list[0] > t - 60_000;
    if (isNew) fresh++;
    if (after) played++;
    if (isNew && after) freshPlayed++;
    if (after >= 5) favorites++;
    if (isNew && after >= 2 && lib.named(uri)) finds.push({ ...lib.named(uri), count: after });
  }
  finds.sort((a, b) => b.count - a.count);
  return { served: first.size, fresh, played, playedPct: pct(played, first.size), freshPlayed, favorites, finds: finds.slice(0, 5) };
}

export function algorithms(ev, lib) {
  const rr = (ev.ReleaseRadarServedRecs ?? []).flatMap((r) => (r.tracks ?? []).map((uri) => ({ uri, t: r.t })));
  const djs = (ev.DJTrackServed ?? []).map((r) => ({ uri: r.uri, t: r.t }));
  const dl = (ev.DaylistGenerated ?? []).flatMap((r) => (r.tracks ?? []).map((uri) => ({ uri, t: r.t })));
  const rows = [
    ['releaseRadar', 'Release Radar', rr, ev.ReleaseRadarServedRecs],
    ['dj', 'DJ', djs, ev.DJTrackServed],
    ['daylist', 'daylist', dl, ev.DaylistGenerated],
  ]
    .map(([id, label, served, src]) => {
      const card = scorecard(served, lib);
      return card && { id, label, ...card, span: span(src) };
    })
    .filter(Boolean);
  return rows.length ? rows : null;
}

// ------------------------------------------------------------------ On Repeat / Repeat Rewind over time
export function onRepeat(ev, lib) {
  const rows = ev.OnRepeatContents ?? [];
  const take = (type) => {
    const byDate = new Map();
    for (const r of rows.filter((x) => x.type === type)) byDate.set(dateOf(r.t), r.tracks ?? []);
    return [...byDate].sort(([a], [b]) => a.localeCompare(b));
  };
  const snaps = take('ON_REPEAT');
  if (snaps.length < 2) return null;
  const seen = new Map();
  snaps.forEach(([, list]) => list.forEach((uri, rank) => {
    const s = seen.get(uri) ?? seen.set(uri, { weeks: 0, best: Infinity }).get(uri);
    s.weeks++;
    s.best = Math.min(s.best, rank + 1);
  }));
  const rowsOut = [...seen]
    .filter(([uri]) => lib.named(uri))
    .sort((a, b) => b[1].weeks - a[1].weeks || a[1].best - b[1].best)
    .slice(0, 12)
    .map(([uri, s]) => ({ ...lib.named(uri), weeks: s.weeks, best: s.best, ranks: snaps.map(([, list]) => (list.indexOf(uri) >= 0 ? list.indexOf(uri) + 1 : null)) }));
  const rewind = take('BACKTRACKS');
  const rw = countBy(rewind.flatMap(([, list]) => list), (uri) => uri);
  return {
    dates: snaps.map(([d]) => d),
    size: Math.max(...snaps.map(([, l]) => l.length)),
    rows: rowsOut,
    number1s: [...new Set(snaps.map(([, l]) => l[0]))].map((uri) => lib.named(uri)).filter(Boolean),
    rewind: topNamed(rw, lib),
  };
}

// ------------------------------------------------------------------ shuffle
function contextName(uri, tracks, lib) {
  const u = String(uri ?? '');
  if (/:collection$|:collection:|^spotify:user:[^:]+:collection/.test(u)) return 'Liked Songs';
  if (u.startsWith('spotify:album:')) return 'An album';
  if (u.startsWith('spotify:artist:')) return 'An artist';
  // Match your own playlists (Playlist*.json) by the songs they hold.
  let best = null;
  for (const p of lib.playlists) {
    const set = new Set(p.items.map((x) => x.uri));
    let hit = 0;
    for (const t of tracks) if (set.has(t)) hit++;
    const score = tracks.size ? hit / tracks.size : 0;
    if (score >= 0.5 && (!best || score > best.score)) best = { name: p.name, score };
  }
  if (best) return best.name;
  return u.startsWith('spotify:playlist:37i9') ? 'A Spotify playlist' : 'A playlist';
}

export function shuffle(ev, lib) {
  const rows = (ev.ShuffleSequenceEvent ?? []).filter((r) => Array.isArray(r.sequence) && r.sequence.length > 1);
  if (rows.length < 10) return null;
  const ctx = new Map();
  for (const r of rows) {
    const c = ctx.get(r.context) ?? ctx.set(r.context, { n: 0, tracks: new Set(), rows: [] }).get(r.context);
    c.n++;
    c.rows.push(r);
    for (const t of r.sequence) c.tracks.add(t);
  }
  const named = [...ctx].map(([uri, c]) => ({ uri, name: contextName(uri, c.tracks, lib), shuffles: c.n, size: c.tracks.size, rows: c.rows }));
  named.sort((a, b) => b.shuffles - a.shuffles);

  // Where the first song of a fresh shuffle came from in the list (fair shuffle = flat bars).
  const bins = Array(10).fill(0);
  for (const r of rows) {
    const orig = r.original;
    // Positions index the whole list, but Spotify logs only the first ~50 songs of each shuffle.
    const n = r.length > 0 ? r.length : null;
    if (r.firstSelected || !n || n < 10 || !Array.isArray(orig) || typeof orig[0] !== 'number' || orig[0] >= n) continue;
    bins[Math.min(9, Math.floor((orig[0] / n) * 10))]++;
  }
  // One real shuffle to draw: the latest one of your most-shuffled list (20-150 songs).
  // Only a fully logged shuffle can be drawn: every song of the list, in its new order.
  const whole = (r) => !r.firstSelected && r.length >= 20 && r.length <= 150 && r.original?.length === r.length;
  const pickFrom = named.find((c) => c.rows.some(whole)) ?? null;
  const sampleRow = pickFrom?.rows.filter(whole).at(-1);
  const smart = ev.SmartShuffleOperationResultAction ?? [];
  return {
    shuffles: rows.length,
    lists: ctx.size,
    reshuffles: rows.filter((r) => r.trigger === 'reshuffle').length,
    toggledOn: rows.filter((r) => r.trigger === 'toggled_shuffle_on').length,
    smartOn: smart.filter((r) => r.on === true).length,
    smartOff: smart.filter((r) => r.on === false).length,
    top: named.slice(0, 5).map(({ name, shuffles, size }) => ({ name, shuffles, size })),
    firstPick: bins,
    sample: sampleRow ? { name: pickFrom.name, date: dateOf(sampleRow.t), order: sampleRow.original } : null,
    span: span(rows),
  };
}

// ------------------------------------------------------------------ notifications
export function notifications(ev) {
  const got = ev.PushNotificationsReceivedV1 ?? [];
  const acts = ev.PushNotificationInteractionV1 ?? [];
  if (got.length < 10) return null;
  const s = span(got);
  const tapped = acts.filter((r) => r.type === 'PRIMARY_ACTION').length;
  const STATE = { ColdStart: 'App closed', Background: 'App in background', Foreground: 'App open' };
  return {
    received: got.length,
    perDay: round(got.length / s.days),
    tapped,
    dismissed: acts.filter((r) => r.type === 'DISMISS').length,
    tapPct: pct(tapped, got.length),
    byState: ranked(countBy(got, (r) => STATE[r.state] ?? null)).map(([label, n]) => ({ label, pct: pct(n, got.length) })),
    span: s,
  };
}

// ------------------------------------------------------------------ time zones your phone was in
const ZONE_LABEL = { 'America/New_York': 'Eastern', 'America/Chicago': 'Central', 'America/Denver': 'Mountain', 'America/Phoenix': 'Arizona', 'America/Los_Angeles': 'Pacific', 'America/Anchorage': 'Alaska', 'Pacific/Honolulu': 'Hawaii' };
export const zoneLabel = (tz) => ZONE_LABEL[tz] ?? String(tz).split('/').pop().replace(/_/g, ' ');

export function timeZones(ev, lib) {
  const votes = new Map();
  const vote = (date, tz) => {
    if (!date || !tz) return;
    const v = votes.get(date) ?? votes.set(date, new Map()).get(date);
    v.set(tz, (v.get(tz) ?? 0) + 1);
  };
  for (const r of ev.BLEDeviceDiscoverySnapshot ?? []) if (typeof r.localTime === 'string') vote(r.localTime.slice(0, 10), r.tz);
  for (const r of ev.DaylistGenerated ?? []) {
    const m = /^(\d{4}-\d{2}-\d{2}).*\[([^\]]+)\]$/.exec(r.stamp ?? '');
    if (m) vote(m[1], m[2]);
  }
  if (votes.size < 7) return null;
  const days = [...votes].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => [date, ranked(v)[0][0]]);
  const home = ranked(countBy(days, ([, tz]) => tz))[0][0];
  // Stretches away from home: same zone, gaps of up to 3 days allowed.
  const away = [];
  for (const [date, tz] of days) {
    if (tz === home) continue;
    const cur = away.at(-1);
    if (cur && cur.tz === tz && (Date.parse(date) - Date.parse(cur.last)) / DAY <= 4) cur.last = date;
    else away.push({ tz, first: date, last: date });
  }
  const stretches = away
    .map((a) => {
      const lo = Date.parse(`${a.first}T00:00:00Z`) - DAY / 2;
      const hi = Date.parse(`${a.last}T23:59:59Z`) + DAY / 2;
      const c = countBy(
        lib.streams.filter((s) => s.t >= lo && s.t <= hi),
        (s) => s.uri,
      );
      return {
        zone: zoneLabel(a.tz),
        first: a.first,
        last: a.last,
        days: (Date.parse(a.last) - Date.parse(a.first)) / DAY + 1,
        plays: [...c.values()].reduce((x, y) => x + y, 0),
        top: topNamed(c, lib),
      };
    })
    .filter((a) => a.days >= 2);
  const zones = [...new Set(days.map(([, tz]) => tz))];
  return {
    home: zoneLabel(home),
    zones: zones.map(zoneLabel),
    days: days.map(([date, tz]) => [date, zones.indexOf(tz)]),
    homeIndex: zones.indexOf(home),
    stretches,
  };
}

// ------------------------------------------------------------------ your setup
function nearbyName(brand, model, type) {
  const b = String(brand ?? '').toLowerCase();
  const m = String(model ?? '').toLowerCase();
  if (/home mini/.test(m)) return 'Google Home Mini';
  if (/google_home|google home/.test(m)) return 'Google Home';
  if (/nest/.test(m)) return 'Google Nest speaker';
  if (/cast group/.test(m)) return 'Speaker group';
  if (/chromecast|eureka/.test(m)) return 'Chromecast';
  if (/ps5|ps4|playstation/.test(m)) return 'PlayStation';
  if (/xbox/.test(m)) return 'Xbox';
  if (/roku/.test(b)) return 'Roku';
  if (/stream tv/.test(m)) return 'Google TV Streamer';
  if (/bravia/.test(m) || /^sony/.test(b)) return 'Sony TV';
  if (/^lg/.test(b)) return 'LG TV';
  if (/sharp/.test(b)) return 'Sharp TV';
  if (/samsung/.test(b)) return 'Samsung TV';
  if (/sonos/.test(b)) return 'Sonos speaker';
  if (/amazon|echo/.test(b + m)) return 'Amazon Echo';
  return { tv: 'TV', cast_video: 'Cast TV', cast_audio: 'Cast speaker', game_console: 'Game console' }[type] ?? null;
}
const DEVICE_TYPE = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet', smartwatch: 'Watch', wearable: 'Watch', tv: 'TV' };

export function setup(ev) {
  const audio = (ev.AudioSettingsReport ?? []).at(-1);
  const plays = ev.RawCoreStream ?? [];
  const devices = new Map();
  for (const r of plays) {
    if (!r.model) continue;
    const d = devices.get(r.model) ?? devices.set(r.model, { maker: r.maker, type: r.devType, plays: 0, versions: new Set(), first: r.t, last: r.t }).get(r.model);
    d.plays++;
    d.last = r.t;
    if (r.version) d.versions.add(r.version);
  }
  // Model codes with a watch-sized OS or "R9xx" Samsung codes are watches.
  const typeOf = (model, type) => (/^SM-R\d/i.test(model) ? 'Watch' : DEVICE_TYPE[type] ?? 'Device');
  const nearby = new Map();
  for (const r of ev.ConnectDeviceDiscovered ?? []) {
    const label = nearbyName(r.brand, r.model, r.type);
    if (!label || !r.id) continue;
    (nearby.get(label) ?? nearby.set(label, new Set()).get(label)).add(r.id);
  }
  const reach = ev.ConnectionInfo ?? [];
  const REACH = { wlan: 'Wi-Fi', ethernet: 'Ethernet', none: 'Offline' };
  const reachLabel = (r) => REACH[r.reach] ?? (/^[2-5]g$|cell|wwan/i.test(r.reach ?? '') ? 'Cellular' : null);
  const out = {
    audio: audio
      ? {
          crossfade: audio.crossfade ? round((audio.crossfadeMs ?? 0) / 1000, 0) : 0,
          gapless: Boolean(audio.gapless),
          normalize: Boolean(audio.normalize),
          loudness: audio.loudness ?? null,
          automix: Boolean(audio.automix),
          eq: Boolean(audio.eq),
          mono: Boolean(audio.mono),
          eqDays: new Set((ev.AudioSettingsReport ?? []).filter((r) => r.eq).map((r) => dateOf(r.t))).size,
        }
      : null,
    devices: [...devices]
      .map(([model, d]) => ({ name: modelName(model, d.maker), type: typeOf(model, d.type), plays: d.plays, pct: pct(d.plays, plays.length), updates: Math.max(0, d.versions.size - 1), first: dateOf(d.first), last: dateOf(d.last) }))
      .filter((d) => d.plays >= 5)
      .sort((a, b) => b.plays - a.plays),
    nearby: ranked(new Map([...nearby].map(([k, s]) => [k, s.size]))).map(([label, count]) => ({ label, count })),
    nearbyTotal: [...nearby.values()].reduce((a, s) => a + s.size, 0),
    connection: reach.length >= 20 ? ranked(countBy(reach, reachLabel)).map(([label, n]) => ({ label, pct: pct(n, reach.length) })) : [],
  };
  return out.audio || out.devices.length || out.nearby.length ? out : null;
}

// ------------------------------------------------------------------ playback commands
const COMMAND = { skip_to_next_track: 'Skip', play: 'Play something new', pause: 'Pause', resume: 'Resume', seek_to: 'Jump in a song', skip_to_prev_track: 'Back', add_to_queue: 'Add to queue', set_queue: 'Change the queue', set_sleep_timer: 'Sleep timer', transfer: 'Move to another device', stop: 'Stop' };

export function commands(ev) {
  const rows = (ev.ContextPlayerCommandEvent ?? []).filter((r) => r.source === 'user');
  if (rows.length < 50) return null;
  return {
    total: rows.length,
    perDay: round(rows.length / span(rows).days),
    items: ranked(countBy(rows, (r) => COMMAND[r.command] ?? null)).map(([label, count]) => ({ label, count })),
    span: span(rows),
  };
}

/** Everything on the "Behind the scenes" page. */
export function buildScenes(ev, lib) {
  const parts = {
    data: dataUse(ev),
    algorithms: algorithms(ev, lib),
    onRepeat: onRepeat(ev, lib),
    shuffle: shuffle(ev, lib),
    notifications: notifications(ev),
    timeZones: timeZones(ev, lib),
    setup: setup(ev),
    commands: commands(ev),
    radar: radar(ev, nearbyName),
  };
  return Object.values(parts).some(Boolean) ? parts : null;
}

