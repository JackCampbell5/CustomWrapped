import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { VinylShelf, shelfLayout, leanFor, labelX, shelfIndexAt, makeGeo } from '../src/explore/viz/VinylRecord.jsx';

const shelf = Array.from({ length: 9 }, (_, i) => ({
  year: 2018 + i,
  totalMin: 6000 + i * 500,
  activeDays: 300,
  album: i % 3 === 0 ? null : { k: `alb${i}`, n: `Album ${i}`, a: `Artist ${i}` },
  headline: { text: `Headline ${i}` },
}));

describe('vinyl shelf', () => {
  it('renders 9 sleeves on the server', () => {
    const html = renderToString(<VinylShelf data={{ kind: 'all', shelf }} />);
    expect(html.match(/ record, /g)).toHaveLength(9);
    expect(html).toContain('Show as table');
    expect(html).not.toContain('shelf-label');
    expect(html).not.toContain('shelf-caption');
  });
  it('layout overlaps to fit, then scrolls at the minimum slice', () => {
    const a = shelfLayout(900, 9);
    expect(a.scroll).toBe(false);
    expect(a.step).toBeLessThanOrEqual(a.s * 0.7);
    const b = shelfLayout(300, 40);
    expect(b.scroll).toBe(true);
    expect(b.step).toBeCloseTo(b.s * 0.2);
  });
  it('label x is clamped inside the shelf at the first and last sleeve', () => {
    const lay = shelfLayout(900, 9);
    const w = 256;
    const first = labelX(lay.shift + lay.s / 2, w, lay.width);
    const last = labelX(lay.shift + 8 * lay.step + lay.s / 2, w, lay.width);
    expect(first - w / 2).toBeGreaterThanOrEqual(0);
    expect(last + w / 2).toBeLessThanOrEqual(lay.width);
    expect(labelX(lay.width / 2, w, lay.width)).toBe(lay.width / 2);
  });
  it('lean is deterministic and 2-4 degrees', () => {
    for (let i = 0; i < 9; i++) {
      const d = leanFor(2018 + i, i);
      expect(Math.abs(d)).toBeGreaterThanOrEqual(2);
      expect(Math.abs(d)).toBeLessThanOrEqual(4.1);
      expect(d).toBe(leanFor(2018 + i, i));
    }
  });
  it('index from pointer x uses the unshifted layout and is null outside the track', () => {
    const lay = shelfLayout(900, 9);
    const left = (i) => lay.shift + i * lay.step;
    expect(shelfIndexAt(lay.shift - 1, lay, 9)).toBeNull();
    expect(shelfIndexAt(left(8) + lay.s + 1, lay, 9)).toBeNull();
    expect(shelfIndexAt(left(0) + 1, lay, 9)).toBe(0);
    // the later sleeve is on top where two overlap
    expect(shelfIndexAt(left(3) + 1, lay, 9)).toBe(3);
    expect(shelfIndexAt(left(3) - 1, lay, 9)).toBe(2);
    expect(shelfIndexAt(left(8) + lay.s - 1, lay, 9)).toBe(8);
  });
});

describe('vinyl record geometry', () => {
  const mk = (year) => {
    const out = [];
    for (let m = 0; m < 12; m++) {
      const dim = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
      for (let d = 1; d <= dim; d++) out.push({ d: `${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
    }
    return out;
  };
  for (const year of [2023, 2024]) {
    it(`one turn per month, January outermost, December innermost (${year})`, () => {
      const days = mk(year);
      const g = makeGeo(560, days);
      expect(g.centers).toHaveLength(days.length);
      const ang = (i) => {
        const [x, y] = g.at(i, 0);
        return Math.atan2(x - g.c, g.c - y); // 0 = 12 o'clock
      };
      const rad = (i) => Math.hypot(...g.at(i, 0).map((v) => v - g.c));
      const firsts = days.map((d, i) => (d.d.endsWith('-01') ? i : -1)).filter((i) => i >= 0);
      expect(firsts).toHaveLength(12);
      firsts.forEach((i) => expect(Math.abs(ang(i))).toBeLessThan(1e-9));
      for (let k = 1; k < 12; k++) expect(rad(firsts[k])).toBeLessThan(rad(firsts[k - 1]));
      expect(rad(firsts[0])).toBeCloseTo(g.rOuter);
      const last = days.length - 1;
      expect(days[last].d).toBe('12-31');
      const [ex, ey] = g.at(last, 1); // end of the groove: back at 12 o'clock, innermost
      expect(Math.abs(ex - g.c)).toBeLessThan(1e-9);
      expect(g.c - ey).toBeCloseTo(g.rInner);
      expect(Math.max(...g.centers.map(([x, y]) => Math.hypot(x - g.c, y - g.c)))).toBeLessThan(g.rOuter);
      expect(Math.min(...g.centers.map(([x, y]) => Math.hypot(x - g.c, y - g.c)))).toBeGreaterThan(g.rInner);
      // Dec 31's center is the innermost of all
      const rs = g.centers.map(([x, y]) => Math.hypot(x - g.c, y - g.c));
      expect(rs[last]).toBe(Math.min(...rs));
    });
  }
  it('February has 29 days in a leap year', () => {
    expect(mk(2024)).toHaveLength(366);
    expect(mk(2023)).toHaveLength(365);
  });
});
