# TubaTek MFE technical guide

TubaTek MFE is a browser runtime for composing applications. A **shell** owns the page and navigation. Each child app owns its UI inside a DOM node supplied by the runtime. A route change can replace a Vue feed with a React checklist while the header stays mounted.

Use this pattern when features need different frameworks, separate owners or independent release schedules. A single framework with ordinary lazy routes is simpler when one team ships all features together and shares the same state model.

[Microfrontend Wiki](https://github.com/tubatek/mfe/wiki) · [Online demo](https://tubatek-mfe.speechy.vn/) · [Demo source](https://github.com/tubatek/mfe-demo)

## Start with a working example

| Goal | Where to start |
| --- | --- |
| Try the demo in your browser | [Online demo](https://tubatek-mfe.speechy.vn/) |
| Run the multi-framework demo locally | [mfe-demo](https://github.com/tubatek/mfe-demo) |
| Inspect the runtime in this repository | [Lab quickstart](../../quickstart.md) |
| Trace one navigation and its cleanup | [Runtime architecture](architecture.md) |
| Decide how teams build and publish | [Repositories and pipelines](delivery.md) |
| Compare current work with proposed extensions | [Implementation plan](plan.md) |

With Node.js 24 and npm, run the demo without a cloud account.

```sh
git clone https://github.com/tubatek/mfe-demo.git
cd mfe-demo
npm ci
npm start
```

Open [the local demo](http://127.0.0.1:4178/). In the Network panel, filter for `app.js`. Open Feed, search for Vue, switch to React and go Back. The feed returns with your filter. Reload the page to clear it. The runtime Lab in this repository is a separate example on port 4173.

## What lives where?

```mermaid
flowchart TD
  Browser["Browser URL and history"] --> Shell["Shell · route table and session"]
  Shell --> Header["Persistent Vue header"]
  Shell --> Runtime["@tubatek/mfe · workspace"]
  Runtime --> Outlet["One active route in main"]
  Outlet --> Vue["Dashboard or Feed · Vue"]
  Outlet --> React["Task list · React"]
  Outlet --> Angular["Estimator · Angular"]
  Outlet --> Elements["Palette · Web Components"]
  Shell --> Design["@tubatek/ui · theme and locale"]
  Design -.-> Header
  Design -.-> Outlet
```

The demo has seven bundles. The shell and header stay in the page, and the workspace selects one of five routed apps. Connections below the outlet show alternatives. For multiple simultaneous outlets, see [composition](../../composition.md).

The [App map](architecture.md#app-map) connects module aliases to bundle URLs using the browser’s native import map. The shell decides which modules are trusted. The runtime manages activation and cleanup. The UI package supplies controls, appearance and adapters. The hosting provider serves static files. Each layer can change independently if its contract holds.

## A minimal application

Install `@tubatek/mfe` in a bundled browser project and provide a `<main>` element. Serve the host page at `/orders`. The example uses a relative module to make the loading boundary explicit.

```js
// shell.js
import { createWorkspace } from '@tubatek/mfe'

const workspace = createWorkspace(document.querySelector('main'), [
  { id: 'orders', path: '/orders', load: () => import('./orders.js') }
], { session: { tenant: 'demo', locale: 'en' } })

await workspace.start()
window.addEventListener('pagehide', event => {
  if (!event.persisted) workspace.stop()
})
```

```js
// orders.js
export function activate({ root, state, signal }) {
  const button = document.createElement('button')
  const render = () => {
    button.textContent = 'Orders viewed: ' + (state.get('views') ?? 0)
  }
  render()
  button.addEventListener('click', () => {
    state.set('views', (state.get('views') ?? 0) + 1)
    render()
  }, { signal })
  root.append(button)
  return () => button.remove()
}
```

The state map belongs to this app in the current session. The listener belongs to one activation. Navigating away ends the listener, while returning can reuse the count. A full refresh creates a new workspace.

**Next** · [Follow the route through the runtime](architecture.md).
