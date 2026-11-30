// Build-side registry for visualization data. Each viz is one module in this folder:
//
//   export default {
//     id: 'my-viz',                       // output file: src/generated/viz/my-viz.json
//     build({ plays, scopes, outputs }) { // return JSON-serializable data, or null/undefined to skip the file
//       return { byScope: Object.fromEntries(scopes.map((s) => [s.id, compute(s.plays)])) };
//     },
//   };
//
// then add `import myViz from './my-viz.js'` and put it in VIZ below (one line each).
//   plays   all deduped, locally-enriched plays (includes hidden years)
//   scopes  [{ id: '2024' | ... | 'all', year?: number, plays }] - exactly the visible scopes in outputs.index.scopes
//   outputs the buildOutputs() result ({ index, stats, lookup, history })
import { scopeSlices } from '../pipeline.js';

/** @type {{ id: string, build: (ctx: { plays: any[], scopes: { id: string, year?: number, plays: any[] }[], outputs: any }) => any }[]} */
export const VIZ = [];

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
  for (const b of builders) {
    const data = b.build(ctx);
    if (data == null) continue;
    const name = `${b.id}.json`;
    if (name in files) throw new Error(`viz: duplicate id "${b.id}"`);
    files[name] = data;
  }
  return files;
}
