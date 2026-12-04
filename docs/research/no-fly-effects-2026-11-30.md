# Standalone Fly option — No Fly Effects (2026-11-30)

**Owner scope correction:** this is a new, standalone option in the Fly category: stock bird and stock flight motion without decorative line/flash draws. It is not a Lugia variant, not a global effects toggle, and must not modify existing Charizard, Rayquaza, sword, or future Fly designs. The earlier research archive proposed a composable effects mode; that UI/integration proposal is superseded by this instruction. No production implementation or release approved yet.

## Source and evidence
Source: No-Fly-Effects-Research-2026-11-30.zip, RESEARCH.md and evidence JSON/CSV. Offline audit: 12 regional Black/White ROMs, 183 members in a/1/1/5; all 28 audited relevant members byte-identical across those profiles. Korean raw bytes unavailable, not verified. All 60 stock model instances passed structural suppression/reversal checks. Three draw calls per stock model: exact material bird02_line, f_effect_a, f_effect_b (known aa: prefixes for Champion). Replace each verified two-byte SHP command (0x05 + mesh index) with two NOPs (0x00 0x00). Per ROM: 15 suppressed draws, 30 byte differences across five members, 178 members untouched, no archive size change. Retain bird02_bird_a, hero1, all textures, material/texture-pattern/skeletal clips and matrix commands. Stock BTP also animates hero1; do not strip it. Alpha zero alone is not reliable suppression (DS wireframe semantics / BMA can animate alpha). Offline parser results do not prove PokeMMO behaviour.

| Stock model | Member | Preserve BCA | Preserve BMA | Preserve BTP |
|---|---:|---:|---:|---:|
| Male take-off | 58 | 60 | 61 | 62 |
| Male landing | 66 | 67 | 68 | 69 |
| Champion take-off | 103 | 104 | 105 | 106 |
| Female take-off | 107 | 108 | 109 | 110 |
| Female landing | 111 | 112 | 113 | 114 |

Keep #25 HM background and #59 Fly background (plus sidecars #63/64) independent; neither is altered by this option. No #118 cave cut-in writes. Other custom-model audit results (five unique BMD0s, 13 draws, 26 bytes) are reference-only and do not authorize altering any custom model. Older DS ROM scans had no exact match to the stock BW models; GBA ROMs not scanned. Start with BW assets and observe all regions.

## Standalone option implementation proposal
- New Fly card: **No Fly Effects — Default Bird** (working title). Mutually exclusive with other Fly choices. Preserve existing library cards and defaults; no global effects control.
- Construct from verified stock model bytes, not whatever custom model is currently selected. Keep distinct trainer-phase models rather than copying one model into all five slots.
- On a ROM previously patched with a custom Fly bundle, avoid mixing stock model and incompatible retained animation: restore matching stock animation members as part of this choice when necessary, using verified compatible source/backup; otherwise block. Do not silently restore unrelated resources. Restore or switch away from this option by explicitly selecting another compatible complete bundle or verified stock.
- Strict parser/hash preconditions, exact matched draw count and retained bird/rider; validate unchanged textures, length, readback and BPS reapplication. Unknown inputs fail closed. No client edits or hooks.

## Independent gameplay test track
1. Clean BW baseline, record both take-off and landing.
2. Transparent HM/Fly backdrop only, reproduce remaining bird and white streaks.
3. **Standalone No Fly Effects — Default Bird**: stock bird with only three effect draw commands suppressed, original backgrounds intact.
4. Same new option plus independently selected transparent background; check that streaks disappear without removing bird/trainer or breaking travel.
5. Check male/female/Champion as accessible, Unova then Sinnoh/Johto and Kanto/Hoenn, client platforms as available; confirm travel, timing, clipping, crash/freeze, transition state, Cut/Strength and unrelated patches. If streaks remain, isolate background sources, do not broaden writes blindly.

Lugia/other Fly designs remain separate test tracks and unchanged. No CTRMap model conversion is needed for the stock-only suppression experiment. The source archive includes a read-only audit script and full numerical evidence; this document summarizes it and incorporates the corrected scope. Gameplay acceptance remains pending.
