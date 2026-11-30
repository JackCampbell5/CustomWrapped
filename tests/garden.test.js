import { describe, it, expect } from 'vitest';
import { buildGarden, bandOf, leanOf } from '../scripts/lib/viz/garden.js';
import { itemKey } from '../scripts/lib/normalize.js';

let seq = 0;
/** Synthetic music play of a song. */
function play(date, song, o = {}) {
  seq++;
  const artist = o.artist ?? `Artist ${song}`;
  const track = `Song ${song}`;
  return {
    ts: '',
    tsUtc: seq,
    date,
    year: +date.slice(0, 4),
    month: +date.slice(5, 7),
    dow: 1,
    hour: o.hour ?? 12,
    minute: o.minute ?? 0,
    msPlayed: o.ms ?? 120000,
    kind: 'track',
    track,
    artist,
    trackKey: itemKey(artist, track),
    artistKey: artist.toLowerCase(),
    skipped: o.skipped ?? false,
    ...(o.unknown ? { unknown: true } : {}),
  };
}
const many = (n, date, song, o) => Array.from({ length: n }, () => play(date, song, o));
const yr = { id: '2031', year: 2031 };
const all = { id: 'all' };
const key = (song) => itemKey(`Artist ${song}`, `Song ${song}`);
const flower = (g, song) => g.flowers.find((f) => f.k === key(song));
const outs = (ids, binged = []) => ({
  index: { scopes: ids.map((id) => ({ id })) },
  stats: Object.fromEntries(ids.map((id) => [id, { quirks: { bingedAbandoned: id === ids[0] ? binged : [] } }])),
});

describe('selection', () => {
  it('ranks by streams (30s rule), ties by minutes, and caps at 100', () => {
    const plays = [
      ...many(3, '2031-02-01', 'a', { ms: 29000 }), // under 30s: no streams, dropped
      ...many(2, '2031-02-01', 'b', { ms: 60000 }),
      ...many(2, '2031-02-01', 'c', { ms: 200000 }),
      ...many(5, '2031-02-01', 'd', { ms: 30000 }),
      play('2031-02-01', 'x', { unknown: true }),
    ];
    const g = buildGarden(yr, plays);
    expect(flower(g, 'a')).toBeUndefined();
    const byRank = [...g.flowers].sort((p, q) => p.rank - q.rank).map((f) => f.k);
    expect(byRank).toEqual([key('d'), key('c'), key('b')]);
    expect(flower(g, 'd').streams).toBe(5);
    const big = Array.from({ length: 130 }, (_, i) => play('2031-03-01', `s${i}`));
    expect(buildGarden(yr, big).flowers).toHaveLength(100);
  });
  it('ignores podcasts and returns null without songs', () => {
    expect(buildGarden(yr, [{ ...play('2031-01-01', 'a'), kind: 'episode' }])).toBeNull();
  });
});

describe('petals', () => {
  it('year scope has 12 monthly stream counts', () => {
    const g = buildGarden(yr, [...many(2, '2031-01-05', 'a'), play('2031-12-31', 'a'), play('2031-03-01', 'a', { ms: 1000 })]);
    expect(g.kind).toBe('year');
    expect(g.petalLabels).toHaveLength(12);
    expect(flower(g, 'a').petals).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  });
  it('all time has one petal per visible year, oldest first', () => {
    const plays = [play('2032-05-01', 'a'), play('2030-05-01', 'a'), play('2030-06-01', 'a'), play('2029-01-01', 'a')];
    const g = buildGarden(all, plays, outs(['2032', '2031', '2030', 'all']));
    expect(g.petalLabels).toEqual(['2030', '2032']);
    expect(flower(g, 'a').petals).toEqual([2, 1]);
    expect(flower(g, 'a').streams).toBe(4);
  });
});

describe('hour', () => {
  it('circular mean: 23h and 1h average to midnight', () => {
    const g = buildGarden(yr, [play('2031-01-01', 'a', { hour: 23 }), play('2031-01-02', 'a', { hour: 1 })]);
    expect(flower(g, 'a').hour).toBe(0);
  });
  it('band edges: dawn 5-10, day 10-17, dusk 17-22, night 22-5', () => {
    expect(bandOf(4.99)).toBe('night');
    expect(bandOf(5)).toBe('dawn');
    expect(bandOf(9.99)).toBe('dawn');
    expect(bandOf(10)).toBe('day');
    expect(bandOf(16.99)).toBe('day');
    expect(bandOf(17)).toBe('dusk');
    expect(bandOf(21.99)).toBe('dusk');
    expect(bandOf(22)).toBe('night');
  });
});

describe('lean band', () => {
  /** Background listening: `n` songs of 10 minutes each in the day band, so the scope baseline is all day. */
  const bg = (n, hour = 12, from = 0) => Array.from({ length: n }, (_, i) => play('2031-01-01', `bg${from + i}`, { hour, ms: 600000 }));
  it('leans toward the band with the largest excess over the baseline', () => {
    // baseline: 80 min day, 20 min night. Song: all night -> lift 1 / 0.2 = 5
    const g = buildGarden(yr, [...bg(8), ...bg(2, 23, 20), play('2031-01-02', 'a', { hour: 23, ms: 600000 })]);
    const f = flower(g, 'a');
    expect(f.band).toBe('night');
    expect(f.lean).toBe(73); // 100% minus the baseline's 27% night (the song is part of it)
    expect(f.hour).toBe(23);
  });
  it('4:59 counts as night and 5:00 as dawn', () => {
    const base = [...bg(5), ...bg(5, 12, 10)];
    expect(flower(buildGarden(yr, [...base, play('2031-01-02', 'a', { hour: 4, minute: 59 })]), 'a').band).toBe('night');
    expect(flower(buildGarden(yr, [...base, play('2031-01-02', 'a', { hour: 5, minute: 0 })]), 'a').band).toBe('dawn');
  });
  it('excess is the song share minus the baseline share, in points (leanOf)', () => {
    const base = { dawn: 0, day: 600, dusk: 200, night: 200 };
    expect(leanOf({ dawn: 0, day: 0, dusk: 0, night: 10 }, 10, base, 1000)).toEqual({ band: 'night', lean: 80 });
    // 50/50 day / dusk: excess day -10, dusk +30
    expect(leanOf({ dawn: 0, day: 5, dusk: 5, night: 0 }, 10, base, 1000)).toEqual({ band: 'dusk', lean: 30 });
  });
  it('picks the largest absolute excess, not the largest ratio', () => {
    // baseline: dawn 2%, day 60%, dusk 18%, night 20%. Song: 20% dawn (10x the baseline), 60% night (3x).
    const base = { dawn: 20, day: 600, dusk: 180, night: 200 };
    // dawn excess +18 pts (ratio 10), night excess +40 pts (ratio 3), day share 20% (-40 pts)
    expect(leanOf({ dawn: 2, day: 2, dusk: 0, night: 6 }, 10, base, 1000)).toEqual({ band: 'night', lean: 40 });
  });
  it('is "any" under 10 points, and exactly 10 counts', () => {
    const base = { dawn: 250, day: 250, dusk: 250, night: 250 };
    expect(leanOf({ dawn: 3.4, day: 2.6, dusk: 2, night: 2 }, 10, base, 1000)).toEqual({ band: 'any', lean: 9 });
    expect(leanOf({ dawn: 3.5, day: 2.5, dusk: 2, night: 2 }, 10, base, 1000)).toEqual({ band: 'dawn', lean: 10 });
    const flat = buildGarden(yr, [...bg(4), ...bg(4, 23, 10), play('2031-01-02', 'a', { hour: 12, ms: 600000 }), play('2031-01-02', 'a', { hour: 23, ms: 600000 })]);
    expect(flower(flat, 'a').band).toBe('any');
  });
  it('a single-song scope has no baseline lean', () => {
    expect(flower(buildGarden(yr, [play('2031-01-01', 'a', { hour: 2 })]), 'a').band).toBe('any');
  });
});

describe('lifetime and skips', () => {
  it('knownDays spans all plays, not only the scope', () => {
    const inScope = [play('2031-06-01', 'a')];
    const everything = [play('2030-06-01', 'a', { ms: 1000 }), ...inScope, play('2032-06-01', 'a')];
    const f = flower(buildGarden(yr, inScope, undefined, everything), 'a');
    expect(f.firstEver).toBe('2030-06-01');
    expect(f.lastEver).toBe('2032-06-01');
    expect(f.knownDays).toBe(731);
    expect(f.firstInScope).toBe('2031-06-01');
  });
  it('leaf needs a 30% skip rate and at least 10 plays', () => {
    const mk = (song, plays, skips) => [...many(skips, '2031-01-01', song, { skipped: true }), ...many(plays - skips, '2031-01-01', song)];
    const g = buildGarden(yr, [...mk('a', 10, 3), ...mk('b', 10, 2), ...mk('c', 9, 9)]);
    expect(flower(g, 'a').leaf).toBe(true);
    expect(flower(g, 'a').skipRate).toBe(0.3);
    expect(flower(g, 'b').leaf).toBe(false);
    expect(flower(g, 'c').leaf).toBe(false);
    expect(g.insights.mostSkipped.k).toBe(key('a'));
  });
});

describe('wilted and order', () => {
  it('matches bingedAbandoned entries by artist and name', () => {
    const o = outs(['2031'], [{ artist: 'ARTIST a', name: 'song A', uri: 'x' }]);
    const g = buildGarden(yr, [play('2031-01-01', 'a'), play('2031-01-01', 'b')], o);
    expect(flower(g, 'a').wilted).toBe(true);
    expect(flower(g, 'b').wilted).toBe(false);
  });
  it('sorts by firstEver then streams', () => {
    const plays = [play('2031-05-01', 'a'), play('2031-02-01', 'b'), ...many(3, '2031-02-01', 'c'), play('2031-02-01', 'd')];
    const g = buildGarden(yr, plays);
    expect(g.flowers.map((f) => f.k)).toEqual([key('c'), key('b'), key('d'), key('a')]);
    expect(g.maxima.streams).toBe(3);
  });
});

describe('headline', () => {
  /** n songs, each with one play on `date` at `hour`. */
  const set = (n, date, hour, from = 0) => Array.from({ length: n }, (_, i) => play(date, `s${from + i}`, { hour }));
  const mixed = (dark, date = '2031-05-01') => [...set(dark, date, 23), ...set(50 - dark, date, 12, dark)];
  const prior = [play('2029-01-01', 'earlier', { ms: 1000 })]; // music exists before the scope year
  it('night: 25% lean night or dusk', () => {
    const g = buildGarden(yr, mixed(13));
    expect(g.headline.rule).toBe('night');
    expect(g.headline.text).toBe('13 of your top 50 lean after dark');
    const dusk = buildGarden(yr, [...set(8, '2031-05-01', 19), ...set(5, '2031-05-01', 23, 8), ...set(37, '2031-05-01', 12, 13)]);
    expect(dusk.headline.text).toBe('13 of your top 50 lean after dark');
    expect(buildGarden(yr, mixed(12)).headline.rule).not.toBe('night');
  });
  it('new needs 80% first heard this year and an earlier year of music data', () => {
    const plays = set(50, '2031-05-01', 12);
    const older = (n) => Array.from({ length: n }, (_, i) => play('2030-01-01', `s${i}`, { ms: 1000 }));
    const ok = buildGarden(yr, plays, undefined, [...prior, ...older(10), ...plays]);
    expect(ok.headline.rule).toBe('new');
    expect(ok.headline.text).toBe('40 of your top 50 were brand new this year');
    expect(buildGarden(yr, plays, undefined, [...prior, ...older(11), ...plays]).headline.rule).toBe('fallback'); // 39 of 50 = 78%
    // first year of the data: nothing earlier, so every song is trivially new
    expect(buildGarden(yr, plays, undefined, plays).headline.rule).toBe('fallback');
  });
  it('night beats new', () => {
    expect(buildGarden(yr, mixed(20), undefined, [...prior, ...mixed(20)]).headline.rule).toBe('night');
  });
  it('new never fires for all time', () => {
    const g = buildGarden(all, set(50, '2031-05-01', 12), outs(['2031', 'all']), [...prior, ...set(50, '2031-05-01', 12)]);
    expect(g.headline.rule).toBe('fallback');
  });
  it('oldFriend needs 3 years and names the longest stem', () => {
    const plays = set(50, '2030-05-01', 12);
    const older = (day, n = 30) => Array.from({ length: n }, (_, i) => play(day, `s${i + 10}`, { ms: 1000 }));
    const sc = { id: '2030', year: 2030 };
    const g = buildGarden(sc, plays, undefined, [...plays, ...older('2029-01-01'), play('2026-01-01', 's7', { ms: 1000 })]);
    expect(g.headline.rule).toBe('oldFriend');
    expect(g.headline.k).toBe(key('s7'));
    expect(g.headline.text).toBe('Song s7 has been growing since 2026');
    const short = buildGarden(sc, plays, undefined, [...plays, ...older('2029-01-01'), play('2028-06-01', 's7', { ms: 1000 })]);
    expect(short.headline.rule).toBe('fallback');
  });
  it('wilted at 3, fallback below', () => {
    const plays = set(50, '2031-05-01', 12);
    const bind = (n) => outs(['2031'], Array.from({ length: n }, (_, i) => ({ artist: `Artist s${i}`, name: `Song s${i}` })));
    // 30 of 50 first heard earlier keeps `new` quiet (and the stems under 3 years)
    const older = Array.from({ length: 30 }, (_, i) => play('2029-01-01', `s${i + 10}`, { ms: 1000 }));
    const all50 = [...older, ...plays];
    expect(buildGarden(yr, plays, bind(3), all50).headline.rule).toBe('wilted');
    const none = buildGarden(yr, plays, bind(2), all50);
    expect(none.headline.rule).toBe('fallback');
    expect(none.headline.text).toBe('Your garden: 50 songs, 50 streams');
  });
});

describe('size', () => {
  it('stays small for 100 flowers over 12 petals', () => {
    const plays = Array.from({ length: 100 }, (_, i) => [...many(3, '2031-02-02', `a long song title number ${i}`, { artist: `Some Artist Name ${i}` })]).flat();
    expect(JSON.stringify(buildGarden(yr, plays)).length).toBeLessThan(50 * 1024);
  });
});
