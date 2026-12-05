export const MAX_LOADOUT_BYTES = 64 * 1024;
const MAX_RECORDS = 60;
const STORAGE_BYTES = MAX_LOADOUT_BYTES * 8;
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);
const families = ['bw', 'firered'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' && idPattern.test(value) && !forbiddenKeys.has(value);
const slot = (value, limit) => /^(?:0|[1-9][0-9]?)$/.test(value) && Number(value) < limit;
const text = (value, max) => typeof value === 'string' && value.length <= max && !/[\p{Cc}]/u.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const fields = (value, required, optional = []) => object(value) && required.every(key => Object.hasOwn(value, key))
  && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
const entries = (value, limit, check) => object(value) && Object.keys(value).length <= limit
  && Object.entries(value).every(([key, member]) => !forbiddenKeys.has(key) && check(key, member));
const require = (condition, code = 'loadInvalid') => { if (!condition) throw new Error(code); };
const now = () => new Date().toISOString();
export const emptyPicks = () => ({ items: {}, battle: {}, platforms: {}, extras: [] });

function parse(raw, limit) {
  require(typeof raw === 'string' && new TextEncoder().encode(raw).length <= limit, 'loadTooLarge');
  try {
    return JSON.parse(raw, (key, value) => {
      require(!forbiddenKeys.has(key));
      return value;
    });
  } catch { throw new Error('loadInvalid'); }
}

export function validateLoadout(record) {
  require(object(record) && record.schema === 'rpm-loadout');
  require(record.schemaVersion === 1, 'loadVersion');
  require(fields(record, ['schema', 'schemaVersion', 'id', 'name', 'family', 'description',
    'createdAt', 'updatedAt', 'picks'], ['regional', 'profile', 'customCount']));
  require(id(record.id) && text(record.name, 100) && record.name.trim() === record.name && !!record.name
    && text(record.description, 400) && families.includes(record.family)
    && date(record.createdAt) && date(record.updatedAt) && record.createdAt <= record.updatedAt);
  const { picks, regional, profile, customCount } = record;
  require(fields(picks, ['items', 'battle', 'platforms', 'extras'], ['effects']));
  if(picks.effects!==undefined) require(record.family==='bw' && fields(picks.effects,['hideWind']) && typeof picks.effects.hideWind==='boolean');
  require(entries(picks.items, 64, (key, value) => id(key) && id(value)));
  require(entries(picks.battle, 50, (key, value) => slot(key, 100)
    && fields(value, ['scene', 'mode']) && id(value.scene) && ['model', 'both'].includes(value.mode)));
  require(entries(picks.platforms, 34, (key, value) => slot(key, 100)
    && (fields(value, ['kind']) && ['keep', 'stock'].includes(value.kind)
      || fields(value, ['kind', 'id']) && value.kind === 'model' && id(value.id))));
  require(Array.isArray(picks.extras) && picks.extras.length <= 64 && picks.extras.every(id)
    && new Set(picks.extras).size === picks.extras.length);
  if (record.family === 'firered') {
    require(Object.values(picks).every(value => !Object.keys(value).length));
    require(regional === undefined || regional === 'lapras-2d');
  } else require(regional === undefined);
  if (profile !== undefined) require(fields(profile, ['code', 'revision'], ['crc32']) && typeof profile.code === 'string' &&
    (record.family === 'bw' ? /^IR[AB][OEPSFDIJ]$/ : /^BPR[OEPSFDIJ]$/).test(profile.code)
    && Number.isInteger(profile.revision) && profile.revision >= 0 && profile.revision <= 255
    && (profile.crc32 === undefined || typeof profile.crc32 === 'string' && /^[A-F0-9]{8}$/.test(profile.crc32)));
  if (customCount !== undefined) require(Number.isInteger(customCount) && customCount >= 0 && customCount <= 999);
  if (record.family === 'firered') require((customCount || 0) <= 1 && !(regional && customCount));
  return record;
}

export const parseLoadout = raw => validateLoadout(parse(raw, MAX_LOADOUT_BYTES));

export function makeLoadout(snapshot, { name, description = '', previous, timestamp = now() }) {
  return validateLoadout({
    schema: 'rpm-loadout', schemaVersion: 1, id: previous?.id || crypto.randomUUID(),
    name: name.trim(), description: description.trim(), family: snapshot.family,
    createdAt: previous?.createdAt || timestamp,
    updatedAt: previous && previous.updatedAt > timestamp ? previous.updatedAt : timestamp,
    picks: snapshot.picks,
    ...(snapshot.regional ? { regional: snapshot.regional } : {}),
    ...(snapshot.profile ? { profile: snapshot.profile } : {}),
    ...(snapshot.customCount ? { customCount: snapshot.customCount } : {}),
  });
}

export function mergePicks(current, incoming) {
  return {
    items: { ...current.items, ...incoming.items },
    battle: { ...current.battle, ...incoming.battle },
    platforms: { ...current.platforms, ...incoming.platforms },
    extras: [...new Set([...current.extras, ...incoming.extras])],
    ...(incoming.effects || current.effects ? {effects:{...(current.effects||{}),...(incoming.effects||{})}} : {}),
  };
}

export function selectionSignature(snapshot) {
  const { family, picks, regional, customCount } = snapshot;
  const sorted = value => Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
  const battle = Object.fromEntries(Object.entries(picks.battle).map(([key, { scene, mode }]) => [key, [scene, mode]]));
  const platforms = Object.fromEntries(Object.entries(picks.platforms).map(([key, { kind, id }]) => [key, [kind, id]]));
  // Extras order determines precedence when two bundles write the same member.
  return JSON.stringify([family, sorted(picks.items), sorted(battle), sorted(platforms), picks.extras, regional || '', customCount || 0, ...(picks.effects ? [picks.effects.hideWind] : [])]);
}

export const LOADOUT_STORAGE_KEY = 'rpm-loadouts-v1';
const emptyState = () => ({ version: 1, records: [], recovery: false, sessions: {} });

function readState(raw) {
  if (raw === null) return emptyState();
  return validateState(parse(raw, STORAGE_BYTES));
}

function validateState(state) {
  require(fields(state, ['version', 'records', 'recovery', 'sessions']) && state.version === 1 &&
    typeof state.recovery === 'boolean' && Array.isArray(state.records) && state.records.length <= MAX_RECORDS);
  state.records.forEach(validateLoadout);
  require(new Set(state.records.map(record => record.id)).size === state.records.length);
  require(entries(state.sessions, 2, (family, record) => families.includes(family) && validateLoadout(record).family === family));
  return state;
}

export function loadoutStore(storage) {
  let state = emptyState(), raw = null, status = '', readable = false;
  function reload() {
    try {
      raw = storage.getItem(LOADOUT_STORAGE_KEY);
      state = readState(raw);
      status = '';
      readable = true;
    } catch { status = 'loadStorageRead'; readable = false; }
    return state;
  }
  reload();
  return {
    get state() { return state; },
    get status() { return status; },
    reload,
    change(update, expected) {
      try {
        if (storage.getItem(LOADOUT_STORAGE_KEY) !== raw) {
          reload();
          return 'loadStorageConflict';
        }
      } catch {
        status = 'loadStorageWrite';
        return status;
      }
      if (!readable) return 'loadStorageRead';
      if (expected && !state.records.some(record => record.id === expected.id &&
          (record === expected || JSON.stringify(record) === JSON.stringify(expected)))) return 'loadRecordStale';
      const next = update(state);
      if (next.records.length > MAX_RECORDS) return 'loadLimit';
      const serialized = JSON.stringify(next);
      if (new TextEncoder().encode(serialized).length > STORAGE_BYTES) return 'loadLimit';
      try {
        validateState(next);
        storage.setItem(LOADOUT_STORAGE_KEY, serialized);
        raw = serialized;
        state = next;
        status = '';
        return '';
      } catch {
        status = 'loadStorageWrite';
        return status;
      }
    },
  };
}
