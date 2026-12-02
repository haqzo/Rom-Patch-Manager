import fs from 'node:fs/promises';
import { classify, inspectGba, inspectGen4, sha256 } from '../../app/regional/core.js';
import { crc32, hex8, parseRom, readMember } from '../../app/core/rom.js';

const profiles = JSON.parse(await fs.readFile(new URL('../../app/regional/profiles.json', import.meta.url)));
for (const filename of process.argv.slice(2)) {
  const bytes = await fs.readFile(filename);
  const identity = classify(bytes);
  const evidence = { identity, size: bytes.length, crc32: hex8(crc32(bytes)), sha256: await sha256(bytes) };
  try {
    if (identity?.format === 'gba') {
      const match = await inspectGba(bytes, profiles);
      evidence.stockBlock = { offset: match.offset, size: match.spec.size, frames: match.spec.frames };
    } else if (['platinum', 'hgss'].includes(identity?.family)) {
      const match = await inspectGen4(bytes, profiles);
      evidence.stockMember = match.route;
    } else if (identity?.family === 'bw') {
      const R = parseRom(bytes);
      const path = 'a/0/7/5';
      evidence.stockMember = { path, surfLength: readMember(bytes, R, path, 49).length,
        splashCandidateLength: readMember(bytes, R, path, 54).length, headerOk: R.headerOk };
    } else throw new Error('Unsupported regional diagnostic');
    console.log(JSON.stringify({ ...evidence, status: 'PASS' }));
  } catch (error) {
    console.log(JSON.stringify({ ...evidence, status: 'BLOCKED', error: error.message }));
    process.exitCode = 1;
  }
}
