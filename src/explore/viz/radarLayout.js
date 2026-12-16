// Geometry for "Spotify's radar" (Behind the scenes). Pure functions, so the dots, the highlight
// badges and the saved image always land in the same place.
//
// Angle: time of day first seen, midnight at the top, clockwise.
// Distance (0 = centre, 1 = edge):
//   near radar  -> how many times Spotify logged it ("seen once" is the outer band)
//   Bluetooth   -> signal strength (strong = close to the centre)

/** Deterministic 0..1 noise from an index and a salt, so the picture is the same on every render. */
export function noise(i, salt = 0) {
  let h = (i + 1) * 374761393 + salt * 668265263;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export const ONCE_AT = 0.7;
const LOG_MAX = Math.log(999);

/** Where "seen n times" sits (n >= 2). n - 1 puts 2x right at the seen-once edge; the power < 1 gives low counts more room. */
export const seenT = (n) => ONCE_AT * Math.max(0, 1 - Math.min(1, Math.log(Math.max(1, n - 1)) / LOG_MAX) ** 0.6);

/** Distance for a count: seen once spreads evenly (by area) over the outer band; more often, inside it. */
export function seenDistance(n, i) {
  const u = noise(i, 1);
  if (n <= 1) return Math.sqrt(ONCE_AT ** 2 + u * (1 - ONCE_AT ** 2));
  const a = seenT(n);
  const b = seenT(n + 1);
  return b + u * (a - b) * 0.9;
}

export const SIGNAL = { near: -40, far: -100 };
/** Distance for a Bluetooth signal (dBm): -40 or stronger at the centre, -100 or weaker at the edge. */
export const signalT = (rssi) => Math.min(1, Math.max(0, (SIGNAL.near - rssi) / (SIGNAL.near - SIGNAL.far)));
export const signalDistance = (rssi, i) => Math.min(1, Math.max(0, signalT(rssi) + (noise(i, 1) - 0.5) * 0.012));

/** Rough, human words for a signal strength. */
export const signalWord = (rssi) => (rssi >= -55 ? 'very close' : rssi >= -70 ? 'close' : rssi >= -85 ? 'nearby' : 'far away');

/** Angle in degrees for a minute of the day, nudged a little so same-minute dots don't stack. */
export const angleOf = (minute, i, spread = 0.8) => (minute / 1440) * 360 + (noise(i, 2) - 0.5) * 2 * spread;

export function polar(cx, cy, angle, r) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

/** "8:02am" for a minute of the day. */
export function clockOf(minute) {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
}

/** ISO date `days` after `first` ("2026-06-16"). */
export function dayAfter(first, days) {
  return new Date(Date.parse(`${first}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Dot radius for "seen n times" on the Bluetooth radar (1x small, 8x clearly bigger). */
export const bleSize = (n) => 2.2 + 2.1 * Math.sqrt(Math.max(0, n - 1));
