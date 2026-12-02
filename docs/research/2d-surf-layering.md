# 2D Surf sprite layering and regional research — 2026-12-02

## PokeMMO observations
Credits: Haqzo (existing riderless Lapras and in-game screenshot), MaToRiuKo (numbered sprite experiment, recording and layer observation).
Haqzo's FireRed screenshot shows a visible replacement Lapras with the player and cosmetics drawn over it; alignment needs adjustment. Mato reports that the canvas is large but the Surf sprite remains underneath the character. The supplied 3.86-second numbered-sprite recording was reviewed: opaque square frames extend around the player, side frames mirror, and the player remains visible in front of the squares during the sampled directions. North-facing coverage and all exact frame timings remain unverified. No private chat screenshots, videos, ROMs or dumps are included here.

## Native layout, separate from PokeMMO
| Family | Asset | Stored frames | State |
| --- | --- | --- | --- |
| FireRed / Kanto | graphics/object_events/pics/misc/surf_blob.png; unique 3072-byte stock block matched by SHA-256 in RPM | 6 x 32x32, 4bpp | replacement visible in PokeMMO; experimental |
| Emerald / Hoenn | graphics/field_effects/pics/surf_blob.png; 1536-byte stock block | 3 x 32x32, 4bpp | native profile only; RPM write disabled |
| HGSS / Johto | a/1/0/3 member 86, 169-member archive, 2204-byte native model | BMD0 candidate | exact ROM/member profiles offline verified, client route not verified |
| Platinum / Sinnoh | data/mmodel/fldeff.narc member 81, 201-member archive, 2824-byte native model | BMD0 candidate | exact ROM/member profiles offline verified, client route not verified |
| Black/White / Unova | a/0/7/5 member 49, splash candidate 54 | 3D model | established replacement path; splash usage outside Unova unverified |

FireRed PNG input is 64x96 RGBA, left/right columns are frames A/B, rows south/north/west. Native animation indices 0/1 south, 2/3 north, 4/5 west; east mirrors west. Original FireRed animation commands use 48 ticks per frame; Emerald uses a single image per direction. PokeMMO timing is not established by native code. Each frame is 16 8x8 tiles, 512 bytes, 4bpp, low nibble first. Only palette indices 1–15 may be opaque. The existing RPM profile matches the stock block by digest and remaps image RGB to its fixed palette with weights 2/4/3 for R/G/B. Do not equate imported PNG colours with in-game colours.

Both native GBA games create a distinct Surf field-effect sprite at subpriority 150 and update its direction, position, bob and OAM priority based on the player. This is native code, not PokeMMO source. A ROM graphics replacement cannot alter a fixed client compositing order. Increasing canvas beyond 32x32 or changing native executable instructions is not a justified path. A true foreground layer would require proof of a separate client-loaded foreground asset/metadata or official client support; do not modify client code, executable ROM logic, or use runtime hooks. Prefer direction-specific silhouettes that appear to seat the rider without occluding them.

## Existing Lapras audit
Current approved app/regional/lapras-riderless.png is 64x96 RGBA, 14 visible RGB colours, binary alpha. Frame bounding boxes (left, top, right-exclusive, bottom-exclusive): (3,6,30,28), (2,6,29,28), (3,6,28,29), (4,6,29,29), (4,5,29,31), (4,5,30,31). It already uses most width; do not blindly upscale it. White wake pixels (248,248,248) are baked into the artwork. Other separate PokeMMO water effects may also exist. Removing the baked wake is a controlled test, not evidence that the game has no other ripple.

## Experiments and acceptance
See experiments/surf-layer-research/README.md and generate.py. Five original diagnostic/derived PNGs; baseline remains untouched. Locally validated dimensions, binary alpha, 1–15 visible colours, weighted mapping and 3072-byte simulated encoding for each; offset preserves all opaque pixels. Not ROM-patched or in-game verified here. No new ROM language compatibility claims: FireRed's existing exact stock-block match is required; Emerald, Platinum and HGSS stay inspection-only. Test each variant from a clean compatible ROM separately, retain baseline, compare north/south/east/west, start/stop, shore/water transitions, costumes, and wake. For Gen IV first trace candidate via a reversible, clearly distinct model authored through CTRMap-CE; do not enable export until actual client consumption confirmed. B2W2 is not a released PokeMMO region.

## References
- RPM app/regional/core.js, profiles.json, ui.js; docs/research/regional-dev-beta-v8.3.md; docs/HANDOFF-CHATGPT.md (existing asset map).
- https://github.com/pret/pokefirered/blob/master/src/data/field_effects/field_effect_objects.h — frame table, 32x32 OAM, east flip.
- https://github.com/pret/pokefirered/blob/master/src/field_effect_helpers.c — FldEff_SurfBlob, UpdateSurfBlobFieldEffect, SynchroniseSurfAnim/Position.
- https://github.com/pret/pokeemerald/blob/master/src/data/field_effects/field_effect_objects.h — three frames.
- https://github.com/pret/pokeemerald/blob/master/src/field_effect_helpers.c — separate sprite, synchronization.
- https://ds-pokemon-hacking.github.io/docs/generation-iv/resources/sprite_locations/pt-sprite_locations/ — native Platinum overworld player Surf entries 159/160 in data/mmodel; distinct from candidate fldeff.narc member 81; no evidence of PokeMMO use.

## Batch verification

The five experimental PNGs in `experiments/surf-layer-research/png` regenerated pixel-for-pixel against the unchanged published Lapras. Chromium exercised RPM's regular FireRed PNG importer, palette-mapped preview and both GBA and BPS exports. Each result matched the unmodified stock profile for `BPRE` rev 1 CRC32 `84EE4776`. The output differed only within the 3072-byte block at `0x396b78`. Applying each BPS to its source produced the exact GBA download. The browser also rejected an invalid PNG and retained the selected asset. See the accompanying QA report for hashes and preview captures.

Local read-only audit confirmed Emerald `BPEE` rev 0, HG `IPKE` rev 10, SS `IPGE` rev 10, Platinum `CPUE` rev 10 and Black `IRBO` rev 0. Emerald matched its 1536-byte three-frame stock block. HGSS matched `a/1/0/3` member 86 and Platinum matched `data/mmodel/fldeff.narc` member 81. Black had model member 49 and splash candidate member 54. `audit.mjs` checks those exact profile matches on local files. The Emerald, HGSS and Platinum routes are inspection-only.

For owner gameplay review, compare the released artwork, offset and reduced-wake sheets on the same compatible FireRed source and avatar. Use the minimal and numbered designs to check independent ripple effects and direction and layer behavior. A later Gen IV diagnostic needs a creator-authorized CTRMap-CE model with an unmistakable silhouette, tested only through a reversible owner-side experiment. An Unova splash candidate should be assessed independently of replacing model member 49. No client renderer depth or new regional write route has been verified.

## Donor comparison and import review

An exact scan across English White `IRAO` r0 and Black 2 `IREO` r0 reused stock Black `IRBO` r0 members as references. White has byte-identical members 49 and 54 at the established `a/0/7/5` path. Black 2 has one exact match for the 1052-byte splash candidate at `a/0/7/4` member 54. No exact match for the 2628-byte Surf model member 49 was found in the Black 2 NitroFS NARCs. This is donor evidence. The client route and foreground behavior still require in-game observation. Run `node experiments/surf-layer-research/compare-ds-donors.mjs <Black> <White> <Black 2>` on local ROMs.

A filename-only scan of the installed base resource ZIP and the available official sprite dump ZIPs found no entries named for a distinct surf, splash, ripple or water-wake asset. The scan cannot rule out unnamed or differently named resources. FireRed import now checks its fixed PNG header and dimensions before attempting to decode the image. Existing pixel assets and palette mapping are preserved.

The stock-block-preserving offset variant also loaded as `BPRE v1.1` in the isolated offline desktop client revision 35119. In-game placement, mirroring, independent wake and layering remain owner tests.
