// Technical logs -> techlog.json (the "This fall" and "Behind the scenes" pages).
import { TIME_ZONE } from '../config.js';
import { buildLibrary, span } from './common.js';
import { buildFall } from './fall.js';
import { buildScenes } from './scenes.js';

/**
 * @param {ReturnType<import('./load.js').loadTechLog>} tech
 * @param {{ streaming: any[], playlistFiles?: any[] }} raw  loadRaw() output (names and play times)
 * @param {{ hiddenKeys?: Set<string> }} [opts]  "artist|track" keys never to name (data/hidden.local.json)
 */
export function buildTechlog(tech, raw, { hiddenKeys } = {}) {
  const lib = buildLibrary(raw, { hiddenKeys });
  const ev = tech.events;
  const all = Object.values(ev)
    .flatMap((list) => (list.length ? [list[0], list.at(-1)] : []))
    .sort((a, b) => a.t - b.t);
  const fall = buildFall(ev, lib);
  const scenes = buildScenes(ev, lib);
  if (!fall && !scenes) return null;
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    timeZone: TIME_ZONE,
    source: { kinds: tech.kinds, read: Object.keys(ev).length, ...span(all) },
    // The year the "This fall" season belongs to; its page and story slides show in that year only.
    year: fall?.year ?? (all.length ? +span(all).last.slice(0, 4) : null),
    fall,
    scenes,
  };
}
