# FireRed Surf · dedicated palette (regional, experimental)

Status: implementation notes for the "upload a 64 × 96 sheet, get a custom Surf" feature.
Everything below was measured on `BPRE` (FireRed, rev 1, 16 MiB, `rom[0xb2] = 0x96`).

## Why a palette step exists at all

`regional` originally only *mapped* the uploaded sheet onto the sixteen stock colours
(`spriteIndices(rgba, profile.palette)`). That keeps the ROM untouched outside the sprite
block, but it also forces every custom Surf into the stock brown/blue ramp, and it cannot
fix the failure we hit in testing: a fill whose colour is close to the field water
(`#4777DE`) disappears into the surface and the sprite reads as torn.

So export now has two modes:

- **stock colours** (old behaviour): map to the profile palette, write the sprite block only.
- **dedicated palette** (new default): build a palette from the sheet, write it next to the
  sprite, write the block, and leave everything else byte-identical.

## Addresses

| What | Value |
| --- | --- |
| Sprite block | `0x396B78`, 3072 B (6 frames × 512 B) |
| Frame table (untouched) | `0x3A556C`, six pointers of `0x200` |
| Palette slot | `0x35B9D8`, 16 × BGR555 (`index 0` is a placeholder, `1..15` are the colours) |
| Palette mirror | `0x35B9F8`, byte-identical copy, written together with the slot |
| Header checksum | `rom[0xBD] = -(sum(rom[0xA0..0xBC]) + 0x19) & 0xFF` (untouched: the block sits outside the header) |

`index k` lives at `0x35B9DA + (k - 1) * 2`, which is what the earlier probe found by
painting four blocks.

Only two pointers into the `0x35B000` palette bank refer to the Surf palette, and there are
exactly two byte-identical copies, so writing both copies stays inside the Surf sprite.
Two *further* identical palettes exist at `0x3EF2EC` and `0x3EF30C`; they are **not** touched
because the mirror search is limited to `paletteWindow` (64 bytes) around the profile slot
instead of scanning the whole ROM.

## Sheet contract

- native `64 × 96`, six `32 × 32` cells: three directions × two frames (`d / f / ty / tx / y / x`)
- alpha must be `0` or `255`
- at most 15 visible colours; over-limit sheets are reduced by weighted median cut and the
  UI reports `n → 15`
- no rider: the player is a separate object drawn above the Surf sprite

## Palette build

1. Count opaque colours, sort by luminance (dark → light) so the same colours always receive
   the same indices.
2. More than 15 → weighted median cut (weights `2 / 4 / 3` on `r / g / b`, same weights as
   `spriteIndices`) until 15 remain, then map each source colour to its nearest entry.
3. Write `index 1..15` as BGR555 at the slot and the mirror; `index 0` is left as-is.

## Water guard

Distance is plain RGB Euclidean distance to `#4777DE`. Measured in game:

| colour | distance | result |
| --- | --- | --- |
| `#6BA5E7` | 7.3 | invisible |
| `#4284C6` | 27.7 | invisible |
| `#4E8AC4` | above 40 | visible |
| `#7B4141` | 62.3 | visible |

Anything under 32 is flagged in the import panel, with a darker stand-in that keeps the hue.
Under 40 is marked fatal: that is the "cut in half" look.

## Export checks (all automated)

- exactly one stock block by anchor + `stockSha256`
- stock palette present at the slot before writing (a second patch of an already patched ROM
  is refused)
- every write verified byte-for-byte after the fact
- every byte outside the reported writes compared against the source: zero tolerance
- BPS round trip when exporting a patch

`tests/regional-surf-palette.test.mjs` covers these with `ROM_FIRERED=…`.

### Non-stock palette is overwritten

Surf is a single sprite: swapping the model always swaps its colours, so a palette that no
longer matches the baseline is not an error. The tester's dump was `BPRE · en · rev 0` while
the baseline here was captured from rev 1 — the sprite block matched, the sixteen colours did
not, and export used to stop there.

- `inspectGba` still reports `paletteStock` for diagnostics.
- `paletteTargets(src, spec, {allowCustom: true})` adopts the ROM's *own* palette as the
  reference, so the twin copies are still located and rewritten together.
- The regional UI always passes `allowCustom: true` when the dedicated palette is on: no
  prompt, straight overwrite. Stock-colour mode (checkbox off) still leaves the slot alone.
- Everything outside the sprite block and the palette copies stays byte-identical.

## Not covered yet

- Emerald keeps its own profile (`1536 B`, 3 frames, different palette, export disabled).
  Reusing one 64 × 96 sheet is fine — Emerald reads the left column of each direction — but a
  dedicated palette there needs that ROM's slot address first.
- Own-character Surf, direction order and Hoenn rendering are still unverified in game.

## 导入面板：实时预览与人物叠加

- 右侧 `实时预览` 画布按"实际写进 ROM 的色板 + 索引"渲染（不是原图），3× 放大、棋盘底、32px 网格线。
  取消 `写入冲浪专属色板` 时改用原版 16 色 `spriteIndices` 映射，画布同步重绘。
- `显示人物预览图` 勾选后把 `app/regional/rider-preview.png`（64×96，六格与冲浪同序）逐格叠加。
  叠加只发生在画布上，不进入 `buildGba`，导出结果与是否勾选无关。
- 人物图里的纯红参考线（252,5,5）**原样保留**，用来看格子边界；只有 alpha=0 被跳过。
  若人物图完全没有透明通道（整张不透明），则启用「纯白当背景」兜底（三通道>250 跳过），避免白块糊住坐骑；带 alpha 的图不启用这条，防止误伤白色高光。

### 冲浪列表的人物叠加

- 「冲浪」标签的筛选栏里有同一个 `显示人物预览` 勾选，勾上后每张卡片的六格缩略图都叠一层
  `app/regional/rider-only.png`（64×96、六格同序、透明底、无红线）。
- 卡片是 `<img>` 叠 `<img>`：两层同尺寸、同 `object-fit:contain`、同 4px padding，绝对定位对齐，
  像素化渲染，不重新生成图片，也不写进导出的 ROM。
- 点眼睛开的放大预览同样会叠（走 canvas 的 `overlayRider`），预览与卡片始终一致。
- 勾选状态存在 `localStorage['rpm.regional.riderOnly']`，刷新、换库后保持；隐私模式下退化为当次会话有效。
- 「实验性」标签只留给原版 `拉普拉斯 · 无骑手`；其余模型已进游戏实测，不再标注。

## 预置冲浪模型（models.json）

- `app/regional/models.json` 列出可选的 64×96 精灵：`{id, sprite, by, name:{en,es,zh}}`，`sprite` 相对 regional 目录。
- 载入时按 `buildPaletteLossy()` 现算色板（不存色板数据），选中即在导出时写专属色板，色板地址仍来自 profiles.json。
- 作者字段存原始 id（`MaToRiuKo`），中文界面经 `authorName()` 显示为 `白糖MaToRiuKo`。

### 闪光：同一索引图 + 第二块色板

- 每条模型可选 `shiny.map`：`[[[r,g,b],[r,g,b]], …]`，按「普通色 → 闪光色」成对列出，只列真正要变的色。
- 导出时索引图一个字不改，只把写进 ROM 的 15 色板换掉：3,072 B 的精灵块完全不动，色板仍是原来的 30 B 位置。
- 卡片上的「闪光」按钮是两态，状态存 `localStorage['rpm.regional.shiny']`（形如 `{"surf-latias":1}`），刷新、换库保持；
  隐私模式退化为当次会话。
- 缩略图、放大预览、导入页实时预览、导出四条路径共用同一个 `applyShinyMap()`，所以卡片上看到的就是导出的。
- 拉帝亚斯的闪光板读自闪光跟随图（6509-1 / 6509-2）：红阶四级换金阶四级，另有一个暖色点缀并入亮金，共 5 个槽位；
  其余 10 个（黑描边、灰阶、白胸、蓝点）两套字节级相同。
- 空 map 或非法条目直接抛错，不会静默发出半套色板（见 `tests/shiny-palette.test.mjs`）。
- 其余五条同法取自各自的闪光跟随图 dump，只动色相族的槽位，灰阶/白/描边一律不动：

  | 模型 | dump | 变动的槽位 | 换法 |
  | --- | --- | --- | --- |
  | `surf-starmie-2d` | 6218-3 | 9 / 10 | 与第 2 帧轮廓逐像素重合（343 像素），紫体→蓝、红核→深蓝、金边→粉，映射唯一 |
  | `surf-latios` | 6510-4 | 6 / 13 | 五级蓝身阶→五级绿阶，红眼点→琥珀 |
  | `surf-mantine` | 6355-4 | 7 / 13 | 四级蓝阶→更亮的青阶，灰腹三级折到闪光图身上唯一的灰绿加共用白 |
  | `surf-anorith` | 6476-3 | 3 / 13 | 绿身阶→沙金阶，其余 11 色（红翼、灰、白）两套完全相同 |
  | `surf-buizel-2d` | 6555-4 | 10 / 13 | 橙身阶→浅黄阶，深描边→橄榄，灰点保持中性 |

- 只有宝石海星能走逐像素配对（闪光图与切片某一帧 alpha 掩码完全相等）；其余四条轮廓不重合，按色相族内按亮度排序一一对位，
  对位后用「整帧平均色」跟 dump 复核：五条里四条平均色完全一致，泳圈鼬差 10.5/765（约 1.4%），肉眼不可分。

第二批 9 条（素材与闪光练习图来自 `E:\ROM补丁工具\冲浪模板\成品`，文件名是素材编号，编号 + `s` 是闪光参考图）：

| 模型 | 参考图 | 变动的槽位 | 换法 |
| --- | --- | --- | --- |
| `surf-haunter` | 4190s | 5 / 10 | 紫色身阶折到闪光三档紫，嘴部两色换蓝（闪光鬼斯通的蓝舌头） |
| `surf-kingler` | 4196s | 6 / 8 | 橙甲→橄榄绿，奶白腹与黑描边不动 |
| `surf-tangela` | 4211s | 3 / 9 | 三档青藤→绿，黑眼、红靴、亮边不动 |
| `surf-lanturn` | 4269s | 8 / 13 | 深蓝身阶→紫罗兰，金色灯球与触须保持金，暗金描边挪一档 |
| `surf-suicune` | 4374s | 7 / 13 | 紫身与鬃毛→蓝，青色冠→青绿，灰与白不动 |
| `surf-lotad` | 4399s | 7 / 12 | 荷叶与身体换青灰/紫罗兰，黄嘴保持黄 |
| `surf-surskit` | 4412s | 6 / 12 | 浅蓝身阶→深海军蓝，两处红色并入最深两档蓝，金冠不动 |
| `surf-metagross` | 4505s | 10 / 13 | 青甲→银灰阶，十字与爪→金 |
| `surf-kyogre` | 4511s | 5 / 14 | 五级蓝身阶→五级紫阶，红色纹与白斑不动 |

- 这 9 张参考图不保证是同一姿势，所以先按「闪光图对素材六帧做 ±3 像素平移搜索」找轮廓重合：7 条能完全重合（0 像素差），
  直接逐像素取色，映射唯一；鬼斯通差 87 像素、盖欧卡参考图是 64×64 两块拼图，这两条改用色相族内按亮度对位。
- 全部 9 条都用整帧平均色复核：8 条与参考图完全一致（差 0.0），盖欧卡差 10.4/765（约 1.4%，原因是参考图仅 382 像素、
  裁掉了部分外沿）。
- 测试里对每条素材钉了「真实色板顺序 + 动哪几个槽 + 新色值」，并额外断言 `map` 里的每个源色都确实存在于该图，
  写错一个色值会直接报「这条永远不会生效」。


## 火红两个修订版（1.0 / 1.1）的色板定位

站点原来把 Surf 色板钉在绝对地址 `0x35B9D8`，那是 FireRed **1.1**（`BPRE rev=1`）的位置。
FireRed **1.0**（`BPRE rev=0`）整块数据比 1.1 早 `0x70`（112）字节：精灵块在 `0x396B08` 而不是 `0x396B78`，
色板在 `0x35B968` 而不是 `0x35B9D8`。旧逻辑的精灵块是靠 anchor + sha256 搜出来的，所以 1.0 也能过；
但色板用绝对地址，在 1.0 上读到的是 30 个 `0x00` 的空白区，于是把「全 0 色板」当基准去找镜像，
±64 窗口内命中 116 份 → 触发 `Too many Surf palette copies; refusing to guess`。

现在色板基点由「搜到的精灵块」推导：

- `profiles.json` 增加 `blockOffset`（1.1 基线块起点 `3763064`）；
- `paletteBase(spec, blockStart)` 返回 `paletteOffset + (blockStart - blockOffset)`；
  与基线同址时返回值不变，1.0 自动落到 `0x35B968`；
- 派生出的基点若是全 0，报「该修订版找不到 Surf 色板」而不是去猜镜像；
- 两版都实测：1.1 命中 1 份镜像（+32），1.0 也是 1 份（+32），导出只写精灵块 + 两份色板（30 字节）。

版本判别看 ROM 头 `0xBC`：`0` = 1.0，`1` = 1.1。
