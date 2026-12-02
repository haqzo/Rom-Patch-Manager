# Development batch continuation QA

Owner-test candidate. The original base is `f14aef764ec1e8ab499c4e198d702f8ee6f462e7`. The app and test harness were verified on `chatgpt/export-loadouts-surf-batch` at `d4be2ba83a058932bdb9fbd948c51de61e894db9`. The canonical checkout remains isolated from the test checkout because the drive is read-only and has local work. [Draft PR #12](https://github.com/haqzo/Rom-Patch-Manager/pull/12).

| Check | Result |
| --- | --- |
| Full Black/White matrix | PASS, 360/360. All 15 choice subsets and two formats for 12 revision-zero fixtures in English, Spanish, French, German, Italian and Japanese |
| Node 22.23.5 | PASS, 64 pass, 0 fail, 2 skip. The two original failing platform tests now pass with their original assertions |
| Browser | PASS, 11 scenarios in Chromium 159.0.8154.6 and Playwright 1.62.1. Desktop and Pixel 7 emulation |
| Independent parser and client startup | PASS. ndspy 4.2.0 and local PokeMMO desktop revision 35119 loaded and recognized both expanded outputs |
| Original assets and controls | PASS. All 752 generated catalog files match the original baseline. The browser exercised original categories, visible cards and model previews, 34 member and 25 group views, design family filters, complete sets, original background cards, Dev Mode preset creation and grouped resource preview |
| Surf | PASS offline and in browser. Five PNGs regenerated identically and all import, export and BPS checks passed. The offset variant was recognized at desktop client startup. Runtime Surf layering and unsupported regional routes remain unverified |

## Fixtures and preservation

The two optional Korean tests (`IRBK` and `IRAK`) were skipped. Neither matching fixture was in the available local inventory and the app excludes Korean ROMs from export. The older already-modified Black case ran with a local reconstruction of its exact Mini Merry, No Battle Ground and Clean TM/HM preconditions on the original English Black. The historical modified file for that particular test was unavailable. The suite also exercised the distinct owner-modified `IRBO` file with CRC32 `8C32B831`, which already had an archive overlapping the DSi data. Both passed.

The German and Italian exports preserve all unrelated source bytes. The browser produced the same four-choice ROM hashes as the detached matrix and independent reader. Both were 271539200 bytes with capacity 12. The English four-choice output was identical to the first handoff. The unchanged standalone White Fly + HM positive control also passed. [Allocator evidence](dsi-allocation-follow-up.md).

The generated catalog SHA-256 manifest is `4b5c50f976c20f330995df80a64a2e89df3210475801e1c4ffbba5d1f386155c`. Built-in Lapras SHA-256 is `13e9357d4cf5f0ac54d0ee00edcd3ba769f0a4c6dd46e13fafbdd9a049e8d6fa`. The raw builder benchmark on the CachyOS host, with seven runs on the same English Black file per checkout, measured 40.35 ms median and 835504 KiB peak RSS on original main versus 44.72 ms and 833880 KiB on the candidate. This is separate from BPS processing and does not measure phone memory use.

Browser coverage included all four BW/FireRed export paths, Unicode, cancellation, stale-plan refusal, source-name protection, native picker simulation, fallback and disk-write failure, quota failure, cross-tab persistence, rename conflicts, warnings and merge/replace. A test harness race in the grouped explorer check was reproduced and corrected by waiting for module initialization before selecting a fixture. The full browser rerun then passed. [Implementation review](export-loadouts-implementation.md).

## Commands and evidence

- Build the site catalog with `node scripts/add-community.mjs`. Run `npm test` with local fixture variables `ROM_EN`, `ROM_ES`, `ROM_WHITE`, `ROM_PLATFORM_DIR`, `ROM_MODIFIED` and `ROM_MODIFIED_OTHER`. The reconstruction command is `node experiments/export-batch/already-modified-fixture.mjs <clean English Black> <new scratch NDS path>`. It refuses to overwrite an existing output.
- Run `node experiments/export-batch/matrix.mjs verify <local ROM paths>`. The packaged CSV includes the status of each case and links to JSONL rows with exact offsets, changed ranges, sizes and hashes.
- Run `node experiments/export-batch/browser.cjs` with a loopback app server, `ROM_EN`, `ROM_FR`, `ROM_GERMAN`, `ROM_ITALIAN` and both `RPM_URL` and `RPM_BASELINE_URL`. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_BIN` if using preinstalled tooling. Screenshots are written when `RPM_EVIDENCE` names a directory.
- Run `PYTHONPATH=<ndspy v4.2.0 source> python3 experiments/export-batch/verify-appended-rom.py <stock ROM> <exported ROM>` on each expanded four-choice image. The client startup proof uses the unmodified installed binary in a network-isolated temporary profile with read-only input ROMs and no session credentials.
- Run `python3 experiments/surf-layer-research/generate.py --source app/regional/lapras-riderless.png --out <temporary directory>`. Compare RGBA pixels before export. The regional audit and donor scan commands are in the [Surf research](2d-surf-layering.md).

Owner acceptance covers the physical Android browser and PokeMMO client with an expanded build, gameplay with both expanded languages, and FireRed Surf positioning, wake and layering. The desktop client startup was offline and did not enter gameplay.
