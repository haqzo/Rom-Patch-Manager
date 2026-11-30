# Generation IV ROM expansion — initial Surf research (2026-11-30)

Research only, not a production feature. 24 actual ROMs opened: 21 Gen IV profiles (seven per game), two English BW, one Italian Black. All archive reads, header CRCs, named FNT/FAT bounds and top-level NARC walks passed. 8,494 named files, 6,528 NARCs indexed. This does not certify cartridge authenticity or PokeMMO compatibility. No ROM binaries distributed. Korean excluded per owner. BW2/GBA deferred. Lugia and standalone No Fly Effects remain separate tracks.

## Profile identities

US and European English have the same game code for each Gen IV game but different revision bytes (0 and 10). Do not use the game code as the sole profile key. Every Gen IV file is 128 MiB.

| Language | Platinum code / CRC32 | HeartGold code / CRC32 | SoulSilver code / CRC32 |
|---|---|---|---|
| US English rev 0 | CPUE / 9253921D | IPKE / C180A0E9 | IPGE / D8EA6090 |
| EU English rev 10 | CPUE / 71ACA63A | IPKE / B64A5EFB | IPGE / 968CDE08 |
| German rev 0 | CPUD / 7567561E | IPKD / 8967E6B8 | IPGD / 94E4A5B5 |
| French rev 0 | CPUF / 47E06B95 | IPKF / 5BB32905 | IPGF / 36D0A539 |
| Spanish rev 0 | CPUS / 3D3B16DE | IPKS / 84E882FF | IPGS / B23A44E3 |
| Italian rev 0 | CPUI / E589A2C4 | IPKI / 2646AE79 | IPGI / 0041AE66 |
| Japanese rev 0 | CPUJ / BE130BC9 | IPKJ / 70FC75C3 | IPGJ / 1B822FC7 |

English BW controls IRBO / 4F6E5580 and IRAO / B552501C. New Italian Black IRBI revision 0 CRC 52A5634D is the same fingerprint as earlier [b] candidate; readable and Surf member matches stock English, but not a verified clean replacement; excluded from new diagnostic patches. Do not equate filename or valid header with authenticity. Existing non-English BW profiles not rescanned in this batch.

## Native Surf locations — exact byte evidence

| Family | Path | Archive member count | Surf member | Stock model bytes | SHA256 |
|---|---|---:|---:|---:|---|
| BW | a/0/7/5 | 151 | 49 | 2628 | 81785f3b2c57baf40023828fa520894da17f3841e734f38d8a40c7bdd269c464 |
| Platinum | data/mmodel/fldeff.narc | 201 | 81 | 2824 | 495d28d3658dcbff506daf8aa822fd736fdec60e4956b976b9b97dab5f1b568f |
| HGSS | a/1/0/3 | 169 | 86 | 2204 | eba0693d5c7630494c18c51cb15c4f6765a3b30d1910bac13099a95e6d05fbae |

All seven Pt Surf members identical; all fourteen HGSS Surf members identical. Embedded TEX0 identical across three families: SHA256 9df7efdb5561ff83119f29db899bf72f99d2edce2c23829738c17b3c0d8adc1d. Model identifiers sea_ride, hero_ride1/hero_ride2. Adjacent Pt #82/HGSS #87 is rock_ride, SHA256 0b7fc2489da187e5fa3e3a582da17cbcbedbb9160b9216cdec0276459696ab06; do not overwrite. Native asset presence is not proof of PokeMMO selection. MaToRiuKo reports existing BW model mods work in all three 3D regions; establish whether BW supplies shared Surf first.

## Actual diagnostic results and test sequence

23 BPS patches generated for the exact audited inputs except suspect Italian Black, total 945 bytes. Strict source stock model + TEX0 hashes, actual FNT/FAT/NARC member ranges, three 15-bit palette words after first entry in verified stock TEX0; six bytes changed per ROM, equal file size, unrelated bytes unchanged, target readback and independent BPS decoder roundtrip passed 23/23. No custom model export or game test yet. Local patch helper successfully generated five English test ROMs from original archives and never overwrites source. Full local research ZIP RPM-Gen-IV-Surf-Research-and-Tests.zip contains 23 patches, full profile SHA256 manifest, filesystem/archive inventories, audit script, diagnostic generator, local patch helper and test instructions. No full ROM or raw model included.

- BW = magenta, Pt = lime, HG = cyan, SS = yellow (nominal hues; lighting/palette overrides could affect appearance).
- Stock baseline in Unova, Sinnoh, Johto. BW diagnostic alone with stock Pt/HGSS, restart, observe all three. Restore BW. Pt marker alone in Sinnoh and HG or SS marker alone in Johto, restart each time. Then optional combined marker test.
- Record actual visible appearance, ROM code/revision/CRC, entering/exiting water and movement. Stock appearance could mean shared resource, cache, overridden palette or wrong input; investigate before concluding. Restore originals after testing. No client hooks or binary modifications.
- If BW supplies all three, do not add redundant native Surf edits. If Gen IV native resources are consumed, test one existing CTRMap-exported Surf model per required native family before enabling the broader library.

## Additional native archive candidates

| Feature | Platinum | HGSS |
|---|---|---|
| HM animation | graphic/hiden_effect.narc (15) | a/1/3/4 (24) |
| HM cut-in | data/field_cutin.narc (19) | a/0/9/3 (26) |
| Native battle backgrounds | battle/graphic/pl_batt_bg.narc (342) | a/0/0/7 (351) |
| Native title | demo/title/titledemo.narc (named path varies) | a/0/4/6 (44) |

HM and background archives identical across audited profiles within each family, but native battle backgrounds are principally 2D palette and compressed graphics, not direct BW NSBMD equivalents. Native HGSS Fly cut-in uses sprite resources; independent research needed. Title/HUD paths or content differ by profile. Do not blindly apply BW archive paths to HGSS (e.g. HGSS a/1/1/5 is not BW Fly).

## Safe implementation plan

Current app/core/rom.js GAMES recognizes IRB/IRA/IRE/IRD, not CPU/IPK/IPG. Parser is generic but app.js and plan.js use BW-specific library destinations. Simply adding game codes would be unsafe. Add explicit game-family and revision recognition, profile capability registry, per-feature and per-ROM destinations with stock/known modified hashes and member-count validation; unsupported capabilities inspect-only. Keep BW UI and writes unchanged; reject cross-family writes and ambiguous matches. Larger replacement archive rebuild/append needs separate Gen IV testing, unrelated-member equality and BPS readback. Export per ROM; do not overwrite. Add multi-ROM workspace only once family-specific features validated. Keep BW2 and GBA as future adapters. No production code, catalog changes, or releases in this research branch.

## Sources

- User's uploaded ROMs, offline scan and test patch manifests.
- [Official ROM dependencies](https://support.pokemmo.com/knowledgebase/article/importing-or-changing-roms)
- [MaToRiuKo forum replies](https://forums.pokemmo.com/index.php?/profile/530486-matoriuko/content/&type=forums_topic_post)
- [Gen IV file map](https://ds-pokemon-hacking.github.io/docs/generation-iv/resources/hgss-file_structure/)
- [HGSS field-effect resources](https://ds-pokemon-hacking.github.io/docs/generation-iv/resources/sprite_locations/hgss-sprite_locations/)
- [Existing RPM ROM engine](../../app/core/rom.js), [planner](../../app/core/plan.js), [UI](../../app/app.js).
