import { describe, it, expect } from 'vitest';
import { colorFor, colorForKey, contrast } from '../src/lib/color.js';
import { gradientHues, hash } from '../src/lib/hash.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hueOf = ([r, g, b]) => {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const circ = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe('hash', () => {
  it('is FNV-1a (known vectors)', () => {
    expect(hash('')).toBe(2166136261);
    expect(hash('a')).toBe(0xe40c292c);
  });
  it('derives hues in range', () => {
    const { h1, h2, angle } = gradientHues('synthetic seed');
    expect(h1).toBeGreaterThanOrEqual(0);
    expect(h1).toBeLessThan(360);
    expect(gradientHues('synthetic seed')).toEqual({ h1, h2, angle });
  });
});

describe('colorFor', () => {
  it('is deterministic', () => {
    const item = { name: 'Alpha', artist: 'Beta' };
    expect(colorFor(item, 'tracks')).toEqual(colorFor({ ...item }, 'tracks'));
    expect(colorForKey('x')).toEqual(colorForKey('x'));
  });

  it('hue matches the gradient art hue for the same seed', () => {
    for (const key of ['seed-one', 'seed-two', 'another|key', 'q']) {
      const { h1 } = gradientHues(key);
      expect(circ(hueOf(rgb(colorForKey(key).base)), h1)).toBeLessThan(2);
      expect(colorFor({ k: key }, 'tracks').base).toBe(colorForKey(key).base);
    }
  });

  it('text color has WCAG contrast >= 4.5 on base', () => {
    for (let i = 0; i < 400; i++) {
      const c = colorForKey(`item-${i}`);
      const txt = c.text === '#fff' ? [255, 255, 255] : [17, 17, 17];
      expect(contrast(rgb(c.base), txt)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('prefers a palette from art.json when present', () => {
    const art = { artists: { 'some name': { palette: '#336699' } } };
    expect(colorFor({ name: 'Some Name' }, 'artists', art).base).toBe('#336699');
    expect(colorFor({ name: 'Other' }, 'artists', art).base).toBe(colorFor({ name: 'Other' }, 'artists').base);
  });
});
