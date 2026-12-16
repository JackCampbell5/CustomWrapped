// "Spotify's radar": what the app logged around you. Two pictures:
//   near: devices on Wi-Fi networks you joined + other people's Spotify Jam broadcasts
//   ble:  every nearby Bluetooth device it scanned
// Ids and tokens are used here only to tell one device from another. The output holds anonymous
// points (time of day, how often, signal strength, a type label) and never an id, MAC or token.
import { localParts } from '../time.js';
import { dateOf, span } from './common.js';

const DAY = 86_400_000;
const MIN_POINTS = 20;

/** Minute of the day (0-1439) on your clock. BLE rows carry the phone's own local time. */
const minuteOf = (r) => {
  if (typeof r.localTime === 'string' && /T\d\d:\d\d/.test(r.localTime)) return +r.localTime.slice(11, 13) * 60 + +r.localTime.slice(14, 16);
  const p = localParts(r.t);
  return p.hour * 60 + p.minute;
};

/** Group rows by an id: first/last row, count, distinct days. */
function track(rows, idOf, extra) {
  const m = new Map();
  for (const r of rows) {
    const id = idOf(r);
    if (id == null || id === '') continue;
    let d = m.get(id);
    if (!d) m.set(id, (d = { first: r, last: r, n: 0, days: new Set() }));
    if (r.t < d.first.t) d.first = r;
    if (r.t > d.last.t) d.last = r;
    d.n++;
    d.days.add(dateOf(r.t));
    extra?.(d, r);
  }
  return [...m.values()];
}

const BLE_TYPES = { ios_like: 'iPhone or Apple device', desktop_windows: 'Windows PC', android_tv: 'Android TV', unknown: 'Unidentified device' };

/**
 * @param {Record<string, any[]>} ev  techlog events
 * @param {(brand: any, model: any, type: any) => string|null} nameOf  Wi-Fi device label
 */
export function radar(ev, nameOf) {
  const wifiRows = ev.ConnectDeviceDiscovered ?? [];
  const userRows = ev.JamNearbyBroadcastTokenDetected ?? [];
  const bleRows = (ev.BLEDeviceDiscoverySnapshot ?? []).filter((r) => r.id);
  const all = [...wifiRows, ...userRows, ...bleRows].sort((a, b) => a.t - b.t);
  if (!all.length) return null;
  const sp = span(all);
  const t0 = Date.parse(`${sp.first}T00:00:00Z`);
  const dayIdx = (r) => Math.round((Date.parse(`${dateOf(r.t)}T00:00:00Z`) - t0) / DAY);

  // ---------------- near: Wi-Fi devices + nearby Spotify users
  const wifi = track(wifiRows, (r) => r.id);
  const users = track(userRows, (r) => r.token);
  const names = [];
  const nameIdx = (s) => (names.includes(s) ? names.indexOf(s) : names.push(s) - 1);
  // [group 0|1, minute of day first seen, first day, times logged, name index (-1 for users), days seen]
  const nearPts = [
    ...wifi.map((d) => [0, minuteOf(d.first), dayIdx(d.first), d.n, nameIdx(nameOf(d.first.brand, d.first.model, d.first.type) ?? 'Unknown device'), d.days.size]),
    ...users.map((d) => [1, minuteOf(d.first), dayIdx(d.first), d.n, -1, d.days.size]),
  ];
  const nearSrc = [...wifi, ...users];
  const near =
    nearPts.length >= MIN_POINTS
      ? {
          counts: [wifi.length, users.length],
          names,
          points: nearPts,
          highlights: pickNear(nearPts, nearSrc, names, dayIdx),
        }
      : null;

  // ---------------- ble: every Bluetooth device, by signal strength
  const ble = track(bleRows, (r) => r.id, (d, r) => {
    if (typeof r.rssi === 'number' && !(d.rssi >= r.rssi)) d.rssi = r.rssi;
    if (r.bleType && r.bleType !== 'unknown') d.type = r.bleType;
  });
  const types = [];
  const typeIdx = (s) => (types.includes(s) ? types.indexOf(s) : types.push(s) - 1);
  // [minute of day first seen, first day, times seen, strongest signal dBm, type index, days seen]
  const blePts = ble.map((d) => [minuteOf(d.first), dayIdx(d.first), d.n, Number.isFinite(d.rssi) ? d.rssi : -100, typeIdx(BLE_TYPES[d.type ?? 'unknown'] ?? BLE_TYPES.unknown), d.days.size]);
  const bleOut =
    blePts.length >= MIN_POINTS
      ? {
          count: blePts.length,
          types,
          points: blePts,
          apple: blePts.filter((p) => types[p[4]] === BLE_TYPES.ios_like).length,
          once: blePts.filter((p) => p[2] === 1).length,
          busiestDay: busiest(bleRows),
          highlights: pickBle(blePts, ble, dayIdx),
        }
      : null;

  if (!near && !bleOut) return null;
  const checks = ev.PeriodicLocationPermissionsCheck ?? [];
  const denied = checks.filter((r) => r.status && r.status !== 'GRANTED').length;
  return {
    span: sp,
    // How often the app re-checked a location permission you had not granted.
    locationChecks: denied >= 10 && denied === checks.length ? denied : null,
    near,
    ble: bleOut,
  };
}

/** The day with the most different Bluetooth devices, and how many. */
function busiest(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = dateOf(r.t);
    (by.get(k) ?? by.set(k, new Set()).get(k)).add(r.id);
  }
  let best = null;
  for (const [date, s] of by) if (!best || s.size > best.count) best = { date, count: s.size };
  return best;
}

const lastOf = (d, dayIdx) => ({ lastDay: dayIdx(d.last), lastMinute: minuteOf(d.last) });

/** Picks the best-scoring candidate not already picked (so one device can't fill two slots). */
function picker(src, dayIdx) {
  const out = [];
  const add = (idxs, score, why) => {
    const i = [...idxs].sort((a, b) => score(b) - score(a)).find((j) => !out.some((h) => h.i === j));
    if (i != null) out.push({ i, why, ...lastOf(src[i], dayIdx) });
  };
  return { out, add };
}

/** Up to three Wi-Fi devices / users worth a closer look, each with why it was picked. */
function pickNear(pts, src, names, dayIdx) {
  const { out, add } = picker(src, dayIdx);
  const wifi = pts.map((p, i) => i).filter((i) => pts[i][0] === 0);
  const users = pts.map((p, i) => i).filter((i) => pts[i][0] === 1);
  add(wifi, (i) => pts[i][3], 'Logged most often');
  // Something you probably don't own the same way: a game console, else a TV.
  const kind = (re) => wifi.filter((i) => re.test(names[pts[i][4]]));
  const consoles = kind(/playstation|xbox|console/i);
  if (consoles.length) add(consoles, (i) => pts[i][3], 'A game console on a network I joined');
  else add(kind(/tv|roku/i), (i) => pts[i][3], 'A TV on a network I joined');
  add(users, (i) => pts[i][3], 'The Spotify user near me most');
  return out;
}

/** Up to three Bluetooth devices worth a closer look. */
function pickBle(pts, src, dayIdx) {
  const { out, add } = picker(src, dayIdx);
  const idx = pts.map((p, i) => i);
  add(idx, (i) => pts[i][3] + pts[i][2] / 100, 'Closest to me');
  add(idx, (i) => pts[i][5] * 100 + pts[i][2], 'Seen on the most days');
  add(idx, (i) => pts[i][2] * 100 + pts[i][3] / 1000, 'Seen the most times');
  return out;
}
