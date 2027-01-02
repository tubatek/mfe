# TubaTek MFE

TubaTek MFE lets one browser host route between independently deployed web apps. Each app controls how it mounts, updates and cleans up. The core ships as native ES modules with TypeScript declarations and no required runtime dependencies.

[Source](https://github.com/tubatek/mfe) · [Release notes](https://github.com/tubatek/mfe/releases/tag/v1.2.0) · [Issues](https://github.com/tubatek/mfe/issues) · [Apache-2.0](https://github.com/tubatek/mfe/blob/main/LICENSE)

## Install

```sh
npm install @tubatek/mfe
```

Import the runtime from `@tubatek/mfe` and the contract test helpers from `@tubatek/mfe/testing`. For the optional `@tubatek/mfe/vue` adapter, install Vue 3.4 or later in the Vue 3 series.

## Mount your first application

Use a modern browser and an ESM bundler. Configure your server to return the host page for deep links.

Mount a trusted application at /hello with an empty main element in the host.

```ts
import { createWorkspace } from '@tubatek/mfe'

const workspace = createWorkspace(document.querySelector('main')!, [{
  id: 'hello',
  path: '/hello',
  async load() {
    return {
      activate({root}) {
        root.textContent = 'Hello from TubaTek'
      }
    }
  }
}])
await workspace.start()
await workspace.open('/hello')
// Call workspace.stop() when tearing down the host.
```

All code runs with host privileges. Only load reviewed applications. Never use client routing or the session context to authorize access to data. See the release notes for the tested compatibility matrix.

Use the separate @tubatek/mfe/testing entry point in a disposable browser page at /contract. Call await runContract(app) and check result.ok. The SDK exercises two synthetic tenants. Only run trusted fixtures.

## Exercise the workspace lifecycle

Run the [framework-free example](../examples/lifecycle/shell.ts) from a source checkout with
`npx tsc -p tsconfig.json` and `node server.mjs`, then open [the lifecycle page](http://127.0.0.1:4173/lifecycle).
The shell owns the controls and gives the workspace a separate outlet.

- **Remount module** opens a query variant of the same route. The module implements `activate`,
  so each navigation creates a fresh root and listeners. Its state map keeps the mount count
  within the same session.
- **Change session** calls `switchSession` at the current URL. The new context contains a fresh
  session snapshot and the mount count starts over. Choose a session-neutral URL before switching
  if a route contains a session-specific identifier.
- **Open failing module** throws after registering listeners. The runtime clears that activation and
  shows a Retry button inside the outlet. The shell remains usable and can open another route.
- **Send pulse** exercises both a browser listener registered with `ctx.resources.listen` and a bus
  subscription registered with `ctx.events.on`. They expire when the activation ends. For
  subscriptions acquired outside these APIs, register cleanup with `ctx.onDispose` immediately,
  before any later initialization can fail.
- **Stop workspace** clears the outlet and releases workspace navigation listeners. Create a new
  workspace if the shell needs to mount again.

## Advanced routing

Register the root explicitly. Without fallback it matches only /. With fallback it also handles
otherwise unclaimed paths. Prefixes match whole segments. Aliases share application identity,
permissions, state, guards and children. All explicit prefixes must be disjoint. A declared child
tree still rejects unknown children. Named links always use the primary path.

```ts
const host = createWorkspace(outlet, [
  { id: 'home', path: '/', fallback: true, load: () => import('./home.js') },
  { id: 'catalog', path: '/catalog', aliases: ['/products'], load: () => import('./catalog.js') }
])
await host.start()
```

An app can export update alongside activate. Apps that only export activate still remount.
The runtime runs guards before committing the new URL. A session change always disposes the
old application. A failed update uses the ordinary error and retry flow.

```ts
import type { Context } from '@tubatek/mfe'
export function activate(ctx: Context) {
  ctx.root.textContent = ctx.route.href
}
export function update(ctx: Context, navigation: AbortSignal) {
  if (!navigation.aborted) ctx.root.textContent = ctx.route.href
}
```

The current context tracks the committed route. Capture ctx.route before awaiting asynchronous
work and check navigation.aborted before applying its result. ctx.signal lasts for the entire mount.
The host observes popstate and hashchange. Use host.open or host.replace for cross-app navigation.
An embedded router that writes history directly can call host.sync() after a successful internal
navigation. For example, with Vue Router, install this hook once and dispose it with the app.

```ts
const off = router.afterEach((_to, _from, failure) => {
  const href = location.pathname + location.search + location.hash
  if (!failure && host.route?.href !== href) void host.sync()
})
ctx.onDispose(off)
```

sync reads the existing location and never pushes another history entry. A denied external
navigation blocks the view because the browser has already changed the URL. Keep cross-app
guards in the host. sync does not install a history monkey patch or configure server rewrites.

## Vue lifecycle

Install Vue 3.4 or later in the 3.x line in your host. Import the optional adapter from
the Vue subpath. For browser modules map the bare vue specifier to the same Vue build
used by your application and load vue.js from the matching framework artifact.

```ts
import { defineVueApplication } from '@tubatek/mfe/vue'
import { h, inject, shallowRef, type ShallowRef, type App } from 'vue'

const paths = new WeakMap<App, ShallowRef<string>>()
const screen = defineVueApplication({
  component: {
    setup() {
      const path = inject<ShallowRef<string>>('path')!
      return () => h('p', path.value)
    }
  },
  setup(app, ctx) {
    const path = shallowRef(ctx.route.href)
    app.provide('path', path)
    paths.set(app, path)
    return () => { paths.delete(app) }
  },
  update(app, ctx, signal) {
    if (!signal.aborted) paths.get(app)!.value = ctx.route.href
  }
})
export const { activate, update } = screen
```

Install plugins with app.use in setup. Each activation receives a fresh app. For async work
pass ctx.signal to cancellable APIs and register cleanup with ctx.onDispose immediately after
acquiring a resource. A returned cleanup runs after normal Vue unmount, or immediately if
setup completes after cancellation. Cleanup is synchronous. A setup failure triggers host
recovery. Vue errors also reach the host when a plugin has installed an error handler.

Omit update to remount on every navigation. The original vueApp(ctx => component) factory
remains available. Keep mutable state scoped to a single activation.

## Native import maps

A browser host can resolve bare module names with a native import map.
Place the map before the first module script. Serve the complete versioned
runtime directory so its relative imports resolve. These are example paths
on your own origin. Use trusted immutable assets.

```html
<script type="importmap">
{"imports":{"@tubatek/mfe":"/runtime/1.2.0/index.js","@tubatek/mfe/vue":"/runtime/1.2.0/vue.js","vue":"/vendor/vue.js","@example/orders":"/orders/3/app.js"}}
</script>
<main></main>
<script type="module">
  import { createWorkspace } from '@tubatek/mfe'
  const host = createWorkspace(document.querySelector('main'), [
    { id: 'orders', path: '/orders', load: () => import('@example/orders') }
  ])
  await host.start()
</script>
```

The host owns URL resolution. Direct URL loaders work without a map.
A bundler may resolve these imports at build time unless marked external.
An import map alone does not verify application integrity or grant isolation.

## Performance APIs on the development branch

These examples target the candidate build. Use an archive built from this branch until a release includes the new exports.

### Prepare immutable assets on intent

Create handles once per registration and **per session** inside the workspace bind callback. A new bind must replace the old handles. Key handles by the exact immutable release, never just a logical app name. Activate only through the guarded router. Prefetch is optional, does not run route guards and must only prepare public, side-effect-free assets.

```ts
import {createWorkspace, createWarmLoader, createStylesheet, createPrefetchBudget} from '@tubatek/mfe'
import type {Application} from '@tubatek/mfe'

function prepare(signal: AbortSignal, url: string, integrity: string,
                 loadVerified: (signal: AbortSignal) => Promise<Application>) {
  const code = createWarmLoader(signal, loadVerified)
  const css = createStylesheet(signal, url, integrity)
  const admit = createPrefetchBudget(signal, {concurrency: 2, requests: 4, bytes: 500000})
  return {
    hint: () => admit(120000, code.prefetch),
    hintStyle: () => admit(30000, css.prefetch),
    async load() {
      const app = await code.load()
      return {
        async activate(ctx) {
          await css.use(ctx.signal)
          ctx.signal.throwIfAborted()
          return app.activate(ctx)
        },
        update: app.update?.bind(app)
      } satisfies Application
    }
  }
}
```

Use one shared admission function across all registrations for a session-wide budget. Invoke hints from pointer intent, keyboard focus or an idle callback. Check access before scheduling. Background work skips hidden documents, Save-Data and 2G hints, and limits 3G to one concurrent operation. When hints are unavailable, configured limits apply. Each admission spends its estimated bytes and one request even on failure. These are estimates per task, not measured socket traffic. Repeated hints for the same asset should be coalesced by the host. Foreground loads bypass the budget.

The loader shares a promise, retries after rejection, and drops the value at session abort. Navigation cancellation does not cancel preparation shared by other consumers. The producer must honor the session signal, verify bytes before use and never return a live UI instance. The browser may retain imported modules after the handle expires. One document stylesheet per handle stays inactive until use, becomes inactive again when all activation signals end and is removed on session abort. Supply a trusted HTTPS URL, a pinned SHA-256 SRI value, CORS and an appropriate style-src policy. Use the existing scoped or shadow style APIs for isolated styles. Inactive links retain memory and preserve first-insertion cascade order. Bound the number of handles and recreate them when a release changes.

### Retain one synchronous view per registration

```ts
import {createRetainedView} from '@tubatek/mfe'

// Construct once in bind with its session signal. Return this application from load.
const view = createRetainedView(sessionSignal, ctx => {
  const list = document.createElement('ul')
  ctx.root.append(list)
  return {
    suspend() { return true },
    resume(next) { list.lang = next.session.locale },
    dispose() { list.remove() }
  }
})
```

Only use this opt-in adapter for a view whose subscriptions, timers and data can be paused safely. The framework mount owns a child div. Its previous activation signal expires before suspension. Pause background work, discard references to old contexts and return true synchronously to park the detached view. Return false to destroy it. Rebind to the fresh context, recheck access and refresh stale data on resume. A failed resume disposes the view. Dispose parked views on session expiry via the bind signal. Never reuse the adapter across registrations or use it for sensitive views requiring immediate destruction, async mount hooks, or nested composition. No generic framework suspension is inferred.

### Phase timing

Pass an optional measure callback to createWorkspace. Each event contains only app ID, step and duration in milliseconds. Guards include redirects. Dispose, load, activate and commit are separate elapsed intervals. Activation includes work awaited inside the application, such as CSS. Second-frame is measured from the navigation start through two animation callbacks after commit and is skipped for superseded views. It does not guarantee paint, data readiness or LCP. Existing observe events and the redacted diagnostic snapshot keep their original formats. No telemetry is uploaded.
