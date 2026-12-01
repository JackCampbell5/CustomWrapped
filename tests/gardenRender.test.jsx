import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import VizFrame from '../src/explore/viz/VizFrame.jsx';
import SongGarden, { GardenChart, gardenLayout, liftGeometry } from '../src/explore/viz/SongGarden.jsx';

const BANDS = ['dawn', 'day', 'dusk', 'night', 'any'];

/** Synthetic garden data in the shape scripts/lib/viz/garden.js emits (no real songs). */
function synth(n = 110) {
  const flowers = Array.from({ length: n }, (_, i) => ({
    k: `synthetic|song-${i}`,
    n: `Synthetic Song ${i}`,
    a: i % 7 === 0 ? undefined : `Artist ${i % 9}`,
    rank: i + 1,
    streams: 400 - i * 3,
    plays: 30 + i,
    skipRate: i % 5 === 0 ? 0.4 : 0.05,
    leaf: i % 5 === 0,
    wilted: i % 11 === 3,
    band: BANDS[i % 5],
    lean: i % 5 === 4 ? 0 : 12 + (i % 9),
    hour: (i * 3.7) % 24,
    firstEver: `${2018 + (i % 9)}-0${1 + (i % 9)}-15`,
    knownDays: 100 + i * 25,
    petals: Array.from({ length: 12 }, (_, j) => (i * 5 + j * 3) % 17),
  }));
  flowers.sort((a, b) => a.firstEver.localeCompare(b.firstEver) || b.streams - a.streams);
  return {
    kind: 'year',
    petalLabels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    maxima: { streams: 400, petal: 16, knownDays: 3000 },
    insights: { oldest: flowers[0], mostSkipped: flowers[1], bands: { dawn: 2, day: 3, dusk: 4, night: 5, any: 6 } },
    headline: { text: 'A synthetic garden' },
    flowers,
  };
}

const marks = (html) => (html.match(/streams, first heard/g) ?? []).length;

describe('song garden render', () => {
  const data = synth();
  for (const sort of ['first', 'streams']) {
    for (const count of [50, 100]) {
      it(`renders ${count} flowers sorted ${sort}`, () => {
        const html = renderToString(<SongGarden data={data} sort={sort} count={count} />);
        expect(marks(html)).toBe(count);
        expect(html).toContain('<svg');
        expect(html).toContain('Any time');
        if (sort === 'first') expect(html).toContain('2018');
      });
    }
  }

  it('renders the chart alone, with front-row labels when asked', () => {
    const html = renderToString(<GardenChart data={data} count={50} sort="first" showLabels />);
    expect(marks(html)).toBe(50);
    expect(html).toContain('Synthetic Song');
    expect(marks(renderToString(<GardenChart data={data} count={50} sort="streams" columns={10} />))).toBe(50);
  });

  it('shows no name labels by default', () => {
    expect(renderToString(<GardenChart data={data} count={50} sort="streams" />)).not.toContain('<text');
  });
});

describe('garden layout', () => {
  const data = synth();
  const items = data.flowers.filter((x) => x.rank <= 100);
  for (const [W, small] of [[900, false], [360, true]]) {
    for (const sort of ['first', 'streams']) {
      it(`plants every flower inside the bed at ${W}px sorted ${sort}`, () => {
        const lay = gardenLayout({ items, maxima: data.maxima, sort, W, small });
        expect(lay.pts).toHaveLength(items.length);
        expect(lay.rows).toBeGreaterThanOrEqual(3);
        expect(lay.rows).toBeLessThanOrEqual(small ? 9 : 8);
        for (const p of lay.pts) {
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(W);
          expect(p.gy).toBeLessThan(lay.H);
          expect(Math.abs(p.lean)).toBeLessThanOrEqual(6);
        }
        expect(lay.rowIds.flat().sort((a, b) => a - b)).toEqual(items.map((_, i) => i));
        expect(gardenLayout({ items, maxima: data.maxima, sort, W, small }).pts).toEqual(lay.pts);
      });
    }
  }
  it('puts the biggest streams in front and oldest on the left', () => {
    const s = gardenLayout({ items: [...items].sort((a, b) => a.rank - b.rank), maxima: data.maxima, sort: 'streams', W: 900, small: false });
    expect(s.pts[0].r).toBe(s.rows - 1);
    expect(s.pts[items.length - 1].r).toBe(0);
    const t = gardenLayout({ items, maxima: data.maxima, sort: 'first', W: 900, small: false });
    expect(t.pts[0].x).toBeLessThan(t.pts[items.length - 1].x);
  });

  it('sizes flowers bigger on laptop and phone widths', () => {
    const d = gardenLayout({ items: items.slice(0, 50), maxima: data.maxima, sort: 'first', W: 1000, small: false });
    expect(d.cellW).toBeGreaterThanOrEqual(110);
    expect(d.cellW).toBeLessThanOrEqual(150);
    const d100 = gardenLayout({ items, maxima: data.maxima, sort: 'first', W: 1000, small: false });
    expect(d100.cellW).toBeGreaterThanOrEqual(100);
    const m = gardenLayout({ items: items.slice(0, 50), maxima: data.maxima, sort: 'first', W: 390, small: true });
    expect(m.cellW).toBeGreaterThanOrEqual(36);
  });

  it('keeps the lifted head inside the viewBox for back and front rows', () => {
    for (const [W, small] of [[1000, false], [390, true]]) {
      const lay = gardenLayout({ items: items.slice(0, 50), maxima: data.maxima, sort: 'first', W, small });
      for (const r of [0, lay.rows - 1]) {
        const i = lay.pts.findIndex((p) => p.r === r);
        const lg = liftGeometry(lay.pts[i], W, lay.H);
        expect(lg.R).toBeGreaterThan(lg.r);
        expect(lg.x - lg.R).toBeGreaterThanOrEqual(0);
        expect(lg.x + lg.R).toBeLessThanOrEqual(W);
        expect(lg.y - lg.R).toBeGreaterThanOrEqual(0);
        expect(lg.y + lg.R).toBeLessThanOrEqual(lay.H);
      }
    }
  });

  it('renders a lifted head when hovered geometry is clamped at the edge', () => {
    const lg = liftGeometry({ hx: 2, hy: 3, reach: 40, s: 1 }, 300, 200);
    expect(lg.x - lg.R).toBeGreaterThanOrEqual(0);
    expect(lg.y - lg.R).toBeGreaterThanOrEqual(0);
  });
});

describe('viz frame insight placement', () => {
  it('renders the insight below the viz, or beside it by default', () => {
    const below = renderToString(<VizFrame headline="H" insight={<p>Insight</p>} insightPlacement="below"><div>viz</div></VizFrame>);
    expect(below).toContain('data-placement="below"');
    expect(below).not.toContain('18rem');
    const side = renderToString(<VizFrame headline="H" insight={<p>Insight</p>}><div>viz</div></VizFrame>);
    expect(side).toContain('18rem');
  });
  it('uses the below placement for the garden', () => {
    expect(renderToString(<SongGarden data={synth()} />)).toContain('data-placement="below"');
  });
});
