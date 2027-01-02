# E1–E3 workspace lifecycle verification

Baseline commit `3064defa43d20004a0e2fcb420527e21f059583a` declares `@tubatek/mfe` 1.2.0.
The fixture uses only synthetic local sessions and runs on a loopback server. The checks use
Node 24.11.1, TypeScript 5.9.3 and Playwright 1.62.1 on Windows. Temporary runtime files belong to
an ignored directory inside the worktree.

## E1. Review the existing lifecycle

- **Requirement and acceptance** — Identify the public entry points, ownership of resources and
  behavior on route change, session replacement, error and stop.
- **Dependency** — 1.2.0 baseline and the existing declaration/export snapshot.
- **Files and evidence** — [Runtime](../../packages/runtime/index.ts) owns `start`, `open`,
  `replace`, `sync`, `switchSession` and `stop`. A registration's `load(signal)` resolves
  an application whose `activate(ctx)` can return a disposer. An optional `update(ctx, signal)`
  keeps the same activation on eligible same-app navigation. A session switch aborts the old work
  and clears the state maps before binding and activating the fresh session.
  [Resources](../../packages/runtime/resources.ts) release native listeners and
  [events](../../packages/runtime/events.ts) unsubscribe on abort. An activation failure leaves
  the shell usable and offers one route retry.
- **Executed checks** — Chromium baseline with the new fixture had one pass and two failures.
  The basic lifecycle worked. Stopping while connecting a custom element emitted a stale active
  transition. Stopping from the outgoing disposer during a session switch bound and mounted
  another session.
- **Limitation and rollback** — The inspection covers the trusted workspace contract.
  E1 itself introduces no runtime change to revert.

## E2. Exercise mount, unmount, remount and failure recovery

- **Requirement and acceptance** — Mount in an independent shell outlet, remount through
  same-session route changes and a new session, isolate a partial activation failure, recover
  through Retry and verify live listeners at each lifecycle boundary.
- **Dependency** — E1 and the existing loopback server.
- **Files and evidence** — The [example shell](../../examples/lifecycle/shell.ts) and
  [page](../../examples/lifecycle/index.html) are served by [server.mjs](../../server.mjs).
  The [browser regression](../../tests/lifecycle.spec.mjs) checks old root detachment, state
  continuity and reset, intact shell controls, retry and navigation. It counts actual native
  add/remove registrations for the fixture event and reads the workspace bus count. Both counts
  are one after successful activation and zero after failure or stop.
- **Executed checks** — The example passes in the baseline Chromium run and the 23-test final
  Chromium run.
- **Limitation and rollback** — Listener assertions cover the fixture event and runtime bus.
  Revert the lifecycle change to remove the example, loopback routes and associated tests together.

## E3. Prevent stale lifecycle work after stop

- **Requirement and acceptance** — Preserve the stopped state and empty outlet when DOM connection,
  the outgoing session disposer or the shell's `bind` callback calls `stop()` synchronously.
  Suppress stale active transitions and prevent another mount after stop.
- **Dependency** — E1 findings and E2 browser coverage.
- **Files and evidence** — The [runtime](../../packages/runtime/index.ts) checks cancellation after
  DOM insertion, checks whether a session switch was superseded during teardown, and checks the
  session after binding before navigating.
  The [generated CDN module](../../cdn/index.js) and [manifest](../../cdn/SHA256SUMS) match
  the source. [The consumer guide](../consumer.md#exercise-the-workspace-lifecycle) shows how to
  run the example with the 1.2.0 API.
- **Executed checks** — The DOM and disposer regressions fail against the baseline. The shell
  bind regression fails before adding the bind guards, with unexpected mounts on both start and
  session switch. All 23 targeted Chromium cases pass after the fixes, including the existing
  1,000-mount teardown test. The lifecycle spec also passes on Chromium, Firefox and WebKit
  (12 cases). TypeScript compilation, the frozen declaration/export comparison and the CDN
  byte comparison pass.
- **Limitation and rollback** — Evidence covers the checkout and its generated ESM. Installed
  release artifacts were outside the local test scope. Revert the lifecycle commit to restore
  the previous runtime and corresponding CDN bytes.

## Reproduce

Run with locked dependencies installed and the Playwright Chromium browser available. Set
`TEMP` and `TMP` to a dedicated ignored directory inside the worktree and pick an unused
`TUBATEK_TEST_PORT` for the loopback fixture.

```sh
npx tsc -p tsconfig.json
node scripts/api.mjs
node scripts/cdn.mjs
npx playwright test tests/lifecycle.spec.mjs tests/workspace.spec.mjs tests/advanced-routing.spec.mjs tests/resources.spec.mjs tests/composition.spec.mjs --browser chromium
npx playwright test tests/lifecycle.spec.mjs --browser all
```

The commit containing this record is the rollback reference. Find it with
`git log -- docs/verification/E1-E3-lifecycle.md`.
