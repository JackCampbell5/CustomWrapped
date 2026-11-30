import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRaw } from '../scripts/lib/load.js';
import { preparePlays, buildOutputs } from '../scripts/lib/pipeline.js';
import { buildViz } from '../scripts/lib/viz/index.js';

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
let prepared;
let outputs;

beforeAll(() => {
  const raw = loadRaw(fixtures);
  prepared = preparePlays(raw);
  outputs = buildOutputs(prepared, raw, { now: new Date('2026-01-01T00:00:00Z'), minYearSpanDays: 0 });
});

describe('buildViz', () => {
  it('returns an object (empty while no viz is registered)', () => {
    const files = buildViz(prepared, outputs);
    expect(files).toBeTypeOf('object');
  });

  it('runs injected builders with per-scope play slices and names files by id', () => {
    const seen = [];
    const dummy = {
      id: 'dummy',
      build({ plays, scopes, outputs: o }) {
        seen.push({ total: plays.length, scopes, o });
        return Object.fromEntries(scopes.map((s) => [s.id, s.plays.length]));
      },
    };
    const skipped = { id: 'skipped', build: () => null };
    const files = buildViz(prepared, outputs, [dummy, skipped]);
    expect(Object.keys(files)).toEqual(['dummy.json']);
    expect(seen[0].o).toBe(outputs);
    expect(seen[0].scopes.map((s) => s.id)).toEqual(outputs.index.scopes.map((s) => s.id));
    expect(files['dummy.json'].all).toBe(prepared.plays.length);
    const yearSum = seen[0].scopes.filter((s) => s.id !== 'all').reduce((n, s) => n + s.plays.length, 0);
    expect(yearSum).toBe(prepared.plays.length);
  });

  it('calls perScope builders once per scope and names files id-scope.json', () => {
    const calls = [];
    const per = {
      id: 'per',
      perScope: true,
      build({ scope, plays, outputs: o }) {
        calls.push({ id: scope.id, n: plays.length, o });
        return scope.id === 'all' ? null : { n: plays.length };
      },
    };
    const files = buildViz(prepared, outputs, [per]);
    const ids = outputs.index.scopes.map((s) => s.id);
    expect(calls.map((c) => c.id)).toEqual(ids);
    expect(calls[0].o).toBe(outputs);
    expect(Object.keys(files)).toEqual(ids.filter((i) => i !== 'all').map((i) => `per-${i}.json`));
  });

  it('rejects duplicate ids', () => {
    const b = { id: 'x', build: () => ({}) };
    expect(() => buildViz(prepared, outputs, [b, b])).toThrow(/duplicate/);
  });
});
