import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { cleanPicks, movePick, orderPicks, picksFile, samePicks, setPickScope, togglePick } from '../src/lib/picksFormat.js';
import { SECTIONS } from '../src/explore/sections.jsx';
import { TABS } from '../src/explore/tabs.js';

describe('picks format', () => {
  it('keeps well-formed pins, drops the rest and repeats', () => {
    expect(cleanPicks([{ id: 'vinyl' }, { id: 'skips', scope: '2024' }, { id: 'vinyl', scope: 'all' }, { id: 'Bad id' }, { id: 'top', scope: 'nope' }, null, 'x', { id: 'arcs', scope: 'all', extra: 1 }])).toEqual([
      { id: 'vinyl' },
      { id: 'skips', scope: '2024' },
      { id: 'top' },
      { id: 'arcs', scope: 'all' },
    ]);
    expect(cleanPicks({ id: 'vinyl' })).toEqual([]);
    expect(cleanPicks(Array.from({ length: 300 }, (_, i) => ({ id: `s${i}` })))).toHaveLength(100);
  });

  it('edits the list', () => {
    const l = [{ id: 'a' }, { id: 'b', scope: '2020' }, { id: 'c' }];
    expect(togglePick(l, 'b').map((x) => x.id)).toEqual(['a', 'c']);
    expect(togglePick(l, 'd').map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(movePick(l, 'a', -1)).toBe(l);
    expect(movePick(l, 'a', 1).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(movePick(l, 'c', 1)).toBe(l);
    expect(setPickScope(l, 'b', null)[1]).toEqual({ id: 'b' });
    expect(setPickScope(l, 'a', 'all')[0]).toEqual({ id: 'a', scope: 'all' });
    expect(orderPicks(l, ['c', 'a', 'b'])).toEqual([l[2], l[0], l[1]]);
    expect(orderPicks(l, ['c', 'a'])).toBe(l); // a partial order never drops pins
  });

  it('writes one pin per line and reads back the same', () => {
    const l = [{ id: 'vinyl' }, { id: 'skips', scope: '2024' }];
    expect(picksFile(l)).toBe('[\n  {"id":"vinyl"},\n  {"id":"skips","scope":"2024"}\n]\n');
    expect(picksFile([])).toBe('[]\n');
    expect(JSON.parse(picksFile(l))).toEqual(l);
    expect(samePicks(l, JSON.parse(picksFile(l)))).toBe(true);
  });

  it('the committed file is a clean list', () => {
    const saved = JSON.parse(readFileSync('src/picks.json', 'utf8'));
    expect(cleanPicks(saved)).toEqual(saved);
    for (const x of saved) expect(SECTIONS.some((s) => s.id === x.id)).toBe(true);
  });
});

describe('section registry', () => {
  it('has unique ids, valid pages and labels', () => {
    const ids = SECTIONS.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    const pages = new Set(TABS.map((t) => t.id));
    for (const x of SECTIONS) {
      expect(pages.has(x.page)).toBe(true);
      expect(x.label).toBeTruthy();
      expect(typeof x.show).toBe('function');
      expect(typeof x.C).toBe('function');
    }
  });

  it('lists a page’s sections together, so pages keep their order', () => {
    const order = SECTIONS.map((x) => x.page).filter((p, i, a) => a[i - 1] !== p);
    expect(new Set(order).size).toBe(order.length);
  });

  it('covers every section on every page', () => {
    const dir = 'src/explore/tabs';
    const inSource = readdirSync(dir)
      .filter((f) => f.endsWith('.jsx'))
      .flatMap((f) => [...readFileSync(`${dir}/${f}`, 'utf8').matchAll(/<Section\s+id="([^"]+)"/g)].map((m) => m[1]));
    const registered = new Set(SECTIONS.map((x) => x.id));
    expect(inSource.filter((id) => !registered.has(id))).toEqual([]);
    expect(inSource.length).toBe(SECTIONS.length);
  });
});
