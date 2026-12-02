import { checkModel, isFlyModel } from './check.js';
import { modelHeader } from './platforms.js';

export const MAX_CREATOR_MODEL = 2 * 1024 * 1024;
export const MAX_CREATOR_SUBMISSION = Math.ceil(MAX_CREATOR_MODEL / 3) * 4 + 4096;
// Stock Surf members 49 and 54 from the 12 clean Black/White matrix fixtures.
const STOCK_SURF = new Set([
  '2735e854c2052ee5c0d163a813a0e394aad458c5c6a1f3a0e4dbe17f96ea049a',
  '81785f3b2c57baf40023828fa520894da17f3841e734f38d8a40c7bdd269c464',
]);
const fields = ['schema','version','creator','title','description','testing','permission','model'];
const plain = (value, max, empty = false) => typeof value === 'string' && value === value.trim() &&
  (empty || !!value.length) && value.length <= max && !/[<>\p{Cc}\p{Cf}]/u.test(value);

export async function makeCreatorSubmission(metadata, file) {
  if (!file || file.size < 20 || file.size > MAX_CREATOR_MODEL || !/\.nsbmd$/i.test(file.name))
    throw new Error('Choose a creator-owned .nsbmd Surf model under 2 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const packet = { schema: 'rpm-creator-submission', version: 1, ...metadata, model: btoa(raw) };
  await parseCreatorSubmission(JSON.stringify(packet));
  return packet;
}

export async function parseCreatorSubmission(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_CREATOR_SUBMISSION) throw new Error('Submission is too large.');
  const packet = JSON.parse(raw);
  if (!packet || typeof packet !== 'object' || Object.keys(packet).length !== fields.length ||
      Object.keys(packet).some(key => !fields.includes(key)) || packet.schema !== 'rpm-creator-submission' ||
      packet.version !== 1 || packet.permission !== true || !plain(packet.creator,100) || !plain(packet.title,100) ||
      !plain(packet.description,400,true) || !['unreported','author-reported'].includes(packet.testing) ||
      typeof packet.model !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(packet.model))
    throw new Error('The creator submission metadata or file encoding is invalid.');
  const bytes = Uint8Array.from(atob(packet.model), character => character.charCodeAt(0));
  if (bytes.length > MAX_CREATOR_MODEL || !modelHeader(bytes)) throw new Error('Only structurally valid Nintendo DS models are supported.');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const revision = [...hash].map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (STOCK_SURF.has(revision)) throw new Error('This file matches known stock Black/White Surf data.');
  if (isFlyModel(bytes)) throw new Error('Fly skeletons are ineligible for this Surf submission route.');
  if (checkModel(bytes).errors.length) throw new Error('The Surf model failed geometry validation.');
  const { model, ...metadata } = packet;
  return { metadata, bytes, revision };
}
