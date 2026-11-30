import { describe, it, expect } from 'vitest';
import { buildClock, circularMeanHour, circularDiff } from '../scripts/lib/viz/clock.js';

let seq = 0;
/** Synthetic play: `min` minutes of listening ending at `hour` on the 15th of `month`. */
function play({ year = 2030, month = 1, hour = 12, minute = 0, min = 10, kind = 'track', name = 'Song A', artist = 'Artist A' }) {
  seq++;
  const ep = kind === 'episode';
  return {
    ts: '',
    tsUtc: seq,
    date: `${year}-${String(month).padStart(2, '0')}-15`,
    year,
    month,
    dow: 1,
    hour,
    minute,
    msPlayed: min * 60000,
    kind,
    track: ep ? undefined : name,
    artist: ep ? undefined : artist,
    show: ep ? name : undefined,
    episode: ep ? 'Ep' : undefined,
    trackKey: ep ? `${name}|ep` : `${artist}|${name}`.toLowerCase(),
    artistKey: (ep ? name : artist).toLowerCase(),
  };
}
const many = (n, o) => Array.from({ length: n }, () => play(o));
const year = { id: '2030', year: 2030 };
const all = { id: 'all' };
const sum = (g) => g.reduce((n, r) => n + r.reduce((a, b) => a + b, 0), 0);
const yrs = (spec) => spec.flatMap(([y, hour, n]) => many(n, { year: y, hour, min: 30 }));

describe('circular helpers', () => {
  it('averages 23h and 1h to midnight, not noon', () => {
    expect(circularMeanHour([[23, 1], [1, 1]])).toBe(0);
    expect(circularMeanHour([[10, 3], [12, 3]])).toBeCloseTo(11, 0);
    expect(circularMeanHour([])).toBeNull();
  });
  it('signed difference wraps', () => {
    expect(circularDiff(23, 1)).toBe(2);
    expect(circularDiff(1, 23)).toBe(-2);
  });
});

describe('buildClock grid', () => {
  const plays = [
    ...many(3, { month: 1, hour: 9, min: 20 }),
    ...many(2, { month: 3, hour: 23, min: 15, name: 'Song B' }),
    ...many(2, { month: 3, hour: 23, min: 30, kind: 'episode', name: 'Show X' }),
  ];
  const c = buildClock(year, plays);
  it('has 12 monthly rings in order and sums to scope minutes', () => {
    expect(c.kind).toBe('year');
    expect(c.rings.map((r) => r.id)).toEqual(Array.from({ length: 12 }, (_, i) => `2030-${String(i + 1).padStart(2, '0')}`));
    expect(sum(c.music) + sum(c.podcast)).toBeCloseTo(60 + 30 + 60, 5);
    expect(c.music[0]).toHaveLength(24);
  });
  it('separates music and podcasts', () => {
    expect(sum(c.podcast)).toBe(60);
    expect(c.podcast[2][23]).toBe(60);
    expect(c.music[2][23]).toBe(30);
    expect(c.music[0][9]).toBe(60);
  });
  it('picks the top item per cell (track for music, show for podcasts)', () => {
    const p2 = [...many(1, { hour: 5, min: 5, name: 'Small' }), ...many(1, { hour: 5, min: 25, name: 'Big' }), ...many(1, { hour: 5, min: 9, kind: 'episode', name: 'Pod' })];
    const d = buildClock(year, p2);
    expect(d.items[d.top.music[0][5]]).toMatchObject({ n: 'Big', kind: 'tracks' });
    expect(d.items[d.top.podcast[0][5]]).toMatchObject({ n: 'Pod', kind: 'shows' });
    expect(d.top.music[0][6]).toBe(-1);
    expect(d.top.podcast[3][5]).toBe(-1);
  });
  it('orders all-time rings oldest first and centers circularly', () => {
    const d = buildClock(all, [...many(1, { year: 2022, hour: 23 }), ...many(1, { year: 2022, hour: 1 }), ...many(1, { year: 2020, hour: 12 })]);
    expect(d.kind).toBe('all');
    expect(d.rings.map((r) => r.id)).toEqual(['2020', '2022']);
    expect(d.center.music[1]).toBeCloseTo(0, 0);
    expect(d.center.music[0]).toBe(12);
    expect(d.center.podcast).toEqual([null, null]);
  });
  it('returns null for a scope without plays', () => {
    expect(buildClock(year, [])).toBeNull();
  });
});

describe('headline rules', () => {
  const mon = (spec) => spec.flatMap(([m, hour, n]) => many(n, { month: m, hour, min: 30 }));
  const months = (hourOf) => Array.from({ length: 12 }, (_, i) => [i + 1, hourOf(i + 1), 4]);
  const head = (scope, plays, kind = 'music') => buildClock(scope, plays).headline[kind];

  it('a single-month spike does not fire a step (year)', () => {
    for (const spike of [1, 6, 12]) {
      const h = head(year, mon(months((m) => (m === spike ? 23 : 14))));
      expect(h.rule).not.toBe('step');
      expect(h.text).not.toMatch(/listener|faded|quiet/);
    }
  });
  it('a sustained step fires (year, night)', () => {
    const h = head(year, mon(months((m) => (m >= 7 ? 23 : 14))));
    expect(h).toEqual({ text: 'You became a night listener in July', ringIdx: 6, rule: 'step' });
  });
  it('a sustained morning step fires', () => {
    const h = head(year, mon(months((m) => (m >= 5 ? 8 : 15))));
    expect(h).toMatchObject({ text: 'You became a morning listener in May', rule: 'step' });
  });
  it('a decline fires the faded / quiet text, naming the last ring before the drop', () => {
    const n = head(year, mon(months((m) => (m <= 6 ? 23 : 14))));
    expect(n).toEqual({ text: 'Your late nights faded after June', ringIdx: 5, rule: 'step' });
    const m = head(year, mon(months((x) => (x <= 6 ? 8 : 15))));
    expect(m.text).toBe('Your mornings went quiet after June');
  });
  it('minSide holds: too few rings on a side is not a step', () => {
    const a = head(all, yrs([[2020, 14, 4], [2021, 14, 4], [2022, 23, 4]]));
    expect(a.rule).not.toBe('step'); // three eligible years cannot give two rings on each side
    // five eligible months cannot be split 3 and 3 or more on each side, so no step in a year scope
    const y = head(year, mon([[1, 14, 4], [2, 14, 4], [3, 23, 4], [4, 23, 4], [5, 23, 4]]));
    expect(y.rule).not.toBe('step');
  });
  it('a steady linear climb fires the trend (all)', () => {
    // night share climbs 10% -> 70% in even steps
    const per = [1, 2, 3, 4, 5, 6, 7];
    const p = per.flatMap((s, i) => [...many(s, { year: 2018 + i, hour: 23, min: 30 }), ...many(10 - s, { year: 2018 + i, hour: 14, min: 30 })]);
    const h = head(all, p);
    expect(h.rule).toBe('trend');
    expect(h.text).toBe('Your nights got later every year: 70% after 10pm now, up from 10% in 2018');
    expect(h.ringIdx).toBe(6);
  });
  it('a center-hour step fires when no band moves enough', () => {
    const h = head(all, yrs([[2020, 12, 4], [2021, 12, 4], [2022, 15, 4], [2023, 15, 4]]));
    expect(h).toMatchObject({ text: 'Your listening moved 3 hours later in 2022', rule: 'shift' });
    const e = head(all, yrs([[2020, 15, 4], [2021, 15, 4], [2022, 13, 4], [2023, 13, 4]]));
    expect(e.text).toBe('Your listening moved 2 hours earlier in 2022');
  });
  it('a one-year center blip does not fire a shift', () => {
    const h = head(all, yrs([[2020, 12, 4], [2021, 12, 4], [2022, 12, 4], [2023, 15, 4], [2024, 12, 4], [2025, 12, 4]]));
    expect(h.rule).toBe('peak');
  });
  it('falls back to the peak hour', () => {
    const c = buildClock(year, many(5, { month: 6, hour: 21, min: 20 }));
    expect(c.headline.music).toEqual({ text: 'Your hour is 9pm', ringIdx: null, rule: 'peak' });
    expect(c.headline.podcast).toEqual({ text: null, ringIdx: null, rule: null });
  });
  it('ignores tiny rings (under 2% and 60 minutes)', () => {
    const p = [...yrs([[2020, 14, 40], [2022, 14, 40]]), ...many(1, { year: 2021, hour: 23, min: 5 })];
    expect(head(all, p).rule).toBe('peak');
  });
  it('works per kind', () => {
    const ep = Array.from({ length: 12 }, (_, i) => many(4, { month: i + 1, hour: i + 1 >= 7 ? 23 : 14, min: 30, kind: 'episode', name: 'S' })).flat();
    const c = buildClock(year, [...ep, ...mon(months(() => 14))]);
    expect(c.headline.podcast.text).toBe('You became a night listener in July');
    expect(c.headline.music.text).toBe('Your hour is 2pm');
  });
});

describe('insights', () => {
  it('reports peak, latest ring and the quietest waking hour', () => {
    const p = [...many(4, { year: 2020, hour: 20, min: 30 }), ...many(4, { year: 2021, hour: 1, min: 30 }), ...many(1, { year: 2021, hour: 8, min: 30 })];
    const c = buildClock(all, p);
    expect(c.insights.music.latest.label).toBe('2021');
    expect(c.insights.music.quiet.never).toBe(false);
    expect(c.insights.music.quiet.hour).toBeGreaterThanOrEqual(7);
    expect(c.insights.music.peak.share).toBeGreaterThan(0);
  });
  it('says never silent when every hour has minutes', () => {
    const p = Array.from({ length: 24 }, (_, h) => play({ month: 2, hour: h, min: 10 }));
    expect(buildClock(year, p).insights.music.quiet).toEqual({ hour: null, never: true });
  });
});
