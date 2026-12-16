// The "My picks" list: [{ id, scope? }], in display order. `id` is a section id (src/explore/sections.jsx);
// `scope` locks the pin to one year ('2024') or All time ('all'); without it the pin follows the year picker.
// Shared by the app and the dev server's save endpoint (vite.config.js), so it stays dependency-free.

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const SCOPE = /^(all|\d{4})$/;
export const MAX_PICKS = 100;

/** Keeps only well-formed pins (first one wins for a repeated id). Never throws. */
export function cleanPicks(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const x of list) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !ID.test(x.id) || seen.has(x.id)) continue;
    seen.add(x.id);
    out.push(typeof x.scope === 'string' && SCOPE.test(x.scope) ? { id: x.id, scope: x.scope } : { id: x.id });
    if (out.length === MAX_PICKS) break;
  }
  return out;
}

export const samePicks = (a, b) => JSON.stringify(cleanPicks(a)) === JSON.stringify(cleanPicks(b));

/** The file body: one pin per line so diffs stay readable. */
export const picksFile = (list) => {
  const rows = cleanPicks(list).map((x) => `  ${JSON.stringify(x)}`);
  return rows.length ? `[\n${rows.join(',\n')}\n]\n` : '[]\n';
};

/** Pure list edits. */
export const togglePick = (list, id) => (list.some((x) => x.id === id) ? list.filter((x) => x.id !== id) : [...list, { id }]);
export const movePick = (list, id, by) => {
  const i = list.findIndex((x) => x.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};
export const setPickScope = (list, id, scope) => list.map((x) => (x.id !== id ? x : scope ? { id, scope } : { id }));
/** Reorder to match a list of ids (from drag and drop); ids it doesn't know are ignored. */
export const orderPicks = (list, ids) => {
  const by = new Map(list.map((x) => [x.id, x]));
  const out = ids.map((id) => by.get(id)).filter(Boolean);
  return out.length === list.length ? out : list;
};
