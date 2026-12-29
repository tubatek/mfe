# TubaTek MFE 1.0.0

This is the stable runtime and SDK release. Public Preview covers independent onboarding feedback. Earlier sprint records describe decisions at their original checkpoints. This release record supersedes the private distribution and release holds in those records.

## Use the release

- [GitHub release](https://github.com/tubatek/mfe/releases/tag/v1.0.0) with a local-install archive, SHA-256 and dependency inventory
- [Browser module](https://cdn.jsdelivr.net/gh/tubatek/mfe@v1.0.0/cdn/index.js) and [Testing SDK](https://cdn.jsdelivr.net/gh/tubatek/mfe@v1.0.0/cdn/testing.js) pinned to the Git tag
- [Quickstart](../README.md), [package contract](consumer.md), [API baseline](api-1.0.json), [checksums](../cdn/SHA256SUMS) and [release evidence](stable-evidence.json)

Download tubatek-mfe-1.0.0.tgz and compare its SHA-256 with the release record. Install it locally with npm install --ignore-scripts ./tubatek-mfe-1.0.0.tgz. Import @tubatek/mfe or @tubatek/mfe/testing with an ESM bundler. No npm registry account is required. The source workspace keeps its npm private flag to prevent publishing repository contents by accident. The runtime archive is generated separately. No public npm version is assumed.

For direct browser imports pin the complete URL in the README. Keep all ten JS files together if self-hosting. A host sensitive to third-party code should verify all files against a trusted copy of the manifest before serving them from its own origin. The versioned files are static modules. Mutable application release pointers require a separate trusted publisher and revalidation policy.

## Acceptance decisions

The project owner authorized the internal stable baseline, production of the public GitHub and CDN release, and Apache-2.0 for TubaTek-owned work. The approval was recorded in the release discussion. No historical commit was re-signed or assigned a retroactive DCO trailer.

| Ticket | Accepted scope |
| --- | --- |
| MFE-09 | Internal rights review accepted. Public licensing explicitly approved for TubaTek-owned code, templates, examples, tooling and documentation. Third-party material retains its original terms. See [LICENSE](../LICENSE), [NOTICE](../NOTICE) and [third-party notices](../THIRD_PARTY.md). |
| TT-12B | Owner accepted the [Pages drill](pages-evidence.json) for internal qualification. Chromium reused immutable modules, conditional responses changed from 304 to 200 on replacement and rollback restored the original hash. The strict edge HIT check remains unverified. Initial 522 responses, propagation delays and a transient timeout are recorded in the [drill report](private-v1-review.md). Do not infer global edge performance. |
| TT-15D | Moved to Public Preview as P1. Two unassisted 15-minute [trials](quickstart.md) are still pending. Synthetic tests do not count. |
| TT-16C | Approved to tag and publish after successful release checks. Stable scope includes all 41 P0 items. Readiness counts ticket status and does not grant permission to publish. |

## Compatibility and recovery

The frozen RC API is unchanged. Lab schema 2 emits 1.0.x and accepts the exact 0.3.x contract. Unpinned legacy schema 1 remains restricted to 0.3.x. The generated CLI workspace has its own release format. The tested development toolchain uses Node 24.11.1, npm 11.18.0 and TypeScript 5.9.3. Source integrations cover Vanilla, Vue 3.5.48, React 19.3.1, Angular 21.2.28 and Custom Elements.

Keep a verified copy of the previous host and application assets. Upgrade hosts before app publishers. Restore compatible apps before downgrading a host. For signed deployments use a new, higher revision pointing to known-good content and check the release floor. Never move a published release tag to different bytes. For fixes publish a new version. Scope, release notes and support decisions for future versions are tracked separately.

## Reproduce checks

~~~sh
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm run verify
npm run test:templates
npm run test:adapters:stress
node scripts/stress-composition.mjs
node scripts/stress-permissions.mjs
node scripts/check-remote.mjs
node --test scripts/pages-drill.test.mjs
node scripts/check-cdn.mjs --local
npm run perf:check
npm run readiness -- --require-ready
~~~

Verification requires Gitleaks, a full checkout and registry access for npm audit. Rebuild the previous candidate using npm run preview at commit 03f0475 in a separate checkout. Run npm run test:migration -- /path/to/tubatek-mfe-1.0.0-rc.1.tgz from the stable checkout. Use npm run readiness -- --require-ready first.tgz second.tgz for two clean builds. After the public tag is available run node scripts/check-cdn.mjs to verify CORS, response bytes and browser imports. Build checks compare tracked CDN modules to compiler output and reject additional files.

## 1.0.0 verification record

| Platform | Chromium | Firefox | WebKit | Cold p95 | Warm p95 |
| --- | --- | --- | --- | --- | --- |
| Windows 11 x64 | 74/74 | 74/74 | 74/74 | 59.7 ms | 0.9 ms |
| Ubuntu 24.04.3 x64, WSL2 | 74/74 | 74/74 | 74/74 | 64.1 ms | 1.0 ms |

Performance used the existing median of five run-level p95 readings on each OS. Both passed unchanged gates. Ubuntu used temporary browser libraries with automatic library discovery disabled. Windows and Ubuntu used the same physical machine. The two independent runtime builds matched all 25,279 bytes. Each platform exercised the standalone SDK on RC → stable → RC, checked the API snapshot, matched CLI template hashes and ran composition, permissions, adapters, replay and static delivery tests. All 3,000 composition mounts per OS were disposed. Permission stress found zero stale results. Both npm audits reported zero known vulnerabilities. Gitleaks checked the Windows worktree, packed runtime and local Git history. These tests do not guarantee absence of defects.
