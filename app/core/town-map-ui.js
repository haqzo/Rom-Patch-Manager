/*
 * Town & Route Map UI (shared by the Black/White tool and the Platinum /
 * HeartGold-SoulSilver regional workspace).
 */
import {
  editTownMapLayer, resetTownMapLayer, resetAllTownMap, townMapFitSize,
} from './town-map.js';
import {
  TONE_DEFAULT_TARGET, TONE_DEFAULT_TOLERANCE, toneColorCopy, toneEditCopy,
  toneSaturation, toneHex, toneRgbFromHex, toneApplyRgba, toneRgbaSame,
} from './image-tone.js';

const PICK = (lang, zh, en, es) => ({ zh, en, es }[lang] || zh);

const T = {
  title: { zh: '城镇路线图', en: 'Town & Route Map', es: 'Mapa de rutas' },
  preview: { zh: '合成预览', en: 'Combined preview', es: 'Vista combinada' },
  play: { zh: '播放', en: 'Play', es: 'Reproducir' },
  pause: { zh: '暂停', en: 'Pause', es: 'Pausar' },
  resetAll: { zh: '全部恢复默认', en: 'Reset all', es: 'Restablecer todo' },
  layers: { zh: '图层', en: 'Layers', es: 'Capas' },
  layersNote: {
    zh: '（可替换原图偶数倍率的图片，最大不超过512分辨率；分辨率不对的图片会自动拉伸到就近的正确分辨率上）',
    en: ' (Use the original image or an even multiple, max 512 per side; wrong-size images are stretched to the nearest valid resolution.)',
    es: ' (Usa la imagen original o un múltiplo par, máximo 512 por lado; las imágenes de tamaño incorrecto se estiran a la resolución válida más cercana.)',
  },
  original: { zh: '原版', en: 'Original', es: 'Original' },
  edited: { zh: '已修改', en: 'Edited', es: 'Editado' },
  exportPng: { zh: '导出 PNG', en: 'Export PNG', es: 'Exportar PNG' },
  importPng: { zh: '导入 PNG', en: 'Import PNG', es: 'Importar PNG' },
  recolor: { zh: '直接改原图颜色', en: 'Recolor image', es: 'Cambiar color' },
  reset: { zh: '恢复默认', en: 'Reset', es: 'Restablecer' },
  toneTitle: { zh: '直接改原图颜色', en: 'Recolor image', es: 'Cambiar color' },
  toneLive: { zh: '实时预览', en: 'Live preview', es: 'Vista previa' },
  toneModeTitle: { zh: '调色模式', en: 'Tone mode', es: 'Modo de color' },
  toneModeHue: { zh: '色相', en: 'Hue', es: 'Tono' },
  toneModePick: { zh: '取色换色', en: 'Pick & replace', es: 'Tomar y cambiar' },
  toneHue: { zh: '色相', en: 'Hue', es: 'Tono' },
  toneHueInput: { zh: '色相角度', en: 'Hue angle', es: 'Ángulo de tono' },
  toneHueUp: { zh: '色相加 1 度', en: 'Increase hue by 1 degree', es: 'Aumentar el tono 1 grado' },
  toneHueDown: { zh: '色相减 1 度', en: 'Decrease hue by 1 degree', es: 'Reducir el tono 1 grado' },
  toneSource: { zh: '源色', en: 'Source', es: 'Color origen' },
  toneSourceEmpty: { zh: '点击左侧图片上的颜色', en: 'Click a colour on the image', es: 'Haz clic en un color de la imagen' },
  tonePickArm: { zh: '吸管取色', en: 'Eyedropper', es: 'Cuentagotas' },
  tonePickArmAgain: { zh: '再取一色', en: 'Pick another colour', es: 'Tomar otro color' },
  tonePickCancel: { zh: '取消取色', en: 'Stop picking', es: 'Dejar de tomar' },
  tonePickArmed: { zh: '点左侧图片取色。', en: 'Click the image on the left to sample a colour.', es: 'Haz clic en la imagen de la izquierda para tomar un color.' },
  tonePickIdle: { zh: '再取一色会把当前改色加入本次，或直接选目标色。', en: 'Pick another colour to add this one, or choose a target colour.', es: 'Toma otro color para añadir este, o elige el color destino.' },
  toneTarget: { zh: '目标色', en: 'Target', es: 'Color destino' },
  toneTargetHint: { zh: '点色块选择要换成什么颜色', en: 'Pick the colour to replace it with', es: 'Elige el color de reemplazo' },
  toneTolerance: { zh: '匹配容差', en: 'Match tolerance', es: 'Tolerancia' },
  toneToleranceInput: { zh: '匹配容差角度', en: 'Match tolerance in degrees', es: 'Tolerancia en grados' },
  toneToleranceUp: { zh: '容差加 1 度', en: 'Increase tolerance by 1 degree', es: 'Aumentar la tolerancia 1 grado' },
  toneToleranceDown: { zh: '容差减 1 度', en: 'Decrease tolerance by 1 degree', es: 'Reducir la tolerancia 1 grado' },
  toneToleranceRange: { zh: '亮度范围', en: 'Luma range', es: 'Rango de luminancia' },
  toneNeutralMatch: { zh: '灰色匹配', en: 'Grey match', es: 'Coincidencia de grises' },
  toneNeutralBand: { zh: '灰度带', en: 'Luma band', es: 'Banda de luminancia' },
  toneNeutralExact: { zh: '精确颜色', en: 'Exact colour', es: 'Color exacto' },
  toneNeutralBandHint: { zh: '匹配亮度相近的灰色，保留原来的明暗层次。', en: 'Match greys with nearby luminance and keep the original light/dark ramp.', es: 'Coincide con grises de luminancia cercana y conserva el degradado original.' },
  toneNeutralExactHint: { zh: '只改点中的这个颜色，不向邻近灰色扩散。', en: 'Change only the colour you clicked; no nearby spread.', es: 'Cambia solo el color en el que hiciste clic; sin expansión cercana.' },
  tonePreserve: { zh: '保留明暗', en: 'Keep shading', es: 'Conservar sombras' },
  toneEdits: { zh: '本次改色', en: 'Recolours in this pass', es: 'Cambios de color en este lote' },
  toneEditHint: { zh: '再取一色会自动加入这里。', en: 'Pick another colour and it is added here automatically.', es: 'Toma otro color y se añade aquí automáticamente.' },
  toneEditRemove: { zh: '移除这条改色', en: 'Remove this recolour', es: 'Quitar este cambio de color' },
  toneEditExact: { zh: '精确', en: 'Exact', es: 'Exacto' },
  tonePickInfo: { zh: '命中 {n} 个像素', en: '{n} pixels matched', es: '{n} píxeles coinciden' },
  tonePickNoMatch: { zh: '没有匹配到颜色，试试调高容差。', en: 'No colours matched. Try a wider tolerance.', es: 'Ningún color coincide. Prueba más tolerancia.' },
  tonePickBackground: { zh: '这里没有可改的实色，请点图片里的图案。', en: 'No image colour here; click a painted part of the image.', es: 'Aquí no hay color de la imagen; haz clic en una parte pintada.' },
  toneReset: { zh: '重置', en: 'Reset', es: 'Restablecer' },
  toneCancel: { zh: '取消', en: 'Cancel', es: 'Cancelar' },
  toneClose: { zh: '关闭', en: 'Close', es: 'Cerrar' },
  toneApply: { zh: '应用到图层', en: 'Apply to layer', es: 'Aplicar a la capa' },
  toneNoChange: { zh: '还没改颜色。', en: 'No colour changes yet.', es: 'Aún no hay cambios de color.' },
  toneApplied: { zh: '已改好这一层的原图颜色。', en: 'Layer colours updated.', es: 'Colores de la capa actualizados.' },
  show: { zh: '显示', en: 'Show', es: 'Mostrar' },
  hint: {
    zh: '预览默认把所有图层叠在一起，改完立刻更新。导出的是游戏原生 1:1 像素图，改好后按同一尺寸导回即可。',
    en: 'The preview stacks every layer and updates as soon as a layer changes. Exports are native 1:1 pixel PNGs; edit them and import them back at the same size.',
    es: 'La vista previa apila todas las capas y se actualiza al editar. Los PNG exportados son 1:1 nativos; edítalos y vuelve a importarlos al mismo tamaño.',
  },
  ringHint: {
    zh: '黑白的六帧圈会拼成一张横向长条，从左到右是第 1–6 帧，导入时按同一长条格式。',
    en: 'The Black/White six-frame ring is one horizontal strip, frames 1–6 from left to right; import uses the same strip format.',
    es: 'El anillo de seis fotogramas de Blanco/Negro es una tira horizontal, fotogramas 1–6 de izquierda a derecha; se importa con el mismo formato.',
  },
  stripHint: {
    zh: '六帧圈导出为一张 288×48 长条图（每帧 48×48，背景透明）。',
    en: 'The six-frame ring exports as one 288×48 strip (six 48×48 frames, transparent background).',
    es: 'El anillo de seis fotogramas se exporta como una tira de 288×48 (seis fotogramas de 48×48, fondo transparente).',
  },
  nodesHint: {
    zh: '节点导出为一张 112×16 长条图（7 种不同形状，每种 16×16，背景透明；地图上按各城镇的位置套用对应形状）。',
    en: 'Town nodes export as one 112×16 strip (seven different 16×16 shapes, transparent background); the map places the matching shape on each town.',
    es: 'Los nodos se exportan como una tira de 112×16 (siete formas distintas de 16×16, fondo transparente); el mapa coloca la forma correspondiente en cada ciudad.',
  },
  needRom: { zh: '请先打开对应游戏的原版 ROM，再修改城镇路线图。', en: 'Open a clean ROM of this game first, then edit its town map.', es: 'Abre primero un ROM limpio de este juego para editar su mapa.' },
  badSize: { zh: '图片尺寸不对：这一层需要 {w}×{h}，你导入的是 {gw}×{gh}。', en: 'Wrong image size: this layer needs {w}×{h}, but the file is {gw}×{gh}.', es: 'Tamaño incorrecto: esta capa necesita {w}×{h} y el archivo es {gw}×{gh}.' },
  badSizePointer: {
    zh: '图片尺寸不符合要求：只能用原图 {w}×{h} 本身，或原图的偶数倍（2×、4×、6×…），且宽高都不能超过 512。你导入的是 {gw}×{gh}。',
    en: 'Wrong image size: use the original {w}×{h}, or an even multiple of it (2×, 4×, 6×…) with neither side over 512. Yours is {gw}×{gh}.',
    es: 'Tamaño incorrecto: usa el original {w}×{h} o un múltiplo par (2×, 4×, 6×…) sin superar 512 por lado. El tuyo es {gw}×{gh}.',
  },
  readErr: { zh: '读取 PNG 失败，请确认文件是有效的图片。', en: 'Could not read the PNG. Please make sure it is a valid image.', es: 'No se pudo leer el PNG. Comprueba que sea una imagen válida.' },
  reduced: { zh: '这张图颜色超过 15 色，已自动合并到最接近的 15 色。', en: 'This image had more than 15 colours; it was reduced to the nearest 15.', es: 'La imagen tenía más de 15 colores; se redujo a los 15 más cercanos.' },
  resized: { zh: '图片分辨率 {gw}×{gh} 已自动拉伸到 {w}×{h}。', en: 'The {gw}×{gh} image was stretched to {w}×{h}.', es: 'La imagen {gw}×{gh} se estiró a {w}×{h}.' },
  resetDone: { zh: '已恢复这一层的原版画面。', en: 'This layer was restored to the original.', es: 'Esta capa se restauró al original.' },
  tooManyTiles: { zh: '这张图细节太多，瓦片数量超过游戏上限，请减少零碎杂点后再导入。', en: 'This image has too much detail and exceeds the game tile limit. Reduce noisy pixels and try again.', es: 'La imagen tiene demasiado detalle y supera el límite de teselas del juego. Reduce el ruido e inténtalo de nuevo.' },
  pngName: { zh: '城镇路线图', en: 'townmap', es: 'mapa_rutas' },
  layer: {
    base: { zh: '底层地图', en: 'Base map', es: 'Mapa base' },
    road: { zh: '路线层', en: 'Routes', es: 'Rutas' },
    pointer: { zh: '指针', en: 'Cursor', es: 'Cursal' },
    ring: { zh: '六帧圈圈动画', en: 'Six-frame ring', es: 'Anillo de 6 fotogramas' },
    route: { zh: '路线层', en: 'Route layer', es: 'Capa de rutas' },
    nodes: { zh: '城镇节点（7种图形）', en: 'Town nodes (7 shapes)', es: 'Nodos (7 formas)' },
    full: { zh: '城都总图', en: 'Johto full map', es: 'Mapa completo de Johto' },
  },
};
const tt = (lang, key) => PICK(lang, T[key].zh, T[key].en, T[key].es);
const layerLabel = (lang, id) => {
  const v = T.layer[id] || { zh: id, en: id, es: id };
  return PICK(lang, v.zh, v.en, v.es);
};
const fmt = (lang, key, vals = {}) => tt(lang, key).replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');
const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function makeCanvas(rgba, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const im = ctx.createImageData(w, h);
  im.data.set(rgba);
  ctx.putImageData(im, 0, 0);
  return cv;
}

function resizeRgbaImage(img, w, h) {
  const src = makeCanvas(img.data, img.width, img.height);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  const out = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: out.data };
}

function readFileRgba(file) {
  return new Promise(async (resolve, reject) => {
    try {
      let bmp;
      if (typeof createImageBitmap === 'function') {
        bmp = await createImageBitmap(file);
      } else {
        const url = URL.createObjectURL(file);
        try {
          bmp = await new Promise((res, rej) => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = () => rej(new Error('image'));
            img.src = url;
          });
        } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
      }
      const w = bmp.width, h = bmp.height;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0);
      if (bmp.close) bmp.close();
      const data = ctx.getImageData(0, 0, w, h);
      resolve({ width: w, height: h, data: data.data });
    } catch (e) { reject(e); }
  });
}

export function mountTownMap(host, opts) {
  const { state, getLang, toast, saveBytes, onChange } = opts;
  if (typeof host._tmStop === 'function') { try { host._tmStop(); } catch {} }
  let cur = state;
  if (!cur) {
    host.innerHTML = `<div class="tm-root"><section class="panel tm-empty"><p class="muted">${tt(getLang(), 'needRom')}</p></section></div>`;
    host._tmStop = () => {};
    return;
  }
  const lang = () => getLang();
  const visible = new Map(cur.layers.map((l) => [l.id, true]));
  const layerCanvases = new Map(); // layer.id -> { rgba, canvas }
  const thumbs = new Map();
  let nodeOverlayState = null, nodeOverlayCanvas = null;
  let playing = true, frame = 0, lastStep = 0, raf = 0;

  host.innerHTML = `<div class="tm-root" data-tm-family="${cur.family}">
    <div class="tm-main">
      <section class="panel tm-preview-panel">
        <div class="tm-bar">
          <h3>${tt(lang(), 'preview')}</h3>
          <div class="tm-bar-actions">
            ${cur.family === 'bw' ? `<button type="button" class="ghost small" id="tmPlay">${tt(lang(), 'pause')}</button>` : ''}
            <button type="button" class="ghost small" id="tmResetAll">${tt(lang(), 'resetAll')}</button>
          </div>
        </div>
        <div class="tm-stage"><div class="tm-preview-wrap"><canvas id="tmPreview" class="tm-preview-canvas" width="${cur.width}" height="${cur.height}"></canvas><canvas id="tmPointerOverlay" class="tm-pointer-overlay" aria-hidden="true"></canvas></div></div>
      </section>
      <section class="tm-layers-col">
        <h3>${tt(lang(), 'layers')}<small class="tm-layers-note">${tt(lang(), 'layersNote')}</small></h3>
        <div class="tm-layer-list">
          ${cur.layers.map((l) => `<div class="tm-layer card" data-tm-layer="${l.id}">
            <div class="tm-layer-head">
              <label class="tm-show"><input type="checkbox" data-tm-vis="${l.id}" checked> <span>${tt(lang(), 'show')}</span></label>
              <div class="tm-layer-title"><b>${layerLabel(lang(), l.id)}</b><small data-tm-size="${l.id}">${l.sizeLabel || `${l.width}×${l.height}`}</small></div>
              <span class="tm-badge" data-tm-badge="${l.id}">${tt(lang(), 'original')}</span>
            </div>
            <div class="tm-layer-body">
              <canvas class="tm-thumb" data-tm-thumb="${l.id}" aria-label="${layerLabel(lang(), l.id)}"></canvas>
              <div class="tm-layer-actions">
                <button type="button" class="ghost small" data-tm-export="${l.id}">${tt(lang(), 'exportPng')}</button>
                <button type="button" class="secondary small" data-tm-import="${l.id}">${tt(lang(), 'importPng')}</button>
                <button type="button" class="secondary small" data-tm-recolor="${l.id}">${tt(lang(), 'recolor')}</button>
                <button type="button" class="ghost small" data-tm-reset="${l.id}">${tt(lang(), 'reset')}</button>
              </div>
            </div>
          </div>`).join('')}
        </div>
      </section>
    </div>
  </div>`;

  const root = host.querySelector('.tm-root');
  const preview = host.querySelector('#tmPreview');
  const ptrOverlay = host.querySelector('#tmPointerOverlay');
  let ptrOverlayCanvas = null;
  const ctx = preview.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const layerById = (id) => cur.layers.find((l) => l.id === id);
  const canvasFor = (layer) => {
    const cached = layerCanvases.get(layer.id);
    if (cached && cached.rgba === layer.rgba) return cached.canvas;
    const canvas = makeCanvas(layer.rgba, layer.width, layer.height);
    layerCanvases.set(layer.id, { rgba: layer.rgba, canvas });
    return canvas;
  };

  function drawThumb(layer) {
    const cv = root.querySelector(`[data-tm-thumb="${layer.id}"]`);
    if (!cv) return;
    const maxW = Math.min(120, layer.width), maxH = layer.width > 120 ? 96 : layer.height;
    const scale = Math.min(maxW / layer.width, maxH / layer.height);
    cv.width = Math.max(1, Math.round(layer.width * scale));
    cv.height = Math.max(1, Math.round(layer.height * scale));
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, cv.width, cv.height);
    c.drawImage(canvasFor(layer), 0, 0, cv.width, cv.height);
  }

  const drawFitted = (layer, dx, dy, dw, dh) => {
    ctx.drawImage(canvasFor(layer), 0, 0, layer.width, layer.height, dx, dy, dw, dh);
  };
  function drawPointerOverlay() {
    if (!ptrOverlay) return;
    const ptr = cur.family === 'bw' && visible.get('pointer') !== false ? layerById('pointer') : null;
    if (!ptr) { ptrOverlay.style.display = 'none'; return; }
    const ax = Math.round(cur.width * 0.5), ay = Math.round(cur.height * 0.42);
    ptrOverlay.style.display = 'block';
    ptrOverlay.style.left = `${(ax / cur.width) * 100}%`;
    ptrOverlay.style.top = `${((ay - 16) / cur.height) * 100}%`;
    ptrOverlay.style.width = `${(16 / cur.width) * 100}%`;
    ptrOverlay.style.height = `${(16 / cur.height) * 100}%`;
    // Keep the full source pixel canvas; only its CSS display box is shrunk
    // into the 16x16 reference frame (browser downscales 64x64 with detail).
    ptrOverlay.style.imageRendering = (ptr.width === 16 && ptr.height === 16) ? 'pixelated' : 'auto';
    if (ptrOverlay.width !== ptr.width || ptrOverlay.height !== ptr.height || ptrOverlayCanvas !== ptr.rgba) {
      ptrOverlay.width = ptr.width;
      ptrOverlay.height = ptr.height;
      const c = ptrOverlay.getContext('2d');
      c.clearRect(0, 0, ptr.width, ptr.height);
      c.drawImage(canvasFor(ptr), 0, 0);
      ptrOverlayCanvas = ptr.rgba;
    }
  }
  function drawPreview() {
    if (!preview.isConnected) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cur.width, cur.height);
    // checkerboard backing so transparency is visible
    ctx.fillStyle = '#1c2230';
    ctx.fillRect(0, 0, cur.width, cur.height);
    const show = (id) => visible.get(id) !== false;
    if (cur.family === 'bw') {
      if (show('base')) drawFitted(layerById('base'), 0, 0, 256, 256);
      if (show('road')) drawFitted(layerById('road'), 0, 0, 256, 256);
      const ax = Math.round(cur.width * 0.5), ay = Math.round(cur.height * 0.42);
      if (show('ring')) {
        const ring = layerById('ring');
        const fi = frame % 6;
        const fw = ring.width / 6, fh = ring.height;
        ctx.drawImage(canvasFor(ring), fi * fw, 0, fw, fh, ax - 24, ay - 24, 48, 48);
      }
    } else if (cur.family === 'platinum') {
      if (show('base')) drawFitted(layerById('base'), 0, 0, 256, 192);
      if (show('route')) drawFitted(layerById('route'), 0, 0, 256, 192);
      if (show('nodes') && cur.nodeOverlay) {
        if (nodeOverlayState !== cur) {
          nodeOverlayCanvas = makeCanvas(cur.nodeOverlay, 256, 192);
          nodeOverlayState = cur;
        }
        ctx.drawImage(nodeOverlayCanvas, 0, 0, 256, 192);
      }
    } else {
      if (show('full')) drawFitted(layerById('full'), 0, 0, cur.width, cur.height);
    }
    drawPointerOverlay();
  }

  function sync() {
    for (const layer of cur.layers) {
      const badge = root.querySelector(`[data-tm-badge="${layer.id}"]`);
      if (badge) {
        badge.textContent = layer.edited ? tt(lang(), 'edited') : tt(lang(), 'original');
        badge.classList.toggle('edited', !!layer.edited);
      }
      const reset = root.querySelector(`[data-tm-reset="${layer.id}"]`);
      if (reset) reset.disabled = !layer.edited;
      const size = root.querySelector(`[data-tm-size="${layer.id}"]`);
      if (size) size.textContent = layer.sizeLabel || `${layer.width}×${layer.height}`;
      drawThumb(layer);
    }
    const all = root.querySelector('#tmResetAll');
    if (all) all.disabled = !cur.layers.some((l) => l.edited);
    drawPreview();
  }

  function showError(e) {
    const code = e?.code || '';
    if (code === 'TOWN_BAD_SIZE') return fmt(lang(), 'badSizePointer', { w: e.width, h: e.height, gw: e.gotW, gh: e.gotH });
    if (code === 'TOWN_TOO_MANY_TILES') return tt(lang(), 'tooManyTiles');
    if (code === 'TOWN_BAD_PALETTE' || code === 'TOWN_BAD_TILE' || code === 'TOWN_BAD_MAP' || code === 'TOWN_BAD_SPRITE') return tt(lang(), 'readErr');
    return tt(lang(), 'readErr');
  }

  async function importLayer(id) {
    const layer = layerById(id);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,.png';
    input.style.display = 'none';
    document.body.append(input);
    input.onchange = async () => {
      const file = input.files && input.files[0];
      input.remove();
      if (!file) return;
      try {
        const img = await readFileRgba(file);
        const nw = layer.baseWidth ?? layer.width, nh = layer.baseHeight ?? layer.height;
        const fit = townMapFitSize(nw, nh, img.width, img.height);
        const source = fit.resized ? resizeRgbaImage(img, fit.width, fit.height) : img;
        let next;
        try { next = editTownMapLayer(cur, id, source); }
        catch (e) { toast(showError(e), 'bad'); return; }
        cur = next;
        const changed = layerById(id);
        if (fit.resized) toast(fmt(lang(), 'resized', { gw: img.width, gh: img.height, w: fit.width, h: fit.height }), 'warn');
        else if (changed?.reduced) toast(tt(lang(), 'reduced'), 'warn');
        else toast(tt(lang(), 'edited'), 'ok');
        layerCanvases.delete(id);
        sync();
        onChange?.(cur);
      } catch (e) {
        toast(tt(lang(), 'readErr'), 'bad');
      }
    };
    input.click();
  }

  async function exportLayer(id) {
    const layer = layerById(id);
    if (!layer || !saveBytes) return;
    const cv = makeCanvas(layer.rgba, layer.width, layer.height);
    const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
    if (!blob) { toast(tt(lang(), 'readErr'), 'bad'); return; }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const name = `${cur.family}_${layer.id}_${layer.width}x${layer.height}.png`;
    await saveBytes(name, bytes, 'png');
  }

  /* ---------- direct recolour of one layer's image ---------- */
  const toneModal = {
    el: null, layerId: null, width: 0, height: 0,
    orig: null, shown: null, imageData: null, ctx: null,
    mode: 'hue', hue: 0, edits: [], source: null,
    target: { ...TONE_DEFAULT_TARGET }, tolerance: TONE_DEFAULT_TOLERANCE,
    preserve: true, neutralMode: 'band', pickArmed: false,
    lastMatch: null, raf: 0, dirty: false, resize: null, keyHandler: null,
  };
  const mq = (sel) => toneModal.el?.querySelector(sel);

  function toneFormatSigned(n) { return `${n > 0 ? '+' : ''}${n}`; }
  function toneParseSigned(raw) {
    const s = String(raw ?? '').trim().replace(/°/g, '').replace(/\s+/g, '');
    if (!/^[+-]?\d{1,3}$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  function toneParseTolerance(raw) {
    const s = String(raw ?? '').trim().replace(/%/g, '').replace(/\s+/g, '');
    if (!/^\d{1,3}$/.test(s)) return null;
    return Number(s);
  }

  function tonePendingEdit() {
    const m = toneModal;
    if (!m.source) return null;
    const neutral = toneSaturation(m.source.r, m.source.g, m.source.b) < 0.06;
    return {
      source: toneColorCopy(m.source),
      target: toneColorCopy(m.target) || { ...TONE_DEFAULT_TARGET },
      tolerance: m.tolerance,
      preserve: m.preserve,
      mode: neutral ? (m.neutralMode === 'exact' ? 'exact' : 'neutral') : 'hue',
    };
  }
  function toneOps() {
    const m = toneModal;
    const ops = m.edits.map(toneEditCopy).filter(Boolean);
    const cur = tonePendingEdit();
    if (cur) ops.push(cur);
    return ops;
  }
  function toneCommitPending() {
    const cur = tonePendingEdit();
    if (!cur) return false;
    toneModal.edits.push(cur);
    toneModal.source = null;
    toneModal.lastMatch = null;
    return true;
  }

  function toneRenderPreview() {
    const m = toneModal;
    if (!m.el || !m.orig || !m.ctx) return;
    m.dirty = false;
    const pick = m.mode === 'pick';
    const ops = pick ? toneOps() : [];
    const res = pick
      ? toneApplyRgba(m.orig, { mode: 'pick', ops })
      : toneApplyRgba(m.orig, { mode: 'hue', hue: m.hue });
    m.shown = res.rgba;
    m.lastMatch = pick && m.source ? res.matched : null;
    m.imageData.data.set(m.shown);
    m.ctx.putImageData(m.imageData, 0, 0);
    toneUpdatePickInfo();
  }
  function toneSchedulePreview() {
    const m = toneModal;
    if (!m.el) return;
    m.dirty = true;
    if (m.raf) return;
    m.raf = requestAnimationFrame(() => {
      m.raf = 0;
      if (toneModal.el) toneRenderPreview();
    });
  }
  function toneUpdatePickInfo() {
    const m = toneModal;
    const el = mq('[data-tm-tone="pick-info"]');
    if (!el) return;
    if (m.mode !== 'pick' || !m.source || m.lastMatch === null) el.textContent = '';
    else if (m.lastMatch > 0) el.textContent = fmt(lang(), 'tonePickInfo', { n: m.lastMatch });
    else el.textContent = tt(lang(), 'tonePickNoMatch');
  }
  function toneRenderEdits() {
    const m = toneModal;
    const box = mq('[data-tm-tone="edits"]');
    const items = mq('[data-tm-tone="edit-items"]');
    const count = mq('[data-tm-tone="edit-count"]');
    if (!box || !items) return;
    if (m.mode !== 'pick' || !m.edits.length) {
      box.hidden = true;
      items.replaceChildren();
      if (count) count.textContent = '';
      return;
    }
    box.hidden = false;
    if (count) count.textContent = String(m.edits.length);
    items.replaceChildren();
    m.edits.forEach((edit, index) => {
      const item = document.createElement('div');
      item.className = 'tone-edit-item';
      const src = document.createElement('span');
      src.className = 'tone-edit-swatch';
      src.style.background = toneHex(edit.source);
      const arrow = document.createElement('span');
      arrow.className = 'tone-edit-arrow';
      arrow.textContent = '→';
      const dst = document.createElement('span');
      dst.className = 'tone-edit-swatch';
      dst.style.background = toneHex(edit.target);
      const meta = document.createElement('span');
      meta.className = 'tone-edit-meta';
      meta.textContent = edit.mode === 'exact'
        ? tt(lang(), 'toneEditExact')
        : `${edit.tolerance}${edit.mode === 'neutral' ? '%' : '°'}`;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'tone-edit-del';
      del.textContent = '×';
      del.setAttribute('aria-label', tt(lang(), 'toneEditRemove'));
      del.onclick = () => {
        m.edits.splice(index, 1);
        m.lastMatch = null;
        toneUpdateUI();
        toneRenderPreview();
      };
      item.append(src, arrow, dst, meta, del);
      items.append(item);
    });
  }
  function toneUpdateUI() {
    const m = toneModal;
    if (!m.el) return;
    const pick = m.mode === 'pick';
    const q = mq;
    q('[data-tm-tone="mode-hue"]').classList.toggle('on', !pick);
    q('[data-tm-tone="mode-pick"]').classList.toggle('on', pick);
    q('[data-tm-tone="mode-hue"]').setAttribute('aria-pressed', String(!pick));
    q('[data-tm-tone="mode-pick"]').setAttribute('aria-pressed', String(pick));
    q('[data-tm-tone="hue-panel"]').hidden = pick;
    q('[data-tm-tone="pick-panel"]').hidden = !pick;
    q('[data-tm-tone="canvas"]').classList.toggle('tone-pick-cursor', pick && m.pickArmed);

    q('[data-tm-tone="hue"]').value = String(m.hue);
    q('[data-tm-tone="hue-num"]').value = toneFormatSigned(m.hue);
    q('[data-tm-tone="hue-up"]').disabled = m.hue >= 180;
    q('[data-tm-tone="hue-down"]').disabled = m.hue <= -180;

    q('[data-tm-tone="target"]').value = toneHex(m.target).toLowerCase();
    q('[data-tm-tone="target-hex"]').textContent = toneHex(m.target);
    q('[data-tm-tone="tolerance"]').value = String(m.tolerance);
    q('[data-tm-tone="tolerance-num"]').value = String(m.tolerance);
    q('[data-tm-tone="tolerance-up"]').disabled = m.tolerance >= 60;
    q('[data-tm-tone="tolerance-down"]').disabled = m.tolerance <= 0;
    q('[data-tm-tone="preserve"]').checked = m.preserve;

    const neutral = !!m.source && toneSaturation(m.source.r, m.source.g, m.source.b) < 0.06;
    q('[data-tm-tone="neutral-box"]').hidden = !(pick && neutral);
    q('[data-tm-tone="neutral-band"]').classList.toggle('on', m.neutralMode !== 'exact');
    q('[data-tm-tone="neutral-exact"]').classList.toggle('on', m.neutralMode === 'exact');
    q('[data-tm-tone="neutral-band"]').setAttribute('aria-pressed', String(m.neutralMode !== 'exact'));
    q('[data-tm-tone="neutral-exact"]').setAttribute('aria-pressed', String(m.neutralMode === 'exact'));
    q('[data-tm-tone="neutral-hint"]').textContent = tt(lang(), m.neutralMode === 'exact' ? 'toneNeutralExactHint' : 'toneNeutralBandHint');
    q('[data-tm-tone="tolerance-box"]').hidden = !!(pick && neutral && m.neutralMode === 'exact');
    q('[data-tm-tone="tolerance-unit"]').textContent = neutral ? '%' : '°';
    q('[data-tm-tone="tolerance-label"]').textContent = tt(lang(), neutral ? 'toneToleranceRange' : 'toneTolerance');
    q('[data-tm-tone="scale-min"]').textContent = neutral ? '0%' : '0°';
    q('[data-tm-tone="scale-mid"]').textContent = neutral ? '30%' : '30°';
    q('[data-tm-tone="scale-max"]').textContent = neutral ? '60%' : '60°';
    q('[data-tm-tone="tolerance"]').setAttribute('aria-label', tt(lang(), neutral ? 'toneToleranceRange' : 'toneTolerance'));
    q('[data-tm-tone="tolerance-num"]').setAttribute('aria-label', tt(lang(), neutral ? 'toneToleranceRange' : 'toneToleranceInput'));

    const arm = q('[data-tm-tone="arm"]');
    arm.textContent = m.pickArmed ? tt(lang(), 'tonePickCancel') : (m.source ? tt(lang(), 'tonePickArmAgain') : tt(lang(), 'tonePickArm'));
    arm.setAttribute('aria-pressed', String(m.pickArmed));
    q('[data-tm-tone="pick-hint"]').textContent = m.pickArmed
      ? tt(lang(), 'tonePickArmed')
      : (m.source ? tt(lang(), 'tonePickIdle') : '');

    const swatch = q('[data-tm-tone="source-swatch"]');
    const sourceHex = q('[data-tm-tone="source-hex"]');
    if (m.source) {
      swatch.classList.remove('is-empty');
      swatch.style.background = toneHex(m.source);
      sourceHex.textContent = toneHex(m.source);
    } else {
      swatch.classList.add('is-empty');
      swatch.style.background = '';
      sourceHex.textContent = tt(lang(), 'toneSourceEmpty');
    }
    toneUpdatePickInfo();
    toneRenderEdits();
  }
  function toneFitCanvas() {
    const m = toneModal;
    const stage = mq('[data-tm-tone="stage"]');
    const cv = mq('[data-tm-tone="canvas"]');
    if (!stage || !cv || !m.width || !m.height) return;
    const availW = Math.max(32, stage.clientWidth - 28);
    const availH = Math.max(32, stage.clientHeight - 28);
    const scale = Math.max(0.25, Math.min(availW / m.width, availH / m.height, 24));
    cv.style.width = `${Math.max(1, Math.round(m.width * scale))}px`;
    cv.style.height = `${Math.max(1, Math.round(m.height * scale))}px`;
  }
  function toneSetHue(value, source = 'range') {
    const m = toneModal;
    if (!m.el) return;
    const next = Math.max(-180, Math.min(180, Math.round(Number(value) || 0)));
    m.hue = next;
    mq('[data-tm-tone="hue"]').value = String(next);
    if (source !== 'num') mq('[data-tm-tone="hue-num"]').value = toneFormatSigned(next);
    mq('[data-tm-tone="hue-up"]').disabled = next >= 180;
    mq('[data-tm-tone="hue-down"]').disabled = next <= -180;
    toneSchedulePreview();
  }
  function toneNormalizeHueInput() {
    const m = toneModal;
    if (!m.el) return;
    const parsed = toneParseSigned(mq('[data-tm-tone="hue-num"]').value);
    if (parsed === null) mq('[data-tm-tone="hue-num"]').value = toneFormatSigned(m.hue);
    else toneSetHue(parsed, 'normalize');
  }
  function toneSetTolerance(value, source = 'range') {
    const m = toneModal;
    if (!m.el) return;
    const next = Math.max(0, Math.min(60, Math.round(Number(value) || 0)));
    m.tolerance = next;
    mq('[data-tm-tone="tolerance"]').value = String(next);
    if (source !== 'num') mq('[data-tm-tone="tolerance-num"]').value = String(next);
    mq('[data-tm-tone="tolerance-up"]').disabled = next >= 60;
    mq('[data-tm-tone="tolerance-down"]').disabled = next <= 0;
    m.lastMatch = null;
    toneSchedulePreview();
  }
  function toneNormalizeToleranceInput() {
    const m = toneModal;
    if (!m.el) return;
    const parsed = toneParseTolerance(mq('[data-tm-tone="tolerance-num"]').value);
    if (parsed === null) mq('[data-tm-tone="tolerance-num"]').value = String(m.tolerance);
    else toneSetTolerance(parsed, 'normalize');
  }
  function toneSetMode(mode) {
    const m = toneModal;
    if (!m.el) return;
    m.mode = mode === 'pick' ? 'pick' : 'hue';
    m.pickArmed = m.mode === 'pick' && !m.source;
    m.lastMatch = null;
    toneUpdateUI();
    toneSchedulePreview();
  }
  function toneArmPick() {
    const m = toneModal;
    if (!m.el) return;
    if (m.pickArmed) m.pickArmed = false;
    else {
      if (m.source) toneCommitPending();
      m.pickArmed = true;
    }
    toneUpdateUI();
    toneRenderPreview();
  }
  function tonePickColorAt(clientX, clientY) {
    const m = toneModal;
    const cv = mq('[data-tm-tone="canvas"]');
    if (!m.el || !cv || !m.shown) return;
    const rect = cv.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(m.width - 1, Math.floor((clientX - rect.left) * m.width / rect.width)));
    const y = Math.max(0, Math.min(m.height - 1, Math.floor((clientY - rect.top) * m.height / rect.height)));
    if (m.dirty) toneRenderPreview();
    const at = (y * m.width + x) * 4;
    if (m.shown[at + 3] < 8) {
      toast(tt(lang(), 'tonePickBackground'), 'warn');
      return;
    }
    if (m.source) toneCommitPending();
    m.source = { r: m.shown[at], g: m.shown[at + 1], b: m.shown[at + 2] };
    m.pickArmed = false;
    m.lastMatch = null;
    toneUpdateUI();
    toneRenderPreview();
  }
  function toneResetValues() {
    const m = toneModal;
    if (!m.el) return;
    m.hue = 0;
    m.edits = [];
    m.source = null;
    m.target = { ...TONE_DEFAULT_TARGET };
    m.tolerance = TONE_DEFAULT_TOLERANCE;
    m.preserve = true;
    m.neutralMode = 'band';
    m.pickArmed = m.mode === 'pick';
    m.lastMatch = null;
    toneUpdateUI();
    toneSchedulePreview();
  }
  function toneClose() {
    const m = toneModal;
    if (m.raf) { cancelAnimationFrame(m.raf); m.raf = 0; }
    if (m.resize) { window.removeEventListener('resize', m.resize); m.resize = null; }
    if (m.keyHandler) { document.removeEventListener('keydown', m.keyHandler, true); m.keyHandler = null; }
    if (m.el) m.el.remove();
    Object.assign(m, {
      el: null, layerId: null, width: 0, height: 0, orig: null, shown: null,
      imageData: null, ctx: null, dirty: false, pickArmed: false, lastMatch: null,
    });
  }

  async function toneApply() {
    const m = toneModal;
    if (!m.el || !m.layerId) return;
    const pick = m.mode === 'pick';
    const ops = pick ? toneOps() : [];
    if (pick ? ops.length === 0 : Math.round(m.hue) === 0) {
      toast(tt(lang(), 'toneNoChange'), 'warn');
      return;
    }
    const res = toneApplyRgba(m.orig, pick ? { mode: 'pick', ops } : { mode: 'hue', hue: m.hue });
    if (toneRgbaSame(res.rgba, m.orig)) {
      toast(tt(lang(), 'toneNoChange'), 'warn');
      return;
    }
    let next;
    try {
      next = editTownMapLayer(cur, m.layerId, { width: m.width, height: m.height, data: res.rgba });
    } catch (e) {
      toast(showError(e), 'bad');
      return;
    }
    const id = m.layerId;
    cur = next;
    layerCanvases.delete(id);
    const changed = layerById(id);
    const reduced = !!changed?.reduced;
    toneClose();
    sync();
    onChange?.(cur);
    toast(tt(lang(), reduced ? 'reduced' : 'toneApplied'), reduced ? 'warn' : 'ok');
  }

  function toneOpen(layerId) {
    const layer = layerById(layerId);
    if (!layer) return;
    toneClose();
    const m = toneModal;
    m.layerId = layerId;
    m.width = layer.width;
    m.height = layer.height;
    m.orig = new Uint8ClampedArray(layer.rgba);
    m.shown = new Uint8ClampedArray(m.orig);
    m.mode = 'hue';
    m.hue = 0;
    m.edits = [];
    m.source = null;
    m.target = { ...TONE_DEFAULT_TARGET };
    m.tolerance = TONE_DEFAULT_TOLERANCE;
    m.preserve = true;
    m.neutralMode = 'band';
    m.pickArmed = false;
    m.lastMatch = null;
    m.dirty = false;
    const tr = (key) => escHtml(tt(lang(), key));
    const layerText = escHtml(layerLabel(lang(), layerId));
    const el = document.createElement('div');
    el.className = 'modal tm-tone-modal';
    el.innerHTML = `<div class="modal-card tone-card" role="dialog" aria-modal="true" aria-labelledby="tmToneTitle">
      <div class="viewer-head">
        <div class="tone-heading"><h3 id="tmToneTitle">${tr('toneTitle')} · ${layerText}</h3><span class="fine" data-tm-tone="sub">${tr('toneLive')} · ${layer.width}×${layer.height}</span></div>
        <button class="icon-btn" data-tm-tone="close" type="button" aria-label="${tr('toneClose')}">✕</button>
      </div>
      <div class="tone-body">
        <div class="tone-stage tm-tone-stage" data-tm-tone="stage"><canvas data-tm-tone="canvas"></canvas><span class="tone-live">${tr('toneLive')}</span></div>
        <aside class="tone-side">
          <div class="tone-modebar" role="group" aria-label="${tr('toneModeTitle')}">
            <button class="tone-mode on" data-tm-tone="mode-hue" type="button" aria-pressed="true"><span>${tr('toneModeHue')}</span></button>
            <button class="tone-mode" data-tm-tone="mode-pick" type="button" aria-pressed="false"><span>${tr('toneModePick')}</span></button>
          </div>
          <div class="tone-panel" data-tm-tone="hue-panel">
            <div class="tone-hue-label"><span>${tr('toneHue')}</span><span class="tone-hue-value"><input class="tone-hue-num" data-tm-tone="hue-num" type="text" inputmode="numeric" maxlength="4" autocomplete="off" spellcheck="false" aria-label="${tr('toneHueInput')}" value="0"><span class="tone-hue-deg" aria-hidden="true">°</span><span class="tone-hue-steps"><button class="tone-step" data-tm-tone="hue-up" type="button" aria-label="${tr('toneHueUp')}">▲</button><button class="tone-step" data-tm-tone="hue-down" type="button" aria-label="${tr('toneHueDown')}">▼</button></span></span></div>
            <input data-tm-tone="hue" type="range" min="-180" max="180" step="1" value="0" aria-label="${tr('toneHue')}">
            <div class="tone-scales"><span>-180°</span><span>0</span><span>+180°</span></div>
          </div>
          <div class="tone-pick-panel" data-tm-tone="pick-panel" hidden>
            <div class="tone-pick-head"><span>${tr('toneSource')}</span><button class="ghost small" data-tm-tone="arm" type="button">${tr('tonePickArm')}</button></div>
            <div class="tone-source-row"><span class="tone-swatch is-empty" data-tm-tone="source-swatch" aria-hidden="true"></span><span class="fine" data-tm-tone="source-hex">${tr('toneSourceEmpty')}</span></div>
            <p class="fine tone-pick-hint" data-tm-tone="pick-hint"></p>
            <div class="tone-neutral-box" data-tm-tone="neutral-box" hidden>
              <div class="tone-neutral-title">${tr('toneNeutralMatch')}</div>
              <div class="tone-modebar">
                <button class="tone-mode on" data-tm-tone="neutral-band" type="button" aria-pressed="true">${tr('toneNeutralBand')}</button>
                <button class="tone-mode" data-tm-tone="neutral-exact" type="button" aria-pressed="false">${tr('toneNeutralExact')}</button>
              </div>
              <p class="fine" data-tm-tone="neutral-hint"></p>
            </div>
            <div class="tone-pick-head"><span>${tr('toneTarget')}</span><span class="tone-target-hex" data-tm-tone="target-hex">#FF66CC</span></div>
            <div class="tone-target-row"><input class="tone-color-input" data-tm-tone="target" type="color" value="#ff66cc"><span class="fine">${tr('toneTargetHint')}</span></div>
            <div class="tone-tolerance-box" data-tm-tone="tolerance-box">
              <div class="tone-hue-label"><span data-tm-tone="tolerance-label">${tr('toneTolerance')}</span><span class="tone-hue-value"><input class="tone-hue-num" data-tm-tone="tolerance-num" type="text" inputmode="numeric" maxlength="3" autocomplete="off" spellcheck="false" aria-label="${tr('toneToleranceInput')}" value="20"><span class="tone-hue-deg" data-tm-tone="tolerance-unit" aria-hidden="true">°</span><span class="tone-hue-steps"><button class="tone-step" data-tm-tone="tolerance-up" type="button" aria-label="${tr('toneToleranceUp')}">▲</button><button class="tone-step" data-tm-tone="tolerance-down" type="button" aria-label="${tr('toneToleranceDown')}">▼</button></span></span></div>
              <input data-tm-tone="tolerance" type="range" min="0" max="60" step="1" value="20" aria-label="${tr('toneTolerance')}">
              <div class="tone-scales"><span data-tm-tone="scale-min">0°</span><span data-tm-tone="scale-mid">30°</span><span data-tm-tone="scale-max">60°</span></div>
            </div>
            <label class="tone-check"><input data-tm-tone="preserve" type="checkbox" checked><span>${tr('tonePreserve')}</span></label>
            <p class="fine tone-pick-info" data-tm-tone="pick-info"></p>
            <div class="tone-edits" data-tm-tone="edits" hidden>
              <div class="tone-edit-head"><span>${tr('toneEdits')}</span><span data-tm-tone="edit-count"></span></div>
              <p class="fine tone-edit-hint">${tr('toneEditHint')}</p>
              <div class="tone-edit-items" data-tm-tone="edit-items"></div>
            </div>
          </div>
          <div class="tone-actions">
            <button class="ghost small" data-tm-tone="reset" type="button">${tr('toneReset')}</button>
            <button class="ghost small" data-tm-tone="cancel" type="button">${tr('toneCancel')}</button>
            <button class="primary" data-tm-tone="apply" type="button">${tr('toneApply')}</button>
          </div>
        </aside>
      </div>
    </div>`;
    m.el = el;
    document.body.append(el);
    const cv = el.querySelector('[data-tm-tone="canvas"]');
    cv.width = m.width;
    cv.height = m.height;
    m.ctx = cv.getContext('2d');
    m.imageData = m.ctx.createImageData(m.width, m.height);
    toneFitCanvas();
    m.resize = () => { if (toneModal.el) toneFitCanvas(); };
    window.addEventListener('resize', m.resize);
    m.keyHandler = (e) => { if (e.key === 'Escape' && toneModal.el) { e.preventDefault(); toneClose(); } };
    document.addEventListener('keydown', m.keyHandler, true);

    el.addEventListener('click', (e) => { if (e.target === el) toneClose(); });
    el.querySelector('[data-tm-tone="close"]').onclick = toneClose;
    el.querySelector('[data-tm-tone="cancel"]').onclick = toneClose;
    el.querySelector('[data-tm-tone="reset"]').onclick = toneResetValues;
    el.querySelector('[data-tm-tone="apply"]').onclick = () => { void toneApply(); };
    el.querySelector('[data-tm-tone="mode-hue"]').onclick = () => toneSetMode('hue');
    el.querySelector('[data-tm-tone="mode-pick"]').onclick = () => toneSetMode('pick');
    el.querySelector('[data-tm-tone="arm"]').onclick = toneArmPick;
    el.querySelector('[data-tm-tone="neutral-band"]').onclick = () => {
      toneModal.neutralMode = 'band';
      toneModal.lastMatch = null;
      toneUpdateUI();
      toneRenderPreview();
    };
    el.querySelector('[data-tm-tone="neutral-exact"]').onclick = () => {
      toneModal.neutralMode = 'exact';
      toneModal.lastMatch = null;
      toneUpdateUI();
      toneRenderPreview();
    };
    const hueRange = el.querySelector('[data-tm-tone="hue"]');
    hueRange.oninput = () => toneSetHue(Number(hueRange.value), 'range');
    const hueNum = el.querySelector('[data-tm-tone="hue-num"]');
    hueNum.oninput = () => {
      const parsed = toneParseSigned(hueNum.value);
      if (parsed !== null) toneSetHue(parsed, 'num');
    };
    hueNum.onchange = toneNormalizeHueInput;
    hueNum.onblur = toneNormalizeHueInput;
    hueNum.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); toneNormalizeHueInput(); hueNum.blur(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); toneSetHue(toneModal.hue + 1, 'step'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); toneSetHue(toneModal.hue - 1, 'step'); }
    };
    el.querySelector('[data-tm-tone="hue-up"]').onclick = () => toneSetHue(toneModal.hue + 1, 'step');
    el.querySelector('[data-tm-tone="hue-down"]').onclick = () => toneSetHue(toneModal.hue - 1, 'step');

    const target = el.querySelector('[data-tm-tone="target"]');
    target.oninput = () => {
      const c = toneRgbFromHex(target.value);
      if (!c) return;
      toneModal.target = c;
      toneModal.lastMatch = null;
      el.querySelector('[data-tm-tone="target-hex"]').textContent = toneHex(c);
      toneUpdatePickInfo();
      toneSchedulePreview();
    };
    const tolRange = el.querySelector('[data-tm-tone="tolerance"]');
    tolRange.oninput = () => toneSetTolerance(Number(tolRange.value), 'range');
    const tolNum = el.querySelector('[data-tm-tone="tolerance-num"]');
    tolNum.oninput = () => {
      const parsed = toneParseTolerance(tolNum.value);
      if (parsed !== null) toneSetTolerance(parsed, 'num');
    };
    tolNum.onchange = toneNormalizeToleranceInput;
    tolNum.onblur = toneNormalizeToleranceInput;
    tolNum.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); toneNormalizeToleranceInput(); tolNum.blur(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); toneSetTolerance(toneModal.tolerance + 1, 'step'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); toneSetTolerance(toneModal.tolerance - 1, 'step'); }
    };
    el.querySelector('[data-tm-tone="tolerance-up"]').onclick = () => toneSetTolerance(toneModal.tolerance + 1, 'step');
    el.querySelector('[data-tm-tone="tolerance-down"]').onclick = () => toneSetTolerance(toneModal.tolerance - 1, 'step');
    const preserve = el.querySelector('[data-tm-tone="preserve"]');
    preserve.onchange = () => {
      toneModal.preserve = preserve.checked;
      toneModal.lastMatch = null;
      toneUpdatePickInfo();
      toneSchedulePreview();
    };
    cv.addEventListener('click', (e) => {
      if (toneModal.mode !== 'pick' || !toneModal.pickArmed) return;
      tonePickColorAt(e.clientX, e.clientY);
    });

    toneUpdateUI();
    toneRenderPreview();
  }

  const playBtn = root.querySelector('#tmPlay');
  if (playBtn) playBtn.onclick = () => {
    playing = !playing;
    playBtn.textContent = tt(lang(), playing ? 'pause' : 'play');
    if (playing) lastStep = 0;
  };
  root.querySelector('#tmResetAll').onclick = () => {
    if (!cur.layers.some((l) => l.edited)) return;
    cur = resetAllTownMap(cur);
    layerCanvases.clear();
    sync();
    onChange?.(cur);
  };
  for (const cb of root.querySelectorAll('[data-tm-vis]')) {
    cb.onchange = () => { visible.set(cb.dataset.tmVis, cb.checked); drawPreview(); };
  }
  for (const b of root.querySelectorAll('[data-tm-export]')) {
    b.onclick = () => { exportLayer(b.dataset.tmExport).catch((e) => { toast(showError(e), 'bad'); }); };
  }
  for (const b of root.querySelectorAll('[data-tm-import]')) b.onclick = () => { importLayer(b.dataset.tmImport).catch(() => {}); };
  for (const b of root.querySelectorAll('[data-tm-recolor]')) {
    b.onclick = () => { toneOpen(b.dataset.tmRecolor); };
  }
  for (const b of root.querySelectorAll('[data-tm-reset]')) {
    b.onclick = () => {
      const id = b.dataset.tmReset;
      const layer = layerById(id);
      if (!layer?.edited) return;
      cur = resetTownMapLayer(cur, id);
      layerCanvases.delete(id);
      toast(tt(lang(), 'resetDone'), 'ok');
      sync();
      onChange?.(cur);
    };
  }

  sync();
  const step = (ts) => {
    if (!root.isConnected) { raf = 0; toneClose(); return; }
    const animated = cur.family === 'bw';
    if (playing && animated && ts - lastStep >= 180) {
      frame++; lastStep = ts; drawPreview();
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  host._tmStop = () => { toneClose(); if (raf) cancelAnimationFrame(raf); raf = 0; };

  return {
    update(next) { if (next) { toneClose(); cur = next; layerCanvases.clear(); sync(); } },
    stop: () => host._tmStop?.(),
  };
}