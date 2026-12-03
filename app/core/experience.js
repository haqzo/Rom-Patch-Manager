import { validateLoadout } from './loadouts.js';
import { modelFile, validMember } from './platforms.js';

const slug = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value) && value !== 'constructor' && value !== 'prototype';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, allowed) => object(value) && Object.keys(value).every(key => allowed.includes(key));
const text = (value, max) => typeof value === 'string' && value.trim() === value && value.length > 0 &&
  value.length <= max && !/[<>\p{Cc}\p{Cf}]/u.test(value);
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const localized = value => keys(value, ['en', 'es', 'zh']) && text(value.en, 240) &&
  Object.values(value).every(label => text(label, 240));

export function checkPortablePreset(record, lib) {
  validateLoadout(record);
  const { items, battle, platforms, extras } = record.picks;
  if (record.profile || record.customCount || record.picks.effects?.hideWind || extras.length || Object.values(platforms).some(a => a.kind === 'stock') ||
      Object.values(items).includes('fly-no-effects')) throw new Error('Public presets can reference published creator assets only.');
  if (!Object.keys(items).length && !Object.keys(battle).length && !Object.keys(platforms).length && !record.regional)
    throw new Error('The preset has no shareable selections.');
  for (const [category, id] of Object.entries(items)) {
    if (!lib.categories.some(c => c.id === category && !c.hidden) ||
        !lib.items.some(item => item.id === id && item.cat === category && !item.archived))
      throw new Error(`Unavailable catalog item: ${id}`);
  }
  for (const [member, assignment] of Object.entries(battle)) {
    const scene = lib.battle.scenes.find(s => s.id === assignment.scene && !s.archived);
    if (!scene || !lib.battle.slots.some(s => s.model === Number(member)) ||
        (assignment.mode === 'both' && (!scene.anim || scene.modelOnly || ['58','60'].includes(member))))
      throw new Error(`Unavailable or unsafe background selection: ${assignment.scene} #${member}`);
  }
  for (const [member, assignment] of Object.entries(platforms)) {
    const model = lib.platforms?.models.find(m => m.id === assignment.id && !m.archived);
    if (!validMember(Number(member)) || (assignment.kind === 'model' && !modelFile(model, Number(member), lib)))
      throw new Error(`Unavailable platform model: ${assignment.id} #${member}`);
  }
  return record;
}

export function catalogFilterKeys(category) {
  const keys = ['by','source','order','selectedOnly'];
  if (category === 'platforms') keys.push('kind','number','variant','compatibleOnly');
  if (category === 'battle') keys.push('motion');
  return keys;
}

export function validateExperience(config, lib) {
  if (config === undefined) return;
  if (!keys(config, ['version','groups','presets','metadata','announcements','filters']) || config.version !== 1)
    throw new Error('Experience configuration must use version 1.');
  const available = new Set(lib.categories.map(c => c.id));
  if (config.filters !== undefined && (!object(config.filters) ||
      Object.entries(config.filters).some(([id, controls]) => !available.has(id) || !Array.isArray(controls) ||
        new Set(controls).size !== controls.length || controls.some(control => !catalogFilterKeys(id).includes(control))))) {
    throw new Error('Invalid catalog filter configuration.');
  }
  const groups = config.groups ?? [];
  if (!Array.isArray(groups) || groups.length > 20) throw new Error('Invalid navigation groups.');
  const seenGroups = new Set(), seenCategories = new Set();
  for (const group of groups) {
    if (!keys(group, ['key','name','ids']) || !slug(group.key) || seenGroups.has(group.key) || !localized(group.name) ||
        !Array.isArray(group.ids) || !group.ids.length ||
        group.ids.some(id => !available.has(id) || seenCategories.has(id) || !seenCategories.add(id)))
      throw new Error('Navigation group names, IDs and category assignments must be valid and unique.');
    seenGroups.add(group.key);
  }
  const presets = config.presets ?? [];
  if (!Array.isArray(presets) || presets.length > 100) throw new Error('Invalid reviewed preset catalog.');
  const seen = new Set();
  for (const entry of presets) {
    if (!keys(entry, ['id','creator','tags','featured','revision','record']) ||
        !slug(entry.id) || seen.has(entry.id) || !text(entry.creator, 100) ||
        (entry.featured !== undefined && typeof entry.featured !== 'boolean') ||
        typeof entry.revision !== 'string' || !/^[a-f0-9]{64}$/.test(entry.revision) ||
        !Array.isArray(entry.tags) || entry.tags.length > 8 || !entry.tags.every(tag => text(tag, 30)) ||
        !text(entry.record?.name, 100) || (entry.record?.description && !text(entry.record.description, 400)))
      throw new Error('Invalid reviewed preset metadata.');
    checkPortablePreset(entry.record, lib);
    seen.add(entry.id);
  }
  const metadata = config.metadata ?? {};
  const ids = new Set([...lib.items, ...lib.battle.scenes, ...(lib.platforms?.models || [])].map(asset => asset.id));
  if (!object(metadata) || Object.entries(metadata).some(([id, value]) => !ids.has(id) ||
      !keys(value, ['source','added','updated','revision','testing','certification']) || !['team','community'].includes(value.source) ||
      (value.added !== undefined && !day(value.added)) || (value.updated !== undefined && !day(value.updated)) ||
      (value.added && value.updated && value.added > value.updated) ||
      (value.revision !== undefined && (typeof value.revision !== 'string' || !/^[a-f0-9]{64}$/.test(value.revision))) ||
      (value.testing !== undefined && (!value.revision || !['unreported','author-reported'].includes(value.testing))) ||
      (value.certification !== undefined && !validCertification(value.certification))))
    throw new Error('Invalid asset provenance metadata.');
  if (config.announcements !== undefined && (!Array.isArray(config.announcements) ||
      config.announcements.length > 5 || !config.announcements.every(localized)))
    throw new Error('Invalid announcements.');
}

function validCertification(value) {
  return keys(value, ['by','date','scope','revision']) && certifiers.includes(value.by) &&
    day(value.date) && text(value.scope, 240) && typeof value.revision === 'string' && /^[a-f0-9]{64}$/.test(value.revision);
}

export const certifiers = ['haqzo', 'matoriuko-cmd'];

const fileIdentity = value => String(value || '').replace(/^draft:dev\//, '').replace(/^lib:/, '');
export function assetSignature(lib, id) {
  const item = lib.items.find(asset => asset.id === id);
  if (item) return item.writes.map(write => [write.path, write.member, fileIdentity(write.file)])
    .sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
  const scene = lib.battle.scenes.find(asset => asset.id === id);
  if (scene) return [fileIdentity(scene.model), fileIdentity(scene.anim), !!scene.modelOnly];
  const model = lib.platforms?.models.find(asset => asset.id === id);
  if (model) return Array.from({length:34}, (_, member) => fileIdentity(modelFile(model, member, lib)));
  return null;
}
export async function certificationRevision(lib, id) {
  const signature = assetSignature(lib, id);
  return signature ? presetRevision(signature) : '';
}

export async function currentCertifications(lib) {
  const checked = new Set();
  await Promise.all(Object.entries(lib.experience?.metadata || {}).map(async ([id, metadata]) => {
    if (metadata.certification && await certificationRevision(lib, id) === metadata.certification.revision) checked.add(id);
  }));
  return checked;
}

export async function presetRevision(record) {
  const bytes = new TextEncoder().encode(JSON.stringify(record));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...hash].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function parsePresetSubmission(raw, lib) {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > 64 * 1024)
    throw new Error('Submission file is too large.');
  const submission = JSON.parse(raw);
  if (!keys(submission, ['schema','version','permission','creator','tags','record']) ||
      submission.schema !== 'rpm-preset-submission' || submission.version !== 1 || submission.permission !== true)
    throw new Error('A version 1 preset submission and redistribution permission are required.');
  const entry = { id: 'submission', creator: submission.creator, tags: submission.tags, revision: '0'.repeat(64), record: submission.record };
  validateExperience({ version: 1, presets: [entry] }, lib);
  return submission;
}

export async function assertPresetRevisions(config) {
  for (const entry of config?.presets || []) {
    if (await presetRevision(entry.record) !== entry.revision)
      throw new Error(`The reviewed preset ${entry.id} has changed. Review it and record its new revision.`);
  }
}
