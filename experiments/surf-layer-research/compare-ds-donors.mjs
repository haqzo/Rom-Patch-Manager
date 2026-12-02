import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { bytesEqual, parseRom, parseNarc, readMember } from '../../app/core/rom.js';

const stockPath = 'a/0/7/5';
const source = fs.readFileSync(process.argv[2]);
const reference = parseRom(source);
assert.equal(reference.game?.family, 'bw');
const targets = [49, 54].map(member => ({ member, bytes: readMember(source, reference, stockPath, member), matches: [] }));
for (const filename of process.argv.slice(3)) {
  const local = fs.readFileSync(filename);
  const info = parseRom(local);
  assert.ok(info.headerOk && ['bw', 'bw2'].includes(info.game?.family));
  for (const [file, id] of info.paths) {
    if (!info.files[id]) continue;
    const [start, end] = info.files[id];
    const archive = parseNarc(local.subarray(start, end));
    if (!archive) continue;
    for (const [member, bytes] of archive.members.entries()) {
      for (const target of targets) if (bytesEqual(bytes, target.bytes)) target.matches.push({ file, member });
    }
  }
  console.log(JSON.stringify({ code: info.h.code, revision: local[0x1e],
    comparison: targets.map(({ member, bytes, matches }) => ({ member, sourceSha256: createHash('sha256').update(bytes).digest('hex'),
      bytes: bytes.length, matches: matches.splice(0) })) }));
}
