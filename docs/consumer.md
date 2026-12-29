# TubaTek MFE core - 1.1.0-alpha.1

This local package contains the browser runtime, optional testing entry point and its TypeScript declarations. TubaTek code is licensed under Apache-2.0. It has no npm dependencies, Vue adapter, Lab, server or release CLI. Use a modern browser and a bundler that resolves npm ESM imports. Serve a fallback to the host page for deep links.

From the source checkout run npm run preview. In a separate project run npm install --ignore-scripts /path/to/dist/preview/tubatek-mfe-1.1.0-alpha.1.tgz. Compare its SHA-256 with the trusted build output before installation.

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

## Advanced routing (development preview)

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
