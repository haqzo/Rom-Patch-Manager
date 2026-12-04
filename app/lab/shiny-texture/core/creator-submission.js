import { stockCreatorModels } from './stock-creator-models.js';
import { checkModel, isFlyModel } from './check.js';
import { modelHeader } from './platforms.js';

export const MAX_CREATOR_MODEL = 2 * 1024 * 1024;
export const MAX_CREATOR_SUBMISSION = Math.ceil(MAX_CREATOR_MODEL / 3) * 4 + 4096;
const fields = ['schema','version','creator','title','description','testing','permission','model','kind'];
export const creatorKinds = ['surf', 'platform', 'battle'];
const plain = (value, max, empty = false) => typeof value === 'string' && value === value.trim() &&
  (empty || !!value.length) && value.length <= max && !/[<>\p{Cc}\p{Cf}]/u.test(value);

export async function makeCreatorSubmission(metadata, file) {
  if (!file || file.size < 20 || file.size > MAX_CREATOR_MODEL || !/\.nsbmd$/i.test(file.name))
    throw new Error('Choose a creator-owned .nsbmd model under 2 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const packet = { schema: 'rpm-creator-submission', version: metadata.kind ? 2 : 1, ...metadata, model: btoa(raw) };
  await parseCreatorSubmission(JSON.stringify(packet));
  return packet;
}

export async function parseCreatorSubmission(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_CREATOR_SUBMISSION) throw new Error('Submission is too large.');
  const packet = JSON.parse(raw);
  const kind = packet?.version === 1 ? 'surf' : packet?.kind;
  const versionValid = packet?.version === 1 ? !Object.hasOwn(packet, 'kind') : packet?.version === 2;
  if (!packet || typeof packet !== 'object' || Object.keys(packet).length !== (packet.version === 1 ? fields.length - 1 : fields.length) ||
      Object.keys(packet).some(key => !fields.includes(key)) || packet.schema !== 'rpm-creator-submission' ||
      !versionValid || !creatorKinds.includes(kind) || packet.permission !== true || !plain(packet.creator,100) || !plain(packet.title,100) ||
      !plain(packet.description,400,true) || !['unreported','author-reported'].includes(packet.testing) ||
      typeof packet.model !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(packet.model))
    throw new Error('The creator submission metadata or file encoding is invalid.');
  const bytes = Uint8Array.from(atob(packet.model), character => character.charCodeAt(0));
  if (bytes.length > MAX_CREATOR_MODEL || !modelHeader(bytes)) throw new Error('Only structurally valid Nintendo DS models are supported.');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const revision = [...hash].map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (stockCreatorModels.has(revision)) throw new Error('This file matches known stock Black/White model data.');
  if (isFlyModel(bytes)) throw new Error('Fly skeletons are ineligible for the single-model intake routes.');
  if (checkModel(bytes).errors.length) throw new Error('The model failed geometry validation.');
  const { model, ...metadata } = packet;
  return { metadata, bytes, revision, kind };
}
