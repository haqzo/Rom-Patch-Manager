# Black and White allocation follow-up

## Size and ownership of the failing allocations

| Check | German Black `IRBD` r0 | Italian Black `IRBI` r0 |
| --- | --- | --- |
| Source CRC32 | `E59E6F87` | `52A5634D` |
| Platform FAT ID and archive | 253 · `a/0/1/1` | same |
| Original file extent | `[0x5bb6e00, 0x5e68224)` | `[0x5b45e00, 0x5df72bc)` |
| Available gap immediately after it | 476 bytes | 324 bytes |
| Largest contiguous FF run outside FAT files | `0x35220` bytes | `0x30f4c` bytes |
| First failed one-member edit | +7176 bytes | +7176 bytes |
| Original DSi total extent | `0xc4dd400` | `0` in the input |
| Four-choice new extent | `[0x10000000, 0x102f5b34)` | `[0x10000000, 0x102f5bcc)` |
| Four-choice image length | 271539200 bytes | 271539200 bytes |

The two source tails contain non-FF data through the last page. ZIP copies had the same CRC32s. The stock platform archives already matched the size of a canonical contiguous rebuild. Repacking identical members into shared offsets would save enough for all-transparent discs, but real cases still exceed the original footprint by 2016, 250984 and 703992 bytes for the individual wood model, complete Pixel set and mixed platform/background selection respectively. It would also require overlapping BTAF member offsets whose client behavior is unverified. Stocks were left intact. The approved assets and member IDs remain byte-for-byte identical.

The shared allocator searches aligned FF runs after the original filesystem end, then checks interior gaps outside file, executable, overlay and authentication metadata ranges. If a rebuilt file still has no space, a structurally validated non-Korean DSi-enhanced BW source can append after aligned EOF within the established 512 MiB input limit. It writes the smallest trimmed output that contains the new placements. Capacity rises only as required. FAT, used-size fields and the Nintendo DS header CRC are rewritten. The original executable sections, DSi digest tables, TWL data and modcrypt bytes stay untouched. Original DSi signatures are left as stored. The ROMs are tested for PokeMMO loading and asset correctness in readers, with no assertion about native signed-cartridge boot.

An actual older modded English Black (`IRBO` r0, CRC32 `8C32B831`) has active Surf FAT ID 317 at `[0xc3b8e00, 0xc460654)`. It already spans the DSi ARM9i and ARM7i ranges. Editing that validated source NARC now moves it out in full and leaves the old bytes intact. This preserves the existing source state, including its pre-existing DSi damage. Header, table and other-file aliases still fail before writes. A non-NARC overlap with TWL also fails.

## Independent readers and client startup

The independent ndspy 4.2.0 audit reopened both expanded outputs and verified all 484 FAT files. Exactly the three intended archives changed. In each, exactly the selected members changed. The 481 unrelated files, ARM9, ARM7, original file names and all original bytes outside the selected in-place archives and precise FAT/header updates matched. The unchanged Fly verifier also passed. [ndspy source](https://github.com/RoadrunnerWMC/ndspy/tree/v4.2.0).

The installed PokeMMO desktop client revision 35119 logged `Loaded DS ROM POKEMON B (IRBD v0)` and `Loaded DS ROM POKEMON B (IRBI v0)` using these same four-choice images. Each ran headless with an isolated writable profile and its ROM mounted read-only. Network isolation prevented sign-in and background network requests. Desktop startup recognition and the structural audit support the bounded expansion fallback. Physical Android import and PokeMMO gameplay still need verification. [PokeMMO compatible ROMs](https://pokemmo.com/en/downloads/).

The capacity convention comes from the NDS header layout and creator implementation. melonDS accepts trimmed input and pads it internally up to its supported 512 MiB limit. Those implementations establish the image format only. [ndstool header](https://github.com/devkitPro/ndstool/blob/master/source/header.h), [ndstool capacity calculation](https://github.com/devkitPro/ndstool/blob/master/source/ndscreate.cpp), [melonDS cartridge parser](https://github.com/melonDS-emu/melonDS/blob/master/src/NDSCart.cpp).

## Reproduce

Run `node experiments/export-batch/matrix.mjs verify <local ROMs>` from the generated catalog worktree. The matrix checks all 15 subsets per fixture, both export formats, checksums, retained bytes, permitted changes, alignment, capacity and BPS roundtrips. The optional independent command is `PYTHONPATH=<ndspy v4.2.0 source> python3 experiments/export-batch/verify-appended-rom.py <stock ROM> <four-choice NDS>`. Keep game files outside the repository.
