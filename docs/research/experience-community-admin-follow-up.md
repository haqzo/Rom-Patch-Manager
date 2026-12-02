# Experience follow-up QA and handoff

The implementation continues draft [PR #14](https://github.com/haqzo/Rom-Patch-Manager/pull/14) on `chatgpt/experience-community-admin` from `624d2e651fcdf8843dc3cd981e5542061ccc5fb2`. PR #12 remains its base at `2c8b2f40a34ee49aec51a2cabfeb4026da272f25`. [The first QA report](experience-community-admin-qa.md) remains the record of that candidate.

## Mato’s catalog controls

Battle Platforms uses stable design-family keys and a separate Sets group. Battle Backgrounds uses stable creator and set keys. Headers support native keyboard activation, chevrons, match counts, Expand All and Collapse All. Explicit choices are stored locally. Changing a search or filter opens groups with matches temporarily and counts the visible matches against the group total. Clearing the filters restores browsing choices. This never edits the queued ROM plan. Static and Animated remain distinct, and the original protected-slot warning and write rules are unchanged.

Complete platform sets have a distinct coverage badge and card border. Their per-member preview can compare the current ROM or another catalog set at the same member. Show All still reaches all 286 visible designs, 34 ROM members and 25 verified numeric groups. Comparisons and artwork categories are browsing aids. The patch destination tables are the original ones.

## Responsive workspace and loadouts

One tab can keep six file references with independent Black/White or FireRed queues. Switching releases the previous full image before reading the other and verifies the retained identity before restoring its queue. A failed switch can reopen the previous entry. Private imports remain local to the tab. A verified external stock donor retains only its copied models. Guarded inspection-only regions keep their existing permissions. Closing or reloading the tab releases ROM references, and a user can export a named loadout for recovery. The app does not persist ROM bytes or file handles.

Chromium exercises seven desktop and phone-size viewports, keyboard collapse, mobile rotation, a failed open, mixed FireRed and Black/White queues and separate Black/White selections. Same-origin named loadouts were checked separately from opt-in queue recovery. Local backups, storage failure, stale cross-tab edits, and reopening tests retain the previous protections. Changing the port or origin creates a separate store. Browser privacy settings or clearing site data can remove saved records.

## Community and administrator workflows

Two featured official starter presets use existing models credited to Haqzo and MaToRiuKo. They carry no new gameplay claims. Reviewed community presets can be shared, exported, applied after compatibility review, or copied privately. The public gallery begins with the already approved catalog. The QA fixture uses synthetic community records.

Creator intake accepts an owned or redistribution-authorized single Nitro model for Surf member 49, an individual battle platform, or a static battle background. All routes have fixed category semantics. The moderator checks ownership and preview, approves into a local draft, rejects with a reason, or withdraws an approved entry after dependent presets are resolved. Known stock hashes were regenerated from 12 clean Black/White fixtures across the catalog archives. The intake rejects matching stock, Fly skeletons, malformed models and arbitrary destinations. Exact known hashes cannot determine copyright or detect every transformed stock model. Animated backgrounds, combined Fly packages and regional creator imports remain outside automatic public intake while their format-specific review criteria and safe mappings are incomplete. Existing private import functionality remains available.

Dev tools retain the existing category, platform, variant, preview, item and preset editors. The follow-up adds localized navigation and announcement editors, configurable catalog controls, platform set creation from queued catalog assignments, and bulk source, creator and archive updates. Approval, rejection and withdrawal are logged locally. Certification requires a write-enabled Haqzo or MaToRiuKo GitHub account and an explicit in-game attestation for the exact asset mapping. A changed mapping or file revision invalidates the displayed badge. No new certificates are seeded in this bundle.

Draft edit history keeps the last 12 undo steps. Binary backups include only referenced staged assets, use checksummed and bounded attachments, and merge against the existing base. The legacy metadata backup remains readable. Published and pending review state stay distinct. Direct publishing and send-for-review retain the existing credentials, exact-head checks, conflict detection and non-force updates. Publishing QA uses mocked GitHub responses. The private dashboard is a local review workspace. A shared multi-user moderation inbox would require an approved service.

## Local access and statistics

Run `python3 local_service.py --db /tmp/rpm-local-owner-qa.sqlite`. It presents an expiring local invite and a loopback URL. Wrong inputs, rate limiting, revocation, expired sessions, logout, and direct developer/explorer routes are checked. Ordinary static hosting has only a visibility control. The local server can protect requests for resources, while code it previously delivered and public Git repository content cannot be recalled.

After unlocking, enable **Count actual export handoffs in this tab**. Successful, locally verified NDS, BPS and GBA exports record the browser download handoff or a completed native file write. A download handoff indicates browser dispatch. It does not record an install or confirm the browser wrote to disk. Asset usage counts changed public selections that survive write precedence, with at most one count per asset per export. Opt-out, a cancelled save, and internal checks add no events. The payload omits filenames, paths, ROM digests, ROM bytes and credentials. Synthetic counts use separate storage and labels. Actual counts are local QA observations, and the service trusts the authenticated local app’s report.

The optional service is loopback-only. Production telemetry remains disabled. Enabled public use would require an approved HTTPS deployment, a security and privacy policy, access and retention configuration, and a strategy for abuse and trusted handoff reporting. Existing GitHub authentication is independent of the invite.

## Verification and owner handoff

- Black/White fixture matrix uses `node experiments/export-batch/matrix.mjs verify /path/to/clean.nds`. All 360 outcomes were checked across 12 fixtures and compared with the prior NDS digests and BPS lengths. Only catalog metadata and the featured preset list changed in generated `library.json`. All 751 catalog asset and preview files stayed byte-identical.
- Node 22 passed 75 of 77 tests with only the previously unavailable Korean cases skipped. A targeted repeat covers the updated schema, workspace and draft operations. The Python service suite passed four cases.
- Chromium passed all 15 owner scenarios, including the 13 previous scenarios, collapsible groups and mixed ROM queues, and structured admin. A separate local service browser test generated real NDS, BPS and GBA downloads. Those three events and their effective assets were confirmed in SQLite-backed status. A simulated BPS event stayed separate.
- The catalog benchmark retained all 286 visible designs. On this workstation the median desktop open time was 110.7 ms → 119.4 ms and phone-size open time was 110.5 ms → 96.0 ms. Scroll frame medians stayed below 17 ms. These are headless Chromium measurements, with raw heap and scroll results in the package.
- The owner ZIP contains the generated site, launchers, screenshots, full logs, source and checksums. Physical Android remains an owner acceptance task. In-game checks are the expanded German and Italian Black outputs and the FireRed Lapras rider alignment, wake, transitions and layers. Production access and telemetry require separate authorization.
