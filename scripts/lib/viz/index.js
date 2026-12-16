// Build-side registry for visualization data. Each viz is one module in this folder:
//
//   export default {
//     id: 'my-viz',                       // output file: src/generated/viz/my-viz.json
//     build({ plays, scopes, outputs }) { // return JSON-serializable data, or null/undefined to skip the file
//       return { byScope: Object.fromEntries(scopes.map((s) => [s.id, compute(s.plays)])) };
//     },
//   };
//
// A builder may set `perScope: true`: then `build({ scope, plays, outputs })` is called once per scope
// (plays = that scope's plays; allPlays = every play, for lifetime facts) and its result (or null to skip) is written as `<id>-<scopeId>.json`.
//
// then add `import myViz from './my-viz.js'` and put it in VIZ below (one line each).
//   plays   all deduped, locally-enriched plays (includes hidden years)
//   scopes  [{ id: '2024' | ... | 'all', year?: number, plays }] - exactly the visible scopes in outputs.index.scopes
//   outputs the buildOutputs() result ({ index, stats, lookup, history })
import { scopeSlices } from '../pipeline.js';
import ads from './ads.js';
import clock from './clock.js';
import garden from './garden.js';
import river from './river.js';
import vinyl from './vinyl.js';

/** @type {({ id: string, perScope?: false, build: (ctx: { plays: any[], scopes: { id: string, year?: number, plays: any[] }[], outputs: any }) => any } | { id: string, perScope: true, build: (ctx: { scope: { id: string, year?: number }, plays: any[], outputs: any, allPlays?: any[] }) => any })[]} */
export const VIZ = [clock, river, vinyl, garden, ads];

/**
 * @param {{ plays: any[] }} prepared  preparePlays() result
 * @param {any} outputs  buildOutputs() result
 * @param {typeof VIZ} [builders]  override the registry (tests)
 * @returns {Record<string, any>} { 'name.json': data }
 */
export function buildViz(prepared, outputs, builders = VIZ) {
  const files = {};
  if (!builders.length) return files;
  const ctx = { plays: prepared.plays, scopes: scopeSlices(prepared.plays, outputs), outputs };
  const add = (name, data) => {
    if (data == null) return;
    if (name in files) throw new Error(`viz: duplicate id "${name}"`);
    files[name] = data;
  };
  for (const b of builders) {
    if (b.perScope) {
      for (const scope of ctx.scopes) add(`${b.id}-${scope.id}.json`, b.build({ scope, plays: scope.plays, outputs, allPlays: prepared.plays }));
    } else {
      add(`${b.id}.json`, b.build(ctx));
    }
  }
  return files;
}
