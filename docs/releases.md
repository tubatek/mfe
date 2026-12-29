# Independent releases ? MFE-07 and MFE-08

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

This is a local, single-host preview. Run npm run build once to compile the host and initialize missing app pointers at 1.0.0. Start node server.mjs. Keep the same RELEASE_DIR across commands if overriding dist/releases. Keep this directory on one filesystem. The server listens on loopback and has no write API.

## Release one app

1. Edit examples/workspace/contacts.ts or projects.ts. Run npm run test:all against fresh test fixtures.
2. Run npm run release -- pack contacts 2.1.0. This type-checks the selected entry and its dependencies. esbuild produces one ESM bundle. Vue is shared through the trusted host import map. The command refuses to replace a version directory. Record the buildId and gzip bytes.
3. Inspect dist/releases/contacts/2.1.0/manifest.json. Run npm run release -- deploy contacts 2.1.0. This verifies the stored bytes and manifest and atomically replaces contacts/current.json under a per-app lock. Repeating the same promotion preserves the rollback target. Versions use numeric major.minor.patch. An existing valid version can also be promoted explicitly.
4. Refresh the browser, check Verified release and test the app. Previously loaded apps stay pinned in memory until a full page refresh. The Lab reload control remounts the same module. Keep old releases available.
5. If acceptance fails, run npm run release -- rollback contacts and refresh. This verifies the prior version against its recorded hash before switching. A missing or damaged target leaves the pointer untouched. For recovery beyond one step, deploy a specific known-good version. Use a fresh version for corrections. No schema or data migration occurs.

If a process crashes during promotion, verify that no writer is running and inspect current.json and its target before removing a stale current.json.lock directory. Never serve the directory with write permissions to clients.

## Trust boundary

[Schema 2](dependencies.md) adds dependency requirements and a host-approved version lock. The base schema fixes the app id, route, relative entry, one file and runtime ABI 1.0.x for new builds. The [RC host](release-candidate.md) also accepts the exact 0.3.x preview contract. The content SHA-256 is both buildId and file digest. The browser rejects redirects, checks metadata and hashes the downloaded bytes before importing those exact bytes from a temporary blob URL. The Lab allows blob scripts in CSP. Verification failures leave the shell available.

The host, Vue, release writer and current.json are trusted. A writer able to replace the pointer and assets can authorize different code. This is integrity checking, not publisher authentication or isolation. Require authenticated release approvals, signed provenance, protected storage and a production CSP review before external hosting. Do not load untrusted plugins.

## Drill

Run npx playwright test tests/release.spec.mjs --browser all after building. Each worker uses temporary storage. The test changes a Contacts label, promotes v2, corrupts the deployed entry, checks that injected code never runs, completes a Projects task, rolls back and checks v1 content. It compares SHA-256 snapshots of shell files and Projects before promotion, after promotion and after recovery. See release-drill and warm-switches test attachments.

## Sprint 3 local measurements

Clean staged checkout, Windows, Node 24, shell 0.3.0-alpha.1, esbuild 0.28.2. Contacts 1.0.0 and Projects 1.0.0 measured 776 and 582 bytes gzip respectively, excluding shared Vue and shell assets. The modified Contacts 2.0.0 fixture was 778 bytes. Only one app was republished. Shell and Projects hashes remained unchanged.

| Engine | Bundle ms | Warm p50 / p95 ms | Rollback to visible v1 ms |
| --- | ---: | ---: | ---: |
| Chromium | 691 | 0.6 / 1.1 | 85 |
| Firefox | 88 | 1 / 3 | 141 |
| WebKit | 100 | 3 / 4 | 263 |

Single observations per engine for bundling (excludes CLI type checking) and recovery (pointer change through browser assertion). Switch percentiles cover 100 cached navigations after 20 warmups. WebKit pacing of 125 ms is excluded. Chromium held 982 DOM nodes and 28 JS listeners before and after. These are local samples, not service targets.

Decision: continue private preview for independent developer feedback. Keep the existing ERP shell until two external trials and operational costs justify adoption.
