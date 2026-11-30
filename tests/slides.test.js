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
