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
  "closePreview": [
    "Close",
    "Cerrar",
    "关闭"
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
  "libBw": [
    "Black / White · Unova",
    "Negro / Blanco · Teselia",
    "黑白 · 合众"
  ],
  "libPlatinum": [
    "Platinum · Sinnoh",
    "Platino · Sinnoh",
    "白金 · 神奥"
  ],
  "libHgss": [
    "HeartGold / SoulSilver · Johto",
    "Oro HeartGold / Plata SoulSilver · Johto",
    "心金 / 魂银 · 城都"
  ],
  "libFirered": [
    "FireRed · Kanto",
    "Rojo Fuego · Kanto",
    "火红 · 关都"
  ],
  "libEmerald": [
    "Emerald · Hoenn",
    "Esmeralda · Hoenn",
    "绿宝石 · 丰缘"
  ],  "import": [
    "Your files",
    "Tus archivos",
    "你的文件"
  ],
  "importTab": [
    "Custom Surf",
    "Surf personalizado",
    "自定义冲浪"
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
    "Import a transparent 64 × 96 PNG: two 32 × 32 frames per direction, south/north/west, ≤15 visible colours. A dedicated palette is built automatically.",
    "Importa un PNG transparente de 64 × 96: dos cuadros de 32 × 32 por dirección, sur/norte/oeste, ≤15 colores. La paleta dedicada se genera sola.",
    "导入透明 64 × 96 PNG：南/北/西各两个 32 × 32 帧，最多 15 种可见颜色，自动生成专属色板。"
  ],
  "lapras": [
    "Lapras · riderless",
    "Lapras · sin jinete",
    "拉普拉斯 · 无骑手"
  ],
  "palette": [
    "Dedicated Surf palette: written beside the sprite, ignored by every other sprite.",
    "Paleta dedicada de Surf: se escribe junto al sprite, ningún otro sprite la usa.",
    "冲浪专属色板：写在精灵旁，其他精灵不使用。"
  ],
  "paletteSheet": [
    "Sheet palette",
    "Paleta de la hoja",
    "本图色板"
  ],
  "writePalette": [
    "Write dedicated Surf palette",
    "Escribir paleta dedicada de Surf",
    "写入冲浪专属色板"
  ],
  "writePaletteHint": [
    "Uncheck to keep the stock sixteen colours and approximate instead.",
    "Desmarca para conservar los dieciséis colores originales y aproximar.",
    "取消勾选则保留原版十六色，按近似色映射。"
  ],
  "waterWarn": [
    "These colours sit too close to the field water and will look cut out in game:",
    "Estos colores se acercan demasiado al agua y parecerán recortados:",
    "以下颜色与海面太接近，游戏里会像被切掉一样："
  ],
  "waterSafe": [
    "Every colour stands clear of the water.",
    "Todos los colores se distinguen del agua.",
    "所有颜色都与海面有足够反差。"
  ],
  "liveTitle": [
    "Live preview",
    "Vista previa",
    "实时预览"
  ],
  "liveHint": [
    "Rendered with the exact palette and indices written to the ROM. Rows: front, back, left. Right is a horizontal mirror of left and is not shown.",
    "Renderizado con la paleta e índices exactos escritos en la ROM. Filas: frente, espalda, izquierda. La derecha es el espejo horizontal de la izquierda y no se muestra.",
    "按实际写入 ROM 的色板与索引渲染，三行依次为正方向、背方向、左方向。右方向为左镜像，不在图中显示。"
  ],
  "liveEmpty": [
    "Import a PNG to preview it here.",
    "Importa un PNG para previsualizarlo aquí.",
    "导入 PNG 后在这里预览。"
  ],
  "riderToggle": [
    "Show rider preview",
    "Mostrar jinete",
    "显示人物预览图"
  ],
  "shiny": [
    "Shiny",
    "Variocolor",
    "闪光"
  ],
  "shinyHint": [
    "Palette swap only: the same 6-frame index map, a second 15-colour palette. Adds 30 bytes to the export; the 3,072-byte sprite block never changes.",
    "Solo cambio de paleta: el mismo mapa de índices de 6 fotogramas, una segunda paleta de 15 colores. Añade 30 bytes; el bloque de 3.072 bytes no cambia.",
    "只换色板：沿用同一套 6 帧索引图，换另一块 15 色板。导出只多 30 字节，3,072 字节的精灵块完全不变。"
  ],
  "riderHint": [
    "Composite preview only — never written into the GBA. The red guide lines mark the 32 × 32 frame bounds; anything beyond them is clipped on import.",
    "Solo vista previa: nunca se escribe en el GBA. Las líneas rojas marcan el marco de 32 × 32; lo que quede fuera se recorta al importar.",
    "仅做叠加预览，不会写进 GBA；红色参考线为 32 × 32 的范围框，导入图片越界会被裁剪。"
  ],
  "exportRiderTemplate": [
    "Export character preview template",
    "Exportar plantilla de vista previa",
    "导出人物预览模板"
  ],
  "riderTemplateName": [
    "64x96-reference-template-by-MaToRiuKo.png",
    "64x96-plantilla-referencia-por-MaToRiuKo.png",
    "64×96参考模板来自白糖.png"
  ],
  "riderTemplateFail": [
    "Could not prepare the template image.",
    "No se pudo preparar la plantilla.",
    "模板图片准备失败。"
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
  ],
  "mapEdits": [
    "Map edits",
    "Edición de mapas",
    "地图修改"
  ],
  "mapKanban": [
    "Photo signboard",
    "Cartel de fotos",
    "拍照看板"
  ],
  "kanbanCustom": [
    "Custom",
    "Personalizado",
    "自定义"
  ],
  "kanbanCustomBoard": [
    "Custom photo board",
    "Tablero de fotos personalizado",
    "自定义拍照看板"
  ],
  "kanbanBoardName": [
    "Photo board: {name}",
    "Cartel de fotos: {name}",
    "拍照看板：{name}"
  ],
  "mapScope": [
    "This build opens the signboard (kanban) first. The rest of the map textures are not wired in yet and will follow in later builds.",
    "Esta versión abre primero el cartel (kanban). El resto de texturas del mapa aún no está conectado y llegará en versiones posteriores.",
    "本版本先开放「拍照看板」的写入，其余地图贴图尚未接入，后续版本会陆续加入。"
  ],
  "kanbanDesc": [
    "Import your own picture to replace the photo standee of Sinnoh. The retail board is 64 × 64; 64 × 64, 128 × 128 and 256 × 256 are all accepted here.",
    "Importa tu propia imagen para sustituir el cartel fotográfico de Sinnoh. El cartel original es de 64 × 64; aquí se aceptan 64 × 64, 128 × 128 y 256 × 256.",
    "导入自定义图片，替换神奥野原市的拍照立牌。原版牌面 64×64，此处可替换为 64×64、128×128、256×256 3 种分辨率。"
  ],
  "kanbanModeTitle": [
    "Board assembly",
    "Montaje del cartel",
    "牌面拼装"
  ],
  "kanbanModeFull": [
    "Replace the whole image",
    "Sustituir la imagen completa",
    "整张替换"
  ],
  "kanbanModeFrame": [
    "Replace the frame picture only",
    "Sustituir solo la foto del marco",
    "只换画框内图片"
  ],
  "kanbanModeHint": [
    "Frame mode stretches the import into the 224 × 144 picture area. The frame, the stand and everything outside keep the original board, so its transparent parts stay transparent.",
    "El modo marco ajusta la imagen al área de 224 × 144. El marco, el soporte y todo lo de fuera conservan el cartel original, así que lo transparente sigue transparente.",
    "画框模式把导入图拉伸进 224×144 的图片区，外框、底座和框外一切保持原版牌面，原版透明的地方也保持透明。"
  ],
  "kanbanHolesTitle": [
    "Cut out the faces of the people behind the board",
    "Recortar las caras de las personas detrás del cartel",
    "抠出拍照板后方人物脸部位置"
  ],
  "kanbanHolesPositions": [
    "Character positions",
    "Posiciones de los personajes",
    "人物站位"
  ],
  "kanbanHoleLabel": [
    "Head position {n}",
    "Posición de cabeza {n}",
    "头部位置 {n}"
  ],
  "kanbanHoleSize": [
    "Hole diameter",
    "Diámetro del hueco",
    "洞口直径"
  ],
  "kanbanHoleHint": [
    "0–{n} px at this image resolution, 0 punches nothing. All four face positions share one diameter.",
    "0–{n} px en esta resolución, 0 no recorta. Las cuatro posiciones de cara comparten un diámetro.",
    "按当前图片分辨率 0–{n} px，0 表示不抠；四个脸部位置共用同一个直径。"
  ],
  "kanbanStats": [
    "Colours in the image",
    "Colores de la imagen",
    "图像颜色统计"
  ],
  "kanbanCounts": [
    "Written as {n} palette entries (index 0 is the transparent key).",
    "Se escriben {n} entradas de paleta (el índice 0 es la clave transparente).",
    "写入 {n} 个色板条目（0 号为透明键色）。"
  ],
  "kanbanExact": [
    "{n} colours — fits the 255-colour limit, nothing is reduced.",
    "{n} colores — caben en el límite de 255, no se reduce nada.",
    "{n} 色 — 未超过 255 色上限，无需减色。"
  ],
  "kanbanReduced": [
    "{n} colours detected — reduced to {m} automatically.",
    "Se detectaron {n} colores — se reducen a {m} automáticamente.",
    "检测到 {n} 色，已自动减到 {m} 色。"
  ],
  "kanbanEmpty": [
    "Import a PNG to see the exact indices and palette that will be written.",
    "Importa un PNG para ver los índices y la paleta exactos que se escribirán.",
    "导入 PNG 后这里会显示真正写进 ROM 的索引与色板。"
  ],
  "kanbanPick": [
    "Import signboard PNG",
    "Importar PNG del cartel",
    "导入牌面 PNG"
  ],
  "kanbanNative": [
    "Native face: 64 × 64, 16 colours, 2,048 bytes. Replacement: 256 × 256, 8bpp, 65,536 bytes.",
    "Cara original: 64 × 64, 16 colores, 2.048 bytes. Sustitución: 256 × 256, 8bpp, 65.536 bytes.",
    "原版牌面：64 × 64、16 色、2,048 字节；替换后：256 × 256、8bpp、65,536 字节。"
  ],
  "kanbanRemove": [
    "Remove this image",
    "Quitar esta imagen",
    "移除这张图"
  ],
  "kanbanApply": [
    "Apply",
    "Aplicar",
    "应用"
  ],
  "kanbanCollapse": [
    "Collapse",
    "Contraer",
    "收起"
  ],
  "kanbanPending": [
    "Imported — press Apply to keep it.",
    "Importado: pulsa Aplicar para conservarlo.",
    "已导入，点「应用」才会生效。"
  ],
  "kanbanApplied": [
    "Signboard applied.",
    "Cartel aplicado.",
    "已应用牌面。"
  ],
  "kanbanAppliedNote": [
    "Applied. It is written when you export the ROM.",
    "Aplicado. Se escribe al exportar la ROM.",
    "已应用，导出测试 ROM 时写入。"
  ],
  "kanbanAppliedBadge": [
    "Applied",
    "Aplicado",
    "已修改"
  ],
  "kanbanExportHint": [
    "The export writes a full ROM with the rebuilt archive. Keep the original file.",
    "La exportación escribe una ROM completa con el archivo reconstruido. Conserva el archivo original.",
    "导出会写出整份 ROM（含重建的压缩包），请保留原始文件。"
  ],
  "kanbanExport": [
    "Export",
    "Exportar",
    "导出"
  ],
  "kanbanExportLayer": [
    "What to export",
    "Qué exportar",
    "导出内容"
  ],
  "kanbanExportSize": [
    "Resolution",
    "Resolución",
    "导出分辨率"
  ],
  "kanbanLayerBoard": [
    "Board artwork (current)",
    "Cartel actual",
    "牌面（当前图）"
  ],
  "kanbanLayerOriginal": [
    "Original board",
    "Cartel original",
    "原始排面"
  ],
  "kanbanLayerWire": [
    "Wireframe",
    "Estructura",
    "线框"
  ],
  "kanbanLayerCharacter": [
    "Character",
    "Personaje",
    "人物"
  ],
  "templateOriginal": [
    "Original board example template",
    "Plantilla de ejemplo del cartel original",
    "原始排面示例模板"
  ],
  "templateWire": [
    "Wireframe example template",
    "Plantilla de ejemplo de estructura",
    "线框示例模板"
  ],
  "templateCharacter": [
    "Character placement example template",
    "Plantilla de ejemplo de posición del personaje",
    "人物站位示例模板"
  ],
  "cancel": [
    "Cancel",
    "Cancelar",
    "取消"
  ],
  "kanbanOverlay": [
    "Overlay the original board",
    "Superponer el cartel original",
    "叠加原始牌面预览"
  ],
  "kanbanWireframe": [
    "Overlay the wireframe range",
    "Superponer el rango de estructura",
    "叠加线框范围预览"
  ],
  "kanbanCharacter": [
    "Overlay the character preview",
    "Superponer la vista del personaje",
    "叠加人物预览"
  ],
  "kanbanCharacterTop": [
    "Character on top",
    "Personaje encima",
    "人物层置顶"
  ],
  "kanbanOverlayMissing": [
    "The reference layer failed to load.",
    "No se pudo cargar la capa de referencia.",
    "叠加参考层加载失败。"
  ],
  "liveHintKanban": [
    "Imports render with the exact RGB555 palette and indices written to the ROM; turn on the original-board overlay to see the built-in pristine board.",
    "Las importaciones se renderizan con la paleta RGB555 y los índices exactos que se escriben en la ROM; activa la superposición del cartel original para ver el cartel incluido.",
    "导入的图按真正写进 ROM 的 RGB555 色板与索引渲染；点「叠加原始牌面预览」可显示内置的原版牌面。"
  ],
  "kanbanPreviewNote": [
    "The preview never travels with the export; it is visual reference only.",
    "La vista previa nunca acompaña la exportación; es solo referencia visual.",
    "预览不会跟随一起导出，只提供视觉参考。"
  ],
  "platinumReady": [
    "Platinum ROM recognised. Town & Route Map and signboard edits are ready.",
    "ROM de Platino reconocido. El mapa de rutas y el cartel están listos para editar.",
    "已识别白金 ROM，可以修改城镇路线图和立牌牌面。"
  ],
  "hgssReady": [
    "HeartGold/SoulSilver ROM recognised. The Johto map is ready to edit.",
    "ROM de Oro HeartGold/Plata SoulSilver reconocido. El mapa de Johto está listo para editar.",
    "已识别心金/魂银 ROM，可以修改城都总图。"
  ],
  "errOpenRom": [
    "Open a supported Platinum ROM first.",
    "Abre primero una ROM de Platino compatible.",
    "请先打开一个受支持的白金 ROM。"
  ],
  "errPng": [
    "Choose a PNG file.",
    "Elige un archivo PNG.",
    "请选择 PNG 文件。"
  ],
  "errPngSize": [
    "PNG is too large (8 MB max).",
    "El PNG es demasiado grande (máximo 8 MB).",
    "PNG 太大（上限 8 MB）。"
  ],
  "errRefMissing": [
    "A reference layer failed to load. Reopen the page.",
    "No se pudo cargar una capa de referencia. Vuelve a abrir la página.",
    "参考图层加载失败，请刷新页面。"
  ],
  "errOriginMissing": [
    "The built-in original board failed to load. Reopen the page.",
    "No se pudo cargar el cartel original incluido. Vuelve a abrir la página.",
    "内置原始排面加载失败，请刷新页面。"
  ],
  "errEncode": [
    "PNG encoding failed.",
    "No se pudo codificar el PNG.",
    "PNG 编码失败。"
  ],
  "errExportSize": [
    "Unsupported export size.",
    "Tamaño de exportación no compatible.",
    "不支持的导出分辨率。"
  ],
  "errHeader": [
    "The exported ROM failed its header check.",
    "La ROM exportada no pasó la verificación de cabecera.",
    "导出 ROM 头部校验失败。"
  ],
  "errArchiveCount": [
    "The exported archive changed its entry count.",
    "El archivo exportado cambió su número de entradas.",
    "导出后压缩包条目数量发生变化。"
  ],
  "errReadback": [
    "The exported signboard does not read back.",
    "El cartel exportado no coincide al releerlo.",
    "导出的牌面回读不一致。"
  ],
  "errEntry": [
    "Export changed archive entry #{n}, which must stay untouched.",
    "La exportación modificó la entrada #{n}, que debe quedar intacta.",
    "导出改动了第 {n} 项（本应保持不变）。"
  ],
  "errCancelled": [
    "Cancelled — nothing was written.",
    "Cancelado: no se escribió nada.",
    "已取消，未写入。"
  ],
  "errLanguage": [
    "This ROM language is not supported for the signboard edit.",
    "El idioma de esta ROM no está admitido para editar el cartel.",
    "该 ROM 的语言不支持立牌替换。"
  ],
  "errRomSize": [
    "Unexpected ROM size or unit. A 128 MB Platinum ROM is required.",
    "Tamaño o unidad de ROM inesperados. Se requiere una ROM de Platino de 128 MB.",
    "ROM 尺寸/单位不符（需要 128 MB 的白金 ROM）。"
  ],
  "errNoArchive": [
    "This ROM has no Sinnoh map texture archive.",
    "Esta ROM no tiene el archivo de texturas del mapa de Sinnoh.",
    "这个 ROM 里找不到神奥地图贴图包。"
  ],
  "errArchiveShape": [
    "The map texture archive has an unexpected layout.",
    "El archivo de texturas del mapa tiene una estructura inesperada.",
    "地图贴图包结构异常。"
  ],
  "errNoTexture": [
    "This archive has no kao_kanban texture.",
    "Este archivo no tiene la textura kao_kanban.",
    "这个贴图包里没有 kao_kanban 纹理。"
  ],
  "errNoPalette": [
    "This archive has no kao_kanban_pl palette.",
    "Este archivo no tiene la paleta kao_kanban_pl.",
    "这个贴图包里没有 kao_kanban_pl 色板。"
  ],
  "errNoOpaque": [
    "The image has no opaque pixels.",
    "La imagen no tiene píxeles opacos.",
    "这张图没有不透明像素。"
  ],
  "errBoardSize": [
    "Unsupported board size {n}.",
    "Tamaño de cartel no compatible: {n}.",
    "不支持的牌面尺寸 {n}。"
  ],
  "errTex0": [
    "No TEX0 block in this map texture entry.",
    "Esta entrada de textura no tiene bloque TEX0.",
    "这一项贴图里没有 TEX0 块。"
  ],
  "townMapTitle": [
    "Town & Route Map",
    "Mapa de rutas",
    "城镇路线图"
  ],
  "townMapHint": [
    "Edit the Sinnoh map layers or the Johto full map, then export the ROM or a BPS patch.",
    "Edita las capas del mapa de Sinnoh o el mapa completo de Johto y exporta el ROM o un parche BPS.",
    "可以修改神奥的各层地图或城都总图，改好后导出 ROM 或 BPS 补丁。"
  ],
  "townMapEdits": [
    "Town map layers edited",
    "Capas del mapa de rutas editadas",
    "城镇路线图已修改层数"
  ],
  "townExportHint": [
    "Exports combine the town map edits with any signboard change. BPS patches apply to a clean ROM of the same game.",
    "Las exportaciones combinan los cambios del mapa de rutas con el cartel. Los parches BPS se aplican a un ROM limpio del mismo juego.",
    "导出的成品会把城镇路线图改动和立牌改动一起写入；BPS 补丁可以打到同版本的原版 ROM 上。"
  ],
  "errTownNoArchive": [
    "This ROM has no editable town map archive.",
    "Este ROM no tiene el archivo editable del mapa de rutas.",
    "这个 ROM 里找不到可修改的城镇路线图文件。"
  ],
  "errTownArchive": [
    "The town map archive has an unexpected layout.",
    "El archivo del mapa de rutas tiene una estructura inesperada.",
    "这个 ROM 的城镇路线图文件结构异常。"
  ],
  "errTownReadback": [
    "Exported town map entry does not read back.",
    "La entrada exportada del mapa de rutas no se lee igual.",
    "导出的城镇路线图数据回读不一致。"
  ],
  "errBpsRoundtrip": [
    "BPS patch verification failed.",
    "Falló la verificación del parche BPS.",
    "BPS 补丁校验没有通过。"
  ]
};
const locales = ["en","es","zh"];
export const tr = (key,lang="en") => rows[key]?.[locales.indexOf(lang)] ?? rows[key]?.[0] ?? key;
export const localized = key => Object.fromEntries(locales.map(l=>[l,tr(key,l)]));
