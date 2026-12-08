# Hoenn Terrain — owner-test 01

Status: private diagnostic; structural verification complete, PokeMMO gameplay unverified. Fresh branch based on main. Do not deploy or merge without owner approval. No app, workflow, version or release changes.

## Reference ROM
English Emerald BPEE revision 0, 16 MiB, CRC32 1F1C08FB, SHA-1 f3ae088181bf583e55daf962a92bb46f4f1d07b7. Keep ROMs, extracted art and ROM-derived binary patches local; none are included in this repository. Reference research: pret/pokeemerald, its tileset format, and the publicly documented Emerald overworld research. Private reference patches are not incorporated into the diagnostic designs.

## Verified resource layout
Primary general tileset descriptor 0x3DF704; compressed LZ10 graphics 0xDD5010 (original 8909 bytes, decoded 16384 bytes, 512 4bpp 8x8 tiles); palettes 0xDD4E10; metatile definitions 0x3960F0; attributes 0x3980F0. Decode palette indices low nibble first. Metatiles use 16 bytes each (eight tile entries).

## Local experimental variants
- Ground grass: tile indices 2, 3.
- Tall grass: 18, 19, 34, 35.
- Trees: 44, 45, 46, 47, 60, 61, 62, 63.
- Dirt paths: 267, 268, 283, 284.
- Water: 454, 455.
- Combined: all 20 distinct indices above.

These are deliberately obvious diagnostics, not finished visual designs. The private generator changes only selected nontransparent pixels, recompresses the original graphics block without relocating it, rejects oversized streams, validates the exact clean source, and verifies decoded graphics and IPS roundtrip. All six variants passed structural verification: no ROM size, pointer, map, collision, elevation, palette or behavior changes. Combined CLI export passed. Do not stack these independent patches: each targets the same compressed graphics block.

## Owner acceptance
Test in accessible Hoenn routes/towns, including walking through tall grass, behind trees, over paths, and viewing shorelines. Record map, client version, in-game season, time of day, screenshot, visibility and any anomalies. Water or other animated tiles may be replaced at runtime. A missing visible change is not proof the entire category is unsupported. Revert to a clean ROM if unexpected behavior occurs. No PokeMMO gameplay claims yet.

## Integration plan
After visual acceptance, establish a per-ROM terrain resource manifest, original/custom preview, separate selections, validated compatible complete collections, rollback and export verification. Expand to additional regions only after their resources are mapped and tested. Reuse shared owner-test packaging, with no production deployment, after explicit approval of protected app/workflow modifications under AGENTS.md. Existing texture appearance owner-test PR #15 is a reference, not a branch to merge blindly. The current lab and six diagnostic IPS files are supplied privately to the owners. Browser preview runtime could not be verified in the research environment due to navigation restrictions; CLI fallback is verified. Public release checklist: GitHub, PokeMMO forums, PokeMMO Manager.
