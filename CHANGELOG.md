# Changelog

## 1.2.1

- Answer documented questions on new Discussions ([#23](https://github.com/tubatek/mfe/pull/23))
- Preserve stopped workspace lifecycle across synchronous callbacks ([#24](https://github.com/tubatek/mfe/pull/24))

[Compare v1.2.0...v1.2.1](https://github.com/tubatek/mfe/compare/v1.2.0...v1.2.1)

## 1.2.0

- Standardize developer guides and release records in English ([#13](https://github.com/tubatek/mfe/pull/13))
- Explain the MFE runtime, repository models and engineering plan ([#14](https://github.com/tubatek/mfe/pull/14))
- Link the live multi-framework demo from the README and technical guide ([#15](https://github.com/tubatek/mfe/pull/15))
- Explain the App map and native browser module resolution ([#16](https://github.com/tubatek/mfe/pull/16))
- Learn &#64;tubatek/mfe through the Wiki and reproducible Lab trials ([#17](https://github.com/tubatek/mfe/pull/17))
- Report six dimensions of runtime quality in GitHub Actions ([#18](https://github.com/tubatek/mfe/pull/18))
- Publish versioned quality dashboard and enforce release budgets ([#19](https://github.com/tubatek/mfe/pull/19))
- Link directly to private vulnerability reporting ([#20](https://github.com/tubatek/mfe/pull/20))
- Add opt-in lifecycle timing, verified CSS reuse, retained views and adaptive prefetch ([#21](https://github.com/tubatek/mfe/pull/21))

[Compare v1.1.5...v1.2.0](https://github.com/tubatek/mfe/compare/v1.1.5...v1.2.0)

## 1.1.5

- Show a spinner for workspace and widget loads lasting more than 120 ms. Fast navigation stays free of loading text.
- Reserve the outgoing application's height during navigation to reduce scroll jumps. Remove the placeholder on success, failure, cancellation or shutdown.
- Respect reduced motion preferences and expose an accessible loading status. No API or dependency changes.

[Compare v1.1.4...v1.1.5](https://github.com/tubatek/mfe/compare/v1.1.4...v1.1.5)

## 1.1.4

- Avoid flashing the loading label on fast workspace switches. Slow transitions still show progress after 120 ms. Initial loads and route guards are unchanged.
- Generate changelog and GitHub release notes from merged PRs ([#10](https://github.com/tubatek/mfe/pull/10))

[Compare v1.1.3...v1.1.4](https://github.com/tubatek/mfe/compare/v1.1.3...v1.1.4)

## 1.1.3

- Prepare release PRs from a patch, minor or major selection ([#8](https://github.com/tubatek/mfe/pull/8))

[Compare v1.1.2...v1.1.3](https://github.com/tubatek/mfe/compare/v1.1.2...v1.1.3)

## 1.1.2
- Automate GitHub tags, release assets, jsDelivr checks and npm publication from merged version bumps.
- Update installation examples to 1.1.2. Runtime code, public APIs and dependencies are unchanged.

## 1.1.1
- Add TubaTek author, package description, keywords and project links to npm.
- Document npm installation and the runtime, testing and optional Vue entry points.
- Publish through GitHub Actions with npm Trusted Publishing. Runtime code and types are unchanged.

## 1.1.0
- Add the optional Vue entry with per-mount plugins, asynchronous setup, route updates and cleanup.
- Keep the original component factory. Vue stays an optional peer dependency.

### Routing
- Register an exact root, optional fallback and aliases. Canonical links use the primary path.
- Implement update to keep a mounted application across matching navigations.
- Reconcile external history writes with sync and handle browser hash changes.
- See the routing section in [the consumer guide](docs/consumer.md).

## 1.0.0
- Release the runtime and Testing SDK as pinned ESM files and a standalone archive.
- License TubaTek-owned material under Apache-2.0 and include third-party notices.
- Preserve the RC API snapshot and the 0.3.x manifest reader. See [stable release notes](docs/stable.md) for rollout, verification and remaining Public Preview trials.

## 1.0.0-rc.1 - private
- Freeze runtime and testing entry points, declaration signatures and source adapter contracts.
- Emit Lab schema 2 with runtimeRange 1.0.x and preserve the 0.3.x reader. Upgrade hosts first and restore compatible app releases before downgrading hosts.
- Exercise the Sprint 15 consumer and SDK before upgrade, on the RC and again after rollback.
- Add a backlog readiness report and cross-platform archive comparison. See [support and release conditions](docs/release-candidate.md). Stable release remains on hold.

## 0.3.12-preview.1 - private
- Add an optional browser Testing SDK and a consumer fixture with synthetic tenant checks.
- Ship offline English and Vietnamese developer guides and an upgrade and rollback rehearsal.
- Exercise identity, permissions, feature availability and audit decisions in the Lab.

## 0.3.11-preview.1 - private
- Add React 19, Custom Elements and Angular 21 adapters and a five-way lifecycle suite.
- Add a lazy Lab integration demo and an offline rehearsal for a restricted GitHub Packages runtime.
- Record the full-framework open-source intent while retaining private preview settings.

## 0.3.10-preview.1 - private
- Add workspace diagnostics, bounded session-local JSON traces and Lab inspection of slots, guards, dependencies and disposal.
- Add five-run Chromium latency and heap baselines with a 20 percent regression threshold.

## 0.3.9-preview.1 - private
- Add signed remote delivery with pinned public keys, expiry, key overlap and revocation, stable cohort selection and conditional publication.
- Exercise cache revalidation and timed per-app rollback with a loopback HTTP origin. Hosted CDN acceptance remains pending.

## 0.3.8-preview.1 - private
- Add host-defined capabilities, role-aware session replacement and revocable app and widget handles.
- Add a dedicated-origin iframe adapter, a two-origin test fixture and a local Access demo.

## 0.3.7-preview.1 - private
- Add createComposition and Widget for ordered, concurrent named slots with per-widget state, resource cleanup and retry.
- Add the Lab Board with three local widgets, history focus restoration and keyboard checks.

## 0.3.6-preview.1 - private
- Scaffold Vue and Vanilla apps with the local TubaTek CLI. Build versioned workspaces, validate release hashes and serve on loopback.
- Exercise generated workspaces across Chromium, Firefox and WebKit.

## 0.3.5-preview.1 - private
- Add typed shared slots, cancellable commands and per-session host services with runtime validation.
- Check optional event contracts and revoke old views on session changes.
- Demonstrate aggregate-only state across Contacts and Projects. Exercise 1,000 A/B switches per browser.

## 0.3.4-preview.1 - private
- Add opt-in scoped CSS and Shadow DOM with activation-owned styles, events, timers, frames, observers, dialogs and tasks.
- Show isolation mode in Lab and demonstrate a keyboard-accessible modal in Vue Projects.
- Add 1,000 mount/unmount cycles per browser and a Chromium post-GC resource comparison.

## 0.3.3-preview.1 - private
- Resolve shared and private dependency graphs with numeric version selection, conflict detection and deterministic locks.
- Add schema 2 release checks, lazy Vue sharing and a Shared modules field in Lab. Retain schema 1 rollback.
- Ship the resolver and declarations in the core preview archive.

## 0.3.2-preview.1 - private
- Add named nested routes, URL generation, guard cancellation and deadlines, redirects and replace.
- Add project and task deep links and a tenant-specific settings example in the Lab.
- Include router ESM and types in the local archive. Existing prefix registrations still work.

## 0.3.1-preview.1 - private
- Add bilingual quickstart, isolated ESM runtime archive and consumer checks.
- Add CycloneDX inventory, license checks, security policy and release review.
- Restrict Lab hosts and browser capabilities. Validate app IDs before release lookup. Keep the 0.3.x ABI.

## 0.3.0-alpha.1
- Independent app manifests, SHA-256 verification and rollback.

## 0.2.0-alpha.1
- Vue adapter, session lifecycle, typed events and Lab.

## 0.1
- Local ESM workspace, navigation and activation lifecycle.
