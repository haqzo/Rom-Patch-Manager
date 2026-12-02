# Final website polish QA

This batch continues draft [PR #14](https://github.com/haqzo/Rom-Patch-Manager/pull/14) from `bc03e6a8f95c914698774a1bc5afb0cac6dcb004` on `chatgpt/experience-community-admin`. It applies the specified owner feedback through [Revision 3](https://github.com/haqzo/Rom-Patch-Manager/blob/chatgpt/catalog-community-design/docs/research/owner-feedback-final-polish.md). GitHub Pages remains the hosting target. Main, the version and credentials are unchanged.

## Navigation and catalog

Black/White, FireRed and inspection-only views use direct wrapping buttons. Presets & Loadouts comes first. Your Files is last where file imports are supported. Existing category order settings remain effective. Legacy navigation group definitions are retained for draft compatibility. The shared renderer keeps icon and text labels together, and FireRed’s Surf and palette notes stay in Surf/import and export context. The workspace uses a non-wrapping Active badge.

Battle Platforms and Backgrounds start collapsed. Groups show lazy representative thumbnails using existing assets, matching and total counts, and selection counts. Expand All, Collapse All, and Reset groups are available. The version 2 storage can retain legacy known collapsed choices, but legacy open-by-default state cannot identify an explicit open. Search expands groups with matches temporarily and clearing it restores the saved preferences. Complete sets sit first and retain their original previews and member comparisons. Existing protected battle slots and the Static / Animated filter are unchanged.

## Attribution audit

The authoritative `items.json` and `platforms.json` now credit Haqzo for the six specified complete sets and the 213 `platform-terrain-p*` designs. Catalog regeneration followed the ordinary `node scripts/add-community.mjs` pipeline. The comparison checked all IDs, names, descriptions, mappings, filenames, thumbnails and unrelated creator fields.

The full baseline includes six additional interactive catalog entries, `platform-indoor-p04a` through `platform-indoor-p04f`, with joint credit. They were introduced by `271b934` as a separate indoor correction and are outside the 219 specified IDs. Their joint attribution stays visible pending any separate ownership evidence. No battle scenes had a joint credit. Haqzo and MaToRiuKo remain the project’s co-creators. Creator, RPM affiliation and testing certification stay separate.

## Community and developer entry

An eligible single model imported in Your Files can populate the existing contribution form. Saved portable loadouts can open a dedicated submission form. Both require explicit rights attestation and run the existing validators. A small portable configuration is inlined in a bounded, prefilled GitHub issue URL. Larger loadouts and models use a validated JSON attachment with a prefilled issue. Manual export is available. The contributor signs in and creates the public issue on GitHub. No issue is created automatically and ordinary private imports remain local.

The maintainer inbox reads the latest 60 open public repository issues without a token and filters by the RPM submission marker. It validates inline configurations through the existing review workflow. For attachments, review and download from the GitHub issue, then import the JSON into the existing draft workflow. Approval stages locally. The existing direct publication and PR review workflows remain separate from staging. Inbox, submission and publication automation tests use fixtures or mocks. [GitHub attachment documentation](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files)

Open the site with `?maintainers=1` for the dedicated entry. It verifies the existing GitHub token against the named accounts and repository write permission. Legacy query and storage flags grant no access. There is no public developer control in About. With the optional loopback service, use `?local-service-test&maintainers=1` and unlock the local invite first. The static page is a visibility control. GitHub enforces write permissions server-side, public source remains accessible, and the optional loopback gate protects its own routes. It does not receive GitHub credentials.

## QA and owner checks

- **Export regression:** All 360 Black/White matrix cases passed across 12 fixtures. NDS digests and BPS lengths matched the previous candidate. All 751 catalog payload and preview files were byte-identical.
- **Automated regression:** The existing fixture suite passed 75 tests with two Korean fixture skips. Three new targeted Node tests passed. All 16 Chromium scenarios passed across the complete run and targeted reruns of corrected test selectors and expectations. The responsive check covers eight sizes, 125% and 150% effective zoom, and FireRed and inspection navigation. The browser test also checked private saved-loadout submission and the anonymous inbox with mocked GitHub responses.
- **Loopback:** Four Python tests passed. Chromium confirmed actual NDS, BPS and GBA handoff counts, opt-out and cancellation, and an invite plus mocked named GitHub account for developer access.
- **Package:** The ZIP includes the matrix, logs, screenshots and catalog comparison. Reproduction commands and the final commit are in START-HERE.md and SOURCE.txt. Physical Android, gameplay with the expanded German and Italian Black outputs, and FireRed Lapras alignment, wake, transitions and layers remain owner acceptance checks.
