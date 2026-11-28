# ROM Patch Manager — Pixel Terrain V6 automatic NSBMD export

This pack preserves the approved 136 V6 source models, textures, previews and existing model IDs. The new exporter is a local developer tool; it does not modify ROMs, the Git repository, or your CTRMap installation. No CreativeStudio window, mouse macro or ROM project is needed for the proposed batch path.

## 1. Extract and locate CTRMap

Extract the combined ZIP in Dolphin. Open the extracted `RPM-Pixel-Terrain-v6-Source` directory, then press F4 in Dolphin to open a terminal there. All commands below assume Bash and this directory as the working directory.

Check for Java **and the compiler**:

```bash
java -version
javac -version
python3 --version
```

If `javac` is missing, install the JDK (not just JRE). On CachyOS:

```bash
sudo pacman -S --needed jdk-openjdk python
```

If Java versions differ, run `archlinux-java status` and select your installed JDK with `sudo archlinux-java set <name-from-status>` if needed. Prefer the JDK version already compatible with your CTRMap installation.

Locate your existing CTRMap JARs:

```bash
find "$HOME" -type f \( -iname '*ctrmap*.jar' -o -iname '*xstandard*.jar' \) -print 2>/dev/null
```

You need the existing **CTRMap.jar** and **CTRMapV.jar** files. Use the same versions that exported your working platform models. If you have lost the JARs, official downloads are at https://github.com/ds-pokemon-hacking/CTRMap-CE/releases and https://github.com/ds-pokemon-hacking/CTRMapV/releases (choose compatible releases). Do not download the source archive in place of the JAR. Your existing GUI installation does not need to be changed.

## 2. Configure once and compile

```bash
python3 auto-export/export.py --preflight
python3 auto-export/export.py --setup
```

At the prompts, paste the full paths to `CTRMap.jar` and `CTRMapV.jar`, one at a time. Spaces in paths work. The tool records the paths in `auto-export/local-config.json` and compiles the helper with your JARs. Alternatively:

```bash
python3 auto-export/export.py --setup \
  --ctrmap '/actual/path/CTRMap.jar' \
  --plugin '/actual/path/CTRMapV.jar'
```

If a separate dependency JAR is needed, rerun setup with `--extra-jar '/actual/path/dependency.jar'` (repeat that argument for each extra JAR). Do not add random or incompatible JARs. Setup compilation messages are saved to `exports-v6/logs/compile.log`. No platform output is written by setup.

## 3. Export one sample

```bash
python3 auto-export/export.py --sample
```

Expected output: `exports-v6/P00B.nsbmd`. It should report `VALIDATED` in `exports-v6/logs/P00B.log`, with an indexed texture format (`IDX8`, or `IDX4`/`IDX2` for a smaller palette), one model, one texture and one palette. This is a structural/CTRMap-reader check, not a PokeMMO compatibility certificate. If setup or sample fails, stop and send the relevant log; don't do all 136 manually or switch to a hand-built binary exporter.

Use ROM Patch Manager's Your files workflow to insert this one exported model into a disposable copy of a clean ROM. Check the texture, feet placement, edges, and grass appearance in PokeMMO before bulk export. If you already have a successful manual export of the exact V6 P00B model, you can separately inspect it (must be the same source revision):

```bash
python3 auto-export/export.py --inspect '/actual/path/manual/P00B.nsbmd'
sha256sum '/actual/path/manual/P00B.nsbmd' exports-v6/P00B.nsbmd
```

Identical SHA-256 values prove byte identity. Different hashes alone do not prove a compatibility problem; compare settings and in-game appearance. You do not need to manually export all variants.

## 4. Export the entire pack automatically

Once the sample looks correct, run:

```bash
python3 auto-export/export.py --all
```

Optional: export eight representative designs first with `--representative`, or export selected IDs with `--models P05D P22B P28D`. The full batch is `P00A` through `P33D` (136 files). Files are exported with their original filenames to `exports-v6/`, not into the project repository. Each model gets its own fresh Java process, so previous textures cannot remain in the next imported resource. There is no need to change any texture options manually. Do not run two batch processes into the same output directory simultaneously.

The runner stops at the first failure. Successful files can be resumed with the same `--all` command: it checks source, exporter/JAR and output hashes and reopens existing verified binaries before skipping them. An existing output with no matching receipt will never be overwritten; move it out or use `--out '/another/empty/directory'`. Logs are in `exports-v6/logs/`; `receipts.json` records hashes; `last-run.json` records the result. A successful full run reports 136/136. You can also use the pack's original basic checker from the pack root:

```bash
python3 tools/check_exports.py exports-v6 --manifest manifest.json > exports-v6/binary-check.json
```

Check the report for missing IDs and errors. The stricter Java checks run on every conversion.

## 5. Replace the existing ROM Patch Manager entries

Keep the current published collection intact until the sample and batch are verified. The V6 models intentionally use the exact same names and IDs, so no additional catalog entries are needed for an in-place replacement. Do not blindly copy over the production library: the repository may use indexed/generated assets or renamed paths. Before replacing, inspect the current repository and map each `PxxY` file to its existing library entry; create a backup/branch, replace the model payloads and regenerate previews/build outputs with the current project scripts. Verify the complete 136-ID mapping, run project tests, and review the diff before pushing. If filenames are not identical, map by stable entry ID rather than guessing. Upload or share the `exports-v6` folder (or ZIP of it, including receipts and logs) for the next integration step. No GitHub changes are made by this converter.

## What the helper actually does

- Reads each DAE plus the associated PNG from `manifest.json`; validates all source file paths and PNG chunk CRCs, palette and size.
- Copies each pair to a temporary directory, using standard default COLLADA XML namespace syntax (instead of `ns0:` prefixes, which CTRMap's non-namespace-aware DOM lookup may not understand). Geometry, UV and image contents are unchanged.
- Calls `DAE.toGeneric()` and checks for one model, one bound texture and dimensions 128 x 128. Uses Java ImageIO to check actual opaque PNG pixel colours (at most 256).
- Sets `ReservedMetaData.DESIRED_TEX_FORMAT` to `CMIFTextureFormat.REDUCED_COLOR.ordinal()` and `ReservedMetaData.TEX_AS_LUT` to `1`, exactly the two metadata values used by CreativeStudio's texture editor. The Nitro writer uses reduced-colour metadata to select an indexed format. The LUT flag is set as in the GUI; it is not assumed to be a separate guarantee of palette output.
- Calls CTRMapV's `NSBMDWriter` with model+texture export, no polystrip generation, prefer vertex colours, joints as visibility groups and omit unused textures (one source texture per V6 model). The writer is the same API the GUI invokes. It throws on reported writer errors instead of silently publishing partial output.
- Checks the NSBMD header, MDL0 and TEX0 block bounds; reopens output via CTRMap's NSBMD reader; checks model/texture count, palette, actual indexed format, texture dimensions and binding; then publishes the file to the output folder. This is not a full geometry equivalence or engine test.

## Verification status / limitations

The approved V6 archive was checked, and the 136 source DAE/PNG pairs passed preflight. The Java helper was written against the public CTRMap source API. The actual CTRMap JARs were not available in the preparation environment, and network access to obtain them failed. Therefore compilation against real CTRMap, actual automatic NSBMD export, and PokeMMO gameplay are **not yet verified**. The first local setup/sample is the compatibility gate. The pack does not include third-party JARs and does not download anything automatically. If your installed version differs from the inspected source or needs extra dependencies, share the error log and JAR filenames rather than editing the models.

## Sources

- CTRMap-CE TextureEditor: https://github.com/ds-pokemon-hacking/CTRMap-CE/blob/master/src/ctrmap/creativestudio/editors/TextureEditor.java
- CTRMap-CE DAE: https://github.com/ds-pokemon-hacking/CTRMap-CE/blob/master/src/ctrmap/formats/generic/collada/DAE.java
- CTRMap-CE XmlFormat: https://github.com/ds-pokemon-hacking/CTRMap-CE/blob/master/src/ctrmap/formats/generic/collada/XmlFormat.java
- CTRMap-CE ReservedMetaData: https://github.com/ds-pokemon-hacking/CTRMap-CE/blob/master/src/ctrmap/renderer/scene/metadata/ReservedMetaData.java
- CTRMapV NSBMDWriter: https://github.com/ds-pokemon-hacking/CTRMapV/blob/master/src/ctrmap/formats/ntr/nitrowriter/nsbmd/NSBMDWriter.java
- CTRMapV GETextureConverter: https://github.com/ds-pokemon-hacking/CTRMapV/blob/master/src/ctrmap/formats/ntr/nitrowriter/nsbtx/GETextureConverter.java
- ROM Patch Manager existing workflow: https://github.com/haqzo/Rom-Patch-Manager/blob/main/docs/custom-models.md
