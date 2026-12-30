# TubaTek MFE · Developer Preview 15

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

[Quickstart and feedback](quickstart.md) · [Runtime contract](contract.md) · [Integration matrix](adapters.md)

## Host and child applications

The host manages routing, authentication and permissions. Each app can live in its own directory or project. Provide a `main` element and serve the host page at `/orders`. The Lab [workspace](../examples/workspace/main.ts) mounts Contacts and Projects.

~~~js
// host.js
import {createWorkspace} from '@tubatek/mfe'

const workspace = createWorkspace(document.querySelector('main'), [
  {id:'orders', path:'/orders', load:()=>import('./orders.js')}
], {session:{tenant:'demo',role:'viewer',locale:'en'}})
await workspace.start()
// Call workspace.stop() when removing the host.
~~~

~~~js
// orders.js
export function activate({root,resources}) {
  const button = document.createElement('button')
  button.textContent = 'Orders'
  resources.listen(button,'click',()=>{ button.textContent = 'Selected' })
  root.append(button)
  return ()=>button.remove()
}
~~~

Use `load` to resolve apps by path. Each call to `activate` receives a dedicated DOM container. Use `signal` to cancel requests and `onDispose` to release resources even if setup fails. Call `workspace.switchSession` when the tenant or role changes. See [independent deployments](remote.md) for per-app versioning.

## TT-15A · Browser contract

Run **npm run test:sdk** with Playwright Chromium installed to verify the current preview without an older archive. To integrate your own fixture, run npm run preview. Install the verified local archive in an isolated consumer, bundle the [fixture](../examples/sdk/fixture.mjs) with an ESM bundler and call checkFixture() from a fresh, otherwise empty HTTP page at /contract. The [migration runner](../scripts/migration.mjs) performs this end to end. The production entry never imports the SDK.

~~~js
import {runContract} from '@tubatek/mfe/testing'
import * as orders from './orders.js'

const result = await runContract(orders, {
  timeoutMs: 3000,
  rendered: root => !!root.querySelector('button')
})
if (!result.ok) throw Error(result.code)
~~~

The harness starts a real workspace as viewer, mounts tenant first, changes to second and stops. It checks fresh state, a mounted root, abort and detachment. Default rendering requires a child node. Supply synchronous rendered(root, tenant) and released() predicates for business assertions and outstanding handles. A released probe runs before the second activation and after stop. Return true on success. Test a trusted, self-contained fixture without host services. External connections and closures require explicit probes. The harness cannot preempt synchronous loops or guarantee cancellation of work ignoring AbortSignal. Close each test page after use.

| Code | Meaning and corrective action |
| --- | --- |
| environment | Use a browser at /contract and an integer timeout of 1–60000 ms. |
| activation | Check activate, runtime failure and optional synchronous disposer shape. |
| render | Check the DOM or custom assertion, including stale data after switching tenant. |
| isolation | Verify fresh session state and expected tenant. |
| cleanup | Check abort, detached roots, registered cleanup callbacks and released probe. |
| timeout | Check unresolved activation and signal handling. Dispose the browser page. |

Run npm run test:all for positive and negative contracts, including thrown private error text, empty DOM, incorrect disposer, stale tenant content, failed cleanup and timeout. The result contains only ok and an optional fixed code. Fixture code runs with host privileges and can write its own logs.

## TT-15B · Offline guides and migration

Run npm run docs:build and copy the entire dist/portal directory. Open index.html locally or visit /docs/index.html in Lab. Both languages work without a network request. Package installation and browser downloads require prior preparation.

For 1.0.0 keep the trusted candidate 1.0.0-rc.1 from commit 03f0475, its lockfile and the consumer manifest. From the Sprint 16 checkout with dependencies and Playwright Chromium installed run

~~~sh
npm run test:migration -- /path/to/tubatek-mfe-1.0.0-rc.1.tgz
~~~

The runner pins the previous SHA-256, checks the new build sidecar, installs previous → current → previous offline in one temporary consumer, rebuilds the same host and checks mount and stop at every step. Each step runs the external SDK fixture. The final step checks the original installed runtime digest. Keep SDK imports out of production bundles. To revert a real consumer restore its package manifest, lockfile and verified archive, run npm ci --offline --ignore-scripts with a prepared cache, rebuild and smoke-test the previous host. No persistent business data or remote deployment is involved.

## TT-15C · Host integration

Open /access in Lab. The [host](../examples/workspace/host.ts) gets a synthetic identity from the controls. Only a North Studio reviewer at the access route with the report flag enabled may invoke report.read. Viewer or South returns denied. A disabled flag or provider exception returns unavailable. Changing a role, tenant or flag recreates the session, clears the previous decision and revokes old handles. The sample audit sink displays one decision code without identity, payload or error message. This demo has no durable audit storage. A real backend must authenticate the principal, enforce authorization and record its own audit events.

## TT-15D · Independent review

Run the [15-minute trial](quickstart.md) with two independent developers. Leave A and B open until their anonymized feedback is recorded and reviewed. Automated clean installs provide regression evidence only.

## Verification matrix · 0.3.12-preview.1

Both clean installs used Node 24.11.1, npm 11.18.0, Playwright 1.62.1 and the same lockfile. Ubuntu used temporary browser libraries under WSL2 with automatic host-library discovery disabled. Windows and Linux exercised the same [adapter contracts](adapters.md) for Vanilla, Vue 3.5.48, React 19.3.1, Custom Elements and Angular 21.2.28. These versions describe the test environment, without committing to a support window.

The external consumer check and previous → current → previous exercise passed on both platforms. The local preview contained 23 files and 20,107 bytes with SHA-256 4d77ddb058e298602e4a08dda7951a0378e10589fbdf6782f5a4824c30be1e0a. The previous archive digest before and after rollback was 1e6a9d1d04ee557342fb2462f642d2867210cafedf32c2ce74336c55744a653d.

The first quickstart assertion incorrectly expected Contacts immediately after retry. The test now verifies the recovered Projects count, then explicitly returns to Contacts. WebKit rejected local file navigation in simulated offline mode. The offline test now blocks HTTP(S), records every non-file request and requires zero. Additional Windows Chromium axe scans of /access and /docs/index.html at 360 and 1280 CSS pixels reported zero violations.

| OS | Chromium 151.0.7922.34 | Firefox 153.0 | WebKit 26.5 | Full suite |
| --- | --- | --- | --- | --- |
| Windows 11 x64 | 72/72 | 72/72 | 72/72 | 216/216 |
| Ubuntu 24.04.3 x64 | 72/72 | 72/72 | 72/72 | 216/216 |

Each run includes an automated quickstart on all three engines. Both npm audits reported zero known vulnerabilities. The Windows checkout also passed the SBOM inventory and Gitleaks checks.

Both performance gates passed with unchanged baselines. Median run-level p95 for cold and warm transitions was 53.4 ms and 1.0 ms on Windows and 73.5 ms and 1.0 ms on Ubuntu. Median heap readings were 2,838,332 and 2,837,396 bytes respectively.

On each OS the composition stress test disposed 3,000 of 3,000 mounts with zero stale events. The permissions test recorded 500 aborts, 1,500 denials and zero stale results. All five adapters finished 200 replacement pairs each. The Vanilla and Vue template digests matched across platforms. Remote replay and revision collision checks passed locally. No hosted CDN was exercised.
