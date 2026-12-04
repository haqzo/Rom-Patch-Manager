# RPM Texture & Appearance — owner-test checkpoint

**Experimental build — not a release candidate. Do not merge to main.**

Both Haqzo and MaToRiuKo should test the same Git commit. The branch-only workflow
"RPM texture owner-test (no deploy)" runs the existing npm tests plus the texture
experiments, generates the community catalog, verifies previews, runs a browser smoke test, and packages the app only if those steps succeed. There is no Pages
deployment and the workflow has read-only repository permissions.

## Launch

1. Download the same successful workflow artifact from GitHub Actions, or the
   pinned commit ZIP from draft PR #15. Extract it fully.
2. Run `python3 start-owner-test.py` (Windows: `py -3 start-owner-test.py`).
   In a repository checkout the launcher is under `experiments/texture-appearance/`.
3. Open http://127.0.0.1:18765/ if a browser does not open. Keep the terminal open.
4. Confirm the header says OWNER TEST. This origin is separate from the live site.
   ROMs are opened locally; do not upload ROMs, tokens or private assets.
5. Record the commit from COMMIT.txt or Git and the exact ROM family/language.

Publishing API writes are disabled in this branch; local Dev Mode drafts remain
testable. This guard must be deliberately removed in the final release review.
Do not use the production "Publish website" workflow on this branch.

## Available in this checkpoint

- Data-driven Surf appearance groups, with Mantine Normal/Shiny and Kyogre Normal/Big (separate geometry); local draft group editing. Mantine grouped Normal/Shiny card; Shiny asset is reconstructed using a 263,928-byte
  TEX0 block, matching the existing 433,216-byte full model. Existing IDs and
  full binary are retained for compatibility during the experiment.
- Independent Hide Wind Effect toggle, planned after model replacements, with
  final exported member verification; preview button. It fails closed for
  unsupported/overlapping ranges. The old stock-only option remains separate.
- Background builder: local session gallery of recent uploads; crop/contain/stretch,
  legal resolution, zoom, position, flip. Partial With Floor edits preserve 2-bit
  floor data. Full-size floorless 16- and 256-color structural checks passed.
- Dev Mode: choose two creator NSBMD files, inspect texture names and resolutions,
  compare exact layout, preview and download texture block.
- Personal loadout and workspace handling for the new Fly effect. Public presets
  with effect enabled intentionally rejected pending community policy and tests.

## Owner tests (repeat independently)

| Test | Expected |
|---|---|
| Mantine Normal then Shiny card | Correct thumb, selected model and rendered preview |
| Save/load Mantine Shiny | Old item ID retained |
| Charizard and Rayquaza, wind toggle off/on | Bird/player and animation unchanged; wind hidden |
| Vanilla Fly | All prefix textures hidden, or clear unsupported error |
| Flying Sword | Export blocked safely until overlap is resolved |
| Background upload on both templates | Crop/fit/stretch, flip, correct resolution |
| Replace only backdrop | Original floor unchanged |
| Both templates, exported NDS/BPS | No crashes; correct battle camera and floor |
| Switch between ROMs | Independent queued choices |
| Local Dev inspector | Exact match or explicit incompatible layout |
| Existing features | No lost previews, models, platform sets or export options |

## Known limitations

No full browser or PokeMMO gameplay validation yet; no live beta hosting.
New Lapras and other Shiny art, richer Extra Forms authoring, public image
gallery, direct PNG-to-model skin import, full Dev Mode catalog publishing and
public effect presets are not yet implemented. Korean and unverified regional
ROMs remain out of scope. Use clean ROM copies, not your only working copy.
The source audit is in experiments/texture-appearance; initial test reports are
structural evidence only.

## Visual refresh

The new charcoal/navy palette keeps RPM's cyan accent, models and categories. Desktop retains its ROM sidebar. On compact screens the ROM workspace is a drawer, and the catalog takes the entire width. Both Black/White and regional libraries share the same grid policy. Category navigation is a single horizontally scrollable strip on compact screens; there is no separate page selector. Existing selection and export semantics remain unchanged. The owner artifact includes browser screenshots for desktop, portrait, and landscape sizes. This is inspired by the documented PokeManager 10.0.0 navigation and card workflows, not copied assets or an integration. Exact 10.0.0 visual screenshots were inaccessible during this pass. Native Android validation and final theme approval remain pending.

## Combined beta checkpoint (Mato + approved redesign)
Main synchronized at 0350803, including FireRed palette fixes, rider template download and the original shiny lab. The shared branch now includes Mato's two PNG sets and four bindings (Kyogre Surf, Rayquaza Fly, Skyarrow Kyogre, Dragonspiral Rayquaza). Actual variant thumbnails are rendered lazily; existing thumbnails remain unchanged. Background form tabs select the appearance before the card assigns selected slots. Existing IDs and Mantine texture block remain. Initial encoder only supports 8-bit target slots; unknown/overlapping ranges fail closed. Browser tests exercise actual PNGs and all six distinct model binaries. Real-ROM and independent gameplay validation remain necessary. Do not publish from this branch. Hosted shared beta is still pending; use the workflow artifact or local launcher.
