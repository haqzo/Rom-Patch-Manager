#!/usr/bin/env node
/*
 * Catalog completeness audit — runs after scripts/add-community.mjs, before packaging.
 *
 * Why: the preview audit (render-previews --missing --strict) only asks "is every picture there?".
 * When add-community.mjs replaced battle.scenes, the catalog shrank but every remaining picture
 * still existed, so coverage stayed 100% and CI stayed green while 91 creator scenes disappeared.
 * This audit compares the catalog against the creator sources instead of against the pictures.
 *
 * Checks:
 *   1. every items.json entry (and every battle.json scene) is present in app/library/library.json
 *   2. every sceneGroup base/variant exists and each variant points back at its base
 *   3. every creator scene keeps its credit line
 *   4. every model / animation is registered in library.files and present on disk
 *   5. every scene id has its preview jpg and appears in library.thumbs
 *   6. merging the community sources a second time changes nothing (idempotent rebuild)
 * usage: node scripts/audit-catalog.mjs   (exit code 1 on any problem)
 */
import fs from 'node:fs';
import path from 'node:path';
import { addCommunity } from './add-community.mjs';

const SRC = 'library-src/community', OUT = 'app/library';
const skipPreviews = process.argv.includes('--skip-previews');
const problems = [];
const fail = (msg) => problems.push(msg);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const lib = readJson(path.join(OUT, 'library.json'));
const items = readJson(path.join(SRC, 'items.json'));
const battlePath = path.join(SRC, 'battle.json');
const battle = fs.existsSync(battlePath) ? readJson(battlePath) : null;

const sceneById = new Map(lib.battle.scenes.map((s) => [s.id, s]));
const itemIds = new Set(lib.items.map((i) => i.id));

// 1) creator entries must survive the merge
for (const d of items) if (!d.scene && !itemIds.has(d.id)) fail(`item from items.json missing in catalog: ${d.id}`);
if (battle) for (const d of battle.scenes || []) if (!sceneById.has(d.id)) fail(`battle scene from battle.json missing in catalog: ${d.id}`);

// 2) variant groups stay wired
if (battle) for (const g of battle.sceneGroups || []) {
  if (!sceneById.has(g.base)) fail(`sceneGroup base missing in catalog: ${g.base}`);
  for (const v of g.variants || []) {
    const s = sceneById.get(v.id);
    if (!s) fail(`sceneGroup variant missing in catalog: ${v.id}`);
    else if (s.virtualOf !== g.base) fail(`sceneGroup variant ${v.id} has virtualOf=${s.virtualOf}, expected ${g.base}`);
  }
}

// 3) / 4) / 5) credits, files, previews
const previewsDir = path.join(OUT, 'previews');
const thumbs = new Set(lib.thumbs || []);
for (const s of lib.battle.scenes) {
  if (s.group && !s.by) fail(`scene ${s.id}: creator credit missing`);
  for (const f of [s.model, s.anim].filter(Boolean)) {
    if (!lib.files[f]) fail(`scene ${s.id}: file not registered in library.files: ${f}`);
    if (!fs.existsSync(path.join(OUT, 'files', f))) fail(`scene ${s.id}: file missing on disk: ${f}`);
  }
  if (!skipPreviews) {
    if (!fs.existsSync(path.join(previewsDir, s.id + '.jpg'))) fail(`scene ${s.id}: preview jpg missing`);
    else if (!thumbs.has(s.id)) fail(`scene ${s.id}: preview exists but is not listed in library.thumbs`);
  }
}
for (const it of lib.items) {
  for (const w of it.writes) if (!fs.existsSync(path.join(OUT, 'files', w.file))) fail(`item ${it.id}: file missing on disk: ${w.file}`);
  if (it.view) for (const f of [it.view.model, it.view.anim].filter(Boolean)) if (!fs.existsSync(path.join(OUT, 'files', f))) fail(`item ${it.id}: view file missing on disk: ${f}`);
}

// 6) a rebuild must be a no-op
const snapshot = JSON.stringify(lib);
const replay = structuredClone(lib);
try {
  await addCommunity(replay, OUT);
  if (JSON.stringify(replay) !== snapshot) {
    const diff = (a, b) => Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    fail('rebuild is not idempotent: ' + (diff(lib, replay).join(', ') || 'field order changed'));
  }
} catch (e) {
  fail('second merge failed: ' + e.message);
}

const byGroup = {};
for (const s of lib.battle.scenes) if (s.group) byGroup[s.group] = (byGroup[s.group] || 0) + 1;
console.log(JSON.stringify({ scenes: lib.battle.scenes.length, items: lib.items.length, files: Object.keys(lib.files).length, previews: lib.thumbs.length, groups: byGroup, sceneGroups: (lib.battle.sceneGroups || []).length }, null, 0));
if (problems.length) {
  console.error(`\nCatalog audit failed (${problems.length}):`);
  for (const p of problems) console.error('  - ' + p);
  process.exitCode = 1;
} else {
  console.log('Catalog audit passed: sources, variants, credits, files' + (skipPreviews ? '' : ', previews') + ' and idempotent rebuild.');
}
