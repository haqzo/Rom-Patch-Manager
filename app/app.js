import { submissionHandoff } from './community-handoff.js';
import { categoryButtons } from './category-nav.js';
import { initWorkspaceLayout } from './workspace-layout.js';
import { labels as discoveryLabels, usage, recordExports, densityControl, initDensity, badges, overviewHtml, activityStatus, activityMetadata } from './catalog-discovery.js';
import { effectiveAssetIds } from './core/handoffs.js';
import { createRomWorkspace } from './core/workspace.js';
import { creatorKinds, makeCreatorSubmission } from './core/creator-submission.js';
import { connectLocalService } from './local-service.js';
import { parsePresetSubmission, checkPortablePreset, assertPresetRevisions, currentCertifications, catalogFilterKeys } from './core/experience.js';
import { experienceText } from './experience-text.js';
import { emptyPicks, mergePicks, makeLoadout } from './core/loadouts.js';
import { initLoadouts } from './loadout-ui.js';
import { featureText } from './feature-strings.js';
import { chooseExportName } from './export-name.js';
import { initRegional } from './regional/ui.js';
let regional = null;
/*
 * Rom Patch Manager — UI.
 * Open ROM → pick complete visual features (or import raw files) → preview → export .nds / .bps.
 */
import { t, L, setLang, getLang, LANGS, authorName } from './i18n.js';
import * as rom from './core/rom.js';
import { freezeBca0 } from './core/freeze-anim.js';
import { changesFor, overlaps, sizeGrowth, scanInstalled } from './core/plan.js';
import { battleGroup, battleSlotCard, battleLibraryCard, battleLibraryGroups, representativeThumbs, updateBattleGroups, wireBattleGroups } from './battle-cards.js';
import { platformModelMember, platformModelVariant, platformPicker, platformName, memberRanges, assignmentState } from './battle-platforms.js';
import { MEMBERS, PLATFORM_PATH, inspectPlatforms, verifiedSource, donorCompatible, modelFile,
  platformAssignments, cleanPlatformPicks, platformProblems } from './core/platforms.js';
import { ModelViewer, loadModel, color0Transparent } from './viewer.js?v=20261213a';
import { checkModel, isFlyModel } from './core/check.js';
import { inspectTownMap, townMapChange, resetAllTownMap } from './core/town-map.js';
import { mountTownMap } from './core/town-map-ui.js';
import { buildFromTemplate, legalSizes, pickSize, indexImage, ditherProfile } from './core/bgtemplate.js';
import { parseBmd0 } from './core/nitro/bmd0.js';
import { Reader } from './core/nitro/reader.js';
import { choosePalette, decodeTexture as decodeTex0 } from './core/nitro/tex0.js';
import { buildDisc, discTemplateInfo, DISC_SIZES } from './core/platform-template.js';
import { imageFit } from './core/image-fit.js';
import { listPictures as listGallery, addPicture as addGalleryPicture, readPicture as readGalleryPicture,
  removePicture as removeGalleryPicture, clearPictures as clearGallery, GALLERY_LIMIT } from './core/picture-gallery.js';
import { groupFor, textureBase, groupedSurfItems, DEFAULT_APPEARANCES } from './core/appearance-groups.js';
import { inspectTextures, composeWind, verifyWind, hideWindTextures, reconstructSameLayout, applyTextureBlock } from './core/nitro/texture-edit.js';
import { inspectTone, recolorModelPalettes, recolorModelPaletteFamily, recolorModelPaletteNeutral, recolorModelPaletteExact, recolorModelTexturePalettes, recolorModelTexturePaletteEdits } from './core/nitro/palette-tone.js';
import { inspectBgTone, recolorBgTextures, convertBg4x4To256, applyBgPaletteEdits, inspectPngPalette, checkBgImportCapacity, indexRgbaForBg, replaceBgTextureIndexed } from './core/nitro/bg-tone.js';
import { BG_TONE_SCOPE } from './data/bg-tone-scope.js';
import { BG_IMAGE_SCOPE } from './data/bg-image-scope.js';
import { BG_IMAGE_PRESETS } from './data/bg-image-presets.js';
import { platform } from './platform.js';
import { makeA115, patchA115, decodeTexture, A115_MAX_SCALE } from './core/a115patch.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ft = key => featureText(getLang(), key);
const appearanceLabel = key => L({
  wind:{en:'Hide Wind Effect (experimental)',es:'Ocultar viento (experimental)',zh:'隐藏飞行风效（实验性）'},
  windHint:{en:'Keep the chosen model and animations. Unsupported textures block export.',es:'Conserva el modelo y las animaciones. Las texturas incompatibles bloquean la exportación.',zh:'保留模型和动画。不兼容的纹理将阻止导出。'},
  normal:{en:'Normal',es:'Normal',zh:'普通'},
  shiny:{en:'Shiny',es:'Variocolor',zh:'异色'},
  previewWind:{en:'Preview wind removal',es:'Vista previa sin viento',zh:'预览隐藏风效'}
}[key]);
const toneLabel = key => L({
  appearance:{en:'Appearance',es:'Apariencia',zh:'外观'},
  button:{en:'Change colour',es:'Cambiar color',zh:'改变颜色'},
  buttonHint:{en:'Drag the hue and preview the result live',es:'Arrastra el tono y previsualiza en vivo',zh:'拖动色相，实时预览调色效果'},
  title:{en:'Change colour',es:'Cambiar color',zh:'改变颜色'},
  preview:{en:'Live preview',es:'Vista previa en vivo',zh:'实时预览'},
  modeTitle:{en:'Tone mode',es:'Modo de color',zh:'调色模式'},
  modeHue:{en:'Hue',es:'Tono',zh:'色相'},
  modePick:{en:'Pick & replace',es:'Tomar y cambiar',zh:'取色换色'},
  source:{en:'Source',es:'Color origen',zh:'源色'},
  sourceEmpty:{en:'Click a colour on the model',es:'Haz clic en un color del modelo',zh:'点击左侧模型上的颜色'},
  pickArm:{en:'Eyedropper',es:'Cuentagotas',zh:'吸管取色'},
  pickArmAgain:{en:'Pick another colour',es:'Tomar otro color',zh:'再取一色'},
  pickCancel:{en:'Stop picking',es:'Dejar de tomar',zh:'取消取色'},
  pickArmed:{en:'Click the model on the left to sample a colour.',es:'Haz clic en el modelo de la izquierda para tomar un color.',zh:'点左侧模型取色。'},
  pickIdle:{en:'Pick another colour to add this one, or choose a target colour.',es:'Toma otro color para añadir este, o elige el color destino.',zh:'再取一色会把当前改色加入本次，或直接选目标色。'},
  target:{en:'Target',es:'Color destino',zh:'目标色'},
  targetHint:{en:'Pick the colour to replace it with',es:'Elige el color de reemplazo',zh:'点色块选择要换成什么颜色'},
  tolerance:{en:'Match tolerance',es:'Tolerancia',zh:'匹配容差'},
  toleranceInput:{en:'Match tolerance in degrees',es:'Tolerancia en grados',zh:'匹配容差角度'},
  toleranceUp:{en:'Increase tolerance by 1 degree',es:'Aumentar la tolerancia 1 grado',zh:'容差加 1 度'},
  toleranceDown:{en:'Decrease tolerance by 1 degree',es:'Reducir la tolerancia 1 grado',zh:'容差减 1 度'},
  edits:{en:'Recolours in this pass',es:'Cambios de color en este lote',zh:'本次改色'},
  editHint:{en:'Pick another colour and it is added here automatically.',es:'Toma otro color y se añade aquí automáticamente.',zh:'再取一色会自动加入这里。'},
  editRemove:{en:'Remove this recolour',es:'Quitar este cambio de color',zh:'移除这条改色'},
  preserve:{en:'Keep shading',es:'Conservar sombras',zh:'保留明暗'},
  pickInfo:{en:'{n} palette shades matched',es:'{n} tonos de paleta coinciden',zh:'命中 {n} 个色阶'},
  pickNoMatch:{en:'No colours matched. Try a wider tolerance.',es:'Ningún color coincide. Prueba más tolerancia.',zh:'没有匹配到颜色，试试调高容差。'},
  pickNoSource:{en:'Pick a colour from the thumbnail or preview first.',es:'Primero toma un color de la miniatura o de la vista previa.',zh:'先在左侧缩略图或右侧预览上取一个颜色。'},
  pickNeutral:{en:'That colour is too close to white or grey; click a coloured part.',es:'Ese color es casi blanco o gris; elige una parte con color.',zh:'这个颜色太接近白或灰，请点模型的彩色部分。'},
  neutralMatch:{en:'Grey match',es:'Coincidencia de grises',zh:'灰色匹配'},
  neutralBand:{en:'Luma band',es:'Banda de luminancia',zh:'灰度带'},
  neutralExact:{en:'Exact entry',es:'Entrada exacta',zh:'精确条目'},
  neutralBandHint:{en:'Match greys with nearby luminance and keep the original light/dark ramp.',es:'Coincide con grises de luminancia cercana y conserva el degradado original.',zh:'匹配亮度相近的灰色，保留原来的明暗层次。'},
  neutralExactHint:{en:'Change only the palette entry you clicked; no nearby spread.',es:'Cambia solo la entrada de paleta en la que hiciste clic; sin expansión cercana.',zh:'只改点中的这一个调色板条目，不向邻近色阶扩散。'},
  neutralRange:{en:'Luma range',es:'Rango de luminancia',zh:'亮度范围'},
  editExact:{en:'Exact',es:'Exacto',zh:'精确'},
  pickBackground:{en:'No model colour here; click a coloured part of the thumbnail or preview.',es:'Ahí no hay color del modelo; haz clic en una parte coloreada de la miniatura o de la vista previa.',zh:'这里没有模型颜色，请点在缩略图或预览上的图案部分。'},
  invalidSource:{en:'Invalid source colour.',es:'Color de origen no válido.',zh:'源色无效。'},
  invalidTarget:{en:'Invalid target colour.',es:'Color destino no válido.',zh:'目标色无效。'},
  sourceNoHue:{en:'That colour has no usable hue.',es:'Ese color no tiene un tono utilizable.',zh:'这个颜色没有可用的色相。'},
  hue:{en:'Hue',es:'Tono',zh:'色相'},
  hueInput:{en:'Hue angle',es:'Ángulo de tono',zh:'色相角度'},
  hueUp:{en:'Increase hue by 1 degree',es:'Aumentar el tono 1 grado',zh:'色相加 1 度'},
  hueDown:{en:'Decrease hue by 1 degree',es:'Reducir el tono 1 grado',zh:'色相减 1 度'},
  scopeTitle:{en:'Tone scope',es:'Alcance del tono',zh:'调色范围'},
  scopeAll:{en:'All textures (default)',es:'Todas las texturas (predeterminado)',zh:'全部贴图（默认）'},
  scopeBody:{en:'Body texture only',es:'Solo textura del cuerpo',zh:'只改身体贴图'},
  reset:{en:'Reset',es:'Restablecer',zh:'重置'},
  close:{en:'Close',es:'Cerrar',zh:'关闭'},
  cancel:{en:'Cancel',es:'Cancelar',zh:'取消'},
  apply:{en:'Apply to {slot}',es:'Aplicar al {slot}',zh:'应用到{slot}'},
  surfSlot:{en:'surf slot',es:'slot de surf',zh:'冲浪槽位'},
  flySlot:{en:'fly slot',es:'slot de vuelo',zh:'飞翔槽位'},
  selectFirst:{en:'Select this model on its card first.',es:'Primero selecciona este modelo en su tarjeta.',zh:'请先在卡片上选中这个模型。'},
  applied:{en:'Toned',es:'Tonalizado',zh:'已调色'},
  appliedToast:{en:'Tone applied to the current {slot}.',es:'Tono aplicado al {slot} actual.',zh:'已应用到当前{slot}。'},
  resetToast:{en:'Original colours restored.',es:'Se restauraron los colores originales.',zh:'已恢复原始配色。'},
  noBody:{en:'This model has no eye texture; only whole-model toning is available.',es:'Este modelo no tiene textura de ojos; solo se puede tonar el modelo completo.',zh:'该模型没有眼睛贴图，只能整体调色。'},
  shared:{en:'Body and eye textures share a palette; body toning will also affect the eyes.',es:'El cuerpo y los ojos comparten una paleta; el tono del cuerpo también afectará a los ojos.',zh:'身体和眼睛贴图共用调色板，改身体会连带影响眼睛。'},
  allInfo:{en:'{t} textures · {p} palettes',es:'{t} texturas · {p} paletas',zh:'{t} 张贴图 · {p} 个调色板'},
  bodyInfo:{en:'{b} body palettes',es:'{b} paletas del cuerpo',zh:'{b} 个身体调色板'},
  multi:{en:'{n} models in this item',es:'{n} modelos en este objeto',zh:'该道具含 {n} 个模型'},
}[key]);
const toneFmt = (key, values) => toneLabel(key).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
let appearanceDraft = Object.create(null);
const xt = key => experienceText(getLang(), key);
const tick = () => new Promise((r) => setTimeout(r, 30));
const mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 2 : 1) + ' MB';
const nFiles = (n) => `${n} ${n === 1 ? t('memberOne') : t('membersCount')}`;

const ICON = {
  download: '<path d="M12 4v12m0 0 4.5-4.5M12 16l-4.5-4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  wave: '<path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M7 11c1-4 4-7 9-7-2 2-3 4-3 7"/>',
  wing: '<path d="M3 17c5 0 9-3 11-8l7-4c-1 7-5 13-14 13H3zM9 15c2-1 4-3 5-6"/>',
  mountain: '<path d="M3 20h18L14 7l-4 6-2-3-5 10zM14 7l2-3"/>',
  disc: '<ellipse cx="12" cy="14" rx="9" ry="4"/><path d="M3 14v2c0 2.2 4 4 9 4s9-1.8 9-4v-2"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  upload: '<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  warn: '<path d="M12 3 2 20h20L12 3zM12 10v4M12 17v.5"/>',
  cart: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v5h8V3M8 13h8M8 17h5"/>',
  box: '<path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10"/>',
};
const icon = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ICON.box}</svg>`;

/** Where each category's "original in your ROM" lives (what Preview original opens). */
const CAT_ORIG = {
  surf: { path: 'a/0/7/5', model: 49 },
  fly: { path: 'a/1/1/5', model: 58, anim: 60 },
  title: { path: 'a/1/6/0', model: 240 },
  world: { path: 'a/1/5/7', model: 0 },
};
const FLY_OUT_MODEL = [58, 103, 107], FLY_OUT_ANIM = [60, 104, 108], FLY_IN_MODEL = [66, 111], FLY_IN_ANIM = [67, 112];

const S = {
  lib: null,
  files: new Map(), // library file name -> Uint8Array
  fps: new Map(),
  rom: null, // { bytes, R, info, name }
  scan: null,
  picks: { items: {}, battle: {}, platforms: {}, extras: [], custom: [], platformCustoms: {} },
  selPlatforms: new Set(),
  platformRaw: true,
  // Battle disc creator: one picture, one size, applied to the selected members.
  bpd: { open: false, shape: 'solid', size: 256, colors: 16, img: null, options: { mode: 'cover', zoom: 1, x: 0.5, y: 0.5, flip: false } },
  // Surf creator: two selectable templates, each with its own picture state.
  surfPlat: { open: false, shape: 'flat',
    flat: { size: 512, colors: 256, hue: 0, img: null, source: null, built: null, options: { mode: 'cover', zoom: 1, x: 0.5, y: 0.5, flip: false } },
    board: { slots: Object.create(null), built: null, slot: null, cam: null } },
  stockPlatforms: null,
  planError: null,
  tab: 'surf',
  selSlots: new Set(),
  battleMode: 'both',
  sceneMode: Object.create(null),
  imp: { target: 'surf', files: [], slot: 'sel', path: 'a/0/7/5', member: 49, archive: null, mapItem: 62 },
  mapNames: null,
  changes: [],
  filter: { q: '', by: '' }, filters: Object.create(null),
  staticOnly: false,
  bgt: { tpl: null, imgs: {}, colors: {}, open: false, gallery: [] },
  town: null,
  townSource: null,
};
const TOWN_CATEGORY = {
  id: 'townmap', pick: 'one', icon: 'map', target: 'a/0/8/5',
  name: { en: 'Town & Route Map', es: 'Mapa de rutas', zh: '城镇路线图' },
  hint: {
    en: 'Stack the map, routes, cursor and six-frame ring in one live preview. Edit any layer and import native 1:1 PNGs back.',
    es: 'Combina el mapa, las rutas, el cursor y el anillo de seis fotogramas en una vista en vivo. Edita cualquier capa e importa PNG 1:1 nativos.',
    zh: '把底层地图、路线、指针和六帧圈圈动画叠成一张实时预览，逐层修改并导回游戏原生 1:1 像素图。',
  },
};
function withTownCategory(lib) {
  if (lib && !lib.categories.some((c) => c.id === 'townmap')) lib.categories.push({ ...TOWN_CATEGORY });
  return lib;
}

/* Session-only surf tone edits. The original model bytes are kept here so the
 * palette work can be undone without touching the shared library file on disk. */
const toneStates = new Map();
/* Session-only battle-background colour edits: sceneId -> { hues, original }. */
const bgToneStates = new Map();
const BG = { open: false, sceneId: null, scene: null, original: null, info: null, rows: [], hues: {}, anim: null, viewer: null, raf: 0, frame: 0, playing: false, pRaf: 0,
  mode: 'hue', edits: [], source: null, target: { r: 255, g: 102, b: 204 }, tolerance: 20, preserve: true, neutralMode: 'band', pickArmed: false, pickStart: null, lastMatch: null, pickTarget: 'all',
  tool: 'color', images: {}, imageItems: [], imageSel: null, imageMode: 'stretch', imageError: '' };
const bgToneLabel = (key) => L({
  title:{en:'Change colour',es:'Cambiar color',zh:'改变颜色'},
  preview:{en:'Live preview',es:'Vista previa en vivo',zh:'实时预览'},
  play:{en:'Play',es:'Reproducir',zh:'播放'},
  pause:{en:'Pause',es:'Pausar',zh:'暂停'},
  close:{en:'Close',es:'Cerrar',zh:'关闭'},
  reset:{en:'Reset',es:'Restablecer',zh:'重置'},
  cancel:{en:'Cancel',es:'Cancelar',zh:'取消'},
  apply:{en:'Apply',es:'Aplicar',zh:'应用'},
  hint:{en:'{n} of {t} textures can be recoloured here.',es:'Se pueden recolorear {n} de {t} texturas.',zh:'此处开放 {t} 张贴图中的 {n} 张可改色。'},
  applied:{en:'Recoloured',es:'Recoloreado',zh:'已改色'},
    sharedNote:{en:'Shares a palette with {names}; changing it also changes them.',es:'Comparte paleta con {names}; cambiarla también los cambia.',zh:'与 {names} 共用调色板，改它会把它们一起变色。'},
  noPalette:{en:'This texture has no palette and cannot be recoloured.',es:'Esta textura no tiene paleta y no se puede recolorear.',zh:'这张贴图没有调色板，不能改色。'},
  unsupported:{en:'No recolourable textures in this background.',es:'Este fondo no tiene texturas recoloreables.',zh:'这个背景没有可改色的贴图。'},
  conflict:{en:'Textures sharing a palette need the same hue.',es:'Las texturas que comparten paleta necesitan el mismo tono.',zh:'共用调色板的贴图色相必须一致。'},
  appliedToast:{en:'Colour saved for “{name}”. Export the ROM to use it in game.',es:'Color guardado para «{name}». Exporta la ROM para usarlo en el juego.',zh:'已保存「{name}」的改色，导出 ROM 后进游戏生效。'},
  resetToast:{en:'Original colours restored.',es:'Se restauraron los colores originales.',zh:'已恢复原始配色。'},
  pickScope:{en:'Apply to',es:'Aplicar a',zh:'作用到'},
  pickScopeAll:{en:'All recolourable textures',es:'Todas las texturas recoloreables',zh:'全部开放贴图'},
  pickTargetNote:{en:'Only palettes of the chosen texture or group are changed.',es:'Solo se cambian las paletas de la textura o grupo elegido.',zh:'只替换所选贴图或那一组的调色板颜色。'},
  pickEmpty:{en:'No replacements yet — pick a colour and set a target colour.',es:'Aún no hay cambios: toma un color y elige el color final.',zh:'还没有替换规则：先在预览里取一个颜色，再选要换成什么颜色。'},
}[key]);
const bgToneFmt = (key, values) => bgToneLabel(key).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
const bgImageLabel = (key) => L({
  button:{en:'Swap image',es:'Cambiar imagen',zh:'场景换图'},
  buttonHint:{en:'Replace supported pictures in this background',es:'Reemplazar las imágenes compatibles de este fondo',zh:'替换此场景中支持换图的图片'},
  title:{en:'Swap background image',es:'Cambiar imagen del fondo',zh:'场景换图'},
  applied:{en:'Image swapped',es:'Imagen cambiada',zh:'已换图'},
  hint:{en:'{n} picture slots can be replaced here.',es:'Aquí se pueden reemplazar {n} imágenes.',zh:'此处有 {n} 个位置支持换图。'},
  size:{en:'Resolution',es:'Resolución',zh:'分辨率'},
  colors:{en:'Colour index',es:'Índice de color',zh:'颜色索引'},
  colorUnit:{en:'{n} colours',es:'{n} colores',zh:'{n} 色'},
  capacityNote:{en:'Only indexed images with the same or a lower colour count can be imported: this slot has {n} colours; a higher-index image cannot be imported.',es:'Solo se pueden importar imágenes indexadas con un número de colores igual o menor al de este espacio: aquí hay {n}; una imagen con más índices no se puede importar.',zh:'只能导入与当前位置相同或更低色数的索引图片：当前位置 {n}，更高色数的图片不能导入。'},
  scaleMode:{en:'Scaling',es:'Escalado',zh:'缩放方式'},
  stretch:{en:'Stretch to fill',es:'Estirar para llenar',zh:'拉伸铺满'},
  crop:{en:'Crop to fill',es:'Recortar para llenar',zh:'裁剪铺满'},
  importBtn:{en:'Import image',es:'Importar imagen',zh:'导入图片'},
  replaceBtn:{en:'Replace image',es:'Cambiar imagen',zh:'更换图片'},
  restore:{en:'Restore original',es:'Restaurar original',zh:'恢复原图'},
  original:{en:'Original image',es:'Imagen original',zh:'原图'},
  replaced:{en:'Replaced',es:'Reemplazada',zh:'已替换'},
  indexedInfo:{en:'Indexed image · {n} colours',es:'Imagen indexada · {n} colores',zh:'索引图 · {n} 色'},
  autoInfo:{en:'Auto-indexed · {n} colours',es:'Indexado automático · {n} colores',zh:'自动索引 · {n} 色'},
  fileInfo:{en:'{name} · source {w}×{h}',es:'{name} · origen {w}×{h}',zh:'{name} · 原图 {w}×{h}'},
  presetsTitle:{en:'Built-in presets',es:'Ajustes integrados',zh:'内置预设'},
  presetFail:{en:'Could not load the preset image. Please try again.',es:'No se pudo cargar la imagen predeterminada. Inténtalo de nuevo.',zh:'预设图加载失败，请重试。'},
  errorHigh:{en:'This {n}-colour indexed image cannot be imported: this slot supports up to {max} colours.',es:'Esta imagen indexada de {n} colores no se puede importar: este espacio admite hasta {max} colores.',zh:'这张图片是 {n} 色索引，目标最多只支持 {max} 色，不能导入。'},
  readFail:{en:'Could not read this image.',es:'No se pudo leer esta imagen.',zh:'图片读取失败。'},
  appliedToast:{en:'Image swap saved for “{name}”. Export the ROM to use it in game.',es:'Cambio de imagen guardado para «{name}». Exporta la ROM para usarlo en el juego.',zh:'已保存「{name}」的换图，导出 ROM 后进游戏生效。'},
}[key]);
const bgImageFmt = (key, values) => bgImageLabel(key).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
const TONE_TARGET_DEFAULT = { r: 255, g: 102, b: 204 };
const TONE_TOLERANCE_DEFAULT = 20;
const TN = { open: false, itemId: null, cat: null, it: null, targets: [], models: [], anim: null, info: null, originals: new Map(), viewer: null, hue: 0, scope: 'all', mode: 'hue', neutralMode: 'band', edits: [], source: null, target: { ...TONE_TARGET_DEFAULT }, tolerance: TONE_TOLERANCE_DEFAULT, preserve: true, pickArmed: false, pickStart: null, lastMatch: 0, raf: 0 };

// ---------------------------------------------------------------- library files
import { applyTexturePack } from './core/nitro/texture-pack.js';
let textureManifest;
async function texturePackFor(name){
  textureManifest??=fetch('appearance/manifest.json').then(r=>r.ok?r.json():null).catch(()=>null);
  const manifest=await textureManifest,p=manifest?.packs?.[name];
  if(manifest?.version!==1||!p||!Object.hasOwn(manifest.packs,name))return null;
  if(!/^[a-f0-9]{16}\.nsbmd$/.test(p.base)||manifest.packs[p.base]||!/^appearance\/[a-z0-9-]+\.tex0$/.test(p.asset))throw Error('Invalid texture variant manifest');
  return S.lib?.files?.[name]===p.fingerprint && S.lib?.files?.[p.base] ? p:null;
}
/* Texture packs: a handful of PNGs re-tint an existing model in place. One set
 * serves every model that carries the same texture names, so nothing is stored
 * twice; see appearance/textures.json. */
let textureRegistryPromise;
let shinyByBase = new Map();
const shinyLabelByBase = new Map();
const packImages = new Map();
/* Dev mode hands over PNGs that are not on disk yet: the registry keeps the path
 * it will use in the repository and this map serves those bytes for this session. */
const packUploads = new Map();
function textureRegistry(){
  textureRegistryPromise??=fetch('appearance/textures.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
  return textureRegistryPromise;
}
async function packImage(url){
  if(!packImages.has(url)) packImages.set(url,(async()=>{
    const upload=packUploads.get(url);
    let blob=upload||null;
    if(!blob){const response=await fetch(url);if(!response.ok)throw Error('Missing texture '+url);blob=await response.blob();}
    const bitmap=await createImageBitmap(blob);
    const canvas=document.createElement('canvas');
    canvas.width=bitmap.width;canvas.height=bitmap.height;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.drawImage(bitmap,0,0);bitmap.close?.();
    const data=context.getImageData(0,0,canvas.width,canvas.height);
    return {width:data.width,height:data.height,rgba:data.data};
  })());
  return packImages.get(url);
}
async function packBinding(id){
  const reg=await textureRegistry();
  if(!reg||reg.version!==1||!Array.isArray(reg.bindings))throw Error('Texture packs unavailable');
  return reg.bindings.find(b=>b?.id===id)||null;
}
async function applyPack(base,id){
  const binding=await packBinding(id);
  if(!binding)throw Error('Unknown texture pack '+id);
  const reg=await textureRegistry(),set=reg.sets?.[binding.set];
  if(!set||!set.files)throw Error('Unknown texture set '+binding.set);
  const textures=[];
  for(const [name,asset] of Object.entries(binding.map||{})){
    const url=set.files[asset];
    if(typeof url!=='string'||!/^appearance\/textures\/[a-z0-9-]+\/[a-z0-9-]+\.png$/.test(url))throw Error('Invalid texture asset '+asset);
    textures.push({name,...await packImage(url)});
  }
  try{return applyTexturePack(base,{textures},inspectTextures);}
  catch(e){throw new Error('Texture pack '+id+': '+e.message);}
}
/* Add the pack-backed variants (and the pack-backed scenes) described by
 * appearance/textures.json. Nothing is written to library.json. */
function expandLibrary(lib,reg){
  if(!reg||reg.version!==1||!Array.isArray(reg.bindings)||!reg.bindings.length)return lib;
  shinyByBase=new Map();shinyLabelByBase.clear();
  const items=[...lib.items],itemsById=new Map(items.map(x=>[x.id,x]));
  const scenes=[...lib.battle.scenes],scenesById=new Map(scenes.map(x=>[x.id,x]));
  const groups=(lib.appearanceGroups??DEFAULT_APPEARANCES).map(g=>({base:g.base,variants:g.variants.map(v=>({...v}))}));
  let added=0;
  for(const b of reg.bindings){
    if(typeof b?.id!=='string'||itemsById.has(b.id)||scenesById.has(b.id))continue;
    if(!/^[a-z0-9-]+$/.test(b.id)||!b.map||!Object.keys(b.map).length||!Object.hasOwn(reg.sets||{},b.set))continue;
    const base=itemsById.get(b.of);
    if(base){
      if(!base.writes?.length)continue;
      const name=Object.fromEntries(['en','es','zh'].map(lang=>[lang,(base.name?.[lang]||base.id)+' · '+(b.name?.[lang]||'Shiny')]));
      const item={...base,id:b.id,name,virtualOf:base.id,
        writes:base.writes.map(w=>/\.nsbmd$/i.test(w.file)?{...w,file:'pack:'+b.id+'@'+w.file}:{...w})};
      delete item.sources;delete item.linked;
      if(base.view)item.view={...base.view,model:'pack:'+b.id+'@'+base.view.model};
      items.push(item);itemsById.set(item.id,item);added++;
      let group=groups.find(g=>g.base===base.id||g.variants.some(v=>v.id===base.id));
      if(!group){group={base:base.id,variants:[]};groups.push(group)}
      if(!group.variants.some(v=>v.id===item.id))group.variants.push({id:item.id,kind:'texture',name:b.name});
      continue;
    }
    const scene=scenesById.get(b.of);
    if(scene){
      const suffix=b.name||{en:'Shiny',es:'Variocolor',zh:'闪光'};
      const name={};for(const lang of ['en','es','zh'])name[lang]=`${scene.name?.[lang]||scene.id} · ${suffix[lang]||suffix.en}`;
      const next={...scene,id:b.id,name,virtualOf:scene.id,model:'pack:'+b.id+'@'+scene.model,by:scene.by};
      scenes.push(next);scenesById.set(next.id,next);shinyByBase.set(scene.id,next.id);shinyLabelByBase.set(scene.id,suffix);added++;
    }
  }
  if(!added)return lib;
  return {...lib,items,battle:{...lib.battle,scenes},appearanceGroups:groups};
}

/* Battle scenes can ship several finished builds of the same stage (the Pokéwood
 * fields come as a/b/c/d/e). Those are separate models, so every variant carries
 * its own model and animation; picking one only changes which scene is used. */
function sceneFormGroup(lib,id){
  const groups=lib?.battle?.sceneGroups;
  if(!Array.isArray(groups))return null;
  for(const g of groups){
    if(Array.isArray(g.axes)&&Array.isArray(g.combos)){
      const ids=g.combos.flat();
      if(g.base===id||ids.includes(id)){
        const forms=ids.map(formId=>{const scene=lib.battle.scenes.find(x=>x.id===formId);return {id:formId,label:scene?.name||{en:formId}};});
        return {base:g.base,forms,label:g.label,axes:g.axes,combos:g.combos,buttons:g.buttons};
      }
      continue;
    }
    const forms=[{id:g.base,label:g.label},...(g.variants||[]).map(v=>({id:v.id,label:v.label||v.name}))];
    if(g.base===id||forms.some(f=>f.id===id))return {base:g.base,forms,label:g.label,buttons:g.buttons};
  }
  return null;
}
function sceneAxesGroup(lib,id){
  const form=sceneFormGroup(lib,id);
  if(!form?.axes)return null;
  return {base:form.base,axes:form.axes,combos:form.combos,memberIds:[...new Set(form.combos.flat())]};
}
function sceneComboAt(group,id){
  for(let t=0;t<group.combos.length;t++){const s=group.combos[t].indexOf(id);if(s>=0)return [t,s];}
  return null;
}

/* Drop the pack-backed variants so the registry can be re-expanded from scratch.
 * Everything the registry adds carries virtualOf, so this is reversible. */
function rawLibrary(lib){
  const items=lib.items.filter(x=>!x.virtualOf);
  const scenes=lib.battle.scenes.filter(x=>!x.virtualOf);
  const groups=(lib.appearanceGroups??[]).map(g=>({base:g.base,variants:g.variants.filter(v=>v.kind!=='texture')})).filter(g=>g.variants.length);
  return {...lib,items,battle:{...lib.battle,scenes},appearanceGroups:groups};
}
/* Dev mode: add a texture pack to the registry of this session and rebuild the
 * catalog around it, so the new forms appear on the cards immediately. */
async function registerTexturePack(binding,set,uploads){
  const reg=await textureRegistry();
  if(!reg||reg.version!==1)throw Error('Texture packs unavailable');
  const next=structuredClone(reg);
  next.sets=next.sets||{};next.bindings=next.bindings||[];
  next.sets[set.id]=set;
  next.bindings=next.bindings.filter(b=>b.id!==binding.id);
  next.bindings.push(binding);
  textureRegistryPromise=Promise.resolve(next);
  packImages.clear();
  for(const [url,file] of Object.entries(uploads||{}))packUploads.set(url,file);
  const lib=expandLibrary(rawLibrary(S.lib),next);
  await setLibrary(lib,true);
  return next;
}

async function loadFile(name) {
  if (S.files.has(name)) return S.files.get(name);
  if (name.startsWith('draft:') && S.dev) { const b = await S.dev.draftFile(name); S.files.set(name, b); return b; }
  const packed=/^pack:([a-z0-9-]+)@(.+)$/.exec(name);
  if(packed){
    const data=await applyPack(await loadFile(packed[2]),packed[1]);
    S.files.set(name,data);S.fps?.set(name,rom.fingerprint(data));return data;
  }
  const pack=await texturePackFor(name);
  if(pack){
    const base=await loadFile(pack.base),r=await fetch(pack.asset);
    if(!r.ok)throw Error('Missing texture variant '+name);
    const data=applyTextureBlock(base,new Uint8Array(await r.arrayBuffer()));
    if(rom.fingerprint(data)!==pack.fingerprint)throw Error('Texture variant fingerprint mismatch: '+name);
    S.files.set(name,data);return data;
  }
  const r = await fetch('library/files/' + name);
  if (!r.ok) throw new Error('Missing library file ' + name);
  const b = new Uint8Array(await r.arrayBuffer());
  S.files.set(name, b);
  return b;
}
const getFile = (n) => { const b = S.files.get(n); if (!b) throw new Error('not loaded ' + n); return b; };
function filesOfPicks(picks, lib) {
  const need = new Set();
  for (const [cat, id] of Object.entries(picks.items))
    if (cat !== 'platforms') lib.items.find((x) => x.id === id)?.writes.forEach(w => need.add(w.file));
  for (const a of platformAssignments(picks, lib).values()) if (a.file) need.add(a.file);
  for (const a of Object.values(picks.battle)) { const s = lib.battle.scenes.find((x) => x.id === a.scene); if (s) { need.add(s.model); if (s.anim) need.add(s.anim); } }
  for (const id of picks.extras) lib.battle.sets.find((x) => x.id === id)?.extras.forEach((w) => need.add(w.file));
  const base=textureBase(lib,picks.items.surf);if(base)need.add(base.writes[0].file);
  return [...need];
}
let planRevision = 0;
const platformContext = () => ({ target: S.rom?.platformProfile, stock: S.stockPlatforms });
async function makePlan(picks, lib, context, source) {
  await Promise.all(filesOfPicks(picks, lib).map(loadFile));
  const changes = changesFor(picks, lib, getFile, context);
  // Scenes marked staticFreeze keep their "static" build from being animated by the slot's own
  // bones: the slot animation is bound by node index, so it moves any model dropped into that
  // slot. Freezing means the same animation with every object set to identity (same file size).
  if (source?.bytes && source.R) {
    for (const c of changes) {
      if (c.kind !== 'scene' || c.mode !== 'model' || !c.scene?.staticFreeze) continue;
      for (const m of c.slots) {
        const slot = lib.battle.slots.find((x) => x.model === m);
        if (!slot?.anim) continue;
        let original = null;
        try { original = rom.readMember(source.bytes, source.R, lib.battle.path, slot.anim); } catch { original = null; }
        const frozen = original && freezeBca0(original);
        if (frozen) c.writes.push({ path: lib.battle.path, member: slot.anim, data: frozen });
      }
    }
  }
  const fly = await regional?.flyChange(picks, source);
  if (fly) changes.push(fly);
  if (S.town) {
    const town = townMapChange(S.town, S.rom?.info?.game?.name || '');
    if (town) changes.push(town);
  }
  regional?.assertFly(changes);
  const base=textureBase(lib,picks.items.surf);
  if(base&&!lib.items.find(x=>x.id===picks.items.surf)?.virtualOf){const change=changes.find(c=>c.item?.id===picks.items.surf);if(change)change.writes=change.writes.map(w=>({...w,data:reconstructSameLayout(getFile(base.writes[0].file),w.data)}));}
  return picks.effects?.hideWind ? composeWind(changes,source ? (path,member)=>rom.readMember(source.bytes,source.R,path,member) : null) : changes;
}
async function refreshChanges({ remember = true } = {}) {
  const revision = ++planRevision;
  S.changes = [];
  S.planError = null;
  renderChanges();
  try {
    const changes = await makePlan(S.picks, S.lib, platformContext(), S.rom);
    if (revision !== planRevision) return;
    S.changes = changes;
  } catch (e) {
    if (revision !== planRevision) return;
    S.changes = [];
    S.planError = e.message || String(e);
  }
  if (remember) loadouts?.recordSession();
  renderChanges();
}

// ---------------------------------------------------------------- toasts / busy
function toast(msg, kind = '', action = null, note = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = `<div>${esc(msg)}</div>${note ? `<div class="toast-note">${esc(note)}</div>` : ''}`;
  if (action) { const b = document.createElement('button'); b.className = 'link'; b.textContent = action.label; b.onclick = action.run; el.appendChild(b); }
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), kind === 'bad' ? 9000 : 5500);
}
const busy = (text) => { $('busyText').textContent = text || ''; $('busy').hidden = !text; };

/* The OWNER TEST badge marks a test build only: local files, localhost and /lab/ previews.
 * The published site is the real release, so it never shows the marker. */
const ownerBadge = $('ownerTest');
if (ownerBadge) {
  const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || /\/lab\//.test(location.pathname);
  ownerBadge.hidden = !local;
}

/* No base-ROM gate: browsing, previews and every panel action stay open. The save flows keep
 * their own `if (!S.rom) toast(t('needRom'))` checks, so nothing is written without a ROM. */
function needsRom() { return false; }

/** Small decision dialog. title/body/buttons may be values or functions so labels can refresh. */
let askState = null;
function ask(title, body, buttons) {
  return new Promise((resolve) => {
    const m = $('askModal');
    const render = (focus = false) => {
      $('askTitle').textContent = typeof title === 'function' ? title() : title;
      $('askBody').textContent = typeof body === 'function' ? body() : body;
      const list = typeof buttons === 'function' ? buttons() : buttons;
      const box = $('askBtns');
      box.innerHTML = '';
      for (const b of list) {
        const el = document.createElement('button');
        el.className = b.kind || 'secondary';
        el.textContent = typeof b.label === 'function' ? b.label() : b.label;
        el.onclick = () => { m.hidden = true; askState = null; resolve(b.id); };
        box.appendChild(el);
      }
      if (focus) box.lastChild?.focus();
    };
    askState = { render };
    m.hidden = false;
    render(true);
  });
}
function refreshAskLabels() {
  if (!$('askModal').hidden && askState) askState.render(false);
}

// ---------------------------------------------------------------- static text
function applyStatic() {
  document.documentElement.lang = getLang() === 'zh' ? 'zh-CN' : getLang();
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria));
  for (const el of document.querySelectorAll('[data-xt-aria]')) el.setAttribute('aria-label', xt(el.dataset.xtAria));
  $('lang').innerHTML = LANGS.map((l) => `<option value="${l.id}" ${l.id === getLang() ? 'selected' : ''}>${l.label}</option>`).join('');
  $('aboutVer').textContent = `${t('version')} ${platform.version}`;
}

// ---------------------------------------------------------------- ROM
// Fully stage a BW ROM before changing the current source, selections or scan.
function prepareRegionalBW(bytes, name) {
  const R = rom.parseRom(bytes), info = rom.describeRom(bytes, R);
  if (!R.headerOk || !info.supported || !['IRB','IRA'].includes(info.code.slice(0,3)) || info.code.endsWith('K')) throw new Error(t('unknownGame'));
  const platformProfile = inspectPlatforms(bytes, R), stock = verifiedSource(info, platformProfile);
  const scan = scanInstalled(bytes, R, S.lib, S.fps, platformProfile, stock);
  return { rom: { bytes, R, info, name, platformProfile }, stock, scan };
}
const workspace = createRomWorkspace();
let switchingRom = false;
let romThumbTimer;
function rememberQueue() {
  const entry = workspace.current();
  if (!entry) return;
  if (entry.family === 'bw') {
    // Replace-on-edit containers reference private imported asset bytes without copying them.
    entry.queue = { picks: { items: { ...S.picks.items }, battle: { ...S.picks.battle },
      platforms: { ...S.picks.platforms }, extras: [...S.picks.extras], custom: [...S.picks.custom],
      platformCustoms: { ...S.picks.platformCustoms }, ...(S.picks.effects ? {effects:{...S.picks.effects}} : {}) },
      tab: S.tab, slots: [...S.selSlots], platforms: [...S.selPlatforms],
      donor: S.stockPlatforms !== S.rom?.platformProfile ? S.stockPlatforms : null };
  } else entry.queue = regional.captureWorkspaceQueue();
}
function renderWorkspace(container) {
  if (!container) return;
  const entries = workspace.entries(), active = workspace.current();
  container.hidden = !entries.length;
  container.innerHTML = entries.length ? `<h2>${esc(xt('workspace'))}</h2><ul class="workspace-list">${entries.map(entry =>
    `<li><button type="button" class="ghost small" data-rom-use="${entry.id}" aria-current="${entry === active ? 'true' : 'false'}"
      ${switchingRom || entry === active ? 'disabled' : ''}><bdi>${esc(entry.file.name)}</bdi>${entry === active ? `<span class="workspace-active">${esc(xt('activeRom'))}</span>` : ''}</button>
      ${entry !== active ? `<button type="button" class="icon-btn" data-rom-remove="${entry.id}" ${switchingRom ? 'disabled' : ''}
        aria-label="${esc(t('remove') + ' ' + entry.file.name)}">✕</button>` : ''}</li>`).join('')}</ul>
    <p class="fine">${esc(xt('workspaceLocal'))}</p>` : '';
  for (const button of container.querySelectorAll('[data-rom-use]')) button.onclick = () => {
    const entry = workspace.get(button.dataset.romUse);
    if (entry) void openRomFile(entry.file, entry);
  };
  for (const button of container.querySelectorAll('[data-rom-remove]')) button.onclick = () => {
    const entry = workspace.get(button.dataset.romRemove);
    const queued = entry?.queue && (entry.family === 'bw'
      ? Object.values(entry.queue.picks).some(picks => Object.keys(picks).length) : entry.queue.selection);
    if (queued && !window.confirm(xt('removeQueuedRom'))) return;
    if (entry) workspace.remove(entry.id);
    renderWorkspace(container);
  };
}
function renderWorkspacePanels() {
  renderWorkspace($('romWorkspace'));
  renderWorkspace($('regionalWorkspace'));
}
async function loadWorkspaceFile(file, existing, previous) {
  const routed = await regional.handleOpen(file, {
    existing,
    onHeader() {
      if (!previous) return;
      workspace.deactivate();
      clearTimeout(romThumbTimer);
      regional.detachWorkspaceSource();
      // Release decoder and views before allocating the next full image.
      closeViewer();
      renderRom();
      renderChanges();
      renderWorkspacePanels();
    },
  });
  if (!routed) return false;
  if (!routed.prepared) {
    workspace.remember(file, routed.family, routed.identity, existing);
    regional.restoreWorkspaceQueue(existing?.queue);
    return true;
  }
  const staged = routed.prepared;
  const identity = staged.rom.info.code + ':' + staged.rom.info.crc;
  if (existing && existing.identity !== identity) throw new Error(xt('romChanged'));
  routed.commit();
  if (S.rom !== staged.rom) { S.town = null; S.townSource = null; }
  S.rom = staged.rom;
  S.stockPlatforms = staged.stock;
  S.scan = staged.scan;
  S.romThumbs = new Map();
  const entry = workspace.remember(file, 'bw', identity, existing);
  if (entry.queue) {
    const { picks, tab, slots, platforms, donor } = entry.queue;
    S.picks = picks;
    // Queues saved before custom discs existed have no container for them yet.
    S.picks.platformCustoms ||= {};
    appearanceDraft=Object.create(null);
    // External donors already retain only copied models. The source CRC is
    // checked above before restoring its verified donor and selections.
    if (donor) S.stockPlatforms = donor;
    S.tab = tab === 'dev' && !S.dev ? 'surf' : tab;
    S.selSlots = new Set(slots);
    S.selPlatforms = new Set(platforms);
    S.filter = S.filters[S.tab] ??= { q: '', by: '' };
  }
  romThumbTimer = setTimeout(renderRomThumbs, 50);
  return true;
}
async function openRomFile(file, existing = null) {
  if (!file || switchingRom || exportingBW || regional.isLocked()) return;
  if (/\.(zip|7z|rar)$/i.test(file.name)) { toast(t('zipFirst'), 'bad'); return; }
  if (!existing && !workspace.hasRoom()) { toast(xt('workspaceFull'), 'warn'); return; }
  const previous = workspace.current();
  rememberQueue();
  switchingRom = true;
  renderWorkspacePanels();
  busy(t('openRom') + '…');
  try {
    await tick();
    const opened = await loadWorkspaceFile(file, existing, previous);
    if (!opened && previous && !workspace.current()) await loadWorkspaceFile(previous.file, previous, null);
  } catch (error) {
    toast(error.message || String(error), 'bad');
    if (previous && !workspace.current()) {
      try { await loadWorkspaceFile(previous.file, previous, null); }
      catch { toast(xt('romChanged'), 'warn'); }
    }
  } finally {
    switchingRom = false;
    busy('');
    regional.finishBW();
    renderRom(); renderPanel();
    renderWorkspacePanels();
    await refreshChanges({ remember: false });
  }
}

/** Small renders of what each battle type shows in the opened ROM (rendered locally, nothing shipped). */
async function renderRomThumbs() {
  const romNow = S.rom;
  if (!romNow) return;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:180px';
  document.body.appendChild(canvas);
  let v;
  try { v = new ModelViewer(canvas, { interactive: false }); } catch { canvas.remove(); return; }
  for (const s of S.lib.battle.slots) {
    if (S.rom !== romNow) break;
    const st = S.scan.battle[s.model];
    if (st !== 'original' && st !== 'custom') continue;
    try {
      const m = romMember(S.lib.battle.path, s.model), a = romMember(S.lib.battle.path, s.anim);
      v.show(loadModel(m, a && rom.magic(a) === 'BCA0' ? a : null), 'scene');
      S.romThumbs.set(s.model, canvas.toDataURL('image/jpeg', 0.8));
    } catch { /* leave text */ }
    await new Promise((r) => setTimeout(r, 0));
  }
  v.destroy(); canvas.remove();
  if (S.tab === 'battle' && S.rom === romNow) renderPanel();
}

function scanLabel(cat) {
  if (cat === 'fly' && regional?.flyInstalled()) return { text: L(regional.flyItem().name), mod: true };
  const v = S.scan?.items[cat];
  if (!v || v === 'unknown') return { text: cat === 'platforms' && S.rom?.platformProfile.valid.length ? t('bpUnknown') : '—', mod: false };
  if (v === 'original') return { text: t('original'), mod: false };
  if (v === 'mixed') return { text: t('bpMixed'), mod: true };
  if (v === 'custom') return { text: t('custom'), mod: true };
  return { text: L(S.lib.items.find((x) => x.id === v)?.name), mod: true };
}

function renderRom() {
  const el = $('romCard');
  if (!S.rom) {
    el.innerHTML = `<div class="drop" id="romDrop" tabindex="0" role="button">${icon('cart', 'cart')}<b>${esc(t('dropRom'))}</b><p>${esc(t('dropRomSub'))}</p><span class="primary">${esc(t('openRom'))}</span></div>`;
    const d = $('romDrop');
    d.onclick = pickRom; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') pickRom(); };
    dropTarget(d, (files) => openRomFile(files.find((f) => /\.(nds|gba)$/i.test(f.name)) || files[0]));
    return;
  }
  const openDetails = el.querySelector('.rom-summary')?.open ?? !matchMedia('(max-width: 650px)').matches;
  const { info, name } = S.rom;
  const game = info.game ? info.game.name : info.title;
  const langName = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', ja: '日本語', ko: '한국어' }[info.lang] || info.code;
  const isWhite = info.code.startsWith('IRA') || info.code.startsWith('IRD');
  const battleMods = S.scan ? Object.values(S.scan.battle).filter((v) => v !== 'original').length : 0;
  el.innerHTML = `
    <div class="rom-title"><div class="rom-badge ${isWhite ? 'white' : 'black'}">${isWhite ? 'W' : 'B'}</div>
      <div style="min-width:0"><div class="rom-name">${esc(game)}</div><div class="rom-file" title="${esc(name)}">${esc(name)}</div></div></div>
    <div class="rom-state">${info.clean ? `<span class="pill ok">${icon('check')}${esc(t('clean'))}</span>` : `<span class="pill info">${esc(t('modified'))}</span>`}
      ${!info.supported ? `<div class="callout">${icon('warn')}<span>${esc(t('unknownGame'))}</span></div>` : ''}</div>
    <details class="rom-summary" ${openDetails ? 'open' : ''}><summary>${esc(xt('romDetails'))}</summary><dl class="facts"><dt>${esc(t('code'))}</dt><dd>${esc(info.code)} · ${esc(langName)}</dd><dt>CRC32</dt><dd>${esc(info.crc)}</dd><dt>${esc(t('size'))}</dt><dd>${mb(info.size)} · ${info.files} ${esc(t('files'))}</dd></dl>
    <div class="now"><h4>${esc(t('nowInRom'))}</h4><ul>
      ${S.lib.categories.filter((c) => c.pick === 'one').map((c) => { const s = scanLabel(c.id); return `<li><span>${esc(L(c.name))}</span><span class="${s.mod ? 'is-mod' : ''}">${esc(s.text)}</span></li>`; }).join('')}
      <li><span>${esc(L(S.lib.categories.find((c) => c.id === 'battle').name))}</span><span class="${battleMods ? 'is-mod' : ''}">${battleMods ? `${battleMods} / 25 ${esc(t('slotsCount'))}` : esc(t('original'))}</span></li>
    </ul></div>
    </details><div class="row" style="margin-top:12px"><button class="ghost small" id="changeRom">${esc(xt('addRom'))}</button></div>`;
  $('changeRom').onclick = pickRom;
}
async function pickRom() { const [f] = await platform.pickFiles({ accept: '.nds,.gba' }); if (f) openRomFile(f); }

function dropTarget(el, onFiles) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async (e) => {
    e.preventDefault(); e.stopPropagation(); el.classList.remove('over');
    onFiles(await filesFromDrop(e.dataTransfer));
  });
}
async function filesFromDrop(dt) {
  const out = [];
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...dt.files];
  const walk = (entry, prefix) => new Promise((resolve) => {
    if (entry.isFile) entry.file((f) => { f.relPath = prefix + f.name; out.push(f); resolve(); }, () => resolve());
    else if (entry.isDirectory) {
      const r = entry.createReader(); const all = [];
      const read = () => r.readEntries(async (es) => { if (!es.length) { for (const x of all) await walk(x, prefix + entry.name + '/'); resolve(); } else { all.push(...es); read(); } }, () => resolve());
      read();
    } else resolve();
  });
  for (const e of entries) await walk(e, '');
  return out;
}

// ---------------------------------------------------------------- tabs & panels
// archived items / scenes and hidden categories only show in dev mode
const shown = (x) => !x.archived || !!S.dev;
const visibleCats = () => S.lib.categories.filter((c) => !c.hidden || S.dev);
const visiblePresets = () => (S.lib.presets || []).filter((p) => !p.hidden || S.dev);
function renderTabs() {
  const used = new Set([...Object.keys(S.picks.items), ...(S.picks.effects?.hideWind ? ['fly'] : []), ...(Object.keys(S.picks.battle).length ? ['battle'] : []),
    ...(Object.keys(S.picks.platforms).length ? ['platforms'] : []), ...(S.picks.custom.length ? ['import'] : [])]);
  const tabs = [{id:'overview',label:L(discoveryLabels.overview),icon:'box'}, { id:'presets', label:ft('presetsLoadouts'), icon:'star' },
    ...visibleCats().map(c => ({ id:c.id, label:L(c.name), icon:c.icon, used:used.has(c.id) }))];
  if (S.dev) tabs.push({ id:'dev', label:'Dev', icon:'box' });
  tabs.push({ id:'import', label:t('yourFiles'), icon:'upload', used:used.has('import') });
  const nav = $('tabs');
  const focused = nav.contains(document.activeElement) && document.activeElement?.dataset.tab;
  nav.classList.add('category-nav');
  nav.setAttribute('aria-label', xt('nav'));
  nav.innerHTML = categoryButtons(tabs, S.tab, { esc, icon });
  const focusTab = id => nav.querySelector(`[data-tab="${CSS.escape(id)}"]`)?.focus({ preventScroll:true });
  for (const button of nav.querySelectorAll('button[data-tab]')) button.onclick = () => {
    S.tab = button.dataset.tab;
    S.filter = S.filters[S.tab] ??= { q:'', by:'' };
    renderPanel();
    focusTab(S.tab);
  };
  if (focused) focusTab(focused);
}

function renderAnnouncements() {
  const host = $('catalogAnnouncements');
  host.replaceChildren(...(S.lib.experience?.announcements || []).map(message => {
    const line = document.createElement('p');
    line.textContent = L(message);
    return line;
  }));
  host.hidden = !host.childElementCount;
}

function renderOverview(head,body){
 head.innerHTML='<div><h2>'+esc(L(discoveryLabels.overview))+'</h2><p>'+esc(L(discoveryLabels.overviewHint))+'</p></div>';
 const cats=visibleCats().map(c=>({id:c.id,name:L(c.name),hint:L(c.hint),icon:c.icon,
 count:c.id==='townmap'?1:c.id==='battle'?S.lib.battle.scenes.filter(shown).length:c.id==='platforms'?(S.lib.platforms?.models||[]).filter(shown).length:S.lib.items.filter(i=>i.cat===c.id&&shown(i)).length}));

 const recent=[];
 for(const cat of cats){
   const entries=cat.id==='battle'?S.lib.battle.scenes:cat.id==='platforms'?(S.lib.platforms?.models||[]):S.lib.items.filter(i=>i.cat===cat.id);
   const changed=entries.filter(shown).map(a=>({a,meta:catalogMetadata(a.id),status:activityStatus(catalogMetadata(a.id))})).filter(x=>x.status);
   const n=changed.filter(x=>x.status==='new').length,u=changed.length-n;
   cat.activity=[n?n+' '+L(discoveryLabels.new):'',u?u+' '+L(discoveryLabels.updated):''].filter(Boolean).join(' · ');
   for(const x of changed)recent.push({...x,tab:cat.id,date:x.status==='new'?x.meta.added:x.meta.updated});
 }
 recent.sort((a,b)=>b.date.localeCompare(a.date)||String(L(a.a.name)).localeCompare(String(L(b.a.name))));
 const news=recent.length?'<section class="panel catalog-news"><h3>'+esc(L(discoveryLabels.whatsNew))+'</h3><div class="catalog-news-list">'+recent.slice(0,12).map(x=>'<button type="button" class="ghost small" data-overview-tab="'+esc(x.tab)+'" data-news-status="'+esc(x.status)+'"><span>'+esc(L(x.a.name))+'</span><span class="discovery-badge discovery-'+x.status+'">'+esc(L(discoveryLabels[x.status]))+'</span><small>'+esc(x.date)+'</small></button>').join('')+'</div></section>':'';
 cats.push({id:'presets',name:ft('presetsLoadouts'),icon:'star'},{id:'import',name:t('yourFiles'),icon:'upload'});
 if(S.dev)cats.push({id:'dev',name:'Dev',icon:'box'});
 body.innerHTML=news+overviewHtml(cats,L,esc,icon)+'<p class="fine">'+esc(L(discoveryLabels.info))+'</p>';
 for(const b of body.querySelectorAll('[data-overview-tab]'))b.onclick=()=>{document.querySelector('[data-tab="'+CSS.escape(b.dataset.overviewTab)+'"]')?.click();if(b.dataset.newsStatus&&S.tab===b.dataset.overviewTab){S.filter.activity=b.dataset.newsStatus;renderPanel();}};
}

function renderPanel(keepScroll = false) {
  // Replacing the panel's markup sends its scroll offset back to 0 on its own, so an explicit
  // "keep my place" has to be saved before the redraw and put back afterwards.
  const holder = $('panel');
  const keepTop = keepScroll && holder ? holder.scrollTop : 0;
  const keepLeft = keepScroll && holder ? holder.scrollLeft : 0;
  renderPanelInto(keepScroll);
  if (keepScroll && holder) { holder.scrollTop = keepTop; holder.scrollLeft = keepLeft; }
}

function renderPanelInto(keepScroll = false) {
  renderAnnouncements();
  platformPhotoObserver?.disconnect();
  backgroundPhotoObserver?.disconnect();
  appearancePhotoObserver?.disconnect();
  renderTabs();
  const head = $('catHead'), body = $('panel');
  if (!keepScroll) body.scrollTop = 0;
  if(S.tab==='overview'){renderOverview(head,body);return;}
  if (S.tab === 'import') { renderImport(head, body); return; }
  if (S.tab === 'dev') { if (S.dev) S.dev.render(head, body); else { S.tab = 'surf'; renderPanel(); } return; }
  if (S.tab === 'presets') {
    head.innerHTML = `<div><h2>${esc(ft('presetsLoadouts'))}</h2></div>`;
    loadouts.render(body, 'bw', official => {
      head.querySelector('.dev-ctx')?.remove();
      renderPresets(official);
      renderCommunity(official, 'bw');
      S.dev?.decorate('presets', head, official);
    });
    return;
  }
  const cat = S.lib.categories.find((c) => c.id === S.tab);
  if (!cat) { S.tab = visibleCats()[0]?.id || 'import'; renderPanel(); return; }
  const orig = CAT_ORIG[cat.id];
  const catHint = cat.hint ? L(cat.hint) : '';
  const catTarget = cat.hideTarget ? '' : cat.target;
  head.innerHTML = `<div><h2>${esc(L(cat.name))}</h2>${catHint ? `<p>${esc(catHint)}</p>` : ''}${catTarget ? `<div class="tech">${esc(catTarget)}</div>` : ''}</div>
    ${S.rom && (orig || cat.id === 'battle') ? `<button class="ghost small" id="prevOrig">${icon('eye')}${esc(t('previewOriginal'))}</button>` : ''}`;
  if ($('prevOrig')) $('prevOrig').onclick = () => {
    if (cat.id === 'battle') { const m = [...S.selSlots][0] ?? 34; previewRomSlot(m); return; }
    previewRomMember(() => L(cat.name), orig.path, orig.model, orig.anim, cat.id === 'battle' ? 'scene' : 'object');
  };
  if (cat.id === 'platforms') {
    platformPicker(body, { S, esc, icon, updated: updatePlatformPanel, ask, chooseDonor: choosePlatformDonor,
      preview: previewPlatform, thumb: thumbHtml, needRom: () => needsRom(body),
      hasThumb: id => S.lib.thumbs?.includes(id) || !!S.dev?.thumbUrl(id), filterBar, filterKey, xt, attribution });
    wireFilter(body);
    wireBpd(body);
    loadVisiblePlatformPictures(body);
    S.dev?.decorate(cat.id, head, body);
    return;
  }
  if (cat.id === 'battle') { renderBattle(body); S.dev?.decorate('battle', head, body); return; }
  if (cat.id === 'townmap') { renderTownMapPanel(head, body); S.dev?.decorate('townmap', head, body); return; }
  let items = S.lib.items.filter((x) => x.cat === cat.id && shown(x));
  items=groupedSurfItems(S.lib,items,S.picks.items[cat.id],appearanceDraft);
  if (cat.id === 'fly' && regional) items.push(regional.flyItem());
  const isHm = cat.id === 'hmbg';
  const cardsHtml = items.map((it) => itemCard(it, cat)).join('');
  const libraryHtml = cat.id === 'world' && cardsHtml
    ? battleGroup('world:statues', L({ en: 'Victory Road statues', zh: '冠军之路雕像', es: 'Estatuas de la Calle Victoria' }), cardsHtml, items.length, esc, '', '', true)
    : `<div class="grid">${cardsHtml}</div>`;
  body.innerHTML = `${filterBar(items)}${cat.id==='surf'?surfPlatHtml():''}${cat.id==='fly' ? `<section class="panel"><label><input id="hideWind" type="checkbox" ${S.picks.effects?.hideWind?'checked':''}> ${esc(appearanceLabel('wind'))}</label><p class="fine">${esc(appearanceLabel('windHint'))}</p><button id="previewWind" class="ghost small" ${!S.rom||!S.picks.effects?.hideWind?'disabled':''}>${esc(appearanceLabel('previewWind'))}</button></section>`:''}${libraryHtml}<p class="muted" id="fempty" hidden>${esc(t('noMatch'))}</p>${isHm ? a115Html() : ''}`;
  wireFilter(body);
  if (cat.id === 'surf') wireSurfPlat(body);
  if (isHm) wireA115(body);
  const wind=body.querySelector('#hideWind');
  if(wind) wind.onchange=async()=>{ if(wind.checked){S.picks.effects={hideWind:true};if(S.picks.items.fly==='fly-no-effects')delete S.picks.items.fly;}else delete S.picks.effects;renderPanel();await refreshChanges(); };
  const windPreview=body.querySelector('#previewWind');
  if(windPreview)windPreview.onclick=async()=>{try{const planned=await makePlan(S.picks,S.lib,platformContext(),S.rom);const effect=planned.find(c=>c.key==='effect:hide-wind');const model=effect?.expected.find(w=>w.member===58)?.data;if(!model)throw Error(t('windPreviewMissing'));let anim=romMember('a/1/1/5',60);for(const c of planned)for(const w of c.writes)if(w.path==='a/1/1/5'&&w.member===60)anim=w.data;openViewer({title:appearanceLabel('wind'),titleFn:()=>appearanceLabel('wind'),model,anim,kind:'object',original:{model:romMember('a/1/1/5',58),anim:romMember('a/1/1/5',60)},fileBase:'fly-hide-wind'});}catch(e){toast(e.message,'bad');}};
  for (const c of body.querySelectorAll('.card')) {
    c.onkeydown = event => {
      if (event.target === c && [' ', 'Enter'].includes(event.key)) { event.preventDefault(); c.click(); }
    };
    c.onclick = (e) => { if (e.target.closest('.peek,[data-appearance-form],[data-tone-item]')) return; toggleItem(cat.id, c.dataset.id); };
    c.querySelector('.peek')?.addEventListener('click', (e) => { e.stopPropagation(); previewItem(c.dataset.id); });
  }
  for(const button of body.querySelectorAll('[data-appearance-form]'))button.onclick=e=>{
    e.stopPropagation();const id=button.dataset.appearanceForm,g=groupFor(S.lib,id);if(!g)return;
    appearanceDraft[g.base]=id;
    const selected=S.picks.items[cat.id];
    if(selected!==id){S.picks.items[cat.id]=id;void refreshChanges();}
    const scroll=$('panel').scrollTop;renderPanel();$('panel').scrollTop=scroll;
  };
  for(const button of body.querySelectorAll('[data-tone-item]'))button.onclick=e=>{
    e.stopPropagation();void openTonePanel(button.dataset.toneItem);
  };
  S.dev?.decorate(cat.id, head, body);
  body.querySelector('[data-id="fly-no-effects"] .dev-pen')?.remove();
  if (cat.id === 'fly') regional?.renderFlyThumb(body);
  loadAppearancePhotos(body);
}

function renderTownMapPanel(head, body) {
  const cat = S.lib.categories.find((c) => c.id === 'townmap');
  head.innerHTML = `<div><h2>${esc(L(cat.name))}</h2></div>`;
  const notice = (msg) => {
    body.innerHTML = `<section class="panel tm-empty"><p class="muted">${esc(msg)}</p></section>`;
  };
  if (!S.rom) { notice(PICK_LANG({ zh: '请先打开黑白 ROM，再修改城镇路线图。', en: 'Open a Black/White ROM first to edit its town map.', es: 'Abre primero un ROM de Blanco/Negro para editar su mapa de rutas.' })); return; }
  if (!S.town || S.townSource !== S.rom) {
    try {
      S.town = inspectTownMap(S.rom.bytes, 'bw');
      S.townSource = S.rom;
    } catch (e) {
      notice(PICK_LANG({ zh: '这个 ROM 里找不到可修改的黑白城镇路线图文件。', en: 'This ROM has no editable Black/White town map archive.', es: 'Este ROM no tiene el archivo editable del mapa de rutas de Blanco/Negro.' }));
      return;
    }
  }
  body.innerHTML = `<div id="townMapHost"></div>`;
  mountTownMap(body.querySelector('#townMapHost'), {
    state: S.town, getLang, toast, saveBytes,
    onChange: (next) => { S.town = next; void refreshChanges(); },
  });
}
const PICK_LANG = (o) => o[getLang()] || o.zh;

function thumbHtml(id, glyph) {
  const draft = S.dev?.thumbUrl(id);
  if (draft) return `<img src="${draft}" alt="" loading="lazy" data-glyph="${glyph}">`;
  if (S.lib.thumbs && !S.lib.thumbs.includes(id)) return icon(glyph, 'glyph');
  return `<img src="library/previews/${esc(id)}.jpg" alt="" loading="lazy" data-glyph="${glyph}">`;
}
// missing preview images → category glyph (CSP-safe, no inline handlers)
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img?.tagName === 'IMG' && img.dataset.glyph) { const span = document.createElement('span'); span.innerHTML = icon(img.dataset.glyph, 'glyph'); img.replaceWith(span.firstChild); }
}, true);

// ---- library filter (search + creator); hides cards in place so typing keeps focus
const filterKey = (x) => [x.name?.en, x.name?.zh, x.name?.es, x.by, x.desc?.en].filter(Boolean).join(' ').toLowerCase();
function filterBar(list) {
  const controls = new Set(S.lib.experience?.filters?.[S.tab] ?? catalogFilterKeys(S.tab));
  for(const key of ['activity','verification',...(S.tab==='surf'?['appearance']:[])])controls.add(key);
  for (const key of Object.keys(S.filter)) if (key !== 'q' && !controls.has(key)) delete S.filter[key];
  const people = [...new Set(list.map(x => x.by).filter(Boolean))].sort();
  if (S.filter.by && !people.includes(S.filter.by)) S.filter.by = '';
  const select = (key, label, options) => !controls.has(key) ? '' : `<label class="catalog-filter">${esc(label)}
    <select data-filter="${key}">${options.map(([value, name]) =>
      `<option value="${esc(value)}" ${(S.filter[key] || '') === value ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`;
  const all = ['', xt('all')];
  const check = (key, disabled = false) => !controls.has(key) ? '' : `<label class="catalog-filter"><input type="checkbox" data-filter="${key}"
    ${S.filter[key] ? 'checked' : ''} ${disabled ? 'disabled' : ''}> ${esc(xt(key))}</label>`;
  const modelNumbers = [...new Set(list.map(platformModelMember).filter(n => n !== null))].sort((a,b) => a - b);
  const variants = [...new Set(list.map(platformModelVariant).filter(Boolean))].sort();
  if (!S.selPlatforms.size) S.filter.compatibleOnly = false;
  return `<div class="filter-bar"><input type="search" id="fq" placeholder="${esc(t('search'))}" value="${esc(S.filter.q)}" aria-label="${esc(t('search'))}">
    ${densityControl(L,esc)}<span class="muted" id="fcount" role="status"></span>
    <details class="advanced-filters"${Object.entries(S.filter).some(([k,v])=>k!=='q'&&v)?' open':''}><summary>${esc(L(discoveryLabels.filters))}</summary><div class="advanced-filter-options">
    ${select('by', t('by'), [['', t('everyone')], ...people.map(p => [p, authorName(p)])])}
    ${select('source', xt('source'), [all, ...['team','community','unknown'].map(key => [key, xt(key)])])}
    ${select('order', xt('order'), [['',xt('defaultOrder')],['name',xt('nameOrder')],['added',xt('recentAdded')],['updated',xt('recentUpdated')],['usage',L(discoveryLabels.most)]])}
    ${select('activity',L(discoveryLabels.discovery),[all,['new',L(discoveryLabels.recent)],['updated',L(discoveryLabels.updated)],['used',L(discoveryLabels.used)]])}
    ${select('verification',L(discoveryLabels.verification),[all,['certified',L(discoveryLabels.certified)],['unverified',L(discoveryLabels.unverified)]])}
    ${S.tab==='surf'?select('appearance',L(discoveryLabels.appearance),[all,['variants',L(discoveryLabels.variants)]]):''}
    ${check('selectedOnly')}
    ${S.tab === 'platforms' ? select('kind',xt('kind'),[all,...['individual','complete','partial'].map(key => [key,xt(key)])]) + select('number',xt('modelNumber'),[all,...modelNumbers.map(n => [String(n),String(n).padStart(2,'0')])]) +
      select('variant',xt('variant'),[all,...variants.map(v => [v,v])]) + check('compatibleOnly', !S.selPlatforms.size) : ''}
    ${S.tab === 'battle' ? select('motion',xt('motion'),[all,['static',xt('static')],['animated',xt('animated')]]) : ''}
    <button class="ghost small" id="freset" type="button">${esc(xt('reset'))}</button>
    ${['battle','platforms'].includes(S.tab) ? `<button class="ghost small" data-group-bulk="expand">${esc(xt('expandAll'))}</button>
      <button class="ghost small" data-group-bulk="collapse">${esc(xt('collapseAll'))}</button><button class="ghost small" data-group-bulk="reset">${esc(xt('resetGroups'))}</button>` : ''}</div></details><p class="fine discovery-explainer">${esc(L(discoveryLabels.info))}</p></div>`;
}
function catalogMetadata(id) { return activityMetadata(S.lib,id); }
function attribution(id) {
  const { source = 'unknown', added, updated, revision, testing, certification } = catalogMetadata(id) || {};
  if (source === 'unknown') return '';
  const certified = S.certified?.has(id);
  const tooltip = source === 'community' && !certified ? ` title="${esc(xt('communityWarning'))}"` : '';
  const item = S.lib.items.find(item => item.id === id);
  const scene = S.lib.battle.scenes.find(scene => scene.id === id);
  const model = S.lib.platforms?.models.find(model => model.id === id);
  const file = revision && revision.slice(0, 16) + '.nsbmd';
  const exact = file && [scene?.model, model?.file, ...(item?.writes || []).map(write => write.file)].some(ref =>
    ref === file || ref === 'draft:dev/' + file);
  return ` · <span${tooltip}>${esc(xt(source))}</span>` +
    (certified ? ` · <span class="certified" title="${esc(certification.scope + ' · ' + certification.date)}">${esc(xt('teamTested'))}</span>` : '') +
    (!certified && testing === 'author-reported' && exact ? ` · ${esc(xt('authorReported'))}` : '') +
    (added ? ` · ${esc(xt('added'))} ${esc(added)}` : '') + (updated ? ` · ${esc(xt('updated'))} ${esc(updated)}` : '');
}
function applyFilter(body) {
  const f = S.filter, q = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0, total = 0;
  const cardId=c=>c.dataset.id||c.dataset.platformModel||c.dataset.platformSet;
  const grids = new Set();
  for (const c of body.querySelectorAll('.card[data-f]')) {
    if (!c.dataset.catalogOrder) c.dataset.catalogOrder = String(total);
    grids.add(c.parentElement);
    total++;
    const id=cardId(c),meta=catalogMetadata(id);
    const status=activityStatus(meta);
    const variants=[...c.querySelectorAll('[data-appearance-form],[data-bg-form]')].map(b=>({button:b,id:b.dataset.appearanceForm||b.dataset.bgForm}));
    for(const v of variants){const state=activityStatus(catalogMetadata(v.id));v.button.dataset.activity=state;}
    const memberStates=(c.dataset.activityMembers||'').split(',').filter(Boolean).map(memberId=>({id:memberId,state:activityStatus(catalogMetadata(memberId))}));
    const variantNew=variants.some(v=>v.id!==id&&v.button.dataset.activity==='new')||memberStates.some(v=>v.id!==id&&v.state==='new');
    const variantUpdated=variants.some(v=>v.id!==id&&v.button.dataset.activity==='updated')||memberStates.some(v=>v.id!==id&&v.state==='updated');
    c.dataset.activity=status||(variantNew?'new-variant':variantUpdated?'updated':'');
    const host=c.querySelector('.meta');if(host){let b=host.querySelector('.discovery-meta');if(!b){b=document.createElement('div');b.className='discovery-meta';host.append(b);}b.innerHTML=badges(id,meta,L,esc)+(!status&&variantNew?'<span class="discovery-badge discovery-new">'+esc(L(discoveryLabels.newVariant))+'</span>':!status&&variantUpdated?'<span class="discovery-badge discovery-updated">'+esc(L(discoveryLabels.updated))+'</span>':'');b.hidden=!b.innerHTML;}
    c.hidden = !((!f.activity||(f.activity==='new'?status==='new'||variantNew:f.activity==='updated'?status==='updated'||variantUpdated:usage(id)>0)) && (!f.verification||(f.verification==='certified'?S.certified?.has(id):!S.certified?.has(id))) && (!f.appearance||!!groupFor(S.lib,id)) && (!f.by || c.dataset.by === f.by) &&
      (!f.source || (catalogMetadata(c.dataset.id || c.dataset.platformModel || c.dataset.platformSet)?.source || 'unknown') === f.source) &&
      (!f.selectedOnly || c.classList.contains('sel')) && (!f.compatibleOnly || c.dataset.compatible === 'true') &&
      (!f.kind || c.dataset.kind === f.kind) && (!f.number || c.dataset.number === f.number) && (!f.variant || c.dataset.variant === f.variant) &&
      (!f.motion || c.dataset.motion === f.motion) && q.every(w => c.dataset.f.includes(w)));
    if (!c.hidden) shown++;
  }
  for (const grid of grids) {
    const cards = [...grid.children].filter(card => card.dataset.catalogOrder !== undefined);
    const dateFor = card => catalogMetadata(card.dataset.id || card.dataset.platformModel || card.dataset.platformSet)?.[f.order] || '';
    const sorted = cards.slice().sort((a, b) => {
      if(f.order==='usage')return usage(cardId(b))-usage(cardId(a))||Number(a.dataset.catalogOrder)-Number(b.dataset.catalogOrder);
      if (f.order === 'name') return a.querySelector('.name').textContent.trim()
        .localeCompare(b.querySelector('.name').textContent.trim(), document.documentElement.lang);
      const dates = ['added', 'updated'].includes(f.order) ? dateFor(b).localeCompare(dateFor(a)) : 0;
      return dates || Number(a.dataset.catalogOrder) - Number(b.dataset.catalogOrder);
    });
    if (cards.some((card, index) => card !== sorted[index])) grid.append(...sorted);
  }
  for(const group of body.querySelectorAll('[data-catalog-group]')){
    const cards=[...group.querySelectorAll('.card[data-activity]')];
    const n=cards.filter(c=>['new','new-variant'].includes(c.dataset.activity)).length,u=cards.filter(c=>c.dataset.activity==='updated').length;
    const summary=group.querySelector('summary');let label=summary.querySelector('.group-activity');
    if(!label){label=document.createElement('span');label.className='group-activity';summary.querySelector('[data-group-count]').after(label);}
    label.textContent=[n?n+' '+L(discoveryLabels.new):'',u?u+' '+L(discoveryLabels.updated):''].filter(Boolean).join(' · ');label.hidden=!label.textContent;
  }
  const criteria = Object.entries(f).filter(([key, value]) => key !== 'order' && (key === 'q' ? q.length : value));
  updateBattleGroups(body, criteria.length ? JSON.stringify(criteria.sort()) : '');
  const n = $('fcount'); if (n) n.textContent = `${shown} / ${total}`;
  const e = $('fempty'); if (e) e.hidden = shown > 0;
}
function wireFilter(body) {
  const q = $('fq'); if (!q) return;
  wireBattleGroups(body);
  q.oninput = () => { S.filter.q = q.value; applyFilter(body); };
  for (const input of body.querySelectorAll('[data-filter]')) input.onchange = () => {
    S.filter[input.dataset.filter] = input.type === 'checkbox' ? input.checked : input.value;
    applyFilter(body);
  };
  $('freset').onclick = () => {
    if (S.tab === 'platforms' && S.platformFamily) {
      S.platformFamily = '';
      S.filters[S.tab] = { q: '', by: '' };
      renderPanel();
      $('fq')?.focus({ preventScroll: true });
      return;
    }
    for (const key of Object.keys(S.filter)) delete S.filter[key];
    S.filter.q = q.value = '';
    for (const input of body.querySelectorAll('[data-filter]')) {
      if (input.type === 'checkbox') input.checked = false;
      else input.selectedIndex = 0;
    }
    applyFilter(body);
    q.focus();
  };
  applyFilter(body);
}

function appearanceControls(it){
 const g=groupFor(S.lib,it.id);
 const forms=g?[{id:g.base,name:{en:'Normal',es:'Normal',zh:'普通'}},...g.variants]:[];
 const seg=forms.length?`<div class="seg" aria-label="${esc(toneLabel('appearance'))}">${forms.map(v=>`<button type="button" class="${it.id===v.id?'on':''}" aria-pressed="${it.id===v.id}" data-appearance-form="${esc(v.id)}">${esc(L(v.name))}</button>`).join('')}</div>`:'';
 const tone=toneEligible(it)?`<button type="button" class="tone-btn" data-tone-item="${esc(it.id)}" title="${esc(toneLabel('buttonHint'))}"><span class="tone-dot" aria-hidden="true"></span>${esc(toneLabel('button'))}</button>`:'';
 return seg||tone?`<div class="appearance-row">${seg}${tone}</div>`:'';
}
function itemCard(it, cat) {
  const sel = S.picks.items[cat.id] === it.id;
  const inRom = it.id === 'fly-no-effects' ? regional?.flyInstalled() : S.scan?.items[cat.id] === it.id;
  return `<div class="card ${sel ? 'sel' : ''}" data-id="${esc(it.id)}" data-f="${esc(filterKey(it))}" data-by="${esc(it.by)}" role="button" tabindex="0" aria-pressed="${sel}">
    <div class="thumb" ${it.virtualOf?`data-appearance-photo="${esc(it.id)}"`:''}>${it.virtualOf?icon(cat.icon,'glyph'):thumbHtml(it.id, cat.icon)}
      <div class="flag">${sel ? `<span class="pill sel">${icon('check')}${esc(t('selected'))}</span>` : ''}${inRom ? `<span class="pill in">${esc(t('installed'))}</span>` : ''}${toneEligible(it) && toneStates.has(it.id) ? `<span class="pill tone">${esc(toneLabel('applied'))}</span>` : ''}${it.archived ? `<span class="pill">${esc(t('archived'))}</span>` : ''}</div>
      ${it.view ? `<button class="peek" title="${esc(t('preview'))}" aria-label="${esc(t('preview'))}">${icon('eye')}</button>` : ''}</div>
    <div class="meta"><div class="name">${esc(L(it.name))}</div><div class="by">${esc(t('by'))} ${esc(authorName(it.by))}${attribution(it.id)}</div>
      ${it.desc ? `<div class="note">${esc(L(it.desc))}</div>` : ''}
      ${it.linked ? `<div class="note">${icon('box')} ${esc(L(it.linked))}</div>` : ''}${appearanceControls(it)}</div></div>`;
}

async function toggleItem(cat, id) {
  const scroll = $('panel').scrollTop;
  const focused = document.activeElement?.dataset.id === id;
  if (S.picks.items[cat] === id) delete S.picks.items[cat]; else { if(cat==='surf') S.picks.custom=S.picks.custom.filter((x)=>!x.surfPlat); S.picks.items[cat] = id; if(id==='fly-no-effects') delete S.picks.effects; const group=groupFor(S.lib,id);if(group)appearanceDraft[group.base]=id; }
  renderPanel();
  $('panel').scrollTop = scroll;
  if (focused) $('panel').querySelector(`[data-id="${CSS.escape(id)}"]:not([hidden])`)?.focus({ preventScroll: true });
  await refreshChanges();
}

// ---------------------------------------------------------------- battle backgrounds
const sceneById = (id) => S.lib.battle.scenes.find((x) => x.id === id);
const slotName = (m) => L(S.lib.battle.slots.find((s) => s.model === m)?.name);
/** Slots whose animation was broken by PokeMMO's battle-camera update: 58 (Unova forest) and 60 (caves). */
const PROTECTED_SLOTS = [58, 60];
/** A scene counts as animated when it carries a skeletal animation and is not a model-only swap. */
const isAnimated = (s) => !!(s?.anim && !s.modelOnly);
/* Only backgrounds that ship both versions (scene.modes) expose the Animated / Static switch.
 * Everything else keeps the global Model + animation / Model only setting. */
const canSwitchModes = (s) => !!(Array.isArray(s?.modes) && s.modes.includes('static') && isAnimated(s));
const sceneModeOf = (s) => (canSwitchModes(s) ? (S.sceneMode[s.id] || 'both') : (isAnimated(s) ? S.battleMode : 'model'));
const slotList = (arr) => arr.map((m) => `${m} ${L(S.lib.battle.slots.find((s) => s.model === m)?.name) || ''}`).join(' · ');

// Advisory environment matches, not verified PokeMMO runtime mapping. Native creator mappings take precedence.
const SCENE_SUGGESTIONS = {
  "gn6-05-grassland": [34, 46, 47, 48, 49],
  "gn6-06-night-grassland": [34, 46, 47, 48, 49],
  "gn6-07-grass-field-spring": [
    46
  ],
  "gn6-08-grass-field-summer": [
    47
  ],
  "gn6-09-grass-field-autumn": [
    48
  ],
  "gn6-10-grass-field-winter": [
    49
  ],
  "bg-simple-spring": [
    46
  ],
  "bg-simple-summer": [
    47
  ],
  "bg-simple-autumn": [
    48
  ],
  "bg-simple-winter": [
    49
  ],
  "gn6-04-forest": [
    58
  ],
  "gn6-01-ice-cave": [
    54,
    60
  ],
  "gn6-02-humid-cave": [
    54,
    60
  ],
  "gn6-03-earth-cave": [
    54,
    60
  ],
  "gn6-11-desert": [
    66
  ],
  "gn6-12-desert-oras": [
    66
  ],
  "gn6-13-beach": [
    44
  ],
  "gn6-14-night-beach": [
    44
  ],
  "gn6-15-sea-surface-oras": [
    44,
    62
  ],
  "gn6-16-deep-sea": [
    62
  ],
  "gn6-17-city": [
    64
  ],
  "gn6-18-night-city": [
    64
  ],
  "gn6-19-aquacorde-town": [
    64
  ],
  "gn6-20-battle-maison": [
    64
  ],
  "gn6-22-korrina-gym": [
    64
  ],
  "gn6-23-wallace-gym": [
    64
  ],
  "bg-paldea-field": [
    34
  ],
  "bg-blue-pvp": [
    64
  ],
  "bg-bw2-normal-gym": [
    64
  ],
  "bg-red-battle-room": [
    64
  ],
  "bg-blue-battle-room": [
    64
  ],
  "bg-champion-training": [
    64
  ],
  "bg-champion": [
    64
  ],
  "bg-pwt": [
    64
  ],
  "bg-dragonspiral-rayquaza": [
    38
  ],
  "bg-skyarrow-kyogre": [
    62
  ]
};
function sceneDestinations(scene) {
  const members = scene.native?.length ? scene.native : SCENE_SUGGESTIONS[scene.id] || [];
  return [...new Set(members)].filter(m => S.lib.battle.slots.some(s => s.model === m));
}
function battleGuidanceLabel(scene) {
  return scene.native?.length ? L({en:'Creator destinations',zh:'作者指定场景',es:'Destinos del autor'}) : L({en:'Suggested visual match',zh:'建议的视觉搭配',es:'Coincidencia visual sugerida'});
}
function renderBattle(body) {
  const B = S.lib.battle;
  const allScenes = B.scenes.filter(s=>!s.virtualOf&&shown(s)).map(s=>{
    const form=sceneFormGroup(S.lib,s.id);
    const members=form?form.forms.map(f=>f.id):(shinyByBase.has(s.id)?[s.id,shinyByBase.get(s.id)]:[s.id]);
    const picked=Object.values(S.picks.battle).map(x=>x.scene).find(id=>members.includes(id));
    const chosen=appearanceDraft[s.id]??picked??s.id;
    return sceneById(chosen)||s;
  }).filter((s) => !S.staticOnly || !isAnimated(s));
  const matching = s => [...S.selSlots].every(m => sceneDestinations(s).includes(m));
  const list = S.battleRecommended && S.selSlots.size ? allScenes.filter(matching) : allScenes;
  const isGen6Static = sc => !sc.anim && (/^gn6-/.test(sc.id || '') || /X\/Y|X／Y|XY/.test(`${sc.desc?.zh || ''} ${sc.desc?.en || ''}`));
  const UNOVA_CHAMP = new Set(['bg-e4-ghost', 'bg-e4-dark', 'bg-e4-fighting', 'bg-e4-psychic', 'bg-alder']);
  const OTHER_FIELDS = new Set(['bg-paldea-field', 'bg-red-battle-room', 'bg-blue-battle-room', 'bg-pvz-lawn', 'bg-fish-tank']);
  const subFor = sc => {
    if (sc.group === 'journey') return { id: 'bg-journey', order: 5, title: L({ en: 'Journey', zh: '旅途', es: 'Viaje' }), note: L({ en: 'Fully looping animated battle backgrounds. Caution if prone to motion sickness or 3D discomfort.', zh: '全循环动态战斗背景，晕动症晕3D谨慎使用', es: 'Fundos de combate animados en bucle. Precaución si sufres mareos o incomodidad con el 3D.' }) };
    if (sc.group === 'abstract') return { id: 'bg-abstract', order: 6, title: L({ en: 'Abstract', zh: '抽象', es: 'Abstracto' }) };
    if (sc.group || sc.set) return null;
    if (UNOVA_CHAMP.has(sc.id)) return { id: 'bg-unova-champ', order: 1, title: L({ en: 'Unova Champion & Elite Four', zh: '合众冠军天王背景', es: 'Campeón y Alto Mando de Teselia' }) };
    if (OTHER_FIELDS.has(sc.id)) return { id: 'bg-other', order: 2, title: L({ en: 'Other battle fields', zh: '其他战斗背景', es: 'Otros campos de batalla' }) };
    if (isGen6Static(sc) || sc.id === 'bg-rainbow-meadow') return { id: 'bg-gen6', order: 3, title: L({ en: 'Gen 6 battle fields', zh: '六代战斗背景', es: 'Campos de batalla de la 6.ª gen.' }), note: L({ en: 'X/Y · ORAS · includes Rainbow Meadow', zh: 'X/Y · ORAS · 含彩虹草地', es: 'X/Y · ORAS · incluye Pradera Arcoíris' }) };
    if ((sc.by || '') === 'MaToRiuKo') return { id: 'bg-legend', order: 4, title: L({ en: 'Legendary battle fields', zh: '传说战斗背景', es: 'Campos de batalla legendarios' }) };
    return null;
  };
  const groupFor = sc => {
    const sub = subFor(sc);
    if (sub) return { ...sub, id: `${sub.id}:${sc.by || ''}`, parent: { id: 'bg-creator:' + (sc.by || ''), title: authorName(sc.by) || '—' } };
    if (sc.group === 'pkwd') return { id: 'bg-group:pkwd', title: L({ en: 'Pokéwood stages', zh: '宝可梦好莱坞', es: 'Escenarios de Pokéwood' }), note: L({ en: 'Best at battle view 30 or lower; higher view may expose the stage edges.', zh: '适配战斗视野30以下，战斗视野较高可能会造成场景露馅', es: 'Mejor con vista de combate 30 o menos; una vista mayor puede dejar ver los bordes del escenario.' }) };
    if (sc.group === 'backrooms') return { id: 'bg-group:backrooms', title: L({ en: 'Backrooms', zh: '后室', es: 'Backrooms' }) };
    if (sc.group === 'bw2base') return { id: 'bg-group:bw2base', title: L({ en: 'Black 2 base battle fields', zh: '黑白二基础战斗背景', es: 'Campos base de Negro 2' }), note: L({ en: 'Best at battle view 30 or lower; higher view may expose the stage edges.', zh: '适配战斗视野30以下，战斗视野较高可能会造成场景露馅', es: 'Mejor con vista de combate 30 o menos; una vista mayor puede dejar ver los bordes del escenario.' }) };
    if (sc.set) return { id: 'bg-set:' + sc.set, title: L(B.sets.find(x => x.id === sc.set)?.name) || sc.set };
    return { id: 'bg-creator:' + (sc.by || ''), title: authorName(sc.by) || '—' };
  };
  const selWarn = [...S.selSlots].some((m) => B.slots.find((s) => s.model === m)?.warn);
  body.innerHTML = `
    <div class="battle-bar">
      <div class="seg" id="modeSeg"><button data-m="both" class="${S.battleMode === 'both' ? 'on' : ''}">${esc(t('modeBoth'))}</button><button data-m="model" class="${S.battleMode === 'model' ? 'on' : ''}">${esc(t('modeModel'))}</button></div>
      <span class="muted" style="font-size:12.5px">${esc(t('modeHint'))}</span>
    </div>
    <div class="group-title">${esc(t('slots'))} <span class="muted">— ${esc(t('slotsHint'))}</span>
      <button class="ghost small" id="slotAll">${esc(t('selectAll'))}</button><button class="ghost small" id="slotNone">${esc(t('selectNone'))}</button></div>
    ${selWarn ? `<div class="callout">${icon('warn')}<span>${esc(t('noAnimSlot'))}</span></div>` : ''}
    ${S.staticOnly ? `<div class="callout ok">${icon('box')}<span>${esc(t('staticOnly'))}</span><button class="link" id="staticAll">${esc(t('staticAll'))}</button></div>` : ''}
    <div class="slots">${B.slots.map(slotTile).join('')}</div>
    ${bgtHtml()}
    <div class="group-title">${esc(t('sets'))}</div>
    <div class="row">${B.sets.map((s) => `<button class="secondary small" data-set="${esc(s.id)}">${esc(L(s.name))}</button>`).join('')}</div>
    <div class="group-title" id="battleLibrary">${esc(t('library'))}</div>
    <div class="battle-bar"><button type="button" class="secondary small" id="battleRecommended" aria-pressed="${!!S.battleRecommended}" ${S.selSlots.size ? '' : 'disabled'}>${esc(L({en:S.battleRecommended ? 'Show all backgrounds' : 'Show matching backgrounds',zh:S.battleRecommended ? '显示全部背景' : '显示匹配背景',es:S.battleRecommended ? 'Mostrar todos' : 'Mostrar fondos compatibles visualmente'}))}</button><span class="muted small">${esc(L({en:'Suggestions are aesthetic, not verified location or camera compatibility.',zh:'仅为视觉搭配建议，不代表已验证的地点或镜头兼容性。',es:'Sugerencias estéticas; ubicación y cámara sin verificar.'}))}</span></div>${filterBar(list)}
    ${battleLibraryGroups(list, groupFor, sceneCard, esc, cards =>
      representativeThumbs(cards, scene => ({ id:scene.id, file:scene.model }), id => S.lib.thumbs?.includes(id), thumbHtml, 'mountain'))}<p class="muted" id="fempty" hidden>${esc(t('noMatch'))}</p>`;
  wireFilter(body);
  $('battleRecommended').onclick = () => { S.battleRecommended = !S.battleRecommended; renderPanel(); $('battleLibrary')?.scrollIntoView({block:'start'}); };
  const allBtn = $('staticAll');
  if (allBtn) allBtn.onclick = () => { S.staticOnly = false; renderPanel(true); };
  for (const b of body.querySelectorAll('#modeSeg button')) b.onclick = () => { S.battleMode = b.dataset.m; S.sceneMode = Object.create(null); renderPanel(true); };
  $('slotAll').onclick = () => { if (needsRom()) return; B.slots.forEach((s) => S.selSlots.add(s.model)); renderPanel(true); };
  $('slotNone').onclick = () => { S.selSlots.clear(); renderPanel(true); };
  for (const el of body.querySelectorAll('.slot')) {
    const m = +el.dataset.m;
    el.onkeydown = event => {
      if (event.target === el && [' ', 'Enter'].includes(event.key)) { event.preventDefault(); el.click(); }
    };
    el.onclick = (e) => {
      if (e.target.closest('.clear')) { delete S.picks.battle[m]; renderPanel(true); refreshChanges(); return; }
      if (e.target.closest('.peek')) { previewSlot(m); return; }
      if (needsRom()) return;
      S.selSlots.has(m) ? S.selSlots.delete(m) : S.selSlots.add(m);
      renderPanel(true);
    };
  }
  for (const el of body.querySelectorAll('[data-set]')) el.onclick = () => applySet(el.dataset.set);
  wireBgt();
  loadVisibleBackgroundPictures(body);
  for (const c of body.querySelectorAll('.card')) {
    c.onclick = (e) => { if (e.target.closest('button')) return; assignScene(c.dataset.id); };
    c.onkeydown = event => {
      if (event.target === c && [' ', 'Enter'].includes(event.key)) { event.preventDefault(); c.click(); }
    };
    const suggest = c.querySelector('[data-suggest-slots]');
    if (suggest) suggest.onclick = e => { e.stopPropagation(); if (needsRom()) return; S.selSlots = new Set(sceneDestinations(sceneById(c.dataset.id))); S.battleRecommended = false; renderPanel(true); };
    for(const button of c.querySelectorAll('[data-bg-form]'))button.onclick=e=>{e.stopPropagation();const base=button.dataset.bgBase,form=button.dataset.bgForm;appearanceDraft[base]=form;const group=sceneFormGroup(S.lib,base);const members=(group?group.forms.map(f=>f.id):[base,shinyByBase.get(base)]).filter(Boolean);let touched=false;for(const [slot,a] of Object.entries(S.picks.battle))if(members.includes(a.scene)){S.picks.battle[slot]={...a,scene:form};touched=true;}renderPanel(true);if(touched)void refreshChanges();else if(S.selSlots.size)void assignScene(form);};
    for(const button of c.querySelectorAll('[data-bg-axis]'))button.onclick=e=>{
      e.stopPropagation();
      const base=button.dataset.bgBase,axis=+button.dataset.bgAxis,index=+button.dataset.axisIndex;
      const group=sceneAxesGroup(S.lib,base);if(!group)return;
      const picked=Object.values(S.picks.battle).map(a=>a?.scene).find(id=>group.memberIds.includes(id));
      const current=picked||appearanceDraft[base]||base;
      const at=sceneComboAt(group,current)||[0,0];
      const next=[at[0],at[1]];next[axis]=index;
      const target=group.combos[next[0]][next[1]];
      appearanceDraft[base]=target;
      let touched=false;
      for(const [slot,a] of Object.entries(S.picks.battle))if(group.memberIds.includes(a.scene)){S.picks.battle[slot]={...a,scene:target};touched=true;}
      renderPanel(true);
      if(touched)void refreshChanges();else if(S.selSlots.size)void assignScene(target);
    };
    for (const button of c.querySelectorAll('[data-scene-mode]')) button.onclick = (e) => {
      e.stopPropagation();
      const sid = button.dataset.sceneId, want = button.dataset.sceneMode;
      S.sceneMode[sid] = want;
      let touched = false;
      for (const [slot, a] of Object.entries(S.picks.battle)) if (a && a.scene === sid && a.mode !== want) { S.picks.battle[slot] = { ...a, mode: want }; touched = true; }
      renderPanel(true);
      if (touched) void refreshChanges();
    };
    const bgToneBtn = c.querySelector('[data-bg-tone]');
    if (bgToneBtn) bgToneBtn.onclick = (e) => { e.stopPropagation(); void openBgTone(bgToneBtn.dataset.bgTone, 'color'); };
    const bgImageBtn = c.querySelector('[data-bg-image]');
    if (bgImageBtn) bgImageBtn.onclick = (e) => { e.stopPropagation(); void openBgTone(bgImageBtn.dataset.bgImage, 'image'); };
    c.querySelector('.peek').addEventListener('click', (e) => { e.stopPropagation(); previewScene(c.dataset.id); });
  }
}

function slotTile(s) {
  const a = S.picks.battle[s.model];
  const on = S.selSlots.has(s.model);
  let mini, sub, sceneId;
  if (a) { sceneId = a.scene; mini = thumbHtml(a.scene, 'mountain'); sub = L(sceneById(a.scene)?.name) + (a.mode === 'model' ? ` (${t('sceneModelOnly')})` : ''); }
  else if (S.scan) {
    const v = S.scan.battle[s.model];
    const shot = S.romThumbs?.get(s.model);
    if (v !== 'original' && v !== 'custom') { sceneId = v; mini = thumbHtml(v, 'mountain'); sub = `${t('installed')}: ${L(sceneById(v)?.name)}`; }
    else { mini = shot ? `<img src="${shot}" alt="">` : esc(v === 'original' ? t('original') : t('custom')); sub = `${v === 'original' ? t('original') : t('custom')} · ${t('unchanged')}`; }
  } else { mini = icon('mountain', 'glyph'); sub = t('unchanged'); }
  return battleSlotCard({
    attrs: `data-m="${s.model}"`, selected: on, mini, miniAttrs: sceneId && !S.lib.thumbs?.includes(sceneId) && !S.dev?.thumbUrl(sceneId) && sceneId !== 'bg-transparent' ? `data-background-photo="${esc(sceneId)}"` : '', tick: on ? icon('check') : '',
    clear: a ? `<button class="clear" title="${esc(t('remove'))}">✕</button>` : '',
    warning: s.warn ? `<span class="warn-dot" title="${esc(t('noAnimSlot'))}">${icon('warn')}</span>` : '',
    preview: a || S.rom ? `<button class="peek" title="${esc(t('preview'))}">${icon('eye')}</button>` : '',
    name: esc(`#${s.model} · ${L(s.name)}`), detail: `<span>${esc(sub)}</span>`,
  });
}

function sceneCard(s) {
  const baseId=s.virtualOf||s.id,shinyId=shinyByBase.get(baseId);
  const axes=sceneAxesGroup(S.lib,baseId);
  const form=axes?null:sceneFormGroup(S.lib,baseId);
  const segs=form
    ?form.forms.map((f,i)=>({id:f.id,text:form.buttons==='labels'?(L(f.label)||String.fromCharCode(65+i)):String.fromCharCode(65+i),title:L(f.label)||String.fromCharCode(65+i)}))
    :shinyId?[{id:baseId,text:appearanceLabel('normal'),title:appearanceLabel('normal')},{id:shinyId,text:L(shinyLabelByBase.get(baseId)),title:L(shinyLabelByBase.get(baseId))}]:null;
  const current=segs?.find(x=>x.id===s.id);
  const appliedForm=segs?(Object.values(S.picks.battle).map(a=>a?.scene).find(id=>segs.some(x=>x.id===id))||s.id):null;
  const memberIds=axes?axes.memberIds:segs?segs.map(x=>x.id):[s.id];
  let formControls='';
  if(axes){
    const active=sceneComboAt(axes,s.id)||[0,0];
    formControls=`<div class="scene-axes">${axes.axes.map((axis,ai)=>`<div class="seg forms axis"><span class="axis-name">${esc(L(axis.label))}</span>${axis.values.map((v,vi)=>`<button type="button" class="${active[ai]===vi?'on':''}" aria-pressed="${active[ai]===vi}" data-bg-base="${esc(baseId)}" data-bg-axis="${ai}" data-axis-index="${vi}">${esc(L(v.label))}</button>`).join('')}</div>`).join('')}</div>
      <div class="note" data-axis-label>${esc(axes.axes.map((a,ai)=>L(a.values[active[ai]].label)).join(' · '))}</div>`;
  }else if(segs){
    formControls=`<div class="seg${form?' forms':''}">${segs.map(x=>`<button type="button" class="${appliedForm===x.id?'on':''}" aria-pressed="${appliedForm===x.id}" title="${esc(x.title)}" data-bg-base="${esc(baseId)}" data-bg-form="${esc(x.id)}">${esc(x.text)}</button>`).join('')}</div>
    ${form?`<div class="note" data-form-label>${esc(current?current.title:'')}</div>`:''}`;
  }
  const used = Object.values(S.picks.battle).filter((a) => memberIds.includes(a.scene)).length;
  const activityMembers = axes ? ` data-activity-members="${esc(axes.memberIds.join(','))}"` : '';
  const destinations = sceneDestinations(s);
  const native = destinations.map(m => `#${m} ${slotName(m)}`).filter(Boolean);
  const animated = isAnimated(s);
  const mode = sceneModeOf(s);
  const switchable = canSwitchModes(s);
  const modeSeg = switchable ? `<div class="seg modes" role="group" aria-label="${esc(t('modeBoth'))}"><button type="button" class="${mode === 'both' ? 'on' : ''}" aria-pressed="${mode === 'both'}" data-scene-mode="both" data-scene-id="${esc(s.id)}">${esc(t('modeAnim'))}</button><button type="button" class="${mode === 'model' ? 'on' : ''}" aria-pressed="${mode === 'model'}" data-scene-mode="model" data-scene-id="${esc(s.id)}">${esc(t('modeStatic'))}</button></div>` : '';
  const shownStatic = !animated || (switchable && mode === 'model');
  const bgState = bgToneStates.get(s.id);
  const bgToneApplied = !!(bgState && ((bgState.hues && Object.values(bgState.hues).some((v) => Number(v))) || (bgState.edits && bgState.edits.length)));
  const bgImageApplied = !!(bgState && bgState.images && Object.keys(bgState.images).length);
  const bgTools = (BG_TONE_SCOPE[s.id] || BG_IMAGE_SCOPE[s.id]) ? `<div class="appearance-row">${BG_TONE_SCOPE[s.id] ? `<button type="button" class="tone-btn" data-bg-tone="${esc(s.id)}" title="${esc(toneLabel('buttonHint'))}"><span class="tone-dot" aria-hidden="true"></span>${esc(toneLabel('button'))}</button>` : ''}${BG_IMAGE_SCOPE[s.id] ? `<button type="button" class="tone-btn" data-bg-image="${esc(s.id)}" title="${esc(bgImageLabel('buttonHint'))}"><span class="tone-dot image" aria-hidden="true"></span>${esc(bgImageLabel('button'))}</button>` : ''}</div>` : '';
  return battleLibraryCard({
    attrs: `data-id="${esc(s.id)}" data-f="${esc(filterKey(s) + ' ' + native.join(' ').toLowerCase())}" data-by="${esc(s.by)}" data-motion="${shownStatic ? 'static' : 'animated'}" role="button" tabindex="0"${activityMembers}`,
    selected: !!used, thumbnail: thumbHtml(s.id, 'mountain'),
    thumbnailAttrs: !S.lib.thumbs?.includes(s.id) && !S.dev?.thumbUrl(s.id) && s.id !== 'bg-transparent' ? `data-background-photo="${esc(s.id)}"` : '',
    badge: `<span class="motion-tag ${shownStatic ? 'static' : 'anim'}">${icon(shownStatic ? 'box' : 'spark')}${esc(t(shownStatic ? 'badgeStatic' : 'badgeAnim'))}</span>`,
    flag: `${used ? `<span class="pill sel">${icon('check')}${used} ${esc(t('slotsCount'))}</span>` : ''}${bgToneApplied ? `<span class="pill tone">${esc(bgToneLabel('applied'))}</span>` : ''}${bgImageApplied ? `<span class="pill tone">${esc(bgImageLabel('applied'))}</span>` : ''}${s.archived ? `<span class="pill">${esc(t('archived'))}</span>` : ''}`,
    preview: `<button class="peek" title="${esc(t('preview'))}">${icon('eye')}</button>`,
    meta: `<div class="name">${esc(L(s.name))}</div><div class="by">${s.group === 'pkwd' || s.group === 'bw2base' ? esc(L({en:'Exported from Black 2',zh:'黑白二导出',es:'Exportado de Negro 2'})) + ' · ' : esc(t('by')) + ' '}${esc(authorName(s.by))}${attribution(s.id)}${!animated ? ' · ' + esc(t('sceneModelOnly')) : ''}</div>
      ${native.length ? `<div class="note">${esc(battleGuidanceLabel(s))}: ${esc(native.join(', '))}</div><button type="button" class="ghost small" data-suggest-slots>${esc(L({en:'Select these destinations',zh:'选择这些场景',es:'Seleccionar estos destinos'}))}</button>` : ''}
      ${s.desc ? `<div class="note">${esc(L(s.desc))}</div>` : ''}${formControls}${modeSeg}${bgTools}`,
  });
}

async function assignScene(id) {
  if (needsRom()) return;
  if (!S.selSlots.size) { toast(t('pickSlotsFirst'), 'warn'); return; }
  const s = sceneById(id);
  const risky = [...S.selSlots].filter((m) => PROTECTED_SLOTS.includes(m));
  let mode = sceneModeOf(s);
  // model-only swaps never touch the animation, so they are safe on 58 / 60
  if (risky.length && isAnimated(s) && mode !== 'model') {
    const c = await ask(
      () => t('slotAskTitle'),
      () => t('slotAskBody').replace('{slots}', risky.join(' / ')),
      () => [
        { id: 'cancel', label: () => t('slotAskCancel'), kind: 'ghost' },
        { id: 'use', label: () => t('slotAskUse'), kind: 'secondary' },
        { id: 'static', label: () => t('slotAskStatic'), kind: 'primary' },
      ],
    );
    if (c === 'cancel') return;
    if (c === 'static') {
      if (canSwitchModes(s)) { S.sceneMode[id] = 'model'; mode = 'model'; }
      else { S.staticOnly = true; renderPanel(true); return; }
    }
  }
  for (const m of S.selSlots) S.picks.battle[m] = { scene: id, mode };
  renderPanel(true);
  await refreshChanges();
}

// ---------------------------------------------------------------- official presets (made in dev mode)
function presetParts(p) {
  const parts = [];
  for (const [cat, id] of Object.entries(p.items || {})) { const c = S.lib.categories.find((x) => x.id === cat), it = S.lib.items.find((x) => x.id === id); if (c && it) parts.push(`${L(c.name)}: ${L(it.name)}`); }
  const n = Object.keys(p.battle || {}).length;
  if (n) parts.push(`${t('presetBattle')}: ${n} ${t('slotsCount')}`);
  const pCount = Object.keys(p.platforms || {}).length;
  if (pCount) parts.push(t('bpPresetOverrides').replace('{n}', pCount));
  return parts;
}
function renderPresets(body) {
  const P = visiblePresets().slice().sort((a,b) => Number(!!b.featured) - Number(!!a.featured));
  const groupOf = preset => preset.featured ? xt('featured') : preset.group || '';
  const groups = [...new Set(P.map(groupOf))];
  body.innerHTML = P.length ? groups.map((g) => `${g ? `<div class="group-title">${esc(g)}</div>` : ''}<div class="grid presets">${P.filter(p => groupOf(p) === g).map((p) => {
    const first = Object.values(p.items || {})[0] || Object.values(p.battle || {})[0]?.scene ||
      Object.values(p.platforms || {}).find(a => a.kind === 'model')?.id;
    return `<div class="card preset" data-preset="${esc(p.id)}"><div class="thumb">${first ? thumbHtml(first, 'star') : icon('star', 'glyph')}${p.hidden ? `<div class="flag"><span class="pill">${esc(t('hidden'))}</span></div>` : ''}</div>
      <div class="meta"><div class="name">${esc(L(p.name))}</div>${p.by ? `<div class="by">${esc(authorName(p.by))}</div>` : ''}${p.desc ? `<div class="note">${esc(L(p.desc))}</div>` : ''}
      <ul class="note plist">${presetParts(p).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <button class="primary small" data-apply="${esc(p.id)}">${esc(t('presetApply'))}</button></div></div>`; }).join('')}</div>`).join('')
    : `<p class="muted">${esc(t('presetsNone'))}</p>`;
  if (P.length) body.insertAdjacentHTML('afterbegin', `<p class="muted">${esc(t('presetsHint'))}</p>`);
  for (const b of body.querySelectorAll('[data-apply]')) b.onclick = () => applyPreset(b.dataset.apply);
}
const communityButtons = () => `<button type="submit" class="primary small" value="github">${esc(xt('submitCommunity'))}</button>
  <button type="submit" class="ghost small" value="download">${esc(xt('submissionExport'))}</button>
  <a class="secondary small" data-submission-link target="_blank" rel="noopener noreferrer" hidden>${esc(xt('openIssue'))}</a>`;
async function prepareCommunityHandoff(form, packet, filename, mode) {
  const result = submissionHandoff(packet, filename);
  const link = form.querySelector('[data-submission-link]');
  const status = form.querySelector('[role=status]');
  link.hidden = true;
  form.oninput = () => { link.hidden = true; status.textContent = ''; };
  if (mode === 'download' || result.attachment) {
    const saved = await saveBytes(filename, new TextEncoder().encode(result.raw), 'json');
    if (!saved) return;
  }
  if (mode === 'download') return;
  link.href = result.url;
  link.hidden = false;
  status.textContent = xt(result.attachment ? 'attachIssue' : 'inlineIssue');
  link.focus();
}
function submitSavedLoadout(saved) {
  const { profile, ...record } = saved;
  const dialog = document.createElement('dialog');
  dialog.className = 'feature-dialog';
  dialog.innerHTML = `<form class="contribution-form"><h2>${esc(xt('submitCommunity'))}</h2>
    <p>${esc(xt('publicIssue'))}</p>
    <label>${esc(xt('creator'))}<input name="creator" required maxlength="100"></label>
    <label>${esc(xt('submissionTitle'))}<input name="title" required maxlength="100" value="${esc(record.name)}"></label>
    <label>${esc(xt('submissionDescription'))}<input name="description" maxlength="400" value="${esc(record.description)}"></label>
    <label><input type="checkbox" name="permission" required> ${esc(xt('submissionPermission'))}</label>
    <div class="row">${communityButtons()}<button type="button" class="ghost" data-close>${esc(t('close'))}</button></div>
    <p role="status"></p></form>`;
  const form = dialog.querySelector('form');
  form.onsubmit = async event => {
    event.preventDefault();
    const data = new FormData(form);
    const packet = { schema:'rpm-preset-submission', version:1, permission:data.get('permission') === 'on',
      creator:data.get('creator').trim(), tags:[], record:{ ...record, name:data.get('title').trim(), description:data.get('description').trim() } };
    try {
      parsePresetSubmission(JSON.stringify(packet), S.lib);
      await prepareCommunityHandoff(form, packet, 'rpm-preset-submission.json', event.submitter?.value);
    } catch (error) { form.querySelector('[role=status]').textContent = error.message; }
  };
  form.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
function renderCommunity(host, family) {
  const entries = (S.lib.experience?.presets || []).filter(entry => entry.record.family === family);
  const section = document.createElement('section');
  section.className = 'community-presets';
  const actions = (entry) => `<button class="primary small" data-review>${esc(t('preview'))}</button>
    <button class="secondary small" data-copy>${esc(xt('privateCopy'))}</button>
    <button class="ghost small" data-json>JSON</button>
    <button class="ghost small" data-share>${esc(xt('share'))}</button>`;
  const card = (entry) => `<article class="card" data-community-preset="${esc(entry.id)}" tabindex="-1">
    <div class="meta"><div class="name">${esc(entry.record.name)}</div>
      <div class="by">${esc(entry.creator)} · ${esc(family === 'bw' ? 'Black / White' : 'FireRed')}</div>
      <div class="note">${esc(entry.record.description)}</div>
      <div class="note">${esc(entry.tags.join(' · '))} · ${esc(entry.revision.slice(0, 12))}</div>
      <div class="row">${actions(entry)}</div></div></article>`;
  section.innerHTML = `<h3>${esc(xt('reviewed'))}</h3>
    <p class="muted small">${esc(xt('communityWarning'))}</p>
    ${entries.length ? `<input type="search" aria-label="${esc(xt('searchCommunity'))}" placeholder="${esc(xt('searchCommunity'))}">
      ${entries.some(e => e.featured) ? `<h4>${esc(xt('featured'))}</h4><div class="grid">${entries.filter(e => e.featured).map(card).join('')}</div>` : ''}
      <div class="grid">${entries.filter(e => !e.featured).map(card).join('')}</div>` : `<p class="muted">${esc(xt('noCommunity'))}</p>`}
    <details><summary>${esc(xt('contribution'))}</summary><p class="muted small">${esc(xt('contributionHint'))}</p>
      <form class="contribution-form">
        <label>${esc(xt('creator'))} <input name="creator" required maxlength="100"></label>
        <label>${esc(xt('submissionTitle'))} <input name="title" required maxlength="100"></label>
        <label>${esc(xt('submissionDescription'))} <input name="description" maxlength="400"></label>
        <label><input type="checkbox" name="permission" required> ${esc(xt('submissionPermission'))}</label>
        <div class="row">${communityButtons()}</div><p class="fine">${esc(xt('publicIssue'))}</p>
        <p role="status" data-submit-status></p>
      </form></details>`;
  host.append(section);
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const search = section.querySelector('input[type=search]');
  const cards = [...section.querySelectorAll('[data-community-preset]')];
  if (search) search.oninput = () => {
    const q = search.value.trim().toLocaleLowerCase();
    for (const node of cards) {
      const entry = byId.get(node.dataset.communityPreset);
      node.hidden = ![entry.record.name, entry.creator, entry.record.description, ...entry.tags].join(' ').toLocaleLowerCase().includes(q);
    }
  };
  const download = (name, value) => saveBytes(name, new TextEncoder().encode(JSON.stringify(value, null, 2)), 'json');
  for (const node of cards) {
    const entry = byId.get(node.dataset.communityPreset);
    node.querySelector('[data-review]').onclick = () => loadouts.reviewPublic(entry.record, () => {
      if (family === 'bw') renderPanel(); else regional.render();
    });
    node.querySelector('[data-copy]').onclick = () => {
      if (loadouts.savePublic(entry.record)) toast(xt('privateCopySaved'), 'ok');
    };
    node.querySelector('[data-json]').onclick = () => download(`rpm-preset-${entry.id}.json`, entry.record).catch(error => toast(error.message, 'bad'));
    node.querySelector('[data-share]').onclick = async () => {
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set('preset', entry.id);
      try { await navigator.clipboard.writeText(url.href); toast(xt('linkCopied'), 'ok'); }
      catch { window.prompt(xt('share'), url.href); }
    };
  }
  const form = section.querySelector('form');
  form.onsubmit = async event => {
    event.preventDefault();
    const status = form.querySelector('[data-submit-status]');
    const data = new FormData(form);
    try {
      const selection = loadoutSnapshot();
      if (selection?.family !== family) throw new Error(xt('submissionNeedsSelection'));
      const { profile, ...portable } = selection;
      const record = makeLoadout(portable, { name: data.get('title'), description: data.get('description') });
      const submission = { schema: 'rpm-preset-submission', version: 1, permission: data.get('permission') === 'on',
        creator: data.get('creator').trim(), tags: [], record };
      parsePresetSubmission(JSON.stringify(submission), S.lib);
      await prepareCommunityHandoff(form, submission, 'rpm-preset-submission.json', event.submitter?.value);
    } catch (error) { status.textContent = error.message; }
  };
}
async function applyPreset(id) {
  const p = S.lib.presets.find((x) => x.id === id); if (!p) return;
  const risky = Object.entries(p.battle || {}).filter(([m, a]) => PROTECTED_SLOTS.includes(+m) && isAnimated(sceneById(a.scene))).map(([m]) => +m);
  let skip = false;
  if (risky.length) {
    const c = await guardSet(risky);
    if (c === 'cancel') return;
    skip = c === 'skip';
  }
  if (p.platforms || p.items?.platforms) {
    delete S.picks.items.platforms;
    S.picks.platforms = cleanPlatformPicks(p.platforms, S.lib);
  }
  for (const [cat, iid] of Object.entries(p.items || {})) if (S.lib.items.some((x) => x.id === iid)) S.picks.items[cat] = iid;

  for (const [m, a] of Object.entries(p.battle || {})) {
    if (skip && PROTECTED_SLOTS.includes(+m)) continue;
    if (sceneById(a.scene)) S.picks.battle[m] = { scene: a.scene, mode: a.mode || 'both' };
  }
  toast(t('presetApplied').replace('{n}', L(p.name)), 'ok');
  renderPanel(); await refreshChanges();
}

function loadoutSnapshot() {
  const family = regional.family();
  if (family === 'firered') return { family, picks: emptyPicks(), ...regional.loadoutState().snapshot };
  if (family !== 'bw') return null;
  const { items, battle, platforms, extras, custom, effects } = S.picks;
  const profile = S.rom && { code: S.rom.info.code, revision: S.rom.platformProfile.revision, crc32: S.rom.info.crc };
  return structuredClone({ family, picks: { items, battle, platforms, extras, ...(effects ? {effects} : {}) }, profile, customCount: custom.length });
}

function describeLoadout({ picks, regional: sprite, customCount }) {
  const rows = {};
  for (const [cat, id] of Object.entries(picks.items)) {
    const item = id === regional.FLY_ID ? regional.flyItem() : S.lib.items.find(entry => entry.cat === cat && entry.id === id);
    rows['item:' + cat] = `${L(S.lib.categories.find(entry => entry.id === cat)?.name) || cat} · ${L(item?.name) || id}`;
  }
  for (const [member, { scene, mode }] of Object.entries(picks.battle)) {
    rows['battle:' + member] = `${slotName(Number(member)) || '#' + member} · ${L(sceneById(scene)?.name) || scene} (${ft(mode === 'both' ? 'loadBoth' : 'loadModel')})`;
  }
  for (const [member, { kind, id }] of Object.entries(picks.platforms)) {
    const label = kind === 'model' ? L(S.lib.platforms?.models.find(entry => entry.id === id)?.name) || id :
      ft(kind === 'stock' ? 'loadStock' : 'loadKeep');
    rows['platform:' + member] = `${L(S.lib.categories.find(entry => entry.id === 'platforms')?.name)} #${member} · ${label}`;
  }
  picks.extras.forEach((id, index) => {
    rows['extra:' + index] = L(S.lib.battle.sets.find(entry => entry.id === id)?.name) || id;
  });
  if(picks.effects?.hideWind) rows['effect:hide-wind']=appearanceLabel('wind');
  if (sprite) rows.surf = ft('loadRegionalPick');
  if (customCount) rows.custom = `${ft('loadCustomQueue')} (${customCount})`;
  return rows;
}

async function prepareLoadout(record, mode) {
  if (needsRom()) return { errors: [t('needRom')] };
  const current = loadoutSnapshot();
  if (current?.family !== record.family) return { errors: [ft('loadFamily')] };
  const notices = [], omissions = [];
  if (record.profile && Object.keys(record.profile).some(key => record.profile[key] !== current.profile?.[key])) {
    const profileLabel = profile => profile ? `${profile.code} · Rev ${profile.revision}${profile.crc32 ? ' · ' + profile.crc32 : ''}` : ft('loadNoSource');
    notices.push(ft('loadProfile').replace('{saved}', profileLabel(record.profile)).replace('{current}', profileLabel(current.profile)));
  }
  if (record.customCount) omissions.push(ft('loadCustom').replace('{n}', record.customCount));
  if (mode === 'replace' && current.customCount) notices.push(ft('loadClearsCustom').replace('{n}', current.customCount));
  if (record.family === 'firered') {
    const state = regional.loadoutState();
    if (state.blocked) return { current, omissions, notices, errors: [state.blocked] };
    const customCount = mode === 'merge' && !record.regional ? current.customCount : 0;
    if (current.customCount && mode === 'merge' && record.regional) notices.push(ft('loadClearsCustom').replace('{n}', current.customCount));
    const sprite = record.regional || (mode === 'merge' ? current.regional : undefined);
    const next = { ...current, regional: sprite, customCount };
    return { current, next, notices, omissions, commit: () => state.apply(sprite, !!customCount) };
  }

  const lib = S.lib, source = S.rom, stock = S.stockPlatforms, revision = planRevision;
  const context = { target: source?.platformProfile, stock };
  const initial = S.picks;
  const checkCurrent = () => {
    if (S.lib !== lib || S.rom !== source || S.picks !== initial || S.stockPlatforms !== stock ||
        planRevision !== revision || regional.family() !== 'bw' || regional.isLocked() || exportingBW) {
      throw new Error('loadStale');
    }
  };
  checkCurrent();
  const valid = emptyPicks();
  const unavailable = (label, reason) => omissions.push(`${label} · ${reason}`);
  const missing = ft('loadArchival'), invalid = ft('loadInvalidTarget');
  for (const [cat, id] of Object.entries(record.picks.items)) {
    const item = lib.items.find(entry => entry.cat === cat && entry.id === id && !entry.archived);
    if (cat === 'fly' && id === regional.FLY_ID) valid.items[cat] = id;
    else if (!item || !lib.categories.some(entry => entry.id === cat && (!entry.hidden || S.dev))) unavailable(id, missing);
    else valid.items[cat] = id;
  }
  for (const [member, choice] of Object.entries(record.picks.battle)) {
    const slot = lib.battle.slots.find(entry => entry.model === Number(member));
    const scene = lib.battle.scenes.find(entry => entry.id === choice.scene && !entry.archived);
    if (!scene) unavailable(choice.scene, missing);
    else if (!slot || (choice.mode === 'both' && !isAnimated(scene))) unavailable(`${choice.scene} #${member}`, invalid);
    else valid.battle[member] = choice;
  }
  for (const [member, choice] of Object.entries(record.picks.platforms)) {
    const model = choice.kind === 'model' ? lib.platforms?.models.find(entry => entry.id === choice.id && !entry.archived) : null;
    const label = `#${member} · ${choice.id || ft(choice.kind === 'keep' ? 'loadKeep' : 'loadStock')}`;
    if (Number(member) >= 34) unavailable(label, invalid);
    else if (choice.kind === 'model' && (!model || (model.set && !lib.items.some(entry => entry.id === model.set && !entry.archived)))) unavailable(label, missing);
    else if (choice.kind === 'model' && !modelFile(model, Number(member), lib)) unavailable(label, invalid);
    else valid.platforms[member] = choice;
  }
  for (const id of record.picks.extras) {
    if (!lib.battle.sets.some(entry => entry.id === id && !entry.archived && entry.extras?.length)) unavailable(id, missing);
    else valid.extras.push(id);
  }

  if(record.picks.effects)valid.effects={...record.picks.effects};
  const picks = mode === 'merge' ? mergePicks(current.picks, valid) : valid;
  if(picks.items.fly==='fly-no-effects' && picks.effects?.hideWind) return {current,errors:['Legacy No Fly Effects conflicts with Hide Wind Effect.']};
  picks.custom = mode === 'merge' ? initial.custom : [];
  const next = { ...current, picks, customCount: picks.custom.length };
  let changes;
  try {
    const problems = platformProblems(picks, lib, context.target, context.stock);
    if (problems.length) return { current, next, omissions, notices,
      errors: problems.map(({ member, code }) => `#${member} · ${t(code)}`) };
    changes = await makePlan(picks, lib, context, source);
  } catch (error) {
    return { current, next, omissions, notices, errors: [error.message] };
  }
  const risky = PROTECTED_SLOTS.filter(member => {
    const slot = lib.battle.slots.find(entry => entry.model === member);
    return slot && changes.some(change => change.writes.some(write => write.path === lib.battle.path &&
      (write.member == null || write.member === slot.anim)));
  });
  if (risky.length) notices.push(t('slotAskBody').replace('{slots}', risky.join(' / ')));
  const whole = changes.flatMap(change => change.writes).filter(write => write.member == null);
  if (overlaps(changes).size || whole.some(write => changes.some(change =>
      change.writes.some(other => other !== write && other.path === write.path)))) notices.push(ft('loadConflict'));
  return { current, next, omissions, notices, commit() {
    checkCurrent();
    ++planRevision;
    S.picks = picks;
    S.picks.platformCustoms ||= {};
    appearanceDraft=Object.create(null);
    S.changes = changes;
    S.planError = null;
    S.selPlatforms.clear();
    S.selSlots.clear();
    renderChanges();
  } };
}

// ---------------------------------------------------------------- library refresh (new items without a reload)
/** Swap in a new library, keeping every selection that still exists. */
async function setLibrary(lib, fromDev = false) {
  S.certified = await currentCertifications(lib);
  if (!fromDev) S.dev?.onLibrary?.(lib);
  if(!lib.items.some(x=>x.virtualOf))lib=expandLibrary(lib,await textureRegistry());
  lib = withTownCategory(lib);
  S.lib = lib; S.fps = new Map(Object.entries(lib.files));
  for (const [cat, id] of Object.entries(S.picks.items)) if (!(cat === 'fly' && id === 'fly-no-effects') && !lib.items.some((x) => x.id === id && x.cat === cat)) delete S.picks.items[cat];
  for (const [m, a] of Object.entries(S.picks.battle)) if (!lib.battle.scenes.some((x) => x.id === a.scene)) delete S.picks.battle[m];
  S.picks.extras = S.picks.extras.filter((id) => lib.battle.sets.some((x) => x.id === id));
  S.picks.platforms = cleanPlatformPicks(S.picks.platforms, lib);
  if (S.rom) updateScan();
  renderRom(); renderPanel(); await refreshChanges(); regional?.render();
}
let libStamp = '';
async function checkLibrary() {
  if (S.dev?.previewing?.()) return; // dev mode is showing a draft
  try {
    const r = await fetch('library/library.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const text = await r.text();
    if (text === libStamp) return;
    const next = JSON.parse(text);
    await assertPresetRevisions(next.experience);
    if (S.lib.platforms?.version === 1 && next.platforms?.version !== 1) return;
    const first = !libStamp; libStamp = text;
    if (first) return;
    await setLibrary(next);
    toast(t('libUpdated'), 'ok');
  } catch { /* offline: keep what we have */ }
}

/** Ask before an animated background lands on the protected slots. Returns 'ok' | 'skip' | 'cancel'. */
async function guardSet(ids) {
  const c = await ask(
    () => t('setAskTitle').replace('{slots}', ids.join(' / ')),
    () => t('setAskBody'),
    () => [
      { id: 'cancel', label: () => t('setAskCancel'), kind: 'ghost' },
      { id: 'skip', label: () => t('setAskSkip').replace('{slots}', ids.join(' / ')), kind: 'secondary' },
      { id: 'ok', label: () => t('setAskUse'), kind: 'primary' },
    ],
  );
  return c || 'cancel';
}

async function applySet(id) {
  if (needsRom()) return;
  const set = S.lib.battle.sets.find((x) => x.id === id);
  const risky = Object.entries(set.assign).filter(([m, sid]) => PROTECTED_SLOTS.includes(+m) && isAnimated(sceneById(sid))).map(([m]) => +m);
  let skip = false;
  if (risky.length) {
    const c = await guardSet(risky);
    if (c === 'cancel') return;
    skip = c === 'skip';
  }
  for (const [m, sid] of Object.entries(set.assign)) {
    if (skip && PROTECTED_SLOTS.includes(+m)) continue;
    const s = sceneById(sid); S.picks.battle[m] = { scene: sid, mode: isAnimated(s) ? 'both' : 'model' };
  }
  if (set.extras.length && !S.picks.extras.includes(id)) S.picks.extras.push(id);
  renderPanel(true);
  await refreshChanges();
}

// ---- make your own background from pictures (MaToRiuKo's template swap)
const bgtTpl = () => { const T = S.lib.templates || []; return T.find((x) => x.id === S.bgt.tpl) || T[0]; };
function bgLabel(key) {return L({
 gallery:{en:'Picture library (this device)',es:'Biblioteca de imágenes (este dispositivo)',zh:'本地图片库（本设备）'},
 galleryHint:{en:'Pictures are saved on this device and stay after a reload. Tap a thumbnail to use it in that slot.',es:'Las imágenes se guardan en este dispositivo y siguen ahí tras recargar. Toca una miniatura para usarla en esa ranura.',zh:'图片保存在本设备，刷新或关闭页面后仍然可用。点缩略图即可套到该槽位。'},
 galleryFull:{en:'Only the newest {n} pictures are kept.',es:'Solo se conservan las {n} imágenes más recientes.',zh:'图片库只保留最新 {n} 张。'},
 remove:{en:'Remove from library',es:'Quitar de la biblioteca',zh:'从图片库移除'},
 useThisSlot:{en:'Tap a picture for this slot',es:'Toca una imagen para esta ranura',zh:'点图套到此槽'},
 cover:{en:'Crop to fill',es:'Recortar para llenar',zh:'裁剪填充'},
 contain:{en:'Fit inside',es:'Ajustar dentro',zh:'完整适应'},
 stretch:{en:'Stretch',es:'Estirar',zh:'拉伸'},
 resolution:{en:'Resolution',es:'Resolución',zh:'分辨率'},
 mode:{en:'Fit mode',es:'Ajuste',zh:'适应模式'},
 zoom:{en:'Zoom',es:'Zoom',zh:'缩放'},
 x:{en:'Horizontal',es:'Horizontal',zh:'水平'},
 y:{en:'Vertical',es:'Vertical',zh:'垂直'},
 flip:{en:'Flip horizontally',es:'Voltear horizontalmente',zh:'水平翻转'},
 warp:{en:'Image curve compensation',es:'Compensación de curva',zh:'图片弯曲对冲'},
 warpNote:{en:'The no-floor template is carried by a curved surface, so a flat picture ends up slightly bowed once it is laid on. Tick this to bend the original the other way and cancel that bow out.',es:'La plantilla sin suelo se apoya en una superficie curva, así que una imagen plana queda algo arqueada al colocarla. Marca esto para curvar el original en sentido contrario y anular ese arco.',zh:'由于无地板模板采用一个弯曲的弧面承载，所以平直的图片盖上去之后会有些许弧度弯曲。勾选此选项，可以给原图增加弯曲度对冲。'},
 warpAmount:{en:'Curve amount',es:'Intensidad',zh:'弯曲度'},
 warpMode:{en:'Edge handling',es:'Bordes',zh:'画面处理'},
 warpCrop:{en:'Crop overflow',es:'Recortar el sobrante',zh:'裁掉溢出'},
 warpFit:{en:'Fit back to size',es:'Escalar al tamaño original',zh:'缩放回原尺寸'},
 warpHint:{en:'The one-picture template is carried by a curved surface, so a flat picture gets bent when it is laid on. Tick this to pre-bend the picture the other way.',es:'La plantilla de una imagen se apoya en una superficie curva, así que una imagen plana se curva al colocarla. Marca esto para precurvarla en sentido contrario.',zh:'无地板模板的承载面是弧面，平直图片盖上去会被弯。勾选后给原图预加反向弯曲来抵消。'},
 warpCropHint:{en:'Whatever overflows the canvas is cut off; canvas and resolution stay the same. The picture appears about 1.4× larger and the bottom ~30% is cropped.',es:'Lo que sobresale del lienzo se recorta; el lienzo y la resolución no cambian. La imagen se ve unas 1,4× más grande y se pierde el ~30% inferior.',zh:'变形后超出画布的部分直接裁掉，画布与分辨率保持不变；画面会放大约 1.4 倍，底部约 30% 被裁掉。'},
 warpFitHint:{en:'The bent result is scaled back to the original size. Nothing is lost, but the picture appears slightly smaller.',es:'El resultado curvado se escala al tamaño original. No se pierde nada, pero la imagen se ve algo más pequeña.',zh:'变形结果整体缩回原尺寸；内容完整不丢失，但画面会略缩小。'},
 reset:{en:'Reset fit',es:'Restablecer ajuste',zh:'重置'},
 dither:{en:'Dithering',es:'Tramado',zh:'抖动'},
 ditherNone:{en:'None',es:'Ninguno',zh:'无'},
 ditherLight:{en:'Light',es:'Ligero',zh:'轻'},
 ditherStandard:{en:'Standard',es:'Estándar',zh:'标准'},
 ditherHint:{en:'Dithering breaks the leftover quantisation error into fine grain so gradients stop banding. None stays perfectly clean but bands; Light uses a regular grid and leaves almost no speckle; Standard diffuses the error for the smoothest gradient but shows visible grain.',es:'El tramado convierte el error de cuantización restante en grano fino para que los degradados no se escalonen. Ninguno queda limpio pero con bandas; Ligero usa una trama regular y casi no deja motas; Estándar difunde el error para el degradado más suave pero muestra grano visible.',zh:'抖动把量化后剩余的色差打散成细颗粒，避免渐变区出现阶梯色带。「无」画面最干净但会有色带；「轻」用规则网点，几乎不留脏点；「标准」用误差扩散，过渡最平滑，但会留下可见颗粒。'},
 quantZoom:{en:'Inspect the quantised pixels at 1:1',es:'Ver los píxeles cuantizados a 1:1',zh:'放大看量化后的真实像素'},
 quantTitle:{en:'Quantised preview',es:'Vista cuantizada',zh:'量化预览'},
 quantOrig:{en:'Original',es:'Original',zh:'原图'},
 quantColors:{en:'{n} colours',es:'{n} colores',zh:'{n} 色'},
 quantHint:{en:'Wheel to zoom, drag to pan. This is exactly what the ROM will get — same palette, same dithering.',es:'Rueda para acercar, arrastra para mover. Esto es exactamente lo que recibirá la ROM: misma paleta, mismo tramado.',zh:'滚轮缩放，拖动平移。这里就是 ROM 实际拿到的像素：同一套调色板、同一种抖动。'},
 quantClose:{en:'Close',es:'Cerrar',zh:'关闭'},
 quantToggle:{en:'Click to switch between the quantised result and your original picture',es:'Clic para alternar entre el resultado cuantizado y tu imagen original',zh:'点击切换：量化结果 / 原图'},
 clear:{en:'Clear gallery',es:'Vaciar galería',zh:'清空图片库'}
 }[key]);}
const FIT_FIELDS = [['zoom', 1, 3, .1], ['x', 0, 1, .05], ['y', 0, 1, .05]];
const FIT_SPEC = { zoom: { min: 1, max: 3, step: .1, pmin: 100, pmax: 300, pstep: 10 }, x: { min: 0, max: 1, step: .05, pmin: 0, pmax: 100, pstep: 5 }, y: { min: 0, max: 1, step: .05, pmin: 0, pmax: 100, pstep: 5 } };
/** Percent typed in the little box -> value the picture is drawn with, snapped to the slider step. */
function fitValue(key, pct) {
  const s = FIT_SPEC[key];
  const p = Math.max(s.pmin, Math.min(s.pmax, Math.round(pct / s.pstep) * s.pstep));
  return { pct: p, value: Number((p / 100).toFixed(4)) };
}
let pendingFitFocus = null;
function restoreFitFocus() {
  const want = pendingFitFocus; pendingFitFocus = null;
  if (!want) return;
  const el = document.querySelector(`[data-${want.prefix}-num="${want.key}"]${want.tex ? `[data-tex="${want.tex}"]` : ''}`);
  if (!el) return;
  el.focus();
  try { el.select(); } catch {}
}
function flipHtml(prefix, attrs, o, hasImg) {
  return `<label class="bgt-flip"><input type="checkbox" data-${prefix}-opt="flip" ${attrs} ${o.flip ? 'checked' : ''} ${hasImg ? '' : 'disabled'}> ${esc(bgLabel('flip'))}</label>`;
}

/* Arc-lower compensation. The two tables are the measured sag profile of a horizontal
   Arc at bend 50, sampled across the width and normalised to the centre column: the upper
   profile from the middle grid line, the lower one from the bottom edge. The sides open up
   as the sag grows, so the two differ. ARC_SAG is the bottom-centre drop per unit height. */
const ARC_TOP = [0, .129, .248, .362, .457, .548, .633, .705, .767, .824, .871, .910, .948, .971, .986, 1, 1, .986, .971, .948, .910, .871, .824, .767, .705, .633, .548, .457, .362, .248, .129, 0];
const ARC_BOT = [0, .144, .270, .380, .479, .568, .649, .719, .780, .833, .880, .918, .946, .970, .988, 1, 1, .988, .970, .946, .918, .880, .833, .780, .719, .649, .568, .479, .380, .270, .144, 0];
const ARC_SAG = 0.418;
const ARC_TPL = 'bgt-screen';
function arcShape(tbl, t) {
  const n = tbl.length - 1;
  const f = Math.max(0, Math.min(1, t)) * n;
  const i = Math.floor(f), fr = f - i;
  return tbl[Math.min(i, n)] * (1 - fr) + tbl[Math.min(i + 1, n)] * fr;
}
/** Pre-bend the picture the opposite way, so the curved template surface bends it back flat. */
function arcWarp(data, w, h, amount, mode) {
  const k = ARC_SAG * (Math.max(0, Math.min(100, Number(amount) || 0)) / 50);
  if (!(k > 1e-4) || w < 2 || h < 2) return data;
  const scale = mode === 'fit' ? 1 + k : 1;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    const mix = Math.max(0, Math.min(1, (y / (h - 1)) * 2 - 1));
    for (let x = 0; x < w; x++) {
      const t = x / (w - 1);
      const sag = arcShape(ARC_TOP, t) * (1 - mix) + arcShape(ARC_BOT, t) * mix;
      const src = (y * scale) / (1 + k * sag);
      const p = (y * w + x) * 4;
      out[p + 3] = 255;
      if (src < 0 || src > h - 1) continue;      // outside the picture: stays black
      const y0 = src | 0, fy = src - y0, y1 = y0 + 1 < h ? y0 + 1 : y0;
      const a = (y0 * w + x) * 4, b = (y1 * w + x) * 4;
      out[p] = data[a] * (1 - fy) + data[b] * fy;
      out[p + 1] = data[a + 1] * (1 - fy) + data[b + 1] * fy;
      out[p + 2] = data[a + 2] * (1 - fy) + data[b + 2] * fy;
    }
  }
  return out;
}
function fitRowHtml(prefix, attrs, o, hasImg) {
  const off = !hasImg || o.mode === 'stretch';
  const cells = FIT_FIELDS.map(([k]) => { const s = FIT_SPEC[k];
    return `<label class="field bgt-scale"><span>${esc(bgLabel(k))}</span><div class="scale-line"><input type="range" data-${prefix}-opt="${k}" ${attrs} min="${s.min}" max="${s.max}" step="${s.step}" value="${o[k]}" ${off ? 'disabled' : ''}><span class="num-box"><input type="number" data-${prefix}-num="${k}" ${attrs} min="${s.pmin}" max="${s.pmax}" step="${s.pstep}" value="${Math.round(o[k] * 100)}" inputmode="numeric" ${off ? 'disabled' : ''}></span><span class="pct">%</span></div></label>`;
  }).join('');
  return `<div class="row bgt-fit"><button type="button" class="ghost small bgt-reset" data-${prefix}-reset ${attrs} ${hasImg ? '' : 'disabled'} title="${esc(bgLabel('reset'))}"><span aria-hidden="true">↺</span>${esc(bgLabel('reset'))}</button>${cells}</div>`;
}
function warpHtml(prefix, attrs, o, hasImg) {
  const on = !!o.warp, off = hasImg ? '' : 'disabled';
  const amount = Math.round(Number(o.warpAmount ?? 50));
  const mode = o.warpMode === 'fit' ? 'fit' : 'crop';
  return `<div class="row bgt-warp"><label class="bgt-warp-toggle"><input type="checkbox" data-${prefix}-opt="warp" ${attrs} ${on ? 'checked' : ''} ${off}> <b>${esc(bgLabel('warp'))}</b></label><span class="bgt-warp-text">${esc(bgLabel('warpNote'))}</span></div>
    ${on ? `<div class="row bgt-warp-body"><label class="field bgt-scale"><span>${esc(bgLabel('warpAmount'))}</span><div class="scale-line"><input type="range" data-${prefix}-opt="warpAmount" ${attrs} min="0" max="100" step="5" value="${amount}" ${off}><span class="warp-val">${amount}</span></div></label><label class="field"><span>${esc(bgLabel('warpMode'))}</span><select data-${prefix}-opt="warpMode" ${attrs} ${off}><option value="crop" ${mode === 'crop' ? 'selected' : ''}>${esc(bgLabel('warpCrop'))}</option><option value="fit" ${mode === 'fit' ? 'selected' : ''}>${esc(bgLabel('warpFit'))}</option></select></label></div>
      <p class="fine">${esc(bgLabel(mode === 'fit' ? 'warpFitHint' : 'warpCropHint'))}</p>` : ''}`;
}
/** Palette dithering picker. Only offered alongside an imported picture; the template
 *  default (no picture yet) is handled inside bgtemplate.js. */
function ditherHtml(attrs, o) {
 const cur = o.ditherMode || 'light';
 const names = { none: 'ditherNone', light: 'ditherLight', standard: 'ditherStandard' };
 return `<div class="bgt-dither"><label class="field"><span>${esc(bgLabel('dither'))}</span><select data-bgt-opt="ditherMode" ${attrs}>${['none', 'light', 'standard'].map((v) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(bgLabel(names[v]))}</option>`).join('')}</select></label></div><p class="fine bgt-dither-hint">${esc(bgLabel('ditherHint'))}</p>`;
}
function bgtOptionsHtml(sl,im){
 const gallery=S.bgt.gallery;
 const strip=gallery.length?`<div class="gal-row"><span class="muted small">${esc(bgLabel('useThisSlot'))} · ${gallery.length}/${GALLERY_LIMIT}</span><div class="gal-strip">${gallery.map((p)=>`<span class="gal-thumb"><button type="button" class="gal-pick" data-gal-pic="${esc(p.id)}" data-tex="${esc(sl.tex)}" title="${esc(p.name)}"><img src="${esc(p.thumb)}" alt="${esc(p.name)}" loading="lazy"></button><button type="button" class="gal-del" data-gal-del="${esc(p.id)}" title="${esc(bgLabel('remove'))}" aria-label="${esc(bgLabel('remove'))}">×</button></span>`).join('')}</div></div>`:'';
 if(!im)return strip;
 const attrs=`data-tex="${esc(sl.tex)}"`;
 return `${strip}<div class="row"><label class="field"><span>${esc(bgLabel('resolution'))}</span><select data-bgt-opt="width" ${attrs}>${legalSizes(sl.width,sl.height).map(z=>`<option value="${z.width}" ${z.width===im.width?'selected':''}>${z.width}×${z.height}</option>`).join('')}</select></label><label class="field"><span>${esc(bgLabel('mode'))}</span><select data-bgt-opt="mode" ${attrs}>${['cover','contain','stretch'].map(v=>`<option value="${v}" ${im.options.mode===v?'selected':''}>${esc(bgLabel(v))}</option>`).join('')}</select></label>${flipHtml('bgt', attrs, im.options, true)}</div>${fitRowHtml('bgt', attrs, im.options, true)}${ditherHtml(attrs, im.options)}${bgtTpl()?.id === ARC_TPL ? warpHtml('bgt', attrs, im.options, true) : ''}`;
}
function bgtHtml() {
  const T = S.lib.templates || [];
  if (!T.length) return '';
  const tp = bgtTpl(), B = S.bgt;
  return `<details class="bgt panel" id="bgt" ${B.open ? 'open' : ''}><summary><b>${esc(t('bgtTitle'))}</b> <span class="muted">— ${esc(t('by'))} ${esc(authorName(tp.by))}</span></summary>
    <p class="muted" style="margin:6px 0 4px">${esc(t('bgtHint'))}</p>
    <p class="bgt-note">${esc(L({en:'Generated against battle view 50. If the picture is not fully visible, raise the battle view.',zh:'以50战斗视野为基准生成。假如图片显示不完全，请调高战斗视野。',es:'Generado con vista de combate 50. Si la imagen no se ve completa, sube la vista de combate.'}))}</p>    <div class="row"><label class="field"><span>${esc(t('bgtTemplate'))}</span><select id="bgtTpl">${T.map((x) => `<option value="${esc(x.id)}" ${x.id === tp.id ? 'selected' : ''}>${esc(L(x.name))}</option>`).join('')}</select></label></div>
    <div class="row"><b>${esc(bgLabel('gallery'))}</b> <span class="muted small">${B.gallery.length}/${GALLERY_LIMIT}</span><button type="button" class="ghost small" id="bgtClearGallery" ${B.gallery.length?'':'disabled'}>${esc(bgLabel('clear'))}</button></div><p class="fine">${esc(bgLabel('galleryHint'))} ${esc(bgLabel('galleryFull').replace('{n}', GALLERY_LIMIT))}</p>
    <div class="bgt-slots">${tp.slots.map((sl) => { const im = B.imgs[sl.tex]; const sizes = legalSizes(sl.width, sl.height).map((z) => `${z.width}×${z.height}`).join(', ');
      return `<div class="bgt-slot"><div class="bgt-pic${im ? ' has-pic' : ''}">${im ? `<img src="${im.url}" alt=""><canvas class="bgt-quant" data-tex="${esc(sl.tex)}" hidden></canvas><button type="button" class="bgt-zoom" data-quant-zoom="${esc(sl.tex)}" title="${esc(bgLabel('quantZoom'))}" aria-label="${esc(bgLabel('quantZoom'))}">⤢</button>` : `<span class="muted">${esc(t('bgtKeep'))}</span>`}</div>
        <div><b>${esc(L(sl.name))}</b> <span class="muted">${sl.width}×${sl.height}</span>
          <div class="muted small">${esc(t('bgtSizes'))}: ${esc(sizes)}</div>
          ${im ? `<div class="small">${esc(im.name)} · ${im.width}×${im.height}${im.resized ? ` <span class="warn">(${esc(t(im.resized.up ? 'bgtUpscaled' : 'bgtResized').replace('{a}', im.resized.from))})</span>` : ''}</div>` : ''}
          <div class="row"><button class="secondary small" data-pic="${esc(sl.tex)}">${esc(t('bgtChoose'))}</button>
            ${im ? `<button class="ghost small" data-unpic="${esc(sl.tex)}">${esc(t('remove'))}</button>` : ''}
            <label class="field inline"><span>${esc(t('bgtColors'))}</span><select data-col="${esc(sl.tex)}">${[16, 256].map((n) => `<option value="${n}" ${(B.colors[sl.tex] || sl.colors) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>${bgtOptionsHtml(sl,im)}</div></div>`; }).join('')}</div>
    <div class="row"><button class="ghost" id="bgtPrev" ${Object.keys(B.imgs).length ? '' : 'disabled'}>${icon('eye')}${esc(t('preview'))}</button>
      <button class="primary" id="bgtUse" ${Object.keys(B.imgs).length && S.selSlots.size ? '' : 'disabled'}>${esc(t('bgtUse'))} (${S.selSlots.size})</button>
      ${!S.selSlots.size ? `<span class="muted small">${esc(t('pickSlotsFirst'))}</span>` : ''}</div></details>`;
}
async function readPicture(file,sl,options={}) {
 if(!file || file.size>16*1024*1024 || !/^image\/(png|jpeg|webp|gif|bmp|x-ms-bmp)$/.test(file.type))throw Error('Choose a PNG, JPEG, WebP, GIF or BMP under 16 MiB.');
 const bmp=await createImageBitmap(file);
 try {
   if(!bmp.width||!bmp.height||bmp.width*bmp.height>24000000)throw Error('Image exceeds 24 megapixels.');
   const legal=legalSizes(sl.width,sl.height,options.maxShrink??16);
   const target=pickSize(legal,bmp.width,bmp.height,options.width);
   const {width:w,height:h}=target;
   const opts={mode:'cover',zoom:1,x:.5,y:.5,flip:false,warp:false,warpAmount:50,warpMode:'crop',ditherMode:'light',...options,width:w};
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const g=c.getContext('2d');g.imageSmoothingQuality='high';
   if(opts.mode==='contain'&&opts.fill!==false){g.fillStyle='#000';g.fillRect(0,0,w,h);}
   const rect=imageFit(bmp.width,bmp.height,w,h,opts);
   if(opts.flip){g.translate(w,0);g.scale(-1,1);}
   g.drawImage(bmp,rect.x,rect.y,rect.w,rect.h);
   g.setTransform(1,0,0,1,0,0);
   let rgba=g.getImageData(0,0,w,h).data;
   if(opts.warp){
     const bent=arcWarp(rgba,w,h,opts.warpAmount,opts.warpMode);
     if(bent!==rgba){rgba=bent;g.putImageData(new ImageData(rgba,w,h),0,0);}
   }
   return {name:file.name,width:w,height:h,rgba,url:c.toDataURL('image/png'),resized:w!==bmp.width||h!==bmp.height?{from:`${bmp.width}×${bmp.height}`,up:w*h>bmp.width*bmp.height}:null,source:file,options:opts};
 }finally{bmp.close();}
}
async function bgtModel() {
  const tp = bgtTpl(), tpl = await loadFile(tp.file), imgs = {};
  for (const [tex, im] of Object.entries(S.bgt.imgs)) imgs[tex] = { ...im, colors: S.bgt.colors[tex] || tp.slots.find((x) => x.tex === tex).colors };
  return buildFromTemplate(tpl, imgs);
}
let pictureRevision=0;
function wirePictureInputs(d,B,tp){
 const setPic=async(tex,file,opts={},remember=false)=>{
   const revision=++pictureRevision;
   try {
     const im=await readPicture(file,tp.slots.find(x=>x.tex===tex),opts);
     if(revision!==pictureRevision||bgtTpl()?.id!==tp.id)return;
     B.imgs[tex]=im;
     if(remember){try{await addGalleryPicture(file);B.gallery=await listGallery();}catch(error){toast(error.message||String(error),'warn');}}
   }catch(e){if(revision===pictureRevision)toast(e.message,'bad');}
   if(revision===pictureRevision&&S.tab==='battle'){renderPanel(true);restoreFitFocus();}
 };
 d.querySelector('#bgtClearGallery').onclick=async()=>{
   try{await clearGallery();}catch(error){toast(error.message||String(error),'bad');}
   B.gallery=[];renderPanel(true);
 };
 for(const b of d.querySelectorAll('[data-pic]'))b.onclick=async()=>{
   const [f]=await platform.pickFiles({accept:'image/png,image/jpeg,image/webp,image/gif,image/bmp'});
   if(f&&bgtTpl()?.id===tp.id)await setPic(b.dataset.pic,f,{},true);
 };
 for(const b of d.querySelectorAll('[data-gal-pic]'))b.onclick=async()=>{
   try{
     const record=await readGalleryPicture(b.dataset.galPic);
     if(!record||!record.blob)return;
     await setPic(b.dataset.tex,new File([record.blob],record.name,{type:record.type}),{});
   }catch(error){toast(error.message||String(error),'bad');}
 };
 for(const b of d.querySelectorAll('[data-gal-del]'))b.onclick=async(event)=>{
   event.preventDefault();event.stopPropagation();
   try{await removeGalleryPicture(b.dataset.galDel);B.gallery=await listGallery();}catch(error){toast(error.message||String(error),'bad');}
   renderPanel(true);
 };
 for(const input of d.querySelectorAll('[data-bgt-opt]')){
   const key=input.dataset.bgtOpt;
   if(input.type==='range'&&FIT_SPEC[key]){
     const num=d.querySelector(`[data-bgt-num="${key}"][data-tex="${input.dataset.tex}"]`);
     if(num)input.oninput=()=>{num.value=String(Math.round(Number(input.value)*100));};
   }
   if(key==='warpAmount'){
     const lbl=input.parentElement?.querySelector('.warp-val');
     if(lbl)input.oninput=()=>{lbl.textContent=input.value;};
   }
   input.onchange=()=>{
     const tex=input.dataset.tex,im=B.imgs[tex];if(!im)return;
     const v=input.type==='checkbox'?input.checked:(key==='mode'||key==='warpMode'||key==='ditherMode')?input.value:Number(input.value);
     void setPic(tex,im.source,{...im.options,[key]:v});
   };
 }
 for(const box of d.querySelectorAll('[data-bgt-num]')){
   const key=box.dataset.bgtNum,tex=box.dataset.tex;
   const range=d.querySelector(`[data-bgt-opt="${key}"][data-tex="${tex}"]`);
   box.oninput=()=>{if(range&&box.value!=='')range.value=String(fitValue(key,+box.value).value);};
   box.onchange=()=>{
     const im=B.imgs[tex];if(!im)return;
     const typed=Number(box.value),next=fitValue(key,box.value!==''&&Number.isFinite(typed)?typed:im.options[key]*100);
     box.value=String(next.pct);if(range)range.value=String(next.value);
     pendingFitFocus={prefix:'bgt',key,tex};
     void setPic(tex,im.source,{...im.options,[key]:next.value});
   };
 }
 for(const b of d.querySelectorAll('[data-bgt-reset]'))b.onclick=()=>{
   const tex=b.dataset.tex,im=B.imgs[tex];if(!im)return;
   void setPic(tex,im.source,{...im.options,zoom:1,x:.5,y:.5,flip:false});
 };
}
// ---- live quantisation preview -----------------------------------------------------
// The strip thumbnail and the 1:1 inspector both run the same indexImage()+
// ditherProfile() pair that buildFromTemplate() uses, so what you see is what the ROM gets.
const quantCache = new Map();
const quantIds = new WeakMap();
let quantIdSeq = 0, quantTimer = 0, quantRun = 0;

function quantColorsOf(tex) {
  const tp = bgtTpl();
  return S.bgt.colors[tex] || tp?.slots.find((x) => x.tex === tex)?.colors || 256;
}
function quantKeyOf(tex, im, colors) {
  let id = quantIds.get(im);
  if (!id) quantIds.set(im, id = ++quantIdSeq);
  const p = ditherProfile(im);
  return `${id}|${tex}|${colors}|${p.mode}|${p.amount}`;
}
function quantCanvasFor(tex, im, colors) {
  const key = quantKeyOf(tex, im, colors);
  const hit = quantCache.get(key);
  if (hit) return hit;
  const q = indexImage(im, colors, ditherProfile(im));
  const { width: w, height: h, rgba } = im;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const id = g.createImageData(w, h), d = id.data;
  for (let i = 0, n = w * h; i < n; i++) {
    const j = i * 4, k = q.idx[i];
    if (!k && rgba[j + 3] < 128) continue;
    const p = q.palette[k] || [0, 0, 0];
    d[j] = p[0]; d[j + 1] = p[1]; d[j + 2] = p[2]; d[j + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  quantCache.set(key, c);
  if (quantCache.size > 8) quantCache.delete(quantCache.keys().next().value);
  return c;
}
function scheduleQuant(delay = 200) { clearTimeout(quantTimer); quantTimer = setTimeout(paintQuant, delay); }
function paintQuant() {
  const run = ++quantRun;
  const d = $('bgt');
  if (!d || !bgtTpl()) return;
  for (const cv of d.querySelectorAll('canvas.bgt-quant')) {
    const tex = cv.dataset.tex, im = S.bgt.imgs[tex];
    const pic = cv.closest('.bgt-pic');
    if (!im) { cv.hidden = true; pic?.classList.remove('quant-ready'); continue; }
    const src = quantCanvasFor(tex, im, quantColorsOf(tex));
    if (run !== quantRun) return;
    if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(src, 0, 0);
    cv.hidden = false;
    pic?.classList.add('quant-ready');
  }
}
const Q = { s: 1, x: 0, y: 0, drag: null, which: 'quant', tex: '', im: null, colors: 256 };
function applyQuantView() {
  const wrap = $('quantWrap');
  if (!wrap) return;
  wrap.style.transform = `translate(${Q.x}px, ${Q.y}px) scale(${Q.s})`;
  const z = $('quantZoom');
  if (z) z.textContent = `${Math.round(Q.s * 100)}%`;
}
function fitQuantView() {
  const st = $('quantStage'), wrap = $('quantWrap');
  if (!st || !wrap) return;
  const w = wrap.offsetWidth || 1, h = wrap.offsetHeight || 1;
  Q.s = 1;
  Q.x = Math.max(8, (st.clientWidth - w) / 2);
  Q.y = Math.max(8, (st.clientHeight - h) / 2);
  applyQuantView();
}
function quantWhich(which) {
  Q.which = which;
  const o = $('quantOrig'), c = $('quantCanv');
  if (o) o.hidden = which !== 'orig';
  if (c) c.hidden = which !== 'quant';
  const wrap = $('quantWrap');
  if (wrap) {
    wrap.classList.toggle('is-orig', which === 'orig');
  }
  for (const b of $('quantSeg')?.querySelectorAll('button') || []) b.classList.toggle('on', b.dataset.q === which);
}
function openQuant(tex) {
  const im = S.bgt.imgs[tex];
  if (!im) return;
  Q.tex = tex; Q.im = im; Q.colors = quantColorsOf(tex); Q.drag = null;
  const stage = $('quantStage');
  stage.innerHTML = '<div class="quant-wrap" id="quantWrap"><img id="quantOrig" alt=""><canvas id="quantCanv"></canvas></div>';
  $('quantOrig').src = im.url;
  const src = quantCanvasFor(tex, im, Q.colors);
  const cv = $('quantCanv');
  cv.width = src.width; cv.height = src.height;
  cv.getContext('2d').drawImage(src, 0, 0);
  $('quantTitle').textContent = `${bgLabel('quantTitle')} · ${im.name}`;
  const hint = $('quantHint');
  if (hint) hint.textContent = bgLabel('quantHint');
  $('quantClose').setAttribute('aria-label', bgLabel('quantClose'));
  $('quantSeg').innerHTML = `<button type="button" data-q="orig">${esc(bgLabel('quantOrig'))}</button><button type="button" data-q="quant">${esc(bgLabel('quantColors').replace('{n}', Q.colors))}</button>`;
  for (const b of $('quantSeg').querySelectorAll('button')) b.onclick = () => quantWhich(b.dataset.q);
  $('quantZoom').textContent = '';
  $('quantModal').hidden = false;
  quantWhich('quant');
  fitQuantView();
}
function refreshQuantLabels() {
  if ($('quantModal').hidden || !Q.im) return;
  $('quantTitle').textContent = `${bgLabel('quantTitle')} · ${Q.im.name}`;
  const hint = $('quantHint');
  if (hint) hint.textContent = bgLabel('quantHint');
  $('quantClose').setAttribute('aria-label', bgLabel('quantClose'));
  $('quantSeg').innerHTML = `<button type="button" data-q="orig">${esc(bgLabel('quantOrig'))}</button><button type="button" data-q="quant">${esc(bgLabel('quantColors').replace('{n}', Q.colors))}</button>`;
  for (const b of $('quantSeg').querySelectorAll('button')) b.onclick = () => quantWhich(b.dataset.q);
  quantWhich(Q.which || 'quant');
}
function wireQuant() {
  const modal = $('quantModal');
  if (!modal || modal.dataset.wired) return;
  modal.dataset.wired = '1';
  const stage = $('quantStage');
  $('quantClose').onclick = () => { modal.hidden = true; };
  modal.onclick = (e) => { if (e.target === modal) modal.hidden = true; };
  stage.addEventListener('wheel', (e) => {
    if (modal.hidden) return;
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const next = Math.min(24, Math.max(0.1, Q.s * Math.exp(-e.deltaY * 0.0015)));
    Q.x = px - (px - Q.x) * (next / Q.s);
    Q.y = py - (py - Q.y) * (next / Q.s);
    Q.s = next;
    applyQuantView();
  }, { passive: false });
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || modal.hidden) return;
    Q.drag = { px: e.clientX, py: e.clientY, ox: Q.x, oy: Q.y };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!Q.drag) return;
    Q.x = Q.drag.ox + (e.clientX - Q.drag.px);
    Q.y = Q.drag.oy + (e.clientY - Q.drag.py);
    applyQuantView();
  });
  const stop = () => { Q.drag = null; stage.classList.remove('dragging'); };
  stage.addEventListener('pointerup', stop);
  stage.addEventListener('pointercancel', stop);
}
function wireBgt() {
  const d = $('bgt'); if (!d) return;
  const B = S.bgt, tp = bgtTpl();
  d.ontoggle = () => { B.open = d.open; };
  $('bgtTpl').onchange = (e) => { ++pictureRevision; B.tpl = e.target.value; B.imgs = {}; B.colors = {}; renderPanel(true); };
  wirePictureInputs(d,B,tp);
  for (const b of d.querySelectorAll('[data-unpic]')) b.onclick = () => { ++pictureRevision; delete B.imgs[b.dataset.unpic]; renderPanel(true); };
  for (const s of d.querySelectorAll('[data-col]')) s.onchange = () => { B.colors[s.dataset.col] = +s.value; scheduleQuant(0); };
  for (const z of d.querySelectorAll('[data-quant-zoom]')) z.onclick = () => { wireQuant(); openQuant(z.dataset.quantZoom); };
  for (const pic of d.querySelectorAll('.bgt-pic.has-pic')) {
    pic.title = bgLabel('quantToggle');
    pic.onclick = (e) => { if (e.target.closest('.bgt-zoom')) return; pic.classList.toggle('show-orig'); };
  }
  wireQuant();
  scheduleQuant(120);
  $('bgtPrev').onclick = async () => {
    busy(t('building')); await tick();
    try { const model = await bgtModel(); busy(''); const m = [...S.selSlots][0] ?? 34; const slot = S.lib.battle.slots.find((x) => x.model === m);
      openViewer({ title: t('bgtName'), titleFn: () => t('bgtName'), model, anim: null, kind: 'scene', original: S.rom ? { model: romMember(S.lib.battle.path, m), anim: slot ? romMember(S.lib.battle.path, slot.anim) : null, label: slotName(m) } : null, fileBase: 'my-background' });
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
  $('bgtUse').onclick = async () => {
    if (needsRom()) return;
    if (!S.selSlots.size) { toast(t('pickSlotsFirst'), 'warn'); return; }
    busy(t('building')); await tick();
    try {
      const model = await bgtModel(); const slots = [...S.selSlots].sort((a, b) => a - b);
      for (const m of slots) delete S.picks.battle[m];
      S.picks.custom = S.picks.custom.filter((c) => !(c.bgt && c.slots.some((m) => slots.includes(m))));
      S.picks.custom.push({ id: Date.now().toString(36), bgt: true, slots, name: `${t('bgtName')} (${Object.values(S.bgt.imgs).map((x) => x.name).join(', ')})`, sub: `${slots.map(slotName).join(', ')} · ${t('sceneModelOnly')}`, writes: slots.map((m) => ({ path: S.lib.battle.path, member: m, data: model })) });
      busy(''); toast(t('bgtAdded'), 'ok'); renderPanel(true); await refreshChanges();
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
}

// ---- make your own surf model from two templates (MaToRiuKo)
// The flat 20x20 platform replaces one 512 texture; the 3D surfboard replaces its
// deck texture and keeps the rail/logo textures. Both target the same surf member.
const SURF_PATH = 'a/0/7/5', SURF_MEMBER = 49;
const SURF_REF = '477bc39c.nsbmd';
const SURF_LOGO_TEX = '_56MATORIUKO_png';
// The 8×8 fully transparent texture already shipped for the hidden battle disc.
const SURF_HIDE_FILE = 'c687904fcfe5ac77.nsbmd', SURF_HIDE_TEX = 'matoriuko_png';
let surfHideImageCache = null, surfHideUrlCache = null;
function surfHidePictureUrl() {
  if (!surfHideUrlCache) {
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    surfHideUrlCache = c.toDataURL('image/png');
  }
  return surfHideUrlCache;
}
async function surfHidePicture() {
  if (surfHideImageCache) return surfHideImageCache;
  let rgba = new Uint8Array(8 * 8 * 4);
  try {
    const bytes = await loadFile(SURF_HIDE_FILE);
    const model = parseBmd0(bytes);
    const tex = model.textures.find((t) => t.name === SURF_HIDE_TEX && t.width === 8 && t.height === 8)
      || model.textures.find((t) => t.width === 8 && t.height === 8);
    if (tex) {
      const { pal } = choosePalette(model.palettes, tex.name, null);
      const decoded = decodeTex0(new Reader(bytes), model.tex0, tex, pal, 'matoriuko');
      if (decoded.rgba) rgba = decoded.rgba;
    }
  } catch (e) {
    console.warn('pre-stored transparent 8×8 texture unavailable', e);
  }
  // Force alpha to zero: the logo must disappear even if the stored asset changes later.
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 0;
  surfHideImageCache = {
    width: 8, height: 8, rgba,
    name: '8×8 transparent',
    url: surfHidePictureUrl(),
    options: { mode: 'stretch', zoom: 1, x: 0.5, y: 0.5, flip: false },
    resized: null,
  };
  return surfHideImageCache;
}
const surfShape = () => {
  const list = (S.lib.templates || []).filter((x) => x.kind === 'surf');
  return S.surfPlat.shape === 'board' && list.some((x) => x.id === 'surf-board') ? 'board' : 'flat';
};
const surfState = () => S.surfPlat[surfShape()];
const surfPlatTpl = () => {
  const list = (S.lib.templates || []).filter((x) => x.kind === 'surf');
  const want = surfShape() === 'board' ? 'surf-board' : 'surf-platform';
  return list.find((x) => x.id === want) || list.find((x) => x.id === 'surf-platform') || list[0];
};
function surfPlatLabel(key, vars) {
  const shape = surfShape();
  const s = L({
    title: { en: 'Your own surf model', zh: '自定义冲浪模型', es: 'Tu propio modelo de surf' },
    shapeFlat: { en: 'Flat texture swap', zh: '平面贴图替换', es: 'Cambio de textura plana' },
    shapeFlatDesc: { en: '20×20 flat platform. One picture replaces the whole platform texture; the shape and position stay fixed.', zh: '20×20 平面平台。一张图片替换整个平台贴图，形状和位置不变。', es: 'Plataforma plana de 20×20. Una imagen sustituye toda la textura; la forma y la posición no cambian.' },
    shapeBoard: { en: 'Custom surfboard template', zh: '自定义冲浪板模板', es: 'Plantilla de tabla de surf personalizada' },
    shapeBoardDesc: { en: '3D surfboard: deck, rail and logo are separate slots. Pick one, then swap its picture, shift its hue or recolour it.', zh: '立体冲浪板。板面、板缘、标志分成三个槽位；点一个槽位再换图、调色相或取色换色。', es: 'Tabla 3D: cubierta, borde y logo son ranuras separadas. Elige una y cambia su imagen, tono o recambio de color.' },
    hint: shape === 'board'
      ? { en: 'The three slots stay collapsed until you pick one. Each slot accepts its own picture, hue and pick-and-replace recolouring. Empty slots keep the template art, so the full surfboard is visible without any picture; the live preview is on the right.', zh: '三个槽位默认收起，点一个才展开它的换图、色相和取色换色。没换图的槽位保留模板贴图，所以不上传图片也能看到完整冲浪板；右边是实时预览。', es: 'Las tres ranuras están plegadas hasta que elijas una. Cada ranura acepta su imagen, tono y recambio de color. Las ranuras vacías conservan el arte de la plantilla, así que la tabla completa se ve sin ninguna imagen; la vista previa está a la derecha.' }
      : { en: 'Drop or choose a picture. It replaces the template texture; transparent pixels stay transparent in game (alpha under 50% disappears). The 20×20 flat shape and its position never change.', zh: '拖入或选择一张图片，直接替换模板贴图。透明像素在游戏里保持透明（透明度低于 50% 的像素会消失）。20×20 平面形状和位置不变。', es: 'Suelta o elige una imagen. Sustituye la textura de la plantilla; los píxeles transparentes siguen transparentes (el alfa bajo 50% desaparece). La forma plana de 20×20 y su posición no cambian.' },
    drop: { en: 'Drop a picture here', zh: '把图片拖到这里', es: 'Suelta una imagen aquí' },
    templateArt: { en: 'Template texture — drop a picture to replace it', zh: '模板自带贴图——拖入图片可替换', es: 'Textura de la plantilla: suelta una imagen para cambiarla' },
    pick: { en: 'Choose picture', zh: '选择图片', es: 'Elegir imagen' },
    picture: shape === 'board'
      ? { en: 'Surfboard deck', zh: '冲浪板板面', es: 'Cubierta de la tabla' }
      : { en: 'Platform picture', zh: '平台图片', es: 'Imagen de la plataforma' },
    indexed: { en: 'Indexed colours', zh: '索引色', es: 'Colores indexados' },
    indexedHint: { en: '256 colours by default; index 0 is transparent.', zh: '默认 256 色；索引 0 为透明。', es: '256 colores por defecto; el índice 0 es transparente.' },
    keep: { en: 'Template texture kept', zh: '保留模板贴图', es: 'Textura de la plantilla conservada' },
    hideLogo: { en: 'Hide logo', zh: '隐藏标志', es: 'Ocultar logo' },
    showLogo: { en: 'Restore logo', zh: '恢复标志', es: 'Mostrar logo' },
    hidden: { en: 'hidden', zh: '已隐藏', es: 'oculto' },
    hideHint: { en: 'The pre-stored 8×8 transparent texture replaces the logo. Click “Restore logo” to bring the previous logo back.', zh: '已用站内预存的 8×8 透明贴图替换标志；点“恢复标志”可还原之前的标志。', es: 'La textura transparente 8×8 guardada sustituye el logo. Pulsa «Mostrar logo» para recuperar el anterior.' },
    slotPickHint: { en: 'Pick one slot to open its picture and edit controls; the preview on the right updates live.', zh: '先点一个槽位，下面只展开它的图片和编辑；右侧实时预览。', es: 'Elige una ranura para abrir su imagen y controles; la vista previa de la derecha se actualiza en vivo.' },
    statusTemplate: { en: 'template texture', zh: '模板贴图', es: 'textura de la plantilla' },
    statusImage: { en: 'picture swapped', zh: '已换图', es: 'imagen cambiada' },
    live: { en: 'Live preview', zh: '实时预览', es: 'Vista en vivo' },
    statusColor: { en: 'recolour {n}', zh: '换色 {n}', es: 'recambio {n}' },
    liveHint: { en: 'Drag to rotate · wheel to zoom · double-click to reset', zh: '拖动旋转 · 滚轮缩放 · 双击复位', es: 'Arrastra para girar · rueda para acercar · doble clic para restablecer' },
    sourceEmpty: { en: 'Click a colour on the slot thumbnail or the live preview', zh: '在左侧缩略图或右侧预览里点一下要替换的颜色', es: 'Haz clic en un color de la miniatura o de la vista previa' },
    pickArmed: { en: 'Click the slot thumbnail or the preview on the right to sample a colour.', zh: '现在点左侧缩略图或右侧预览取色。', es: 'Haz clic en la miniatura o en la vista previa de la derecha para tomar un color.' },
    pickThumb: { en: 'Click the thumbnail to sample a colour', zh: '点缩略图取色', es: 'Haz clic en la miniatura para tomar un color' },
    pickIdle: { en: 'Pick another colour to add this one, or choose the target colour.', zh: '再取一色会把当前改色加入本次，或直接选目标色。', es: 'Toma otro color para añadir este, o elige el color destino.' },
    colorAdd: { en: 'Add this recolour', zh: '把这次改色加入本次', es: 'Añadir este recambio' },
    colorReset: { en: 'Reset recolours', zh: '重置换色', es: 'Restablecer recambios' },
    colorOps: { en: 'Recolours in this pass', zh: '本次改色', es: 'Recambios de este lote' },
    colorNoOps: { en: 'No recolours yet. Pick a colour from the thumbnail or preview.', zh: '还没有改色项，先从左侧缩略图或右侧预览取一色。', es: 'Aún no hay recambios. Toma un color de la miniatura o de la vista previa.' },
    colorScopeHint: { en: 'Only this slot’s palette changes; the other two slots keep their colours.', zh: '只改这个槽位的调色板，另外两个槽位不受影响。', es: 'Solo cambia la paleta de esta ranura; las otras dos conservan sus colores.' },
    toleranceHint: { en: 'A wider tolerance matches more nearby colours.', zh: '容差越大，命中的相近颜色越多。', es: 'Cuanto mayor la tolerancia, más colores cercanos coinciden.' },
    hue: { en: 'Hue', zh: '色相', es: 'Tono' },
    hueReset: { en: 'Reset hue', zh: '重置色相', es: 'Restablecer tono' },
    hueHint: { en: '0° keeps the original colours. Negative and positive angles rotate the hue.', zh: '0° 保持原色；正负角度会旋转色相。', es: '0° mantiene los colores originales. Los ángulos negativos y positivos giran el tono.' },
    boardMade: { en: 'Built surfboard: {n} slot(s) changed · {size} KB', zh: '已生成冲浪板：{n} 个槽位有改动 · {size} KB', es: 'Tabla generada: {n} ranura(s) modificada(s) · {size} KB' },
    changed: { en: 'Changed: {slots}', zh: '已改动：{slots}', es: 'Modificado: {slots}' },
    baseHint: { en: 'Nothing changed yet — preview and apply use the full template surfboard.', zh: '还没有改动——预览和应用都会使用完整的模板冲浪板。', es: 'Aún no hay cambios: la vista previa y la aplicación usan la tabla completa de la plantilla.' },
    baseShort: { en: 'template art', zh: '模板原样', es: 'arte original' },
    liveChanged: { en: '{n} slot(s) changed', zh: '{n} 个槽位有改动', es: '{n} ranura(s) modificada(s)' },
    sizes: shape === 'board'
      ? { en: 'Each slot accepts its own sizes.', zh: '每个槽位支持自己的尺寸。', es: 'Cada ranura admite sus propios tamaños.' }
      : { en: 'The game accepts 512/256/128/64/32/16/8. 512 is the template size.', zh: '游戏可识别 512/256/128/64/32/16/8。模板默认 512。', es: 'El juego acepta 512/256/128/64/32/16/8. 512 es el tamaño de la plantilla.' },
    slotSizes: { en: 'Accepts {sizes}. Template is {w}×{w}.', zh: '支持 {sizes}；模板默认 {w}×{w}。', es: 'Admite {sizes}. La plantilla es {w}×{w}.' },
    made: { en: 'Built model: {w}×{w} · {colors} colours · {size} KB', zh: '已生成：{w}×{w} · {colors} 色 · {size} KB', es: 'Modelo generado: {w}×{w} · {colors} colores · {size} KB' },
    baseMade: { en: 'Built model: template art · {size} KB', zh: '已生成：模板自带板面 · {size} KB', es: 'Modelo generado: arte de la plantilla · {size} KB' },
    transparent: { en: 'has transparency', zh: '含透明', es: 'con transparencia' },
    opaque: { en: 'fully opaque', zh: '完全不透明', es: 'totalmente opaco' },
    apply: { en: 'Use for surf', zh: '用到冲浪槽位', es: 'Usar en surf' },
    applied: { en: 'Custom surf model applied. It replaces the surf model when you save.', zh: '已应用自定义冲浪模型，保存时会替换冲浪模型。', es: 'Modelo de surf personalizado aplicado. Sustituirá el modelo de surf al guardar.' },
    noPicture: { en: 'Drop or choose a picture first.', zh: '请先拖入或选择图片。', es: 'Suelta o elige una imagen primero.' },
    target: { en: 'Surf model · a/0/7/5 #49', zh: '冲浪模型 · a/0/7/5 #49', es: 'Modelo de surf · a/0/7/5 #49' },
    name: shape === 'board'
      ? { en: 'Custom surfboard template', zh: '自定义冲浪板模板', es: 'Plantilla de tabla de surf personalizada' }
      : { en: 'Flat texture swap', zh: '平面贴图替换', es: 'Cambio de textura plana' },
  }[key]);
  return vars ? Object.entries(vars).reduce((a, [k, v]) => a.replaceAll('{' + k + '}', v), s) : s;
}
/** The two model slots, mirroring the battle disc's shape cards. */
function surfPlatShapeHtml() {
  const hasBoard = (S.lib.templates || []).some((x) => x.kind === 'surf' && x.id === 'surf-board');
  const cur = surfShape();
  const card = (id, labelKey, descKey) => {
    const on = cur === id;
    return `<button type="button" class="shape-card${on ? ' on' : ''}" data-surfplat-shape="${id}" aria-pressed="${on}"><b>${esc(surfPlatLabel(labelKey))}</b><span>${esc(surfPlatLabel(descKey))}</span></button>`;
  };
  return `<div class="shape-row">${card('flat', 'shapeFlat', 'shapeFlatDesc')}${hasBoard ? card('board', 'shapeBoard', 'shapeBoardDesc') : ''}</div>`;
}
function surfPlatOptionsHtml(im, B) {
  const o = B.options;
  return `<div class="row"><label class="field"><span>${esc(bgLabel('mode'))}</span><select data-surfplat-opt="mode" ${im ? '' : 'disabled'}>${['cover', 'contain', 'stretch'].map((v) => `<option value="${v}" ${o.mode === v ? 'selected' : ''}>${esc(bgLabel(v))}</option>`).join('')}</select></label>${flipHtml('surfplat', '', o, !!im)}</div>${fitRowHtml('surfplat', '', o, !!im)}`;
}
function surfPlatHtml() {
  const tp = surfPlatTpl();
  if (!tp) return '';
  const shape = surfShape();
  if (shape === 'board') return surfBoardHtml(tp);
  const B = surfState(), im = B.img, sl = tp.slots[0];
  const sizes = legalSizes(sl.width, sl.height, 64).map((z) => z.width);
  const canBuild = !!im || shape === 'board';
  const slotW = sl.width || 512, slotH = sl.height || 512;
  return `<details class="bgt panel" id="surfPlat" ${B.open || S.surfPlat.open ? 'open' : ''}><summary><b>${esc(surfPlatLabel('title'))}</b> <span class="muted">— ${esc(t('by'))} ${esc(authorName(tp.by))}</span></summary>
    <p class="muted" style="margin:6px 0 4px">${esc(surfPlatLabel('hint'))}</p>
    ${surfPlatShapeHtml()}
    <div class="bgt-slots"><div class="bgt-slot"><div class="bgt-pic surf-drop${im ? ' has-pic' : ''}" id="surfPlatDrop" data-surfplat-drop role="button" tabindex="0" aria-label="${esc(surfPlatLabel('drop'))}">
      ${im ? `<img src="${im.url}" alt="">` : `<span class="muted">${esc(surfPlatLabel(shape === 'board' ? 'templateArt' : 'drop'))}</span>`}</div>
      <div><b>${esc(surfPlatLabel('picture'))}</b> <span class="muted">${slotW}×${slotH}</span>
        <div class="muted small">${esc(surfPlatLabel('sizes'))}</div>
        <div class="row"><button class="secondary small" id="surfPlatPick">${esc(surfPlatLabel('pick'))}</button>
          ${im ? `<button class="ghost small" id="surfPlatUnpic">${esc(t('remove'))}</button>` : ''}
          <label class="field inline"><span>${esc(bgLabel('resolution'))}</span><select id="surfPlatSize">${sizes.map((n) => `<option value="${n}" ${n === B.size ? 'selected' : ''}>${n}×${n}</option>`).join('')}</select></label>
          <label class="field inline"><span>${esc(surfPlatLabel('indexed'))}</span><select id="surfPlatColors">${[16, 256].map((n) => `<option value="${n}" ${B.colors === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
        <div class="fine">${esc(surfPlatLabel('indexedHint'))}</div>
        ${im ? `<div class="small">${esc(im.name)} · ${im.width}×${im.height}${im.resized ? ` <span class="warn">(${esc(t(im.resized.up ? 'bgtUpscaled' : 'bgtResized').replace('{a}', im.resized.from))})</span>` : ''}</div>` : ''}
        ${B.built ? `<div class="small">${esc(B.built.base ? surfPlatLabel('baseMade', { size: (B.built.bytes.length / 1024).toFixed(1) }) : surfPlatLabel('made', { w: B.built.width, colors: B.built.colors, size: (B.built.bytes.length / 1024).toFixed(1) }))}${B.built.base ? '' : ` · ${esc(surfPlatLabel(B.built.transparent ? 'transparent' : 'opaque'))}`}</div>` : ''}
        ${surfPlatOptionsHtml(im, B)}</div></div></div>
    <div class="row"><button class="ghost" id="surfPlatPrev" ${canBuild ? '' : 'disabled'}>${icon('eye')}${esc(t('preview'))}</button>
      <button class="primary" id="surfPlatUse" ${canBuild ? '' : 'disabled'}>${esc(surfPlatLabel('apply'))}</button><span class="muted small">${esc(surfPlatLabel('target'))}</span></div></details>`;
}
function surfBoardSlot(sl) {
  const B = S.surfPlat.board;
  if (!B.slots) B.slots = Object.create(null);
  let st = B.slots[sl.tex];
  if (!st) {
    st = B.slots[sl.tex] = {
      tex: sl.tex, size: sl.width, colors: sl.colors || 256, hue: 0,
      img: null, source: null,
      hidden: false, hiddenPrev: null,
      options: { mode: 'cover', zoom: 1, x: 0.5, y: 0.5, flip: false },
      tintMode: 'hue', edits: [], pickSource: null,
      pickTarget: { ...TONE_TARGET_DEFAULT },
      pickTolerance: TONE_TOLERANCE_DEFAULT, pickPreserve: true,
      neutralMode: 'band', pickArmed: false,
    };
  }
  st.tex = sl.tex;
  return st;
}
function surfSlotCurrentEdit(st) {
  if (!st.pickSource) return null;
  const neutral = toneSaturation(st.pickSource.r, st.pickSource.g, st.pickSource.b) < 0.06;
  return {
    source: toneColorCopy(st.pickSource),
    target: toneColorCopy(st.pickTarget) || { ...TONE_TARGET_DEFAULT },
    tolerance: Math.max(0, Math.min(60, Math.round(Number(st.pickTolerance ?? TONE_TOLERANCE_DEFAULT)))),
    preserve: st.pickPreserve !== false,
    mode: neutral ? (st.neutralMode === 'exact' ? 'exact' : 'neutral') : 'hue',
  };
}
function surfSlotOperations(st) {
  const ops = (st.edits || []).map(toneEditCopy).filter(Boolean);
  if (st.pickSource) {
    const cur = surfSlotCurrentEdit(st);
    if (cur) ops.push(cur);
  }
  return ops;
}
function surfSlotCommit(st) {
  const cur = surfSlotCurrentEdit(st);
  if (!cur) return false;
  st.edits = (st.edits || []).concat(cur);
  st.pickSource = null;
  st.pickArmed = false;
  return true;
}
function surfSlotTintChanged(st) {
  if (st.tintMode === 'pick') return surfSlotOperations(st).length;
  return Math.round(st.hue) !== 0;
}
function surfSlotStatus(st) {
  if (st.hidden) return surfacePlatHiddenLabel();
  const bits = [];
  if (st.img) bits.push(surfPlatLabel('statusImage'));
  else bits.push(surfPlatLabel('statusTemplate'));
  if (st.tintMode === 'hue') {
    const hue = Math.round(st.hue);
    if (hue) bits.push(`${hue > 0 ? '+' : ''}${hue}°`);
  } else {
    const n = surfSlotOperations(st).length;
    if (n) bits.push(surfPlatLabel('statusColor', { n }));
  }
  return bits.join(' · ');
}
function surfacePlatHiddenLabel() {
  return `${surfPlatLabel('hidden')} · 8×8`;
}
function surfBoardChangedParts(tp) {
  const parts = [];
  for (const sl of tp.slots) {
    const st = surfBoardSlot(sl);
    if (!st.img && !surfSlotTintChanged(st)) continue;
    const label = L(sl.name);
    if (st.hidden) parts.push(`${label} ${surfPlatLabel('hidden')}`);
    else if (st.tintMode === 'hue' && Math.round(st.hue)) parts.push(`${label} ${st.hue > 0 ? '+' : ''}${Math.round(st.hue)}°`);
    else if (st.tintMode === 'pick' && surfSlotOperations(st).length) parts.push(`${label} ${surfPlatLabel('statusColor', { n: surfSlotOperations(st).length })}`);
    else parts.push(label);
  }
  return parts;
}
function surfBoardHueHtml(st) {
  const attrs = `data-tex="${esc(st.tex)}"`;
  return `<div class="row bgt-fit surf-hue"><span class="muted small">${esc(surfPlatLabel('hue'))}</span>
    <div class="scale-line"><input type="range" data-surfplat-hue ${attrs} min="-180" max="180" step="1" value="${st.hue}" aria-label="${esc(surfPlatLabel('hue'))}"><span class="num-box"><input type="number" data-surfplat-hue-num ${attrs} min="-180" max="180" step="1" value="${st.hue}" inputmode="numeric"></span><span class="pct">°</span></div>
    <button type="button" class="ghost small bgt-reset" data-surfplat-hue-reset ${attrs} title="${esc(surfPlatLabel('hueReset'))}" aria-label="${esc(surfPlatLabel('hueReset'))}"><span aria-hidden="true">↺</span></button></div>
    <div class="fine">${esc(surfPlatLabel('hueHint'))}</div>`;
}
function surfBoardSlotOptionsHtml(st) {
  const attrs = `data-tex="${esc(st.tex)}"`;
  return `<div class="row"><label class="field"><span>${esc(bgLabel('mode'))}</span><select data-surfplat-opt="mode" ${attrs} ${st.img ? '' : 'disabled'}>${['cover', 'contain', 'stretch'].map((v) => `<option value="${v}" ${st.options.mode === v ? 'selected' : ''}>${esc(bgLabel(v))}</option>`).join('')}</select></label>${flipHtml('surfplat', attrs, st.options, !!st.img)}</div>${fitRowHtml('surfplat', attrs, st.options, !!st.img)}`;
}
function surfBoardTabsHtml(tp) {
  const cur = S.surfPlat.board.slot;
  return `<div class="surf-board-tabs">${tp.slots.map((sl) => {
    const st = surfBoardSlot(sl);
    const on = cur === sl.tex;
    const thumb = st.img?.url || sl.preview;
    return `<button type="button" class="surf-slot-tab${on ? ' on' : ''}" data-surfplat-tab="${esc(sl.tex)}" aria-pressed="${on}">
      <span class="surf-slot-thumb">${thumb ? `<img src="${esc(thumb)}" alt="">` : `<span class="muted">?</span>`}</span>
      <span class="surf-slot-copy"><b>${esc(L(sl.name))}</b><span data-surfplat-tab-status="${esc(sl.tex)}">${esc(surfSlotStatus(st))}</span></span>
      <span class="surf-slot-dim">${sl.width}×${sl.height}</span>
    </button>`;
  }).join('')}</div>`;
}
function surfBoardTintModeHtml(st) {
  const pick = st.tintMode === 'pick';
  return `<div class="row surf-tint-row"><span class="muted small">${esc(toneLabel('modeTitle'))}</span>
    <div class="tone-modebar surf-tint-mode">
      <button type="button" class="tone-mode${pick ? '' : ' on'}" data-surfplat-tint="hue" aria-pressed="${!pick}">${esc(toneLabel('modeHue'))}</button>
      <button type="button" class="tone-mode${pick ? ' on' : ''}" data-surfplat-tint="pick" aria-pressed="${pick}">${esc(toneLabel('modePick'))}</button>
    </div></div>`;
}
function surfBoardColorOpsHtml(st) {
  const ops = st.edits || [];
  const head = `<div class="tone-edit-head"><span>${esc(surfPlatLabel('colorOps'))}</span><span>${ops.length}</span></div>`;
  if (!ops.length) return `<div class="tone-edits surf-color-ops">${head}<div class="fine">${esc(surfPlatLabel('colorNoOps'))}</div></div>`;
  return `<div class="tone-edits surf-color-ops">${head}<div class="tone-edit-items">${ops.map((op, i) => {
    const meta = op.mode === 'exact' ? toneLabel('editExact') : `${op.tolerance}${op.mode === 'neutral' ? '%' : '°'}`;
    return `<span class="tone-edit-item"><span class="tone-edit-swatch" style="background:${toneHex(op.source)}"></span><span class="tone-edit-arrow">→</span><span class="tone-edit-swatch" style="background:${toneHex(op.target)}"></span><span class="tone-edit-meta">${esc(meta)}</span><button type="button" class="tone-edit-del" data-surfplat-op-del="${i}" aria-label="${esc(toneLabel('editRemove'))}">×</button></span>`;
  }).join('')}</div></div>`;
}
function surfBoardColorHtml(st) {
  const src = toneColorCopy(st.pickSource);
  const neutral = !!src && toneSaturation(src.r, src.g, src.b) < 0.06;
  const target = toneColorCopy(st.pickTarget) || { ...TONE_TARGET_DEFAULT };
  const armed = !!st.pickArmed;
  const armText = armed ? toneLabel('pickCancel') : src ? toneLabel('pickArmAgain') : toneLabel('pickArm');
  const hint = armed ? surfPlatLabel('pickArmed') : src ? surfPlatLabel('pickIdle') : surfPlatLabel('sourceEmpty');
  const tol = Math.max(0, Math.min(60, Math.round(Number(st.pickTolerance ?? TONE_TOLERANCE_DEFAULT))));
  const hasOps = (st.edits || []).length > 0 || !!src;
  return `<div class="surf-color-panel">
    <div class="tone-source-row">
      <span class="tone-swatch${src ? '' : ' is-empty'}" data-surfplat-source-swatch${src ? ` style="background:${toneHex(src)}"` : ''}></span>
      <span class="tone-target-hex" data-surfplat-source-hex>${src ? toneHex(src) : '—'}</span>
      <button type="button" class="secondary small" data-surfplat-arm>${esc(armText)}</button>
    </div>
    <div class="fine surf-pick-hint" data-surfplat-pick-hint>${esc(hint)}</div>
    <div class="tone-target-row"><span class="muted small">${esc(toneLabel('target'))}</span>
      <input type="color" class="tone-color-input" data-surfplat-target value="${toneHex(target).toLowerCase()}" aria-label="${esc(toneLabel('target'))}">
      <span class="tone-target-hex" data-surfplat-target-hex>${toneHex(target)}</span>
      <span class="fine">${esc(toneLabel('targetHint'))}</span></div>
    <div class="tone-tolerance-box"><div class="row"><span class="muted small">${esc(toneLabel(neutral ? 'neutralRange' : 'tolerance'))}</span>
      <div class="scale-line"><input type="range" data-surfplat-tolerance min="0" max="60" step="1" value="${tol}" aria-label="${esc(toneLabel('tolerance'))}"><span class="num-box"><input type="number" data-surfplat-tolerance-num min="0" max="60" step="1" value="${tol}" inputmode="numeric" aria-label="${esc(toneLabel('toleranceInput'))}"></span><span class="pct">${neutral ? '%' : '°'}</span></div></div>
      <div class="fine">${esc(neutral ? toneLabel(st.neutralMode === 'exact' ? 'neutralExactHint' : 'neutralBandHint') : surfPlatLabel('toleranceHint'))}</div></div>
    <label class="tone-check"><input type="checkbox" data-surfplat-preserve ${st.pickPreserve !== false ? 'checked' : ''}>${esc(toneLabel('preserve'))}</label>
    <div class="tone-neutral-box" data-surfplat-neutral-box ${neutral ? '' : 'hidden'}><span class="tone-neutral-title">${esc(toneLabel('neutralMatch'))}</span>
      <div class="tone-modebar"><button type="button" class="tone-mode${st.neutralMode !== 'exact' ? ' on' : ''}" data-surfplat-neutral="band" aria-pressed="${st.neutralMode !== 'exact'}">${esc(toneLabel('neutralBand'))}</button><button type="button" class="tone-mode${st.neutralMode === 'exact' ? ' on' : ''}" data-surfplat-neutral="exact" aria-pressed="${st.neutralMode === 'exact'}">${esc(toneLabel('neutralExact'))}</button></div>
      <div class="fine" data-surfplat-neutral-hint>${esc(toneLabel(st.neutralMode === 'exact' ? 'neutralExactHint' : 'neutralBandHint'))}</div></div>
    ${surfBoardColorOpsHtml(st)}
    <div class="row"><button type="button" class="secondary small" data-surfplat-color-add ${src ? '' : 'disabled'}>${esc(surfPlatLabel('colorAdd'))}</button><button type="button" class="ghost small" data-surfplat-color-reset ${hasOps ? '' : 'disabled'}>${esc(surfPlatLabel('colorReset'))}</button></div>
    <div class="fine" data-surfplat-pick-info></div>
    <div class="fine">${esc(surfPlatLabel('colorScopeHint'))}</div>
  </div>`;
}
function surfBoardSlotHtml(sl) {
  const st = surfBoardSlot(sl), im = st.img, hidden = !!st.hidden;
  const hideable = sl.tex === SURF_LOGO_TEX;
  const pickReady = !hidden && st.tintMode === 'pick';
  const sizes = legalSizes(sl.width, sl.height, 64).map((z) => `${z.width}×${z.height}`).join(' / ');
  const art = sl.preview ? `<img src="${esc(sl.preview)}" alt="" class="surf-slot-art">` : `<span class="muted">${esc(surfPlatLabel('templateArt'))}</span>`;
  return `<div class="surf-board-editor" data-surfplat-slot="${esc(sl.tex)}">
    <div class="bgt-slot"><div class="bgt-pic surf-drop${im && !hidden ? ' has-pic' : ''}${pickReady ? ' pick-ready' : ''}" data-surfplat-drop data-tex="${esc(sl.tex)}" role="button" tabindex="0" aria-label="${esc(surfPlatLabel(pickReady ? 'pickThumb' : 'drop'))}">
      ${hidden ? `<span class="muted">8×8 · ${esc(surfPlatLabel('hidden'))}</span>` : im ? `<img src="${im.url}" alt="">` : art}
    </div>
    <div><b>${esc(L(sl.name))}</b>
      <div class="muted small">${esc(surfPlatLabel('slotSizes', { sizes, w: sl.width }))}</div>
      ${hidden ? `<div class="small">${esc(surfPlatLabel('hidden'))} · 8×8</div>` : im ? `<div class="small">${esc(im.name)} · ${im.width}×${im.height}${im.resized ? ` <span class="warn">(${esc(t(im.resized.up ? 'bgtUpscaled' : 'bgtResized').replace('{a}', im.resized.from))})</span>` : ''}</div>` : `<div class="small muted">${esc(surfPlatLabel('keep'))}</div>`}
      <div class="row"><button class="secondary small" data-surfplat-pick data-tex="${esc(sl.tex)}">${esc(surfPlatLabel('pick'))}</button>
        ${hideable ? `<button class="secondary small" data-surfplat-hide data-tex="${esc(sl.tex)}" aria-pressed="${hidden}">${esc(surfPlatLabel(hidden ? 'showLogo' : 'hideLogo'))}</button>` : ''}
        ${im ? `<button class="ghost small" data-surfplat-unpic data-tex="${esc(sl.tex)}">${esc(t('remove'))}</button>` : ''}
        <label class="field inline"><span>${esc(bgLabel('resolution'))}</span><select data-surfplat-size data-tex="${esc(sl.tex)}" ${hidden ? 'disabled' : ''}>${legalSizes(sl.width, sl.height, 64).map((z) => `<option value="${z.width}" ${z.width === st.size ? 'selected' : ''}>${z.width}×${z.height}</option>`).join('')}</select></label>
        <label class="field inline"><span>${esc(surfPlatLabel('indexed'))}</span><select data-surfplat-colors data-tex="${esc(sl.tex)}" ${hidden ? 'disabled' : ''}>${[16, 256].map((n) => `<option value="${n}" ${st.colors === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      ${hidden ? `<div class="fine">${esc(surfPlatLabel('hideHint'))}</div>` : ''}
      ${hidden ? '' : `${surfBoardTintModeHtml(st)}
      ${st.tintMode === 'pick' ? surfBoardColorHtml(st) : surfBoardHueHtml(st)}
      ${surfBoardSlotOptionsHtml(st)}`}</div></div></div>`;
}
function surfBoardHtml(tp) {
  const B = S.surfPlat.board;
  const changed = surfBoardChangedParts(tp);
  const built = B.built;
  const selected = tp.slots.find((sl) => sl.tex === B.slot);
  return `<details class="bgt panel" id="surfPlat" ${B.open || S.surfPlat.open ? 'open' : ''}><summary><b>${esc(surfPlatLabel('title'))}</b> <span class="muted">— ${esc(t('by'))} ${esc(authorName(tp.by))}</span></summary>
    <p class="muted" style="margin:6px 0 4px">${esc(surfPlatLabel('hint'))}</p>
    ${surfPlatShapeHtml()}
    <div class="surf-board-layout">
      <div class="surf-board-left">
        ${surfBoardTabsHtml(tp)}
        ${selected ? surfBoardSlotHtml(selected) : `<div class="surf-board-empty">${esc(surfPlatLabel('slotPickHint'))}</div>`}
      </div>
      <div class="surf-board-preview">
        <div class="surf-board-preview-head"><b>${esc(surfPlatLabel('live'))}</b><span id="surfBoardLiveInfo"></span></div>
        <div class="surf-board-stage"><canvas id="surfBoardCanvas"></canvas></div>
        <div class="fine">${esc(surfPlatLabel('liveHint'))}</div>
      </div>
    </div>
    <div class="fine" id="surfBoardChanged">${esc(changed.length ? surfPlatLabel('changed', { slots: changed.join(' · ') }) : surfPlatLabel('baseHint'))}</div>
    <div class="row"><button class="ghost" id="surfPlatPrev">${icon('eye')}${esc(t('preview'))}</button>
      <button class="primary" id="surfPlatUse">${esc(surfPlatLabel('apply'))}</button><span class="muted small">${esc(surfPlatLabel('target'))}</span></div></details>`;
}
let surfPlatRevision = 0;
async function surfPlatPicture(file, overrides = {}, follow = false) {
  const tp = surfPlatTpl();
  if (!tp) return;
  const B = surfState();
  const rev = ++surfPlatRevision;
  try {
    const sl = tp.slots[0];
    const opts = { ...B.options, ...overrides };
    const sized = follow ? undefined : (overrides.width ?? B.size);
    const im = await readPicture(file, { width: sl.width || 512, height: sl.height || 512 }, { ...opts, width: sized, fill: false, maxShrink: 64 });
    if (rev !== surfPlatRevision) return;
    B.source = file;
    B.options = { ...opts, mode: im.options.mode, zoom: im.options.zoom, x: im.options.x, y: im.options.y, flip: im.options.flip };
    B.size = im.width;
    B.img = im;
    B.built = null;
  } catch (e) { if (rev === surfPlatRevision) toast(e.message, 'bad'); }
  if (rev === surfPlatRevision) { renderPanel(true); restoreFitFocus(); }
}
async function surfPlatBuild() {
  if (surfShape() === 'board') return surfBoardBuild();
  const tp = surfPlatTpl(), shape = surfShape(), B = surfState(), im = B.img;
  if (!tp) throw new Error(surfPlatLabel('noPicture'));
  if (!im && shape !== 'board') throw new Error(surfPlatLabel('noPicture'));
  const tpl = await loadFile(tp.file);
  const sl = tp.slots[0];
  const bytes = im ? buildFromTemplate(tpl, { [sl.tex]: { ...im, colors: B.colors } }) : tpl.slice();
  let transparent = 0;
  if (im) for (let i = 3; i < im.rgba.length; i += 4) if (im.rgba[i] < 128) transparent++;
  const built = { width: im ? im.width : sl.width, colors: im ? B.colors : (sl.colors || 256), transparent, bytes, base: !im };
  B.built = built;
  return built;
}
let surfBoardTemplateCache = null;
async function surfBoardTemplateBytes(tp) {
  if (!surfBoardTemplateCache) surfBoardTemplateCache = await loadFile(tp.file);
  return surfBoardTemplateCache;
}
async function surfBoardBuild() {
  const tp = surfPlatTpl();
  if (!tp) throw new Error(surfPlatLabel('noPicture'));
  const tpl = await surfBoardTemplateBytes(tp);
  const images = {}, hues = {}, edits = {};
  let pics = 0, hueCount = 0, colorOps = 0, changedSlots = 0, transparent = 0;
  for (const sl of tp.slots) {
    const st = surfBoardSlot(sl);
    if (st.img) {
      images[sl.tex] = { ...st.img, colors: st.colors };
      pics += 1;
      for (let i = 3; i < st.img.rgba.length; i += 4) if (st.img.rgba[i] < 128) transparent++;
    }
    if (!st.hidden) {
      if (st.tintMode === 'pick') {
        const ops = surfSlotOperations(st);
        if (ops.length) { edits[sl.tex] = ops; colorOps += ops.length; }
      } else {
        const hue = Math.round(st.hue);
        if (hue) { hues[sl.tex] = hue; hueCount += 1; }
      }
    }
    if (st.img || surfSlotTintChanged(st)) changedSlots += 1;
  }
  let bytes;
  if (pics) bytes = buildFromTemplate(tpl, images, { maxShrink: 64 });
  else bytes = tpl.slice();
  if (hueCount) bytes = recolorModelTexturePalettes(bytes, hues).bytes;
  let matches = null;
  if (colorOps) {
    const recoloured = recolorModelTexturePaletteEdits(bytes, edits);
    bytes = recoloured.bytes;
    matches = recoloured.matchedByTexture;
  }
  const first = tp.slots.map((sl) => surfBoardSlot(sl)).find((st) => st.img) || surfBoardSlot(tp.slots[0]);
  const built = {
    width: first?.img ? first.img.width : 0,
    colors: first?.colors || 0,
    transparent, pics, tints: hueCount + colorOps, colorOps,
    changedSlots,
    base: pics === 0 && hueCount === 0 && colorOps === 0,
    matches,
    bytes,
  };
  S.surfPlat.board.built = built;
  return built;
}
async function surfBoardPicture(tex, file, overrides = {}, follow = false) {
  const tp = surfPlatTpl();
  if (!tp) return;
  const sl = tp.slots.find((x) => x.tex === tex);
  if (!sl) return;
  const st = surfBoardSlot(sl);
  const rev = ++surfPlatRevision;
  try {
    const opts = { ...st.options, ...overrides };
    const sized = follow ? undefined : (overrides.width ?? st.size);
    const im = await readPicture(file, sl, { ...opts, width: sized, fill: false, maxShrink: 64 });
    if (rev !== surfPlatRevision) return;
    st.source = file;
    st.hidden = false;
    st.hiddenPrev = null;
    st.options = { ...im.options };
    st.size = im.width;
    st.img = im;
    S.surfPlat.board.built = null;
  } catch (e) { if (rev === surfPlatRevision) toast(e.message, 'bad'); }
  if (rev === surfPlatRevision) { renderPanel(true); restoreFitFocus(); }
}
let surfBoardViewer = null, surfBoardViewerCanvas = null, surfBoardViewerShown = false;
let surfBoardPreviewSeq = 0, surfBoardPreviewTimer = 0;
function surfBoardMountPreview() {
  const canvas = $('surfBoardCanvas');
  if (!canvas) return;
  if (!surfBoardViewer || surfBoardViewerCanvas !== canvas) {
    try {
      surfBoardViewer?.pause?.();
      surfBoardViewer = new ModelViewer(canvas, { background: [0.045, 0.055, 0.08, 1], interactive: true });
      surfBoardViewerCanvas = canvas;
      surfBoardViewerShown = false;
      surfBoardBindPicking(canvas);
    } catch (e) {
      console.warn('surfboard live preview unavailable', e);
      surfBoardViewer = null;
      surfBoardViewerCanvas = null;
      return;
    }
  }
  surfBoardSchedulePreview(0);
}
function surfBoardSchedulePreview(delay = 45) {
  clearTimeout(surfBoardPreviewTimer);
  surfBoardPreviewTimer = setTimeout(() => { void surfBoardRefreshPreview(); }, delay);
}
function surfBoardSyncMeta(built) {
  const tp = surfPlatTpl();
  if (!tp) return;
  for (const sl of tp.slots) {
    const st = surfBoardSlot(sl);
    const el = document.querySelector(`#surfPlat [data-surfplat-tab-status="${sl.tex}"]`);
    if (el) el.textContent = surfSlotStatus(st);
  }
  const changed = surfBoardChangedParts(tp);
  const line = document.getElementById('surfBoardChanged');
  if (line) line.textContent = changed.length ? surfPlatLabel('changed', { slots: changed.join(' · ') }) : surfPlatLabel('baseHint');
}
async function surfBoardRefreshPreview() {
  const canvas = $('surfBoardCanvas');
  if (!canvas) return;
  const seq = ++surfBoardPreviewSeq;
  let built;
  try { built = await surfBoardBuild(); } catch (e) { console.warn('surfboard preview build failed', e); return; }
  if (seq !== surfBoardPreviewSeq) return;
  const V = surfBoardViewer;
  if (!V || surfBoardViewerCanvas !== canvas) return;
  const B = S.surfPlat.board;
  if (surfBoardViewerShown && V.cam) B.cam = { yaw: V.cam.yaw, pitch: V.cam.pitch, zoom: V.cam.zoom };
  let loaded;
  try { loaded = loadModel(built.bytes, null); } catch (e) { console.warn('surfboard preview model failed', e); return; }
  try {
    V.pause?.();
    V.show(loaded, 'object');
    if (B.cam) Object.assign(V.cam, B.cam);
    else B.cam = { yaw: V.cam.yaw, pitch: V.cam.pitch, zoom: V.cam.zoom };
    surfBoardViewerShown = true;
    V.draw?.();
  } catch (e) { console.warn('surfboard preview draw failed', e); return; }
  const info = $('surfBoardLiveInfo');
  if (info) info.textContent = `${(built.bytes.length / 1024).toFixed(1)} KB · ${built.base ? surfPlatLabel('baseShort') : surfPlatLabel('liveChanged', { n: built.changedSlots })}`;
  surfBoardSyncMeta(built);
  surfBoardUpdatePickInfo(built);
}
function surfBoardUpdatePickInfo(built) {
  const tex = S.surfPlat.board.slot;
  const box = document.querySelector('#surfPlat [data-surfplat-pick-info]');
  if (!box || !tex) return;
  const sl = surfPlatTpl()?.slots.find((x) => x.tex === tex);
  const st = sl ? surfBoardSlot(sl) : null;
  if (!st || st.tintMode !== 'pick') { box.textContent = ''; return; }
  const n = built.matches?.[tex] ?? 0;
  box.textContent = n ? toneFmt('pickInfo', { n }) : (st.pickSource ? toneLabel('pickNoMatch') : '');
}
function surfBoardBindPicking(canvas) {
  let start = null;
  canvas.addEventListener('pointerdown', (e) => {
    const tex = S.surfPlat.board.slot;
    if (!tex) return;
    const sl = surfPlatTpl()?.slots.find((x) => x.tex === tex);
    const st = sl ? surfBoardSlot(sl) : null;
    if (!st || st.tintMode !== 'pick' || !st.pickArmed) return;
    start = { x: e.clientX, y: e.clientY };
    e.stopImmediatePropagation();
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!start) {
      if (surfBoardViewer?.cam) S.surfPlat.board.cam = { yaw: surfBoardViewer.cam.yaw, pitch: surfBoardViewer.cam.pitch, zoom: surfBoardViewer.cam.zoom };
      return;
    }
    const moved = Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y);
    start = null;
    e.stopImmediatePropagation();
    if (moved > 7) return;
    surfBoardPickColor(e.clientX, e.clientY);
  }, true);
  canvas.addEventListener('wheel', () => {
    if (surfBoardViewer?.cam) S.surfPlat.board.cam = { yaw: surfBoardViewer.cam.yaw, pitch: surfBoardViewer.cam.pitch, zoom: surfBoardViewer.cam.zoom };
  }, { passive: true });
  canvas.addEventListener('dblclick', () => {
    if (surfBoardViewer?.cam) S.surfPlat.board.cam = { yaw: surfBoardViewer.cam.yaw, pitch: surfBoardViewer.cam.pitch, zoom: surfBoardViewer.cam.zoom };
  });
}
function surfBoardUsePick(st, r, g, b) {
  if (st.pickSource) surfSlotCommit(st);
  st.pickSource = { r, g, b };
  st.pickArmed = false;
  st.lastMatch = null;
  S.surfPlat.board.built = null;
  renderPanel(true);
}
function surfBoardPickColor(clientX, clientY) {
  if (!surfBoardViewer) return;
  const px = surfBoardViewer.sampleColor(clientX, clientY);
  if (!px) { toast(toneLabel('pickBackground'), 'warn'); return; }
  const [r, g, b, a] = px;
  if (a < 8 || Math.max(Math.abs(r - 11), Math.abs(g - 14), Math.abs(b - 20)) <= 10) {
    toast(toneLabel('pickBackground'), 'warn');
    return;
  }
  const tex = S.surfPlat.board.slot;
  const sl = surfPlatTpl()?.slots.find((x) => x.tex === tex);
  const st = sl ? surfBoardSlot(sl) : null;
  if (!st) return;
  surfBoardUsePick(st, r, g, b);
}
/** Sample the expanded slot's own thumbnail. Returns true when the click was handled here. */
function surfBoardPickThumb(tex, clientX, clientY) {
  const sl = surfPlatTpl()?.slots.find((x) => x.tex === tex);
  const st = sl ? surfBoardSlot(sl) : null;
  if (!st || st.hidden || st.tintMode !== 'pick') return false;
  const drop = Array.from(document.querySelectorAll('[data-surfplat-drop]')).find((x) => x.dataset.tex === tex);
  const img = drop?.querySelector('img');
  if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) {
    toast(toneLabel('pickBackground'), 'warn');
    return true;
  }
  const box = img.getBoundingClientRect();
  const fit = getComputedStyle(img).objectFit || 'fill';
  let dw = box.width, dh = box.height, dx = box.left, dy = box.top;
  if (fit === 'contain') {
    const s = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
    dw = img.naturalWidth * s;
    dh = img.naturalHeight * s;
    dx += (box.width - dw) / 2;
    dy += (box.height - dh) / 2;
  } else if (fit === 'cover') {
    const s = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
    dw = img.naturalWidth * s;
    dh = img.naturalHeight * s;
    dx += (box.width - dw) / 2;
    dy += (box.height - dh) / 2;
  }
  if (clientX < dx || clientX >= dx + dw || clientY < dy || clientY >= dy + dh) {
    toast(toneLabel('pickBackground'), 'warn');
    return true;
  }
  const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.floor((clientX - dx) / dw * img.naturalWidth)));
  const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.floor((clientY - dy) / dh * img.naturalHeight)));
  const c = document.createElement('canvas');
  c.width = 1; c.height = 1;
  const cx = c.getContext('2d', { willReadFrequently: true });
  if (!cx) return true;
  cx.imageSmoothingEnabled = false;
  try { cx.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1); } catch (e) { toast(toneLabel('pickBackground'), 'warn'); return true; }
  const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data;
  if (a < 8 || Math.max(Math.abs(r - 11), Math.abs(g - 14), Math.abs(b - 20)) <= 10) {
    toast(toneLabel('pickBackground'), 'warn');
    return true;
  }
  surfBoardUsePick(st, r, g, b);
  return true;
}
function surfBoardTogglePick() {
  const tex = S.surfPlat.board.slot;
  const sl = surfPlatTpl()?.slots.find((x) => x.tex === tex);
  const st = sl ? surfBoardSlot(sl) : null;
  if (!st) return;
  if (st.pickArmed) st.pickArmed = false;
  else {
    if (st.pickSource) surfSlotCommit(st);
    st.pickArmed = true;
  }
  S.surfPlat.board.built = null;
  renderPanel(true);
}
function wireSurfBoard(d) {
  const tp = surfPlatTpl();
  if (!tp) return;
  const slotOf = (tex) => {
    const sl = tp.slots.find((x) => x.tex === tex);
    return sl ? surfBoardSlot(sl) : null;
  };
  const pick = async (tex) => {
    const [f] = await platform.pickFiles({ accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp' });
    if (f) await surfBoardPicture(tex, f, {}, true);
  };
  for (const b of d.querySelectorAll('[data-surfplat-pick]')) b.onclick = () => void pick(b.dataset.tex);
  for (const drop of d.querySelectorAll('[data-surfplat-drop]')) {
    const tex = drop.dataset.tex;
    drop.onclick = (e) => {
      if (e.target.closest('button')) return;
      if (surfBoardPickThumb(tex, e.clientX, e.clientY)) return;
      void pick(tex);
    };
    drop.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); void pick(tex); } };
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('drop-ready'); };
    drop.ondragleave = () => drop.classList.remove('drop-ready');
    drop.ondrop = (e) => {
      e.preventDefault(); drop.classList.remove('drop-ready');
      const f = e.dataTransfer?.files?.[0];
      if (f) void surfBoardPicture(tex, f, {}, true);
    };
  }
  for (const b of d.querySelectorAll('[data-surfplat-unpic]')) b.onclick = () => {
    const st = slotOf(b.dataset.tex); if (!st) return;
    ++surfPlatRevision; st.img = null; st.source = null; st.hidden = false; st.hiddenPrev = null; st.size = tp.slots.find((x) => x.tex === st.tex).width;
    S.surfPlat.board.built = null; renderPanel(true);
  };
  for (const b of d.querySelectorAll('[data-surfplat-hide]')) b.onclick = async () => {
    const st = slotOf(b.dataset.tex); if (!st) return;
    const rev = ++surfPlatRevision;
    if (st.hidden) {
      const prev = st.hiddenPrev;
      st.hidden = false;
      st.hiddenPrev = null;
      if (prev) {
        st.img = prev.img;
        st.source = prev.source;
        st.size = prev.size;
        st.options = { ...prev.options };
      } else {
        st.img = null;
        st.source = null;
        st.size = tp.slots.find((x) => x.tex === st.tex).width;
        st.options = { mode: 'cover', zoom: 1, x: 0.5, y: 0.5, flip: false };
      }
    } else {
      st.hiddenPrev = st.img ? { img: st.img, source: st.source, size: st.size, options: { ...st.options } } : null;
      st.hidden = true;
      const pic = await surfHidePicture();
      if (rev !== surfPlatRevision) return;
      st.img = pic;
      st.source = null;
      st.size = 8;
      st.options = { mode: 'stretch', zoom: 1, x: 0.5, y: 0.5, flip: false };
    }
    S.surfPlat.board.built = null;
    renderPanel(true);
  };
  for (const sel of d.querySelectorAll('[data-surfplat-size]')) sel.onchange = async () => {
    const st = slotOf(sel.dataset.tex); if (!st) return;
    st.size = +sel.value; S.surfPlat.board.built = null;
    if (st.source) await surfBoardPicture(st.tex, st.source, { width: st.size }); else renderPanel(true);
  };
  for (const sel of d.querySelectorAll('[data-surfplat-colors]')) sel.onchange = () => {
    const st = slotOf(sel.dataset.tex); if (!st) return;
    st.colors = +sel.value; S.surfPlat.board.built = null; renderPanel(true);
  };
  for (const range of d.querySelectorAll('[data-surfplat-hue]')) {
    const tex = range.dataset.tex, num = d.querySelector(`[data-surfplat-hue-num][data-tex="${tex}"]`);
    range.oninput = () => { const st = slotOf(tex); if (!st) return; st.hue = Number(range.value); if (num) num.value = range.value; S.surfPlat.board.built = null; surfBoardSchedulePreview(); };
    range.onchange = () => { const st = slotOf(tex); if (!st) return; st.hue = Number(range.value); S.surfPlat.board.built = null; renderPanel(true); };
  }
  for (const box of d.querySelectorAll('[data-surfplat-hue-num]')) {
    const tex = box.dataset.tex, range = d.querySelector(`[data-surfplat-hue][data-tex="${tex}"]`);
    box.oninput = () => {
      if (range && box.value !== '') range.value = String(Math.max(-180, Math.min(180, Number(box.value))));
      const st = slotOf(tex); if (!st) return;
      st.hue = Math.max(-180, Math.min(180, Number(box.value) || 0));
      S.surfPlat.board.built = null;
      surfBoardSchedulePreview();
    };
    box.onchange = () => {
      const st = slotOf(tex); if (!st) return;
      const next = Math.max(-180, Math.min(180, Number(box.value) || 0));
      box.value = String(next); if (range) range.value = String(next);
      st.hue = next; S.surfPlat.board.built = null; renderPanel(true);
    };
  }
  for (const b of d.querySelectorAll('[data-surfplat-hue-reset]')) b.onclick = () => {
    const st = slotOf(b.dataset.tex); if (!st) return;
    st.hue = 0; S.surfPlat.board.built = null; renderPanel(true);
  };
  for (const input of d.querySelectorAll('[data-surfplat-opt][data-tex]')) {
    const key = input.dataset.surfplatOpt, tex = input.dataset.tex;
    if (input.type === 'range' && FIT_SPEC[key]) {
      const num = d.querySelector(`[data-surfplat-num="${key}"][data-tex="${tex}"]`);
      if (num) input.oninput = () => { num.value = String(Math.round(Number(input.value) * 100)); };
    }
    input.onchange = async () => {
      const st = slotOf(tex); if (!st) return;
      const v = input.type === 'checkbox' ? input.checked : key === 'mode' ? input.value : Number(input.value);
      S.surfPlat.board.built = null;
      if (st.source) await surfBoardPicture(tex, st.source, { [key]: v });
      else { st.options[key] = v; renderPanel(true); }
    };
  }
  for (const box of d.querySelectorAll('[data-surfplat-num][data-tex]')) {
    const key = box.dataset.surfplatNum, tex = box.dataset.tex;
    const range = d.querySelector(`[data-surfplat-opt="${key}"][data-tex="${tex}"]`);
    box.oninput = () => { if (range && box.value !== '') range.value = String(fitValue(key, +box.value).value); };
    box.onchange = async () => {
      const st = slotOf(tex); if (!st) return;
      const cur = st.img ? st.img.options[key] : st.options[key];
      const typed = Number(box.value);
      const next = fitValue(key, box.value !== '' && Number.isFinite(typed) ? typed : cur * 100);
      box.value = String(next.pct); if (range) range.value = String(next.value);
      S.surfPlat.board.built = null;
      pendingFitFocus = { prefix: 'surfplat', key, tex };
      if (st.source) await surfBoardPicture(tex, st.source, { [key]: next.value });
      else { st.options[key] = next.value; renderPanel(true); restoreFitFocus(); }
    };
  }
  for (const b of d.querySelectorAll('[data-surfplat-reset][data-tex]')) b.onclick = async () => {
    const st = slotOf(b.dataset.tex); if (!st || !st.img) return;
    S.surfPlat.board.built = null;
    if (st.source) await surfBoardPicture(st.tex, st.source, { zoom: 1, x: .5, y: .5, flip: false });
    else { st.options = { ...st.options, zoom: 1, x: .5, y: .5, flip: false }; renderPanel(true); }
  };
  for (const b of d.querySelectorAll('[data-surfplat-tab]')) b.onclick = () => {
    const tex = b.dataset.surfplatTab;
    S.surfPlat.board.slot = S.surfPlat.board.slot === tex ? null : tex;
    renderPanel(true);
  };
  for (const b of d.querySelectorAll('[data-surfplat-tint]')) b.onclick = () => {
    const st = slotOf(S.surfPlat.board.slot); if (!st) return;
    const mode = b.dataset.surfplatTint === 'pick' ? 'pick' : 'hue';
    if (st.tintMode === mode) return;
    st.tintMode = mode;
    st.pickArmed = false;
    S.surfPlat.board.built = null;
    renderPanel(true);
  };
  for (const b of d.querySelectorAll('[data-surfplat-arm]')) b.onclick = () => surfBoardTogglePick();
  for (const input of d.querySelectorAll('[data-surfplat-target]')) input.oninput = () => {
    const st = slotOf(S.surfPlat.board.slot); if (!st) return;
    const rgb = toneRgbFromHex(input.value);
    if (rgb) st.pickTarget = rgb;
    const hex = d.querySelector('[data-surfplat-target-hex]');
    if (hex) hex.textContent = toneHex(st.pickTarget);
    S.surfPlat.board.built = null;
    surfBoardSchedulePreview();
  };
  for (const range of d.querySelectorAll('[data-surfplat-tolerance]')) {
    const num = d.querySelector('[data-surfplat-tolerance-num]');
    range.oninput = () => {
      const st = slotOf(S.surfPlat.board.slot); if (!st) return;
      st.pickTolerance = Math.max(0, Math.min(60, Number(range.value) || 0));
      if (num) num.value = String(st.pickTolerance);
      S.surfPlat.board.built = null;
      surfBoardSchedulePreview();
    };
  }
  for (const box of d.querySelectorAll('[data-surfplat-tolerance-num]')) {
    const range = d.querySelector('[data-surfplat-tolerance]');
    box.onchange = () => {
      const st = slotOf(S.surfPlat.board.slot); if (!st) return;
      const next = Math.max(0, Math.min(60, Number(box.value) || 0));
      st.pickTolerance = next; box.value = String(next); if (range) range.value = String(next);
      S.surfPlat.board.built = null;
      surfBoardSchedulePreview();
    };
  }
  for (const box of d.querySelectorAll('[data-surfplat-preserve]')) box.onchange = () => {
    const st = slotOf(S.surfPlat.board.slot); if (!st) return;
    st.pickPreserve = box.checked;
    S.surfPlat.board.built = null;
    surfBoardSchedulePreview();
  };
  for (const b of d.querySelectorAll('[data-surfplat-neutral]')) b.onclick = () => {
    const st = slotOf(S.surfPlat.board.slot); if (!st) return;
    st.neutralMode = b.dataset.surfplatNeutral === 'exact' ? 'exact' : 'band';
    S.surfPlat.board.built = null;
    renderPanel(true);
  };
  for (const b of d.querySelectorAll('[data-surfplat-color-add]')) b.onclick = () => {
    const st = slotOf(S.surfPlat.board.slot); if (!st || !surfSlotCommit(st)) return;
    S.surfPlat.board.built = null;
    renderPanel(true);
  };
  for (const b of d.querySelectorAll('[data-surfplat-color-reset]')) b.onclick = () => {
    const st = slotOf(S.surfPlat.board.slot); if (!st) return;
    st.edits = []; st.pickSource = null; st.pickArmed = false; st.lastMatch = null;
    S.surfPlat.board.built = null;
    renderPanel(true);
  };
  for (const b of d.querySelectorAll('[data-surfplat-op-del]')) b.onclick = () => {
    const st = slotOf(S.surfPlat.board.slot); if (!st) return;
    st.edits.splice(Number(b.dataset.surfplatOpDel), 1);
    S.surfPlat.board.built = null;
    renderPanel(true);
  };
  $('surfPlatPrev').onclick = async () => {
    busy(t('building')); await tick();
    try {
      const built = await surfBoardBuild();
      let reference = null;
      try { reference = { model: color0Transparent(await loadFile(SURF_REF)) }; } catch (e) { console.warn('reference model unavailable', e); }
      busy('');
      openViewer({ title: surfPlatLabel('name'), titleFn: () => surfPlatLabel('name'), model: built.bytes, anim: null, kind: 'object', original: S.rom ? { model: romMember(SURF_PATH, SURF_MEMBER), label: surfPlatLabel('target') } : null, reference, fileBase: 'custom-surfboard' });
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
  $('surfPlatUse').onclick = async () => {
    if (needsRom()) return;
    busy(t('building')); await tick();
    try {
      const built = await surfBoardBuild();
      const parts = surfBoardChangedParts(tp);
      const suffix = parts.length ? ` (${parts.join(', ')})` : ` (${surfPlatLabel('baseShort')})`;
      delete S.picks.items.surf;
      S.picks.custom = S.picks.custom.filter((c) => !c.surfPlat);
      S.picks.custom.push({ id: Date.now().toString(36), surfPlat: true, name: `${surfPlatLabel('name')}${suffix}`, sub: `${surfPlatLabel('target')} · ${nFiles(1)}`, writes: [{ path: SURF_PATH, member: SURF_MEMBER, data: built.bytes }] });
      busy(''); toast(surfPlatLabel('applied'), 'ok'); renderPanel(true); await refreshChanges();
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
  surfBoardMountPreview();
}
function wireSurfPlat(body) {
  const d = body.querySelector('#surfPlat');
  if (!d) return;
  const B = surfState();
  const shape = surfShape();
  d.ontoggle = () => { B.open = d.open; S.surfPlat.open = d.open; };
  for (const b of d.querySelectorAll('[data-surfplat-shape]')) b.onclick = () => {
    const next = b.dataset.surfplatShape === 'board' ? 'board' : 'flat';
    if (surfShape() === next) return;
    S.surfPlat.shape = next;
    if (next === 'board') S.surfPlat.board.slot = null;
    renderPanel(true);
  };
  if (shape === 'board') { wireSurfBoard(d); return; }
  const pick = async () => {
    const [f] = await platform.pickFiles({ accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp' });
    if (f) await surfPlatPicture(f, {}, true);
  };
  const drop = d.querySelector('#surfPlatDrop');
  $('surfPlatPick').onclick = pick;
  drop?.addEventListener('click', (e) => { if (!e.target.closest('button')) void pick(); });
  drop?.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); void pick(); } });
  drop?.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drop-ready'); });
  drop?.addEventListener('dragleave', () => drop.classList.remove('drop-ready'));
  drop?.addEventListener('drop', (e) => {
    e.preventDefault(); drop.classList.remove('drop-ready');
    const f = e.dataTransfer?.files?.[0];
    if (f) void surfPlatPicture(f, {}, true);
  });
  $('surfPlatUnpic')?.addEventListener('click', () => { ++surfPlatRevision; B.img = null; B.built = null; B.source = null; renderPanel(true); });
  $('surfPlatSize').onchange = async (e) => {
    B.size = +e.target.value; B.built = null;
    if (B.source) await surfPlatPicture(B.source, { width: B.size }); else renderPanel(true);
  };
  $('surfPlatColors').onchange = (e) => { B.colors = +e.target.value; B.built = null; renderPanel(true); };
  for (const input of d.querySelectorAll('[data-surfplat-opt]')) {
    const key = input.dataset.surfplatOpt;
    if (input.type === 'range' && FIT_SPEC[key]) {
      const num = d.querySelector(`[data-surfplat-num="${key}"]`);
      if (num) input.oninput = () => { num.value = String(Math.round(Number(input.value) * 100)); };
    }
    input.onchange = async () => {
      const v = input.type === 'checkbox' ? input.checked : key === 'mode' ? input.value : Number(input.value);
      B.built = null;
      if (B.source) await surfPlatPicture(B.source, { [key]: v }); else { B.options[key] = v; renderPanel(true); }
    };
  }
  for (const box of d.querySelectorAll('[data-surfplat-num]')) {
    const key = box.dataset.surfplatNum;
    const range = d.querySelector(`[data-surfplat-opt="${key}"]`);
    box.oninput = () => { if (range && box.value !== '') range.value = String(fitValue(key, +box.value).value); };
    box.onchange = async () => {
      const cur = (B.img ? B.img.options : B.options)[key];
      const typed = Number(box.value);
      const next = fitValue(key, box.value !== '' && Number.isFinite(typed) ? typed : cur * 100);
      box.value = String(next.pct); if (range) range.value = String(next.value);
      B.built = null;
      pendingFitFocus = { prefix: 'surfplat', key };
      if (B.source) await surfPlatPicture(B.source, { [key]: next.value });
      else { B.options[key] = next.value; renderPanel(true); restoreFitFocus(); }
    };
  }
  for (const b of d.querySelectorAll('[data-surfplat-reset]')) b.onclick = async () => {
    if (!B.img) return;
    B.built = null;
    if (B.source) await surfPlatPicture(B.source, { zoom: 1, x: .5, y: .5, flip: false });
    else { B.options = { ...B.options, zoom: 1, x: .5, y: .5, flip: false }; renderPanel(true); }
  };
  $('surfPlatPrev').onclick = async () => {
    busy(t('building')); await tick();
    try {
      const built = await surfPlatBuild();
      let reference = null;
      try { reference = { model: color0Transparent(await loadFile(SURF_REF)) }; } catch (e) { console.warn('reference model unavailable', e); }
      busy('');
      openViewer({ title: surfPlatLabel('name'), titleFn: () => surfPlatLabel('name'), model: built.bytes, anim: null, kind: 'object', original: S.rom ? { model: romMember(SURF_PATH, SURF_MEMBER), label: surfPlatLabel('target') } : null, reference, fileBase: shape === 'board' ? 'custom-surfboard' : 'my-surf-platform' });
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
  $('surfPlatUse').onclick = async () => {
    if (needsRom()) return;
    if (!B.img && surfShape() !== 'board') { toast(surfPlatLabel('noPicture'), 'warn'); return; }
    busy(t('building')); await tick();
    try {
      const built = await surfPlatBuild();
      delete S.picks.items.surf;
      S.picks.custom = S.picks.custom.filter((c) => !c.surfPlat);
      S.picks.custom.push({ id: Date.now().toString(36), surfPlat: true, name: `${surfPlatLabel('name')}${B.img ? ` (${B.img.name})` : ''}`, sub: `${surfPlatLabel('target')} · ${nFiles(1)}`, writes: [{ path: SURF_PATH, member: SURF_MEMBER, data: built.bytes }] });
      busy(''); toast(surfPlatLabel('applied'), 'ok'); renderPanel(true); await refreshChanges();
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
}

// ---- make your own battle disc from a picture (MaToRiuKo's disc template)
// Two shapes share one builder: a closed round slab (default) and a single ground-facing face.
const bpdShape = () => (S.bpd.shape === 'flat' ? 'flat' : 'solid');
const bpdTpl = () => {
  const list = S.lib.platforms?.templates || [];
  const want = bpdShape() === 'flat' ? 'diy-disc-flat' : 'diy-disc';
  return list.find((x) => x.id === want) || list.find((x) => x.id === 'diy-disc') || list[0];
};
/** The two shape cards, each with its own one-line description (appearance only). */
function bpdShapeHtml() {
  const hasFlat = (S.lib.platforms?.templates || []).some((x) => x.id === 'diy-disc-flat');
  const cur = bpdShape();
  const card = (id, labelKey, descKey) => {
    const on = cur === id;
    return `<button type="button" class="shape-card${on ? ' on' : ''}" data-bpd-shape="${id}" aria-pressed="${on}"><b>${esc(bpdLabel(labelKey))}</b><span>${esc(bpdLabel(descKey))}</span></button>`;
  };
  return `<div class="shape-row">${card('solid', 'shapeSolid', 'shapeSolidDesc')}${hasFlat ? card('flat', 'shapeFlat', 'shapeFlatDesc') : ''}</div>`;
}
function bpdLabel(key, vars) {
  const s = L({
    title:{en:'Your own battle disc',es:'Tu propio disco de combate',zh:'自定义战斗圆盘'},
    shape:{en:'Shape',es:'Forma',zh:'形状'},
    shapeSolid:{en:'3D disc',es:'Disco 3D',zh:'立体圆盘'},
    shapeSolidDesc:{en:'Same size as the official disc, with extra curvature for a rounder look — same thickness as before.',es:'Mismo tamaño que el disco oficial, con más curvatura para verse más redondeado y el mismo grosor.',zh:'与官方圆盘尺寸相同，增加了弧度，显得更加圆滑，保持相同的厚度。'},
    shapeFlat:{en:'Flat plate',es:'Plato plano',zh:'单面圆平台'},
    shapeFlatDesc:{en:'Same size as the official disc, but a single face laid flat on the ground, with no thickness.',es:'Mismo tamaño que el disco oficial, pero una sola cara plana sobre el suelo, sin grosor.',zh:'与官方圆盘尺寸相同，只有单面叠在地面上，没有厚度。'},
    hint:{en:'Import a picture. It is cropped to a square, scaled to a size the game accepts and baked into an empty disc model. Transparent pixels stay transparent in game (no half-transparency: alpha under 50% disappears).',es:'Importa una imagen: se recorta a un cuadrado, se escala a un tamaño que el juego acepta y se hornea en un disco vacío. Los píxeles transparentes siguen transparentes (sin semitransparencia: alfa bajo 50% desaparece).',zh:'导入一张图片，自动裁成正方形并缩到游戏支持的尺寸，写进一个空圆盘模型。透明像素在游戏里也是透明（没有半透明：透明度低于 50% 的像素会完全消失）。'},
    picture:{en:'Disc picture',es:'Imagen del disco',zh:'圆盘贴图'},
    pick:{en:'Choose a picture',es:'Elegir una imagen',zh:'选择图片'},
    sizes:{en:'The game accepts 512/256/128/64/32/16/8. Smaller is lighter; 256 is the default.',es:'El juego acepta 512/256/128/64/32/16/8. Más pequeño pesa menos; 256 por defecto.',zh:'游戏可识别 512/256/128/64/32/16/8。越小体积越轻，默认 256。'},
    made:{en:'Built disc: {w}×{w} · {colors} colours · {size} KB',es:'Disco generado: {w}×{w} · {colors} colores · {size} KB',zh:'已生成：{w}×{w} · {colors} 色 · {size} KB'},
    transparent:{en:'has transparency',es:'con transparencia',zh:'含透明'},
    opaque:{en:'fully opaque',es:'totalmente opaco',zh:'完全不透明'},
    apply:{en:'Apply to selected targets',es:'Aplicar a los destinos',zh:'应用到所选目标'},
    needTarget:{en:'Tick the discs above first.',es:'Primero marca los discos de arriba.',zh:'先在上面勾选目标圆盘。'},
    applied:{en:'Custom disc applied.',es:'Disco personalizado aplicado.',zh:'已应用自定义圆盘。'},
    noPicture:{en:'Choose a picture first.',es:'Elige una imagen primero.',zh:'请先选择图片。'},
  }[key]);
  return vars ? Object.entries(vars).reduce((a, [k, v]) => a.replaceAll('{' + k + '}', v), s) : s;
}
function bpdOptionsHtml(im) {
  const o = S.bpd.options;
  return `<div class="row"><label class="field"><span>${esc(bgLabel('mode'))}</span><select data-bpd-opt="mode" ${im ? '' : 'disabled'}>${['cover','contain','stretch'].map((v) => `<option value="${v}" ${o.mode === v ? 'selected' : ''}>${esc(bgLabel(v))}</option>`).join('')}</select></label>${flipHtml('bpd', '', o, !!im)}</div>${fitRowHtml('bpd', '', o, !!im)}`;
}
function bpdHtml() {
  const tp = bpdTpl();
  if (!tp) return '';
  const B = S.bpd;
  const info = tp.sizes?.length ? { sizes: tp.sizes, width: tp.slots[0]?.width || 512 } : null;
  const sizes = info?.sizes || DISC_SIZES;
  const im = B.img;
  return `<details class="bgt panel" id="bpd" ${B.open ? 'open' : ''}><summary><b>${esc(bpdLabel('title'))}</b> <span class="muted">— ${esc(t('by'))} ${esc(authorName(tp.by))}</span></summary>
    <p class="muted" style="margin:6px 0 4px">${esc(bpdLabel('hint'))}</p>
    ${bpdShapeHtml()}
    <div class="bgt-slots"><div class="bgt-slot"><div class="bgt-pic">${im ? `<img src="${im.url}" alt="">` : `<span class="muted">${esc(bpdLabel('noPicture'))}</span>`}</div>
      <div><b>${esc(bpdLabel('picture'))}</b> <span class="muted">${info?.width || 512}×${tp.slots[0]?.height || 512}</span>
        <div class="muted small">${esc(bpdLabel('sizes'))}</div>
        <div class="row"><button class="secondary small" id="bpdPick">${esc(bpdLabel('pick'))}</button>
          ${im ? `<button class="ghost small" id="bpdUnpic">${esc(t('remove'))}</button>` : ''}
          <label class="field inline"><span>${esc(bgLabel('resolution'))}</span><select id="bpdSize">${sizes.map((n) => `<option value="${n}" ${n === B.size ? 'selected' : ''}>${n}×${n}</option>`).join('')}</select></label>
          <label class="field inline"><span>${esc(t('bgtColors'))}</span><select id="bpdColors">${[16, 256].map((n) => `<option value="${n}" ${B.colors === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
        ${im ? `<div class="small">${esc(im.name)} · ${im.width}×${im.height}${im.resized ? ` <span class="warn">(${esc(t(im.resized.up ? 'bgtUpscaled' : 'bgtResized').replace('{a}', im.resized.from))})</span>` : ''}</div>` : ''}
        ${B.built ? `<div class="small">${esc(bpdLabel('made', { w: B.built.width, colors: B.built.colors, size: (B.built.bytes.length / 1024).toFixed(1) }))} · ${esc(bpdLabel(B.built.transparent ? 'transparent' : 'opaque'))}</div>` : ''}
        ${bpdOptionsHtml(im)}</div></div></div>
    <div class="row"><button class="ghost" id="bpdPrev" ${im ? '' : 'disabled'}>${icon('eye')}${esc(t('preview'))}</button>
      <button class="primary" id="bpdUse" ${im && S.selPlatforms.size ? '' : 'disabled'}>${esc(bpdLabel('apply'))} (${S.selPlatforms.size})</button>
      ${!S.selPlatforms.size ? `<span class="muted small">${esc(bpdLabel('needTarget'))}</span>` : ''}</div></details>`;
}
let bpdRevision = 0;
async function bpdPicture(file, overrides = {}, follow = false) {
  const tp = bpdTpl();
  if (!tp) return;
  const rev = ++bpdRevision;
  try {
    const sl = tp.slots[0];
    const opts = { ...S.bpd.options, ...overrides };
    // A fresh import takes the picture's own size (closest legal one when it is not a slot
    // size); a redraw after picking a resolution from the list keeps that resolution.
    const sized = follow ? undefined : (overrides.width ?? S.bpd.size);
    const im = await readPicture(file, { width: sl.width || 512, height: sl.height || 512 }, { ...opts, width: sized, fill: false, maxShrink: 64 });
    if (rev !== bpdRevision) return;
    S.bpd.source = file;
    S.bpd.options = { ...opts, mode: im.options.mode, zoom: im.options.zoom, x: im.options.x, y: im.options.y, flip: im.options.flip };
    S.bpd.size = im.width;
    S.bpd.img = im;
    S.bpd.built = null;
  } catch (e) { if (rev === bpdRevision) toast(e.message, 'bad'); }
  if (rev === bpdRevision) { renderPanel(true); restoreFitFocus(); }
}

async function bpdBuild() {
  const tp = bpdTpl(), im = S.bpd.img;
  if (!tp || !im) throw new Error(bpdLabel('noPicture'));
  const tpl = await loadFile(tp.file);
  const built = buildDisc(tpl, { width: im.width, height: im.height, rgba: im.rgba, colors: S.bpd.colors });
  S.bpd.built = built;
  return built;
}
/** Drop custom discs no member points at any more. */
function prunePlatformCustoms() {
  const used = new Set(Object.values(S.picks.platforms || {}).filter((c) => c?.kind === 'custom').map((c) => c.id));
  for (const id of Object.keys(S.picks.platformCustoms || {})) if (!used.has(id)) delete S.picks.platformCustoms[id];
}
function wireBpd(body) {
  const lib = body.querySelector('#bpLibrary');
  if (!lib) return;
  lib.insertAdjacentHTML('beforebegin', bpdHtml());
  const d = $('bpd');
  if (!d) return;
  const B = S.bpd;
  d.ontoggle = () => { B.open = d.open; };
  for (const b of d.querySelectorAll('[data-bpd-shape]')) b.onclick = async () => {
    const next = b.dataset.bpdShape === 'flat' ? 'flat' : 'solid';
    if (bpdShape() === next) return;
    B.shape = next; B.built = null;
    if (B.source) await bpdPicture(B.source); else renderPanel(true);
  };
  $('bpdPick').onclick = async () => {
    const [f] = await platform.pickFiles({ accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp' });
    if (f) await bpdPicture(f, {}, true);
  };
  $('bpdUnpic')?.addEventListener('click', () => { ++bpdRevision; B.img = null; B.built = null; B.source = null; renderPanel(true); });
  $('bpdSize').onchange = async (e) => {
    B.size = +e.target.value; B.built = null;
    if (B.source) await bpdPicture(B.source, { width: B.size }); else renderPanel(true);
  };
  $('bpdColors').onchange = (e) => { B.colors = +e.target.value; B.built = null; renderPanel(true); };
  for (const input of d.querySelectorAll('[data-bpd-opt]')) {
    const key = input.dataset.bpdOpt;
    if (input.type === 'range' && FIT_SPEC[key]) {
      const num = d.querySelector(`[data-bpd-num="${key}"]`);
      if (num) input.oninput = () => { num.value = String(Math.round(Number(input.value) * 100)); };
    }
    input.onchange = async () => {
      const v = input.type === 'checkbox' ? input.checked : key === 'mode' ? input.value : Number(input.value);
      B.built = null;
      if (B.source) await bpdPicture(B.source, { [key]: v }); else { B.options[key] = v; renderPanel(true); }
    };
  }
  for (const box of d.querySelectorAll('[data-bpd-num]')) {
    const key = box.dataset.bpdNum;
    const range = d.querySelector(`[data-bpd-opt="${key}"]`);
    box.oninput = () => { if (range && box.value !== '') range.value = String(fitValue(key, +box.value).value); };
    box.onchange = async () => {
      const cur = (B.img ? B.img.options : B.options)[key];
      const typed = Number(box.value);
      const next = fitValue(key, box.value !== '' && Number.isFinite(typed) ? typed : cur * 100);
      box.value = String(next.pct); if (range) range.value = String(next.value);
      B.built = null;
      pendingFitFocus = { prefix: 'bpd', key };
      if (B.source) await bpdPicture(B.source, { [key]: next.value });
      else { B.options[key] = next.value; renderPanel(true); restoreFitFocus(); }
    };
  }
  for (const b of d.querySelectorAll('[data-bpd-reset]')) b.onclick = async () => {
    if (!B.img) return;
    B.built = null;
    if (B.source) await bpdPicture(B.source, { zoom: 1, x: .5, y: .5, flip: false });
    else { B.options = { ...B.options, zoom: 1, x: .5, y: .5, flip: false }; renderPanel(true); }
  };
  $('bpdPrev').onclick = async () => {
    busy(t('building')); await tick();
    try {
      const built = await bpdBuild();
      busy('');
      openViewer({ title: bpdLabel('title'), titleFn: () => bpdLabel('title'), model: built.bytes, anim: null, kind: 'object', fileBase: 'my-disc' });
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
  $('bpdUse').onclick = async () => {
    if (needsRom()) return;
    const members = [...S.selPlatforms].sort((a, b) => a - b);
    if (!members.length) { toast(bpdLabel('needTarget'), 'warn'); return; }
    busy(t('building')); await tick();
    try {
      const built = await bpdBuild();
      const id = 'disc' + Date.now().toString(36);
      const label = `${built.width}×${built.width}`;
      const flat = bpdShape() === 'flat';
      S.picks.platformCustoms[id] = {
        id, width: built.width, colors: built.colors, transparent: built.transparent, bytes: built.bytes,
        name: flat
          ? { en: `My flat plate ${label}`, zh: `我的单面圆平台 ${label}`, es: `Mi plato plano ${label}` }
          : { en: `My disc ${label}`, zh: `我的圆盘 ${label}`, es: `Mi disco ${label}` },
      };
      for (const m of members) S.picks.platforms[m] = { kind: 'custom', id };
      prunePlatformCustoms();
      busy(''); toast(bpdLabel('applied'), 'ok');
      await updatePlatformPanel();
    } catch (e) { busy(''); toast(`${t('error')}: ${e.message || e}`, 'bad'); }
  };
}

// ---------------------------------------------------------------- battle platforms
function updateScan() {
  const { bytes, R, platformProfile } = S.rom;
  S.scan = scanInstalled(bytes, R, S.lib, S.fps, platformProfile, S.stockPlatforms);
}

function updatePlatformPanel(control) {
  const body = $('panel');
  const action = control?.dataset.bp;
  const member = control?.dataset.member ?? control?.closest('[data-member]')?.dataset.member;
  const group = control?.dataset.group ?? control?.closest('[data-group]')?.dataset.group;
  const model = control?.dataset.platformModel ?? control?.closest('[data-platform-model]')?.dataset.platformModel;
  if (S.tab === 'platforms') {
    renderPanel(true);
    const match = action && [...body.querySelectorAll('[data-bp]')].find(el => el.dataset.bp === action);
    const card = member != null ? body.querySelector(`[data-member="${member}"]`) :
      group != null ? body.querySelector(`[data-group="${group}"]`) :
        model ? [...body.querySelectorAll('[data-platform-model]')].find(el => el.dataset.platformModel === model) : null;
    const focus = match && !match.disabled ? match : card;
    focus?.focus({ preventScroll: true });
  }
  return refreshChanges();
}

let platformPhotoObserver, platformPhotoViewer, backgroundPhotoObserver, appearancePhotoObserver;
function loadAppearancePhotos(body){
  appearancePhotoObserver=new IntersectionObserver((entries,observer)=>{for(const entry of entries){if(!entry.isIntersecting)continue;observer.unobserve(entry.target);const el=entry.target;void(async()=>{try{const it=S.lib.items.find(x=>x.id===el.dataset.appearancePhoto);const model=await loadFile(it.view.model),anim=it.view.anim?await loadFile(it.view.anim):null;const url=platformPhoto(model,it.view.kind,anim);if(url&&el.isConnected){const image=document.createElement('img');image.alt='';image.src=url;el.querySelector('.glyph')?.replaceWith(image);}}catch(e){if(el.isConnected)el.title=e.message;}})();}},{root:body});
  for(const el of body.querySelectorAll('[data-appearance-photo]'))appearancePhotoObserver.observe(el);
}
const platformPhotos = new WeakMap();
const backgroundPhotos = new Map();

function platformPhoto(bytes, kind = 'object', anim = null) {
  if (kind === 'object' && platformPhotos.has(bytes)) return platformPhotos.get(bytes);
  const loaded = loadModel(bytes, anim);
  if (!loaded.model.polygons.some(p => p.triangles)) {
    if (kind === 'object') platformPhotos.set(bytes, null);
    return null;
  }
  if (!platformPhotoViewer) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:-10000px;top:0;width:240px;height:144px';
    document.body.append(canvas);
    try { platformPhotoViewer = { canvas, viewer: new ModelViewer(canvas, { interactive: false }) }; }
    catch (e) { canvas.remove(); throw e; }
  }
  const { canvas, viewer } = platformPhotoViewer;
  viewer.show(loaded, kind);
  const url = canvas.toDataURL('image/jpeg', 0.8);
  if (kind === 'object') platformPhotos.set(bytes, url);
  return url;
}

function loadVisiblePlatformPictures(body) {
  const populate = async picture => {
    const key = picture.dataset.platformPhoto;
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    try {
      const bytes = kind === 'file' ? await loadFile(id) :
        kind === 'custom' ? S.picks.platformCustoms?.[id]?.bytes :
        (kind === 'stock' ? S.stockPlatforms : S.rom?.platformProfile)?.models[Number(id)];
      if (!bytes || !picture.isConnected) return;
      const url = platformPhoto(bytes);
      if (url) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = url;
        picture.replaceChildren(image);
      } else {
        picture.textContent = t('bpIntentionalEmpty');
      }
    } catch { /* The preview button still opens the 3D viewer. */ }
  };
  platformPhotoObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      void populate(entry.target);
    }
  }, { root: body });
  for (const picture of body.querySelectorAll('[data-platform-photo]')) platformPhotoObserver.observe(picture);
}

// Missing background thumbnails are rendered from the actual library model on demand.
// Existing artwork, controls, assignments and scene layout are unchanged.
function loadVisibleBackgroundPictures(body) {
  const populate = async picture => {
    const scene = sceneById(picture.dataset.backgroundPhoto);
    if (!scene || !picture.isConnected) return;
    try {
      const key = scene.model + ':' + (scene.anim || '');
      let pending = backgroundPhotos.get(key);
      if (!pending) {
        pending = (async () => {
          const model = await loadFile(scene.model);
          const anim = scene.anim ? await loadFile(scene.anim) : null;
          return platformPhoto(model, 'scene', anim);
        })();
        backgroundPhotos.set(key, pending);
        pending.catch(() => backgroundPhotos.delete(key));
      }
      const url = await pending;
      if (!url || !picture.isConnected) return;
      const image = document.createElement('img');
      image.alt = '';
      image.src = url;
      // Preserve the animated/static badge, selection flag and preview button.
      const placeholder = picture.querySelector('.glyph');
      if (placeholder) placeholder.replaceWith(image);
      else if (!picture.querySelector('img')) picture.prepend(image);
    } catch { /* Leave the explicit preview button available on render failure. */ }
  };
  backgroundPhotoObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      void populate(entry.target);
    }
  }, { root: body });
  for (const picture of body.querySelectorAll('[data-background-photo]')) backgroundPhotoObserver.observe(picture);
}

async function choosePlatformDonor() {
  const romNow = S.rom;
  try {
    const [file] = await platform.pickFiles({ accept: '.nds' });
    if (!file) return;
    busy(t('bpCheckingDonor'));
    await tick();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const R = rom.parseRom(bytes);
    const donor = verifiedSource(rom.describeRom(bytes, R), inspectPlatforms(bytes, R));
    if (!donor || S.rom !== romNow || !donorCompatible(romNow.platformProfile, donor)) {
      toast(t('bpBadDonor'), 'warn');
      return;
    }
    // Retain only the verified models in memory for this open target.
    S.stockPlatforms = { models: donor.models.map(model => model.slice()) };
    updateScan();
    renderRom();
    await updatePlatformPanel();
  } catch { toast(t('bpBadDonor'), 'warn'); }
  finally { busy(''); }
}

async function previewPlatform(action, setMember, referenceSet) {
  try {
    const { lib } = S;
    const selected = [...S.selPlatforms];
    const target = S.rom?.platformProfile;
    const a = platformAssignments(S.picks, lib);
    let member = Number(action.split('-').at(-1));
    let file, label, empty, local, bytes, compare;
    if (action.startsWith('preview-model-')) {
      const model = lib.platforms.models.find(m => m.id === action.slice(14));
      member = [...selected, ...MEMBERS].find(m => modelFile(model, m, lib));
      file = modelFile(model, member, lib);
      label = L(model.name);
      empty = model.empty;
    } else if (action.startsWith('preview-set-')) {
      const set = lib.items.find(it => it.id === action.slice(12));
      const w = setMember === undefined ? set.writes.find(w => w.file === set.view?.model) || set.writes[0]
        : set.writes.find(w => w.member === setMember);
      member = w?.member;
      file = w?.file;
      label = L(set.name);
      empty = ['disc-none', 'disc-transparent'].includes(set.id);
    } else {
      const assignment = a.get(member);
      if (action.startsWith('effective-') && assignment?.kind === 'custom' && assignment.custom) {
        bytes = assignment.custom.bytes; label = L(assignment.custom.name); local = true;
      } else if (action.startsWith('effective-') && assignment?.kind === 'stock') {
        bytes = S.stockPlatforms?.models[member];
        label = t('bpStock'); local = true; compare = true;
      } else if (action.startsWith('effective-') && assignment?.file) {
        file = assignment.file;
        label = L(assignment.model?.name || assignment.set?.name);
        empty = assignment.model?.empty || ['disc-none', 'disc-transparent'].includes(assignment.set?.id);
      } else {
        bytes = target?.models[member];
        const installed = lib.platforms.models.find(m => m.id === S.scan?.platforms[member]?.id);
        empty = installed?.empty;
        label = t(action.startsWith('current-') ? 'bpPreviewCurrent' : assignmentState(assignment)); local = true;
      }
    }
    if (file) bytes = await loadFile(file);
    if (!bytes) { toast(t('noPreview'), 'warn'); return; }
    let comparison;
    if (referenceSet) {
      const set = lib.items.find(item => item.id === referenceSet && item.cat === 'platforms');
      const reference = set?.writes.find(write => write.member === member);
      if (!reference) { toast(xt('compareUnavailable'), 'warn'); return; }
      comparison = { model: await loadFile(reference.file), label: L(set.name),
        empty: ['disc-none','disc-transparent'].includes(referenceSet) };
    }
    openViewer({ title: `${label} · ${platformName(lib, member)}`, titleFn: () => `${label} · ${platformName(lib, member)}`, model: bytes, kind: 'object', empty,
      original: comparison || ((!local || compare) && target?.valid.includes(member) ? { model: target.models[member],
        label: platformName(lib, member), empty: lib.platforms.models.find(m => m.id === S.scan?.platforms[member]?.id)?.empty } : null),
      fileBase: file?.replace(/\.nsbmd$/i, ''), privateModel: local, platform: true, compareFromSet: !!comparison });
  } catch (e) { toast(e.message || String(e), 'bad'); }
}

// ---------------------------------------------------------------- previews
function romMember(path, m) {
  try { return rom.readMember(S.rom.bytes, S.rom.R, path, m); } catch { return null; }
}
async function previewItem(id) {
  if (id === 'fly-no-effects' && regional) return regional.previewFly();
  const it = S.lib.items.find((x) => x.id === id);
  const v = it.view || (() => { const w = it.writes.find((x) => x.file.endsWith('.nsbmd')); return w ? { model: w.file, kind: 'object' } : null; })();
  if (!v) { toast(t('noPreview')); return; }
  let model = await loadFile(v.model); const anim = v.anim ? await loadFile(v.anim) : null;
  const base=textureBase(S.lib,it.id);
  if(base&&!it.virtualOf){const bf=base.view?.model||base.writes.find(w=>/\.nsbmd$/i.test(w.file))?.file;if(bf)try{model=reconstructSameLayout(await loadFile(bf),model);}catch{/* multi-model items: keep the variant's own file */}}
  if(it.cat==='fly' && S.picks.effects?.hideWind){try{model=hideWindTextures(model).out;}catch(e){toast(e.message,'bad');return;}}
  let original = null;
  if (S.rom) {
    const wm = it.writes.find((w) => w.file === v.model), wa = v.anim ? it.writes.find((w) => w.file === v.anim) : null;
    if (wm) original = { model: romMember(wm.path, wm.member), anim: wa ? romMember(wa.path, wa.member) : null };
  }
  openViewer({ title: L(it.name), titleFn: () => L(it.name), model, anim, kind: v.kind, original, fileBase: it.id });
}

// ---------------------------------------------------------------- surf / fly tone editor
function toneEligible(it) {
  return !!it
    && (it.cat === 'surf' || it.cat === 'fly')
    && it.id !== 'fly-transparent'
    && (it.writes || []).some((w) => /\.nsbmd$/i.test(w.file));
}
function toneTargets(it) {
  const seen = new Map();
  for (const w of (it.writes || [])) if (/\.nsbmd$/i.test(w.file) && !seen.has(w.file)) seen.set(w.file, w);
  return [...seen.values()];
}
function tonePrimary(it) {
  const targets = toneTargets(it);
  if (!targets.length) return null;
  return targets.find((w) => w.file === it.view?.model) || targets[0];
}
function toneErrorMessage(e) {
  const msg = e?.message || String(e || '');
  const unsupported = msg.match(/^Unsupported texture format (.+)$/);
  if (unsupported) return t('toneUnsupported').replace('{fmt}', unsupported[1]);
  const pickKey = {
    'Invalid source colour': 'invalidSource',
    'Invalid target colour': 'invalidTarget',
    'Source colour has no hue': 'sourceNoHue',
  }[msg];
  if (pickKey) return toneLabel(pickKey);
  const key = {
    'Texture/palette count mismatch': 'toneTexturePaletteMismatch',
    'Palette table is too small': 'tonePaletteTooSmall',
    'Overlapping palette tables': 'tonePaletteOverlap',
    'Invalid model': 'toneInvalidModel',
    'Invalid hue': 'toneInvalidHue',
    'No body palette in this model': 'toneNoBody',
    'No palette in this model': 'toneNoPalette',
    'Ambiguous shared palette size': 'toneAmbiguous',
  }[msg];
  return key ? t(key) : msg;
}
function toneInfoText() {
  const info = TN.info;
  const bits = [toneFmt('allInfo', { t: info.textures.length, p: info.palettes })];
  if (info.bodyPalettes) bits.push(toneFmt('bodyInfo', { b: info.bodyPalettes }));
  if (info.bodyShared) bits.push(toneLabel('shared'));
  else if (!info.bodyPalettes) bits.push(toneLabel('noBody'));
  return bits.join(' · ');
}
function formatHue(n) { return `${n > 0 ? '+' : ''}${n}`; }
function parseHueText(raw) {
  const s = String(raw ?? '').trim().replace(/°/g, '').replace(/\s+/g, '');
  if (!/^[+-]?\d{1,3}$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function toneHex(c) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0))).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`.toUpperCase();
}
function toneRgbFromHex(value) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(value ?? '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function toneSaturation(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  if (max === min) return 0;
  const l = (max + min) / 2, d = max - min;
  return l > 0.5 ? d / (2 - max - min) : d / (max + min);
}
function toneColorCopy(value) {
  if (!value) return null;
  const rgb = [value.r, value.g, value.b].map(Number);
  if (!rgb.every((v) => Number.isFinite(v))) return null;
  return { r: Math.max(0, Math.min(255, Math.round(rgb[0]))), g: Math.max(0, Math.min(255, Math.round(rgb[1]))), b: Math.max(0, Math.min(255, Math.round(rgb[2]))) };
}
function toneEditCopy(edit) {
  const source = toneColorCopy(edit?.source);
  const target = toneColorCopy(edit?.target);
  if (!source || !target) return null;
  const neutral = toneSaturation(source.r, source.g, source.b) < 0.06;
  const mode = edit?.mode === 'exact' || edit?.mode === 'neutral' || edit?.mode === 'hue'
    ? edit.mode
    : (neutral ? 'neutral' : 'hue');
  return {
    source,
    target,
    tolerance: Math.max(0, Math.min(60, Math.round(Number(edit?.tolerance ?? TONE_TOLERANCE_DEFAULT)))),
    preserve: edit?.preserve !== false,
    mode,
  };
}
function toneCurrentEdit() {
  if (!TN.source) return null;
  const neutral = toneSaturation(TN.source.r, TN.source.g, TN.source.b) < 0.06;
  return {
    source: toneColorCopy(TN.source),
    target: toneColorCopy(TN.target),
    tolerance: TN.tolerance,
    preserve: TN.preserve,
    mode: neutral ? (TN.neutralMode === 'exact' ? 'exact' : 'neutral') : 'hue',
  };
}
function tonePickOperations() {
  const ops = TN.edits.map(toneEditCopy).filter(Boolean);
  if (TN.source) {
    const current = toneCurrentEdit();
    if (current) ops.push(current);
  }
  return ops;
}
function recolorToneOperation(bytes, op, scope) {
  const options = {
    source: op.source,
    target: op.target,
    tolerance: op.tolerance,
    preserveShade: op.preserve,
    scope,
  };
  if (op.mode === 'exact') return recolorModelPaletteExact(bytes, options);
  if (op.mode === 'neutral') return recolorModelPaletteNeutral(bytes, options);
  return recolorModelPaletteFamily(bytes, options);
}
function tonePickSequence(bytes, ops, scope) {
  let out = bytes;
  let matched = 0;
  let changedPalettes = 0;
  for (const op of ops) {
    const result = recolorToneOperation(out, op, scope);
    out = result.bytes;
    matched += result.matched;
    changedPalettes += result.changedPalettes;
  }
  return { bytes: out, matched, changedPalettes };
}
function commitToneEdit() {
  const edit = toneCurrentEdit();
  if (!edit) return false;
  TN.edits.push(edit);
  TN.source = null;
  TN.lastMatch = null;
  return true;
}
function renderToneEditList() {
  const box = $('toneEditList'), items = $('toneEditItems'), count = $('toneEditCount');
  if (!box || !items) return;
  if (TN.mode !== 'pick' || !TN.edits.length) {
    box.hidden = true;
    items.replaceChildren();
    if (count) count.textContent = '';
    return;
  }
  box.hidden = false;
  if (count) count.textContent = String(TN.edits.length);
  items.replaceChildren();
  TN.edits.forEach((edit, index) => {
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
      ? toneLabel('editExact')
      : `${edit.tolerance}${edit.mode === 'neutral' ? '%' : '°'}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'tone-edit-del';
    del.textContent = '×';
    del.setAttribute('aria-label', toneLabel('editRemove'));
    del.onclick = () => {
      TN.edits.splice(index, 1);
      TN.lastMatch = null;
      updateToneUI();
      scheduleTonePreview();
    };
    item.append(src, arrow, dst, meta, del);
    items.append(item);
  });
}
function updateTonePickInfo() {
  const el = $('tonePickInfo');
  if (!el) return;
  if (!TN.source) el.textContent = '';
  else if (TN.lastMatch === null) el.textContent = '';
  else if (TN.lastMatch > 0) el.textContent = toneFmt('pickInfo', { n: TN.lastMatch });
  else el.textContent = toneLabel('pickNoMatch');
}
function setToneMode(mode) {
  TN.mode = mode === 'pick' ? 'pick' : 'hue';
  TN.pickArmed = TN.mode === 'pick' && !TN.source;
  TN.pickStart = null;
  updateToneUI();
  scheduleTonePreview();
}
function setToneNeutralMode(mode) {
  TN.neutralMode = mode === 'exact' ? 'exact' : 'band';
  TN.lastMatch = null;
  updateToneUI();
  scheduleTonePreview();
}
function armTonePick() {
  if (TN.mode !== 'pick') return;
  TN.pickStart = null;
  if (TN.pickArmed) {
    TN.pickArmed = false;
    updateToneUI();
    return;
  }
  if (TN.source) {
    commitToneEdit();
    TN.pickArmed = true;
    updateToneUI();
    scheduleTonePreview();
    return;
  }
  TN.pickArmed = true;
  updateToneUI();
}
function pickToneColor(clientX, clientY) {
  if (!TN.viewer) return;
  const px = TN.viewer.sampleColor(clientX, clientY);
  if (!px) { toast(toneLabel('pickBackground'), 'warn'); return; }
  const [r, g, b, a] = px;
  if (a < 8 || Math.max(Math.abs(r - 11), Math.abs(g - 14), Math.abs(b - 20)) <= 10) {
    toast(toneLabel('pickBackground'), 'warn');
    return;
  }
  TN.source = { r, g, b };
  TN.pickArmed = false;
  TN.lastMatch = null;
  updateToneUI();
  scheduleTonePreview();
}
function resetToneValues() {
  TN.hue = 0;
  TN.scope = 'all';
  TN.edits = [];
  TN.source = null;
  TN.target = { ...TONE_TARGET_DEFAULT };
  TN.tolerance = TONE_TOLERANCE_DEFAULT;
  TN.preserve = true;
  TN.neutralMode = 'band';
  TN.pickArmed = TN.mode === 'pick';
  TN.pickStart = null;
  TN.lastMatch = null;
  updateToneUI();
  scheduleTonePreview();
}
function updateToneHueButtons() {
  $('toneHueUp').disabled = TN.hue >= 180;
  $('toneHueDown').disabled = TN.hue <= -180;
}
function setToneHue(value, source = 'range') {
  const next = Math.max(-180, Math.min(180, Math.round(Number(value) || 0)));
  TN.hue = next;
  $('toneHue').value = String(next);
  if (source !== 'num') $('toneHueNum').value = formatHue(next);
  updateToneHueButtons();
  scheduleTonePreview();
}
function normalizeToneHueInput() {
  const parsed = parseHueText($('toneHueNum').value);
  if (parsed === null) $('toneHueNum').value = formatHue(TN.hue);
  else setToneHue(parsed, 'normalize');
}
function stepToneHue(delta) {
  setToneHue(TN.hue + delta, 'step');
}
function parseToneToleranceText(raw) {
  const s = String(raw ?? '').trim().replace(/°/g, '').replace(/\s+/g, '');
  if (!/^\d{1,3}$/.test(s)) return null;
  return Number(s);
}
function updateToneToleranceButtons() {
  $('toneToleranceUp').disabled = TN.tolerance >= 60;
  $('toneToleranceDown').disabled = TN.tolerance <= 0;
}
function setToneTolerance(value, source = 'range') {
  const next = Math.max(0, Math.min(60, Math.round(Number(value) || 0)));
  TN.tolerance = next;
  $('toneTolerance').value = String(next);
  if (source !== 'num') $('toneToleranceNum').value = String(next);
  updateToneToleranceButtons();
  TN.lastMatch = null;
  updateTonePickInfo();
  scheduleTonePreview();
}
function normalizeToneToleranceInput() {
  const parsed = parseToneToleranceText($('toneToleranceNum').value);
  if (parsed === null) $('toneToleranceNum').value = String(TN.tolerance);
  else setToneTolerance(parsed, 'normalize');
}
function stepToneTolerance(delta) {
  setToneTolerance(TN.tolerance + delta, 'step');
}
function updateToneUI() {
  $('toneTitle').textContent = `${toneLabel('title')} · ${L(TN.it.name)}`;
  const members = TN.targets.map((w) => `#${w.member}`).join(' / ');
  $('toneSub').textContent = `${toneLabel('preview')} · ${members}`;
  const pick = TN.mode === 'pick';
  $('toneModeBar').setAttribute('aria-label', toneLabel('modeTitle'));
  $('toneModeHue').classList.toggle('on', !pick);
  $('toneModePick').classList.toggle('on', pick);
  $('toneModeHue').setAttribute('aria-pressed', String(!pick));
  $('toneModePick').setAttribute('aria-pressed', String(pick));
  $('toneHuePanel').hidden = pick;
  $('tonePickPanel').hidden = !pick;
  $('toneCanvas').classList.toggle('tone-pick-cursor', pick && TN.pickArmed);
  if (TN.viewer) {
    const flat = pick && TN.pickArmed;
    if (TN.viewer.flat !== flat) { TN.viewer.flat = flat; TN.viewer.draw(); }
  }
  $('toneHue').value = String(TN.hue);
  $('toneHueNum').value = formatHue(TN.hue);
  updateToneHueButtons();
  $('toneTargetColor').value = toneHex(TN.target).toLowerCase();
  $('toneTargetHex').textContent = toneHex(TN.target);
  $('toneTolerance').value = String(TN.tolerance);
  $('toneToleranceNum').value = String(TN.tolerance);
  updateToneToleranceButtons();
  $('tonePreserve').checked = TN.preserve;
  const neutral = !!TN.source && toneSaturation(TN.source.r, TN.source.g, TN.source.b) < 0.06;
  $('toneNeutralBox').hidden = !(pick && neutral);
  $('toneNeutralBand').classList.toggle('on', TN.neutralMode !== 'exact');
  $('toneNeutralExact').classList.toggle('on', TN.neutralMode === 'exact');
  $('toneNeutralBand').setAttribute('aria-pressed', String(TN.neutralMode !== 'exact'));
  $('toneNeutralExact').setAttribute('aria-pressed', String(TN.neutralMode === 'exact'));
  $('toneNeutralHint').textContent = toneLabel(TN.neutralMode === 'exact' ? 'neutralExactHint' : 'neutralBandHint');
  $('toneToleranceBox').hidden = !!(pick && neutral && TN.neutralMode === 'exact');
  $('toneToleranceUnit').textContent = neutral ? '%' : '°';
  $('toneToleranceLabel').textContent = toneLabel(neutral ? 'neutralRange' : 'tolerance');
  $('toneScaleMin').textContent = neutral ? '0%' : '0°';
  $('toneScaleMid').textContent = neutral ? '30%' : '30°';
  $('toneScaleMax').textContent = neutral ? '60%' : '60°';
  $('toneTolerance').setAttribute('aria-label', neutral ? toneLabel('neutralRange') : toneLabel('tolerance'));
  $('toneToleranceNum').setAttribute('aria-label', neutral ? toneLabel('neutralRange') : toneLabel('toleranceInput'));
  $('tonePickArm').textContent = TN.pickArmed ? toneLabel('pickCancel') : (TN.source ? toneLabel('pickArmAgain') : toneLabel('pickArm'));
  $('tonePickArm').setAttribute('aria-pressed', String(TN.pickArmed));
  $('tonePickHint').textContent = TN.pickArmed ? toneLabel('pickArmed') : (TN.source ? toneLabel('pickIdle') : '');
  const sourceSwatch = $('toneSourceSwatch');
  if (TN.source) {
    sourceSwatch.classList.remove('is-empty');
    sourceSwatch.style.background = toneHex(TN.source);
    $('toneSourceHex').textContent = toneHex(TN.source);
  } else {
    sourceSwatch.classList.add('is-empty');
    sourceSwatch.style.background = '';
    $('toneSourceHex').textContent = toneLabel('sourceEmpty');
  }
  updateTonePickInfo();
  for (const input of document.querySelectorAll('input[name=toneScope]')) input.checked = input.value === TN.scope;
  $('toneBodyScope').disabled = !TN.info.bodyPalettes;
  $('toneInfo').textContent = toneInfoText();
  $('toneApply').textContent = toneFmt('apply', { slot: toneLabel(TN.cat === 'fly' ? 'flySlot' : 'surfSlot') });
  const selected = S.picks.items[TN.cat] === TN.itemId;
  $('toneApply').disabled = !selected;
  $('toneApplyHint').textContent = selected ? '' : toneLabel('selectFirst');
  renderToneEditList();
}
function renderTonePreview() {
  if (!TN.viewer || !TN.primary) return;
  let bytes = TN.primary.original;
  if (TN.mode === 'hue') {
    TN.lastMatch = null;
    if (TN.hue) bytes = recolorModelPalettes(TN.primary.original, TN.hue, TN.scope).bytes;
  } else {
    const ops = tonePickOperations();
    let lastMatch = null;
    if (ops.length) {
      let chain = TN.primary.original;
      for (let i = 0; i < ops.length; i++) {
        const result = recolorToneOperation(chain, ops[i], TN.scope);
        chain = result.bytes;
        if (TN.source && i === ops.length - 1) lastMatch = result.matched;
      }
      bytes = chain;
    }
    TN.lastMatch = lastMatch;
  }
  updateTonePickInfo();
  const loaded = loadModel(bytes, TN.anim);
  const cam = { ...TN.viewer.cam };
  const wasPlaying = TN.viewer.playing;
  TN.viewer.pause();
  TN.viewer.show(loaded, 'object');
  TN.viewer.cam = cam;
  TN.viewer.draw();
  if (wasPlaying || (TN.anim && loaded.anim?.frames > 1)) TN.viewer.play();
}
function scheduleTonePreview() {
  if (TN.raf) clearTimeout(TN.raf);
  TN.raf = setTimeout(() => {
    TN.raf = 0;
    try { renderTonePreview(); } catch (e) { toast(toneErrorMessage(e), 'bad'); }
  }, 0);
}
async function openTonePanel(itemId) {
  const it = S.lib?.items.find((x) => x.id === itemId);
  if (!toneEligible(it)) return;
  const cat = it.cat;
  if (S.picks.items[cat] !== itemId && S.rom) {
    await toggleItem(cat, itemId);
    if (S.picks.items[cat] !== itemId) return;
  }
  const write = tonePrimary(it);
  if (!write) { toast(t('noPreview'), 'warn'); return; }
  const targets = toneTargets(it);
  const saved = toneStates.get(itemId);
  const originals = new Map();
  const infos = new Map();
  let primaryOriginal = saved?.originals.get(write.file) || null;
  if (!primaryOriginal) primaryOriginal = await loadFile(write.file);
  const info = inspectTone(primaryOriginal);
  if (!info.palettedOnly) { toast(t('toneUnsupported').replace('{fmt}', info.formats.join(', ')), 'bad'); return; }
  originals.set(write.file, primaryOriginal);
  infos.set(write.file, info);
  for (const target of targets) {
    if (target.file === write.file) continue;
    let original = saved?.originals.get(target.file) || null;
    if (!original) original = await loadFile(target.file);
    const targetInfo = inspectTone(original);
    if (!targetInfo.palettedOnly) { toast(t('toneUnsupported').replace('{fmt}', targetInfo.formats.join(', ')), 'bad'); return; }
    originals.set(target.file, original);
    infos.set(target.file, targetInfo);
  }
  TN.open = true;
  TN.itemId = itemId;
  TN.cat = cat;
  TN.it = it;
  TN.targets = targets.map((target) => ({ ...target, original: originals.get(target.file), info: infos.get(target.file) }));
  TN.primary = { file: write.file, member: write.member, original: primaryOriginal, info };
  TN.info = info;
  TN.originals = originals;
  TN.anim = it.view?.anim ? await loadFile(it.view.anim) : null;
  TN.hue = saved?.hue ?? 0;
  TN.scope = saved?.scope === 'body' && info.bodyPalettes ? 'body' : 'all';
  TN.mode = saved?.mode === 'pick' ? 'pick' : 'hue';
  TN.edits = Array.isArray(saved?.edits) ? saved.edits.map(toneEditCopy).filter(Boolean) : [];
  TN.source = toneColorCopy(saved?.source);
  TN.target = toneColorCopy(saved?.target) || { ...TONE_TARGET_DEFAULT };
  TN.tolerance = Math.max(0, Math.min(60, Number(saved?.tolerance ?? TONE_TOLERANCE_DEFAULT)));
  TN.preserve = saved?.preserve !== false;
  TN.neutralMode = saved?.neutralMode === 'exact' ? 'exact' : 'band';
  TN.pickArmed = TN.mode === 'pick' && !TN.source;
  TN.pickStart = null;
  TN.lastMatch = null;
  $('toneModal').hidden = false;
  if (!TN.viewer) TN.viewer = new ModelViewer($('toneCanvas'), { background: [0.045, 0.055, 0.08, 1] });
  updateToneUI();
  renderTonePreview();
  // The tone card is narrower than the full viewer; pull back once so the whole sprite is visible.
  TN.viewer.cam.zoom = 0.72;
  TN.viewer.draw();
  if (TN.anim) TN.viewer.play();
}
function closeTone() {
  if (TN.viewer) TN.viewer.pause();
  if (TN.raf) { clearTimeout(TN.raf); TN.raf = 0; }
  $('toneModal').hidden = true;
  TN.open = false;
  TN.itemId = null;
  TN.cat = null;
  TN.targets = [];
  TN.it = null;
  TN.primary = null;
  TN.originals = new Map();
  TN.mode = 'hue';
  TN.edits = [];
  TN.source = null;
  TN.target = { ...TONE_TARGET_DEFAULT };
  TN.tolerance = TONE_TOLERANCE_DEFAULT;
  TN.preserve = true;
  TN.neutralMode = 'band';
  TN.pickArmed = false;
  TN.pickStart = null;
  TN.lastMatch = null;
}
async function applyTone() {
  if (!TN.it || S.picks.items[TN.cat] !== TN.itemId) { toast(toneLabel('selectFirst'), 'warn'); return; }
  try {
    const pick = TN.mode === 'pick';
    const ops = pick ? tonePickOperations() : [];
    const reset = pick ? ops.length === 0 : Math.round(TN.hue) === 0;
    if (reset) {
      for (const [file, bytes] of TN.originals) S.files.set(file, bytes);
      toneStates.delete(TN.itemId);
      toast(toneLabel('resetToast'), 'ok');
    } else if (pick) {
      let matched = 0;
      const outputs = [];
      for (const target of TN.targets) {
        const scope = TN.scope === 'body' && target.info?.bodyPalettes ? 'body' : 'all';
        const result = tonePickSequence(target.original, ops, scope);
        matched += result.matched;
        outputs.push([target.file, result.bytes]);
      }
      if (!matched) { toast(toneLabel('pickNoMatch'), 'warn'); return; }
      for (const [file, bytes] of outputs) S.files.set(file, bytes);
      const last = ops[ops.length - 1];
      toneStates.set(TN.itemId, {
        cat: TN.cat, mode: TN.mode, hue: TN.hue, scope: TN.scope,
        edits: ops.map(toneEditCopy).filter(Boolean), source: null,
        target: { ...last.target }, tolerance: last.tolerance, preserve: last.preserve,
        neutralMode: TN.neutralMode,
        originals: new Map(TN.originals),
      });
      toast(toneFmt('appliedToast', { slot: toneLabel(TN.cat === 'fly' ? 'flySlot' : 'surfSlot') }), 'ok');
    } else {
      for (const target of TN.targets) {
        const scope = TN.scope === 'body' && target.info?.bodyPalettes ? 'body' : 'all';
        const result = recolorModelPalettes(target.original, TN.hue, scope);
        S.files.set(target.file, result.bytes);
      }
      toneStates.set(TN.itemId, { cat: TN.cat, mode: TN.mode, hue: TN.hue, scope: TN.scope, originals: new Map(TN.originals) });
      toast(toneFmt('appliedToast', { slot: toneLabel(TN.cat === 'fly' ? 'flySlot' : 'surfSlot') }), 'ok');
    }
    closeTone();
    renderPanel();
    await refreshChanges();
  } catch (e) { toast(toneErrorMessage(e), 'bad'); }
}
function clearToneStates() {
  for (const state of toneStates.values()) for (const [file, bytes] of state.originals) S.files.set(file, bytes);
  toneStates.clear();
  clearBgToneStates();
}
function clearBgToneStates() {
  for (const [sceneId, st] of bgToneStates) {
    const sc = sceneById(sceneId);
    if (sc) S.files.set(sc.model, st.original);
  }
  bgToneStates.clear();
  closeBgTone();
}
function applyToneLabels() {
  for (const el of document.querySelectorAll('[data-tone-label]')) el.textContent = toneLabel(el.dataset.toneLabel);
  $('toneClose')?.setAttribute('aria-label', toneLabel('close'));
  $('toneModeBar')?.setAttribute('aria-label', toneLabel('modeTitle'));
  $('toneNeutralBar')?.setAttribute('aria-label', toneLabel('neutralMatch'));
  $('toneHueNum')?.setAttribute('aria-label', toneLabel('hueInput'));
  $('toneHueUp')?.setAttribute('aria-label', toneLabel('hueUp'));
  $('toneHueDown')?.setAttribute('aria-label', toneLabel('hueDown'));
  $('toneTargetColor')?.setAttribute('aria-label', toneLabel('target'));
  $('toneTolerance')?.setAttribute('aria-label', toneLabel('tolerance'));
  $('toneToleranceNum')?.setAttribute('aria-label', toneLabel('toleranceInput'));
  $('toneToleranceUp')?.setAttribute('aria-label', toneLabel('toleranceUp'));
  $('toneToleranceDown')?.setAttribute('aria-label', toneLabel('toleranceDown'));
}
function initToneTool() {
  applyToneLabels();
  $('toneHue').oninput = () => setToneHue(Number($('toneHue').value), 'range');
  $('toneHueNum').oninput = () => {
    const parsed = parseHueText($('toneHueNum').value);
    if (parsed !== null) setToneHue(parsed, 'num');
  };
  $('toneHueNum').onchange = normalizeToneHueInput;
  $('toneHueNum').onblur = normalizeToneHueInput;
  $('toneHueNum').onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); normalizeToneHueInput(); $('toneHueNum').blur(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); stepToneHue(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); stepToneHue(-1); }
  };
  $('toneHueUp').onclick = () => stepToneHue(1);
  $('toneHueDown').onclick = () => stepToneHue(-1);
  $('toneModeHue').onclick = () => setToneMode('hue');
  $('toneModePick').onclick = () => setToneMode('pick');
  $('toneNeutralBand').onclick = () => setToneNeutralMode('band');
  $('toneNeutralExact').onclick = () => setToneNeutralMode('exact');
  $('tonePickArm').onclick = armTonePick;
  $('toneTargetColor').oninput = () => {
    const c = toneRgbFromHex($('toneTargetColor').value);
    if (!c) return;
    TN.target = c;
    TN.lastMatch = null;
    $('toneTargetHex').textContent = toneHex(c);
    updateTonePickInfo();
    scheduleTonePreview();
  };
  $('toneTolerance').oninput = () => setToneTolerance(Number($('toneTolerance').value), 'range');
  $('toneToleranceNum').oninput = () => {
    const parsed = parseToneToleranceText($('toneToleranceNum').value);
    if (parsed !== null) setToneTolerance(parsed, 'num');
  };
  $('toneToleranceNum').onchange = normalizeToneToleranceInput;
  $('toneToleranceNum').onblur = normalizeToneToleranceInput;
  $('toneToleranceNum').onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); normalizeToneToleranceInput(); $('toneToleranceNum').blur(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); stepToneTolerance(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); stepToneTolerance(-1); }
  };
  $('toneToleranceUp').onclick = () => stepToneTolerance(1);
  $('toneToleranceDown').onclick = () => stepToneTolerance(-1);
  $('tonePreserve').onchange = () => {
    TN.preserve = $('tonePreserve').checked;
    TN.lastMatch = null;
    updateTonePickInfo();
    scheduleTonePreview();
  };
  for (const input of document.querySelectorAll('input[name=toneScope]')) input.onchange = () => {
    TN.scope = input.value === 'body' ? 'body' : 'all';
    TN.lastMatch = null;
    scheduleTonePreview();
  };
  $('toneReset').onclick = resetToneValues;
  $('toneClose').onclick = closeTone;
  $('toneCancel').onclick = closeTone;
  $('toneApply').onclick = () => { void applyTone(); };
  $('toneModal').onclick = (e) => { if (e.target === $('toneModal')) closeTone(); };
  const stage = $('toneCanvas');
  stage.addEventListener('pointerdown', (e) => {
    if (!TN.open || TN.mode !== 'pick' || !TN.pickArmed) return;
    e.preventDefault();
    e.stopPropagation();
    TN.pickStart = { x: e.clientX, y: e.clientY };
  }, true);
  stage.addEventListener('pointerup', (e) => {
    if (!TN.pickStart) return;
    const start = TN.pickStart;
    TN.pickStart = null;
    e.preventDefault();
    e.stopPropagation();
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 4) pickToneColor(e.clientX, e.clientY);
  }, true);
  stage.addEventListener('pointercancel', () => { TN.pickStart = null; }, true);
}
/* ---------- battle-background colour tool ---------- */
function bgTonePendingEdit() {
  if (!BG.source) return null;
  const neutral = toneSaturation(BG.source.r, BG.source.g, BG.source.b) < 0.06;
  const source = toneColorCopy(BG.source), target = toneColorCopy(BG.target);
  if (!source || !target) return null;
  return { source, target, tolerance: BG.tolerance, preserve: BG.preserve, mode: neutral ? (BG.neutralMode === 'exact' ? 'exact' : 'neutral') : 'hue' };
}
function bgTonePickOperations() {
  const ops = BG.edits.map(toneEditCopy).filter(Boolean);
  const cur = bgTonePendingEdit();
  if (cur) ops.push(cur);
  return ops;
}
function bgToneEditTargets() {
  const rows = BG.rows || [];
  let picked = rows;
  if (BG.pickTarget !== 'all') { const r = rows[+BG.pickTarget]; if (r) picked = [r]; }
  return picked.flatMap((r) => r.members).filter((m) => m.paletted || m.format === 5);
}
function bgToneByteResult(original, info, hues, ops, editTargets, images) {
  const wantOps = (ops || []).map(toneEditCopy).filter(Boolean);
  const editMap = {};
  if (wantOps.length && editTargets && editTargets.length) {
    for (const m of editTargets) editMap[m.name.toLowerCase()] = wantOps;
  }
  const imageMap = images || {};
  const imageKeys = Object.keys(imageMap).filter((k) => imageMap[k]?.indexed);
  let bytes = original;
  for (const t of info.textures) {
    const lower = t.name.toLowerCase();
    const deg = hues ? Math.round(Number(hues[lower] || 0)) : 0;
    if (t.format === 5 && (deg || editMap[lower] || imageMap[lower])) bytes = convertBg4x4To256(bytes, t.name);
  }
  let out = bytes;
  for (const lower of imageKeys) {
    const t = info.textures.find((x) => x.name.toLowerCase() === lower);
    out = replaceBgTextureIndexed(out, t?.name || lower, imageMap[lower].indexed);
  }
  if (hues) {
    const recolorHues = {};
    for (const t of info.textures) {
      const deg = Math.round(Number(hues[t.name.toLowerCase()] || 0));
      if (deg) recolorHues[t.name] = deg;
    }
    if (Object.keys(recolorHues).length) out = recolorBgTextures(out, recolorHues).bytes;
  }
  let matched = null;
  if (wantOps.length) {
    if (editTargets && editTargets.length) {
      const res = applyBgPaletteEdits(out, editMap);
      out = res.bytes; matched = res.matched;
    } else matched = 0;
  }
  return { bytes: out === original ? original.slice() : out, matched };
}
function bgToneBytesFor(original, info, hues) {
  return bgToneByteResult(original, info, hues, null, [], null).bytes;
}
function applyBgToneLabels() {
  const set = (id, key) => { const el = $(id); if (el) el.textContent = bgToneLabel(key); };
  const setTone = (id, key) => { const el = $(id); if (el) el.textContent = toneLabel(key); };
  if ($('bgToneTitle')) $('bgToneTitle').textContent = BG.tool === 'image' ? bgImageLabel('title') : bgToneLabel('title');
  set('bgToneLive', 'preview'); set('bgToneReset', 'reset'); set('bgToneCancel', 'cancel'); set('bgToneApply', 'apply');
  setTone('bgToneModeHue', 'modeHue'); setTone('bgToneModePick', 'modePick'); set('bgToneScopeLabel', 'pickScope');
  setTone('bgToneSourceLabel', 'source'); setTone('bgToneNeutralTitle', 'neutralMatch');
  setTone('bgToneNeutralBand', 'neutralBand'); setTone('bgToneNeutralExact', 'neutralExact');
  setTone('bgToneTargetLabel', 'target'); setTone('bgToneTargetHint', 'targetHint');
  setTone('bgTonePreserveLabel', 'preserve'); setTone('bgToneEditsLabel', 'edits'); setTone('bgToneEditHint', 'editHint');
  const setImg = (id, key) => { const el = $(id); if (el) el.textContent = bgImageLabel(key); };
  setImg('bgImageScaleLabel', 'scaleMode'); setImg('bgImageModeStretch', 'stretch'); setImg('bgImageModeCrop', 'crop');
  setImg('bgImageCapNote', 'capacityNote'); setImg('bgImageSizeLabel', 'size'); setImg('bgImageColorsLabel', 'colors');
  setImg('bgImageRestore', 'restore');
  if ($('bgImagePresetsLabel')) $('bgImagePresetsLabel').textContent = bgImageLabel('presetsTitle');
  $('bgImageModeBar')?.setAttribute('aria-label', bgImageLabel('scaleMode'));
  $('bgToneModeBar')?.setAttribute('aria-label', toneLabel('modeTitle'));
  $('bgToneNeutralBar')?.setAttribute('aria-label', toneLabel('neutralMatch'));
  $('bgToneClose')?.setAttribute('aria-label', bgToneLabel('close'));
  $('bgToneTargetColor')?.setAttribute('aria-label', toneLabel('target'));
  $('bgToneTolerance')?.setAttribute('aria-label', toneLabel('tolerance'));
  $('bgToneToleranceNum')?.setAttribute('aria-label', toneLabel('toleranceInput'));
}
function updateBgToneHint() {
  const hint = $('bgToneHint');
  if (!hint) return;
  hint.textContent = bgToneFmt('hint', {
    n: BG.rows.reduce((a, r) => a + r.members.filter((m) => m.paletted || m.format === 5).length, 0),
    t: BG.rows.reduce((a, r) => a + r.members.length, 0),
  });
}
function bgToneRowName(row) { return row.members.map((m) => m.display).join(' + '); }
function renderBgToneList() {
  const host = $('bgToneList');
  if (!host) return;
  host.innerHTML = BG.rows.map((row, i) => {
    const deg = BG.hues[row.members[0].name.toLowerCase()] || 0;
    const notes = [];
    if (row.members.some((m) => !m.paletted && m.format !== 5)) notes.push(bgToneLabel('noPalette'));
    const memberNames = new Set(row.members.map((m) => m.name.toLowerCase()));
    const shared = [...new Set(row.members.flatMap((m) => m.sharedWith || []))].filter((n) => !memberNames.has(n.toLowerCase()));
    if (shared.length) notes.push(bgToneFmt('sharedNote', { names: shared.join(' / ') }));
    const display = row.label || bgToneRowName(row);
    const subNames = row.label
      ? row.members.map((m) => (m.display !== m.name ? m.display + '=' + m.name : m.name)).join(' / ')
      : row.members.map((m) => m.name).join(' / ');
    return `<div class="bg-tone-row" data-bg-row="${i}">
      <div class="bg-tone-row-head"><b>${esc(display)}</b><span class="fine">${esc(subNames)}</span></div>
      <div class="bg-tone-row-ctl">
        <input type="range" min="-180" max="180" step="1" value="${deg}" data-bg-hue="${i}" aria-label="${esc(display)}">
        <input type="text" class="bg-tone-num" inputmode="numeric" maxlength="4" value="${deg}" data-bg-hue-num="${i}">
        <span class="fine">°</span>
      </div>
      ${notes.length ? `<div class="bg-tone-row-note">${esc(notes.join(' '))}</div>` : ''}
    </div>`;
  }).join('');
  for (const input of host.querySelectorAll('[data-bg-hue]')) input.oninput = () => setBgToneHue(+input.dataset.bgHue, Number(input.value), 'range');
  for (const input of host.querySelectorAll('[data-bg-hue-num]')) {
    input.onchange = () => {
      const p = parseInt(input.value, 10);
      if (Number.isFinite(p)) setBgToneHue(+input.dataset.bgHueNum, Math.max(-180, Math.min(180, p)), 'num');
      else input.value = String(BG.hues[BG.rows[+input.dataset.bgHueNum]?.members[0]?.name.toLowerCase()] || 0);
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } };
  }
  updateBgToneHint();
}
function renderBgTonePickScope() {
  const sel = $('bgTonePickScope');
  if (!sel) return;
  const cur = BG.pickTarget;
  const opts = [`<option value="all">${esc(bgToneLabel('pickScopeAll'))}</option>`];
  BG.rows.forEach((row, i) => {
    const rowName = row.label ? `${row.label} · ${bgToneRowName(row)}` : bgToneRowName(row);
    opts.push(`<option value="${i}">${esc(rowName)}</option>`);
  });
  sel.innerHTML = opts.join('');
  if (cur !== 'all' && !BG.rows[+cur]) BG.pickTarget = 'all';
  sel.value = BG.pickTarget;
}
function renderBgToneEditList() {
  const box = $('bgToneEditList'), items = $('bgToneEditItems'), count = $('bgToneEditCount');
  if (!box || !items) return;
  if (BG.mode !== 'pick' || !BG.edits.length) { box.hidden = true; items.replaceChildren(); if (count) count.textContent = ''; return; }
  box.hidden = false;
  if (count) count.textContent = String(BG.edits.length);
  items.replaceChildren();
  BG.edits.forEach((edit, index) => {
    const item = document.createElement('div');
    item.className = 'tone-edit-item';
    const src = document.createElement('span'); src.className = 'tone-edit-swatch'; src.style.background = toneHex(edit.source);
    const arrow = document.createElement('span'); arrow.className = 'tone-edit-arrow'; arrow.textContent = '→';
    const dst = document.createElement('span'); dst.className = 'tone-edit-swatch'; dst.style.background = toneHex(edit.target);
    const meta = document.createElement('span'); meta.className = 'tone-edit-meta';
    meta.textContent = edit.mode === 'exact' ? toneLabel('editExact') : `${edit.tolerance}${edit.mode === 'neutral' ? '%' : '°'}`;
    const del = document.createElement('button'); del.type = 'button'; del.className = 'tone-edit-del'; del.textContent = '×';
    del.setAttribute('aria-label', toneLabel('editRemove'));
    del.onclick = () => { BG.edits.splice(index, 1); BG.lastMatch = null; updateBgToneUI(); scheduleBgTonePreview(); };
    item.append(src, arrow, dst, meta, del);
    items.append(item);
  });
}
function updateBgTonePickInfo() {
  const el = $('bgTonePickInfo');
  if (!el) return;
  if (!BG.source) el.textContent = BG.mode === 'pick' && !BG.edits.length ? bgToneLabel('pickEmpty') : '';
  else if (BG.lastMatch === null) el.textContent = '';
  else if (BG.lastMatch > 0) el.textContent = toneFmt('pickInfo', { n: BG.lastMatch });
  else el.textContent = toneLabel('pickNoMatch');
}
function updateBgToneUI() {
  if (!$('bgToneModeBar')) return;
  const imageTool = BG.tool === 'image';
  const pick = !imageTool && BG.mode === 'pick';
  $('bgToneModeBar').hidden = imageTool;
  $('bgToneHuePanel').hidden = imageTool || pick;
  $('bgTonePickPanel').hidden = imageTool || !pick;
  if ($('bgImagePanel')) $('bgImagePanel').hidden = !imageTool;
  if ($('bgToneTitle')) $('bgToneTitle').textContent = imageTool ? bgImageLabel('title') : bgToneLabel('title');
  if (imageTool) {
    const canvas = $('bgToneCanvas');
    if (canvas) canvas.classList.remove('tone-pick-cursor');
    if (BG.viewer && BG.viewer.flat) { BG.viewer.flat = false; BG.viewer.draw(); }
    updateBgImageUI();
    return;
  }
  $('bgToneModeHue').classList.toggle('on', !pick);
  $('bgToneModePick').classList.toggle('on', pick);
  $('bgToneModeHue').setAttribute('aria-pressed', String(!pick));
  $('bgToneModePick').setAttribute('aria-pressed', String(pick));
  $('bgToneHuePanel').hidden = pick;
  $('bgTonePickPanel').hidden = !pick;
  const canvas = $('bgToneCanvas');
  if (canvas) canvas.classList.toggle('tone-pick-cursor', pick && BG.pickArmed);
  if (BG.viewer) {
    const flat = pick && BG.pickArmed;
    if (BG.viewer.flat !== flat) { BG.viewer.flat = flat; BG.viewer.draw(); }
  }
  $('bgToneTargetColor').value = toneHex(BG.target).toLowerCase();
  $('bgToneTargetHex').textContent = toneHex(BG.target);
  $('bgToneTolerance').value = String(BG.tolerance);
  $('bgToneToleranceNum').value = String(BG.tolerance);
  $('bgTonePreserve').checked = BG.preserve;
  const neutral = !!BG.source && toneSaturation(BG.source.r, BG.source.g, BG.source.b) < 0.06;
  $('bgToneNeutralBox').hidden = !(pick && neutral);
  $('bgToneNeutralBand').classList.toggle('on', BG.neutralMode !== 'exact');
  $('bgToneNeutralExact').classList.toggle('on', BG.neutralMode === 'exact');
  $('bgToneNeutralBand').setAttribute('aria-pressed', String(BG.neutralMode !== 'exact'));
  $('bgToneNeutralExact').setAttribute('aria-pressed', String(BG.neutralMode === 'exact'));
  $('bgToneNeutralHint').textContent = toneLabel(BG.neutralMode === 'exact' ? 'neutralExactHint' : 'neutralBandHint');
  $('bgToneToleranceBox').hidden = !!(pick && neutral && BG.neutralMode === 'exact');
  $('bgToneToleranceUnit').textContent = neutral ? '%' : '°';
  $('bgToneToleranceLabel').textContent = toneLabel(neutral ? 'neutralRange' : 'tolerance');
  $('bgToneScaleMin').textContent = neutral ? '0%' : '0°';
  $('bgToneScaleMax').textContent = neutral ? '60%' : '60°';
  const armBtn = $('bgTonePickArm');
  armBtn.textContent = BG.pickArmed ? toneLabel('pickCancel') : (BG.source ? toneLabel('pickArmAgain') : toneLabel('pickArm'));
  armBtn.setAttribute('aria-pressed', String(BG.pickArmed));
  $('bgTonePickHint').textContent = BG.pickArmed ? toneLabel('pickArmed') : (BG.source ? toneLabel('pickIdle') : bgToneLabel('pickTargetNote'));
  const swatch = $('bgToneSourceSwatch');
  if (BG.source) {
    swatch.classList.remove('is-empty');
    swatch.style.background = toneHex(BG.source);
    $('bgToneSourceHex').textContent = toneHex(BG.source);
  } else {
    swatch.classList.add('is-empty');
    swatch.style.background = '';
    $('bgToneSourceHex').textContent = toneLabel('sourceEmpty');
  }
  updateBgTonePickInfo();
  renderBgToneEditList();
}
function setBgToneMode(mode) {
  BG.mode = mode === 'pick' ? 'pick' : 'hue';
  BG.pickArmed = BG.mode === 'pick' && !BG.source;
  BG.pickStart = null;
  if (BG.pickArmed) stopBgTonePlay();
  updateBgToneUI();
  scheduleBgTonePreview();
}
function setBgToneNeutralMode(mode) {
  BG.neutralMode = mode === 'exact' ? 'exact' : 'band';
  BG.lastMatch = null;
  updateBgToneUI();
  scheduleBgTonePreview();
}
function commitBgToneEdit() {
  const edit = bgTonePendingEdit();
  if (!edit) return false;
  BG.edits.push(edit);
  BG.source = null;
  BG.lastMatch = null;
  return true;
}
function armBgTonePick() {
  if (BG.mode !== 'pick') return;
  BG.pickStart = null;
  if (BG.pickArmed) {
    BG.pickArmed = false;
    updateBgToneUI();
    scheduleBgTonePreview();
    return;
  }
  if (BG.source) {
    commitBgToneEdit();
    BG.pickArmed = true;
    stopBgTonePlay();
    updateBgToneUI();
    scheduleBgTonePreview();
    return;
  }
  BG.pickArmed = true;
  stopBgTonePlay();
  updateBgToneUI();
}
function pickBgToneColor(clientX, clientY) {
  if (!BG.viewer) return;
  const px = BG.viewer.sampleColor(clientX, clientY);
  if (!px) { toast(toneLabel('pickBackground'), 'warn'); return; }
  const [r, g, b, a] = px;
  if (a < 8 || Math.max(Math.abs(r - 11), Math.abs(g - 14), Math.abs(b - 20)) <= 3) { toast(toneLabel('pickBackground'), 'warn'); return; }
  BG.source = { r, g, b };
  BG.pickArmed = false;
  BG.lastMatch = null;
  updateBgToneUI();
  scheduleBgTonePreview();
}
function setBgToneHue(index, deg, src) {
  const row = BG.rows[index]; if (!row) return;
  const val = Math.max(-180, Math.min(180, Math.round(deg || 0)));
  const affected = row.members.flatMap((m) => [m.name, ...(m.sharedWith || [])]);
  const affectedLower = new Set(affected.map((x) => x.toLowerCase()));
  for (const nm of affected) {
    const lower = nm.toLowerCase();
    if (val) BG.hues[lower] = val; else delete BG.hues[lower];
  }
  const host = $('bgToneList');
  if (host) {
    BG.rows.forEach((r, i) => {
      if (!r.members.some((m) => affectedLower.has(m.name.toLowerCase()))) return;
      const range = host.querySelector(`[data-bg-hue="${i}"]`);
      const num = host.querySelector(`[data-bg-hue-num="${i}"]`);
      if (range && !(src === 'range' && i === index)) range.value = String(val);
      if (num && !(src === 'num' && i === index)) num.value = String(val);
    });
  }
  scheduleBgTonePreview();
}
function bgToneFrames() { return BG.viewer?.frames || 0; }
function updateBgToneFrameUI() {
  const frames = bgToneFrames();
  const slider = $('bgToneFrame'), no = $('bgToneFrameNo'), btn = $('bgTonePlay'), bar = $('bgTonePlaybar');
  if (bar) bar.hidden = !frames;
  if (slider) { slider.disabled = frames <= 1; slider.max = String(Math.max(0, frames - 1)); slider.value = String(frames ? BG.frame % frames : 0); }
  if (no) no.textContent = frames ? `${frames ? BG.frame % frames : 0} / ${frames}` : '';
  if (btn) { btn.disabled = frames <= 1; btn.textContent = BG.playing ? bgToneLabel('pause') : bgToneLabel('play'); }
}
function stopBgTonePlay() {
  BG.playing = false;
  if (BG.pRaf) cancelAnimationFrame(BG.pRaf);
  BG.pRaf = 0;
  updateBgToneFrameUI();
}
function setBgToneFrame(f) {
  const frames = bgToneFrames(); if (!frames) return;
  BG.frame = ((f % frames) + frames) % frames;
  BG.viewer?.setFrame(BG.frame);
  updateBgToneFrameUI();
}
function startBgTonePlay() {
  const frames = bgToneFrames();
  if (frames <= 1) { BG.playing = false; updateBgToneFrameUI(); return; }
  BG.playing = true; updateBgToneFrameUI();
  let last = performance.now(), acc = 0;
  const step = (now) => {
    if (!BG.playing) return;
    acc += now - last; last = now;
    if (acc >= 33) { const n = Math.floor(acc / 33.3); acc -= n * 33.3; BG.frame = (BG.frame + n) % frames; BG.viewer?.setFrame(BG.frame); updateBgToneFrameUI(); }
    BG.pRaf = requestAnimationFrame(step);
  };
  BG.pRaf = requestAnimationFrame(step);
}
function renderBgTonePreview(initial = false) {
  if (!BG.open || !BG.viewer || !BG.scene) return;
  let bytes, matched = null;
  try {
    const ops = BG.tool === 'color' && BG.mode === 'pick' ? bgTonePickOperations() : BG.edits.map(toneEditCopy).filter(Boolean);
    const res = bgToneByteResult(BG.original, BG.info, BG.hues, ops, bgToneEditTargets(), BG.images);
    bytes = res.bytes; matched = res.matched;
  } catch (e) { toast(String(e.message || e), 'warn'); return; }
  BG.lastMatch = matched;
  updateBgTonePickInfo();
  let loaded;
  try { loaded = loadModel(bytes, BG.anim); }
  catch { loaded = loadModel(BG.original, null); }
  const cam = initial ? null : { ...BG.viewer.cam };
  if (BG.pRaf) { cancelAnimationFrame(BG.pRaf); BG.pRaf = 0; }
  BG.viewer.pause();
  BG.viewer.show(loaded, 'scene');
  BG.viewer.flat = BG.tool === 'color' && BG.mode === 'pick' && BG.pickArmed;
  BG.viewer.cam = cam || (BG.tool === 'image' ? { yaw: 0, pitch: 0.32, zoom: 1.05 } : { yaw: 0, pitch: 0.35, zoom: 2.6 });
  const frames = bgToneFrames();
  if (initial) { BG.frame = 0; BG.playing = frames > 1 && !!BG.anim; }
  else BG.frame = frames ? BG.frame % frames : 0;
  BG.viewer.setFrame(BG.frame);
  updateBgToneFrameUI();
  if (BG.playing) startBgTonePlay();
}
function scheduleBgTonePreview() {
  if (BG.raf) clearTimeout(BG.raf);
  BG.raf = setTimeout(() => { BG.raf = 0; renderBgTonePreview(); }, 0);
}
function bgImageSelectedItem() {
  return (BG.imageItems || []).find((it) => it.lower === BG.imageSel) || BG.imageItems?.[0] || null;
}
async function drawBgImageToTarget(bytes, mime, width, height, mode) {
  const blob = new Blob([bytes], { type: mime || 'image/png' });
  const bmp = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    const sw0 = bmp.width, sh0 = bmp.height;
    if (mode === 'crop' && sw0 > 0 && sh0 > 0) {
      const targetRatio = width / height, srcRatio = sw0 / sh0;
      let sx = 0, sy = 0, sw = sw0, sh = sh0;
      if (srcRatio > targetRatio) { sw = sh0 * targetRatio; sx = (sw0 - sw) / 2; }
      else if (srcRatio < targetRatio) { sh = sw0 / targetRatio; sy = (sh0 - sh) / 2; }
      sx = Math.max(0, Math.round(sx)); sy = Math.max(0, Math.round(sy));
      sw = Math.max(1, Math.min(sw0 - sx, Math.round(sw))); sh = Math.max(1, Math.min(sh0 - sy, Math.round(sh)));
      ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, width, height);
    } else {
      ctx.drawImage(bmp, 0, 0, sw0, sh0, 0, 0, width, height);
    }
    const data = ctx.getImageData(0, 0, width, height);
    return { rgba: data.data, srcWidth: sw0, srcHeight: sh0 };
  } finally { bmp.close?.(); }
}
async function buildBgImageRecord(item, bytes, mime, fileName, mode) {
  const pngInfo = inspectPngPalette(bytes);
  const drawn = await drawBgImageToTarget(bytes, mime, item.info.width, item.info.height, mode);
  const indexed = indexRgbaForBg(drawn.rgba, item.info.width, item.info.height, item.info.replaceCapacity, {
    palette: pngInfo.indexed && pngInfo.palette.length ? pngInfo.palette : null,
    color0Transparent: !!item.info.color0Transparent,
  });
  return {
    fileName, mime, sourceBytes: bytes, srcWidth: drawn.srcWidth, srcHeight: drawn.srcHeight, mode,
    pngInfo: { indexed: pngInfo.indexed, bitDepth: pngInfo.bitDepth, indexCapacity: pngInfo.indexCapacity, paletteCount: pngInfo.paletteCount },
    indexed,
  };
}
function renderBgImageList() {
  const host = $('bgImageList');
  if (!host) return;
  host.innerHTML = (BG.imageItems || []).map((it) => {
    const rec = BG.images[it.lower];
    const meta = `${it.info.width}×${it.info.height} · ${bgImageFmt('colorUnit', { n: it.info.replaceCapacity })}`;
    return `<button type="button" class="bg-image-row${it.lower === BG.imageSel ? ' on' : ''}" data-bg-image-item="${esc(it.lower)}" aria-pressed="${it.lower === BG.imageSel}">
      <span class="bg-image-row-name">${esc(L(it.item.l))}</span>
      <span class="bg-image-row-meta">${esc(meta)}</span>
      ${rec ? `<span class="pill tone">${esc(bgImageLabel('applied'))}</span>` : ''}
    </button>`;
  }).join('');
}
function bgImagePresetsFor(item) {
  return item ? (BG_IMAGE_PRESETS[item.lower] || []) : [];
}
function renderBgImagePresets(item) {
  const box = $('bgImagePresets');
  const host = $('bgImagePresetList');
  if (!box || !host) return;
  const presets = bgImagePresetsFor(item);
  box.hidden = !presets.length;
  if (!presets.length) { host.innerHTML = ''; return; }
  if ($('bgImagePresetsLabel')) $('bgImagePresetsLabel').textContent = bgImageLabel('presetsTitle');
  const rec = item ? BG.images[item.lower] : null;
  host.innerHTML = presets.map((p) => `<button type="button" class="bg-image-preset${rec?.presetId === p.id ? ' on' : ''}" data-bg-image-preset="${esc(p.id)}" aria-pressed="${rec?.presetId === p.id}" title="${esc(L(p.name))}">
    <img src="${esc(p.url)}" alt="" loading="lazy">
    <span>${esc(L(p.name))}</span>
  </button>`).join('');
}
async function applyBgImagePreset(presetId) {
  const item = bgImageSelectedItem();
  const preset = bgImagePresetsFor(item).find((p) => p.id === presetId);
  if (!item || !preset) return;
  BG.imageError = '';
  try {
    const r = await fetch(preset.url, { cache: 'force-cache' });
    if (!r.ok) throw new Error('preset missing');
    const bytes = new Uint8Array(await r.arrayBuffer());
    const pngInfo = inspectPngPalette(bytes);
    const chk = checkBgImportCapacity(pngInfo, item.info.replaceCapacity);
    if (!chk.ok) {
      BG.imageError = bgImageFmt('errorHigh', { n: chk.imported, max: chk.max });
      updateBgImageUI();
      toast(BG.imageError, 'warn');
      return;
    }
    const rec = await buildBgImageRecord(item, bytes, 'image/png', L(preset.name), BG.imageMode);
    rec.presetId = preset.id;
    BG.images[item.lower] = rec;
    updateBgImageUI(); renderBgImageList(); scheduleBgTonePreview();
  } catch (e) {
    BG.imageError = bgImageLabel('presetFail');
    updateBgImageUI();
    toast(BG.imageError, 'bad');
  }
}
function updateBgImageUI() {
  if (!$('bgImagePanel')) return;
  if ($('bgImageHint')) $('bgImageHint').textContent = bgImageFmt('hint', { n: BG.imageItems?.length || 0 });
  const item = bgImageSelectedItem();
  const detail = $('bgImageDetail');
  if (!item) { if (detail) detail.hidden = true; renderBgImagePresets(null); return; }
  if (detail) detail.hidden = false;
  if ($('bgImageCapNote')) $('bgImageCapNote').textContent = bgImageFmt('capacityNote', { n: item.info.replaceCapacity });
  renderBgImagePresets(item);
  const rec = BG.images[item.lower];
  if ($('bgImageSelName')) $('bgImageSelName').textContent = L(item.item.l);
  if ($('bgImageSelMeta')) $('bgImageSelMeta').textContent = rec ? bgImageLabel('replaced') : bgImageLabel('original');
  if ($('bgImageSize')) $('bgImageSize').textContent = `${item.info.width} × ${item.info.height}`;
  if ($('bgImageColors')) $('bgImageColors').textContent = bgImageFmt('colorUnit', { n: item.info.replaceCapacity });
  const mode = rec?.mode || BG.imageMode;
  const bStretch = $('bgImageModeStretch'), bCrop = $('bgImageModeCrop');
  if (bStretch) { bStretch.classList.toggle('on', mode !== 'crop'); bStretch.setAttribute('aria-pressed', String(mode !== 'crop')); }
  if (bCrop) { bCrop.classList.toggle('on', mode === 'crop'); bCrop.setAttribute('aria-pressed', String(mode === 'crop')); }
  if ($('bgImageImport')) $('bgImageImport').textContent = rec ? bgImageLabel('replaceBtn') : bgImageLabel('importBtn');
  if ($('bgImageRestore')) $('bgImageRestore').hidden = !rec;
  const infoEl = $('bgImageInfo');
  if (infoEl) {
    if (rec?.indexed) {
      const kind = rec.pngInfo?.indexed ? bgImageFmt('indexedInfo', { n: rec.pngInfo.indexCapacity }) : bgImageFmt('autoInfo', { n: rec.indexed.colors });
      infoEl.textContent = bgImageFmt('fileInfo', { name: rec.fileName, w: rec.srcWidth, h: rec.srcHeight }) + ' · ' + kind;
    } else infoEl.textContent = '';
  }
  const err = $('bgImageError');
  if (err) { err.hidden = !BG.imageError; err.textContent = BG.imageError || ''; }
}
function selectBgImageTarget(lower) {
  if (!(BG.imageItems || []).some((it) => it.lower === lower)) return;
  BG.imageSel = lower;
  BG.imageError = '';
  const rec = BG.images[lower];
  if (rec?.mode) BG.imageMode = rec.mode;
  renderBgImageList();
  updateBgImageUI();
}
async function importBgImageFile(file) {
  const item = bgImageSelectedItem();
  if (!item || !file) return;
  BG.imageError = '';
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pngInfo = inspectPngPalette(bytes);
    const chk = checkBgImportCapacity(pngInfo, item.info.replaceCapacity);
    if (!chk.ok) {
      BG.imageError = bgImageFmt('errorHigh', { n: chk.imported, max: chk.max });
      updateBgImageUI();
      toast(BG.imageError, 'warn');
      return;
    }
    const rec = await buildBgImageRecord(item, bytes, file.type || 'image/png', file.name, BG.imageMode);
    BG.images[item.lower] = rec;
    updateBgImageUI(); renderBgImageList(); scheduleBgTonePreview();
  } catch (e) {
    BG.imageError = bgImageLabel('readFail');
    updateBgImageUI();
    toast(BG.imageError, 'bad');
  } finally {
    const input = $('bgImageFile'); if (input) input.value = '';
  }
}
async function setBgImageMode(mode) {
  const next = mode === 'crop' ? 'crop' : 'stretch';
  const item = bgImageSelectedItem();
  if (!item) return;
  const rec = BG.images[item.lower];
  if (rec?.sourceBytes) {
    try {
      const rebuilt = await buildBgImageRecord(item, rec.sourceBytes, rec.mime || 'image/png', rec.fileName, next);
      if (rec.presetId) rebuilt.presetId = rec.presetId;
      BG.images[item.lower] = rebuilt;
    } catch (e) { toast(bgImageLabel('readFail'), 'bad'); return; }
  }
  BG.imageMode = next;
  BG.imageError = '';
  updateBgImageUI(); renderBgImageList(); scheduleBgTonePreview();
}
function restoreBgImage() {
  const item = bgImageSelectedItem();
  if (!item || !BG.images[item.lower]) return;
  delete BG.images[item.lower];
  BG.imageError = '';
  updateBgImageUI(); renderBgImageList(); scheduleBgTonePreview();
}
async function openBgTone(sceneId, tool = 'color') {
  const scope = BG_TONE_SCOPE[sceneId];
  const imageScope = BG_IMAGE_SCOPE[sceneId];
  if (!scope && !imageScope) return;
  const s = sceneById(sceneId);
  if (!s) return;
  const saved = bgToneStates.get(sceneId);
  const original = saved?.original || await loadFile(s.model);
  let info;
  try { info = inspectBgTone(original); } catch (e) { toast(String(e.message || e), 'bad'); return; }
  const byLower = new Map(info.textures.map((t) => [t.name.toLowerCase(), t]));
  const imageItems = (imageScope?.items || []).map((it) => {
    const t = byLower.get(it.t.toLowerCase());
    return t && t.replaceable ? { lower: t.name.toLowerCase(), item: it, info: t } : null;
  }).filter(Boolean);
  const rows = [];
  const groupRows = new Map();
  for (const s of scope?.textures || []) {
    const t = byLower.get(s.t.toLowerCase());
    if (!t) continue;
    const member = { ...t, display: s.n || t.name };
    if (s.g) {
      if (groupRows.has(s.g)) { groupRows.get(s.g).members.push(member); if (s.gn && !groupRows.get(s.g).label) groupRows.get(s.g).label = s.gn; continue; }
      const row = { members: [member], label: s.gn || '' };
      groupRows.set(s.g, row);
      rows.push(row);
    } else rows.push({ members: [member] });
  }
  if (tool === 'image' && !imageItems.length) { toast(bgToneLabel('unsupported'), 'warn'); return; }
  if (tool !== 'image' && !rows.length) { toast(bgToneLabel('unsupported'), 'warn'); return; }
  BG.open = true; BG.sceneId = sceneId; BG.scene = s; BG.original = original; BG.info = info; BG.rows = rows; BG.hues = {};
  BG.tool = tool === 'image' && imageItems.length ? 'image' : 'color';
  BG.imageItems = imageItems;
  BG.images = saved?.images ? { ...saved.images } : {};
  BG.imageMode = saved?.imageMode === 'crop' ? 'crop' : 'stretch';
  BG.imageError = '';
  BG.imageSel = imageItems.find((it) => BG.images[it.lower])?.lower || imageItems[0]?.lower || null;
  if (BG.imageSel && BG.images[BG.imageSel]?.mode) BG.imageMode = BG.images[BG.imageSel].mode;
  for (const row of rows) {
    for (const m of row.members) {
      const v = saved?.hues?.[m.name.toLowerCase()];
      if (v) { for (const mm of row.members) BG.hues[mm.name.toLowerCase()] = Math.round(v); break; }
    }
  }
  BG.mode = saved?.mode === 'pick' ? 'pick' : 'hue';
  BG.edits = Array.isArray(saved?.edits) ? saved.edits.map(toneEditCopy).filter(Boolean) : [];
  BG.source = null;
  BG.target = { r: 255, g: 102, b: 204 };
  BG.tolerance = 20;
  BG.preserve = true;
  BG.neutralMode = 'band';
  BG.pickTarget = (saved?.pickTarget === 'all' || saved?.pickTarget == null) ? 'all' : String(saved.pickTarget);
  BG.pickArmed = false;
  BG.pickStart = null;
  BG.lastMatch = null;
  let anim = null;
  try { if (s.anim) anim = await loadFile(s.anim); } catch { anim = null; }
  BG.anim = anim;
  BG.frame = 0; BG.playing = false;
  $('bgToneSub').textContent = L(s.name);
  $('bgToneModal').hidden = false;
  if (!BG.viewer) BG.viewer = new ModelViewer($('bgToneCanvas'), { background: [0.045, 0.055, 0.08, 1] });
  $('bgToneHint').textContent = '';
  applyBgToneLabels();
  renderBgToneList();
  renderBgTonePickScope();
  renderBgImageList();
  updateBgToneUI();
  renderBgTonePreview(true);
}
function resetBgToneValues() {
  if (BG.tool === 'image') {
    BG.images = {};
    BG.imageError = '';
    updateBgImageUI();
    renderBgImageList();
    scheduleBgTonePreview();
    return;
  }
  BG.hues = {};
  BG.edits = [];
  BG.source = null;
  BG.target = { r: 255, g: 102, b: 204 };
  BG.tolerance = 20;
  BG.preserve = true;
  BG.neutralMode = 'band';
  BG.pickTarget = 'all';
  BG.pickArmed = BG.mode === 'pick';
  BG.pickStart = null;
  BG.lastMatch = null;
  if (BG.pickArmed) stopBgTonePlay();
  renderBgToneList();
  renderBgTonePickScope();
  updateBgToneUI();
  renderBgTonePreview();
}
function closeBgTone() {
  if (BG.raf) { clearTimeout(BG.raf); BG.raf = 0; }
  stopBgTonePlay();
  if (BG.viewer) { BG.viewer.pause(); if (BG.viewer.flat) BG.viewer.flat = false; }
  const modal = $('bgToneModal');
  if (modal) modal.hidden = true;
  BG.open = false; BG.sceneId = null; BG.scene = null; BG.original = null; BG.info = null; BG.rows = []; BG.hues = {}; BG.anim = null; BG.frame = 0;
  BG.mode = 'hue'; BG.edits = []; BG.source = null; BG.pickArmed = false; BG.pickStart = null; BG.lastMatch = null; BG.pickTarget = 'all';
  BG.tool = 'color'; BG.images = {}; BG.imageItems = []; BG.imageSel = null; BG.imageMode = 'stretch'; BG.imageError = '';
}
async function applyBgTone() {
  if (!BG.open || !BG.scene) return;
  const sceneId = BG.sceneId, s = BG.scene;
  const hues = {};
  for (const row of BG.rows) {
    for (const m of row.members) {
      const deg = Math.round(Number(BG.hues[m.name.toLowerCase()] || 0));
      if (deg) hues[m.name.toLowerCase()] = deg;
    }
  }
  const ops = BG.tool === 'color' && BG.mode === 'pick' ? bgTonePickOperations() : BG.edits.map(toneEditCopy).filter(Boolean);
  const editTargets = bgToneEditTargets();
  const images = {};
  for (const [k, v] of Object.entries(BG.images || {})) if (v?.indexed) images[k] = v;
  try {
    if (!Object.keys(hues).length && !ops.length && !Object.keys(images).length) {
      S.files.set(s.model, BG.original);
      bgToneStates.delete(sceneId);
      toast(bgToneLabel('resetToast'), 'ok');
    } else {
      const res = bgToneByteResult(BG.original, BG.info, hues, ops, editTargets, images);
      if (ops.length && res.matched === 0) { toast(toneLabel('pickNoMatch'), 'warn'); return; }
      S.files.set(s.model, res.bytes);
      bgToneStates.set(sceneId, { hues, edits: ops, mode: BG.mode, pickTarget: BG.pickTarget, images, imageMode: BG.imageMode, original: BG.original });
      toast(BG.tool === 'image' ? bgImageFmt('appliedToast', { name: L(s.name) }) : bgToneFmt('appliedToast', { name: L(s.name) }), 'ok');
    }
    closeBgTone();
    renderPanel();
    await refreshChanges();
  } catch (e) { toast(String(e.message || e), 'bad'); }
}
function initBgToneTool() {
  if (!$('bgToneModal')) return;
  $('bgToneReset').onclick = resetBgToneValues;
  $('bgToneClose').onclick = closeBgTone;
  $('bgToneCancel').onclick = closeBgTone;
  $('bgToneApply').onclick = () => { void applyBgTone(); };
  $('bgToneModal').onclick = (e) => { if (e.target === $('bgToneModal')) closeBgTone(); };
  $('bgTonePlay').onclick = () => { if (BG.playing) stopBgTonePlay(); else startBgTonePlay(); };
  $('bgToneFrame').oninput = () => { const f = +$('bgToneFrame').value; stopBgTonePlay(); setBgToneFrame(f); };
  $('bgToneModeHue').onclick = () => setBgToneMode('hue');
  $('bgToneModePick').onclick = () => setBgToneMode('pick');
  $('bgToneNeutralBand').onclick = () => setBgToneNeutralMode('band');
  $('bgToneNeutralExact').onclick = () => setBgToneNeutralMode('exact');
  $('bgTonePickArm').onclick = armBgTonePick;
  $('bgToneTargetColor').oninput = () => {
    const c = toneRgbFromHex($('bgToneTargetColor').value);
    if (!c) return;
    BG.target = c; BG.lastMatch = null;
    $('bgToneTargetHex').textContent = toneHex(c);
    updateBgTonePickInfo();
    scheduleBgTonePreview();
  };
  const setTol = (v) => {
    BG.tolerance = Math.max(0, Math.min(60, Math.round(Number(v) || 0)));
    BG.lastMatch = null;
    $('bgToneTolerance').value = String(BG.tolerance);
    $('bgToneToleranceNum').value = String(BG.tolerance);
    scheduleBgTonePreview();
  };
  $('bgToneTolerance').oninput = () => setTol(Number($('bgToneTolerance').value));
  $('bgToneToleranceNum').oninput = () => {
    const s = String($('bgToneToleranceNum').value).trim().replace(/[°%]/g, '');
    if (/^\d{1,3}$/.test(s)) setTol(Number(s));
  };
  $('bgToneToleranceNum').onchange = () => { const s = String($('bgToneToleranceNum').value).trim().replace(/[°%]/g, ''); setTol(/^\d{1,3}$/.test(s) ? Number(s) : BG.tolerance); };
  $('bgToneToleranceNum').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('bgToneToleranceNum').blur(); } };
  $('bgTonePreserve').onchange = () => { BG.preserve = $('bgTonePreserve').checked; BG.lastMatch = null; updateBgTonePickInfo(); scheduleBgTonePreview(); };
  $('bgTonePickScope').onchange = () => { BG.pickTarget = $('bgTonePickScope').value; BG.lastMatch = null; updateBgTonePickInfo(); scheduleBgTonePreview(); };
  if ($('bgImageList')) $('bgImageList').onclick = (e) => {
    const btn = e.target.closest?.('[data-bg-image-item]');
    if (btn) selectBgImageTarget(btn.dataset.bgImageItem);
  };
  if ($('bgImagePresetList')) $('bgImagePresetList').onclick = (e) => {
    const btn = e.target.closest?.('[data-bg-image-preset]');
    if (btn) void applyBgImagePreset(btn.dataset.bgImagePreset);
  };
  if ($('bgImageImport')) $('bgImageImport').onclick = () => { BG.imageError = ''; updateBgImageUI(); $('bgImageFile').value = ''; $('bgImageFile').click(); };
  if ($('bgImageFile')) $('bgImageFile').onchange = () => { const f = $('bgImageFile').files?.[0]; if (f) void importBgImageFile(f); };
  if ($('bgImageModeStretch')) $('bgImageModeStretch').onclick = () => { void setBgImageMode('stretch'); };
  if ($('bgImageModeCrop')) $('bgImageModeCrop').onclick = () => { void setBgImageMode('crop'); };
  if ($('bgImageRestore')) $('bgImageRestore').onclick = restoreBgImage;
  const stage = $('bgToneCanvas');
  stage.addEventListener('pointerdown', (e) => {
    if (!BG.open || BG.mode !== 'pick' || !BG.pickArmed) return;
    e.preventDefault(); e.stopPropagation();
    BG.pickStart = { x: e.clientX, y: e.clientY };
  }, true);
  stage.addEventListener('pointerup', (e) => {
    if (!BG.pickStart) return;
    const start = BG.pickStart;
    BG.pickStart = null;
    e.preventDefault(); e.stopPropagation();
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 4) pickBgToneColor(e.clientX, e.clientY);
  }, true);
  stage.addEventListener('pointercancel', () => { BG.pickStart = null; }, true);
  updateBgToneFrameUI();
  updateBgToneUI();
}
/** Your own picture-based background for a battle slot, if the panel already built one.
 *  The catalog previews read the library asset, so without this they ignore your work. */
function customBgtFor(m) {
  const bp = S.lib?.battle?.path;
  if (!bp || m == null) return null;
  return (S.picks.custom || []).find((c) => c.bgt && c.writes?.some((w) => w.path === bp && w.member === m)) || null;
}
function customBgtWrite(m) {
  const c = customBgtFor(m);
  if (!c) return null;
  const bp = S.lib.battle.path;
  return c.writes.find((w) => w.path === bp && w.member === m) || c.writes[0];
}
async function previewScene(id, slotModel = null, mode = null) {
  const s = sceneById(id);
  const want = mode || sceneModeOf(s);
  // static means the animation is genuinely dropped, so the viewer shows the bare model
  const m = slotModel ?? [...S.selSlots][0] ?? s.native?.[0] ?? 34;
  const own = customBgtWrite(m);
  let model, anim = null, original = null;
  if (own) {
    model = own.data;
    try { original = { model: await loadFile(s.model), anim: null, label: L(s.name) }; } catch { original = null; }
  } else {
    model = await loadFile(s.model);
    if (s.anim && want !== 'model') anim = await loadFile(s.anim);
    if (S.rom) { const slot = S.lib.battle.slots.find((x) => x.model === m); original = { model: romMember(S.lib.battle.path, m), anim: slot ? romMember(S.lib.battle.path, slot.anim) : null, label: slotName(m) }; }
  }
  openViewer({ title: own ? `${L(s.name)} · ${t('bgtName')}` : L(s.name), titleFn: () => own ? `${L(s.name)} · ${t('bgtName')}` : L(s.name), model, anim, kind: 'scene', original, fileBase: id });
}
function previewSlot(m) {
  const own = customBgtWrite(m);
  if (own) {
    const slot = S.lib.battle.slots.find((x) => x.model === m);
    const original = S.rom ? { model: romMember(S.lib.battle.path, m), anim: slot ? romMember(S.lib.battle.path, slot.anim) : null, label: slotName(m) } : null;
    openViewer({ title: `${slotName(m)} · ${t('bgtName')}`, titleFn: () => `${slotName(m)} · ${t('bgtName')}`, model: own.data, anim: null, kind: 'scene', original, fileBase: `custom-bgt-${m}` });
    return;
  }
  const a = S.picks.battle[m];
  if (a) previewScene(a.scene, m, a.mode); else previewRomSlot(m);
}
function previewRomSlot(m) {
  if (!S.rom) { toast(t('needRom'), 'warn'); return; }
  const slot = S.lib.battle.slots.find((x) => x.model === m);
  previewRomMember(() => slotName(m), S.lib.battle.path, m, slot?.anim, 'scene');
}
function previewRomMember(title, path, m, a, kind) {
  if (!S.rom) { toast(t('needRom'), 'warn'); return; }
  const model = romMember(path, m);
  if (!model || rom.magic(model) !== 'BMD0') { toast(`${path} #${m}: ${t('notModel')}`, 'warn'); return; }
  const anim = a != null ? romMember(path, a) : null;
  const titleText = () => typeof title === 'function' ? title() : title;
  openViewer({ title: `${t('inRom')}: ${titleText()}`, titleFn: () => `${t('inRom')}: ${titleText()}`, model, anim: anim && rom.magic(anim) === 'BCA0' ? anim : null, kind, original: null, fileBase: `${path.replace(/\//g, '')}_${m}` });
}

// ---------------------------------------------------------------- viewer modal
const V = { viewers: [], loaded: null, orig: null, mode: 'free', playing: false, raf: 0, frame: 0, opts: null, refLoaded: null, refMode: 'off', refAlpha: 0.65 };
function openViewer(opts) {
  V.opts = opts;
  try { V.loaded = loadModel(opts.model, opts.anim); } catch (e) { toast(`${t('notModel')} ${e.message || ''}`, 'bad'); return; }
  V.orig = null;
  if (opts.original?.model && rom.magic(opts.original.model) === 'BMD0') {
    try { V.orig = loadModel(opts.original.model, opts.original.anim && rom.magic(opts.original.anim) === 'BCA0' ? opts.original.anim : null); } catch { V.orig = null; }
  }
  V.refLoaded = null; V.refMode = opts.reference?.mode || 'off';
  if (opts.reference?.model) {
    try { V.refLoaded = loadModel(opts.reference.model, null); } catch (e) { console.warn('reference layer unavailable', e); V.refLoaded = null; V.refMode = 'off'; }
  }
  V.mode = opts.compareFromSet && V.orig ? 'compare' : 'free'; V.frame = 0;
  $('viewerTitle').textContent = viewerTitleText();
  $('viewerModal').hidden = false;
  layoutViewer();
}
function viewerTitleText() {
  const o = V.opts;
  return o && typeof o.titleFn === 'function' ? o.titleFn() : (o?.title || '');
}
function refreshViewerLabels() {
  if (!V.opts || $('viewerModal').hidden) return;
  $('viewerTitle').textContent = viewerTitleText();
  for (const b of $('viewMode').querySelectorAll('button')) b.textContent = t(b.dataset.m === 'free' ? 'freeView' : 'fourViews');
  $('vCompare').textContent = t('compare');
  $('vAttach').textContent = t('attachAnim');
  $('vExport').textContent = t('exportModel');
  $('vPlay').textContent = t(V.playing ? 'pause' : 'play');
  $('vClose').setAttribute('aria-label', t('close'));
  $('vRefLabel').textContent = t('refLayer');
  renderRefBar();
  const caps = $('viewerStage').querySelectorAll('.vcell .cap');
  if (V.mode === 'four') {
    const labels = t('views');
    caps.forEach((el, i) => { if (labels[i]) el.textContent = labels[i]; });
  } else if (V.mode === 'compare') {
    const oldLabel = V.opts.original?.label || '';
    const first = V.opts.compareFromSet ? oldLabel : `${t('inRom')}${oldLabel ? ': ' + oldLabel : ''}`;
    const second = V.opts.compareFromSet ? viewerTitleText() : t('replacement');
    if (caps[0]) caps[0].textContent = first;
    if (caps[1]) caps[1].textContent = second;
  }
}
function closeViewer() {
  stopPlay();
  V.viewers.forEach((v) => v.destroy()); V.viewers = [];
  V.opts = null; V.loaded = null; V.orig = null; V.refLoaded = null; V.refMode = 'off';
  $('viewerStage').innerHTML = '';
  $('viewerModal').hidden = true;
}
function layoutViewer() {
  stopPlay();
  V.viewers.forEach((v) => v.destroy()); V.viewers = [];
  const stage = $('viewerStage');
  const kind = V.opts.kind;
  const empty = V.opts.empty || (V.opts.platform && !V.loaded.model.polygons.some(p => p.triangles));
  let cells;
  if (V.mode === 'four') {
    const cams = kind === 'scene'
      ? [{ yaw: 0, pitch: 0.2, zoom: 5 }, { yaw: Math.PI / 2, pitch: 0.2, zoom: 2.5 }, { yaw: 0, pitch: 1.45, zoom: 1.6 }, { yaw: 0.6, pitch: 0.35, zoom: 1.6 }]
      : [{ yaw: 0, pitch: 0, zoom: 1 }, { yaw: Math.PI / 2, pitch: 0, zoom: 1 }, { yaw: 0, pitch: 1.5, zoom: 1 }, { yaw: 0.6, pitch: 0.3, zoom: 1 }];
    cells = t('views').map((label, i) => ({ label, loaded: V.loaded, ref: V.refLoaded, cam: cams[i], empty }));
  } else if (V.mode === 'compare') {
    cells = [{ label: V.opts.compareFromSet ? V.opts.original.label : `${t('inRom')}${V.opts.original?.label ? ': ' + V.opts.original.label : ''}`, loaded: V.orig, empty: V.opts.original?.empty }, { label: V.opts.compareFromSet ? V.opts.title : t('replacement'), loaded: V.loaded, ref: V.refLoaded, empty }];
  } else cells = [{ label: '', loaded: V.loaded, ref: V.refLoaded, empty }];
  stage.className = 'viewer-stage ' + (cells.length === 4 ? 'four' : cells.length === 2 ? 'two' : 'one');
  stage.innerHTML = cells.map((c) => `<div class="vcell"><canvas></canvas>${c.label ? `<span class="cap">${esc(c.label)}</span>` : ''}${c.empty ? `<div class="nothing">${esc(t('bpIntentionalEmpty'))}</div>` : c.loaded ? '' : `<div class="nothing">${esc(t('noPreview'))}</div>`}</div>`).join('');
  const canvases = stage.querySelectorAll('canvas');
  cells.forEach((c, i) => {
    if (!c.loaded || c.empty) return;
    try {
      const v = new ModelViewer(canvases[i]);
      v.show(c.loaded, kind, { reference: c.ref, referenceMode: V.refMode, referenceAlpha: V.refAlpha });
      if (c.cam) { v.cam = { ...c.cam }; v.draw(); }
      V.viewers.push(v);
    } catch (e) { canvases[i].parentElement.insertAdjacentHTML('beforeend', `<div class="nothing">${esc(e.message)}</div>`); }
  });
  // toolbar
  const modes = [['free', t('freeView')], ['four', t('fourViews')]];
  $('viewMode').innerHTML = modes.map(([m, l]) => `<button data-m="${m}" class="${V.mode === m ? 'on' : ''}">${esc(l)}</button>`).join('');
  for (const b of $('viewMode').querySelectorAll('button')) b.onclick = () => { V.mode = b.dataset.m; layoutViewer(); };
  $('vCompare').hidden = !V.orig;
  $('vCompare').textContent = t('compare');
  $('vCompare').classList.toggle('on', V.mode === 'compare');
  $('vCompare').onclick = () => { V.mode = V.mode === 'compare' ? 'free' : 'compare'; layoutViewer(); };
  $('vAttach').hidden = !!V.opts.platform;
  $('vExport').hidden = !!V.opts.privateModel;
  $('vAttach').textContent = t('attachAnim');
  $('vAttach').onclick = async () => {
    const [f] = await platform.pickFiles({ accept: '.nsbca,.bca' });
    if (!f) return;
    const b = new Uint8Array(await f.arrayBuffer());
    if (rom.magic(b) !== 'BCA0') { toast(t('notAnim'), 'bad'); return; }
    V.opts.anim = b; V.loaded = loadModel(V.opts.model, b); layoutViewer();
  };
  $('vExport').textContent = t('exportModel');
  $('vExport').onclick = async () => {
    await saveBytes(`${V.opts.fileBase}.nsbmd`, V.opts.model, 'nsbmd');
    if (V.opts.anim) await saveBytes(`${V.opts.fileBase}.nsbca`, V.opts.anim, 'nsbca');
  };
  const frames = Math.max(0, ...V.viewers.map((v) => v.frames));
  $('vFrame').max = Math.max(0, frames - 1); $('vFrame').value = 0; $('vFrame').disabled = !frames;
  $('vPlay').disabled = !frames;
  $('vPlay').textContent = t('play');
  $('vFrameNo').textContent = frames ? `0 / ${frames}` : '';
  $('vFrame').oninput = () => { stopPlay(); setFrame(+$('vFrame').value); };
  $('vPlay').onclick = () => (V.playing ? stopPlay() : startPlay());
  renderRefBar();
  if (frames) startPlay();
}
function renderRefBar() {
  const bar = $('vRefBar');
  if (!bar) return;
  bar.hidden = !V.refLoaded;
  if (!V.refLoaded) { $('vRefMode').innerHTML = ''; return; }
  $('vRefLabel').textContent = t('refLayer');
  const modes = [['off', t('refOff')], ['frontback', t('refFrontBack')], ['side', t('refSide')]];
  $('vRefMode').innerHTML = modes.map(([m, l]) => `<button type="button" data-ref="${m}" class="${V.refMode === m ? 'on' : ''}" aria-pressed="${V.refMode === m}">${esc(l)}</button>`).join('');
  for (const b of $('vRefMode').querySelectorAll('button')) b.onclick = () => setRefMode(b.dataset.ref);
}
function setRefMode(mode) {
  V.refMode = mode === 'side' || mode === 'frontback' ? mode : 'off';
  V.viewers.forEach((v) => {
    v.setReferenceMode(V.refMode, V.mode === 'free');
    if (V.mode === 'free' && v.ref && V.refMode !== 'off') {
      v.cam.yaw = V.refMode === 'side' ? Math.PI / 2 : 0;
      v.cam.pitch = 0.22;
      v.cam.zoom = 0.9;
      v.draw();
    }
  });
  renderRefBar();
}
function setFrame(f) {
  V.frame = f;
  V.viewers.forEach((v) => v.setFrame(f));
  const frames = Math.max(0, ...V.viewers.map((v) => v.frames));
  $('vFrame').value = frames ? f % frames : 0;
  $('vFrameNo').textContent = frames ? `${f % frames} / ${frames}` : '';
}
function startPlay() {
  V.playing = true; $('vPlay').textContent = t('pause');
  let last = performance.now(), acc = 0;
  const step = (now) => {
    if (!V.playing) return;
    acc += now - last; last = now;
    if (acc >= 33) { const n = Math.floor(acc / 33.3); acc -= n * 33.3; setFrame(V.frame + n); }
    V.raf = requestAnimationFrame(step);
  };
  V.raf = requestAnimationFrame(step);
}
function stopPlay() { V.playing = false; cancelAnimationFrame(V.raf); if ($('vPlay')) $('vPlay').textContent = t('play'); }

// ---------------------------------------------------------------- changes list
function changeView(c) {
  const lib = S.lib;
  if (c.kind === 'platform' || c.cat === 'platforms') {
    const model = c.item || c.model;
    const state = c.item ? 'bpInherited' : c.custom || c.model ? 'bpOverride' : assignmentState({ kind: c.assignment });
    return { thumb: model?.empty ? null : model?.id, glyph: 'disc',
      title: c.custom ? L(c.custom.name) : model ? L(model.name) : t(state),
      sub: `${model || c.custom ? t(state) + ' · ' : ''}${memberRanges(c.members)} · ${nFiles(c.writes.length)}` };
  }
  if (c.kind === 'effect') return {glyph:'spark',title:appearanceLabel('wind'),sub:nFiles(c.expected.length)};
  if (c.kind === 'townmap') return { glyph: 'map', title: L(c.name), sub: `${c.sub ? c.sub + ' · ' : ''}${nFiles(c.writes.length)}` };
  if (c.kind === 'item') {
    const cat = lib.categories.find((x) => x.id === c.cat);
    return { thumb: c.item.id, glyph: cat.icon, title: L(c.item.name), sub: `${L(cat.name)} · ${nFiles(c.writes.length)}` };
  }
  if (c.kind === 'scene') return { thumb: c.scene.id, glyph: 'mountain', title: L(c.scene.name), sub: `${c.slots.map(slotName).join(', ')}${c.mode === 'model' ? ' · ' + t('sceneModelOnly') : ''}`, warn: c.slots.some((m) => lib.battle.slots.find((s) => s.model === m)?.warn) };
  if (c.kind === 'extras') return { glyph: 'spark', title: `${L(c.set.name)}: ${t('extras')}`, sub: `${nFiles(c.writes.length)}` };
  return { glyph: 'upload', title: c.custom.name, sub: c.custom.sub || `${nFiles(c.writes.length)}` };
}

function renderChanges() {
  const list = $('changeList');
  const ov = overlaps(S.changes);
  const byKey = new Map(S.changes.map((c) => [c.key, c]));
  if (S.planError) list.innerHTML = `<li class="empty warn">${esc(S.planError)}</li>`;
  else if (!S.changes.length) list.innerHTML = `<li class="empty">${esc(t('noChanges'))}</li>`;
  else list.innerHTML = S.changes.map((c) => {
    const v = changeView(c);
    const over = ov.get(c.key) ? [...ov.get(c.key)].map((k) => changeView(byKey.get(k)).title).join(', ') : '';
    return `<li class="chg" data-key="${esc(c.key)}">${v.thumb && (!S.lib.thumbs || S.lib.thumbs.includes(v.thumb)) ? `<img src="library/previews/${esc(v.thumb)}.jpg" alt="" data-glyph="${v.glyph}">` : `<span class="ph">${icon(v.glyph)}</span>`}
      <div style="min-width:0"><b>${esc(v.title)}</b><small>${esc(v.sub)}</small>${v.warn ? `<small class="warn">${esc(t('noAnimSlot'))}</small>` : ''}${over ? `<small class="warn">${esc(t('overrides'))} ${esc(over)}</small>` : ''}</div>
      <button class="icon-btn" title="${esc(t('remove'))}" aria-label="${esc(t('remove'))}">✕</button></li>`;
  }).join('');
  if (S.changes.some(c => catalogMetadata(c.item?.id || c.scene?.id || c.model?.id)?.source === 'community' && !S.certified?.has(c.item?.id || c.scene?.id || c.model?.id)))
    list.insertAdjacentHTML('beforeend', `<li class="empty warn">${esc(xt('communityWarning'))}</li>`);
  for (const li of list.querySelectorAll('.chg')) li.querySelector('button').onclick = () => removeChange(li.dataset.key);
  $('clearAll').hidden = !S.changes.length && !S.planError;
  // size meter
  const meter = $('meter');
  if (S.rom && S.changes.length) {
    const g = sizeGrowth(S.rom.bytes, S.rom.R, S.changes);
    meter.hidden = false;
    meter.classList.remove('warn');
    $('meterVal').textContent = mb(g);
  } else meter.hidden = true;
  const platformIssues = S.rom && !S.planError ? platformProblems(S.picks, S.lib, S.rom.platformProfile, S.stockPlatforms) : [];
  if (platformIssues.length) {
    const { code } = platformIssues[0];
    list.insertAdjacentHTML('beforeend', `<li class="empty warn">${esc(t(code))} · ${platformIssues.map(x => '#' + x.member).join(', ')}</li>`);
  }
  $('reviewExport').hidden = !S.rom || !(S.changes.length || S.planError);
  $('saveNds').disabled = $('saveBps').disabled = !(S.rom && S.rom.info.supported && !S.planError && S.changes.some(c => c.writes.length) && !platformIssues.length);
  renderTabs();
}

async function removeChange(key) {
  const c = S.changes.find((x) => x.key === key);
  if (!c) return;
  if (c.kind === 'effect') delete S.picks.effects;
  else if (c.kind === 'townmap') { S.town = S.town ? resetAllTownMap(S.town) : null; renderPanel(true); await refreshChanges(); return; }
  else if (c.kind === 'item') delete S.picks.items[c.cat];
  else if (c.kind === 'platform') for (const m of c.members) delete S.picks.platforms[m];
  else if (c.kind === 'scene') for (const m of c.slots) delete S.picks.battle[m];
  else if (c.kind === 'extras') S.picks.extras = S.picks.extras.filter((x) => x !== c.set.id);
  else S.picks.custom = S.picks.custom.filter((x) => 'custom:' + x.id !== key);
  renderPanel(true);
  await refreshChanges();
}

// ---------------------------------------------------------------- export
async function saveBytes(name, bytes, kind, validPickerName) {
  const r = await platform.save(name, bytes, validPickerName);
  if (!r) { toast(t('cancelled')); return null; }
  if (r.invalidName) { toast(ft('namePickerInvalid'), 'warn'); return null; }
  if (r.name) toast(`${t('saved')}: ${r.name}`);
  else toast(`${t('saved')} — ${t('inDownloads')}`);
  return r;
}
let loadouts;
let exportingBW = false;
let sendLocalHandoff;
function reportHandoff(format, result, assetsFor) {
  if (!result || (!result.name && !result.downloaded) || S.dev?.previewing?.()) return;
  try { recordExports(assetsFor()); } catch { /* local optional count must not affect export */ }
  return; // owner test: do not send production telemetry
  // Reporting never changes the result of a verified export.
  try { void sendLocalHandoff({ id: crypto.randomUUID(), format, channel: result.name ? 'file' : 'download', assets: assetsFor() }).catch(() => {}); }
  catch { /* Optional local statistics are unavailable. */ }
}
async function exportRom(asPatch) {
  if (exportingBW) return;
  if (regional && !regional.canBWExport()) { toast(t('needRom'), 'warn'); return; }
  if (S.planError || (S.rom && !S.rom.info.supported)) { toast(S.planError || t('unknownGame'), 'bad'); return; }
  if (!S.rom) { toast(t('needRom'), 'warn'); return; }
  if (!S.changes.length) { toast(t('needChanges'), 'warn'); return; }
  const jobRom = S.rom, jobChanges = S.changes, jobRevision = planRevision;
  const checkJob = () => { if (S.rom !== jobRom || S.changes !== jobChanges || planRevision !== jobRevision || !regional.canBWExport()) throw new DOMException(t('cancelled'), 'AbortError'); };
  const extension = asPatch ? 'bps' : 'nds';
  exportingBW = true;
  try {
    const named = await chooseExportName({ lang: getLang(), family: 'bw', source: jobRom.name, extension,
      suggestion: loadouts?.exportSuggestion('bw') });
    if (!named) return;
    checkJob();
    busy(t('building'));
    await tick();
    checkJob();
    const problems = platformProblems(S.picks, S.lib, S.rom.platformProfile, S.stockPlatforms);
    if (problems.length) throw new Error(t(problems[0].code));
    regional?.assertFly(S.changes);
    const writes = S.changes.flatMap((c) => c.writes);
    const { rom: out, report: builtReport } = rom.buildRom(jobRom.bytes, writes);
    // Archives that an earlier build parked inside a range the header declares are relocated;
    // say so, because the ROM on disk differs from the one loaded.
    const relocated = builtReport.filter((r) => r.movedFrom !== undefined).length;
    await regional?.verifyFlyExport(jobRom.bytes, out, jobChanges);
    if(jobChanges.some(c=>c.kind==='effect')){const parsed=rom.parseRom(out);verifyWind(jobChanges,(path,member)=>rom.readMember(out,parsed,path,member));}
    const save = async bytes => {
      const result = await saveBytes(named.name, bytes, extension, named.validPickerName);
      reportHandoff(extension, result, () => effectiveAssetIds(jobChanges, jobRom.bytes, jobRom.R));
      if (result && relocated) toast(ft('repairedRanges').replace('{count}', relocated));
      else if (result && out.length > jobRom.bytes.length) {
        toast(ft('expandedBW').replace('{size}', mb(out.length)));
      }
    };
    checkJob();
    busy(t('verifying')); await tick();
    checkJob();
    if (!asPatch) { busy(''); await save(out); return; }
    busy(t('makingPatch')); await tick();
    checkJob();
    const bps = rom.makeBps(jobRom.bytes, out, `Rom Patch Manager — ${jobChanges.map((c) => changeView(c).title).join(', ')}`);
    if (!rom.bytesEqual(rom.applyBps(bps, jobRom.bytes), out)) throw new Error(t('patchCheck'));
    busy('');
    await save(bps);
  } catch (e) {
    busy('');
    if (e.name === 'AbortError') { toast(t('cancelled')); return; }
    const message = e.code === 'NO_SAFE_SPACE' ? ft('allocNoSafe').replace('{path}', e.path) : e.message || e;
    toast(`${t('error')}: ${message}`, 'bad');
  } finally { exportingBW = false; }
}

// ---------------------------------------------------------------- your files (custom import)
async function readDropped(files) {
  const out = [];
  for (const f of files) {
    if (f.size > 64 * 1048576) continue;
    const bytes = new Uint8Array(await f.arrayBuffer());
    const m = rom.magic(bytes);
    if (!['BMD0', 'BCA0', 'BTX0', 'BTA0', 'BTP0', 'BMA0', 'BVA0', 'NARC'].includes(m)) continue;
    const item = { name: f.name, originalFile:f, rel: f.relPath || f.webkitRelativePath || f.name, bytes, magic: m, role: '' };
    if (m === 'BMD0') {
      const c = checkModel(bytes);
      item.errors = c.errors;
      if (c.fixedBytes) { item.bytes = c.fixedBytes; item.fixed = true; }
      item.fly = isFlyModel(bytes);
    }
    out.push(item);
  }
  return out;
}
function autoRoles(files, target) {
  const isIn = (f) => /(^|\/)(in|fly_in|回收)(\/|$)|(^|[^a-z])in[^a-z]/i.test(f.rel.replace(f.name, '')) || /fly_in|land|降落|aterriz/i.test(f.name);
  for (const f of files) {
    if (target === 'fly') f.role = f.magic === 'BMD0' ? (isIn(f) ? 'inModel' : 'outModel') : f.magic === 'BCA0' ? (isIn(f) ? 'inAnim' : 'outAnim') : '';
    else if (target === 'adv') f.role = 'data';
    else if (target === 'map') f.role = f.magic === 'BTX0' ? 'data' : '';
    else f.role = f.magic === 'BMD0' ? 'model' : f.magic === 'BCA0' && target === 'battle' ? 'anim' : '';
  }
  // only one file per role
  const seen = new Set();
  for (const f of files) { if (!f.role) continue; if (seen.has(f.role)) f.role = ''; else seen.add(f.role); }
}

function importWrites() {
  const I = S.imp, by = (r) => I.files.find((f) => f.role === r)?.bytes;
  const w = [];
  if (I.target === 'surf') { const m = by('model'); if (m) w.push({ path: 'a/0/7/5', member: 49, data: m }); }
  if (I.target === 'platforms') { const m = by('model'); if (m) for (let i = 0; i < 34; i++) w.push({ path: 'a/0/1/1', member: i, data: m }); }
  if (I.target === 'battle') {
    const m = by('model'), a = by('anim');
    const slots = I.slot === 'sel' ? [...S.selSlots] : I.slot === 'all' ? S.lib.battle.slots.map((s) => s.model) : [+I.slot];
    if (m) for (const sm of slots) { w.push({ path: 'a/0/1/1', member: sm, data: m }); const s = S.lib.battle.slots.find((x) => x.model === sm); if (a && s) w.push({ path: 'a/0/1/1', member: s.anim, data: a }); }
  }
  if (I.target === 'fly') {
    const om = by('outModel'), oa = by('outAnim'), ia = by('inAnim');
    const im = by('inModel') || om; // one Fly model is used for take-off and landing unless a landing model is given
    if (om) FLY_OUT_MODEL.forEach((m) => w.push({ path: 'a/1/1/5', member: m, data: om }));
    if (oa) FLY_OUT_ANIM.forEach((m) => w.push({ path: 'a/1/1/5', member: m, data: oa }));
    if (im) FLY_IN_MODEL.forEach((m) => w.push({ path: 'a/1/1/5', member: m, data: im }));
    if (ia) FLY_IN_ANIM.forEach((m) => w.push({ path: 'a/1/1/5', member: m, data: ia }));
  }
  if (I.target === 'adv') { const d = by('data'); if (d) w.push({ path: I.path.trim(), member: +I.member, data: d }); }
  if (I.target === 'map') { const d = by('data'); if (d) w.push({ path: MAP_PATH, member: +I.mapItem, data: d }); }
  return w;
}

function renderImport(head, body) {
  const I = S.imp;
  head.innerHTML = `<div><h2>${esc(t('importTitle'))}</h2><p>${esc(t('importHint'))}</p></div>`;
  const roleOpts = {
    surf: [['model', t('model')]], platforms: [['model', t('model')]],
    battle: [['model', t('model')], ['anim', t('anim')]],
    fly: [['outModel', `${t('flyOut')}: ${t('model')}`], ['outAnim', `${t('flyOut')}: ${t('anim')}`], ['inModel', `${t('flyIn')}: ${t('model')}`], ['inAnim', `${t('flyIn')}: ${t('anim')}`]],
    adv: [['data', t('member')]],
    map: [['data', t('mapFile')]],
  }[I.target];
  const intakeKind = { surf:'surf', platforms:'platform', battle:'battle' }[I.target];
  const imported = intakeKind && I.files.length === 1 && I.files[0].magic === 'BMD0' && !I.files[0].errors?.length ? I.files[0] : null;
  const writes = importWrites();
  const slotSel = I.target === 'battle' ? `<label class="field"><span>${esc(L(S.lib.categories.find((c) => c.id === 'battle').name))}</span><select id="impSlot">
      <option value="sel" ${I.slot === 'sel' ? 'selected' : ''}>${esc(t('selected'))} (${S.selSlots.size})</option>
      <option value="all" ${I.slot === 'all' ? 'selected' : ''}>${esc(t('selectAll'))} (25)</option>
      ${S.lib.battle.slots.map((s) => `<option value="${s.model}" ${String(I.slot) === String(s.model) ? 'selected' : ''}>${esc(L(s.name))} (1_${s.model}${s.anim ? ' + 1_' + s.anim : ''})</option>`).join('')}</select></label>` : '';
  const mapSel = I.target === 'map' ? `<label class="field"><span>${esc(t('mapArea'))} (${MAP_PATH})</span><select id="impMap">${mapOptions()}</select></label>` : '';
  const adv = I.target === 'adv' ? `<div class="row"><label class="field" style="flex:1"><span>${esc(t('archive'))}</span><input id="impPath" value="${esc(I.path)}"></label><label class="field" style="width:110px"><span>${esc(t('member'))}</span><input id="impMember" type="number" min="0" value="${esc(I.member)}"></label></div>` : '';
  body.innerHTML = `<div class="imp">
    <section class="panel">
      <label class="field"><span>${esc(t('target'))}</span><select id="impTarget">
        ${[['surf', t('tSurf')], ['battle', t('tBattle')], ['platforms', t('tPlatform')], ['fly', t('tFlyAll')], ['map', t('tMap')], ['adv', t('tAdvanced')]].map(([v, l]) => `<option value="${v}" ${I.target === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      ${slotSel}${mapSel}${adv}
      <div class="drop" id="impDrop" tabindex="0" role="button">${icon('upload', 'cart')}<b>${esc(I.target === 'map' ? t('dropMap') : t('dropFiles'))}</b><p>${I.target === 'map' ? '.BTX0 · .narc' : '.nsbmd · .nsbca'}</p><span class="secondary small">${esc(t('chooseFiles'))}</span></div>
      ${I.files.length ? `<ul class="filelist">${I.files.map((f, i) => `<li><div><div>${esc(f.name)}</div><div class="kind">${f.magic}${f.fixed ? ' · ' + esc(t('countsFixed')) : ''}</div>${(f.errors || []).map((e) => `<div class="err">${esc(e.code === 'emptyPart' ? t('emptyPart').replace('{part}', e.detail) : t('badModel') + ' ' + e.detail)}</div>`).join('')}</div>
        <select data-i="${i}"><option value="">—</option>${roleOpts.map(([v, l]) => `<option value="${v}" ${f.role === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></li>`).join('')}</ul>` : ''}
      <div class="row">
        <button class="ghost" id="impPreview" ${I.files.some((f) => f.magic === 'BMD0' && f.role) ? '' : 'disabled'}>${icon('eye')}${esc(t('preview'))}</button>
        <button class="primary" id="impAdd" ${writes.length && !I.files.some((f) => f.role && f.errors?.length) ? '' : 'disabled'}>${esc(t('addToChanges'))}</button>
        ${imported ? `<button class="ghost" id="impSubmit">${esc(xt('submitCommunity'))}</button>` : ''}
        ${writes.length ? `<span class="muted">${esc(nFiles(writes.length))}</span>` : ''}
      </div>
      ${I.target === 'battle' && I.slot === 'sel' && !S.selSlots.size ? `<p class="err">${esc(t('pickSlotsFirst'))}</p>` : ''}
    </section>
    <section class="panel">
      <h2>${esc(t('archiveImport'))}</h2><p class="muted" style="margin:0">${esc(t('archiveHint'))}</p>
      <div class="row"><button class="secondary" id="arcPick">${esc(t('chooseArchive'))}</button></div>
      ${archiveHtml()}
    </section>
    <details class="panel"><summary>${esc(xt('assetContribution'))}</summary>
      <p class="muted small">${esc(xt('assetContributionHint'))}</p>
      <form class="contribution-form" id="creatorSubmission">
        <label>${esc(xt('creator'))} <input name="creator" required maxlength="100"></label>
        <label>${esc(xt('submissionTitle'))} <input name="title" required maxlength="100"></label>
        <label>${esc(xt('submissionDescription'))} <input name="description" maxlength="400"></label>
        <label>${esc(t('target'))} <select name="kind">${creatorKinds.map(kind =>
          `<option value="${kind}">${esc(xt('creatorKind-' + kind))}</option>`).join('')}</select></label>
        <label>${esc(xt('surfModel'))} <input name="model" type="file" accept=".nsbmd" required></label>
        <label>${esc(xt('testing'))} <select name="testing"><option value="unreported">${esc(xt('unreported'))}</option>
          <option value="author-reported">${esc(xt('authorReported'))}</option></select></label>
        <label><input type="checkbox" name="permission" required> ${esc(xt('assetPermission'))}</label>
        <div class="row">${communityButtons()}</div><p class="fine">${esc(xt('publicIssue'))}</p>
        <p role="status"></p>
      </form></details></div>`;
  if (imported) $('impSubmit').onclick = () => {
    const form = $('creatorSubmission');
    form.closest('details').open = true;
    form.elements.title.value = imported.name.replace(/\.[^.]+$/, '').slice(0,100);
    form.elements.kind.value = intakeKind;
    const files = new DataTransfer();
    files.items.add(new File([imported.originalFile || imported.bytes], 'creator-model.nsbmd'));
    form.elements.model.files = files.files;
    form.elements.creator.focus();
  };
  $('creatorSubmission').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    const status = form.querySelector('[role=status]');
    try {
      const packet = await makeCreatorSubmission({ creator: data.get('creator').trim(), title: data.get('title').trim(),
        description: data.get('description').trim(), kind: data.get('kind'), testing: data.get('testing'), permission: data.get('permission') === 'on' }, data.get('model'));
      const model = S.rom && new Uint8Array(await data.get('model').arrayBuffer());
      const archive = packet.kind === 'surf' ? 'a/0/7/5' : 'a/0/1/1';
      const original = model && rom.parseNarc(rom.readFile(S.rom.bytes, S.rom.R, archive));
      if (original?.members.some(bytes => rom.bytesEqual(bytes, model)))
        throw new Error(xt('matchesLoadedRom'));
      await prepareCommunityHandoff(form, packet, `rpm-${packet.kind}-submission.json`, event.submitter?.value);
    } catch (error) { status.textContent = error.message; }
  };
  $('impTarget').onchange = async (e) => { I.target = e.target.value; if (I.target === 'map') await loadMapNames(); autoRoles(I.files, I.target); renderPanel(); };
  if ($('impSlot')) $('impSlot').onchange = (e) => { I.slot = e.target.value; renderPanel(); };
  if ($('impMap')) $('impMap').onchange = (e) => { I.mapItem = +e.target.value; renderPanel(); };
  if ($('impPath')) { $('impPath').onchange = (e) => { I.path = e.target.value; renderPanel(); }; $('impMember').onchange = (e) => { I.member = e.target.value; renderPanel(); }; }
  const d = $('impDrop');
  const take = async (files) => {
    const got = await readDropped(files); if (!got.length) { toast(t('notModel'), 'warn'); return; }
    // a whole archive (e.g. a map pack .narc) goes to the archive importer
    const narc = got.find((f) => f.magic === 'NARC');
    if (narc && !got.some((f) => f.magic !== 'NARC')) { loadArchiveBytes(narc.name, narc.bytes); return; }
    I.files = got.filter((f) => f.magic !== 'NARC');
    // single map area: item number from the file name (…_4_62_VillageBridge.BTX0 → 62)
    const btx = I.files.find((f) => f.magic === 'BTX0');
    if (btx && !I.files.some((f) => f.magic === 'BMD0')) {
      I.target = 'map';
      const n = (btx.name.match(/(?:^|[_\- ])4_(\d{1,3})(?=[_.\- ]|$)/) || btx.name.match(/(\d{1,3})(?=\.btx0?$)/i) || btx.name.match(/_(\d{1,3})(?=[_.])/));
      if (n && +n[1] < 282) I.mapItem = +n[1];
      await loadMapNames();
    }
    // Fly files are easy to drop into the wrong target: switch automatically when a model uses the Fly skeleton
    if (I.target !== 'fly' && I.files.some((f) => f.fly)) { I.target = 'fly'; toast(t('flyDetected'), 'ok'); }
    autoRoles(I.files, I.target); renderPanel();
  };
  d.onclick = async () => take(await platform.pickFiles({ accept: '.nsbmd,.nsbca,.nsbtx,.bmd,.bca,.btx0,.btx,.narc', multiple: true }));
  dropTarget(d, take);
  for (const s of body.querySelectorAll('.filelist select')) s.onchange = () => { I.files[+s.dataset.i].role = s.value; renderPanel(); };
  $('impPreview').onclick = () => {
    const model = I.files.find((f) => f.magic === 'BMD0' && /model|Model|data/.test(f.role))?.bytes;
    const anim = I.files.find((f) => f.magic === 'BCA0' && /anim|Anim/.test(f.role))?.bytes || null;
    if (!model) { toast(t('needModel'), 'warn'); return; }
    let original = null;
    const tgt = writes.find((w) => w.data === model);
    if (S.rom && tgt) original = { model: romMember(tgt.path, tgt.member), anim: null };
    openViewer({ title: t('importedName'), titleFn: () => t('importedName'), model, anim, kind: I.target === 'battle' ? 'scene' : 'object', original, fileBase: 'imported' });
  };
  $('impAdd').onclick = async () => {
    if (needsRom()) return;
    const w = importWrites();
    if (!w.length) return;
    const target = { surf: t('tSurf'), battle: t('tBattle'), platforms: t('tPlatform'), fly: t('tFlyAll'), map: `${MAP_PATH} #${I.mapItem} ${mapName(I.mapItem)}`, adv: `${I.path} #${I.member}` }[I.target];
    const name = `${I.files.find((f) => f.role)?.name || t('importedName')}`;
    S.picks.custom.push({ id: Date.now().toString(36), name, sub: `${target} · ${nFiles(w.length)}`, writes: w });
    I.files = [];
    renderPanel(); await refreshChanges();
  };
  $('arcPick').onclick = async () => { const [f] = await platform.pickFiles({ accept: '*' }); if (f) loadArchive(f); };
  wireArchive();
}

// ---- map textures (A014 = a/0/1/4, 282 areas; names from MaToRiuKo's romtool)
const MAP_PATH = 'a/0/1/4';
async function loadMapNames() {
  if (S.mapNames) return;
  try { S.mapNames = await (await fetch('data/mapnames.json')).json(); } catch { S.mapNames = { en: {}, zh: {}, es: {} }; }
}
const mapName = (i) => (S.mapNames ? (S.mapNames[getLang()] || S.mapNames.en)[i] || '' : '');
function mapOptions() {
  let n = 282;
  if (S.rom) { try { n = rom.parseNarc(rom.readFile(S.rom.bytes, S.rom.R, MAP_PATH))?.members.length || n; } catch { /* keep 282 */ } }
  return Array.from({ length: n }, (_, i) => `<option value="${i}" ${S.imp.mapItem === i ? 'selected' : ''}>#${i} ${esc(mapName(i))}</option>`).join('');
}

// ---- whole-archive batch import (Mato's "export the whole a/0/1/1 folder" workflow)
async function loadArchive(file) { loadArchiveBytes(file.name, new Uint8Array(await file.arrayBuffer())); }
function loadArchiveBytes(name, bytes) {
  const file = { name };
  if (!S.rom) { toast(t('needRom'), 'warn'); return; }
  const N = rom.parseNarc(bytes);
  if (!N) { toast(t('notNarc'), 'bad'); return; }
  const cands = [];
  for (const [p, id] of S.rom.R.paths) {
    const [s, e] = S.rom.R.files[id];
    if (e - s < 0x1c) continue;
    const RN = rom.parseNarc(S.rom.bytes.subarray(s, e));
    if (RN && RN.members.length === N.members.length) cands.push(p);
  }
  const guess = cands.find((p) => file.name.replace(/[^0-9a-z]/gi, '').toLowerCase().endsWith(p.replace(/\//g, ''))) || cands[0] || null;
  S.imp.archive = { name: file.name, N, bytes, cands, path: guess, picked: null };
  computeArchiveDiff();
  renderPanel();
}
function computeArchiveDiff() {
  const A = S.imp.archive;
  if (!A?.path) { if (A) A.diffs = []; return; }
  const RN = rom.parseNarc(rom.readFile(S.rom.bytes, S.rom.R, A.path));
  A.diffs = A.N.members.map((m, i) => (!rom.bytesEqual(m, RN.members[i]) ? { i, magic: rom.magic(m) || 'data', size: m.length } : null)).filter(Boolean);
  A.picked = new Set(A.diffs.map((d) => d.i));
}
function archiveHtml() {
  const A = S.imp.archive;
  if (!A) return '';
  if (!A.cands.length) return `<p class="err">${esc(t('archiveNoMatch'))}</p>`;
  return `<label class="field"><span>${esc(t('archiveMatch'))}</span><select id="arcPath">${A.cands.map((p) => `<option ${p === A.path ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
    <p class="muted" style="margin:0"><b>${A.diffs.length}</b> ${esc(t('archiveDiff'))}</p>
    <div class="diffs">${A.diffs.map((d) => `<label><input type="checkbox" data-i="${d.i}" ${A.picked.has(d.i) ? 'checked' : ''}> #${d.i} <span class="muted">${d.magic} · ${(d.size / 1024).toFixed(1)} KB</span></label>`).join('')}</div>
    <div class="row"><button class="primary" id="arcAdd" ${A.picked.size ? '' : 'disabled'}>${esc(t('addSelected'))} (${A.picked.size})</button>
      <button class="secondary" id="arcWhole" ${A.diffs.length ? '' : 'disabled'}>${esc(t('wholeArchive'))}</button></div>
    <p class="muted small" style="margin:0">${esc(t('wholeHint'))}</p>`;
}
function wireArchive() {
  const A = S.imp.archive;
  if (!A) return;
  if ($('arcPath')) $('arcPath').onchange = (e) => { A.path = e.target.value; computeArchiveDiff(); renderPanel(); };
  for (const c of document.querySelectorAll('.diffs input')) c.onchange = () => { c.checked ? A.picked.add(+c.dataset.i) : A.picked.delete(+c.dataset.i); $('arcAdd').textContent = `${t('addSelected')} (${A.picked.size})`; $('arcAdd').disabled = !A.picked.size; };
  if ($('arcWhole')) $('arcWhole').onclick = async () => {
    if (needsRom()) return;
    S.picks.custom.push({ id: Date.now().toString(36), name: `${A.name} → ${A.path}`, sub: `${t('wholeArchive')} · ${A.diffs.length} ${t('membersCount')} · ${mb(A.bytes.length)}`, writes: [{ path: A.path, member: null, data: A.bytes }] });
    S.imp.archive = null;
    renderPanel(); await refreshChanges();
  };
  if ($('arcAdd')) $('arcAdd').onclick = async () => {
    if (needsRom()) return;
    const writes = [...A.picked].sort((a, b) => a - b).map((i) => ({ path: A.path, member: i, data: A.N.members[i] }));
    S.picks.custom.push({ id: Date.now().toString(36), name: `${A.name} → ${A.path}`, sub: nFiles(writes.length), writes });
    S.imp.archive = null;
    renderPanel(); await refreshChanges();
  };
}


// ---------------------------------------------------------------- A115 #25 hm background (internal test)
// 1x = 就地打补丁（长度不变，沿用已验证逻辑）；2x/4x = 重建 TEX0 + 同步 UV + 材质 TEXIMAGE 宽高。
// 掩膜 poke_line_a 固定整块写成透明（A3I5 全 0x00 = alpha 0），不作为选项。
const A115 = { tpl: null, imgEl: null, natW: 0, natH: 0, mode: 0, colors: 256, scale: 1,
  out: null, used: 0, size: 0, mask: '', tw: 128, th: 64, tplLen: 0 };

async function a115Template() {
  if (!A115.tpl) {
    A115.tpl = new Uint8Array(await (await fetch('tpl_a115_25.nsbmd', { cache: 'no-cache' })).arrayBuffer());
    A115.tplLen = A115.tpl.length;
  }
  return A115.tpl;
}

/** 自动档：按上传图片的原始尺寸判定（>=512×256 → 4×，>=256×128 → 2×，否则 1×） */
function a115AutoScale() {
  if (!A115.natW) return 1;
  const s = Math.floor(Math.min(A115.natW / 128, A115.natH / 64));
  return s >= 4 ? A115_MAX_SCALE : (s >= 2 ? 2 : 1);
}
function a115Scale() { return A115.mode || a115AutoScale(); }

/** 任意尺寸 → 等比 cover 到目标尺寸 → 居中裁切（同 romtool _fit） */
function a115Fit(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const sc = Math.max(w / A115.natW, h / A115.natH);
  const dw = Math.max(1, Math.round(A115.natW * sc)), dh = Math.max(1, Math.round(A115.natH * sc));
  g.drawImage(A115.imgEl, Math.round((w - dw) / 2), Math.round((h - dh) / 2), dw, dh);
  return { width: w, height: h, rgba: g.getImageData(0, 0, w, h).data };
}

function a115Paint(bytes) {
  const cv = $('a115cv');
  if (!cv) return;
  const d = decodeTexture(bytes, 'poke_line');
  const zoom = Math.max(2, Math.floor(1024 / d.width));
  cv.width = d.width * zoom; cv.height = d.height * zoom;
  const tmp = document.createElement('canvas');
  tmp.width = d.width; tmp.height = d.height;
  tmp.getContext('2d').putImageData(new ImageData(d.rgba, d.width, d.height), 0, 0);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (let y = 0; y < cv.height; y += 8) for (let x = 0; x < cv.width; x += 8) {
    g.fillStyle = ((x / 8 + y / 8) & 1) ? '#2a2f3a' : '#1d222b';
    g.fillRect(x, y, 8, 8);
  }
  g.drawImage(tmp, 0, 0, cv.width, cv.height);
}

function a115Html() {
  const cols = [256, 128, 64].map((n) => `<option value="${n}" ${A115.colors === n ? 'selected' : ''}>${n}</option>`).join('');
  const scales = [[0, t('a115Auto')], [1, '1× · 128×64'], [2, '2× · 256×128'], [A115_MAX_SCALE, '4× · 512×256']]
    .map(([v, lbl]) => `<option value="${v}" ${A115.mode === v ? 'selected' : ''}>${esc(lbl)}</option>`).join('');
  return `<section class="panel a115box">
    <div class="panel-head"><h2>${esc(t('a115Title'))}</h2></div>
    <p class="muted">${esc(t('a115Hint'))}</p>
    <div class="a115-row">
      <button class="secondary small" id="a115Pick">${icon('upload')}${esc(t('a115Pick'))}</button>
      <label class="a115-col"><span>${esc(t('a115Scale'))}</span><select id="a115Scale">${scales}</select></label>
      <label class="a115-col"><span>${esc(t('a115Colors'))}</span><select id="a115Colors"${a115Scale() > 1 ? ' disabled' : ''}>${cols}</select></label>
      <button class="primary small" id="a115Add"${A115.out ? '' : ' disabled'}>${icon('check')}${esc(t('a115Add'))}</button>
    </div>
    <div class="a115-stage"><canvas id="a115cv" width="512" height="256"></canvas></div>
    <div class="a115-meta muted" id="a115meta"></div>
  </section>`;
}

function a115Meta() {
  if (!A115.out) return t('a115Empty');
  return t('a115Meta').replace('{n}', A115.used).replace('{size}', A115.size)
    .replace('{w}', A115.tw).replace('{h}', A115.th).replace('{scale}', A115.scale).replace('{mask}', t('a115Yes'));
}

async function a115Build() {
  const tpl = await a115Template();
  if (!A115.imgEl) { A115.out = null; a115Paint(tpl); return; }
  const n = a115Scale();
  A115.scale = n;
  A115.tw = 128 * n; A115.th = 64 * n;
  const img = a115Fit(A115.tw, A115.th);
  const r = makeA115(tpl, 'poke_line', img, { scale: n, colors: n === 1 ? A115.colors : 256 });
  A115.out = r.out; A115.used = r.usedColors; A115.size = r.out.length;
  a115Paint(r.out);
}

async function a115SetScale() {
  const sel = $('a115Colors');
  if (sel) sel.disabled = a115Scale() > 1;
  if (!A115.imgEl) return;
  await a115Build();
  const meta = $('a115meta');
  if (meta) meta.textContent = a115Meta();
}

async function wireA115(body) {
  const pick = body.querySelector('#a115Pick'), add = body.querySelector('#a115Add');
  const scaleSel = body.querySelector('#a115Scale'), sel = body.querySelector('#a115Colors'), meta = body.querySelector('#a115meta');
  if (!pick) return;
  A115.imgEl ? await a115Build() : a115Paint(await a115Template());
  if (meta) meta.textContent = a115Meta();
  pick.onclick = async () => {
    const [f] = await platform.pickFiles({ accept: 'image/png,image/jpeg,image/webp,image/bmp,image/*' });
    if (!f) return;
    const url = URL.createObjectURL(f);
    try {
      const im = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error(t('a115NotImage')));
        i.src = url;
      });
      A115.imgEl = im; A115.natW = im.naturalWidth; A115.natH = im.naturalHeight;
      await a115Build();
      if (meta) meta.textContent = a115Meta();
      if (add) add.disabled = false;
      toast(t('a115Ready'));
    } catch (e) { toast(e.message || t('a115ReadErr'), 'bad'); }
    finally { URL.revokeObjectURL(url); }
  };
  scaleSel.onchange = async () => {
    A115.mode = +scaleSel.value;
    await a115SetScale();
  };
  sel.onchange = async () => {
    A115.colors = +sel.value;
    if (!A115.imgEl) return;
    await a115Build();
    if (meta) meta.textContent = a115Meta();
  };
  add.onclick = async () => {
    if (needsRom()) return;
    if (!A115.out) return;
    S.picks.custom.push({
      id: 'a115-' + Date.now().toString(36),
      name: t('a115ChangeName') + (A115.scale > 1 ? ' ' + A115.scale + '×' : ''),
      sub: 'a/1/1/5 #25',
      writes: [{ path: 'a/1/1/5', member: 25, data: A115.out }],
    });
    renderPanel(); await refreshChanges();
    toast(t('a115Added'));
  };
}

// ---------------------------------------------------------------- boot
async function boot() {
  applyStatic();
  try {
    libStamp = await (await fetch('library/library.json', { cache: 'no-cache' })).text();
    S.lib = withTownCategory(expandLibrary(JSON.parse(libStamp),await textureRegistry()));
    await assertPresetRevisions(S.lib.experience);
    S.certified = await currentCertifications(S.lib);
  } catch (e) {
    document.body.innerHTML = `<p style="padding:30px">Could not load the library: ${esc(e.message)}</p>`;
    return;
  }
  S.fps = new Map(Object.entries(S.lib.files));
  regional = initRegional({ S, getLang, L, loadFile, saveBytes, openViewer, toast, checkModel, icon,
    exportSuggestion: family => loadouts.exportSuggestion(family),
    loadoutLabel: () => ft('presetsLoadouts'),
    renderLoadouts: (host, family) => loadouts.render(host, family, official => {
      const empty = document.createElement('p'); empty.className = 'muted'; empty.textContent = t('presetsNone'); official.append(empty);
      renderCommunity(official, family);
    }),
    recordSession: () => loadouts.recordSession(),
    needRom: el => needsRom(el),
    prepareBW: prepareRegionalBW, modelPhoto: (m,a)=>platformPhoto(m,'object',a),
    openFile: openRomFile, pickFiles: opts=>platform.pickFiles(opts), renderWorkspace, reportHandoff,
    closeWorkspace: () => { clearTimeout(romThumbTimer); closeViewer(); const entry = workspace.current(); if (entry) workspace.remove(entry.id); },
    romChanged: () => xt('romChanged'), flyFingerprints: [[58,"27600:F4509272"],[66,"28132:E5D5ABFB"],[103,"27600:E3688F8E"],[107,"27600:31657620"],[111,"28132:1E089EAC"],[60,"4848:6E2F4B52"],[61,"428:FEAA94FE"],[62,"708:A4A0789A"],[67,"4692:2DAE35AF"],[68,"392:1ACF815A"],[69,"684:7063E058"],[104,"4848:A116CB5C"],[105,"428:23C16D0F"],[106,"708:D59B334B"],[108,"4848:C68A0B5B"],[109,"428:5AF8A3E0"],[110,"708:5E1E83E3"],[112,"4692:D4432F3E"],[113,"392:2E92EEBB"],[114,"684:A851148A"]],
    clearBW: () => { ++planRevision; S.rom=null; S.town=null; S.townSource=null; S.scan=null; S.stockPlatforms=null; S.romThumbs=new Map();
      S.picks={items:{},battle:{},platforms:{},extras:[],custom:[]}; appearanceDraft=Object.create(null); S.changes=[]; S.planError=null;
      S.selPlatforms.clear(); S.selSlots.clear(); S.tab='surf'; S.filters=Object.create(null); S.filter=S.filters.surf={q:'',by:''};
      S.imp={target:'surf',files:[],slot:'sel',path:'a/0/7/5',member:49,archive:null,mapItem:62}; },
    renderBW: () => { renderRom(); renderPanel(); renderChanges(); renderWorkspacePanels(); }
  });
  loadouts = initLoadouts({ getLang, esc, toast, snapshot: loadoutSnapshot, prepare: prepareLoadout, describe: describeLoadout,
    submitCommunity: submitSavedLoadout,
    canSubmitCommunity({ profile, ...record }) {
      try { checkPortablePreset(record, S.lib); return true; } catch { return false; }
    },
    download: (name, json) => saveBytes(name, new TextEncoder().encode(json), 'json') });
  regional.render();
  $('lang').onchange = (e) => { setLang(e.target.value); $('reviewExport').textContent = xt('review'); applyStatic(); applyToneLabels(); if (TN.open) updateToneUI(); renderRom(); renderPanel(); renderChanges(); regional.render(); refreshViewerLabels(); refreshQuantLabels(); refreshAskLabels(); };
  $('reviewExport').textContent = xt('review');
  initDensity();
  const workspaceLayout = initWorkspaceLayout({getLang});
  $('reviewExport').onclick = () => {
    workspaceLayout.open();
    $('changeList').parentElement.scrollIntoView({ block: 'start' });
    ($('saveNds').disabled ? $('changeList') : $('saveNds')).focus({ preventScroll: true });
  };
  document.addEventListener('pointerdown', event => {
    if (!$('tabs').contains(event.target)) $('tabs').querySelectorAll('details[open]').forEach(group => { group.open = false; });
  });
  $('saveNds').onclick = () => exportRom(false);
  $('saveBps').onclick = () => exportRom(true);
  $('clearAll').onclick = async () => { clearToneStates(); closeTone(); S.picks = { items: {}, battle: {}, platforms: {}, extras: [], custom: [], platformCustoms: {} }; S.selPlatforms.clear(); renderPanel(true); await refreshChanges(); };
  $('vClose').onclick = closeViewer;
  $('viewerModal').onclick = (e) => { if (e.target === $('viewerModal')) closeViewer(); };
  $('aboutBtn').onclick = () => ($('aboutModal').hidden = false);
  $('aboutClose').onclick = () => ($('aboutModal').hidden = true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('viewerModal').hidden) closeViewer(); if (!$('toneModal').hidden) closeTone(); if (!$('bgToneModal').hidden) closeBgTone(); $('aboutModal').hidden = true; } });
  // a .nds dropped anywhere opens it
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', async (e) => {
    e.preventDefault();
    const f = [...e.dataTransfer.files].find((x) => /\.(nds|gba)$/i.test(x.name));
    if (f) openRomFile(f);
  });
  const query = new URLSearchParams(location.search);
  const local = await connectLocalService();
  let localUnlocked = local?.initial.unlocked;
  const devEntry = $('devEntry');
  const explorer = $('devExplorer');
  const maintainer = $('maintainerModal');
  const designatedEntry = query.get('maintainers') === '1';
  const updateDevEntry = () => {
    devEntry.disabled = !!local && !localUnlocked;
    $('devEntryHint').textContent = devEntry.disabled ? 'Unlock the local QA invite in About first.' : '';
    explorer.hidden = !S.dev;
    explorer.textContent = xt('explorer');
    explorer.href = 'research/explorer.html?lang=' + encodeURIComponent(getLang());
  };
  if (local) {
    const form = $('localService'), state = $('localState');
    const showLocal = result => {
      localUnlocked = result.unlocked;
      form.hidden = false;
      form.elements.invite.disabled = localUnlocked;
      form.querySelector('[type=submit]').disabled = localUnlocked;
      $('localLock').hidden = !localUnlocked;
      $('syntheticButtons').hidden = !localUnlocked;
      $('localHandoffChoice').hidden = !localUnlocked;
      $('localActual').hidden = !localUnlocked;
      $('localUsage').hidden = !localUnlocked;
      if (!localUnlocked) { $('localHandoff').checked = false; sendLocalHandoff = undefined; }
      state.textContent = result.totals ? 'Synthetic: ' + Object.entries(result.totals)
        .map(([format, count]) => format.toUpperCase() + ' ' + count).join(' · ') : '';
      $('localActual').textContent = result.verified ? 'Actual handoffs (download / file): ' + Object.entries(result.verified.formats)
        .map(([format, count]) => format.toUpperCase() + ' ' + count.download + ' / ' + count.file).join(' · ') : '';
      $('localAssetCounts').replaceChildren(...Object.entries(result.verified?.assets || {}).map(([asset, count]) => {
        const row = document.createElement('li');
        row.textContent = `${asset} · ${count}`;
        return row;
      }));
      updateDevEntry();
    };
    $('localHandoff').onchange = event => {
      sendLocalHandoff = event.target.checked && localUnlocked ? async job => {
        await local.verified(job);
        showLocal(await local.status());
      } : undefined;
    };
    $('aboutBtn').addEventListener('click', () => { void local.status().then(showLocal).catch(() => {}); });
    const errorText = error => { state.textContent = error.message || 'Local test service unavailable.'; };
    form.onsubmit = async event => {
      event.preventDefault();
      const code = form.elements.invite.value.trim();
      form.elements.invite.value = '';
      try { await local.login(code); showLocal(await local.status()); } catch (error) { errorText(error); }
    };
    $('localLock').onclick = async () => {
      try {
        await local.logout();
        if (S.dev) {
          const url = new URL(location.href);
          url.searchParams.delete('maintainers');
          location.replace(url.href);
        } else showLocal(await local.status());
      } catch (error) { errorText(error); }
    };
    for (const button of form.querySelectorAll('[data-simulate]')) button.onclick = async () => {
      try { await local.simulateHandoff(button.dataset.simulate); showLocal(await local.status()); }
      catch (error) { errorText(error); }
    };
    showLocal(local.initial);
    $('aboutModal').hidden = false;
  }
  $('maintainerClose').onclick = () => maintainer.close();
  $('maintainerForm').onsubmit = async event => {
    event.preventDefault();
    if (!designatedEntry || (local && !localUnlocked) || S.dev || devEntry.disabled) return;
    const field = event.currentTarget.elements.credential;
    const remember = event.currentTarget.elements.remember.checked;
    const credential = field.value.trim();
    field.value = '';
    devEntry.disabled = true;
    try {
      const { token, requireMaintainer } = await import('./dev-library.js');
      await requireMaintainer(credential || token.get());
      if (credential) token.set(credential, remember);
      const { initDev } = await import('./dev.js');
      const publicCatalog = S.lib;
      const closeDeveloper = async () => {
        S.dev = null;
        S.tab = 'presets';
        document.body.classList.remove('is-dev');
        updateDevEntry();
        await setLibrary(publicCatalog);
      };
      S.dev = initDev({ S, closeDeveloper, esc, icon, toast, renderPanel, refreshChanges, platform, rom, checkModel, mb, dropTarget, readDropped, saveBytes, nFiles, changeTitle: (c) => changeView(c).title, L, setLibrary, thumbFor: thumbHtml, loadFile, openViewer, busy, tick, legalSizes,
        texturePacks: { registry: textureRegistry, register: registerTexturePack, image: packImage, apply: (base, textures) => applyTexturePack(base, { textures }, inspectTextures), inspect: inspectTextures } });
      document.body.classList.add('is-dev');
      maintainer.close();
      const sessionUrl = new URL(location.href);
      sessionUrl.searchParams.delete('maintainers');
      history.replaceState(null, '', sessionUrl);
      updateDevEntry();
      S.tab = 'dev';
      renderPanel();
      renderChanges();
    } catch (error) {
      $('devEntryHint').textContent = error.message;
    } finally { devEntry.disabled = !!local && !localUnlocked; }
  };
  if (designatedEntry && !local) maintainer.showModal();
  if (designatedEntry && local) {
    $('aboutClose').addEventListener('click', () => { if (!S.dev) maintainer.showModal(); });
  }
  updateDevEntry();
  $('lang').addEventListener('change', updateDevEntry);
  try { S.bgt.gallery = await listGallery(); } catch { S.bgt.gallery = []; }
  initToneTool();
  initBgToneTool();
  renderRom(); renderPanel(); renderChanges(); renderWorkspacePanels();
  const linkedPreset = new URLSearchParams(location.search).get('preset');
  if (linkedPreset) {
    const entry = S.lib.experience?.presets?.find(candidate => candidate.id === linkedPreset);
    if (entry?.record.family === 'bw') {
      S.tab = 'presets'; renderPanel();
      document.querySelector('[data-load-tab=official]')?.click();
      const card = document.querySelector(`[data-community-preset="${CSS.escape(entry.id)}"]`);
      card?.focus();
      card?.scrollIntoView({ block: 'center' });
    } else if (entry?.record.family === 'firered') {
      regional.showFireRedLoadouts();
      document.querySelector('#regionalBody [data-load-tab=official]')?.click();
      const card = document.querySelector(`[data-community-preset="${CSS.escape(entry.id)}"]`);
      card?.focus();
      card?.scrollIntoView({ block: 'center' });
    } else toast(xt('noCommunity'), 'warn');
  }
  // new library items show up without a reload: check every 10 minutes and when the tab comes back
  setInterval(checkLibrary, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkLibrary(); });
  // keep the local launcher (serve.py) alive while this page is open
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) { const ping = () => fetch('/__ping', { cache: 'no-store' }).catch(() => {}); ping(); setInterval(ping, 10000); }
  // installable app (Chrome / Edge "Install"), works offline after the first visit
  // Experimental build: no service worker registration; use a fresh local port/profile.

  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('installBtn').hidden = false; });
  window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; installEvt = null; });
  $('installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; $('installBtn').hidden = true; };
  window.__studio = S; // handy for debugging and automated checks
}
boot();
