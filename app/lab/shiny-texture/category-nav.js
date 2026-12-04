export function categoryButtons(entries, current, { esc, icon, regional = false }) {
  return entries.map(({id, label, icon: glyph, used, controlId}) => `<button type="button" class="tab"
    ${controlId ? `id="${esc(controlId)}"` : ''} ${regional ? 'data-r-tab' : 'data-tab'}="${esc(id)}"
    aria-current="${id === current ? 'page' : 'false'}"${regional ? ` aria-selected="${id === current}"` : ''}>
    ${icon(glyph)}<span>${esc(label)}</span>${used ? '<span class="dot" aria-hidden="true"></span>' : ''}</button>`).join('');
}
