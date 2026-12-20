# ROM Patch Manager development archive — 2026-12-20

Browser tool by Haqzo and MaToRiuKo. Existing documented scope: Black/White primary support, FireRed Surf experimental, other routes constrained to verified writes or inspection. Keep current deployment separate from development.

## Research and candidate boundaries

- Preserve Black/White and BW2 asset-slot research, CRC/ROM validation, preview and loadout work as research until verified against supported input revisions.
- Historical V7 direction: forest V2 master path, water/season mapping, pixel-art consistency and slot 4 versus 2D-disc investigation. Do not infer completion from these notes.
- Test original ROM remains unchanged, output .bps/.nds consistency, preview matches patched output, invalid file handling, multi-ROM selection, model slots, localization and offline browser behavior.
- Keep no raw ROM or extracted proprietary asset dumps in public GitHub. Reference user-owned/private test files by candidate and checksum.
- The release README template uses deployment and deployment time rather than release download counts.

No code, deployment configuration or live site changed here.

## Branch workflow

- `main`: approved, published code, documentation and releases.
- `develop`: ongoing development, research, testing, and candidate preparation. Publicly visible; not a private branch.
- Use additional branches only for isolated work that requires them. Preserve existing historical branches.
- Never treat a development commit as a release. Record the exact candidate and verification evidence; obtain owner approval before merging or publishing.
- Preserve stable README, release versions and downloads on main. Use project-specific instructions when stricter.
- Keep raw client dumps, ROMs, personal recordings, credentials and unpublished binary candidates out of public commits. The owner retains private build archives. Record filenames, checksums and test status here.

## Test record format

| Field | Record |
|---|---|
| Candidate | Exact version / commit |
| Platform | OS, client revision, UI scale |
| Package | Filename, SHA-256 |
| Changes | Scope and relevant files |
| Static validation | Checks performed, result, limitations |
| Runtime validation | Steps, screenshots or approved evidence, pass/fail |
| Regression | Expected vs actual and affected scope |
| Publication | Pending owner approval / approved exact candidate |

Do not label unrun tests as passed.