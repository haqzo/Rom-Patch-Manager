<h1 align="center">
  <img src="docs/branding/readme-header.png" alt="ROM Patch Manager — Haqzo & MaToRiuKo" width="760">
</h1>

Preview Surf rides, Fly models and battle environments in your browser. Save a new ROM or export a patch. Your files stay on your computer.

**Haqzo & MaToRiuKo · Windows, Linux and macOS · English, 简体中文 and Español**

[![Pages deployment](https://img.shields.io/github/deployments/haqzo/Rom-Patch-Manager/github-pages?style=flat-square&label=deployment)](https://github.com/haqzo/Rom-Patch-Manager/deployments) [![Latest deployment time](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.github.com%2Frepos%2Fhaqzo%2FRom-Patch-Manager%2Fdeployments%3Fenvironment%3Dgithub-pages%26per_page%3D1&query=%24%5B0%5D.created_at&label=latest%20deployment%20%28UTC%29&color=38c6e8&style=flat-square)](https://github.com/haqzo/Rom-Patch-Manager/deployments) [![Stars](https://img.shields.io/github/stars/haqzo/Rom-Patch-Manager?style=flat-square)](https://github.com/haqzo/Rom-Patch-Manager/stargazers) [![Open web app](https://img.shields.io/badge/app-open%20in%20browser-38c6e8?style=flat-square)](https://haqzo.github.io/Rom-Patch-Manager/)

[Open ROM Patch Manager](https://haqzo.github.io/Rom-Patch-Manager/) · [Quick start](#use-it) · [Library](#whats-in-it) · [Updates](#updates) · [Deployments](https://github.com/haqzo/Rom-Patch-Manager/deployments) · [Report an issue](https://github.com/haqzo/Rom-Patch-Manager/issues)

## Use it

| Game | Support |
| --- | --- |
| Pokémon Black / White | Main editing and export workflow. English, Spanish, French, German, Italian and Japanese files were checked offline. Korean exports are unverified. |
| FireRed | Experimental Surf support. Save as `.gba` or `.bps`. |
| Other regional tools | Use for inspection where writing remains unverified. |

1. [Open the app](https://haqzo.github.io/Rom-Patch-Manager/) and select **Open ROM**. Start with your own clean Black or White `.nds` file.
2. Choose a category and select a model or drop in your own files.
3. Preview the changes in 3D and compare them with your original.
4. Choose **Save new ROM (.nds)** or **Save patch (.bps)** and pick a new filename. Keep the original ROM.

![ROM Patch Manager — example Surf library layout](screenshots/1.1.0/app-7-rom-open.jpg)

<!-- showcase-refresh-2026-12-05 -->

<details>
<summary>Install the web app or run it offline</summary>

- **Chrome / Edge:** click **Install app** (top right, or the install icon in the address bar). It becomes a normal
  app with its own icon. It works offline and updates itself.
- **Firefox:** bookmark it or pin the tab.
- **Already used it before?** Press **Ctrl + Shift + R** once after an update.

**Offline without the website:** [Download the source ZIP](https://github.com/haqzo/Rom-Patch-Manager/archive/refs/heads/main.zip) and run
`Rom Patch Manager.bat` (Windows) or `./start.sh` (Linux / Mac). Needs Python 3.

No ROMs are included or distributed — you need your own.

</details>

## What's in it

| Category | Options |
|---|---|
| **Surf** | Grouped ride models with Normal/Shiny and other supported variants, including MaToRiuKo's collection and Haqzo's Wailmer, Lapras Paddle (with saddle), Wailord and Gyarados (all four tested in PokeMMO). |
| **Fly** | Complete take-off + landing sets, Legendary Fly — Rayquaza (Normal/Shiny), and an independent Hide Wind Effect for compatible models. |
| **Battle backgrounds** | Pokéwood stages, Black 2 base fields, legendary-themed and community environments, seasonal scenes, complete sets, and **make your own from pictures**. Some imported scenes remain experimental. |
| **Battle platforms** | 287 registered platform models (286 visible designs) and complete sets, including Transparent Discs, Pixel Battle Grounds and Pixel Terrain Expanded A–F. Select individual model numbers or verified stage groups, mix assignments, and preview in 3D. |
| **TM / HM / Fly backgrounds, Title screen, Overworld** | Clean backgrounds, title-screen showcases, monuments |
| **Your files** | Your own `.nsbmd` / `.nsbca` on Surf, a battle type, all platforms, Fly or any archive entry; **map textures** (one area `.BTX0` or a whole map pack `.narc`) |

![The new Surf models](screenshots/1.1.0/new-surf-models.png)

### Battle Platforms customization

Battle Platforms now uses the same destination cards, full-width grids and searchable library as Battle Backgrounds. Select any of the 34 model members (or one of 25 groups when the ROM lookup validates), then apply an individual model or a complete set. Preview and Clear are separate actions. Open a ROM to see its locally rendered platform models; the original ROM is never changed. No Battle Ground remains available to existing legacy presets, not as a new public selection. Keep Current preserves the loaded model; Restore Stock requires a verified compatible clean ROM.

The player and opponent share a model in ordinary vanilla Black/White battles. PokeMMO environment mappings are still unconfirmed. Twelve regional Black/White profiles have passed structural/export checks; Korean profiles and in-game mappings remain unverified. [Implementation and QA evidence](docs/research/battle-platform-selector.md#17-qa-correction-02--shared-battle-backgrounds-layout).

![Battle Platforms and Battle Backgrounds comparison](docs/research/battle-platform-qa02/desktop-destinations.png)

### New in 1.1.0

**Pixel battle grounds** — 15 pixel-art grounds with real 3D grass, rocks and snow. The set puts the right ground
in each of the 34 platform slots: grass on grass routes, water on water, autumn and winter versions for the seasons,
caves, snow, sand, bridges, buildings …

![All 15 pixel battle grounds](screenshots/1.1.0/pixel-battle-grounds-all-15.png)

**Make your own battle background from pictures** (MaToRiuKo's template swap, from his romtool 1.2.24).
Pick battle types, pick a template (*floor + backdrop* or *one full picture*), choose your pictures, preview, add.
Only the textures change; the 3D model stays exactly as MaToRiuKo built it.

![Make your own background: floor + backdrop, previewed in 3D](screenshots/1.1.0/app-10-make-your-own-preview.jpg)

**Map textures** (MaToRiuKo's map packages, a/0/1/4). Drop a single area `.BTX0` — the area number is read from the
file name (`…_4_62_VillageBridge.BTX0` → #62 Village Bridge, 282 named areas) — or a whole map pack `.narc` and press
**Replace the whole archive**. Same-size (or smaller) entries are written in place, so patches stay small.

**Library filter** — search by name or creator on every tab.

**Dev mode** — dedicated maintainer entry (`?maintainers=1`) for Haqzo and MaToRiuKo, using their existing GitHub credentials and repository write permission. Local drafts, category and asset management, community review, and publishing remain available. Public source remains accessible; GitHub enforces actual write permissions.

<details><summary>More screenshots</summary>

![Battle backgrounds library](screenshots/1.1.0/app-4-battle-library.jpg)
![Make your own — template section](screenshots/1.1.0/app-9-make-your-own-filled.png)
![Battle Platforms library and complete sets](docs/research/battle-platform-qa02/desktop-library.png)
![Fly](screenshots/1.1.0/app-2-fly.png)
![Title screen](screenshots/1.1.0/app-5-title-screen.png)
![Map textures](screenshots/1.1.0/app-11-map-textures.jpg)
![Dev mode — one model per platform slot](screenshots/1.1.0/app-12-dev-mode.jpg)
![Wailmer surfing in PokeMMO](screenshots/1.1.0/ingame-wailmer-surf.jpg)

</details>

## Updates

[Full changelog](CHANGELOG.md)

<details>
<summary>December 5, 2026 · Appearance and battle library showcase</summary>

The December 5 update expands the customization library and brings appearance switching directly into model cards.

- **Normal / Shiny:** switch supported Surf and Fly models and selected legendary battle backgrounds without browsing separate cards. Includes Kyogre, Groudon, Starmie, Mantine, Dudunsparce, Mega Charizard X and Rayquaza where supported; Minecraft Boat has wood variants.
- **Battle backgrounds:** 56 Pokéwood stage variants and 35 Black 2 base battle field models, grouped by stage or field. Black 2 supplies assets for Black/White customization; it is not a new supported PokeMMO ROM. One unusable Pokéwood scene is archived. For these imported scenes, battle view 30 or lower is recommended.
- **Fly:** independent Hide Wind Effect alongside supported custom Fly models, including Shiny Rayquaza. Unsupported combinations may be rejected rather than written.
- **Background creator:** use local images with a template, adjust fit and positioning, and preview before applying.
- **Regional Surf:** expanded FireRed sprite library with appearance variants; regional export and in-game behavior remain experimental.
- **Catalog and workflow:** grouped cards update the selected appearance, the battle list preserves scroll position, and the catalog audit checks source entries, model and animation files, variant references and repeatable rebuilds.

The December 5 production build registered **146 battle scenes (including archived entries), 607 library files and 480/480 required previews**. Its automated test run reported 72 passed, 0 failed and 24 skipped. These are build checks, not blanket gameplay certification. See the [production deployment](https://github.com/haqzo/Rom-Patch-Manager/actions/runs/47524608723).

### New battle environment showcase

| Pokéwood — Red Fog Of Terror | Pokéwood — Full Metal Cop |
|---|---|
| ![Red Fog Of Terror](app/library/previews/bg-pkwd-field02.jpg) | ![Full Metal Cop](app/library/previews/bg-pkwd-field10.jpg) |
| **Black 2 — Battle field 02** | **Black 2 — Battle field 04** |
| ![Battle field 02](app/library/previews/bg-bw2base-bg02.jpg) | ![Battle field 04](app/library/previews/bg-bw2base-bg04.jpg) |
| **Skyarrow Bridge & Kyogre** | **67 Restaurant** |
| ![Skyarrow Bridge and Kyogre](app/library/previews/bg-skyarrow-kyogre.jpg) | ![67 Restaurant](app/library/previews/bg-67-restaurant.jpg) |

Explore the full interactive library on the [live website](https://haqzo.github.io/Rom-Patch-Manager/). Thanks to MaToRiuKo, Haqzo, YOKA and all community creators and testers.

</details>

<details>
<summary>More changes in 1.2.0</summary>


- Separate responsive categories and a multi-ROM workspace with up to six file references per tab, separate queues and one active decoded ROM.
- Personal loadouts, JSON sharing and featured official presets; named loadouts remain on the same browser origin.
- Battle Platforms and Battle Backgrounds start collapsed with representative previews, counts and search expansion. Complete sets support member comparisons, and backgrounds can be filtered by motion.
- Submit eligible creator assets or portable loadouts through a prepared public GitHub issue; maintainers review before publishing. Private imports remain local. Community assets have not been tested in-game by Haqzo or MaToRiuKo unless explicitly certified.
- Dedicated maintainer entry and expanded administration, with the original GitHub publishing credentials and workflow. Public source remains accessible; the optional local service is not a public statistics or hosting service.
- Safer combined exports and custom filenames.

See the [final QA report](docs/research/final-polish-qa.md) for the automated evidence and outstanding physical-device/gameplay checks.

</details>

## How it works

- **Supported Black/White ROMs**, clean or already modified where validation succeeds. Files are found through the ROM's own file table (`a/0/7/5`, `a/0/1/1`, `a/1/1/5` …).
- **One choice = one complete feature.** Legendary Fly is one bundle of all 11 files; a battle scene keeps its model
  and skeletal animation together; Surf only ever touches `a/0/7/5 #49`.
- **Battle platforms:** select stage groups or raw members #0–33, then apply a model. An override can keep the loaded model or restore stock from a compatible verified clean ROM. Ordinary vanilla Black/White battles share one model across both sides. Environment names remain unconfirmed until observed in PokeMMO. See the [Battle Platform Selector test and gameplay handoff](docs/research/battle-platform-selector.md#14-implemented-feature-branch).
- **3D previews:** free rotation, 4 views, animations, *compare with what's in your ROM*, export the raw model.
- **Export:** every replaced entry is read back after the build, and the `.bps` is re-applied to confirm it rebuilds
  the same ROM. Entries that keep their size (or shrink) are written in place.
- **Size meter**: warns above 25 MB of extra data (MaToRiuKo tested 24.8 MB loading fine in game).

## Making your own models

Read [docs/custom-models.md](docs/custom-models.md). Short version: convert with
`tools/model-pipeline/model2surf.py` (X/Y, Sun/Moon Poké Ride, Platinum, Scarlet/Violet models), export with
**CTRMap-CE** (textures: *High Color* + *Serialize as Lookup Table*), test in PokeMMO, then add it with
**Your files**. Never hand-write `.nsbmd` files — PokeMMO only accepts CTRMap-made ones.

<details>
<summary>Repository layout and testing</summary>

## Repository

```
app/                 the whole tool = the website (static files; published by .github/workflows/pages.yml)
  core/rom.js        NDS / NARC / BPS
  core/plan.js       picks → writes, overlap + size checks, "what's installed" scan
  core/bgtemplate.js MaToRiuKo's battle-background template swap (port of romtool bgtemplate.py)
  core/nitro/        BMD0/BCA0/TEX0 parsing + posing (compiled from vendor-ts/)
  dev.js             dev mode (?dev): My items, packs, platform builder
  dev-library.js     dev mode: library / categories / presets editor, publishing
  core/edits.js      applies library-src/community/edits.json (site build + dev preview)
  viewer.js          WebGL preview
  i18n.js            English / 简体中文 / Español
  data/mapnames.json the 282 map-texture areas (from MaToRiuKo's romtool)
  library/           library.json + files/ (raw creator files) + previews/
library-src/community/  Haqzo's models, battle grounds and MaToRiuKo's templates (merged by scripts/add-community.mjs)
tools/model-pipeline/   model2surf.py, make-grounds.py and friends (see docs/custom-models.md)
screenshots/         release screenshots
tests/               automated checks (synthetic ROM + optional real-ROM builds)
docs/                custom models, dev mode, MaToRiuKo's resource notes
```

```bash
npm test                                                # library + logic + synthetic-ROM checks
ROM_MODIFIED=… ROM_EN=… ROM_ES=… ROM_WHITE=… npm test   # plus real-ROM builds (ROMs are never in the repo)
```

</details>

## Credits

- **MaToRiuKo** — models, battle backgrounds, the battle-background templates, map packages, resource research and
  the original romtool.
- **Haqzo** — the tool, the library, new Surf models and the Pixel Terrain and pixel battle grounds.
- **YOKA** — Blue PVP Battle Field (community upload).
- **CTRMap-CE** by HelloOO7 and contributors — the model exporter every working custom model goes through.
- Source models for the new Surf rides come from Pokémon X/Y and Sun/Moon via The Models Resource.
  Pokémon and all related models are © Nintendo / Game Freak / The Pokémon Company.

Only use creators' mods with their permission. No ROMs are included or distributed.

---

**More from Haqzo**  
[Better Default](https://github.com/haqzo/better-default) · [Companion](https://github.com/haqzo/PokeMMO-Companion) · [Theme Extensions](https://github.com/haqzo/Haqzos-Theme-Extension) · [Better Items](https://github.com/haqzo/better-items-) · [Mixed ROM Patch](https://github.com/haqzo/No-Battle-Ground-Clean-TM-Background-Mixed-ROM-Patch)
