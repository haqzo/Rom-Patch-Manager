import { checkModel } from './check.js';
import { parseNarc } from './rom.js';

export const MAX_BACKUP_BYTES = 48 * 1024 * 1024;
const maxBinary = 32 * 1024 * 1024;
const types = { nsbmd: 'BMD0', nsbca: 'BCA0', nsbtx: 'BTX0', narc: 'NARC' };
const filePattern = /^dev\/([0-9a-f]{16})\.(nsbmd|nsbca|nsbtx|narc)$/;
const picturePattern = /^dev\/previews\/[a-z0-9-]{1,40}-([0-9a-f]{8})\.jpg$/;

function encode(bytes) {
  let output = '';
  for (let offset = 0; offset < bytes.length; offset += 32768) {
    output += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  }
  return btoa(output);
}

export async function makeDraftBackup(base, edits, files) {
  const serialized = JSON.stringify(edits);
  const included = Object.entries(files).filter(([name]) => serialized.includes(JSON.stringify(name)));
  if (included.reduce((total, [, bytes]) => total + bytes.byteLength, 0) > maxBinary) throw new Error('Draft backup is too large.');
  const packet = { format: 'rpm-draft-metadata', version: 2, base, edits,
    files: Object.fromEntries(included.map(([name, bytes]) => [name, encode(new Uint8Array(bytes))])) };
  const raw = JSON.stringify(packet);
  if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) throw new Error('Draft backup is too large.');
  return raw;
}

export async function parseDraftBackup(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_BACKUP_BYTES) throw new Error('Draft backup is too large.');
  const packet = JSON.parse(raw, (key, value) => {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('Invalid draft backup field.');
    return value;
  });
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (packet?.format !== 'rpm-draft-metadata' || ![1,2].includes(packet.version) ||
      !object(packet.base) || !object(packet.edits) || (packet.version === 2 && !object(packet.files))) {
    throw new Error('Choose a supported draft backup.');
  }
  const files = Object.create(null);
  let length = 0;
  const serialized = JSON.stringify(packet.edits);
  for (const [file, encoded] of Object.entries(packet.version === 2 ? packet.files : {})) {
    const binary = filePattern.exec(file), jpeg = picturePattern.exec(file);
    if ((!binary && !jpeg) || !serialized.includes(JSON.stringify(file)) ||
        typeof encoded !== 'string' || encoded.length > Math.ceil(16 * 1024 * 1024 / 3) * 4) {
      throw new Error('Invalid or unreferenced backup attachment.');
    }
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    length += bytes.length;
    if (length > maxBinary) throw new Error('Draft backup is too large.');
    if (binary) {
      const header = String.fromCharCode(...bytes.subarray(0,4));
      if (header !== types[binary[2]] || bytes.length < 16 ||
          (header === 'NARC' ? !parseNarc(bytes) : new DataView(bytes.buffer).getUint32(8, true) !== bytes.length) ||
          (header === 'BMD0' && checkModel(bytes).errors.length)) throw new Error('Invalid backup Nitro file.');
    } else if (bytes.length < 16 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) {
      throw new Error('Invalid backup preview.');
    }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = [...digest].map(n => n.toString(16).padStart(2, '0')).join('');
    const prefix = (binary || jpeg)[1];
    if (!hash.startsWith(prefix)) throw new Error('Backup attachment checksum mismatch.');
    files[file] = bytes;
  }
  return { base: packet.base, edits: packet.edits, files };
}
