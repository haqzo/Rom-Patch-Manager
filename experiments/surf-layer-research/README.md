# FireRed Surf layer experiments

See [research](../../docs/research/2d-surf-layering.md). Original diagnostic designs; Lapras derivatives based on Haqzo's existing riderless asset. MaToRiuKo's numbered sprite test motivated this work. Experimental only; not shipped.

Generate the five 64x96 PNGs from the repository root with Python 3 and Pillow:

    python3 experiments/surf-layer-research/generate.py --out ~/Downloads/RPM-Surf-Layer-Test

For each PNG open a fresh compatible FireRed ROM in RPM, select the custom Surf PNG importer, import the PNG, preview, export a separate .gba, and load it in PokeMMO manually. Keep the clean ROM and current Lapras unchanged. Do not combine experiments until individual tests pass. No ROMs distributed.

| Sheet | Purpose |
| --- | --- |
| 01-numbered | Full opaque frame, ID 1–6, corner marker; verify draw order, frame order, mirror and clipping |
| 02-grid | Transparent coordinate grid, 8 px intervals; map rider foot/body placement and clipping |
| 03-minimal | One opaque corner pixel per frame (empty sheets rejected by importer); identify independent water effects |
| 04-lapras-offset | Front/back shifted down 2 px, left-facing shifted left 2 px, east mirrors; no visible pixel clipped |
| 05-lapras-no-wake | Remove near-white (248,248,248) pixels below local y=20 only; isolate the baked white wake, preserve head/eyes |

Record ROM game code, revision, language, client platform, direction, standing/moving/turning, shore entry/exit, visible wake, foreground overlap, frame ID/flip, avatar outfit. Capture the original Lapras under matching conditions and compare. Test 03 first if specifically investigating wake; test 04 and 05 separately. If a separate ripple persists, identify that asset before attempting changes. No unsupported renderer manipulation.

Local validation: generated all five sheets with Pillow; visible colour counts 7,7,1,14,14. All binary alpha, 64x96, 3072 simulated 4bpp bytes using the RPM palette and tile order; offset retains opaque pixel count. No actual ROM export or gameplay verification yet. Site and main branch unchanged.
