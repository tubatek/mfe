# Framework adapters · Sprint 14

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

Use npm start, then open [Frameworks](http://127.0.0.1:4173/integrations). Enter a draft, increment the React counter, trigger a render failure and retry just that slot. The draft stays mounted. The counter restores its saved value from the current session. Changing tenants resets both widgets.

The source adapters implement Application. Import them from this checkout until packaging and licensing are approved. The runtime tarball has no third-party dependencies. Only the Lab integration route loads the production React chunk. The Angular fixture uses a separate browser test document. The existing CLI templates remain Vue and Vanilla.

| Integration | Entry point | Lifecycle |
| --- | --- | --- |
| Vanilla TypeScript | Application.activate | Use context.resources, context.onDispose or a returned disposer. |
| Vue 3.5 | packages/vue/index.ts | A fresh Vue instance is mounted and unmounted for each activation. |
| React 19.3 | packages/react/index.ts | A fresh root renders with flushSync. Uncaught render errors signal failure. The host disposes the root. |
| Custom Elements | packages/elements/index.ts | The shell registers a definition once. Each activation creates a fresh instance of that definition and configures it before insertion. |
| Angular 21.2 | packages/angular/index.ts | The adapter creates an isolated application and injector, attaches a standalone component and destroys its view and application on disposal. |

## React

~~~ts
import {createElement as h, useState} from 'react'
import {reactApp} from './packages/react/index.js'

const counter = reactApp(({context}) => {
  const [count, setCount] = useState(0)
  return h('button', {
    onClick: () => { if (!context.signal.aborted) setCount(n => n + 1) }
  }, String(count))
}, {strict:true})
~~~

Register counter via load: async () => counter. React development Strict Mode runs effect setup and cleanup more than once. Return a cleanup from every effect that owns resources. Render is pure. Event handlers and asynchronous callbacks own error handling and should call context.fail() for fatal errors. Use context.state for values that should survive a retry within a session.

## Custom Elements

~~~ts
import {elementApp} from './packages/elements/index.js'

class Note extends HTMLElement {
  connectedCallback() { this.textContent = 'Ready' }
}
if (!customElements.get('tt-note')) customElements.define('tt-note', Note)
const note = elementApp('tt-note', (element, context) => {
  return context.resources.listen(element, 'click', () => context.state.set('visited', true))
})
~~~

Use disconnectedCallback for native subscriptions owned by the element. The definition remains in the browser registry. Do not put session data into static fields, global singletons or HTML attributes. Report lifecycle callback failures explicitly through context.fail().

## Angular

~~~ts
import {Component, inject} from '@angular/core'
import {angularApp, MFE_CONTEXT} from './packages/angular/index.js'

@Component({standalone:true, selector:'tt-panel', template:'Ready'})
class Panel {
  readonly context = inject(MFE_CONTEXT)
}
const panel = angularApp(Panel)
~~~

Use the Angular application build pipeline for AOT compilation. The test fixture uses Angular JIT in an isolated test document for lifecycle coverage. It neither enables JIT in the Lab nor changes the Lab CSP. Production AOT packaging and application-specific providers require separate integration tests.

## Common suite

After npm run build, run npx playwright test tests/adapters.spec.mjs --browser all. Each fixture handles failure, retry, 25 session replacements, a single active listener and final shutdown. The tests assert exact listener release counts and no response after stop. React development Strict Mode also exercises repeated commits. The separate production Lab test verifies lazy loading, render failure recovery, sibling preservation and tenant reset.

These adapters run trusted code in the same JavaScript realm. Use the [sandbox](permissions.md) for untrusted extensions.

## Interrupted activation drill

Run npm run test:adapters:stress with Chromium installed. For each integration the harness starts a session replacement and immediately supersedes it, 200 times. After every pair it verifies the latest tenant text and exactly one live listener. Shutdown must remove all roots and listeners. These are synthetic in-process checks.

| Fixture | Listener setups | Cleanups | Expected pings | Stale observations |
| --- | ---: | ---: | ---: | ---: |
| Vanilla | 401 | 401 | 200 | 0 |
| Vue | 401 | 401 | 200 | 0 |
| React development Strict Mode | 802 | 802 | 200 | 0 |
| Custom Elements | 201 | 201 | 200 | 0 |
| Angular | 201 | 201 | 200 | 0 |

Both Windows 11 and Ubuntu 24.04.3 under WSL2 recorded these counts independently. Custom Elements connect only after insertion. The interrupted Angular bootstrap never reached component creation. Strict Mode exercises a second effect setup and cleanup cycle. Listener counters measure the fixture contract and do not establish a general heap bound.

## Sprint 14 performance check

Chromium measured the same Contacts and Projects workload and references as [Sprint 13](diagnostics.md). Cold and warm times below are medians of five run-level p95 readings. The initial Windows cold measurement was 79.1 ms, above the 60.24 ms limit. The Lab now defers both the React and Custom Elements adapters to the Frameworks route. The integration test checks the network requests before and after opening that route.

| Platform | Cold ms | Warm ms | Median heap bytes | Gate |
| --- | ---: | ---: | ---: | --- |
| Windows 11 | 48.7 | 0.8 | 2,834,968 | Pass |
| Ubuntu 24.04 WSL2 | 65.5 | 1.5 | 2,834,032 | Pass |

These observations establish the shell budget on this machine. They do not estimate the initial cost of loading a customer React or Angular application. The local Frameworks route also passed a manual automation check at widths 320 and 1280 including failure, retry and preservation of the sibling draft.

Final Sprint 14 regression passed 204/204 browser cases on each of Windows 11 and Ubuntu 24.04.3 under WSL2, with 68 per engine in Chromium, Firefox and WebKit. Ubuntu used temporary browser libraries and disabled automatic system library discovery. Both systems used Node 24.11.1 and npm 11.18.0.
