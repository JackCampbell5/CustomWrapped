import { DEDUP_WINDOW_MS } from './config.js';

const byTs = (a, b) => a.tsUtc - b.tsUtc;

/**
 * 1. Drop exact repeats (same source, end time, item, msPlayed), which happen when the
 *    same export, or two overlapping exports, are both in data/raw.
 * 2. Drop account rows inside the period the extended history covers (its first to last
 *    play). Extended data is authoritative there; account rows only add newer (or older) plays.
 * @param {import('./adapters.js').Play[]} plays
 */
export function dedupPlays(plays) {
  const seen = new Set();
  const unique = [];
  let exact = 0;
  let from = Infinity;
  let to = -Infinity;
  for (const p of plays) {
    const k = `${p.source}|${p.tsUtc}|${p.kind}|${p.trackKey}|${p.msPlayed}`;
    if (seen.has(k)) {
      exact++;
      continue;
    }
    seen.add(k);
    unique.push(p);
    if (p.source === 'extended') {
      from = Math.min(from, p.tsUtc);
      to = Math.max(to, p.tsUtc);
    }
  }

  const result = unique.filter((p) => {
    if (p.source !== 'account') return true;
    const mid = p.tsUtc + 30_000; // account minute -> true end lies in [ts, ts+60s)
    return mid < from - DEDUP_WINDOW_MS || mid > to + DEDUP_WINDOW_MS;
  });

  return { plays: result.sort(byTs), exactDuplicates: exact, overlapDuplicates: unique.length - result.length };
}
