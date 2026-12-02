# Combined Black and White exports

This documents the first fix and its original limits. See the [DSi allocation follow-up](dsi-allocation-follow-up.md) for the measured expansion fallback and client recognition.

The exact report in [issue #11](https://github.com/haqzo/Rom-Patch-Manager/issues/11) was reproduced at base `f14aef764ec1e8ab499c4e198d702f8ee6f462e7`. English Black `IRBO` rev 0, CRC32 `4F6E5580`, 268435456 bytes, 484 NitroFS files. English White `IRAO` rev 0 CRC32 `B552501C` reproduced the four-choice failure and retained the earlier Fly + Clean TM/HM positive control.

## Actual writes

Transparent Surf writes member 49. Transparent platforms write all 34 members in `a/0/1/1`. Clean TM/HM writes member 25 of `a/1/1/5`. No Fly Effects writes five other members in that archive after checking stock animation sidecars. No overlapping member exists in this combination. Black gains 280336 bytes in the archive rebuild.

| Evidence | Black | White |
| --- | --- | --- |
| Source platform archive `a/0/1/1`, FAT ID 253 | `[0x5b31200, 0x5de2624)` | same |
| Original header's NTR used offset | `0xc3b8e00` | `0xc3b9400` |
| Baseline destination | `[0xc3b8e00, 0xc6ae934)` | `[0xc3b9400, 0xc6aef34)` |
| First occupied byte at destination | `0xc400000 = 0x18` | same |
| Total non-FF bytes in destination | 372494 | 372475 |
| Original header's total used size | `0xc45d400` | same |
| Verified replacement destination | `[0xc45d400, 0xc752f34)` | same |

The legacy builder trusted the NTR used offset. The destination crossed the pre-ARM9i data at `0xc400000` and the DSi executable and digest-covered ranges starting at `0xc403000`. The real three-pick case without Fly produced the same bad placement. The Fly verifier correctly blocked the four-pick output.

## Initial allocator policy and limits

The shared builder now checks metadata boundaries, rejects protected/aliased source file extents, and finds aligned space consisting of original `0xFF` bytes outside protected header, executable, overlay, banner, digest-table and modcrypt ranges. It starts at the greatest original file or filesystem end. Success preserves the two English ROMs' physical sizes, capacity bytes, original TWL bytes and unrelated members. When relocation ends beyond the previous logical extent, the builder updates the NTR used size, the DSi total used size when needed, FAT entries and header CRC. The independent Fly verifier still runs.

For DSi-enhanced fixtures, the builder rejects an export if no verified extent exists inside the original image. German Black `E59E6F87` and Italian Black `52A5634D` contain non-FF data through the tail. Their largest contiguous FF runs outside occupied FAT ranges are `0x35220` and `0x30f4c` bytes respectively, smaller than the `0x2f5b34`-byte relocated platform archive. Cached ZIPs contain the same CRCs. The Italian fixture also declares zero as its original DSi total size. Cases that keep the original logical extent preserve that field. NTR-only input retains an append path outside EOF within the existing application's 512 MiB input range. Native cartridge signatures and PokeMMO gameplay remain outside the structural verification.

Header field definitions follow [devkitPro ndstool](https://github.com/devkitPro/ndstool/blob/master/source/header.h). Reproduce with `experiments/export-batch/matrix.mjs`, which reads owner fixtures, checks unrelated data, and emits identifiers, offsets, hashes and timings without writing ROMs or patches.
