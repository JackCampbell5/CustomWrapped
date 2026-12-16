#!/usr/bin/env node
// Preprocess: data/raw -> src/generated/*.json
//   npm run build:data                 (enrich via Spotify API if keys are in .env)
//   npm run build:data:offline         (no API calls; still uses data/cache/spotify.json)
//   node scripts/build-data.js --raw fixtures   (build from synthetic fixtures)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRaw } from './lib/load.js';
import { preparePlays, buildOutputs, attachEnrichment } from './lib/pipeline.js';
import { buildViz } from './lib/viz/index.js';
import { addModels } from './lib/normalize.js';
import { loadHidden } from './lib/hidden.js';
import { collectTargets, resolveTargets, buildMeta } from './lib/enrich.js';
import { openCache } from './lib/spotify/cache.js';
import { createAuth } from './lib/spotify/auth.js';
import { createApi, API_MAX_CALLS } from './lib/spotify/api.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const rawDir = path.resolve(root, opt('--raw', 'data/raw'));
const outDir = path.resolve(root, opt('--out', 'src/generated'));
const cacheDir = path.resolve(root, 'data/cache');
const noEnrich = args.includes('--no-enrich');
// Spotify API calls allowed this run (each is logged); the rest wait for the next run.
const maxCalls = Math.max(0, Number(opt('--max-calls', API_MAX_CALLS)) || 0);
const log = (s) => console.log(s);

async function main() {
  const t0 = Date.now();
  // Your own device model names stay local (gitignored): { "SM-XXXXX": "Galaxy ..." }
  const devicesFile = path.join(root, 'data/devices.local.json');
  if (fs.existsSync(devicesFile)) {
    try {
      addModels(JSON.parse(fs.readFileSync(devicesFile, 'utf8')));
    } catch (e) {
      console.warn(`  ! data/devices.local.json: ${e.message}`);
    }
  }
  log(`Reading ${path.relative(root, rawDir) || '.'}`);
  const raw = loadRaw(rawDir);
  for (const e of raw.errors) console.warn(`  ! ${e}`);
  if (!raw.streaming.length) {
    console.error(`No streaming history files found under ${rawDir}.\nPut your Spotify export in data/raw/ (see README).`);
    process.exit(1);
  }

  // Songs never to name (gitignored, like devices.local.json): see scripts/lib/hidden.js
  const hiddenFile = path.join(root, 'data/hidden.local.json');
  const hidden = loadHidden(hiddenFile);
  for (const e of hidden.errors) console.warn(`  ! data/hidden.local.json: ${e}`);

  const prepared = preparePlays(raw, { hidden: hidden.entries });
  const { report } = prepared;
  for (const f of report.files) {
    log(`  ${(f.format ?? 'unrecognized').padEnd(16)} ${String(f.plays).padStart(7)} plays  ${f.file}${f.dropped ? `  (${f.dropped} rows skipped)` : ''}`);
  }
  log(
    `  ${prepared.plays.length} plays after dedup (${report.exactDuplicates} exact repeats, ${report.overlapDuplicates} account/extended overlaps removed); ` +
      `${report.albumsFilledLocally} albums filled from library/playlists`,
  );
  if (hidden.entries.length) {
    const matched = hidden.entries.length - report.hidden.unmatched.length;
    log(`  hidden: ${matched} of ${hidden.entries.length} songs matched (${report.hidden.plays} plays; still counted in totals, never named)`);
    for (const u of report.hidden.unmatched) console.warn(`  ! hidden song not found in your history: "${u.track}" by ${u.artist} (check the spelling)`);
  }

  const outputs = buildOutputs(prepared, raw);

  // ---- enrichment (cache-first; API only for what's missing)
  log('\nSpotify enrichment');
  const cache = openCache(path.join(cacheDir, 'spotify.json'));
  // History items get art too, except "on this day" (one song per date: thousands of lookups).
  const { onThisDay, ...historyShown } = outputs.history ?? {};
  const targets = collectTargets(prepared.plays, { ...outputs.stats, history: historyShown });
  log(`  targets: ${targets.tracks.size} tracks, ${targets.artists.size} artists, ${targets.albums.size} albums, ${targets.shows.size} shows`);

  let api = null;
  let auth = null;
  if (!noEnrich) {
    try {
      process.loadEnvFile(path.join(root, '.env'));
    } catch {
      /* no .env: handled below */
    }
    const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
    if (clientId && clientSecret) {
      auth = createAuth({ clientId, clientSecret, cacheDir, log });
      api = createApi({ auth, maxCalls, log });
    } else {
      log('  ⚠ No SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET in .env: skipping API calls.');
      log('    The app still works and uses generated gradient art. See README to add keys.');
    }
  } else log('  --no-enrich: using cached results only.');

  const onForbidden = async () => {
    if (!auth || auth.mode !== 'client') return false;
    log('  Client Credentials got 403; falling back to Authorization Code + PKCE.');
    try {
      await auth.switchToUser();
      return true;
    } catch (e) {
      log(`  ! PKCE login failed: ${e.message}`);
      return false;
    }
  };

  const process_ = await resolveTargets(targets, { api, cache, log, onForbidden });
  if (api) log(`  ${api.calls} API calls this run${process_.stoppedReason ? ` (stopped early: ${process_.stoppedReason})` : ''}`);
  const meta = buildMeta(targets, cache);
  if (meta) {
    attachEnrichment(outputs, prepared.plays, meta);
    log(`  metadata for ${meta.counts.tracks} tracks, ${meta.counts.artists} artists, ${meta.counts.albums} albums, ${meta.counts.shows} shows`);
  } else log('  no cached metadata yet; the app will use generated art.');

  // ---- write
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of fs.readdirSync(outDir)) if (/^(stats-.*|index|lookup|art|history)\.json$/.test(f)) fs.rmSync(path.join(outDir, f));
  const write = (name, data) => {
    const file = path.join(outDir, name);
    fs.writeFileSync(file, JSON.stringify(data));
    return `${name} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`;
  };
  const written = [write('index.json', outputs.index), write('lookup.json', outputs.lookup), write('art.json', meta ?? {})];
  for (const [id, s] of Object.entries(outputs.stats)) written.push(write(`stats-${id}.json`, s));
  if (outputs.history) written.push(write('history.json', outputs.history));

  // ---- visualization data (src/generated/viz/*.json); regenerated from scratch each run
  const vizDir = path.join(outDir, 'viz');
  fs.mkdirSync(vizDir, { recursive: true });
  for (const f of fs.readdirSync(vizDir)) if (f.endsWith('.json')) fs.rmSync(path.join(vizDir, f));
  for (const [name, data] of Object.entries(buildViz(prepared, outputs))) {
    const file = path.join(vizDir, name);
    fs.writeFileSync(file, JSON.stringify(data));
    const kb = fs.statSync(file).size / 1024;
    written.push(`viz/${name} (${kb.toFixed(0)} KB)`);
    if (kb > 300) console.warn(`  ! viz/${name} is ${kb.toFixed(0)} KB (over 300 KB); consider trimming or aggregating it`);
  }

  log(`\nScopes:`);
  for (const s of outputs.index.scopes) {
    const c = s.coverage;
    const note = c?.partial ? `partial: ${c.first} → ${c.last}, ${c.pctCovered}% of year` : `${c.first} → ${c.last}`;
    log(`  ${String(s.id).padEnd(5)} ${String(Math.round(s.minutes)).padStart(7)} min  ${String(s.streams).padStart(6)} streams  top: ${s.topArtist ?? '-'}  (${note})`);
  }
  for (const hy of outputs.index.hiddenYears) {
    log(`  ${String(hy.year).padEnd(5)} hidden: only ${hy.spanDays} days of data (${hy.first} → ${hy.last}); needs ${outputs.index.minYearSpanDays}. Still counted in "all".`);
  }
  log(`  year-over-year: ${outputs.index.canCompare ? 'on' : 'off (needs two years with 6+ months of data)'}`);
  log(`\nWrote ${path.relative(root, outDir)}/: ${written.join(', ')}`);
  log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((e) => {
  console.error(`\nbuild:data failed: ${e.message}`);
  process.exit(1);
});
