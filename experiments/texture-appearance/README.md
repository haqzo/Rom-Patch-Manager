# Texture & Appearance System — shared owner experiment

**Status: experimental, not ready to merge or publish.** Base: 00f7d2eb17a3dbbf889c2012305740cdf498d74f (2026-12-03). For Haqzo and MaToRiuKo. All app code, production workflows, version and published assets remain unchanged, in accordance with AGENTS.md. No ROMs, extracted game files or modified model binaries are included.

## Run the same audit

From the repository root on either owner's machine (Node 22):

```bash
git fetch origin
git worktree add ../RPM-Texture-Owner-Test origin/chatgpt/texture-appearance-system
cd ../RPM-Texture-Owner-Test
node experiments/texture-appearance/audit.mjs
npm test
````

The first command is read-only with respect to the repository's assets: it simulates changes in memory and prints a report. It does not create a ROM, NSBMD, or BPS file. The existing npm test suite is a separate baseline check and has not been run in this session. The branch does not contain working new public UI yet.

## Results against the pinned GitHub files

- Exact reconstruction of Normal → Shiny Mantine using texture and palette ranges only.
- Five custom Fly files: matching 32x64 A5I3 textures made transparent, no bytes outside target ranges changed; repeated operation is idempotent.
- Flying Sword: blocked because its two effect slots overlap by 8 bytes and the second overlaps the player texture by 80 bytes. Do not ignore this guard.
- With Floor: cs1_png is 2-bit / 4-color; do not copy it using 4-bit assumptions.
- Without Floor: physical indexed texture data is 1 MiB despite the zero 16-bit declared size. Retain the proven template convention pending independent loader validation.

## Shared preview and release isolation

A draft PR is the shared source of truth. Both owners can use the same commit locally, without affecting main. For the later app-integrated build, use a downloadable branch ZIP or a separate preview deployment with its own origin (not the existing production Pages workflow). Run the branch locally using `python3 serve.py` and open the URL it prints. Browser storage and service-worker caches need separate origins from production. A public branch is not access-controlled; do not post ROMs, credentials or private assets. A genuinely private test URL requires separate approved hosting and access controls. Never trigger the existing Pages workflow on this branch.

## Implementation agreement to review

1. Full texture skins first: base model + matching Normal/Shiny/extra-form textures; retain geometry and material bindings. Extra forms requiring different geometry get distinct models within a group. Card tabs match 2D Surf, click card to apply, preview actual bytes; keep creator attribution and old item IDs as aliases.
2. Independent Fly checkbox: match every texture starting with fly_effect, at the exact original dimensions, on the effective model after replacements. Alpha encoding is format-aware. No matching targets or ambiguous ranges must give an honest unsupported result. Preserve f_line, player, bird, skeletal and other sidecar animations unless separately approved. Old experimental No Fly Effects stays until migration is verified.
3. Gallery + existing custom background creator: With Floor (512x512 floor, 512x256 backdrop) and Without Floor (1024x1024 picture). Keep static and animated model catalog. Crop/fit/stretch, pan/zoom, per-slot legal resolution, quantization preview and classic battle-camera comparison. Correct partial slot preservation and size edge cases. Private uploads stay local; shared catalog needs permission and credits.
4. Dev Mode: base and variant comparison, matching texture upload, independent preview IDs, source attribution and evidence, draft publishing through current permission model. Do not auto-group distinct geometry or overwrite existing cards.
5. Loadouts: versioned appearance/effect fields with migration, per-ROM workspace state, presets, missing variants handling, offline cache and EN/ES/ZH labels. Preserve existing legacy loadouts and combined export safety checks.
6. QA: deterministic export, BPS roundtrip, untouched archive members and sidecars, range checks, idempotence, clean ROM language matrix (verified non-Korean profiles), local mobile and desktop, both owners' actual gameplay evidence. No unverified regional claims. No version bump or production merge until owners approve.

## Owner acceptance checklist

| Test | Haqzo | Mato |
|---|---|---|
| Mantine Normal/Shiny match and preview | Pending | Pending |
| Lapras Shiny artwork and UV mapping | Pending | Pending |
| Vanilla Fly all matching textures hidden | Pending | Pending |
| Rayquaza and Charizard take-off/landing | Pending | Pending |
| Flying Sword alias issue resolved or blocked | Pending | Pending |
| With Floor/Without Floor crop and camera | Pending | Pending |
| Existing backgrounds/platforms and previews | Pending | Pending |
| Loadouts, presets and ROM/BPS export | Pending | Pending |
| Final release approval | Pending | Pending |

## Remaining boundaries

This experiment is not production patching code, does not verify the stock ROM Fly textures, does not generate Shiny art, and has not been tested in PokeMMO. The repository's AGENTS.md disallows ChatGPT changes under app/, tests/, scripts/ and .github/. App integration and any preview hosting changes require explicit maintainer approval of that scope. See the existing app/core/nitro/tex0.js, app/core/bgtemplate.js, app/core/plan.js, app/regional/core.js and app/core/loadouts.js for integration points.
