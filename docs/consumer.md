# TubaTek MFE

TubaTek MFE lets one browser host route between independently deployed web apps. Each app controls how it mounts, updates and cleans up. The core ships as native ES modules with TypeScript declarations and no required runtime dependencies.

[Source](https://github.com/tubatek/mfe) · [Release notes](https://github.com/tubatek/mfe/releases/tag/v1.1.2) · [Issues](https://github.com/tubatek/mfe/issues) · [Apache-2.0](https://github.com/tubatek/mfe/blob/main/LICENSE)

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
{"imports":{"@tubatek/mfe":"/runtime/1.1.2/index.js","@tubatek/mfe/vue":"/runtime/1.1.2/vue.js","vue":"/vendor/vue.js","@example/orders":"/orders/3/app.js"}}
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
