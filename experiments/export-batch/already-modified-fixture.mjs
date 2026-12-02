import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildRom, crc32, hex8, parseRom } from '../../app/core/rom.js';
import { changesFor, scanInstalled } from '../../app/core/plan.js';

const [input, output] = process.argv.slice(2);
assert.ok(input && output, 'Pass a clean local Black ROM and a new scratch output path.');
const source = fs.readFileSync(input);
const parsed = parseRom(source);
assert.equal(parsed.h.code, 'IRBO');
assert.equal(hex8(crc32(source)), '4F6E5580');
const library = JSON.parse(fs.readFileSync('app/library/library.json'));
const read = name => fs.readFileSync(new URL('../../app/library/files/' + name, import.meta.url));
const picks = { items: { surf: 'surf-mini-merry', platforms: 'disc-none', hmbg: 'hm-clean' },
  platforms: {}, battle: {}, extras: [], custom: [] };
const changes = changesFor(picks, library, read);
const staged = buildRom(source, changes.flatMap(change => change.writes)).rom;
const installed = scanInstalled(staged, parseRom(staged), library, new Map(Object.entries(library.files)));
for (const [category, id] of Object.entries(picks.items)) assert.equal(installed.items[category], id);
fs.writeFileSync(output, staged, { flag: 'wx' });
console.log(JSON.stringify({ kind: 'recreated local fixture', code: parsed.h.code, sourceCrc: hex8(crc32(source)),
  outputCrc: hex8(crc32(staged)), size: staged.length }));
