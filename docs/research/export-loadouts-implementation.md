# Personal loadouts and export naming

This implements the proposal in [draft #10](https://github.com/haqzo/Rom-Patch-Manager/pull/10) on the batch branch.

Export filenames are chosen before building. The NDS, GBA or BPS button locks the extension. The dialog offers a preview, default reset, cancellation and an optional browser preference per game family and format. The filename is normalized to NFC and limited to 240 UTF-8 bytes including its extension. Repeated known ROM or patch suffixes are removed before the selected suffix is appended. The native picker checks its returned name before opening a writable handle. The existing permission and activation fallback still downloads a copy. BPS metadata comes from the existing selection, independently of the filename.

Official presets keep their overlay rules and Dev Mode editor. My loadouts can capture, rename, update, duplicate, delete, filter, sort and transfer queues through JSON. Replace is the default and merge has explicit preview. The preview checks the current library and ROM context, marks missing references, explains unavailable custom imports and source compatibility, and requires acknowledgement for protected animations and conflicting destinations. It prepares the existing write plan before committing to the queue and discards stale previews. FireRed has a separate queue for the experimental built-in Lapras. Inspection-only regions can browse existing records and transfer JSON.

## Portable data

`rpm-loadout` schema version 1 stores a stable record ID, name, description, family, UTC timestamps, optional profile metadata and bounded selection maps. The maps preserve catalog IDs, battle mode by slot, platform mode and model by member, and extras in write order. FireRed may store a `lapras-2d` reference. Custom imports are recorded by count, with a reimport prompt before applying. Source filenames, paths, ROM bytes and custom asset data are outside the format.

Import checks the exact shape, string and item limits, allowed versions and unsafe property keys. An imported ID is preserved unless it collides with an existing local record, when the import receives a new ID. Unresolved references survive in the saved record. The local v1 store keeps 60 named records and up to one recovery queue per supported family. Turning recovery off removes its stored queues. Recovery always opens the same explicit preview. Unreadable state stays in browser storage and quota failures leave the previous saved data intact. Future migrations can be added adjacent to the explicit schema-version checks.

Reproduce with `tests/export-loadouts.test.mjs` and `experiments/export-batch/browser.cjs`. See the batch QA report for verification results and remaining platform gates.

## Continuation review

The native picker now accepts equivalent Unicode normalization and case on a matching extension after checking the source filename. The download fallback remains available when the picker or initial write permission is unavailable. A failed write after the stream opens is aborted and reported without initiating a second download. Coarse-pointer dialogs and list actions have 44 px controls, and text inputs use a 16 px minimum on touch devices.

Open loadout panels synchronize browser-local changes from other tabs. Update, rename and delete compare the original record before committing, so a stale dialog cannot replace a newer edit. Storage errors appear in the dialog while it remains open. Recovery writes are retryable and avoid revalidating serialized previous data on every edit. Imported records can be edited when the local clock is behind their original timestamps. Record browsing counts choices directly and opens the full diff only for the chosen record.
