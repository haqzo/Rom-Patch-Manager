import { fetchSubmissionIssues } from './community-handoff.js';
import { MAX_BACKUP_BYTES, makeDraftBackup, parseDraftBackup } from './core/draft-backup.js';
/*
 * Dev mode: library management (Haqzo & MaToRiuKo). Loaded only with ?dev.
 * Every change goes into a DRAFT (kept in this browser) = an edits.json document + new files.
 * The draft is previewed live in this browser only. Nothing reaches the website until "Publish"
 * (straight to the website, or as a pull request for review). Publishing needs a GitHub token with write
 * access to the repo: GitHub itself decides who may publish, not this page.
 */
import { EMPTY_EDITS, normalizeEdits, applyEdits, validateEdits, describeEdits } from './core/edits.js';

import { t } from './i18n.js';
import { MAX_CREATOR_SUBMISSION, parseCreatorSubmission } from './core/creator-submission.js';
import { assertPresetRevisions, parsePresetSubmission, presetRevision, certificationRevision, certifiers, catalogFilterKeys } from './core/experience.js';
import { GROUPS, MEMBERS, SLOT, modelFile, modelHeader, platformAssignments } from './core/platforms.js';
import { platformName } from './battle-platforms.js';
import { fingerprint } from './core/rom.js';
import { DEFAULT_APPEARANCES } from './core/appearance-groups.js';

export const REPO = 'haqzo/Rom-Patch-Manager';
const BRANCH = 'main', COMMUNITY = 'library-src/community', EDITS = `${COMMUNITY}/edits.json`;
const ICONS = ['wave', 'wing', 'mountain', 'disc', 'spark', 'star', 'flag', 'box', 'upload', 'eye', 'check'];
const MAGIC_EXT = { BMD0: 'nsbmd', BCA0: 'nsbca', BTX0: 'nsbtx', NARC: 'narc' };
const magicOf = (u8) => String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40) || 'item';
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), (c) => c.charCodeAt(0)));
async function sha(u8, n = 16) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', u8)); return [...h].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, n); }

// ---------------------------------------------------------------- GitHub sign-in (a token; GitHub checks the permissions)
const TOKEN_KEY = 'rpm-gh-token';
export const token = {
  get() { try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } },
  remembered() { try { return !!localStorage.getItem(TOKEN_KEY); } catch { return false; } },
  set(t, remember) { try { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, t); } catch { /* */ } },
  clear() { try { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); } catch { /* */ } },
};
export async function gh(path, { credential, ...opt } = {}) {
  // Owner test must never write to the live repository from the browser.
  if(!['GET','HEAD'].includes(String(opt.method||'GET').toUpperCase()))throw new Error('Publishing is disabled in this owner-test build.');
  const root = new URL(`https://api.github.com/repos/${REPO}/`);
  const url = path.startsWith('https://') ? new URL(path) : new URL(path || '.', root);
  if (url.origin !== root.origin || url.username || url.password ||
      (url.pathname !== '/user' && url.pathname !== root.pathname &&
       !url.pathname.startsWith(root.pathname))) throw new Error('Unsupported GitHub API endpoint.');
  if (!path) url.pathname = root.pathname.slice(0, -1);
  const tk = credential ?? token.get();
  const r = await fetch(url.href, { ...opt, redirect: 'error', headers: { ...(tk ? { Authorization: `Bearer ${tk}` } : {}), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.status === 404 && opt.allow404) return null;
  if (!r.ok) { let m = ''; try { m = (await r.json()).message; } catch { /* */ } throw new Error(`GitHub ${r.status}: ${m || r.statusText}${r.status === 401 ? ' (sign in again: the token is wrong or expired)' : ''}${r.status === 403 || r.status === 404 ? ` (your token needs write access to ${REPO})` : ''}`); }
  return r.status === 204 ? null : r.json();
}

// ---------------------------------------------------------------- browser storage for the draft
function kv() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('rpm-dev', 2);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'id' }); if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kvGet(key) {
  const database = await kv();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('kv');
    const request = transaction.objectStore('kv').get(key);
    transaction.oncomplete = () => { database.close(); resolve(request.result); };
    transaction.onabort = () => { database.close(); reject(transaction.error); };
  });
}
async function kvSet(key, value, expectedRevision) {
  const database = await kv();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('kv', 'readwrite');
    const store = transaction.objectStore('kv');
    let conflict;
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onabort = () => {
      database.close();
      reject(conflict || transaction.error || new Error('The local draft could not be saved.'));
    };
    if (expectedRevision === undefined) { store.put(value, key); return; }
    const request = store.get(key);
    request.onsuccess = () => {
      if ((request.result?.localRevision ?? 0) !== expectedRevision) {
        conflict = new Error('A newer draft was saved in another tab. Export a metadata backup and reload to reconcile it.');
        transaction.abort();
      } else store.put({ ...value, localRevision: expectedRevision + 1 }, key);
    };
  });
}

/** Merge independent field edits. Conflicts require review before any GitHub write. */
export function mergeEdits(base, mine, remote) {
  const B = normalizeEdits(base), M = normalizeEdits(mine), R = normalizeEdits(remote);
  const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  function merge(b, m, r, path) {
    if (same(m, b)) return r;
    if (same(r, b) || same(m, r)) return m;
    if ((b === undefined || plain(b)) && plain(m) && plain(r)) {
      return Object.fromEntries([...new Set([...Object.keys(b || {}), ...Object.keys(m), ...Object.keys(r)])]
        .map(k => [k, merge(b?.[k], m[k], r[k], `${path}/${k}`)]).filter(([, value]) => value !== undefined));
    }
    throw new Error(`Concurrent edits conflict at ${path}. Review the published and local changes before retrying.`);
  }
  const presets = e => Object.fromEntries(e.presets.map(p => [p.id, p]));
  const members = e => Object.fromEntries(e.remove.map(id => [id, true]));
  const indexed = e => ({ ...e, presets: presets(e), remove: members(e) });
  const result = merge(indexed(B), indexed(M), indexed(R), 'edits');
  const baseIds = B.presets.map(p => p.id);
  const known = new Set(baseIds);
  const remaining = new Set(Object.keys(result.presets));
  const orderOf = e => e.presets.map(p => p.id).filter(id => known.has(id) && remaining.has(id));
  const order = merge(baseIds.filter(id => remaining.has(id)), orderOf(M), orderOf(R), 'edits/preset order');
  const complete = [...new Set([...order, ...R.presets.map(p => p.id), ...M.presets.map(p => p.id)])];
  return clone({ ...result, presets: complete.filter(id => remaining.has(id)).map(id => result.presets[id]), remove: Object.keys(result.remove) });
}

export async function requireMaintainer(credential = token.get()) {
  if (!credential) throw new Error('Enter your existing GitHub token.');
  const user = await gh('https://api.github.com/user', { credential });
  if (!certifiers.includes(user.login?.toLowerCase())) throw new Error('Developer access is limited to Haqzo and MaToRiuKo.');
  const repo = await gh('', { credential });
  if (!repo.permissions?.push) throw new Error('This token needs its existing repository write access.');
  return { login:user.login, push:true };
}

export async function assertPublishPermission(request = gh) {
  const repo = await request('');
  if (!repo.permissions?.push) throw new Error('Sign in with a GitHub token that has write access first.');
}

export async function assertPublishHead(branch, expected, request = gh) {
  const latest = await request(`git/ref/heads/${branch}`);
  if (latest?.object?.sha !== expected) throw new Error('The published branch advanced. Review the current draft and retry.');
}

export function initLibraryDev(C) {
  const { S, esc, icon, toast, renderPanel, refreshChanges, checkModel, L, mb } = C;
  const $ = (id) => document.getElementById(id);
  const bundledEdits = { ...EMPTY_EDITS(), presets: clone(S.lib.presets || []),
    ...(S.lib.experience ? { experience: clone(S.lib.experience) } : {}) };
  const X = {
    pristine: clone(S.lib), // the published library as this browser got it
    draft: { edits: clone(bundledEdits), base: bundledEdits, files: {} },
    remoteLoaded: false, storageRevision: 0, preview: true, history: [], future: [], recorded: null, moderation: [], account: null, libCat: null, urls: new Map(), busy: '',
  };
  const E = () => X.draft.edits;
  const hasChanges = () => !same(normalizeEdits(X.draft.edits), normalizeEdits(X.draft.base));
  const fileMap = () => X.draft.files;

  // ---- loading: the published edits.json from GitHub (public, so it works signed out too) + the saved draft
  async function loadRemote(revision) {
    const f = await gh(`contents/${EDITS}?ref=${revision}`, { allow404: true });
    return f ? normalizeEdits(JSON.parse(fromB64(f.content))) : EMPTY_EDITS();
  }
  async function init() {
    const saved = await kvGet('draft').catch(() => null);
    X.storageRevision = saved?.localRevision ?? 0;
    X.moderation = await kvGet('moderation').catch(() => []) || [];
    X.history = saved?.history || [];
    X.future = saved?.future || [];
    if (saved) X.draft = { edits: normalizeEdits(saved.edits), base: normalizeEdits(saved.base), files: saved.files || {}, pending: saved.pending, baseSha: saved.baseSha };
    try {
      const ref = await gh(`git/ref/heads/${BRANCH}`);
      const remote = await loadRemote(ref.object.sha);
      X.remoteLoaded = true;
      if (!saved) {
        const edits = clone(remote);
        const remoteIds = new Set(edits.presets.map(preset => preset.id));
        edits.presets.push(...(X.pristine.presets || []).filter(preset => !remoteIds.has(preset.id)));
        if (!edits.experience && X.pristine.experience) edits.experience = clone(X.pristine.experience);
        X.draft = { edits, base: clone(remote), files: {}, baseSha: ref.object.sha };
      }
      else if (X.draft.baseSha !== ref.object.sha || !same(X.draft.base, remote)) {
        if (!same(X.draft.base, remote)) { X.history = []; X.future = []; }
        X.draft.edits = mergeEdits(X.draft.base, X.draft.edits, remote);
        X.draft.base = remote;
        X.draft.baseSha = ref.object.sha;
        await save();
      }
    } catch (e) { console.warn('dev: could not load edits.json', e); }
    X.recorded = clone(E());
    if (hasChanges() && X.preview) await applyPreview().catch(error => toast(error.message, 'bad'));
    if (token.get()) verify().catch((e) => { X.account = { login: '?', push: false, error: e.message || String(e) }; }).finally(() => { if (S.tab === 'dev') renderPanel(); });
    if (S.tab === 'dev') renderPanel();
  }
  async function save() {
    await kvSet('draft', { edits: X.draft.edits, base: X.draft.base, files: X.draft.files,
      pending: X.draft.pending, baseSha: X.draft.baseSha, history: X.history, future: X.future }, X.storageRevision);
    X.storageRevision++;
  }

  // ---- live preview of the draft in this browser
  const resolveRef = (ref) => (ref.startsWith('lib:') ? ref.slice(4) : 'draft:' + ref);
  const toRef = (libName) => (libName?.startsWith('draft:') ? libName.slice(6) : libName ? 'lib:' + libName : null);
  async function applyPreview() {
    await assertPresetRevisions(E().experience);
    const lib = applyEdits(clone(X.pristine), E(), resolveRef);
    lib.files = { ...lib.files };
    const changedModels = new Set((lib.platforms?.models || [])
      .filter(m => m.file !== X.pristine.platforms?.models.find(prior => prior.id === m.id)?.file).map(m => m.id));
    lib.thumbs = (lib.thumbs || []).filter(id => !changedModels.has(id));
    for (const model of lib.platforms?.models || []) {
      const b = model.file?.startsWith('draft:') && X.draft.files[model.file.slice(6)];
      if (b) lib.files[model.file] = fingerprint(new Uint8Array(b));
    }
    await C.setLibrary(lib, true);
  }
  async function changed(strict = false, record = true) {
    const history = X.history, future = X.future;
    const updated = clone(E());
    if (record && X.recorded && !same(X.recorded, updated)) {
      const changes = describeEdits(X.recorded, updated);
      X.history = [...history.slice(-11), { edits: X.recorded, date: new Date().toISOString(), changes }];
      X.future = [];
    }
    try {
      await save();
    } catch (error) {
      X.history = history; X.future = future;
      toast(error.message, 'warn');
      if (strict) throw error;
      renderPanel();
      return;
    }
    X.recorded = updated;
    if (X.preview) await applyPreview();
    else renderPanel();
  }

  async function restoreDraftStep(undo) {
    const from = undo ? X.history : X.future, to = undo ? X.future : X.history;
    if (!from.length) return;
    const step = from.at(-1);
    const errors = problems(step.edits).filter(problem => problem.level === 'error');
    if (errors.length) throw new Error(errors.map(problem => problem.msg).join('\n'));
    const previous = E();
    X.draft.edits = clone(step.edits);
    from.pop();
    to.push({ edits: previous, date: step.date, changes: step.changes });
    try { await changed(true, false); }
    catch (error) { X.draft.edits = previous; from.push(step); to.pop(); throw error; }
  }

  const draftFile = async (name) => { const b = X.draft.files[name.slice(6)]; if (!b) throw new Error('Draft file is gone: ' + name); return new Uint8Array(b); };
  function thumbUrl(id) {
    if (!X.preview) return null;
    const ref = E().previews?.[id]; const b = ref && X.draft.files[ref];
    if (!b) return null;
    if (!X.urls.has(ref)) X.urls.set(ref, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })));
    return X.urls.get(ref);
  }
  function onLibrary(lib) { X.pristine = clone(lib); if (!hasChanges()) for (const k of Object.keys(X.draft.files)) if (!JSON.stringify(E()).includes(k)) delete X.draft.files[k]; }

  // ---- adding files to the draft
  async function addFile(file) {
    if (file.size < 16 || file.size > 16 * 1024 * 1024) throw new Error('Nitro files must be between 16 bytes and 16 MiB.');
    const b = new Uint8Array(await file.arrayBuffer());
    const m = magicOf(b);
    if (m === 'BMD0') { const c = checkModel(b); if (c.errors.length) throw new Error(`${file.name}: model check failed (${c.errors.map((e) => e.code).join(', ')})`); }
    else if (!MAGIC_EXT[m]) throw new Error(`${file.name}: not a Nitro file (.nsbmd / .nsbca / .nsbtx / .narc)`);
    const ref = `dev/${await sha(b)}.${MAGIC_EXT[m]}`;
    X.draft.files[ref] = b;
    return { ref, magic: m, size: b.length, name: file.name };
  }
  async function addPreview(id, file, attach = true) {
    if (file.size > 8 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Choose a JPG, PNG or WebP under 8 MiB.');
    const bmp = await createImageBitmap(file);
    const c = document.createElement('canvas'); c.width = 480; c.height = 288;
    const g = c.getContext('2d'), s = Math.max(480 / bmp.width, 288 / bmp.height);
    g.imageSmoothingQuality = 'high'; g.drawImage(bmp, (480 - bmp.width * s) / 2, (288 - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
    bmp.close();
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    if (!blob) throw new Error('Could not encode the preview.');
    const b = new Uint8Array(await blob.arrayBuffer());
    const ref = `dev/previews/${slug(id)}-${await sha(b, 8)}.jpg`;
    X.draft.files[ref] = b;
    if (attach) E().previews[id] = ref;
    return ref;
  }
  const refSize = (ref) => { if (!ref) return ''; if (ref.startsWith('lib:')) { const fp = (S.lib.files || X.pristine.files)[ref.slice(4)]; return fp ? mb(+String(fp).split(':')[0]) : ''; } const b = X.draft.files[ref]; return b ? mb(b.length) : 'published'; };
  const refLabel = (ref) => (!ref ? '— choose a file —' : ref.startsWith('lib:') ? `library file ${ref.slice(4, 12)}… (${refSize(ref)})` : `new file ${ref.split('/').pop().slice(0, 8)}… (${refSize(ref)})`);
  const pick = (accept, multiple = false) => C.platform.pickFiles({ accept, multiple });

  // ---------------------------------------------------------------- modal editor
  let modal;
  function openModal(title, html, wire) {
    modal?.remove();
    modal = document.createElement('div');
    modal.className = 'modal'; modal.id = 'devModal';
    modal.innerHTML = `<div class="modal-card dev-card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dev-card-head"><h3>${esc(title)}</h3><button class="ghost small" data-x>Close</button></div><div class="dev-card-body">${html}</div></div>`;
    document.body.append(modal);
    modal.querySelector('[data-x]').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    wire(modal);
    modal.querySelector('input,select,textarea')?.focus();
  }
  const closeModal = () => { modal?.remove(); modal = null; };
  const val = (root, sel) => root.querySelector(sel)?.value.trim() ?? '';
  const tri = (root, key) => { const o = {}; for (const l of ['en', 'zh', 'es']) { const v = val(root, `[name="${key}-${l}"]`); if (v) o[l] = v; } return Object.keys(o).length ? o : undefined; };
  const triFields = (key, label, v = {}, area = false) => `<fieldset class="tri"><legend>${esc(label)}</legend>${['en', 'zh', 'es'].map((l) => `<label><span>${{ en: 'English', zh: '中文', es: 'Español' }[l]}</span>${area ? `<textarea name="${key}-${l}" rows="2">${esc(v?.[l] || '')}</textarea>` : `<input name="${key}-${l}" value="${esc(v?.[l] || '')}">`}</label>`).join('')}</fieldset>`;
  const usedBy = (id) => {
    const has = (p) => Object.values(p.items || {}).includes(id) || Object.values(p.battle || {}).some(a => a.scene === id) ||
      Object.values(p.platforms || {}).some(a => a.kind === 'model' && a.id === id);
    return [...(S.lib.presets || []).filter(has).map(p => L(p.name)),
      ...(S.lib.experience?.presets || []).filter(entry => has(entry.record.picks)).map(entry => entry.record.name)];
  };

  // ---- item editor (Surf, Fly, platforms, TM/HM, title, overworld, new categories)
  function editItem(id, catId) {
    const cur = id ? S.lib.items.find((x) => x.id === id) : null;
    const cat = S.lib.categories.find((c) => c.id === (cur?.cat || catId));
    if (!cat) return;
    const template = S.lib.items.find((x) => x.cat === cat.id && x.id !== id);
    const rows = cur ? cur.writes.map((w) => ({ path: w.path, member: w.member, ref: toRef(w.file) }))
      : template ? template.writes.map((w) => ({ path: w.path, member: w.member, ref: null }))
      : (cat.path ? (cat.members || [0]).map((m) => ({ path: cat.path, member: m, ref: null })) : [{ path: '', member: 0, ref: null }]);
    const st = { rows, cat: cat.id };
    const compatible = S.lib.categories.filter((c) => c.id !== 'battle' && (c.id === cat.id || !cur || cur.writes.every((w) => !c.target || c.target.startsWith(w.path) || !c.path || c.path === w.path)));
    const draw = (root) => {
      root.querySelector('#deRows').innerHTML = st.rows.map((r, i) => `<tr><td><input data-r="${i}" data-k="path" value="${esc(r.path)}" size="10"></td><td><input data-r="${i}" data-k="member" value="${esc(r.member ?? '')}" size="4" placeholder="all"></td>
        <td class="small ${r.ref ? '' : 'err'}">${esc(refLabel(r.ref))}</td><td><button class="secondary small" data-file="${i}">${r.ref ? 'Replace' : 'Choose'}…</button> <button class="ghost small" data-del="${i}" title="Remove this row">✕</button></td></tr>`).join('');
      for (const inp of root.querySelectorAll('#deRows input')) inp.onchange = () => { const r = st.rows[+inp.dataset.r]; r[inp.dataset.k] = inp.dataset.k === 'member' ? (inp.value === '' ? null : +inp.value) : inp.value.trim(); };
      for (const b of root.querySelectorAll('[data-del]')) b.onclick = () => { st.rows.splice(+b.dataset.del, 1); draw(root); };
      for (const b of root.querySelectorAll('[data-file]')) b.onclick = async () => {
        const [f] = await pick('.nsbmd,.nsbca,.nsbtx,.btx0,.narc'); if (!f) return;
        try {
          const a = await addFile(f), r = st.rows[+b.dataset.file], old = r.ref;
          const sameRows = old ? st.rows.filter((x) => x.ref === old) : [r];
          if (sameRows.length > 1 && !confirm(`This file is used in ${sameRows.length} places (e.g. all ${sameRows.length} slots). Replace it everywhere?\n\nOK = everywhere, Cancel = only this row.`)) r.ref = a.ref; else for (const x of sameRows) x.ref = a.ref;
          draw(root);
        } catch (e) { toast(e.message || String(e), 'bad'); }
      };
    };
    const thumb = C.thumbFor(id || '', cat.icon);
    openModal(cur ? `Edit “${L(cur.name)}”` : `New ${L(cat.name)} item`, `
      ${cur ? '' : `<label class="field"><span>Id (fixed once published)</span><input name="id" placeholder="${esc(cat.id)}-my-model"></label>`}
      ${triFields('name', 'Name', cur?.name)}
      <div class="row"><label class="field"><span>Creator credit (“by”)</span><input name="by" value="${esc(cur?.by || '')}"></label>
        <label class="field"><span>Category</span><select name="cat">${compatible.map((c) => `<option value="${esc(c.id)}" ${c.id === cat.id ? 'selected' : ''}>${esc(L(c.name))}</option>`).join('')}</select></label></div>
      ${triFields('desc', 'Description (optional)', cur?.desc, true)}
      <label class="field"><span>Extra note on the card (optional, English), e.g. “Includes its own water splash”</span><input name="linked" value="${esc(cur?.linked?.en || '')}"></label>
      <fieldset><legend>Files — what goes where in the ROM (archive path + entry number)</legend>
        <p class="muted small">Keep complete features complete (e.g. Fly = all its entries). New files are checked before they're accepted.</p>
        <table class="dev-rows"><thead><tr><th>Archive</th><th>Entry</th><th>File</th><th></th></tr></thead><tbody id="deRows"></tbody></table>
        <button class="ghost small" id="deAdd">+ Add a row</button>
        ${cat.id === 'platforms' ? '<button class="secondary small" id="deFillSet">Use queued catalog platform assignments</button>' : ''}</fieldset>
      <fieldset><legend>Preview picture</legend><div class="row"><div class="dev-thumb">${thumb}</div><button class="secondary small" id="dePic">Choose picture…</button>${E().previews?.[id] ? '<button class="ghost small" id="dePicDel">Use the automatic preview</button>' : ''}<span class="muted small">480×288, cropped to fit. Without one, the site renders a 3D preview.</span></div></fieldset>
      <div class="row dev-actions"><button class="primary" id="deSave">Save to draft</button>
        ${cur ? `<button class="secondary" id="deDup">Duplicate</button><button class="secondary" id="deArch">${cur.archived ? 'Restore' : 'Archive'}</button><button class="danger" id="deRm">Remove…</button>` : ''}
        <span class="muted small">Draft only — nothing is published yet.</span></div>`, (root) => {
      draw(root);
      root.querySelector('#deAdd').onclick = () => { const last = st.rows[st.rows.length - 1]; st.rows.push({ path: last?.path || cat.path || '', member: last ? (last.member ?? 0) + 1 : 0, ref: null }); draw(root); };
      const fillSet = root.querySelector('#deFillSet');
      if (fillSet) fillSet.onclick = () => {
        const assignments = [...platformAssignments(S.picks, S.lib)]
          .filter(([, assignment]) => assignment.file)
          .map(([member, assignment]) => ({ path: PLATFORM_PATH, member, ref: toRef(assignment.file) }))
          .sort((a,b) => a.member - b.member);
        if (!assignments.length) { toast('Queue catalog models to fill a set.', 'warn'); return; }
        if (!confirm(`Replace the rows with ${assignments.length} catalog assignments? Local stock and Keep are excluded.`)) return;
        st.rows = assignments;
        draw(root);
      };
      root.querySelector('#dePic').onclick = async () => { const [f] = await pick('image/*'); if (!f) return; st.pic = f; root.querySelector('.dev-thumb').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; };
      if (root.querySelector('#dePicDel')) root.querySelector('#dePicDel').onclick = () => { st.picDel = true; root.querySelector('.dev-thumb').innerHTML = icon(cat.icon, 'glyph'); };
      root.querySelector('#deSave').onclick = async () => {
        const name = tri(root, 'name');
        if (!name?.en) { toast('Give it an English name.', 'warn'); return; }
        if (st.rows.some((r) => !r.ref || !r.path)) { toast('Every row needs an archive path and a file.', 'warn'); return; }
        const nid = cur ? cur.id : slug(val(root, '[name="id"]') || `${cat.id}-${name.en}`);
        if (!cur && (S.lib.items.some((x) => x.id === nid) || E().items[nid])) { toast(`The id “${nid}” is taken.`, 'warn'); return; }
        const d = { ...(E().items[nid] || {}) };
        d.name = name; d.by = val(root, '[name="by"]'); d.cat = val(root, '[name="cat"]');
        d.desc = tri(root, 'desc') || null; d.linked = val(root, '[name="linked"]') ? { ...(cur?.linked || {}), en: val(root, '[name="linked"]') } : null;
        d.writes = st.rows.map((r) => ({ path: r.path, member: r.member, file: r.ref }));
        const vm = d.writes.find((w) => /\.nsbmd$|^lib:.*\.nsbmd$/.test(w.file)) || (cur?.view ? { file: toRef(cur.view.model) } : null);
        if (vm) d.view = { ...(cur?.view || { kind: 'object' }), model: vm.file, ...(cur?.view?.anim ? { anim: toRef(cur.view.anim) } : {}) };
        if (!cur) d.new = true;
        else { // keep only what differs from the published entry, so the publish summary stays honest
          const pub = X.pristine.items.find((x) => x.id === nid);
          const pubView = pub?.view ? { ...pub.view, model: toRef(pub.view.model), ...(pub.view.anim ? { anim: toRef(pub.view.anim) } : {}) } : undefined;
          const pubVals = pub && { name: pub.name, by: pub.by || '', cat: pub.cat, desc: pub.desc || null, linked: pub.linked || null, writes: pub.writes.map((w) => ({ path: w.path, member: w.member, file: toRef(w.file) })), view: pubView };
          if (pubVals) for (const k of Object.keys(pubVals)) if (same(d[k] ?? null, pubVals[k] ?? null)) delete d[k];
        }
        if (cur && !Object.keys(d).some((k) => k !== 'archived') && !d.archived && !X.pristine.items.find((x) => x.id === nid)?.archived) delete E().items[nid];
        else E().items[nid] = d;
        if (st.pic) await addPreview(nid, st.pic); else if (st.picDel) delete E().previews[nid];
        closeModal(); toast('Saved to the draft. Publish it from the Dev tab.', 'ok'); await changed();
      };
      if (!cur) return;
      root.querySelector('#deDup').onclick = async () => {
        const nid = slug(`${cur.id}-copy-${Date.now().toString(36).slice(-4)}`);
        E().items[nid] = { new: true, cat: cur.cat, name: Object.fromEntries(Object.entries(cur.name).map(([k, v]) => [k, `${v} (copy)`])), by: cur.by, ...(cur.desc ? { desc: cur.desc } : {}), writes: cur.writes.map((w) => ({ path: w.path, member: w.member, file: toRef(w.file) })), ...(cur.view ? { view: { ...cur.view, model: toRef(cur.view.model), ...(cur.view.anim ? { anim: toRef(cur.view.anim) } : {}) } } : {}) };
        closeModal(); toast('Duplicated in the draft.', 'ok'); await changed();
      };
      root.querySelector('#deArch').onclick = async () => {
        if (!cur.archived && !confirm(`Archive “${L(cur.name)}”? It disappears for users (you can restore it later in dev mode).${usedBy(cur.id).length ? `\n\nUsed by presets: ${usedBy(cur.id).join(', ')}` : ''}`)) return;
        E().items[cur.id] = { ...(E().items[cur.id] || {}), archived: !cur.archived }; closeModal(); await changed();
      };
      root.querySelector('#deRm').onclick = () => removeEntry(cur.id, L(cur.name), 'items');
    });
  }
  async function removeEntry(id, name, kind) {
    const users = usedBy(id);
    if (users.length) { toast(`“${name}” is used by presets: ${users.join(', ')}. Take it out of them first.`, 'warn'); return; }
    if (!confirm(`Remove “${name}” permanently?\n\nWhen published, it disappears for everyone and its files are deleted from the library. This can't be undone from dev mode (Archive hides it instead and can be restored).`)) return;
    const onlyDraft = E()[kind][id]?.new;
    delete E()[kind][id]; delete E().previews[id];
    if (E().experience?.metadata) delete E().experience.metadata[id];
    if (!onlyDraft && !E().remove.includes(id)) E().remove.push(id);
    closeModal(); toast(onlyDraft ? 'Removed from the draft.' : 'Marked for removal in the draft.', 'ok'); await changed();
  }

  // ---- battle background editor
  function editScene(id) {
    const cur = id ? S.lib.battle.scenes.find((x) => x.id === id) : null;
    const st = { model: cur ? toRef(cur.model) : null, anim: cur?.anim ? toRef(cur.anim) : null };
    const slots = S.lib.battle.slots;
    openModal(cur ? `Edit “${L(cur.name)}”` : 'New battle background', `
      ${cur ? '' : '<label class="field"><span>Id (fixed once published)</span><input name="id" placeholder="bg-my-scene"></label>'}
      ${triFields('name', 'Name', cur?.name)}
      <label class="field"><span>Creator credit (“by”)</span><input name="by" value="${esc(cur?.by || '')}"></label>
      <fieldset><legend>Files</legend>
        <div class="row"><span class="small" id="dsM">${esc(refLabel(st.model))}</span><button class="secondary small" id="dsModel">Model (.nsbmd)…</button></div>
        <div class="row"><span class="small" id="dsA">${esc(st.anim ? refLabel(st.anim) : 'no animation (model only)')}</span><button class="secondary small" id="dsAnim">Animation (.nsbca)…</button><button class="ghost small" id="dsNoAnim">Model only</button></div></fieldset>
      <fieldset><legend>Made for these battle types (used by “MaToRiuKo's collection”-style sets and shown on the card)</legend>
        <div class="dev-slots">${slots.map((s) => `<label><input type="checkbox" name="native" value="${s.model}" ${(cur?.native || []).includes(s.model) ? 'checked' : ''}> ${esc(L(s.name))}</label>`).join('')}</div></fieldset>
      <fieldset><legend>Preview picture</legend><div class="row"><div class="dev-thumb">${C.thumbFor(id || '', 'mountain')}</div><button class="secondary small" id="dePic">Choose picture…</button><span class="muted small">In-game screenshots look best (480×288).</span></div></fieldset>
      <div class="row dev-actions"><button class="primary" id="deSave">Save to draft</button>
        ${cur ? `<button class="secondary" id="deDup">Duplicate</button><button class="secondary" id="deArch">${cur.archived ? 'Restore' : 'Archive'}</button><button class="danger" id="deRm">Remove…</button>` : ''}</div>`, (root) => {
      const setFile = (k, label, accept) => async () => { const [f] = await pick(accept); if (!f) return; try { const a = await addFile(f); if (k === 'model' && a.magic !== 'BMD0') throw new Error('That is not a model (.nsbmd).'); if (k === 'anim' && a.magic !== 'BCA0') throw new Error('That is not an animation (.nsbca).'); st[k] = a.ref; root.querySelector(label).textContent = refLabel(a.ref); } catch (e) { toast(e.message, 'bad'); } };
      root.querySelector('#dsModel').onclick = setFile('model', '#dsM', '.nsbmd');
      root.querySelector('#dsAnim').onclick = setFile('anim', '#dsA', '.nsbca');
      root.querySelector('#dsNoAnim').onclick = () => { st.anim = null; root.querySelector('#dsA').textContent = 'no animation (model only)'; };
      root.querySelector('#dePic').onclick = async () => { const [f] = await pick('image/*'); if (!f) return; st.pic = f; root.querySelector('.dev-thumb').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; };
      root.querySelector('#deSave').onclick = async () => {
        const name = tri(root, 'name'); if (!name?.en) { toast('Give it an English name.', 'warn'); return; }
        if (!st.model) { toast('Choose a model.', 'warn'); return; }
        const nid = cur ? cur.id : slug(val(root, '[name="id"]') || `bg-${name.en}`);
        if (!cur && (S.lib.battle.scenes.some((x) => x.id === nid) || E().scenes[nid])) { toast(`The id “${nid}” is taken.`, 'warn'); return; }
        E().scenes[nid] = { ...(E().scenes[nid] || {}), name, by: val(root, '[name="by"]'), model: st.model, anim: st.anim, modelOnly: !st.anim, native: [...root.querySelectorAll('[name="native"]:checked')].map((x) => +x.value), ...(cur ? {} : { new: true }) };
        if (st.pic) await addPreview(nid, st.pic);
        closeModal(); toast('Saved to the draft.', 'ok'); await changed();
      };
      if (!cur) return;
      root.querySelector('#deDup').onclick = async () => { const nid = slug(`${cur.id}-copy-${Date.now().toString(36).slice(-4)}`); E().scenes[nid] = { new: true, name: Object.fromEntries(Object.entries(cur.name).map(([k, v]) => [k, `${v} (copy)`])), by: cur.by, model: toRef(cur.model), anim: cur.anim ? toRef(cur.anim) : null, modelOnly: !cur.anim || !!cur.modelOnly, native: [] }; closeModal(); await changed(); };
      root.querySelector('#deArch').onclick = async () => { if (!cur.archived && !confirm(`Archive “${L(cur.name)}”? It disappears for users until restored.`)) return; E().scenes[cur.id] = { ...(E().scenes[cur.id] || {}), archived: !cur.archived }; closeModal(); await changed(); };
      root.querySelector('#deRm').onclick = () => removeEntry(cur.id, L(cur.name), 'scenes');
    });
  }

  // ---- category editor
  function editCategory(id) {
    const cur = id ? S.lib.categories.find((c) => c.id === id) : null;
    const special = cur && ['surf', 'fly', 'battle', 'platforms', 'hmbg', 'title', 'world'].includes(cur.id);
    openModal(cur ? `Category “${L(cur.name)}”` : 'New category', `
      ${cur ? '' : '<label class="field"><span>Id (fixed once published)</span><input name="id" placeholder="e.g. effects"></label>'}
      ${triFields('name', 'Name', cur?.name)}
      ${triFields('hint', 'Description', cur?.hint, true)}
      <div class="row"><label class="field"><span>Icon</span><select name="icon">${ICONS.map((i) => `<option ${i === (cur?.icon || 'box') ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
        <label class="field"><span>Shown under the title (e.g. “a/0/7/5 #49”)</span><input name="target" value="${esc(cur?.target || '')}"></label></div>
      ${special ? '<p class="muted small">Built-in category: how its items work stays the same; you can change its name, description, icon, order and visibility.</p>' : `
      <fieldset><legend>What items in this category replace</legend>
        <div class="row"><label class="field"><span>Archive path for new items</span><input name="path" value="${esc(cur?.path || '')}" placeholder="a/1/5/7"></label>
          <label class="field"><span>Entry numbers (comma separated)</span><input name="members" value="${esc((cur?.members || [0]).join(', '))}"></label></div>
        <div class="row">${['BMD0', 'BCA0', 'BTX0'].map((m) => `<label><input type="checkbox" name="accepts" value="${m}" ${(cur?.accepts || ['BMD0']).includes(m) ? 'checked' : ''}> ${{ BMD0: 'Models (.nsbmd)', BCA0: 'Animations (.nsbca)', BTX0: 'Textures (.nsbtx / .BTX0)' }[m]}</label>`).join(' ')}</div>
        <p class="muted small">Users pick one item of this category, like Surf. Each item can still list its own files.</p></fieldset>`}
      <label><input type="checkbox" name="hidden" ${cur?.hidden ? 'checked' : ''}> Hidden (only visible in dev mode)</label>
      <div class="row dev-actions"><button class="primary" id="deSave">Save to draft</button></div>`, (root) => {
      root.querySelector('#deSave').onclick = async () => {
        const name = tri(root, 'name'); if (!name?.en) { toast('Give it an English name.', 'warn'); return; }
        const nid = cur ? cur.id : slug(val(root, '[name="id"]') || name.en);
        if (!cur && (S.lib.categories.some((c) => c.id === nid) || ['import', 'dev', 'presets'].includes(nid))) { toast(`The id “${nid}” is taken.`, 'warn'); return; }
        const d = { ...(E().categories[nid] || {}), name, hint: tri(root, 'hint') || { en: '' }, icon: val(root, '[name="icon"]'), target: val(root, '[name="target"]'), hidden: root.querySelector('[name="hidden"]').checked };
        if (!special) { d.path = val(root, '[name="path"]'); d.members = val(root, '[name="members"]').split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isInteger); d.accepts = [...root.querySelectorAll('[name="accepts"]:checked')].map((x) => x.value); }
        E().categories[nid] = d; closeModal(); await changed();
      };
    });
  }

  // ---- Battle platform catalog. The numeric mapping is read-only.
  const named = (key, n) => t(key).replace('{n}', String(n).padStart(2, '0'));
  const opt = (value, text, selected) => `<option value="${esc(value)}" ${selected ? 'selected' : ''}>${esc(text)}</option>`;

  function editPlatformLocations() {
    const P = S.lib.platforms;
    openModal(t('bpDevLabels'), `
      <p class="muted small">${esc(t('bpDevPhysical'))}</p>
      <label class="field"><span>${esc(t('bpDestinations'))}</span><select id="bpMetaTarget">
        <optgroup label="${esc(t('bpShowGroups'))}">${GROUPS.map((_, n) => opt('group:' + n, named('bpGroup', n))).join('')}</optgroup>
        <optgroup label="${esc(t('bpShowRaw'))}">${MEMBERS.map(n => opt('member:' + n, platformName(S.lib, n))).join('')}</optgroup>
      </select></label><div id="bpMetaFields"></div>`, root => {
      const target = root.querySelector('#bpMetaTarget');
      const form = root.querySelector('#bpMetaFields');
      const draw = () => {
        const [kind, number] = target.value.split(':');
        const group = kind === 'group';
        const id = Number(number), meta = (group ? P.groups : P.slots)[id] || {};
        const members = group ? GROUPS[id] : [id];
        const relation = group ? GROUPS[id].map(n => '#' + n).join(', ') :
          named('bpGroup', SLOT[id].group) + ' · ' + named('bpVariant', SLOT[id].variant);
        const suggestions = P.models.filter(model => members.every(m => modelFile(model, m, S.lib)));
        form.innerHTML = `<p class="small">${esc(relation)}</p>
          ${triFields('name', t('bpDevName'), meta.name)}${triFields('desc', t('bpDevDesc'), meta.desc, true)}
          <label class="field"><span>${esc(t('bpDevStatus'))}</span><select name="status">
            ${opt('unconfirmed', t('bpUnconfirmed'), meta.status !== 'verified')}${opt('verified', t('bpVerified'), meta.status === 'verified')}
          </select></label>
          <label class="field"><span>${esc(t('bpDevEvidence'))}</span><textarea name="evidence">${esc(meta.evidence || '')}</textarea></label>
          <label class="field"><span>${esc(t('bpSuggested'))}</span><select name="suggested">${opt('', t('bpDevNoSuggestion'))}
            ${suggestions.map(m => opt(m.id, L(m.name), meta.suggested === m.id)).join('')}</select></label>
          <button class="primary" id="bpMetaSave">${esc(t('bpDevSave'))}</button>`;
        form.querySelector('#bpMetaSave').onclick = async () => {
          const key = group ? 'platformGroups' : 'platformSlots';
          const draft = clone(E());
          draft[key][id] = { name: tri(form, 'name') || {}, desc: tri(form, 'desc') || {},
            status: val(form, '[name="status"]'), evidence: val(form, '[name="evidence"]'),
            suggested: val(form, '[name="suggested"]') || null };
          await savePlatformDraft(draft);
        };
      };
      target.onchange = draw;
      draw();
    });
  }

  async function savePlatformDraft(draft) {
    const errors = problems(draft).filter(p => p.level === 'error');
    if (errors.length) { toast(errors[0].msg, 'bad'); return false; }
    X.draft.edits = draft;
    closeModal();
    await changed();
    toast(t('bpDevSaved'), 'ok');
    return true;
  }

  function editPlatformModel(id) {
    const cur = S.lib.platforms.models.find(m => m.id === id);
    let ref = toRef(cur?.file), preview;
    const name = cur?.name;
    openModal(id ? t('bpDevEditModel') : t('bpDevNewModel'), `
      ${triFields('name', t('bpDevName'), name)}${triFields('desc', t('bpDevDesc'), cur?.desc, true)}
      <label class="field"><span>${esc(t('bpDevCreator'))}</span><input name="by" value="${esc(cur?.by || '')}"></label>
      <label class="field"><span>${esc(t('bpDevMembers'))}</span><input name="members" value="${esc(cur?.members?.join(', ') || '')}"></label>
      <label class="field"><span>${esc(t('bpDevFile'))}</span><input type="file" accept=".nsbmd" name="model"
        ${cur?.set ? 'disabled' : ''}><span class="small muted" id="bpModelFile">${cur?.set ? esc(t('bpDevSetFile')) : esc(cur?.file || '')}</span></label>
      <label class="field"><span>${esc(t('bpDevPreview'))}</span><input type="file" accept="image/*" name="preview"></label>
      <label class="field"><span>${esc(t('bpDevEmpty'))}</span><input type="checkbox" name="empty" ${cur?.empty ? 'checked' : ''}></label>
      <div class="row"><button class="primary" id="bpModelSave">${esc(t('bpDevSave'))}</button>
        ${cur ? `<button class="ghost" id="bpModelRemove">${esc(t('remove'))}</button>` : ''}</div>`, root => {
      root.querySelector('[name="model"]').onchange = async e => {
        const [file] = e.target.files;
        if (!file) return;
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (!modelHeader(bytes)) throw new Error(t('notModel'));
          const key = `${await sha(bytes)}.nsbmd`;
          ref = X.pristine.files[key] ? 'lib:' + key : (await addFile(file)).ref;
          root.querySelector('#bpModelFile').textContent = file.name;
        } catch (err) { toast(err.message, 'bad'); e.target.value = ''; }
      };
      root.querySelector('[name="preview"]').onchange = e => { [preview] = e.target.files; };
      root.querySelector('#bpModelSave').onclick = async () => {
        const names = tri(root, 'name') || {};
        const next = id || 'platform-' + slug(names.en || '');
        if (!id && S.lib.platforms.models.some(model => model.id === next)) { toast(t('bpDevDuplicate'), 'warn'); return; }
        const draft = clone(E());
        const members = val(root, '[name="members"]').split(/[,\s]+/).filter(Boolean).map(Number);
        const file = !cur || (ref && !ref.startsWith('lib:')) || (ref && ref !== toRef(cur?.file)) ? ref : null;
        draft.platformModels[next] = { ...(draft.platformModels[next] || {}), name: names,
          by: val(root, '[name="by"]'), desc: tri(root, 'desc') || {}, members: members.length ? members : null,
          empty: root.querySelector('[name="empty"]').checked, ...(file ? { file } : {}) };
        draft.remove = draft.remove.filter(x => x !== next);
        if (file && cur?.file && file !== toRef(cur.file) && !preview) delete draft.previews[next];
        const errors = problems(draft).filter(p => p.level === 'error');
        if (errors.length) { toast(errors[0].msg, 'bad'); return; }
        if (preview && !draft.platformModels[next].empty) {
          try { draft.previews[next] = await addPreview(next, preview, false); }
          catch (err) { toast(err.message, 'bad'); return; }
        }
        await savePlatformDraft(draft);
      };
      const remove = root.querySelector('#bpModelRemove');
      if (remove) remove.onclick = async () => {
        const dependants = usedBy(id);
        if (dependants.length) { toast(t('bpDevPresetBlocked') + ' ' + dependants.join(', '), 'warn'); return; }
        if (!confirm(t('bpDevRemoveConfirm'))) return;
        const draft = clone(E());
        draft.remove = [...new Set([...draft.remove, id])];
        delete draft.platformModels[id];
        delete draft.previews[id];
        await savePlatformDraft(draft);
      };
    });
  }

  // ---- presets
  function editPreset(id) {
    const cur = id ? (E().presets.find((p) => p.id === id) || (S.lib.presets || []).find((p) => p.id === id)) : null;
    const st = { items: { ...(cur?.items || {}) }, battle: clone(cur?.battle || {}), platforms: clone(cur?.platforms || {}) };
    const cats = S.lib.categories.filter((c) => c.pick === 'one');
    const B = S.lib.battle;
    const draw = (root) => {
      root.querySelector('#dpItems').innerHTML = cats.map((c) => `<label class="field"><span>${esc(L(c.name))}</span><select data-cat="${esc(c.id)}"><option value="">— not included —</option>${S.lib.items.filter(x => x.cat === c.id && (!x.archived || x.id === st.items[c.id])).map((x) => `<option value="${esc(x.id)}" ${st.items[c.id] === x.id ? 'selected' : ''}>${esc(L(x.name))}${x.archived ? ' (archived)' : ''}</option>`).join('')}</select></label>`).join('');
      root.querySelector('#dpBattle').innerHTML = B.slots.map((s) => { const a = st.battle[s.model]; return `<label class="field"><span>${esc(L(s.name))}</span><span class="row"><select data-slot="${s.model}"><option value="">— keep —</option>${B.scenes.map((x) => `<option value="${esc(x.id)}" ${a?.scene === x.id ? 'selected' : ''}>${esc(L(x.name))}</option>`).join('')}</select>
        <select data-mode="${s.model}" ${a ? '' : 'disabled'}><option value="both" ${a?.mode !== 'model' ? 'selected' : ''}>model + animation</option><option value="model" ${a?.mode === 'model' ? 'selected' : ''}>model only</option></select></span></label>`; }).join('');
      const platformFields = root.querySelector('#dpPlatforms');
      if (platformFields) platformFields.innerHTML = MEMBERS.map(member => {
        const a = st.platforms[member];
        const current = a?.kind === 'model' ? a.id : a?.kind || '';
        const entries = ['', 'keep', 'stock', ...(S.lib.platforms?.models || [])
          .filter(m => (!m.archived || m.id === current) && modelFile(m, member, S.lib)).map(m => m.id)];
        return `<label class="field"><span>${esc(platformName(S.lib, member))}</span><select data-platform-preset="${member}">
          ${entries.map(value => opt(value, value === '' ? t('bpInherited') : value === 'keep' ? t('bpKeep') :
            value === 'stock' ? t('bpStock') : L(S.lib.platforms.models.find(m => m.id === value).name), value === current)).join('')}</select></label>`;
      }).join('');
      for (const choice of root.querySelectorAll('[data-platform-preset]')) choice.onchange = () => {
        const member = choice.dataset.platformPreset;
        if (!choice.value) delete st.platforms[member];
        else st.platforms[member] = ['keep', 'stock'].includes(choice.value) ? { kind: choice.value } : { kind: 'model', id: choice.value };
      };
      for (const s of root.querySelectorAll('[data-cat]')) s.onchange = () => { if (s.value) st.items[s.dataset.cat] = s.value; else delete st.items[s.dataset.cat]; };
      for (const s of root.querySelectorAll('[data-slot]')) s.onchange = () => { const m = s.dataset.slot; if (s.value) { const sc = B.scenes.find((x) => x.id === s.value); st.battle[m] = { scene: s.value, mode: sc.anim && !sc.modelOnly ? (st.battle[m]?.mode || 'both') : 'model' }; } else delete st.battle[m]; draw(root); };
      for (const s of root.querySelectorAll('[data-mode]')) s.onchange = () => { if (st.battle[s.dataset.mode]) st.battle[s.dataset.mode].mode = s.value; };
    };
    openModal(cur ? `Preset “${L(cur.name)}”` : 'New preset', `
      ${triFields('name', 'Name', cur?.name)}
      ${triFields('desc', 'Description (optional)', cur?.desc, true)}
      <div class="row"><label class="field"><span>Group (optional — presets with the same group are shown together)</span><input name="group" value="${esc(cur?.group || '')}"></label>
        <label><input type="checkbox" name="hidden" ${cur?.hidden ? 'checked' : ''}> Hidden (dev mode only)</label></div>
      <div class="row"><button class="secondary small" id="dpFill">Fill from my current picks</button><span class="muted small">Takes what's selected in the library right now.</span></div>
      <div class="row"><label class="field"><span>Creator credit</span><input name="official-by" value="${esc(cur?.by || '')}"></label>
        <label><input type="checkbox" name="featured" ${cur?.featured ? 'checked' : ''}> Featured official preset</label></div>
      <fieldset><legend>Included items</legend><div class="dev-grid2" id="dpItems"></div></fieldset>
      <details><summary><b>Battle backgrounds</b> <span class="muted small">(per battle type)</span></summary><div class="dev-grid2" id="dpBattle"></div></details>
      ${S.lib.platforms ? `<details><summary><b>${esc(t('bpAssignments'))}</b></summary>
        <p class="muted small">${esc(t('bpDevPresetHint'))}</p><div class="dev-grid2" id="dpPlatforms"></div></details>` : ''}
      <div class="row dev-actions"><button class="primary" id="deSave">Save to draft</button>${cur ? '<button class="secondary" id="dpDup">Duplicate</button><button class="danger" id="dpDel">Delete…</button>' : ''}</div>`, (root) => {
      draw(root);
      root.querySelector('#dpFill').onclick = () => { st.items = { ...S.picks.items }; st.battle = clone(S.picks.battle); st.platforms = clone(S.picks.platforms); draw(root); };
      root.querySelector('#deSave').onclick = async () => {
        const name = tri(root, 'name'); if (!name?.en) { toast('Give it an English name.', 'warn'); return; }
        if (!Object.keys(st.items).length && !Object.keys(st.battle).length && !Object.keys(st.platforms).length) { toast('A preset needs at least one item or battle background.', 'warn'); return; }
        const p = { id: cur?.id || slug(`preset-${name.en}`), name, ...(tri(root, 'desc') ? { desc: tri(root, 'desc') } : {}), ...(val(root, '[name="group"]') ? { group: val(root, '[name="group"]') } : {}), items: st.items, battle: st.battle, ...(Object.keys(st.platforms).length ? { platforms: st.platforms } : {}), ...(root.querySelector('[name="hidden"]').checked ? { hidden: true } : {}) };
        const by = val(root, '[name="official-by"]');
        if (by) p.by = by;
        if (root.querySelector('[name="featured"]').checked) {
          if (!['Haqzo','MaToRiuKo'].includes(by)) { toast('Featured official presets require maintainer attribution.', 'warn'); return; }
          p.featured = true;
        }
        if (!cur && E().presets.some((x) => x.id === p.id)) p.id += '-' + Date.now().toString(36).slice(-4);
        const i = E().presets.findIndex((x) => x.id === p.id); if (i >= 0) E().presets[i] = p; else E().presets.push(p);
        closeModal(); toast('Preset saved to the draft.', 'ok'); await changed();
      };
      if (!cur) return;
      root.querySelector('#dpDup').onclick = async () => { const p = { ...clone(cur), id: `${cur.id}-copy-${Date.now().toString(36).slice(-4)}`, name: Object.fromEntries(Object.entries(cur.name).map(([k, v]) => [k, `${v} (copy)`])) }; E().presets.push(p); closeModal(); await changed(); };
      root.querySelector('#dpDel').onclick = async () => { if (!confirm(`Delete the preset “${L(cur.name)}”? When published it's gone for everyone (the items in it stay).`)) return; E().presets = E().presets.filter((x) => x.id !== cur.id); closeModal(); await changed(); };
    });
  }

  // ---- order
  function move(kind, cat, id, dir) {
    if (kind === 'category') {
      const order = E().categoryOrder.length ? [...E().categoryOrder] : S.lib.categories.map((c) => c.id);
      for (const c of S.lib.categories) if (!order.includes(c.id)) order.push(c.id);
      const i = order.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]]; E().categoryOrder = order;
    } else {
      const ids = cat === 'battle' ? S.lib.battle.scenes.map((x) => x.id) : S.lib.items.filter((x) => x.cat === cat).map((x) => x.id);
      const i = ids.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]]; E().order[cat] = ids;
    }
    changed();
  }
  function movePreset(id, dir) { const P = E().presets, i = P.findIndex((p) => p.id === id), j = i + dir; if (i < 0 || j < 0 || j >= P.length) return; [P[i], P[j]] = [P[j], P[i]]; changed(); }

  // ---------------------------------------------------------------- publishing
  async function verify() {
    const user = await gh('https://api.github.com/user');
    const repo = await gh('');
    X.account = { login: user.login, push: !!repo.permissions?.push };
    return X.account;
  }
  const existsRef = (ref, extra) => (ref.startsWith('lib:') ? !!(X.pristine.files[ref.slice(4)] || S.lib.files[ref.slice(4)]) : !!X.draft.files[ref] || (extra && extra.includes(JSON.stringify(ref))));
  function problems(edits, remoteText) { return validateEdits(X.pristine, edits, (ref) => existsRef(ref, remoteText || JSON.stringify(X.draft.base))); }
  async function publish(mode, onStep) {
    if (!token.get()) throw new Error('Sign in with a GitHub token that has write access first.');
    await save();
    X.account = await requireMaintainer();
    onStep('Reading what is published…');
    const ref = await gh(`git/ref/heads/${BRANCH}`);
    const head = await gh(`git/commits/${ref.object.sha}`);
    const remote = await loadRemote(ref.object.sha);
    const merged = same(remote, X.draft.base) ? clone(E()) : mergeEdits(X.draft.base, E(), remote);
    for (const d of Object.values(merged.items)) delete d.new; for (const d of Object.values(merged.scenes)) delete d.new;
    const errs = problems(merged, JSON.stringify(remote)).filter((p) => p.level === 'error');
    if (errs.length) throw new Error('Fix these first:\n• ' + errs.map((e) => e.msg).join('\n• '));
    await assertPresetRevisions(merged.experience);
    const text = JSON.stringify(merged);
    const files = Object.entries(X.draft.files).filter(([p]) => text.includes(JSON.stringify(p)));
    await assertPublishHead(BRANCH, ref.object.sha);
    onStep(`Uploading ${files.length} file(s)…`);
    const tree = [];
    for (const [p, b] of files) { const bl = await gh('git/blobs', { method: 'POST', body: JSON.stringify({ content: b64(new Uint8Array(b)), encoding: 'base64' }) }); tree.push({ path: `${COMMUNITY}/${p}`, mode: '100644', type: 'blob', sha: bl.sha }); }
    const jb = await gh('git/blobs', { method: 'POST', body: JSON.stringify({ content: JSON.stringify(merged, null, 2) + '\n', encoding: 'utf-8' }) });
    tree.push({ path: EDITS, mode: '100644', type: 'blob', sha: jb.sha });
    const summary = describeEdits(remote, merged);
    const message = `Library edits from dev mode (${X.account.login})\n\n${summary.map((x) => '- ' + x).join('\n')}`;
    onStep('Committing…');
    const t = await gh('git/trees', { method: 'POST', body: JSON.stringify({ base_tree: head.tree.sha, tree }) });
    const c = await gh('git/commits', { method: 'POST', body: JSON.stringify({ message, tree: t.sha, parents: [ref.object.sha] }) });
    await assertPublishHead(BRANCH, ref.object.sha);
    let url;
    if (mode === 'pr') {
      const branch = `dev/${slug(X.account.login)}-${Date.now().toString(36)}`;
      await gh('git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: c.sha }) });
      const pr = await gh('pulls', { method: 'POST', body: JSON.stringify({ title: `Library edits from dev mode (${X.account.login})`, head: branch, base: BRANCH, body: `${summary.map((x) => '- ' + x).join('\n')}\n\nMade in Rom Patch Manager dev mode. Merging publishes it on the website.` }) });
      url = pr.html_url;
      X.draft.pending = { url, sha: c.sha, base: ref.object.sha };
    } else {
      await gh(`git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) });
      url = `https://github.com/${REPO}/actions`;
      X.draft.base = clone(merged); X.draft.edits = clone(merged); X.draft.baseSha = c.sha; delete X.draft.pending; X.history = []; X.future = []; X.recorded = clone(merged);
    }
    await save();
    return { url, summary };
  }

  async function moderationDecision(decision, id, revision, reason = '') {
    X.moderation = [...X.moderation.slice(-99), { decision, id, revision, reason, date: new Date().toISOString() }];
    await kvSet('moderation', X.moderation).catch(error => toast('Moderation log could not be saved: ' + error.message, 'warn'));
  }

  async function setExperience(config) {
    await assertPresetRevisions(config);
    const candidate = { ...E(), experience: config };
    const errors = problems(candidate).filter(problem => problem.level === 'error');
    if (errors.length) throw new Error(errors.map(problem => problem.msg).join('\n'));
    const previous = E().experience;
    E().experience = config;
    try { await changed(true); }
    catch (error) { E().experience = previous; throw error; }
    renderPanel();
  }

  function changedCertifications(before, after) {
    return Object.entries(after?.metadata || {}).filter(([id, value]) => value.certification &&
      !same(before?.metadata?.[id]?.certification, value.certification)).map(([, value]) => value.certification);
  }

  async function commitDraft(candidate) {
    const errors = problems(candidate).filter(problem => problem.level === 'error');
    if (errors.length) throw new Error(errors.map(problem => problem.msg).join('\n'));
    const previous = E();
    X.draft.edits = candidate;
    try { await changed(true); } catch (error) { X.draft.edits = previous; throw error; }
  }

  function editNavigationGroup(key) {
    const config = E().experience || { version: 1 };
    const defaults = [
      { key: 'surf-fly', name: { en: 'Surf & Fly', zh: '冲浪和飞翔', es: 'Surf y Vuelo' }, ids: ['surf','fly'] },
      { key: 'battle', name: { en: 'Battle', zh: '对战', es: 'Combate' }, ids: ['platforms','battle'] },
      { key: 'visual', name: { en: 'Visual customization', zh: '外观定制', es: 'Personalización visual' }, ids: ['hmbg','title'] },
    ];
    const groups = config.groups ?? defaults;
    const current = groups.find(group => group.key === key);
    const options = S.lib.categories.map(cat => `<label><input type="checkbox" name="category" value="${esc(cat.id)}"
      ${current?.ids.includes(cat.id) ? 'checked' : ''}> ${esc(L(cat.name))}</label>`).join('');
    openModal('Navigation groups', `
      <label class="field"><span>Choose an existing group or create one</span><select id="dnGroup">
        <option value="">New group</option>${groups.map(group =>
          `<option value="${esc(group.key)}" ${group === current ? 'selected' : ''}>${esc(L(group.name))}</option>`).join('')}</select></label>
      ${triFields('navname','Group label',current?.name)}
      <fieldset><legend>Categories in this group</legend>${options}</fieldset>
      <p class="muted small">Saved group definitions are retained for existing drafts. The category bar uses individual tabs. Reorder them under Categories.</p>
      <div class="row"><button id="dnSave" class="primary">Save group</button>
        ${current ? '<button id="dnRemove" class="ghost">Remove grouping</button>' : ''}</div>`, root => {
      root.querySelector('#dnGroup').onchange = e => editNavigationGroup(e.target.value);
      const commit = async remove => {
        try {
          const ids = [...root.querySelectorAll('[name=category]:checked')].map(field => field.value);
          const name = tri(root, 'navname');
          if (!remove && (!ids.length || !name?.en)) throw new Error('Choose categories and give the group an English name.');
          const id = key || slug(name.en);
          if (!key && groups.some(group => group.key === id)) throw new Error('A group already uses that name.');
          const next = groups.flatMap(group => {
            if (group.key === id) return remove ? [] : [{ key: id, name, ids }];
            const keep = remove ? group.ids : group.ids.filter(category => !ids.includes(category));
            return keep.length ? [{ ...group, ids: keep }] : [];
          });
          if (!remove && !current) next.push({ key: id, name, ids });
          await setExperience({ ...config, groups: next });
          closeModal();
        } catch (error) { toast(error.message, 'bad'); }
      };
      root.querySelector('#dnSave').onclick = () => commit(false);
      if (current) root.querySelector('#dnRemove').onclick = () => commit(true);
    });
  }

  function editCatalogFilters(category) {
    const config = E().experience || { version: 1 };
    const active = category || S.lib.categories[0].id;
    const all = catalogFilterKeys(active);
    const enabled = config.filters?.[active] ?? all;
    openModal('Catalog filters', `
      <label class="field"><span>Category</span><select id="dfCategory">${S.lib.categories.map(cat =>
        `<option value="${esc(cat.id)}" ${cat.id === active ? 'selected' : ''}>${esc(L(cat.name))}</option>`).join('')}</select></label>
      <fieldset><legend>Visible controls</legend>${all.map(key =>
        `<label><input type="checkbox" name="control" value="${key}" ${enabled.includes(key) ? 'checked' : ''}> ${esc({by:'Creator',source:'Source',order:'Sort',selectedOnly:'Selected only',kind:'Set coverage',number:'Design number',variant:'Artwork variant',compatibleOnly:'Compatible only',motion:'Static / Animated'}[key])}</label>`)
        .join('')}</fieldset>
      <p class="muted small">Search, Clear filters and Show All remain available.</p>
      <button id="dfSave" class="primary">Save filters</button>`, root => {
      root.querySelector('#dfCategory').onchange = e => editCatalogFilters(e.target.value);
      root.querySelector('#dfSave').onclick = async () => {
        try {
          const controls = [...root.querySelectorAll('[name=control]:checked')].map(field => field.value);
          await setExperience({ ...config, filters: { ...config.filters, [active]: controls } });
          closeModal();
        } catch (error) { toast(error.message, 'bad'); }
      };
    });
  }

  function editAnnouncements() {
    const config = E().experience || { version: 1 };
    openModal('Announcements', `
      ${Array.from({ length: 5 }, (_, i) => triFields('announcement' + i, 'Announcement ' + (i + 1), config.announcements?.[i], true)).join('')}
      <button id="daSave" class="primary">Save announcements</button>`, root => {
      root.querySelector('#daSave').onclick = async () => {
        try {
          const announcements = Array.from({ length: 5 }, (_, i) => tri(root,'announcement' + i)).filter(Boolean);
          await setExperience({ ...config, announcements });
          closeModal();
        } catch (error) { toast(error.message, 'bad'); }
      };
    });
  }

  function editMetadata(id) {
    const config = E().experience || { version: 1 };
    const current = config.metadata?.[id] || {};
    const certificate = current.certification;
    openModal('Asset provenance and testing', `
      <p>${esc(id)}</p>
      <div class="row"><label class="field"><span>Source</span><select name="source">
        ${['','team','community'].map(source => `<option value="${source}" ${(current.source || '') === source ? 'selected' : ''}>${source || 'Unclassified'}</option>`).join('')}</select></label>
        <label class="field"><span>Added</span><input type="date" name="added" value="${esc(current.added)}"></label>
        <label class="field"><span>Updated</span><input type="date" name="updated" value="${esc(current.updated)}"></label></div>
      <fieldset><legend>In-game certification</legend>
        <p class="muted small">Haqzo or MaToRiuKo can certify a revision after personally testing it in-game. Changing the asset disables its badge.</p>
        ${certificate ? `<p>${esc(certificate.by)} · ${esc(certificate.date)} · ${esc(certificate.scope)}</p>` : ''}
        <label class="field"><span>Tested game, client and scope</span><input name="scope" maxlength="240"></label>
        <label><input name="certify" type="checkbox"> I personally tested this exact revision in-game</label>
        ${certificate ? '<label><input name="revoke" type="checkbox"> Withdraw certification</label>' : ''}</fieldset>
      <button id="dmSave" class="primary">Save metadata</button>`, root => {
      root.querySelector('#dmSave').onclick = async () => {
        try {
          const source = val(root,'[name=source]');
          const metadata = { ...config.metadata };
          const next = { ...current, source };
          for (const key of ['added','updated']) {
            const value = val(root,`[name=${key}]`);
            if (value) next[key] = value;
            else delete next[key];
          }
          if (root.querySelector('[name=revoke]')?.checked) delete next.certification;
          if (root.querySelector('[name=certify]').checked) {
            if (!source || !token.get()) throw new Error('Classify the source and sign in first.');
            const scope = val(root,'[name=scope]');
            if (!scope) throw new Error('Describe the in-game test and its scope.');
            const account = await verify();
            const by = account.login.toLowerCase();
            if (!account.push || !certifiers.includes(by)) throw new Error('Certification is limited to Haqzo and MaToRiuKo.');
            const revision = await certificationRevision(S.lib, id);
            next.certification = { by, scope, revision, date: new Date().toISOString().slice(0,10) };
          }
          if (source) metadata[id] = next;
          else delete metadata[id];
          await setExperience({ ...config, metadata });
          closeModal();
        } catch (error) { toast(error.message, 'bad'); }
      };
    });
  }

  // ---------------------------------------------------------------- Dev tab sections
  function sections() {
    const lib = S.lib, cats = lib.categories;
    const cat = X.libCat || cats.find((c) => c.id !== 'battle')?.id;
    const isBattle = cat === 'battle';
    const variants = cat === 'platforms' && !!X.libVariants;
    const kind = isBattle ? 'scenes' : variants ? 'platformModels' : 'items';
    const list = isBattle ? lib.battle.scenes : variants ? lib.platforms.models : lib.items.filter(x => x.cat === cat);
    const ed = E()[kind];
    const summary = describeEdits(X.draft.base, E());
    const probs = problems(E());
    const newFiles = Object.entries(X.draft.files).filter(([p]) => JSON.stringify(E()).includes(JSON.stringify(p)));
    const acct = X.account;
    const tag = (x) => `${ed[x.id]?.new ? '<span class="pill info">new</span>' : ed[x.id] ? '<span class="pill">edited</span>' : ''}${x.archived ? '<span class="pill">archived</span>' : ''}`;
    return `
    ${hasChanges() ? `<div class="callout dev-draft">${icon('warn')}<span><b>You have unpublished changes (${summary.length}).</b> ${X.preview ? 'This browser shows the draft.' : 'This browser shows the published library.'} Review and publish them under <b>Publish</b>.</span></div>` : ''}
    <details class="panel"><summary><h2>Surf appearance groups</h2></summary><p class="fine">Group existing model IDs. Texture groups must reconstruct exactly; use model for different geometry. All changes remain in the local draft.</p><textarea id="dxAppearances" rows="10" spellcheck="false">${esc(JSON.stringify(E().appearanceGroups??DEFAULT_APPEARANCES,null,2))}</textarea><button class="secondary small" id="dxAppearanceSave">Validate and preview groups</button></details>
    <details class="panel"><summary><h2>Website and community</h2></summary>
      <p class="muted small">Edit versioned catalog configuration. Changes preview here and stay in the local draft until you publish or submit them for review.</p>
      <label class="field"><span>Navigation groups, provenance, announcements and reviewed presets</span>
        <textarea id="dxConfig" rows="12" spellcheck="false">${esc(JSON.stringify(E().experience ?? { version: 1 }, null, 2))}</textarea></label>
      <div class="row"><button id="dxSave" class="secondary small">Validate and preview</button>
        <button id="dxUndo" class="ghost small" ${X.history.length ? '' : 'disabled'}>Undo draft change</button>
        <button id="dxRedo" class="ghost small" ${X.future.length ? '' : 'disabled'}>Redo draft change</button>
        <button id="dxBackup" class="ghost small">Export configuration JSON</button></div>
      <p class="muted small">A private draft backup includes referenced staged assets. It excludes ROMs, GitHub credentials and local moderation records.</p>
      <div class="row"><button id="dxDraftExport" class="ghost small">Export draft backup</button>
        <label class="field"><span>Restore draft backup</span><input type="file" id="dxDraftImport" accept=".json,application/json"></label></div>
      <label class="field"><span>Open a preset or creator model submission JSON for moderation</span>
        <input type="file" id="dxSubmission" accept=".json,application/json"></label>
      <details><summary>Draft change history</summary><ol>${X.history.slice().reverse().map(step =>
        `<li>${esc(step.date)} · ${esc(step.changes.join(' · ') || 'Draft revised')}</li>`).join('')}</ol></details>
      <div class="row"><button id="dxInbox" class="secondary small">Load public GitHub submissions</button></div>
      <p class="fine">Review inline loadouts here. For attachments, open the GitHub issue, download the JSON, and import it above.</p>
      <div id="dxIssues" aria-live="polite"></div>
      <div id="dxModeration"></div>
      <h3>Reviewed presets in this draft</h3>
      <ul class="devlist">${(E().experience?.presets || []).map(entry => `<li><span><b>${esc(entry.record.name)}</b> · ${esc(entry.creator)} · ${esc(entry.revision.slice(0,12))}</span>
        <span class="row"><button class="ghost small" data-feature="${esc(entry.id)}">${entry.featured ? 'Remove feature' : 'Feature'}</button>
        <button class="ghost small" data-withdraw="${esc(entry.id)}">Withdraw</button></span></li>`).join('') || '<li>None in this draft.</li>'}</ul>
      <h3>Reviewed creator assets</h3>
      <ul class="devlist">${Object.entries(E().experience?.metadata || {}).filter(([, value]) => value.source === 'community' && value.revision)
        .map(([id, value]) => `<li><span>${esc(id)} · ${esc(value.revision.slice(0,12))}</span><span class="row">
          <button class="ghost small" data-metadata="${esc(id)}">Metadata</button><button class="ghost small" data-asset-withdraw="${esc(id)}">Withdraw</button>
          </span></li>`).join('') || '<li>None in this draft.</li>'}</ul>
      <details><summary>Local moderation log</summary><ul>${X.moderation.slice(-20).reverse().map(entry =>
        `<li>${esc(entry.date)} · ${esc(entry.decision)} · ${esc(entry.id)}${entry.reason ? ' · ' + esc(entry.reason) : ''}</li>`).join('')}</ul></details>
      <pre id="dxStatus" role="status"></pre>
    </details>
        <details class="panel" open><summary><h2>Library</h2></summary>
      <div class="row"><label class="field"><span>Category</span><select id="dlCat">${cats.map((c) => `<option value="${esc(c.id)}" ${c.id === cat ? 'selected' : ''}>${esc(L(c.name))}${c.hidden ? ' (hidden)' : ''}</option>`).join('')}</select></label>
        <button class="primary small" id="dlNew">+ New ${isBattle ? 'battle background' : 'item'}</button><span class="muted small">Edit here or with the ✎ buttons in the normal tabs.</span></div>
      ${cat === 'platforms' ? `<label class="field"><span>Platforms coverage</span><select id="dlVariants">
        <option value="sets">Sets</option><option value="variants" ${variants ? 'selected' : ''}>Individual designs</option></select></label>` : ''}
      <label class="field"><span>Search this category</span><input type="search" id="dlSearch"></label>
      <div class="row"><button id="dlAll" class="ghost small">Select visible</button>
        <button id="dlNone" class="ghost small">Clear selection</button>
        <label class="field"><span>Bulk action</span><select id="dlBulk">
          <option value="creator">Set creator credit</option><option value="archive">Archive</option><option value="restore">Restore</option>
          <option value="community">Mark source community</option><option value="team">Mark source RPM team</option>
        </select></label><button id="dlApply" class="secondary small">Review and apply</button></div>
      <ul class="devlist dev-lib">${list.map((x, i) => `<li class="${x.archived ? 'is-archived' : ''}"><span class="row"><label><input type="checkbox" data-bulk-id="${esc(x.id)}"
        aria-label="${esc('Select ' + L(x.name))}"></label><b>${esc(L(x.name))}</b> <span class="muted small">${esc(x.id)} · ${esc(x.by || '')}${isBattle || variants ? '' : ` · ${x.writes.length} file${x.writes.length === 1 ? '' : 's'}`}</span> ${tag(x)}</span>
        <span class="row"><button class="ghost small" data-metadata="${esc(x.id)}">Metadata</button><button class="ghost small" data-up="${esc(x.id)}" ${i ? '' : 'disabled'} title="Move up" ${variants ? 'hidden' : ''}>▲</button><button class="ghost small" data-down="${esc(x.id)}" ${i < list.length - 1 ? '' : 'disabled'} title="Move down" ${variants ? 'hidden' : ''}>▼</button>
        <button class="secondary small" data-edit="${esc(x.id)}">Edit</button></span></li>`).join('') || '<li class="muted">Nothing in this category yet.</li>'}</ul>
    </details>
    <details class="panel"><summary><h2>Categories</h2></summary>
      <ul class="devlist">${cats.map((c, i) => `<li><span class="row">${icon(c.icon)} <b>${esc(L(c.name))}</b> <span class="muted small">${esc(c.id)}${c.hidden ? ' · hidden' : ''}</span> ${E().categories[c.id] ? '<span class="pill">edited</span>' : ''}</span>
        <span class="row"><button class="ghost small" data-cup="${esc(c.id)}" ${i ? '' : 'disabled'}>▲</button><button class="ghost small" data-cdown="${esc(c.id)}" ${i < cats.length - 1 ? '' : 'disabled'}>▼</button><button class="secondary small" data-cedit="${esc(c.id)}">Edit</button></span></li>`).join('')}</ul>
      <div class="row"><button class="primary small" id="dcNew">+ New category</button>
        <button class="secondary small" id="dnEdit">Navigation groups</button><button class="secondary small" id="daEdit">Announcements</button>
        <button class="secondary small" id="dfEdit">Catalog filters</button></div></details>
    ${lib.platforms ? `<details class="panel"><summary><h2>${esc(t('bpDevTitle'))}</h2></summary>
      <div class="row"><button class="primary small" id="bpDevNew">${esc(t('bpDevNewModel'))}</button>
        <button class="ghost small" id="bpDevLabels">${esc(t('bpDevLabels'))}</button></div>
      <ul class="devlist">${lib.platforms.models.map(m => `<li><span><b>${esc(L(m.name))}</b> · ${esc(m.by)}
        <small class="muted">${esc(m.id)}</small> ${m.archived ? '<span class="pill">archived</span>' : ''}</span>
        <button class="ghost small" data-bp-model-edit="${esc(m.id)}">${esc(t('bpDevEditModel'))}</button></li>`).join('')}</ul></details>` : ''}
    <details class="panel"><summary><h2>Presets</h2></summary>
      <p class="muted small" style="margin:0">Official combinations users can apply from the Presets tab: items from any category plus battle backgrounds per battle type.</p>
      <ul class="devlist">${E().presets.map((p, i) => `<li><span class="row"><b>${esc(L(p.name))}</b> <span class="muted small">${esc(p.group || '')} · ${Object.keys(p.items || {}).length} items · ${Object.keys(p.battle || {}).length} battle types${p.hidden ? ' · hidden' : ''}</span></span>
        <span class="row"><button class="ghost small" data-pup="${esc(p.id)}" ${i ? '' : 'disabled'}>▲</button><button class="ghost small" data-pdown="${esc(p.id)}" ${i < E().presets.length - 1 ? '' : 'disabled'}>▼</button><button class="secondary small" data-pedit="${esc(p.id)}">Edit</button></span></li>`).join('') || '<li class="muted">No presets yet.</li>'}</ul>
      <button class="primary small" id="dpNew">+ New preset</button></details>
    <details class="panel" ${hasChanges() ? 'open' : ''}><summary><h2>Publish</h2></summary>
      <div class="dev-acct">${acct?.error ? `⛔ Sign-in check failed: ${esc(acct.error)}` : acct ? `Signed in as <b>${esc(acct.login)}</b> — ${acct.push ? '✅ can publish' : '⛔ this account has no write access to the repo'}` : token.get() ? 'Checking your GitHub sign-in…' : 'Not signed in. Publishing needs a GitHub token with write access to the repo (Haqzo and MaToRiuKo).'}
        <div class="row"><label class="field" style="flex:1"><span>GitHub token</span><input id="dvTok" type="password" placeholder="github_pat_… or ghp_…" autocomplete="off"></label>
          <label class="small"><input type="checkbox" id="dvRemember" ${token.remembered() ? 'checked' : ''}> Remember on this device</label>
          <button class="secondary small" id="dvSignIn">${token.get() ? 'Replace token' : 'Sign in'}</button>${token.get() ? '<button class="ghost small" id="dvSignOut">Sign out</button>' : ''}</div>
        <p class="muted small" style="margin:0">Without “remember” the token is forgotten when the browser closes. GitHub decides who may publish; this page never sends the token anywhere else.</p></div>
      ${X.draft.baseSha ? `<p class="muted small">Draft base · ${esc(X.draft.baseSha.slice(0, 12))}</p>` : ''}
      ${X.draft.pending ? `<p class="muted">Last submitted for review · ${esc(X.draft.pending.sha.slice(0, 12))} · ${esc(X.draft.pending.url)}</p>` : ''}
      ${hasChanges() ? `<h3>Changes in your draft</h3><ul class="dev-sum">${summary.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="muted small">${newFiles.length} new file(s), ${mb(newFiles.reduce((a, [, b]) => a + b.byteLength, 0))}.</p>
        ${probs.length ? `<ul class="dev-probs">${probs.map((p) => `<li class="${p.level}">${p.level === 'error' ? '⛔' : '⚠️'} ${esc(p.msg)}</li>`).join('')}</ul>` : '<p class="small">✅ No missing files or broken references.</p>'}
        <div class="row"><label class="small"><input type="checkbox" id="dvPrev" ${X.preview ? 'checked' : ''}> Show the draft in this browser</label></div>
        <div class="row dev-actions"><button class="primary" id="dvPub" ${acct?.push && !probs.some((p) => p.level === 'error') ? '' : 'disabled'}>Publish to the website…</button>
          <button class="secondary" id="dvPR" ${acct?.push && !probs.some((p) => p.level === 'error') ? '' : 'disabled'}>Send for review (pull request)…</button>
          <button class="ghost" id="dvDiscard">Discard draft…</button><span class="muted small" id="dvPubMsg">${X.busy}</span></div>`
        : `<p class="muted">No unpublished changes.${X.lastPub ? ` Last publish: <a href="${esc(X.lastPub)}" target="_blank" rel="noopener">${X.lastPub.includes('/pull/') ? 'pull request' : 'watch the build'}</a> — the website updates 2–3 minutes after a publish; open tabs pick it up within 10 minutes.` : ''}</p>`}
      ${X.remoteLoaded ? '' : '<p class="muted small">Couldn\'t read the published edits from GitHub (offline?). Your draft is kept; publishing will try again.</p>'}
    </details>`;
  }
  function wire(body) {
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    const report = error => {
      const status = $('dxStatus');
      if (status) status.textContent = error.message || String(error);
    };
    on('dxSave', async () => {
      try {
        const candidate = JSON.parse($('dxConfig').value);
        const ids = new Set([...Object.keys(E().experience?.metadata || {}), ...Object.keys(candidate?.metadata || {})]);
        if ([...ids].some(id => !same(E().experience?.metadata?.[id]?.certification, candidate?.metadata?.[id]?.certification)))
          throw new Error('Use the asset metadata editor to change in-game certification.');
        await setExperience(candidate);
        toast('Configuration validated and saved locally.', 'ok');
      }
      catch (error) { report(error); }
    });
    on('dxAppearanceSave',async()=>{try{const groups=JSON.parse($('dxAppearances').value);await commitDraft({...E(),appearanceGroups:groups});toast('Appearance groups saved locally.','ok');}catch(e){report(e);}});
    on('dxUndo', () => restoreDraftStep(true).catch(report));
    on('dxRedo', () => restoreDraftStep(false).catch(report));
    on('dxBackup', () => C.saveBytes('rpm-experience-config.json',
      new TextEncoder().encode(JSON.stringify(E().experience ?? { version: 1 }, null, 2)), 'json').catch(report));
    on('dxDraftExport', async () => {
      try {
        const raw = await makeDraftBackup(X.draft.base, E(), X.draft.files);
        await C.saveBytes('rpm-draft-backup.json', new TextEncoder().encode(raw), 'json');
      } catch (error) { report(error); }
    });
    $('dxDraftImport').onchange = async event => {
      const file = event.target.files[0];
      if (!file) return;
      const previous = X.draft;
      try {
        if (file.size > MAX_BACKUP_BYTES) throw new Error('Draft backup is too large.');
        const incoming = await parseDraftBackup(await file.text());
        const merged = mergeEdits(incoming.base, incoming.edits, E());
        const allowed = new Set([...Object.keys(EMPTY_EDITS()), 'experience', 'appearanceGroups']);
        if (Object.keys(merged).some(key => !allowed.has(key))) throw new Error('Unknown draft configuration fields.');
        await assertPresetRevisions(merged.experience);
        const certificates = changedCertifications(E().experience, merged.experience);
        if (certificates.length) {
          if (!token.get()) throw new Error('Sign in with the certifying maintainer to restore an in-game certification.');
          const account = await verify();
          const by = account.login.toLowerCase();
          if (!account.push || !certifiers.includes(by) || certificates.some(certificate => certificate.by !== by))
            throw new Error('Only the original certifying maintainer can restore that certification from a backup.');
        }
        if (!confirm('Restore the compatible changes and referenced attachments into this local draft?')) return;
        X.draft = { ...previous, edits: merged, files: { ...previous.files, ...incoming.files } };
        const errors = problems(merged).filter(problem => problem.level === 'error');
        if (errors.length) throw new Error(errors.map(problem => problem.msg).join('\n'));
        await changed(true);
        toast('Draft restored locally.', 'ok');
      } catch (error) { X.draft = previous; report(error); }
    };
    for (const button of body.querySelectorAll('[data-feature], [data-withdraw]')) button.onclick = async () => {
      const config = E().experience;
      const withdraw = button.dataset.withdraw;
      const entry = config.presets.find(item => item.id === (withdraw || button.dataset.feature));
      try {
        if (withdraw) {
          const reason = prompt('Reason for withdrawal. This stays in the local moderation log.')?.trim();
          if (!reason) return;
          await setExperience({ ...config, presets: config.presets.filter(item => item.id !== withdraw) });
          await moderationDecision('withdrawn', entry.id, entry.revision, reason.slice(0, 400));
        } else {
          await setExperience({ ...config, presets: config.presets.map(item =>
            item.id === entry.id ? { ...item, featured: !item.featured } : item) });
          await moderationDecision(entry.featured ? 'unfeatured' : 'featured', entry.id, entry.revision);
        }
      } catch (error) { report(error); }
    };
    const field = $('dxSubmission'), host = $('dxModeration');
    let reviewRevision = 0;
    async function reviewSubmission(raw, current) {
      host.replaceChildren();
      try {
        if (raw.length > MAX_CREATOR_SUBMISSION) throw new Error('Submission file is too large.');
        const isAsset = JSON.parse(raw)?.schema === 'rpm-creator-submission';
        const asset = isAsset ? await parseCreatorSubmission(raw) : null;
        const incoming = asset ? asset.metadata : parsePresetSubmission(raw, S.lib);
        const title = asset ? incoming.title : incoming.record.name;
        const description = asset ? incoming.description : incoming.record.description;
        const family = asset ? 'Black / White · ' + asset.kind : incoming.record.family;
        const prefix = { surf: 'surf', battle: 'bg', platform: 'platform' };
        const id = asset ? `${prefix[asset.kind]}-submission-${asset.revision.slice(0, 20)}` : slug(title);
        const revision = asset ? asset.revision : await presetRevision(incoming.record);
        if (!host.isConnected || current !== reviewRevision) return;
        host.innerHTML = `<p><b>${esc(title)}</b> · Claimed creator ${esc(incoming.creator)}</p>
          <p>${esc(description)} · ${esc(family)} · ${esc(revision.slice(0, 12))}</p>
          <p class="muted small">The submission passed structural checks. Verify the contributor’s identity and permission in GitHub review.</p>
          <label><input type="checkbox" data-verified> I reviewed attribution, rights and selections for this revision.</label>
          ${asset ? `<button class="ghost small" data-inspect>Preview model</button><p class="muted small">Declared testing · ${esc(incoming.testing)}</p>` : ''}
          <div class="row"><button class="secondary small" data-approve>Stage reviewed ${asset ? 'creator model' : 'preset'}</button>
          <button class="ghost small" data-reject>Reject locally</button></div>`;
        host.querySelector('[data-reject]').onclick = async () => {
          const reason = prompt('Reason for rejection. This stays in the local moderation log.')?.trim();
          if (!reason) return;
          await moderationDecision('rejected', id, revision, reason.slice(0, 400));
          field.value = '';
          host.textContent = 'Submission dismissed from this browser.';
        };
        const inspect = host.querySelector('[data-inspect]');
        if (inspect) inspect.onclick = () => C.openViewer({ title, model: asset.bytes, kind: 'object', privateModel: true });
        host.querySelector('[data-approve]').onclick = async () => {
          try {
            if (!host.querySelector('[data-verified]').checked) throw new Error('Complete the review first.');
            const config = E().experience ?? { version: 1 };
            if (asset) {
              const { kind } = asset;
              const section = kind === 'platform' ? 'platformModels' : kind === 'battle' ? 'scenes' : 'items';
              if ([...S.lib.items, ...S.lib.battle.scenes, ...S.lib.platforms.models].some(item => item.id === id) ||
                  Object.hasOwn(E()[section], id)) throw new Error('This asset is already in the catalog or draft.');
              const path = `dev/${revision.slice(0, 16)}.nsbmd`;
              const names = kind === 'platform' ? { en: title, zh: title, es: title } : { en: title };
              const common = { by: incoming.creator, name: names, ...(description ? { desc: { en: description } } : {}) };
              const route = kind === 'platform' ? { file: path }
                : kind === 'battle' ? { new: true, model: path, modelOnly: true }
                : { new: true, cat: 'surf', writes: [{ path: 'a/0/7/5', member: 49, file: path }] };
              E()[section][id] = { ...common, ...route };
              const prior = X.draft.files[path];
              X.draft.files[path] = asset.bytes;
              try {
                await setExperience({ ...config, metadata: { ...config.metadata,
                  [id]: { source: 'community', revision, testing: incoming.testing } } });
              } catch (error) {
                delete E()[section][id];
                if (prior) X.draft.files[path] = prior;
                else delete X.draft.files[path];
                throw error;
              }
              await moderationDecision('approved', id, revision);
              renderPanel();
              toast('Reviewed creator model staged locally.', 'ok');
            } else {
              if (config.presets?.some(entry => entry.id === id)) throw new Error('That preset ID is already in use.');
              await setExperience({ ...config, presets: [...(config.presets || []), { id, revision, creator: incoming.creator,
                tags: incoming.tags, record: incoming.record }] });
              await moderationDecision('approved', id, revision);
              renderPanel();
              toast('Reviewed preset staged locally.', 'ok');
            }
          } catch (error) { report(error); }
        };
      } catch (error) { if (host.isConnected && current === reviewRevision) report(error); }
    }
    field.onchange = async () => {
      const current = ++reviewRevision;
      const file = field.files[0];
      host.replaceChildren();
      if (!file) return;
      if (file.size > MAX_CREATOR_SUBMISSION) { report(new Error('Submission file is too large.')); return; }
      try {
        const raw = await file.text();
        if (host.isConnected && current === reviewRevision) await reviewSubmission(raw, current);
      } catch (error) { if (host.isConnected && current === reviewRevision) report(error); }
    };
    on('dxInbox', async () => {
      const results = $('dxIssues');
      results.textContent = 'Loading open issues…';
      try {
        const issues = await fetchSubmissionIssues();
        if (!results.isConnected) return;
        results.innerHTML = issues.length ? `<ul class="devlist">${issues.map(issue =>
          `<li><a href="${esc(issue.url)}" target="_blank" rel="noopener noreferrer">#${issue.number} ${esc(issue.title)}</a>
            ${issue.inline ? `<button class="ghost small" data-review-issue="${issue.number}">Review inline loadout</button>` : ''}</li>`
        ).join('')}</ul>` : '<p>No matching submissions among the latest 60 open issues.</p>';
        for (const button of results.querySelectorAll('[data-review-issue]')) button.onclick = () => {
          const issue = issues.find(entry => String(entry.number) === button.dataset.reviewIssue);
          if (issue?.inline) void reviewSubmission(issue.inline, ++reviewRevision);
        };
      } catch (error) { results.textContent = error.message; }
    });
    $('dlSearch').oninput = event => {
      const phrase = event.target.value.trim().toLocaleLowerCase();
      for (const row of body.querySelectorAll('.dev-lib li')) row.hidden = !row.textContent.toLocaleLowerCase().includes(phrase);
    };
    $('dlCat').onchange = (e) => { X.libCat = e.target.value; renderPanel(); };
    const cat = X.libCat || S.lib.categories.find(c => c.id !== 'battle')?.id, isBattle = cat === 'battle';
    const variants = cat === 'platforms' && !!X.libVariants;
    const group = id => S.lib.battle.scenes.some(scene => scene.id === id) ? 'scenes'
      : S.lib.platforms.models.some(model => model.id === id) ? 'platformModels' : 'items';
    const bulkChecks = [...body.querySelectorAll('[data-bulk-id]')];
    if ($('dlVariants')) $('dlVariants').onchange = event => { X.libVariants = event.target.value === 'variants'; renderPanel(); };
    on('dlAll', () => { for (const field of bulkChecks) if (!field.closest('li').hidden) field.checked = true; });
    on('dlNone', () => { for (const field of bulkChecks) field.checked = false; });
    on('dlApply', async () => {
      const ids = bulkChecks.filter(field => field.checked).map(field => field.dataset.bulkId);
      if (!ids.length) { toast('Select at least one asset.', 'warn'); return; }
      const action = $('dlBulk').value;
      const creator = action === 'creator' ? prompt('New creator credit for the selected assets')?.trim() : '';
      if (action === 'creator' && (!creator || creator.length > 100)) return;
      if (!confirm(`${action} · ${ids.length} assets. Apply to the local draft?`)) return;
      try {
        const candidate = clone(E());
        for (const id of ids) {
          if (action === 'team' || action === 'community') {
            candidate.experience ||= { version: 1 };
            const list = candidate.experience.metadata ||= {};
            list[id] = { ...list[id], source: action };
          } else {
            const map = candidate[group(id)];
            if (action === 'archive' && usedBy(id).length) throw new Error(`${id} is still used by a preset.`);
            map[id] = { ...map[id], ...(action === 'creator' ? { by: creator } : { archived: action === 'archive' }) };
          }
        }
        await commitDraft(candidate);
        toast(`Updated ${ids.length} drafts.`, 'ok');
      } catch (error) { toast(error.message, 'bad'); }
    });
    for (const button of body.querySelectorAll('[data-metadata]')) button.onclick = () => editMetadata(button.dataset.metadata);
    for (const button of body.querySelectorAll('[data-asset-withdraw]')) button.onclick = async () => {
      const id = button.dataset.assetWithdraw;
      const reason = prompt('Reason for withdrawal. This stays in the local moderation log.')?.trim();
      if (!reason) return;
      try {
        if (usedBy(id).length) throw new Error('Take this asset out of its presets first.');
        const candidate = clone(E());
        const map = candidate[group(id)];
        map[id] = { ...map[id], archived: true };
        await commitDraft(candidate);
        await moderationDecision('withdrawn', id, E().experience.metadata[id].revision, reason.slice(0,400));
        renderPanel();
      } catch (error) { toast(error.message, 'bad'); }
    };
    on('dlNew', () => isBattle ? editScene(null) : variants ? editPlatformModel(null) : editItem(null, cat));
    for (const b of body.querySelectorAll('[data-edit]')) b.onclick = () => isBattle ? editScene(b.dataset.edit)
      : variants ? editPlatformModel(b.dataset.edit) : editItem(b.dataset.edit);
    for (const b of body.querySelectorAll('[data-up]')) b.onclick = () => move('item', cat, b.dataset.up, -1);
    for (const b of body.querySelectorAll('[data-down]')) b.onclick = () => move('item', cat, b.dataset.down, 1);
    for (const b of body.querySelectorAll('[data-cup]')) b.onclick = () => move('category', null, b.dataset.cup, -1);
    for (const b of body.querySelectorAll('[data-cdown]')) b.onclick = () => move('category', null, b.dataset.cdown, 1);
    for (const b of body.querySelectorAll('[data-cedit]')) b.onclick = () => editCategory(b.dataset.cedit);
    on('dcNew', () => editCategory(null));
    on('dnEdit', () => editNavigationGroup());
    on('daEdit', editAnnouncements);
    on('dfEdit', () => editCatalogFilters());
    on('bpDevNew', () => editPlatformModel(null));
    on('bpDevLabels', editPlatformLocations);
    for (const b of body.querySelectorAll('[data-bp-model-edit]')) b.onclick = () => editPlatformModel(b.dataset.bpModelEdit);
    for (const b of body.querySelectorAll('[data-pedit]')) b.onclick = () => editPreset(b.dataset.pedit);
    for (const b of body.querySelectorAll('[data-pup]')) b.onclick = () => movePreset(b.dataset.pup, -1);
    for (const b of body.querySelectorAll('[data-pdown]')) b.onclick = () => movePreset(b.dataset.pdown, 1);
    on('dpNew', () => editPreset(null));
    on('dvSignIn', async () => {
      const tk = $('dvTok').value.trim(); if (!tk) { toast('Paste a token first.', 'warn'); return; }
      const remember = $('dvRemember').checked;
      try {
        X.account = await requireMaintainer(tk);
        token.set(tk, remember);
        toast(`Signed in as ${X.account.login}.`, 'ok');
      } catch (error) { toast(error.message, 'bad'); }
      renderPanel();
    });
    on('dvSignOut', () => { token.clear(); X.account = null; toast('Signed out. The token is removed from this browser.', 'ok'); void C.closeDeveloper(); });
    const prev = $('dvPrev'); if (prev) prev.onchange = async () => { X.preview = prev.checked; if (X.preview) await applyPreview(); else await C.setLibrary(clone(X.pristine), true); };
    on('dvDiscard', async () => { if (!confirm('Throw away every unpublished change in your draft? This can\'t be undone.')) return; X.draft = { edits: clone(X.draft.base), base: X.draft.base, files: {} }; await save(); await C.setLibrary(clone(X.pristine), true); });
    const go = (mode) => async () => {
      const summary = describeEdits(X.draft.base, E());
      if (!confirm(`${mode === 'pr' ? 'Send these changes as a pull request? Nothing changes on the website until someone merges it.' : 'Publish these changes to the website? Everyone sees them in about 2–3 minutes.'}\n\n• ${summary.slice(0, 15).join('\n• ')}${summary.length > 15 ? `\n… and ${summary.length - 15} more` : ''}`)) return;
      X.busy = 'Publishing…'; renderPanel();
      try {
        const r = await publish(mode, (m) => { X.busy = m; const el = $('dvPubMsg'); if (el) el.textContent = m; });
        X.lastPub = r.url; X.busy = '';
        toast(mode === 'pr' ? 'Pull request created.' : 'Published! The website updates in 2–3 minutes.', 'ok');
      } catch (e) { X.busy = ''; toast(`Publish failed: ${e.message || e}`, 'bad'); alert(e.message || String(e)); }
      renderPanel();
    };
    on('dvPub', go('main')); on('dvPR', go('pr'));
  }

  // ---- small ✎ controls in the normal tabs (only in dev mode)
  function decorate(tab, head, body) {
    const tools = document.createElement('div'); tools.className = 'dev-ctx';
    const btn = (label, fn) => { const b = document.createElement('button'); b.className = 'ghost small'; b.textContent = label; b.onclick = fn; tools.append(b); };
    if (tab === 'presets') {
      btn('+ New preset', () => editPreset(null));
      for (const c of body.querySelectorAll('.card[data-preset]')) addPen(c, () => editPreset(c.dataset.preset));
    } else if (tab === 'platforms' && S.lib.platforms) {
      btn(t('bpDevNewModel'), () => editPlatformModel(null));
      btn(t('bpDevLabels'), editPlatformLocations);
      for (const c of body.querySelectorAll('[data-platform-model]')) addPen(c, () => editPlatformModel(c.dataset.platformModel));
    } else if (tab === 'battle') {
      btn('+ Add battle background', () => editScene(null)); btn('✎ Category', () => editCategory('battle'));
      for (const c of body.querySelectorAll('.card[data-id]')) addPen(c, () => editScene(c.dataset.id));
    } else {
      btn(`+ Add ${tab === 'fly' ? 'Fly set' : 'item'}`, () => editItem(null, tab)); btn('✎ Category', () => editCategory(tab));
      for (const c of body.querySelectorAll('.card[data-id]')) addPen(c, () => editItem(c.dataset.id));
    }
    head.append(tools);
  }
  function addPen(card, fn) {
    const b = document.createElement('button'); b.className = 'dev-pen'; b.title = 'Edit (dev mode)'; b.setAttribute('aria-label', 'Edit (dev mode)'); b.textContent = '✎';
    b.onclick = (e) => { e.stopPropagation(); fn(); };
    (card.querySelector('.thumb') || card).append(b);
  }

  init();
  return { sections, wire, decorate, draftFile, thumbUrl, onLibrary, previewing: () => hasChanges() && X.preview, editItem, editScene, editPreset, editCategory };
}
