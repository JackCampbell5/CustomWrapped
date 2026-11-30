// Per-item colors that match the item's fallback gradient art (same seed -> same hues).
// Seam for cover-art palettes: if art.json ever carries `palette` on an item's entry
// (a "#rrggbb" string or { base, light?, dark? }), pass the art.json document as `art` and it wins.
import { artKey } from './artKey.js';
import { gradientHues } from './hash.js';

function hslToRgb(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}

function rgbToHsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s * 100, l * 100];
}

const toHex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const parseHex = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
};

function luminance([r, g, b]) {
  const c = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** WCAG contrast ratio between two [r,g,b] colors. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** #fff or #111, whichever reads better on the given [r,g,b]. */
const textOn = (rgb) => (contrast(rgb, [255, 255, 255]) >= contrast(rgb, [17, 17, 17]) ? '#fff' : '#111');

function fromRgb(rgb, light, dark) {
  const [h, s, l] = rgbToHsl(rgb);
  return {
    base: toHex(rgb),
    light: light ?? toHex(hslToRgb(h, Math.max(s, 60), Math.min(l + 22, 85))),
    dark: dark ?? toHex(hslToRgb(h, s, Math.max(l - 16, 14))),
    text: textOn(rgb),
  };
}

function fromPalette(p) {
  const base = parseHex(typeof p === 'string' ? p : p?.base);
  if (!base) return null;
  const o = typeof p === 'object' ? p : {};
  return fromRgb(base, o.light && parseHex(o.light) ? o.light : undefined, o.dark && parseHex(o.dark) ? o.dark : undefined);
}

/** Color set for an arbitrary seed key (matches GradientArt for that seed). */
export function colorForKey(key) {
  const { h1 } = gradientHues(String(key || '?'));
  // Same base as the art's gradient endpoint: hsl(h1 80% 48%).
  // Nudge lightness down only when neither text color reaches 4.5:1 (mid-tone yellows/greens).
  let rgb = hslToRgb(h1, 80, 48);
  for (let l = 47; l >= 30 && best(rgb) < 4.5; l--) rgb = hslToRgb(h1, 80, l);
  return fromRgb(rgb);
}

const best = (rgb) => Math.max(contrast(rgb, [255, 255, 255]), contrast(rgb, [17, 17, 17]));

/**
 * Color set for an item, matching its fallback art.
 * @param {{k?: string, key?: string, name?: string, artist?: string}} item
 * @param {'tracks'|'artists'|'albums'|'shows'} [kind]  affects the art key (default 'artists')
 * @param {any} [art]  art.json document; its `palette` on the item's entry wins when present
 * @returns {{ base: string, light: string, dark: string, text: string }}
 */
export function colorFor(item, kind = 'artists', art = null) {
  const key = artKey(kind, { k: item?.key ?? item?.k, name: item?.name, artist: item?.artist });
  const palette = art?.[kind]?.[key]?.palette;
  const fromArt = palette ? fromPalette(palette) : null;
  return fromArt ?? colorForKey(key || item?.name);
}
