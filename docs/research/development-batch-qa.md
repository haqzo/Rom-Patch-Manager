# Development batch QA

Historical first handoff. The [continuation QA](development-batch-continuation-qa.md) supersedes its blocked allocation and integration results.

**PARTIAL**. Tested app and tooling commit `b71b573340043933ea521fb3ac6887777a80c984` on `chatgpt/export-loadouts-surf-batch`. Base `f14aef764ec1e8ab499c4e198d702f8ee6f462e7`. The branch uses the verified current GitHub main in an isolated checkout because the canonical checkout contains local work and the drive is mounted read-only. Source-of-record drafts #9 and #10 remain open at their original heads. [Issue #11](https://github.com/haqzo/Rom-Patch-Manager/issues/11), [draft #9](https://github.com/haqzo/Rom-Patch-Manager/pull/9), [draft #10](https://github.com/haqzo/Rom-Patch-Manager/pull/10).

| Gate | Result | Evidence |
| --- | --- | --- |
| G0 baseline | PASS | Input package 19/19 checksums, verified remote refs, baseline Node 22 suite 40 pass, 0 fail, 3 skip, baseline browser pages and downloads checked |
| G1 issue #11 | English PASS, broader gate BLOCKED | Baseline 28/60 English matrix cases passed, 32 failed. Final 60/60 passed. Other language/revision controls 52 pass and 8 safe refusals across 10 fixtures |
| G2 naming | PASS in Chromium | Named direct ROM and BPS downloads for BW and FireRed, desktop and emulated mobile. Four matched their baseline equivalents for identical selections. Native picker success, cancel and fallback exercised via API simulation |
| G3 loadouts | PASS in Chromium | Four-mod queue saved, restored and exported, portable JSON transferred, CRUD and merge/replace checked. Missing references, stock donor dependency, protected animation notice, quota failure and official overlay exercised |
| G4 Surf | Offline and browser PASS, gameplay NOT RUN | Five regenerated PNGs match the supplied pixels. All five imported, previewed, exported and round-tripped against the real FireRed stock block. Read-only asset checks for all five regions |
| G5 integration | PARTIAL | Final Node suite 53 pass, 2 fail, 3 skip, with both failures the expected allocator refusal on the German and Italian Black inputs. Seven browser scenarios passed including the baseline comparison. Original catalog manifest matched. Native gameplay and real-device Android checks remain open |

## Commands

- `node scripts/add-community.mjs` followed by `npm test` with `ROM_EN`, `ROM_WHITE`, `ROM_ES` and `ROM_PLATFORM_DIR` pointing to local files. Node 22.23.5. The two optional Korean fixtures and the optional already-modified Black fixture were skipped. The earlier sandboxed Node 24 run reported a nested-process permission error. The Node 22 baseline rerun with subprocess permission passed all 40 applicable tests.
- `node experiments/export-batch/matrix.mjs baseline <English Black> <English White>` from the baseline with the matrix harness. For the final code, use `verify` and include the remaining local language fixtures. The 60-row English CSV contains before/after evidence links. The JSONL records original hashes, changed-range summaries, FAT destinations, checks and output hashes for each run.
- `node experiments/export-batch/browser.cjs` with local HTTP servers, `ROM_EN`, `ROM_FR`, `RPM_URL`, `RPM_BASELINE_URL`, and optionally `PLAYWRIGHT_MODULE`, `CHROMIUM_BIN` and `RPM_EVIDENCE`. Chromium 159.0.8154.6 and Playwright 1.62.1, 1440 × 1000 desktop and Pixel 7 emulation. The final rerun included both web servers after an initial baseline comparison got a connection refusal. Device OS dialogs and native gameplay were outside the automation.
- `python3 experiments/surf-layer-research/generate.py --source app/regional/lapras-riderless.png --out <temporary directory>` and `node experiments/surf-layer-research/audit.mjs <local fixture paths>`. The PNGs were compared as RGBA pixels. Profile checks cover FireRed, Emerald, HeartGold, SoulSilver, Platinum and Black. An installed CTRMap was located, but no authoring or Gen IV write experiment was needed for the inspected route.
- `git diff --check` and a relative-path SHA-256 manifest of generated `app/library` after the normal community catalog build. All 752 files matched base and final. Manifest SHA-256 `4b5c50f976c20f330995df80a64a2e89df3210475801e1c4ffbba5d1f386155c`.

## Regression and limits

The four-pick Black output SHA-256 is `4300f4d73842cbf369b6031ceccfcab893a829205a24cc42d7acd736638cc96b`. Desktop and mobile Chromium downloaded identical output. Their BPS files were 3104784 bytes and produced that exact NDS. The offline four-pick output independently matched that hash. The default names and BPS metadata remained independent of the selected filenames.

The German and Italian Black sources have no suitable FF extent for the relocated archive. Related intentional refusals occur in the repository's existing platform tests at the individual growing-platform case in `tests/platform-real-rom.test.mjs:81`. The baseline suite verified mapped archives but did not check every occupied non-FAT byte. Existing assertions were retained. Exact locale control cases and baseline/after locations are in the packaged evidence. The German and Italian White fixtures passed their controls and combined exports. See [the allocator investigation](combined-export-allocation.md).

On the local CachyOS workstation, the raw four-pick builder had a median of 38.23 ms at baseline and 41.35 ms with the fix, in seven Node 22 invocations of the builder per checkout after an explicit GC. Peak process RSS was 856560 and 857640 KiB, respectively. This measures the builder only, independent of the browser and the BPS roundtrip.

The owner needs to verify visual and compatibility behavior in PokeMMO from separate copies. Unova splash and alternate regional routes remain research candidates. The verified FireRed write window stays 3072 bytes. The local package includes the animated-selection evidence, palette preview captures, a Git bundle and the validated experiment sheets.
