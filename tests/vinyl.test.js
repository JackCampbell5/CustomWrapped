import { describe, it, expect } from 'vitest';
import { buildVinyl, buildVinylYear, daysOfYear } from '../scripts/lib/viz/vinyl.js';

let seq = 0;
/** Synthetic play of `min` minutes on `date` ('YYYY-MM-DD'). */
function play(date, min, { name = 'Song A', artist = 'Artist A', album = 'Album A', kind = 'track' } = {}) {
  seq++;
  const ep = kind === 'episode';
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
    kind,
    track: ep ? undefined : name,
    artist: ep ? undefined : artist,
    album: ep ? undefined : album,
    show: ep ? name : undefined,
    trackKey: ep ? `${name}|ep` : `${artist}|${name}`.toLowerCase(),
    artistKey: (ep ? name : artist).toLowerCase(),
  };
}
const ymd = (y, i) => new Date(Date.UTC(y, 0, 1 + i)).toISOString().slice(0, 10);
/** A play of `min` minutes on each of day indexes `from..to` (0 = Jan 1). */
const span = (y, from, to, min, o) => Array.from({ length: to - from + 1 }, (_, k) => play(ymd(y, from + k), min, o));
const day = (v, d) => v.days.find((x) => x.d === d);

describe('days', () => {
  it('has every day of a normal and a leap year, zeros included', () => {
    const a = buildVinylYear(2031, [play('2031-03-05', 10)]);
    expect(a.days).toHaveLength(365);
    expect(a.days[0].d).toBe('01-01');
    expect(a.days[364].d).toBe('12-31');
    expect(day(a, '03-06')).toEqual({ d: '03-06', m: 0, p: 0, t: -1 });
    const b = buildVinylYear(2032, [play('2032-03-05', 10)]);
    expect(b.days).toHaveLength(366);
    expect(day(b, '02-29')).toBeTruthy();
    expect(daysOfYear(2032)).toHaveLength(366);
  });
  it('splits music and podcast minutes and sums the total', () => {
    const v = buildVinylYear(2031, [play('2031-05-01', 30), play('2031-05-01', 12.5), play('2031-05-01', 20, { kind: 'episode', name: 'Show' }), play('2031-05-02', 5)]);
    expect(day(v, '05-01')).toMatchObject({ m: 42.5, p: 20 });
    expect(day(v, '05-02')).toMatchObject({ m: 5, p: 0 });
    expect(v.stats.totalMin).toBe(67.5);
    expect(v.stats.activeDays).toBe(2);
    expect(v.stats.busiest).toEqual({ d: '05-01', m: 62.5 });
  });
  it('picks the top track per day by minutes and dedupes the track list', () => {
    const v = buildVinylYear(2031, [
      play('2031-05-01', 3, { name: 'Low' }),
      play('2031-05-01', 4, { name: 'High' }),
      play('2031-05-01', 2, { name: 'Low' }),
      play('2031-05-02', 9, { name: 'High' }),
      play('2031-05-03', 20, { kind: 'episode', name: 'Show' }),
    ]);
    expect(v.tracks.map((t) => t.n)).toEqual(['Low', 'High']);
    expect(v.tracks[day(v, '05-01').t].n).toBe('Low'); // 5 min beats 4
    expect(day(v, '05-02').t).toBe(1);
    expect(day(v, '05-03').t).toBe(-1); // podcast only
    expect(v.tracks[1]).toEqual({ k: 'artist a|high', n: 'High', a: 'Artist A' });
  });
});

describe('album and range', () => {
  it('picks the #1 album by minutes with the art.json key convention', () => {
    const v = buildVinylYear(2031, [
      play('2031-02-01', 10, { album: 'Small', artist: 'X' }),
      play('2031-02-02', 8, { album: 'Big Album', artist: 'Some Artist' }),
      play('2031-02-03', 8, { album: 'big album', artist: 'some artist' }),
    ]);
    expect(v.album).toEqual({ k: 'some artist|big album', n: 'Big Album', a: 'Some Artist' });
  });
  it('album is null without album data', () => {
    expect(buildVinylYear(2031, [play('2031-02-01', 10, { album: null })]).album).toBeNull();
  });
  it('range is the first and last day with listening', () => {
    const v = buildVinylYear(2031, [play('2031-03-10', 5), play('2031-09-20', 5)]);
    expect(v.range).toEqual({ first: '03-10', last: '09-20' });
    expect(v.stats.firstPlay).toBe('03-10');
  });
  it('no plays gives no record', () => {
    expect(buildVinyl({ id: '2031', year: 2031 }, [])).toBeNull();
  });
});

describe('headline rules', () => {
  it('everyday: no silent day across a range of 90+ days', () => {
    const v = buildVinylYear(2031, span(2031, 100, 189, 5)); // 90 days
    expect(v.headline).toMatchObject({ rule: 'everyday', text: 'Not one silent day: you played something all 90 days', d: null });
    const whole = buildVinylYear(2031, span(2031, 0, 364, 5));
    expect(whole.headline.text).toBe('Not one silent day: you played something all 365 days of 2031');
    expect(buildVinylYear(2032, span(2032, 0, 365, 5)).headline.text).toContain('all 366 days of 2032');
  });
  it('a single silent day blocks everyday, and a range under 90 days does too', () => {
    const gap = [...span(2031, 0, 100, 5), ...span(2031, 102, 200, 5)];
    expect(buildVinylYear(2031, gap).headline.rule).not.toBe('everyday');
    expect(buildVinylYear(2031, span(2031, 100, 188, 5)).headline.rule).toBe('active'); // 89 days
  });
  it('streak: 60 days in a row of an hour or more, 59 is not enough', () => {
    const v = buildVinylYear(2031, [...span(2031, 10, 69, 60), ...span(2031, 100, 105, 5)]);
    expect(v.headline).toMatchObject({ rule: 'streak', text: '60 days straight of at least an hour', d: '01-11' });
    const short = buildVinylYear(2031, [...span(2031, 10, 68, 60), ...span(2031, 100, 105, 5)]);
    expect(short.headline.rule).not.toBe('streak');
  });
  it('a 59 minute day breaks a streak', () => {
    const b = buildVinylYear(2031, [...span(2031, 10, 40, 60), play(ymd(2031, 41), 59), ...span(2031, 42, 80, 60), ...span(2031, 120, 125, 5)]);
    expect(b.headline.rule).not.toBe('streak');
  });
  it('busiest: a day at least 4x the median active day', () => {
    const v = buildVinylYear(2031, [...span(2031, 0, 9, 10), play('2031-01-11', 40)]);
    expect(v.headline).toMatchObject({ rule: 'busiest', text: 'Jan 11 spun hardest: 0h 40m' });
    const hours = buildVinylYear(2031, [...span(2031, 0, 9, 10), play('2031-01-11', 100), play('2031-01-11', 25)]);
    expect(hours.headline.text).toBe('Jan 11 spun hardest: 2h 5m');
  });
  it('3.9x is not busiest, falls back to active days', () => {
    const v = buildVinylYear(2031, [...span(2031, 0, 9, 10), play('2031-01-11', 39)]);
    expect(v.headline).toMatchObject({ rule: 'active', text: '11 days on the record' });
  });
  it('silence: 14 or more quiet days inside the coverage range', () => {
    const v = buildVinylYear(2031, [...span(2031, 0, 40, 10), ...span(2031, 55, 90, 10)]); // 41..54 quiet = 14 days, starts Feb 11
    expect(v.stats.longestSilence).toEqual({ from: '02-11', to: '02-24', days: 14 });
    expect(v.headline).toMatchObject({ rule: 'silence', text: 'Your record skipped for 14 days in February' });
  });
  it('13 quiet days is not a silence, and time outside the coverage range does not count', () => {
    const a = buildVinylYear(2031, [...span(2031, 0, 40, 10), ...span(2031, 54, 90, 10)]);
    expect(a.headline.rule).not.toBe('silence');
    const b = buildVinylYear(2031, span(2031, 100, 120, 10));
    expect(b.stats.longestSilence).toBeNull();
    expect(b.headline.rule).not.toBe('silence');
  });
  it('precedence: everyday > streak > busiest > silence', () => {
    // everyday and a 60-day hour streak: everyday wins
    expect(buildVinylYear(2031, [...span(2031, 0, 69, 60), ...span(2031, 70, 99, 5)]).headline.rule).toBe('everyday');
    // streak with a silent day elsewhere, plus a huge day: streak wins
    const streak = [...span(2031, 0, 59, 60), ...span(2031, 62, 80, 5), play('2031-09-01', 900)];
    expect(buildVinylYear(2031, streak).headline.rule).toBe('streak');
    // busiest and a 14-day silence: busiest wins
    const busy = [...span(2031, 0, 9, 10), ...span(2031, 40, 50, 10), play('2031-01-11', 200)];
    expect(buildVinylYear(2031, busy).headline.rule).toBe('busiest');
    // silence alone
    const quiet = [...span(2031, 0, 9, 10), ...span(2031, 40, 50, 10)];
    expect(buildVinylYear(2031, quiet).headline.rule).toBe('silence');
  });
});

describe('all-time shelf', () => {
  it('has one entry per visible year, skips hidden years and carries no day data', () => {
    const plays = [play('2029-04-01', 10), play('2030-04-01', 20), play('2031-04-01', 30)];
    const outputs = { index: { scopes: [{ id: 'all' }, { id: '2031' }, { id: '2030' }] } }; // 2029 is hidden
    const v = buildVinyl({ id: 'all' }, plays, outputs);
    expect(v.kind).toBe('all');
    expect(v.shelf.map((s) => s.year)).toEqual([2030, 2031]);
    expect(v.shelf[1]).toMatchObject({ year: 2031, totalMin: 30, activeDays: 1, album: { n: 'Album A' }, headline: { rule: 'active' } });
    expect(v.days).toBeUndefined();
  });
  it('a year file stays small', () => {
    const plays = Array.from({ length: 366 }, (_, i) => play(ymd(2032, i), 20 + (i % 7), { name: `Track ${i}`, artist: `Artist ${i}` }));
    expect(JSON.stringify(buildVinylYear(2032, plays)).length).toBeLessThan(40 * 1024);
  });
});
