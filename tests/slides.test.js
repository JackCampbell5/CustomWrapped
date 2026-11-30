// The story deck: which slides appear for a year vs. All time, and the length cap.
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRaw } from '../scripts/lib/load.js';
import { preparePlays, buildOutputs } from '../scripts/lib/pipeline.js';
import { buildSlides, MAX_SLIDES } from '../src/story/slides.jsx';

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const raw = loadRaw(fixtures);
const out = buildOutputs(preparePlays(raw), raw, { minYearSpanDays: 0 });
const actions = { onReplay() {}, onExplore() {} };
const ids = (scope, history = out.history) => buildSlides(out.stats[scope], out.index, actions, history).map((x) => x.id);

describe('buildSlides', () => {
  it('starts with the intro and ends with the summary, every slide with a palette', () => {
    const deck = buildSlides(out.stats.all, out.index, actions, out.history);
    expect(deck[0].id).toBe('intro');
    expect(deck.at(-1).id).toBe('summary');
    expect(deck.every((x) => x.palette)).toBe(true);
    expect(new Set(deck.map((x) => x.id)).size).toBe(deck.length);
  });

  it('adds the All-time history slides only to the All-time story', () => {
    expect(ids('all')).toContain('eras');
    expect(ids('2024')).not.toContain('eras');
    expect(ids('2024')).not.toContain('comeback');
  });

  it('shows milestones reached in a year in that year only', () => {
    // the first stream ever (2024-06-15 in the fixtures) is a 2024 milestone
    expect(ids('2024')).toContain('milestones');
    expect(ids('2026')).not.toContain('milestones');
  });

  it('works without history.json', () => {
    expect(ids('all', null)).not.toContain('eras');
    expect(ids('all', null).at(-1)).toBe('summary');
  });

  it('caps the deck at MAX_SLIDES', () => {
    expect(ids('all').length).toBeLessThanOrEqual(MAX_SLIDES);
  });
});

describe('This fall slides (technical logs)', () => {
  const tech = {
    fall: {
      year: 2026,
      window: { first: '2026-09-01', last: '2026-11-25' },
      outputs: { items: [{ label: 'Fixture Buds', pct: 60, top: [{ name: 'Mock Beat', artist: 'DJ Fixture' }] }, { label: 'Phone speaker', pct: 40, top: [] }] },
      buttons: { presses: 30, devices: [{ label: 'Fixture Buds', kind: 'headphones', signature: 'pause' }] },
      daylists: { count: 3, terms: [{ term: 'cozy', count: 2 }], oneOfAKind: [{ title: 'a' }, { title: 'b' }] },
    },
  };
  const deck = (scope, t) => buildSlides(out.stats[scope], out.index, actions, out.history, t).map((x) => x.id);

  it('joins the story for the year the logs cover, before the summary', () => {
    const ids = deck('2026', tech);
    expect(ids).toEqual(expect.arrayContaining(['fall-outputs', 'fall-buttons', 'fall-daylists']));
    expect(ids.at(-1)).toBe('summary');
  });

  it('stays out of other years, All time, and stories without the logs', () => {
    expect(deck('2024', tech).some((id) => id.startsWith('fall-'))).toBe(false);
    expect(deck('all', tech).some((id) => id.startsWith('fall-'))).toBe(false);
    expect(deck('2026', null).some((id) => id.startsWith('fall-'))).toBe(false);
  });
});
