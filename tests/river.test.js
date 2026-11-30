import { describe, it, expect } from 'vitest';
import { buildRiver, erasOf, weekIndex, weekStart } from '../scripts/lib/viz/river.js';

let seq = 0;
/** Synthetic music play of `min` minutes by `artist` on `date`. */
function play(date, artist, min) {
  seq++;
  return {
    ts: '',
    tsUtc: seq,
    date,
    year: +date.slice(0, 4),
    month: +date.slice(5, 7),
    dow: 1,
    hour: 12,
    minute: 0,
    msPlayed: min * 60000,
    kind: 'track',
    track: `T${seq}`,
    artist,
    trackKey: `${artist}|t${seq}`.toLowerCase(),
    artistKey: artist.toLowerCase(),
  };
}
const ym = (i) => `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-10`;
/** Plays for `artist` in the given month indexes (0 = 2030-01), each `min` minutes. */
const months = (artist, idx, min = 30) => idx.map((i) => play(ym(i), artist, min));
const all = { id: 'all' };
const yr = { id: '2031', year: 2031 };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('binning', () => {
  it('all time spans first to last month with data, gaps included', () => {
    const r = buildRiver(all, [play('2030-11-03', 'A', 20), play('2031-02-20', 'A', 15)]);
    expect(r.kind).toBe('all');
    expect(r.bins).toEqual(['2030-11', '2030-12', '2031-01', '2031-02']);
    expect(r.series[0].values).toEqual([20, 0, 0, 15]);
  });
  it('week edges: day 7 is week 0, day 8 is week 1, Dec 31 is the last week', () => {
    expect(weekIndex('2031-01-01')).toBe(0);
    expect(weekIndex('2031-01-07')).toBe(0);
    expect(weekIndex('2031-01-08')).toBe(1);
    expect(weekIndex('2031-12-31')).toBe(52);
    expect(weekIndex('2032-12-31')).toBe(52); // leap year, day 366
    expect(weekStart(2031, 1)).toBe('2031-01-08');
    const r = buildRiver(yr, [play('2031-01-07', 'A', 10), play('2031-01-08', 'A', 20), play('2031-12-31', 'A', 30)]);
    expect(r.bins).toHaveLength(52);
    expect(r.bins[0]).toBe('2031-01-01');
    expect(r.bins[51]).toBe('2031-12-24');
    expect(r.series[0].values[0]).toBe(10);
    expect(r.series[0].values[1]).toBe(20);
    expect(r.series[0].values[51]).toBe(30);
    // Dec 30 / 31 are absorbed by bin 51, in leap years too
    const leap = buildRiver({ id: '2032', year: 2032 }, [play('2032-01-02', 'A', 5), play('2032-12-29', 'A', 6), play('2032-12-31', 'A', 7)]);
    expect(leap.bins).toHaveLength(52);
    expect(leap.series[0].values[51]).toBe(13);
  });
  it('a year spans only the first to the last week with listening', () => {
    const r = buildRiver(yr, [play('2031-06-10', 'A', 20), play('2031-06-25', 'A', 15)]);
    const w0 = weekIndex('2031-06-10');
    expect(w0).toBe(22);
    expect(r.bins).toEqual([0, 1, 2, 3].map((i) => weekStart(2031, w0 + i)));
    expect(r.series[0].values).toEqual([20, 0, 0, 15]);
    expect(r.bins).not.toContain('2031-01-01');
  });
  it('ignores podcasts and unknown tracks, and returns null when nothing is left', () => {
    const ep = { ...play('2031-03-03', 'Show', 30), kind: 'episode' };
    expect(buildRiver(yr, [ep])).toBeNull();
    expect(buildRiver(yr, [{ ...play('2031-03-03', 'A', 5), unknown: true }])).toBeNull();
  });
});

describe('top artists', () => {
  it('keeps the top 25 by minutes, ordered by total desc', () => {
    const plays = Array.from({ length: 30 }, (_, i) => play('2031-03-03', `Artist ${i}`, 100 - i));
    const r = buildRiver(yr, plays);
    expect(r.series).toHaveLength(25);
    expect(r.series[0].total).toBe(100);
    expect(r.series[24].total).toBe(76);
    expect(r.series.map((s) => s.total)).toEqual([...r.series.map((s) => s.total)].sort((a, b) => b - a));
  });
  it('series values sum to the total, and totals to the in-scope minutes', () => {
    const r = buildRiver(all, [...months('A', [0, 3], 20), ...months('B', [1], 35)]);
    for (const s of r.series) expect(s.values.reduce((n, v) => n + v, 0)).toBeCloseTo(s.total, 5);
    expect(r.series.reduce((n, s) => n + s.total, 0)).toBe(75);
  });
  it('reports peak and first / last bin', () => {
    const r = buildRiver(all, [...months('A', [0], 20), ...months('A', [2], 50), ...months('A', [5], 5)]);
    const s = r.series[0];
    expect(s.peak).toEqual({ bin: 2, min: 50 });
    expect(s.firstBin).toBe(0);
    expect(s.lastBin).toBe(5);
    expect(s.total).toBe(75);
  });
});

describe('eras', () => {
  const v = (idx) => Array.from({ length: 20 }, (_, i) => (idx.includes(i) ? 30 : 0));
  it('merges across gaps shorter than G and splits at G quiet bins', () => {
    expect(erasOf(v([1, 2, 5, 6]), 3)).toEqual([[1, 6]]); // 2 quiet bins: merged
    expect(erasOf(v([1, 2, 6, 7]), 3)).toEqual([[1, 2], [6, 7]]); // 3 quiet bins: separate
  });
  it('drops a lone bin unless it holds 25% of the total', () => {
    const a = [30, 30, 30, 0, 0, 0, 0, 10, 0, 0];
    expect(erasOf(a, 3)).toEqual([[0, 2]]); // 10 of 100 is 10%
    const b = [30, 30, 0, 0, 0, 0, 0, 0, 40, 0];
    expect(erasOf(b, 3)).toEqual([[0, 1], [8, 8]]); // 40 of 100 is 40%
  });
  it('treats bins below max(10, 5% of peak) as quiet', () => {
    expect(erasOf([1000, 0, 0, 0, 49, 49, 0, 0], 3)).toEqual([[0, 0]]); // 49 < 5% of 1000
    expect(erasOf([1000, 0, 0, 0, 60, 60, 0, 0], 3)).toEqual([[0, 0], [4, 5]]);
  });
});

describe('insights', () => {
  const plays = [...months('Steady', range(0, 9), 30), ...months('Spiky', [3], 300), ...months('Spiky', [4, 5], 20), ...months('Back', [0, 1, 6, 7], 40)];
  const r = buildRiver(all, plays);
  it('longest stream = most active bins', () => {
    expect(r.insights.longest).toMatchObject({ n: 'Steady', activeBins: 10, bins: 10 });
  });
  it('biggest spike in minutes with a multiple of the median active bin', () => {
    expect(r.insights.spike).toMatchObject({ n: 'Spiky', min: 300, bin: 3, label: '2030-04', multiple: 15 });
  });
  it('most eras needs at least two', () => {
    expect(r.insights.eras).toMatchObject({ n: 'Back', eras: 2 });
    expect(buildRiver(all, months('Solo', range(0, 3))).insights.eras).toBeNull();
  });
});

describe('headline rules', () => {
  const back = months('Back', [0, 1, 6, 7, 12, 13, 18, 19], 40); // 4 eras
  const spiky = [...months('Spiky', [3], 400), ...months('Spiky', [4, 5], 20)]; // 20x
  it('spike needs 8x the median active bin (months and weeks wording)', () => {
    const r = buildRiver(all, [...months('Spiky', [2], 200), ...months('Spiky', [3, 4, 5], 20), ...months('Pad', [10, 20], 30)]);
    expect(r.headline).toMatchObject({ rule: 'spike', k: 'spiky', text: 'Spiky took over March 2030: 10× a usual month' });
    const w = buildRiver(yr, [play('2031-03-12', 'Spiky', 200), play('2031-03-19', 'Spiky', 20), play('2031-03-26', 'Spiky', 20), play('2031-04-02', 'Spiky', 20), play('2031-09-01', 'Pad', 10)]);
    expect(w.headline.rule).toBe('spike');
    expect(w.headline.text).toBe('Spiky took over the week of Mar 12: 10× a usual week');
    // 7x does not fire
    const lo = buildRiver(all, [...months('A', [0], 140), ...months('A', [3, 6, 9], 20)]);
    expect(lo.headline.rule).toBe('fallback');
  });
  it('never-left needs 6 bins and 85% active', () => {
    const r = buildRiver(all, months('Steady', range(0, 9)));
    expect(r.headline).toMatchObject({ rule: 'never-left', k: 'steady', text: 'Steady never left: 10 of your 10 months' });
    expect(buildRiver(all, months('Steady', range(0, 4))).headline.rule).not.toBe('never-left'); // 5 bins
    expect(buildRiver(all, [...months('Part', range(0, 7)), ...months('Pad', [9], 5)]).headline.rule).not.toBe('never-left'); // 8 of 10
    expect(buildRiver(all, [...months('Part', range(0, 8)), ...months('Pad', [9], 5)]).headline.rule).toBe('never-left'); // 9 of 10
  });
  it('comeback needs 4 eras', () => {
    const r = buildRiver(all, back);
    expect(r.series[0].eras).toHaveLength(4);
    expect(r.headline).toMatchObject({ rule: 'comeback', k: 'back', text: 'Back kept coming back: 4 separate eras' });
    expect(buildRiver(all, months('Back', [0, 1, 6, 7, 12, 13], 40)).headline.rule).toBe('fallback'); // 3 eras
  });
  it('fallback reports the leader share of the top artists', () => {
    const r = buildRiver(all, [...months('Big', [0, 6], 30), ...months('Small', [3], 30)]);
    expect(r.headline.rule).toBe('fallback');
    expect(r.headline.text).toBe("Big led your river with 67% of these artists' minutes");
  });
  it('precedence: spike, then never-left, then comeback', () => {
    const steady = months('Steady', range(0, 19), 30);
    expect(buildRiver(all, [...steady, ...back, ...spiky]).headline.rule).toBe('spike');
    expect(buildRiver(all, [...steady, ...back]).headline.rule).toBe('never-left');
    expect(buildRiver(all, back).headline.rule).toBe('comeback');
  });
});
