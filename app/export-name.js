import { featureText } from './feature-strings.js';

const formats = new Set(['nds', 'gba', 'bps']);
const forbidden = /[<>:"/\\|?*\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u;
const reserved = /^(?:con|conin\$|conout\$|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])\s*(?:\.|$)/iu;
const suffix = /(?:\.(?:nds|gba|bps))+$/i;
const folded = name => name.normalize('NFC').toLowerCase();

export function exportFilename(value, { extension, source, defaultStem }) {
  if (!formats.has(extension)) return { error: 'nameInvalid' };
  if (forbidden.test(value)) return { error: 'nameInvalid' };
  const raw = value.trim() ? value.normalize('NFC') : defaultStem;
  const stem = raw.replace(suffix, '');
  if (!stem.trim() || forbidden.test(raw) || /[.\s]$/u.test(stem) || reserved.test(stem)) {
    return { error: 'nameInvalid' };
  }
  const name = `${stem}.${extension}`;
  if (new TextEncoder().encode(name).length > 240) return { error: 'nameTooLong' };
  if (folded(name) === folded(source)) return { error: 'nameSource' };
  return { name, stem };
}

export function exportDefault(source, family) {
  const nds = family === 'bw' || family === 'platinum';
  const format = nds ? 'nds' : 'gba';
  const base = source.replace(nds ? /\.nds$/i : /\.gba$/i, '');
  const ending = nds ? ' (modded)' : '-regional-surf-TEST';
  const candidate = base + ending;
  return exportFilename(candidate, { extension: format, source }).name ? candidate : 'ROM' + ending;
}

export function validPickerName(name, options) {
  const actual = name.normalize('NFC').replace(/\.[^.]+$/, extension => extension.toLowerCase());
  return exportFilename(name, options).name === actual;
}

export function chooseExportName({ lang, family, source, extension, suggestion }) {
  const t = key => featureText(lang, key);
  const defaultStem = exportDefault(source, family);
  const options = { extension, source, defaultStem };
  const key = `rpm-export-name-v1:${family}:${extension}`;
  let remembered = '';
  try { remembered = localStorage.getItem(key) || ''; } catch { /* Optional preference. */ }
  const prefill = [suggestion, remembered].find(value => value && exportFilename(value, options).name);
  const dialog = document.createElement('dialog');
  dialog.className = 'feature-dialog';
  dialog.setAttribute('aria-labelledby', 'rpmExportTitle');
  dialog.innerHTML = `<form>
    <h2 id="rpmExportTitle">${t('nameTitle')} · ${extension.toUpperCase()}</h2>
    <label for="rpmExportStem">${t('nameLabel')}</label>
    <input id="rpmExportStem" name="stem" dir="auto" spellcheck="false" aria-describedby="rpmExportPreview rpmExportError" autocomplete="off" autofocus>
    <output id="rpmExportPreview" for="rpmExportStem" aria-live="polite"></output>
    <p id="rpmExportError" class="warn" role="status" hidden></p>
    <label class="feature-check"><input type="checkbox" name="remember"> ${t('nameRemember')}</label>
    <p id="rpmExportStorage" class="warn" role="status" hidden></p>
    ${family === 'firered' ? `<p class="muted small">${t('nameExperimental')}</p>` : ''}
    <div class="feature-actions">
      <button type="button" class="ghost" data-reset>${t('nameReset')}</button>
      <button type="button" class="secondary" data-cancel>${t('cancel')}</button>
      <button type="submit" class="primary">${t('nameExport')}</button>
    </div>
  </form>`;
  const form = dialog.querySelector('form');
  const input = form.elements.stem;
  const remember = form.elements.remember;
  const output = dialog.querySelector('output');
  const error = dialog.querySelector('#rpmExportError');
  const storageError = dialog.querySelector('#rpmExportStorage');
  const submit = dialog.querySelector('[type=submit]');
  input.value = prefill || defaultStem;
  remember.checked = !!remembered;
  const update = () => {
    const result = exportFilename(input.value, options);
    output.textContent = result.name || '';
    error.hidden = !result.error;
    error.textContent = result.error ? t(result.error) : '';
    input.setAttribute('aria-invalid', String(!!result.error));
    submit.disabled = !!result.error;
    return result;
  };
  input.oninput = update;
  dialog.querySelector('[data-reset]').onclick = () => { input.value = defaultStem; update(); input.focus(); };
  dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
  update();
  let selected = null, storageFailed = false;
  return new Promise(resolve => {
    form.onsubmit = event => {
      event.preventDefault();
      const result = update();
      if (!result.name) return;
      if (!storageFailed && (remember.checked || remembered)) {
        try {
          if (remember.checked) localStorage.setItem(key, result.stem);
          else localStorage.removeItem(key);
        } catch {
          storageFailed = true;
          storageError.textContent = t('nameStorage');
          storageError.hidden = false;
          return;
        }
      }
      selected = { name: result.name, validPickerName: name => validPickerName(name, options) };
      dialog.close();
    };
    dialog.onclose = () => { dialog.remove(); resolve(selected); };
    document.body.append(dialog);
    dialog.showModal();
    input.select();
  });
}
