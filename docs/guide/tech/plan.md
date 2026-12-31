# MFE engineering plan

[Technical guide](README.md) · [Existing roadmap](../../roadmap.md) · [Historical backlog](../../backlog.csv)

This plan extends the released runtime with learning materials and a runnable consumer. Runtime versions and release evidence remain separate from demo changes.

| Phase | Owner | Deliverable and exit test | Scope |
| --- | --- | --- | --- |
| 1. Explain | Runtime maintainers | [Architecture](architecture.md) and [delivery patterns](delivery.md) with Mermaid diagrams, source links and a lifecycle example | Current documentation |
| 2. Run locally | Demo maintainers | [Demo](https://github.com/tubatek/mfe-demo) installs from the root lockfile, starts with npm and covers all five routes in Chromium, Firefox and WebKit | Current implementation |
| 3. Prepare hosting | Platform maintainers | One manual selector, provider configs, credential checklist, rewrite tests and rollback instructions | Templates only |
| 4. Pilot one provider | Account owner and operator | Approve an account, region, limits and deletion plan. Publish a disposable preview. Check HTTPS, five deep links, missing JS, notices and three engines. Record actual charges and remove the preview | Requires separate approval |
| 5. Measure and optimize | Demo maintainers | Capture initial bytes, time to first active route and warm navigation across at least three repeated runs. Compare the Angular JIT bundle with an AOT build before changing defaults | Proposed |
| 6. Split builds | Platform and feature owners | Track affected workspaces. Rebuild shared dependencies, reconstruct a complete snapshot and compare digests for unchanged apps | Proposed when build time warrants it |
| 7. Rehearse independent delivery | Runtime and platform owners | Publish two fixture versions, reject an incompatible candidate, simulate a concurrent update and restore one app without changing siblings | Proposed before multi-repo adoption |
| 8. Operate | Release owner | Document support windows, monitor failed activations, practice recovery and review dependency changes and notices | Recurring after adoption |

## Evidence and decision rules

For each pilot record commit, environment, tool versions, artifact digest, route results, cost assumptions, actual spend, rollback outcome and outstanding issues. Exclude credentials and personal data. Keep the local path functional even if all cloud targets are disabled.

A provider is verified only after a live trial. A passing local suite covers the browser application. YAML checks cover workflow structure. Neither demonstrates provider permissions, CDN propagation or billing behavior.

Review [runtime diagnostics](../../diagnostics.md) and [release evidence](../../stable.md) before proposing a new package version. Track changes to runtime APIs in the runtime repository and hosting changes in the demo.
