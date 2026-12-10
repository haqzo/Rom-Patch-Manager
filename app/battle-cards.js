export function battleSlotCard({ attrs, selected, checked = String(selected), mini, miniAttrs = '',
  tick, clear = '', warning = '', preview = '', name, detail }) {
  return `<div class="slot${selected ? ' on' : ''}" ${attrs} role="checkbox" aria-checked="${checked}" tabindex="0">
    <div class="mini" ${miniAttrs}>${mini}</div><span class="tick">${tick}</span>
    ${clear}${warning}${preview}
    <div class="lbl"><b>${name}</b>${detail}</div></div>`;
}

export function battleLibraryCard({ attrs, selected, thumbnail, thumbnailAttrs = '', badge = '', flag = '', preview, meta }) {
  return `<div class="card${selected ? ' sel' : ''}" ${attrs}>
    <div class="thumb" ${thumbnailAttrs}>${thumbnail}${badge}<div class="flag">${flag}</div>${preview}</div>
    <div class="meta">${meta}</div></div>`;
}

const key = 'rpm-catalog-groups-v2';
let preferences;
function groupState() {
  if (preferences) return preferences;
  preferences = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    const legacy = JSON.parse(localStorage.getItem('rpm-collapsed-catalog-v1') || '[]');
    for (const [id, open] of Array.isArray(saved) ? saved : Array.isArray(legacy) ? legacy.map(id => [id, false]) : []) {
      if (typeof id === 'string' && typeof open === 'boolean' && preferences.size < 1000) preferences.set(id, open);
    }
  } catch { /* use the recommended defaults */ }
  return preferences;
}

export function representativeThumbs(items, resolve, hasThumb, thumb, glyph) {
  const seen = new Set(), pictures = [];
  for (const item of items) {
    const reference = resolve(item);
    if (!reference || seen.has(reference.file) || !hasThumb(reference.id)) continue;
    seen.add(reference.file);
    pictures.push(thumb(reference.id, glyph).replace('loading="lazy"', 'loading="eager"'));
    if (pictures.length === 5) break;
  }
  return pictures.join('');
}

export function battleGroup(id, title, cards, count, esc, previews = '', note = '', defaultOpen = false, children = '', nested = false) {
  const open = groupState().has(id) ? !!groupState().get(id) : defaultOpen;
  return `<details class="fgroup catalog-group${nested ? ' catalog-subgroup' : ''}" data-catalog-group="${esc(id)}"${nested ? ' data-subgroup="1"' : ''} data-group-default="${defaultOpen ? 1 : 0}" ${open ? 'open' : ''}>
    <summary class="group-title"><span class="group-chevron" aria-hidden="true">⌄</span>
      <span>${esc(title)}${note ? `<span class="group-note">${esc(note)}</span>` : ''}</span><span class="group-count" data-group-count>${count}</span>
      ${previews ? `<span class="group-previews" aria-hidden="true">${previews}</span>` : ''}</summary>
    <div class="grid">${cards}</div>${children}</details>`;
}

export function battleLibraryGroups(items, groupFor, render, esc, preview = () => '') {
  const groups = new Map();
  const node = (id, title, note) => {
    if (!groups.has(id)) groups.set(id, { title, cards: [], note: note || '', children: new Map() });
    const group = groups.get(id);
    if (title) group.title = title;
    if (note) group.note = note;
    return group;
  };
  for (const item of items) {
    const { id, title, note, parent, order } = groupFor(item);
    if (parent) {
      const outer = node(parent.id, parent.title, parent.note);
      if (!outer.children.has(id)) outer.children.set(id, { title, cards: [], note: note || '', order: order || 0 });
      outer.children.get(id).cards.push(item);
    } else {
      node(id, title, note).cards.push(item);
    }
  }
  return [...groups].map(([id, { title, cards, note, children }]) => {
    const nested = [...children].sort((a, b) => a[1].order - b[1].order).map(([childId, child]) =>
      battleGroup(childId, child.title, child.cards.map(render).join(''), child.cards.length, esc,
        preview(child.cards), child.note, false, '', true)).join('');
    const all = cards.concat(...[...children].map(child => child[1].cards));
    return battleGroup(id, title, cards.map(render).join(''), cards.length, esc, preview(all), note, false, nested);
  }).join('');
}

export function wireBattleGroups(body) {
  const groups = [...body.querySelectorAll('[data-catalog-group]')];
  const setOpen = (group, open) => {
    group.open = open;
    groupState().set(group.dataset.catalogGroup, open);
  };
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify([...groupState()])); } catch { /* current visit only */ }
  };
  for (const group of groups) group.querySelector('summary').onclick = event => {
    event.preventDefault();
    setOpen(group, !group.open);
    save();
  };
  delete body.dataset.groupFilter;
  for (const button of body.querySelectorAll('[data-group-bulk]')) button.onclick = () => {
    for (const group of groups) {
      if (button.dataset.groupBulk === 'reset') { groupState().delete(group.dataset.catalogGroup); group.open = false; }
      else if (!group.hidden) setOpen(group, button.dataset.groupBulk === 'expand');
    }
    save();
  };
}

export function updateBattleGroups(body, filterSignature) {
  const signature = filterSignature || '';
  const changed = body.dataset.groupFilter !== signature;
  body.dataset.groupFilter = signature;
  for (const group of body.querySelectorAll('[data-catalog-group]')) {
    const total = group.querySelectorAll('.card[data-f]').length;
    const matches = group.querySelectorAll('.card[data-f]:not([hidden])').length;
    group.hidden = matches === 0;
    const selected = group.querySelectorAll('.card.sel[data-f]').length;
    group.querySelector('[data-group-count]').textContent =
      (signature ? `${matches} / ${total}` : total) + (selected ? ` · ✓ ${selected}` : '');
    // Refine search without changing the saved browsing preference.
    if (changed) group.open = signature ? matches > 0 : groupState().has(group.dataset.catalogGroup)
      ? !!groupState().get(group.dataset.catalogGroup) : group.dataset.groupDefault === '1';
  }
}
