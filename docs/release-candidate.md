# TubaTek MFE 1.0.0-rc.1 · Private release review

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

**HOLD for stable 1.0.** This technical candidate is available for internal evaluation. No stable tag, registry upload, hosted deployment or repository visibility change is part of this rehearsal. No founder signature has been recorded.

[Founder review and free CDN drill](private-v1-review.md) · [Independent trials](quickstart.md)

## Decision record · TT-16C

The [acceptance backlog](backlog.csv) tracks technical evidence separately from approval. Sprint 16 engineering ran while TT-15D remained open. Completion of the RC work does not waive that dependency. At this review 43 of 47 tickets have technical evidence marked Done, including 38 of 42 P0 tickets. Each ticket counts once regardless of size.

| Gate | Evidence still required | Owner |
| --- | --- | --- |
| MFE-09 | Review rights, provenance, notices and the independent trial records in [review](review.md) | Founder |
| TT-12B | Exercise immutable asset caching, pointer revalidation and rollback on an approved real CDN. The [hosted drill](private-v1-review.md) verified browser caching and rollback. Edge HIT remains unconfirmed. | Maintainer |
| TT-15D | Two independent, unassisted [quickstarts](quickstart.md) within 15 minutes. Record anonymous feedback and retest fixes. | Founder |
| TT-16C | Review the gates above, unresolved defects and final verification at a specific commit. Record the decision, approver, date and signed evidence. | Founder |

Use npm run readiness for a count. Use npm run readiness -- --require-ready in a release check to exit nonzero while P0 tickets remain open. This reads the plain nine-column CSV and validates scope, status and evidence references. It cannot validate a signature, assess a defect or grant permission to publish. Required for a private stable decision are all other P0 items closed, no open critical defects, complete verification on the selected commit and explicit founder approval. Record TT-16C last. Publication, license and repository visibility each require separate approval.

## Compatibility · TT-16A

| Surface | RC contract |
| --- | --- |
| Browser runtime | Native ESM, ES2022 and DOM APIs. Verified engine versions are listed below. |
| Package root | createWorkspace, createComposition, createSandbox, signedDelivery, verifyRollout, cohortBucket and their exported types |
| Optional testing import | @tubatek/mfe/testing exposes runContract and its types. Load it on a separate trusted browser page. |
| Source integrations | Vanilla, Vue 3.5.48, React and React DOM 19.3.1, Custom Elements, Angular 21.2.28 with RxJS 7.8.2. Framework adapters remain source integrations outside the runtime archive. |
| Development | Node 22+ declared. The tested toolchain uses Node 24.11.1, npm 11.18.0 and TypeScript 5.9.3. |
| Lab releases | Emit schema 2 with exact runtimeRange 1.0.x. Read schema 2 with exact 0.3.x or 1.0.x and the expected dependency lock. Only unpinned legacy releases accept schema 1 with 0.3.x. |
| Signed delivery | Schema 2 only. Keep origin, signature, expiry, revision, content hash and cohort validation enabled throughout upgrades. |
| CLI | The generated workspace release format is independent of Lab manifests. Its schema 1 artifacts are not Lab imports. |

Every build validates [the API snapshot](api-1.0.json). It records package export paths, runtime value names and SHA-256 digests of normalized TypeScript declarations for ten runtime modules and four source adapters. The snapshot also captures internal declaration changes that may need review. To inspect a change, compile with the pinned TypeScript version and run node scripts/api.mjs --print. Review the declaration diff, consumer tests, changelog and migration impact before updating the baseline. A new candidate is required for API changes. A disposable copy with an unexpected declaration was rejected during rehearsal.

**Support proposal pending founder approval.** Evaluate this RC internally until the next candidate or stable release, with a review after one monthly sprint. Reproduce critical issues on the latest RC and deliver fixes as a new candidate. No production SLA. For stable 1.x, keep the documented package API compatible across minor and patch releases. Require a major version for incompatible changes. Propose security fixes on the latest 1.x minor until six months after the next major release. Reconfirm browser and adapter versions on every release. The preview manifest reader remains available through the 1.0 patch line with a review before 1.1.

## Upgrade and rollback · TT-16B

1. Save the verified previous host archive, application releases, dependency locks and known-good pointers. Keep the previous signing trust available through the rollback window. Use the [reviewed digests](rc-evidence.json).
2. Upgrade hosts first with app traffic still on 0.3.x manifests. Verify routing, session revocation, error handling and a mixed workspace. A preview host cannot run a 1.0.x manifest.
3. Promote a fresh immutable app version only after every serving host can read it. For signed delivery, advance the revision and verify the selected cohort and untouched siblings.
4. If recovery is needed, restore the previous compatible **apps first**. Reissue signed pointers at a higher revision. Revalidate them and verify the actual loaded app. Then restore the previous host and lockfile. Check the SDK, app state boundaries and retry. No data migration is performed.
5. Stop the rollout on any signature, ABI, integrity, isolation or recovery failure. Preserve the previous working release. A failed gate requires investigation and a new rehearsal.

## Reproduction

Use two clean checkouts of this commit with the same pinned toolchain. Prepare Playwright engines and their OS libraries, Gitleaks and the verified previous runtime archive from commit 9cb5026. Run the following in each checkout.

~~~sh
npm ci --ignore-scripts
npm run verify
npm run packages:check
npm run test:migration -- /path/to/tubatek-mfe-0.3.12-preview.1.tgz
npm run test:templates
node scripts/stress-composition.mjs
node scripts/stress-permissions.mjs
node scripts/check-remote.mjs
npm run test:adapters:stress
npm run perf:check
~~~

Compare the two ordinary runtime archives together on one machine.

~~~sh
npm run readiness -- /windows/tubatek-mfe-1.0.0-rc.1.tgz /linux/tubatek-mfe-1.0.0-rc.1.tgz
~~~

The comparison checks byte equality and the committed digest. The restricted GitHub Packages dry run uses different metadata. Compare those archives separately. No credentials or registry write are required for packing. A digest alone does not authenticate an archive.

## Rehearsal evidence

The package builds used clean installations on Windows 11 x64 and Ubuntu 24.04.3 x64 in WSL2. Ubuntu used temporary browser libraries with host library discovery disabled. The independent installation paths share one physical machine. The runtime and restricted dry-run archives each contained 23 verified files. Both pairs matched byte for byte. The [reviewed hashes](rc-evidence.json) identify the exact outputs. The ordinary archive is 20,156 bytes and the restricted candidate is 20,230 bytes.

The initial Windows run caught a schema 1 test fixture that inherited the new 1.0.x marker. The corrected fixture uses the historical 0.3.x marker and asserts rejection of the impossible pairing. No runtime validation was relaxed.

Both platforms passed the following checks.

- The SDK exercised an external consumer during the entire 0.3.12-preview.1 → 1.0.0-rc.1 → 0.3.12-preview.1 sequence, with the original runtime digest restored.
- The API comparison accepted the clean build and rejected a deliberately added declaration in a disposable copy. Three readiness tests covered incomplete evidence, missing scope and changed artifacts. The readiness gate exited nonzero on the actual open backlog.
- Composition disposed all 3,000 mounts with zero stale events. Permission stress recorded 500 aborts, 1,500 denials and zero stale results. Five integrations each completed 200 superseding session pairs.
- Vanilla and Vue template builds matched across systems. Local signed delivery blocked replay and revision collisions and accepted renewal. Hosted behavior remains pending.
- The [SBOM](sbom.cdx.json) inventory matched 68 locked components. Both npm audits reported zero known vulnerabilities. Gitleaks scanned the Windows working tree, packed files and local Git history. Scanning cannot establish absence of vulnerabilities or confirm redistribution rights.

A Windows smoke check also used the existing Contacts and Projects 1.4.0 Lab releases with the new host. Navigation retained the filter and left both application pointers unchanged.

| System | Chromium 151.0.7922.34 | Firefox 153.0 | WebKit 26.5 | Total |
| --- | --- | --- | --- | --- |
| Windows 11 | 74/74 | 74/74 | 74/74 | 222/222 |
| Ubuntu 24.04.3 WSL2 | 74/74 | 74/74 | 74/74 | 222/222 |

### Performance under the existing Sprint 13 limits

Each benchmark uses the median of five run-level p95 measurements. The first Ubuntu measurement during concurrent Windows tests exceeded the cold limit at 111.3 ms. The first standalone Windows measurement also exceeded its limit at 78.1 ms. Neither reference was changed. The results below are for the isolated Ubuntu rerun and a sequential Windows comparison against the previous Sprint 15 installation. Startup latency is variable on this machine. Repeat under controlled load before a stable decision.

| System and build | Cold p95 ms | Cold limit ms | Warm p95 ms | Median heap bytes |
| --- | --- | --- | --- | --- |
| Ubuntu RC | 61.6 | 101.64 | 1.2 | 2,837,492 |
| Windows Sprint 15 control | 54.2 | 60.24 | 0.9 | 2,838,332 |
| Windows RC | 54.5 | 60.24 | 0.7 | 2,838,428 |

All three comparison measurements passed the existing cold, warm and heap gates. These are local Lab measurements and do not predict hosted CDN latency.
