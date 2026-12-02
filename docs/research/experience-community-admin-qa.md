# Experience, community and administration owner-test QA

The later candidate is documented in [Experience follow-up QA and handoff](experience-community-admin-follow-up.md). This file records the first candidate.

## G0 · Baseline

**PASS.** This implementation is stacked on draft PR #12 at `2c8b2f40a34ee49aec51a2cabfeb4026da272f25`. Remote main was `f14aef764ec1e8ab499c4e198d702f8ee6f462e7` and was already an ancestor. Draft PR #13 at `84110fabafdac9cf095bda771ece2404f5987d78` supplied the research proposal retained in [catalog-ux-community-presets.md](catalog-ux-community-presets.md). The implementation branch is `chatgpt/experience-community-admin`. The two existing drafts and the canonical checkout were preserved.

Before editing the isolated worktree, `node scripts/add-community.mjs` merged 19 source entries. The baseline fixture run passed 64 Node tests with two Korean skips. The generated PR #12 catalog SHA-256 was `503852d4fca35adb0bed6f04b8d1549e93140303247d3a661dbe2d4c26f2e71f`. The export, agreement and verifier investigations remain in [PR #12 QA](development-batch-continuation-qa.md).

## G1 · Layout and persistence

**PARTIAL.** Desktop, half-width, tablet, 360×800, 412×915, 800×360 and 915×412 Chromium checks cover navigation, dimensions, ROM controls and rotation with a queued change. Existing browser coverage exercises EN/ES/ZH, local loadouts, same-origin reload, JSON portability, recovery, storage failure, and stale cross-tab edits. Named loadouts use the current browser profile and exact origin. A different port, hostname, protocol or browser profile gets its own storage. Export a JSON backup before changing origin. Opt-in queue recovery and review on a newly opened ROM remain distinct.

Only one decoded ROM and one active patch queue are supported. The top selector changes the library. It does not retain multiple mounted ROMs or restore ROM bytes. Owner acceptance remains open for Android native pickers, downloads and touch browsing.

## G2 · Catalog and set coverage

**PARTIAL.** Baseline and candidate each have 752 catalog payload files. All 751 assets match byte-for-byte, and generated `library.json` differs only by the explicit `experience` metadata. The catalog retains 43 item entries, 50 scenes, 286 visible platform designs and eight visible platform sets. Black/White platform QA still uses 34 members and 25 verified numeric groups. Cards show actual member coverage and distinct file counts. A set's coverage selector previews each configured member. A–G appears only on original IDs matching the numbered artwork naming scheme. Destination compatibility refers to the current selection and existing model resolver.

The browser tested show-all, combined design number/variant filters, reset, set coverage and per-member preview. Creator, source, selected, type, family, background motion, name and date sorting share the catalog filter. Sort stays within catalog groups. Explicit source metadata covers 13 entries. Dates for expanded sets come from repository commits `fad6845`, `e2c2cb6` and `271b934`. The final commit corrected member #04 in those sets and in the Pixel set. Legacy entries without dated evidence retain an unknown date. Author-reported testing is distinct from structural checks. Most-used ranking and a comprehensive evidence-backed compatibility taxonomy remain outside this candidate.

`experiments/export-batch/catalog-performance.cjs` compares the generated PR #12 catalog with the candidate using three fresh Chromium pages per viewport. The ZIP includes timings for two animation frames after catalog open, median frame timing across 24 scroll steps, and the post-GC JavaScript heap delta. Across-viewport scroll distances reflect the existing responsive grids. On the final run, desktop render time was 121.6 ms → 114.7 ms and the post-GC heap delta was 1.76 MB → 1.58 MB. At 412×915, render time was 107.2 ms → 103.8 ms and heap delta was 0.78 MB → 0.84 MB. Median scroll frames remained 16.5–16.7 ms. This measures a headless browser on the development workstation.

## G3 · Community and contributions

**PARTIAL.** Existing official presets and private loadouts retain their own views. A catalog of reviewed presets supports a maintainer-controlled featured flag, searchable metadata, revision identifiers, share links, JSON export, private copies and the existing merge/replace review flow. The owner build starts without newly approved community presets. The screenshot and browser test use an explicitly synthetic entry.

Separate export forms create a local JSON package for portable presets or one creator-owned or explicitly licensed Black/White Surf NSBMD for member 49. Local imports and archives use the existing private path. Preset submissions reject custom references, profile data, stock donors, ROM-derived Fly and stale or protected destinations. Model submissions enforce a 2 MiB limit, a fixed route, Nitro header and geometry validation, known stock SHA-256 matches and a disallowed Fly skeleton. Two distinct stock member digests were observed across members 49 and 54 in all 12 matrix fixtures. The currently loaded member is checked when available. Transformed or unrecognized ROM-derived copies may require human identification.

Moderators review contributor identity and rights on GitHub, inspect the model, explicitly stage an approved revision in a local IndexedDB draft, or record rejection. A reviewed preset can be featured or withdrawn locally. Submission payloads never publish automatically. GitHub issue attachments become publicly accessible when attached in this public repository. Use only material authorized for public redistribution. [GitHub attachment documentation](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files)

Creator asset intake currently covers the dedicated Black/White Surf model route. Multi-file creator asset intake and evidence-backed team in-game certification require further format-specific rules and reviewed evidence. Existing regional scopes remain in place. Author-reported status is shown for the catalog hash of the staged Surf model. The pipeline does not infer legal ownership from the file or a typed creator name.

## G4 · Dev administration

**PARTIAL.** About opens the developer tools. `?dev` opens that entry surface and `?dev=off` clears the previous local flag. The Asset Explorer link follows the same visibility state. The original category, library, platform, preset, private-pack and publish workflows remain available.

The website section validates versioned navigation groups, source/date metadata, reviewed presets and localized announcements. Configuration supports undo/redo within the open browser session. Metadata-only draft backups exclude binary payloads and credentials and include their base. A restored draft must still resolve required assets. Both GitHub publishing paths recheck write permission, read the branch at an exact SHA and refuse stale or non-fast-forward direct updates. Library drafts merge disjoint fields and flag overlapping edits. The pending PR is tracked separately from published content. Local draft writes compare their IndexedDB revision to avoid silently replacing a newer local save.

Mocked browser testing covered library draft direct publishing and submitting for review, plus authenticated origin, permission and conflict tests. A real GitHub PAT was never used in application QA. The existing My items publish path uses the same remote checks and additional structural validation. Bulk edits, full-draft binary recovery, whole-draft undo/redo, and richer specialized metadata editors remain incomplete.

## G5 · Local service and metrics

**PARTIAL.** `python3 local_service.py --db /tmp/rpm-local-qa.sqlite` starts the optional loopback service. It prints a synthetic invite and URL with `?local-service-test`. Use the About form to unlock. The protected resources include both developer modules, direct Explorer routes and the lab. Tests cover wrong, expired and revoked codes, logout, rate limiting, protected requests and cross-origin rejection. Codes and session tokens are stored as hashes. The HTTP session cookie is loopback-only, HttpOnly and SameSite Strict. Source in the public Git repository remains accessible. Printed test invites and the SQLite database are private to the local test and are excluded from the ZIP.

The service stores explicit synthetic BPS, NDS and GBA handoff events in SQLite, validates formats and UUIDs, deduplicates jobs, and prunes the seven-day window. Browser testing records one of each through the synthetic controls. Actual app exports and production traffic generate zero service events. The static launcher has no invite backend or shared metrics. Production deployment requires an owner-approved HTTPS host and private asset origin, access and revocation policy, privacy and opt-out decisions, reviewed submissions policy and lifecycle settings. The existing GitHub PAT never goes to this service.

## G6 · Export and feature regression

**PASS.** The export matrix ran all 15 non-empty feature subsets × two formats on 12 Black/White fixtures across English, Spanish, French, German, Italian and Japanese. All 360 passed. The candidate matched the previous NDS digests and BPS lengths. The verifier applies BPS and checks the rebuilt NDS, including occupied DSi data. The Node suite passed 70 with zero failures and two Korean skips. Prior tests remained intact. The skipped Korean cases `IRBK` and `IRAK` lack applicable fixtures and are outside the current write matrix.

The Chromium harness passed all 13 scenarios, including 11 prior scenarios and the responsive catalog/set and reviewed community/mocked publishing additions. Five FireRed sprite candidates passed patch and full output checks, including preservation outside the sprite span. The expanded German and Italian Black outputs were exercised through browser downloads. In-game rendering and the physical device picker remain owner acceptance checks. The core allocator and approved assets remain identical to PR #12.

## G7 · Handoff

**PASS.** A fresh extraction passed the checksum manifest, 13 fixture-independent tests and a Chromium smoke through the shell launcher. It rendered 286 designs and eight sets with local requests only. Windows has a launcher and was not a test platform. [Draft PR #14](https://github.com/haqzo/Rom-Patch-Manager/pull/14) targets the PR #12 branch. The ZIP includes the generated site, launchers, checksum manifest, a branch bundle, gate report, fixture-independent tests, matrix CSV/JSONL, Node/Python/Chromium logs, catalog manifests and screenshots. ROM files, exports, software credentials, test invites and private assets are excluded. Read `START-HERE.md` before launch. The handoff remains an owner test and is independent of main, production deployment and the version label.
