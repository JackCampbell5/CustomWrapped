import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { VinylShelf, shelfLayout, leanFor, labelX } from '../src/explore/viz/VinylRecord.jsx';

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
});
