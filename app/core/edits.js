/*
 * Library edits (dev mode). One JSON document, library-src/community/edits.json, describes every change made from
 * dev mode on top of the generated library: item / scene edits, new items, archive + remove, categories, order,
 * previews and official presets. The same functions run in the site build (scripts/add-community.mjs) and in the
 * browser (dev mode preview), so what you preview is what gets published.
 *
 * File references in edits: "lib:<name>" = a file already in the library (app/library/files/<name>);
 * anything else = a path inside library-src/community/ (e.g. "dev/ab12cd34.nsbmd").
 */
import { GROUPS, SLOT, PLATFORM_PATH, validMember, modelFile } from './platforms.js';

import { validateExperience } from './experience.js';
import { validateAppearanceGroups } from './appearance-groups.js';

const PLATFORM_EDITS = ['platformModels', 'platformGroups', 'platformSlots'];
export const EMPTY_EDITS = () => ({ version: 1, items: {}, scenes: {}, remove: [], categories: {}, categoryOrder: [], order: {}, previews: {}, presets: [], platformModels: {}, platformGroups: {}, platformSlots: {} });

export function normalizeEdits(e) {
  const E = { ...EMPTY_EDITS(), ...(e || {}) };
  for (const k of ['items', 'scenes', 'categories', 'order', 'previews', ...PLATFORM_EDITS]) E[k] = { ...(E[k] || {}) };
  for (const k of ['remove', 'categoryOrder', 'presets']) E[k] = [...(E[k] || [])];
  return E;
}

const ITEM_FIELDS = ['cat', 'name', 'by', 'desc', 'linked', 'view'];
const SCENE_FIELDS = ['name', 'by', 'desc', 'modelOnly', 'native', 'modes'];
const BUILT_IN = new Set(['surf','fly','battle','platforms','hmbg','title','world']);
const ARCHIVES = new Set(['a/0/7/5','a/0/1/1','a/1/1/5','a/1/6/0','a/1/5/7']);
export function safeRelativeRef(value) {
  return typeof value === 'string' && value.length <= 240 &&
    value.split('/').every(part => /^[a-z0-9_][a-z0-9._ -]*$/i.test(part) && !part.endsWith('.'));
}
const CAT_FIELDS = ['name', 'hint', 'icon', 'target', 'accepts', 'path', 'members'];

function sortBy(list, order, key = (x) => x.id) {
  if (!order?.length) return list;
  const pos = new Map(order.map((id, i) => [id, i]));
  return list.map((x, i) => [x, pos.has(key(x)) ? pos.get(key(x)) : order.length + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
}

/**
 * Apply edits to a library object (mutates and returns it).
 * resolve(ref) → library file name for a file reference.
 */
export function applyEdits(lib, edits, resolve) {
  const E = normalizeEdits(edits);
  const R = (ref) => (ref == null ? ref : resolve(ref));
  // categories: edit existing, create new generic ones (pick one item, like Surf)
  for (const [id, c] of Object.entries(E.categories)) {
    let cat = lib.categories.find((x) => x.id === id);
    if (!cat) {
      if (id === 'battle' || id === 'import' || id === 'dev' || id === 'presets') continue;
      cat = { id, icon: 'box', name: { en: id }, hint: { en: '' }, target: '', pick: 'one' };
      lib.categories.push(cat);
    }
    for (const f of CAT_FIELDS) if (c[f] !== undefined) cat[f] = c[f];
    if (c.hidden !== undefined) { if (c.hidden) cat.hidden = true; else delete cat.hidden; }
  }
  if (E.categoryOrder.length) lib.categories = sortBy(lib.categories, E.categoryOrder);
  // items
  for (const [id, d] of Object.entries(E.items)) {
    let it = lib.items.find((x) => x.id === id);
    if (!it) {
      if (!d.cat || !d.writes?.length) continue; // not enough to create an item
      it = { id, cat: d.cat, name: d.name || { en: id }, by: d.by || '', writes: [] };
      lib.items.push(it);
    }
    for (const f of ITEM_FIELDS) if (d[f] !== undefined) { if (d[f] === null) delete it[f]; else it[f] = f === 'view' ? { ...d.view, model: R(d.view.model), ...(d.view.anim ? { anim: R(d.view.anim) } : {}) } : d[f]; }
    if (d.writes) it.writes = d.writes.map((w) => ({ path: w.path, member: w.member, file: R(w.file) }));
    if (d.writes && d.view === undefined && it.view) { // keep the 3D preview pointing at a model of this item
      const m = it.writes.find((w) => /\.nsbmd$/i.test(w.file));
      if (m && !it.writes.some((w) => w.file === it.view.model)) it.view = { ...it.view, model: m.file };
    }
    if (!it.view && d.writes) { const m = it.writes.find((w) => /\.nsbmd$/i.test(w.file)); if (m) it.view = { model: m.file, kind: 'object' }; }
    if (d.archived !== undefined) { if (d.archived) it.archived = true; else delete it.archived; }
  }
  // battle scenes
  const B = lib.battle;
  for (const [id, d] of Object.entries(E.scenes)) {
    let sc = B.scenes.find((x) => x.id === id);
    if (!sc) {
      if (!d.model) continue;
      sc = { id, name: d.name || { en: id }, by: d.by || '', model: R(d.model) };
      B.scenes.push(sc);
    }
    for (const f of SCENE_FIELDS) if (d[f] !== undefined) { if (d[f] === null || d[f] === false) delete sc[f]; else sc[f] = d[f]; }
    if (d.model) sc.model = R(d.model);
    if (d.anim !== undefined) { if (d.anim) { sc.anim = R(d.anim); } else { delete sc.anim; sc.modelOnly = true; } }
    if (d.archived !== undefined) { if (d.archived) sc.archived = true; else delete sc.archived; }
  }
  if (lib.platforms || PLATFORM_EDITS.some(k => Object.keys(E[k]).length)) {
    const P = lib.platforms ||= { version: 1, models: [], groups: {}, slots: {} };
    for (const [id, d] of Object.entries(E.platformModels)) {
      let model = P.models.find(m => m.id === id);
      if (!model) { model = { id }; P.models.push(model); }
      for (const k of ['name', 'by', 'desc', 'empty', 'members']) if (d[k] !== undefined) model[k] = d[k];
      if (d.file) { model.file = R(d.file); delete model.set; }
      if (d.archived !== undefined) { if (d.archived) model.archived = true; else delete model.archived; }
    }
    for (const [editKey, collection] of [['platformGroups', 'groups'], ['platformSlots', 'slots']]) {
      for (const [id, d] of Object.entries(E[editKey])) {
        const metadata = P[collection][id] ||= {};
        for (const k of ['name', 'desc', 'status', 'evidence', 'suggested']) if (d[k] !== undefined) metadata[k] = d[k];
      }
    }
  }
  // permanent removal
  const gone = new Set(E.remove);
  lib.items = lib.items.filter((x) => !gone.has(x.id));
  B.scenes = B.scenes.filter((x) => !gone.has(x.id));
  if (lib.platforms) lib.platforms.models = lib.platforms.models.filter(m => !gone.has(m.id) && !gone.has(m.set));
  for (const st of B.sets) for (const [m, sid] of Object.entries(st.assign)) if (gone.has(sid)) delete st.assign[m];
  // order inside each category (items) and of the battle scenes
  for (const [cat, order] of Object.entries(E.order)) {
    if (cat === 'battle') { B.scenes = sortBy(B.scenes, order); continue; }
    const inCat = lib.items.filter((x) => x.cat === cat), others = lib.items.filter((x) => x.cat !== cat);
    const sorted = sortBy(inCat, order);
    const first = lib.items.findIndex((x) => x.cat === cat);
    lib.items = first < 0 ? others : [...others.slice(0, first), ...sorted, ...others.slice(first)];
  }
  // official presets
  lib.presets = E.presets.map((p) => ({ id: p.id, name: p.name, ...(p.desc ? { desc: p.desc } : {}), ...(p.group ? { group: p.group } : {}), ...(p.by ? { by: p.by } : {}), ...(p.featured ? { featured: true } : {}), items: { ...(p.items || {}) }, battle: { ...(p.battle || {}) }, ...(p.platforms ? { platforms: structuredClone(p.platforms) } : {}), ...(p.hidden ? { hidden: true } : {}) }));
  if(E.appearanceGroups!==undefined)lib.appearanceGroups=structuredClone(E.appearanceGroups);
  else delete lib.appearanceGroups;
  if (E.experience !== undefined) lib.experience = structuredClone(E.experience);
  else delete lib.experience;
  return lib;
}

/** Everything that would break: missing files, unknown ids, empty items. exists(ref) → boolean. */
export function validateEdits(lib, edits, exists) {
  const E = normalizeEdits(edits), out = [];
  const bad = (msg) => out.push({ level: 'error', msg }), warn = (msg) => out.push({ level: 'warn', msg });
  const refOk = (ref, where) => {
    if (!ref) return;
    const library = typeof ref === 'string' && ref.startsWith('lib:');
    const name = library ? ref.slice(4) : ref;
    if (!safeRelativeRef(name) || (library && name.includes('/'))) bad(`${where}: invalid file reference`);
    else if (!exists(ref)) bad(`${where}: file “${ref}” is missing`);
  };
  const catIds = new Set([...lib.categories.map((c) => c.id), ...Object.keys(E.categories)]);
  for (const [id, d] of Object.entries(E.items)) {
    const known = lib.items.some((x) => x.id === id);
    if (!known && (!d.cat || !d.writes?.length)) bad(`New item “${id}” needs a category and at least one file`);
    if (d.cat && (!catIds.has(d.cat) || d.cat === 'battle')) bad(`Item “${id}”: unknown category “${d.cat}”`);
    const platform = (d.cat || lib.items.find(item => item.id === id)?.cat) === 'platforms';
    const destinations = new Set();
    for (const w of d.writes || []) {
      if (platform && (w.path !== PLATFORM_PATH || !validMember(w.member) || destinations.has(w.member) ||
                       !/\.nsbmd$/i.test(w.file || ''))) bad(`Platform set “${id}”: invalid model destination #${w.member}`);
      destinations.add(w.member);
      if (!ARCHIVES.has(w.path)) bad(`Item “${id}”: unsupported archive path “${w.path}”`);
      if (w.member != null && (!Number.isInteger(+w.member) || +w.member < 0)) bad(`Item “${id}”: bad entry number “${w.member}”`);
      refOk(w.file, `Item “${id}”`);
    }
    if (d.view?.model) refOk(d.view.model, `Item “${id}” preview model`);
    if (d.view?.anim) refOk(d.view.anim, `Item “${id}” preview animation`);
    if (d.name && !d.name.en) warn(`Item “${id}” has no English name`);
  }
  for (const [id, d] of Object.entries(E.scenes)) {
    if (!lib.battle.scenes.some((x) => x.id === id) && !d.model) bad(`New battle background “${id}” needs a model`);
    refOk(d.model, `Battle background “${id}”`); if (d.anim) refOk(d.anim, `Battle background “${id}” animation`);
    for (const m of d.native || []) if (!lib.battle.slots.some((s) => s.model === +m)) bad(`Battle background “${id}”: unknown battle type ${m}`);
  }
  for (const [id, c] of Object.entries(E.categories)) {
    if (!lib.categories.some(category => category.id === id) && !c.name?.en) bad(`New category “${id}” needs a name`);
    if (BUILT_IN.has(id)) {
      if (['path', 'members', 'accepts'].some(key => Object.hasOwn(c, key))) bad(`Built-in destinations are fixed for “${id}”`);
    } else if (c.path !== undefined && (!ARCHIVES.has(c.path) || !Array.isArray(c.members) || !c.members.length ||
      c.members.some(member => !Number.isInteger(member) || member < 0 || member > 4095) ||
      !Array.isArray(c.accepts) || !c.accepts.length || c.accepts.some(kind => !['BMD0','BCA0','BTX0'].includes(kind)))) {
      bad(`Invalid archive route for category “${id}”`);
    }
  }
  for (const [id, ref] of Object.entries(E.previews)) {
    if (!/^[a-z0-9][a-z0-9._-]{0,95}$/i.test(id)) bad('Invalid preview ID');
    refOk(ref, `Preview of “${id}”`);
  }
  const gone = new Set(E.remove);
  const itemIds = new Set([...lib.items.map((x) => x.id), ...Object.keys(E.items)].filter((x) => !gone.has(x)));
  const sceneIds = new Set([...lib.battle.scenes.map((x) => x.id), ...Object.keys(E.scenes)].filter((x) => !gone.has(x)));
  const platformModels = new Map((lib.platforms?.models || []).filter(m => !gone.has(m.id) && !gone.has(m.set))
    .map(m => [m.id, m]));
  for (const [id, d] of Object.entries(E.platformModels)) {
    const base = platformModels.get(id);
    const edited = { ...base, ...d, id };
    if (d.file) delete edited.set;
    if (!/^platform-[a-z0-9-]+$/.test(id) || (!base && (itemIds.has(id) || sceneIds.has(id))) ||
        (typeof edited.by !== 'string' || !edited.by.trim()) || !['en', 'zh', 'es'].every(lang => typeof edited.name?.[lang] === 'string' && edited.name[lang].trim()))
      bad(`Platform model “${id}” requires a unique ID, three names and a creator`);
    if ((!edited.set && !/\.nsbmd$/i.test(edited.file || '')) || (d.members !== undefined &&
        d.members !== null && (!Array.isArray(d.members) || !d.members.length ||
        new Set(d.members).size !== d.members.length || !d.members.every(validMember))))
      bad(`Platform model “${id}”: invalid NSBMD or member restriction`);
    refOk(d.file, `Platform model “${id}”`);
    if (!gone.has(id)) platformModels.set(id, edited);
  }
  for (const [key, isGroup] of [['platformGroups', true], ['platformSlots', false]]) {
    for (const [id, d] of Object.entries(E[key])) {
      const index = Number(id);
      const valid = String(index) === id && (isGroup ? !!GROUPS[index] : validMember(index));
      const allowed = ['name', 'desc', 'status', 'evidence', 'suggested'];
      const members = isGroup ? GROUPS[index] : SLOT[index] ? [index] : [];
      if (!valid || Object.keys(d).some(k => !allowed.includes(k)) ||
          (d.status && !['unconfirmed', 'verified'].includes(d.status)) ||
          (d.status === 'verified' && (typeof d.evidence !== 'string' || !d.evidence.trim())) ||
          (d.suggested && !platformModels.has(d.suggested)))
        bad(`Invalid platform ${isGroup ? 'group' : 'member'} metadata “${id}”`);
      if (d.suggested && members?.length) {
        const model = platformModels.get(d.suggested);
        if (model && !members.every(member => modelFile(model, member, lib))) bad(`Suggested model for platform ${id} is incompatible`);
      }
    }
  }
  const seen = new Set();
  for (const p of E.presets) {
    if (!p.id || seen.has(p.id)) bad(`Preset “${p.id || '?'}”: missing or duplicate id`); seen.add(p.id);
    if (p.featured && !['Haqzo','MaToRiuKo'].includes(p.by)) bad(`Featured official preset “${p.id}” needs maintainer attribution`);
    if (!p.name?.en) bad(`Preset “${p.id}” needs a name`);
    for (const [cat, id] of Object.entries(p.items || {})) { if (!catIds.has(cat)) bad(`Preset “${p.id}”: unknown category “${cat}”`); if (!itemIds.has(id)) bad(`Preset “${p.id}”: item “${id}” doesn't exist`); }
    for (const [m, a] of Object.entries(p.battle || {})) {
      if (!lib.battle.slots.some((s) => s.model === +m)) bad(`Preset “${p.id}”: unknown battle type ${m}`);
      if (!sceneIds.has(a.scene)) bad(`Preset “${p.id}”: battle background “${a.scene}” doesn't exist`);
    }
    for (const [m, a] of Object.entries(p.platforms || {})) {
      const member = Number(m);
      if (!validMember(member) || String(member) !== m || !a || !['keep', 'stock', 'model'].includes(a.kind) ||
          (a.kind === 'model' && !modelFile(platformModels.get(a.id), member, lib)))
        bad(`Preset “${p.id}”: invalid platform assignment for #${m}`);
      if (a && Object.keys(a).some(key => key !== 'kind' && !(key === 'id' && a.kind === 'model')))
        bad(`Preset “${p.id}”: platform assignments may only contain library references`);
    }
    if (!Object.keys(p.items || {}).length && !Object.keys(p.battle || {}).length && !Object.keys(p.platforms || {}).length) warn(`Preset “${p.id}” is empty`);
  }
  for (const id of gone) for (const p of E.presets) if (Object.values(p.items || {}).includes(id) || Object.values(p.battle || {}).some((a) => a.scene === id)) bad(`“${id}” is removed but preset “${p.id}” still uses it`);
  try {
    if(E.appearanceGroups!==undefined)validateAppearanceGroups(applyEdits(structuredClone(lib),E,ref=>ref.startsWith('lib:')?ref.slice(4):ref),E.appearanceGroups);
    if (E.experience !== undefined) validateExperience(E.experience, applyEdits(structuredClone(lib), E,
      ref => ref.startsWith('lib:') ? ref.slice(4) : ref));
  } catch (error) { bad(error.message); }
  return out;
}

/** Short human list of what an edits document changes compared to another (for "review before publishing"). */
export function describeEdits(before, after) {
  const A = normalizeEdits(before), B = normalizeEdits(after), out = [];
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const [k, label] of [['items', 'Item'], ['scenes', 'Battle background'], ['categories', 'Category'], ['platformModels', 'Platform model'],
    ['platformGroups', 'Platform group'], ['platformSlots', 'Platform member']]) {
    for (const id of new Set([...Object.keys(A[k]), ...Object.keys(B[k])])) {
      if (!A[k][id]) out.push(`${label} “${id}”: new edit (${Object.keys(B[k][id]).join(', ')})`);
      else if (!B[k][id]) out.push(`${label} “${id}”: edit undone`);
      else if (!same(A[k][id], B[k][id])) out.push(`${label} “${id}”: changed (${Object.keys(B[k][id]).filter((f) => !same(A[k][id][f], B[k][id][f])).join(', ')})`);
    }
  }
  for (const id of B.remove) if (!A.remove.includes(id)) out.push(`Remove “${id}” permanently`);
  for (const id of A.remove) if (!B.remove.includes(id)) out.push(`Un-remove “${id}”`);
  if (!same(A.categoryOrder, B.categoryOrder)) out.push('Category order changed');
  for (const k of new Set([...Object.keys(A.order), ...Object.keys(B.order)])) if (!same(A.order[k], B.order[k])) out.push(`Order changed in “${k}”`);
  for (const k of new Set([...Object.keys(A.previews), ...Object.keys(B.previews)])) if (!same(A.previews[k], B.previews[k])) out.push(`Preview picture for “${k}”`);
  const pa = new Map(A.presets.map((p) => [p.id, p])), pb = new Map(B.presets.map((p) => [p.id, p]));
  for (const [id, p] of pb) if (!pa.has(id)) out.push(`New preset “${p.name?.en || id}”`); else if (!same(pa.get(id), p)) out.push(`Preset “${p.name?.en || id}” changed`);
  for (const [id, p] of pa) if (!pb.has(id)) out.push(`Delete preset “${p.name?.en || id}”`);
  if(!same(A.appearanceGroups,B.appearanceGroups))out.push('Surf appearance groups changed');
  if (!same(A.experience, B.experience)) out.push('Website and reviewed community catalog configuration');
  return out;
}
