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

const key = 'rpm-collapsed-catalog-v1';
let collapsed;
function groupState() {
  if (collapsed) return collapsed;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    collapsed = new Set(Array.isArray(saved) ? saved.filter(id => typeof id === 'string').slice(0, 1000) : []);
  } catch { collapsed = new Set(); }
  return collapsed;
}

export function battleGroup(id, title, cards, count, esc) {
  return `<details class="fgroup catalog-group" data-catalog-group="${esc(id)}" ${groupState().has(id) ? '' : 'open'}>
    <summary class="group-title"><span class="group-chevron" aria-hidden="true">⌄</span>
      <span>${esc(title)}</span><span class="group-count" data-group-count>${count}</span></summary>
    <div class="grid">${cards}</div></details>`;
}

export function battleLibraryGroups(items, groupFor, render, esc) {
  const groups = new Map();
  for (const item of items) {
    const { id, title } = groupFor(item);
    if (!groups.has(id)) groups.set(id, { title, cards: [] });
    groups.get(id).cards.push(item);
  }
  return [...groups].map(([id, { title, cards }]) =>
    battleGroup(id, title, cards.map(render).join(''), cards.length, esc)).join('');
}

export function wireBattleGroups(body) {
  const groups = [...body.querySelectorAll('[data-catalog-group]')];
  const setOpen = (group, open) => {
    group.open = open;
    if (open) groupState().delete(group.dataset.catalogGroup);
    else groupState().add(group.dataset.catalogGroup);
  };
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify([...groupState()])); } catch { /* current visit only */ }
  };
  for (const group of groups) group.querySelector('summary').onclick = event => {
    event.preventDefault();
    setOpen(group, !group.open);
    save();
  };
  for (const button of body.querySelectorAll('[data-group-bulk]')) button.onclick = () => {
    for (const group of groups) if (!group.hidden) setOpen(group, button.dataset.groupBulk === 'expand');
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
    group.querySelector('[data-group-count]').textContent = signature ? `${matches} / ${total}` : total;
    // Refine search without changing the saved browsing preference.
    if (changed) group.open = signature ? matches > 0 : !groupState().has(group.dataset.catalogGroup);
  }
}
