#!/usr/bin/env node
// Optional extra: Spotify's "Technical Log Information" export -> src/generated/techlog.json
//   npm run build:techlog
//   node scripts/build-techlog.js --raw fixtures
//
// Most people never request this export, so this is its own step. It writes one file, techlog.json,
// and only when the logs are there; nothing else in src/generated/ is touched. Without the logs it
// does nothing, and the "This fall" and "Behind the scenes" pages stay hidden.
// To remove the pages again: node scripts/build-techlog.js --remove
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRaw } from './lib/load.js';
import { addModels } from './lib/normalize.js';
import { loadHidden } from './lib/hidden.js';
import { loadTechLog } from './lib/techlog/load.js';
import { buildTechlog } from './lib/techlog/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const rawDir = path.resolve(root, opt('--raw', 'data/raw'));
const outFile = path.join(path.resolve(root, opt('--out', 'src/generated')), 'techlog.json');
const log = (s) => console.log(s);

function main() {
  if (args.includes('--remove')) {
    if (fs.existsSync(outFile)) fs.rmSync(outFile);
    log(`Removed ${path.relative(root, outFile)}. The extra pages are hidden again.`);
    return;
  }
  const t0 = Date.now();
  log(`Looking for Spotify technical logs under ${path.relative(root, rawDir) || '.'}`);
  const tech = loadTechLog(rawDir);
  if (!tech) {
    log('  No technical log files found. Nothing to do (no files were changed).');
    log('  Request "Technical log information" at https://www.spotify.com/account/privacy/ to unlock the extra pages.');
    return;
  }
  for (const e of tech.errors) console.warn(`  ! ${e}`);
  log(`  ${tech.files} files read (${Object.keys(tech.events).length} of ${tech.kinds} event types; the rest are never opened)`);

  const devicesFile = path.join(root, 'data/devices.local.json');
  if (fs.existsSync(devicesFile)) {
    try {
      addModels(JSON.parse(fs.readFileSync(devicesFile, 'utf8')));
    } catch (e) {
      console.warn(`  ! data/devices.local.json: ${e.message}`);
    }
  }
  // Song names and play times come from your streaming history (and Playlist*.json).
  const raw = loadRaw(rawDir);
  const hidden = loadHidden(path.join(root, 'data/hidden.local.json'));
  for (const e of hidden.errors) console.warn(`  ! data/hidden.local.json: ${e}`);
  const doc = buildTechlog(tech, raw, { hiddenKeys: new Set(hidden.entries.map((e) => e.key)) });
  if (!doc) {
    log('  The logs had nothing the pages can use. Nothing written.');
    return;
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(doc));

  const F = doc.fall;
  const S = doc.scenes;
  const on = (x) => (x ? '✓' : '-');
  log(`\nThis fall (${F ? `${F.window.first} → ${F.window.last}` : 'no data'}):`);
  if (F) log(`  outputs ${on(F.outputs)}  buttons ${on(F.buttons)}  volume ${on(F.volume)}  daylists ${on(F.daylists)}  DJ ${on(F.dj)}  lyrics ${on(F.lyrics)}  canvas ${on(F.canvas)}  podcasts ${on(F.podcasts)}  saves ${on(F.saves)}`);
  log(`Behind the scenes:`);
  if (S) log(`  data ${on(S.data)}  algorithms ${on(S.algorithms)}  on repeat ${on(S.onRepeat)}  shuffle ${on(S.shuffle)}  notifications ${on(S.notifications)}  time zones ${on(S.timeZones)}  setup ${on(S.setup)}  commands ${on(S.commands)}`);
  log(`\nWrote ${path.relative(root, outFile)} (${(fs.statSync(outFile).size / 1024).toFixed(0)} KB) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

try {
  main();
} catch (e) {
  console.error(`\nbuild:techlog failed: ${e.message}`);
  process.exit(1);
}
