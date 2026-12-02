import { experienceText } from './experience-text.js';
import { emptyPicks, loadoutStore, makeLoadout, LOADOUT_STORAGE_KEY, MAX_LOADOUT_BYTES, parseLoadout, selectionSignature } from './core/loadouts.js';
import { featureText } from './feature-strings.js';

export function initLoadouts({ getLang, esc, toast, snapshot, prepare, describe, download, submitCommunity, canSubmitCommunity }) {
  const t = key => featureText(getLang(), key);
  // Access to localStorage itself can throw in private or restricted contexts.
  const store = loadoutStore({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) });
  const signatures = new Map(), suggestions = new Map();
  const view = { bw: 'official', firered: 'personal' };
  let query = '', sort = 'recent', refreshVisible = () => {};
  window.addEventListener('storage', event => {
    if (event.key === LOADOUT_STORAGE_KEY || event.key === null) {
      const wasRecovering = store.state.recovery;
      store.reload();
      if (wasRecovering && !store.state.recovery) signatures.clear();
      refreshVisible();
    }
  });
  const recent = () => store.state.sessions[snapshot()?.family];
  const notify = code => {
    const message = t(code) || code;
    const inline = document.querySelector('dialog.feature-dialog[open] [data-save-status]');
    if (inline) {
      inline.textContent = message;
      inline.hidden = false;
    } else toast(message, 'warn');
  };
  function change(update, expected) {
    const error = store.change(update, expected);
    if (error) notify(error);
    if (error === 'loadStorageConflict') refreshVisible();
    return !error;
  }
  function put(record, expected) {
    return change(state => ({ ...state, records: [
      ...state.records.filter(saved => saved.id !== record.id),
      record,
    ] }), expected);
  }
  function nameSelection(record) {
    const current = snapshot();
    if (current?.family !== record.family || current.customCount) { suggestions.delete(record.family); return; }
    suggestions.set(record.family, { id: record.id, name: record.name, profile: current.profile,
      signature: selectionSignature(current) });
  }
  function recordSession() {
    const current = snapshot();
    if (!current) return;
    const signature = selectionSignature(current);
    const previous = signatures.get(current.family);
    if (!store.state.recovery || signature === previous ||
        (!previous && signature === selectionSignature({ family: current.family, picks: emptyPicks() }))) return;
    saveSession(current, signature);
  }
  function saveSession(current, signature = selectionSignature(current)) {
    try {
      const session = makeLoadout(current, { name: 'Last queue', previous: store.state.sessions[current.family] });
      if (change(state => ({ ...state, sessions: { ...state.sessions, [current.family]: session } }))) {
        signatures.set(current.family, signature);
      }
    } catch (error) { notify(error.message); }
  }
  function dialog(title, html) {
    const window = document.createElement('dialog');
    window.className = 'feature-dialog';
    window.setAttribute('aria-labelledby', 'rpmLoadoutDialogTitle');
    window.innerHTML = `<form><h2 id="rpmLoadoutDialogTitle"><bdi>${esc(title)}</bdi></h2>${html}</form>`;
    window.onclose = () => window.remove();
    window.querySelector('[data-dismiss]').onclick = () => window.close();
    document.body.append(window);
    window.showModal();
    return window;
  }
  const cancel = () => `<button type="button" class="secondary" data-dismiss>${t('cancel')}</button>`;
  function confirm(title, message, label, apply) {
    const modal = dialog(title, `<p>${esc(message)}</p><p class="warn" role="status" data-save-status hidden></p><div class="feature-actions">${cancel()}<button class="primary" type="submit">${esc(label)}</button></div>`);
    modal.querySelector('form').onsubmit = event => {
      event.preventDefault();
      try { if (apply()) modal.close(); } catch (error) { notify(error.message); }
    };
  }
  function edit(record, family, done) {
    const captured = snapshot();
    const customCount = record?.customCount || (!record ? captured?.customCount : 0);
    const modal = dialog(t(record ? 'loadRename' : 'loadSave'), `
      ${customCount ? `<p class="warn">${esc(t('loadCustom').replace('{n}', customCount))}</p>` : ''}
      <label for="loadName">${t('loadName')}</label><input id="loadName" name="label" dir="auto" required maxlength="100" autofocus>
      <label for="loadDescription">${t('loadDescription')}</label><input id="loadDescription" name="description" dir="auto" maxlength="400">
      <p class="warn" role="status" data-save-status hidden></p>
      <div class="feature-actions">${cancel()}<button class="primary" type="submit">${t('loadSaveButton')}</button></div>`);
    const form = modal.querySelector('form');
    form.elements.label.value = record?.name || '';
    form.elements.description.value = record?.description || '';
    form.onsubmit = event => {
      event.preventDefault();
      try {
        const name = form.elements.label.value.trim(), description = form.elements.description.value.trim();
        if (!record && (captured?.family !== family || JSON.stringify(snapshot()) !== JSON.stringify(captured))) {
          throw new Error('loadStale');
        }
        const next = makeLoadout(record || captured, { name, description, previous: record });
        if (put(next, record)) {
          if (!record || suggestions.get(family)?.id === record.id) {
            if (!record) nameSelection(next);
            else suggestions.get(family).name = next.name;
          }
          modal.close();
          done();
        }
      } catch (error) {
        const message = form.querySelector('[role=status]');
        message.textContent = t(error.message) || error.message;
        message.hidden = false;
      }
    };
  }
  function review(record, recovery, done) {
    const label = recovery ? t('loadLast') : record.name;
    const modal = dialog(label, `
      <p class="muted">${t('loadQueueOnly')}</p>
      <label for="loadMode">${t('loadDiff')}</label>
      <select id="loadMode" name="mode"><option value="replace">${t('loadReplace')}</option><option value="merge">${t('loadMerge')}</option></select>
      <div data-review aria-live="polite"></div>
      <label class="feature-check" data-warning hidden><input type="checkbox" name="reviewed"> ${t('loadAcknowledge')}</label>
      <div class="feature-actions">${cancel()}<button class="primary" type="submit" disabled>${t('loadApply')}</button></div>`);
    const form = modal.querySelector('form');
    const info = form.querySelector('[data-review]');
    const warning = form.querySelector('[data-warning]');
    const submit = form.querySelector('[type=submit]');
    let stamp = 0, proposal;
    const updateButton = () => { submit.disabled = !proposal?.commit || (!warning.hidden && !form.elements.reviewed.checked); };
    const show = async () => {
      const revision = ++stamp;
      proposal = null;
      warning.hidden = true;
      form.elements.reviewed.checked = false;
      updateButton();
      info.textContent = t('loadBusy');
      let next;
      try { next = await prepare(record, form.elements.mode.value); }
      catch (error) { next = { errors: [t(error.message) || error.message] }; }
      if (!modal.open || revision !== stamp) return;
      proposal = next;
      const lines = [];
      const before = next.current && describe(next.current), after = next.next && describe(next.next);
      if (before && after) for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const from = before[key], to = after[key];
        if (from !== to) lines.push(`${from || '—'} → ${to || '—'}`);
      }
      const list = (items, cls = '') => items?.length ? `<ul class="${cls}">${items.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : '';
      info.innerHTML = `${before && after ? lines.length ? list(lines, 'loadout-diff') : `<p class="muted">${t('loadNoDiff')}</p>` : ''}
        ${next.omissions?.length ? `<strong>${t('loadOmissions')}</strong>${list(next.omissions, 'warn')}` : ''}
        ${list(next.notices, 'warn')}${list(next.errors, 'warn')}`;
      warning.hidden = !(next.commit && (next.omissions?.length || next.notices?.length));
      submit.textContent = t(next.omissions?.length ? 'loadUnresolved' : 'loadApply');
      updateButton();
    };
    form.elements.mode.onchange = show;
    form.elements.reviewed.onchange = updateButton;
    form.onsubmit = event => {
      event.preventDefault();
      if (submit.disabled) return;
      try {
        proposal.commit();
        if (!recovery) nameSelection(record);
        else suggestions.delete(record.family);
        recordSession();
        modal.close();
        toast(t('loadApplied'), 'ok');
        done();
      } catch (error) {
        info.textContent = t(error.message) || error.message;
        submit.disabled = true;
      }
    };
    void show();
  }
  function render(host, family, official) {
    const canCapture = family === 'bw' || family === 'firered';
    view[family] ??= 'personal';
    const switcher = document.createElement('div');
    switcher.className = 'seg loadout-switch';
    switcher.innerHTML = ['official', 'personal'].map(tab =>
      `<button type="button" data-load-tab="${tab}" class="${view[family] === tab ? 'on' : ''}" aria-pressed="${view[family] === tab}">${t(tab === 'official' ? 'officialPresets' : 'myLoadouts')}</button>`).join('');
    const pane = document.createElement('div');
    const rerender = () => render(host, family, official);
    if (view[family] === 'official') official(pane);
    else renderPersonal(pane, family);
    host.replaceChildren(switcher, pane);
    refreshVisible = () => {
      if (!host.contains(switcher) || !host.isConnected || view[family] !== 'personal') return;
      const search = pane.querySelector('[data-search]');
      const focused = document.activeElement === search;
      const cursor = focused ? [search.selectionStart, search.selectionEnd] : null;
      rerender();
      if (cursor) {
        const updated = host.querySelector('[data-search]');
        updated.focus({ preventScroll: true });
        updated.setSelectionRange(...cursor);
      }
    };
    for (const button of switcher.children) button.onclick = () => {
      view[family] = button.dataset.loadTab;
      rerender();
      host.querySelector(`[data-load-tab="${view[family]}"]`).focus();
    };
    function renderPersonal(container, family) {
      container.className = 'loadouts';
      const status = store.status;
      container.innerHTML = `<p class="muted loadout-storage">${experienceText(getLang(), 'localOrigin')}</p>
        ${canCapture ? `<p class="muted loadout-storage">${experienceText(getLang(), 'queueRecovery')}</p>` : ''}<div class="feature-actions">
          <button type="button" class="primary" data-save ${canCapture ? '' : 'disabled'}>${t('loadSave')}</button>
          <label class="secondary loadout-import">${t('loadImport')}<input type="file" accept=".json,application/json" class="sr"></label>
        </div>
        <div class="loadout-filters">
          <label><span>${t('loadSearch')}</span><input type="search" data-search></label>
          <label><span>${t('loadSort')}</span><select data-sort><option value="recent">${t('loadRecent')}</option><option value="name">${t('loadAlphabetical')}</option></select></label>
        </div>
        ${canCapture ? `<div class="feature-actions"><label class="feature-check"><input type="checkbox" data-recovery ${store.state.recovery ? 'checked' : ''}> ${t('loadRecovery')}</label>
          ${recent() ? `<button class="ghost" data-recover>${t('loadRestore')}</button>` : ''}</div>` : ''}
        ${status ? `<p class="warn" role="status">${t(status)}</p>` : ''}
        <div class="loadout-list"></div>`;
      const find = selector => container.querySelector(selector);
      const search = find('[data-search]'), order = find('[data-sort]');
      search.value = query;
      order.value = sort;
      const list = () => {
        const rows = store.state.records.filter(record =>
          `${record.name} ${record.description}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
        rows.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt));
        find('.loadout-list').innerHTML = rows.length ? rows.map(record => `<article class="panel loadout-card" data-loadout="${esc(record.id)}">
          <div class="loadout-title"><h3><bdi>${esc(record.name)}</bdi></h3><span class="pill">${t(record.family === 'bw' ? 'loadBW' : 'loadFR')}</span></div>
          ${record.description ? `<p dir="auto">${esc(record.description)}</p>` : ''}
          <p class="muted small">${t('loadChoices').replace('{n}', Object.values(record.picks).reduce((count, picks) => count + Object.keys(picks).length, record.regional ? 1 : 0))}
            ${record.customCount ? `· ${esc(t('loadCustomQueue'))} (${record.customCount})` : ''}</p>
          <div class="feature-actions">
            <button type="button" class="primary small" data-action="preview">${t('loadPreview')}</button>
            ${submitCommunity && canSubmitCommunity?.(record) ? `<button type="button" class="ghost small" data-action="submit">${esc(experienceText(getLang(),'submitCommunity'))}</button>` : ''}
            ${[['rename', 'loadRename'], ['update', 'loadUpdate'], ['duplicate', 'loadDuplicate'], ['export', 'loadExport'], ['delete', 'loadDelete']]
              .map(([action, key]) => `<button type="button" class="ghost small" data-action="${action}" ${action === 'update' && family !== record.family ? 'disabled' : ''}>${t(key)}</button>`).join('')}
          </div>
        </article>`).join('') : `<p class="muted">${t('loadEmpty')}</p>`;
      };
      search.oninput = () => { query = search.value; list(); };
      order.onchange = () => { sort = order.value; list(); };
      find('[data-save]').onclick = () => edit(null, family, rerender);
      find('[data-recover]')?.addEventListener('click', () => {
        const record = recent();
        if (record) review(record, true, rerender);
      });
      find('[data-recovery]')?.addEventListener('change', event => {
        const recovery = event.target.checked;
        const enabled = change(state => ({ ...state, recovery, sessions: recovery ? state.sessions : {} }));
        if (enabled && recovery) saveSession(snapshot());
        if (enabled && !recovery) signatures.clear();
        rerender();
      });
      find('input[type=file]').onchange = async event => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        try {
          if (file.size > MAX_LOADOUT_BYTES) throw new Error('loadTooLarge');
          const record = parseLoadout(await file.text());
          if (store.state.records.some(saved => saved.id === record.id)) record.id = crypto.randomUUID();
          put(record);
          rerender();
        } catch (error) { notify(error.message); }
      };
      find('.loadout-list').onclick = event => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        const record = store.state.records.find(saved => saved.id === button.closest('[data-loadout]').dataset.loadout);
        if (!record) return;
        switch (button.dataset.action) {
          case 'submit': submitCommunity(record); break;
          case 'preview': review(record, false, rerender); break;
          case 'rename': edit(record, family, rerender); break;
          case 'update': confirm(record.name, t('loadConfirmUpdate'), t('loadUpdate'), () => {
            const current = snapshot();
            if (current?.family !== record.family) { notify('loadStale'); return false; }
            if (!put(makeLoadout(current, { ...record, previous: record }), record)) return false;
            nameSelection(record);
            rerender();
            return true;
          }); break;
          case 'duplicate': {
            const suffix = ` · ${t('loadCopied')}`;
            put(makeLoadout(record, { name: record.name.slice(0, 100 - suffix.length) + suffix, description: record.description }));
            rerender();
            break;
          }
          case 'export': void download(`rpm-loadout-${record.id}.json`, JSON.stringify(record, null, 2)).catch(error => notify(error.message)); break;
          case 'delete': confirm(record.name, t('loadConfirmDelete'), t('loadDelete'), () => {
            if (!change(state => ({ ...state, records: state.records.filter(saved => saved.id !== record.id) }), record)) return false;
            if (suggestions.get(record.family)?.id === record.id) suggestions.delete(record.family);
            rerender();
            return true;
          }); break;
        }
      };
      list();
    }
  }
  return {
    render, recordSession,
    reviewPublic(record, done) { review(record, false, done); },
    savePublic(record) {
      return put(makeLoadout(record, { name: record.name, description: record.description }));
    },
    exportSuggestion(family) {
      const named = suggestions.get(family);
      const current = snapshot();
      if (!named || current?.family !== family || named.signature !== selectionSignature(current)) return undefined;
      if (named.profile && Object.keys(named.profile).some(key => named.profile[key] !== current.profile?.[key])) return undefined;
      return named.name;
    },
  };
}
