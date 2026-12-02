// Website locales only; ROM languages are independent.
const rows = {
  "library": [
    "ROM library",
    "Biblioteca de ROM",
    "ROM 资源库"
  ],
  "open": [
    "Open ROM",
    "Abrir ROM",
    "打开 ROM"
  ],
  "close": [
    "Close ROM",
    "Cerrar ROM",
    "关闭 ROM"
  ],
  "add": ["Add ROM", "Añadir ROM", "添加 ROM"],
  "change": [
    "Change ROM",
    "Cambiar ROM",
    "更换 ROM"
  ],
  "discard": [
    "Discard pending changes and switch ROM/library?",
    "¿Descartar cambios y cambiar ROM/biblioteca?",
    "放弃未保存的更改并切换 ROM/资源库？"
  ],
  "browse": [
    "Browse this library before opening a ROM.",
    "Explora la biblioteca antes de abrir una ROM.",
    "打开 ROM 前可以浏览资源库。"
  ],
  "surf": [
    "Surf",
    "Surf",
    "冲浪"
  ],
  "import": [
    "Your files",
    "Tus archivos",
    "你的文件"
  ],
  "info": [
    "Regional Surf · experimental",
    "Surf regional · experimental",
    "区域冲浪 · 实验性"
  ],
  "warning": [
    "Offline-validated where indicated; rendering in PokeMMO is not yet confirmed. Keep the original ROM.",
    "Validación sin conexión cuando se indica; la visualización en PokeMMO aún no está confirmada. Conserva la ROM original.",
    "离线验证不代表已在 PokeMMO 实测。请保留原始 ROM。"
  ],
  "shared": [
    "Battle backgrounds, platforms and HM/TM bands stay in the Black/White library. Fly stays Unova-only.",
    "Fondos, plataformas y bandas MO/MT permanecen en Negro/Blanco. Vuelo solo en Teselia.",
    "战斗背景、平台和秘传/招式横幅保留在黑白资源库。飞翔仅限合众。"
  ],
  "noRom": [
    "No ROM loaded",
    "Ninguna ROM abierta",
    "未打开 ROM"
  ],
  "exact": [
    "Exact source verified",
    "Origen exacto verificado",
    "已验证原始数据"
  ],
  "spriteCheck": [
    "Stock sprite signature verified; game test pending",
    "Firma del sprite original verificada; falta probar en juego",
    "原始精灵签名已验证；游戏内测试待定"
  ],
  "blocked": [
    "Inspection only — export blocked",
    "Solo inspección — exportación bloqueada",
    "仅检查 — 禁止导出"
  ],
  "choose": [
    "Choose",
    "Elegir",
    "选择"
  ],
  "chosen": [
    "Selected",
    "Seleccionado",
    "已选择"
  ],
  "preview": [
    "Preview",
    "Vista previa",
    "预览"
  ],
  "search": [
    "Search models or creators",
    "Buscar modelos o creadores",
    "搜索模型或作者"
  ],
  "clear": [
    "Clear selection",
    "Borrar selección",
    "清除选择"
  ],
  "saveRom": [
    "Export test ROM",
    "Exportar ROM de prueba",
    "导出测试 ROM"
  ],
  "saveBps": [
    "Export test BPS",
    "Exportar BPS de prueba",
    "导出测试 BPS"
  ],
  "working": [
    "Validating…",
    "Validando…",
    "验证中…"
  ],
  "import3d": [
    "Import a CTRMap-exported NSBMD model. The stock Surf target alone is replaced.",
    "Importa un NSBMD exportado por CTRMap. Solo se reemplaza el modelo Surf.",
    "导入 CTRMap 导出的 NSBMD 模型。仅替换冲浪模型。"
  ],
  "import2d": [
    "Import a transparent 64 × 96 PNG: two 32 × 32 frames per direction, south/north/west, ≤15 visible colours. No rider.",
    "Importa un PNG transparente de 64 × 96: dos cuadros de 32 × 32 por dirección, sur/norte/oeste, ≤15 colores. Sin jinete.",
    "导入透明 64 × 96 PNG：南/北/西各两个 32 × 32 帧，最多15种可见颜色，不含骑手。"
  ],
  "lapras": [
    "Lapras · riderless",
    "Lapras · sin jinete",
    "拉普拉斯 · 无骑手"
  ],
  "palette": [
    "Native palette approximation; no shared palette changes.",
    "Aproximación a la paleta original; sin cambiar la paleta compartida.",
    "近似原版调色板，不修改共享调色板。"
  ],
  "dependencies": [
    "Models with additional splash replacements are not enabled here yet.",
    "Los modelos con efectos de salpicadura adicionales aún no están habilitados aquí.",
    "包含额外水花替换的模型尚未启用。"
  ],
  "invalid": [
    "Unsupported ROM or language. Extract ZIP/7z first.",
    "ROM o idioma no compatible. Extrae ZIP/7z primero.",
    "不支持的 ROM 或语言。请先解压 ZIP/7z。"
  ],
  "fly": [
    "No Fly Effects — Default Bird (Experimental)",
    "Vuelo sin efectos — ave original (Experimental)",
    "无飞翔特效 — 原版鸟（实验性）"
  ],
  "flyDesc": [
    "Stock bird, trainer and motion; removes decorative lines/flashes only. Experimental, Unova only. Stock Fly models and animations required.",
    "Ave, personaje y movimiento originales; elimina solo líneas y destellos. Experimental, solo Teselia. Requiere modelos y animaciones originales.",
    "保留原版鸟、训练家及动作，仅去除装饰线条和闪光。实验性，仅合众。需要原版飞翔模型和动画。"
  ],
  "original": [
    "Original sprite",
    "Sprite original",
    "原始精灵"
  ],
  "test": [
    "Test build",
    "Versión de prueba",
    "测试版本"
  ],
  "frObserved": [
    "Experimental: Lapras was observed on another player with a patched FireRed ROM. Own-character Surf, directions and Hoenn remain unverified.",
    "Experimental: se observó Lapras en otro jugador con FireRed modificado. Falta probar el personaje propio, las direcciones y Hoenn.",
    "实验性：已观察到其他玩家使用修改 FireRed 后的拉普拉斯。自己的角色、方向及丰缘仍待验证。"
  ],
  "emUnresolved": [
    "Experimental: Hoenn may read the FireRed Surf sprite instead. Test with one modified ROM at a time.",
    "Experimental: Hoenn podría usar el sprite de Surf de FireRed. Prueba una sola ROM modificada a la vez.",
    "实验性：丰缘可能读取 FireRed 的冲浪精灵图。请每次仅测试一个修改后的 ROM。"
  ],
  "pending": [
    "Changes pending",
    "Cambios pendientes",
    "待应用更改"
  ],
  "noMatch": [
    "No matching models",
    "No hay modelos coincidentes",
    "没有匹配的模型"
  ],
  "experimental": ["Experimental", "Experimental", "实验性"],
  "inspectionTitle": ["ROM recognized · no patches available", "ROM reconocida · sin parches disponibles", "已识别 ROM · 暂无可用补丁"],
  "inspectionDesc": ["This library is recognition-only. No model selection, custom import or ROM/BPS export is enabled.", "Esta biblioteca solo reconoce ROM. No permite seleccionar modelos, importar ni exportar ROM/BPS.", "此资源库仅识别 ROM。不提供模型选择、自定义导入或 ROM/BPS 导出。"],
  "inspectionHeader": ["Header recognized; PokeMMO compatibility is not established.", "Cabecera reconocida; compatibilidad con PokeMMO no confirmada.", "已识别 ROM 头部；尚未确认 PokeMMO 兼容性。"],
  "emUnavailable": ["The Emerald Lapras replacement did not appear in PokeMMO during preliminary testing. Removed until a working source is identified.", "El reemplazo de Lapras en Esmeralda no apareció en PokeMMO durante las pruebas preliminares. Se retiró hasta identificar un origen válido.", "初步测试中，绿宝石的拉普拉斯替换未在 PokeMMO 中显示。已移除，直到找到有效来源。"],
  "gen4Unavailable": ["Native Surf models exist, but PokeMMO use of them is unconfirmed. Use the Black/White library for existing shared battle assets.", "Existen modelos nativos de Surf, pero no se ha confirmado que PokeMMO los use. Usa Negro/Blanco para los recursos de combate compartidos.", "原版存在冲浪模型，但未确认 PokeMMO 使用它们。现有共享战斗资源请使用黑白资源库。"],
  "bwLibrary": ["Open Black/White library", "Abrir biblioteca Negro/Blanco", "打开黑白资源库"],
  "everyone": ["Everyone", "Todos", "全部作者"],
  "by": ["by", "por", "作者"],
  "flyPreviewNeedsRom": ["Open a compatible Black/White ROM to render the actual modified bird.", "Abre una ROM Negro/Blanco compatible para mostrar el ave modificada.", "打开兼容的黑白 ROM 以显示实际修改后的鸟。"],
  "source": [
    "Local sprite sheet",
    "Hoja de sprites local",
    "本地精灵图"
  ]
};
const locales = ["en","es","zh"];
export const tr = (key,lang="en") => rows[key]?.[locales.indexOf(lang)] ?? rows[key]?.[0] ?? key;
export const localized = key => Object.fromEntries(locales.map(l=>[l,tr(key,l)]));
