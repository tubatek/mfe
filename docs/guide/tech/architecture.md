# From a URL to a mounted app

[Guide home](README.md) · [Delivery models](delivery.md)

Trace a click on **Feed** in [the shell](https://github.com/tubatek/mfe-demo/blob/main/shell/src/main.js). The header sends a path to `workspace.open`. The runtime resolves it against registered paths, evaluates applicable guards and starts a render for the accepted destination. The demo has no login or business API.

```mermaid
sequenceDiagram
  actor User
  participant H as Header
  participant W as Workspace
  participant B as Browser
  participant F as Feed
  User->>H: Choose Feed
  H->>W: open('/feed')
  W->>W: Resolve route and close previous activation
  W->>B: Load registered ESM module
  alt Load succeeds and navigation is current
    B-->>W: Module
    W->>F: activate(context)
    F-->>W: Cleanup callback
    W->>W: Attach host and report active
    W-->>H: Update selected link
  else Import fails
    W-->>User: Show error and Retry
    User->>W: Retry
    W->>B: Request a fresh module URL
  end
```

### What the browser loads

### App map

The [App map](https://github.com/tubatek/mfe-demo/blob/main/shell/index.html) lists the module aliases and entry URLs used by the demo. The shell implements it with a [native browser import map](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap). Keep `<script type="importmap">` and the JSON `imports` key in HTML. No extra plugin or configuration format is required.

| Layer | Feed example | Responsibility |
| --- | --- | --- |
| Shell route | `/feed` | Select the Feed app |
| Loader | `import('@demo/feed')` | Request the registered module |
| App map | `@demo/feed` → `/feed/app.js` | Resolve the alias to a bundle URL |
| Workspace | `activate(context)` | Mount the module in the active outlet |

The shell supplies a fixed loader for each route. esbuild leaves Vue and the demo aliases external so the browser resolves them at runtime. React and Angular are bundled into their respective apps. Look for those requests only after opening the corresponding route.

The [runtime implementation](../../../packages/runtime/index.ts) creates a mount scope, calls `activate` with a dedicated root and attaches the host after activation succeeds. Components that measure layout during setup should wait until the root is connected. A module can implement `update` for compatible same-app navigation. The demo loader exposes activation only, so returning to a route creates a fresh view.

### Why a late response cannot replace the next page

If someone navigates from Feed to React while Feed is loading, the old activation is aborted. An ESM import may still finish. The runtime checks cancellation before activating or publishing its result. Pass `signal` to your own requests and register cleanup immediately, especially before another await.

```js
export async function activate({ root, signal, onDispose }) {
  const observer = new ResizeObserver(() => {
    root.dataset.width = String(root.clientWidth)
  })
  observer.observe(root)
  onDispose(() => observer.disconnect())

  const response = await fetch('/api/summary', { signal })
  if (!response.ok) throw new Error('Summary unavailable')
  const text = await response.text()
  if (!signal.aborted) root.textContent = text
}
```

This illustration assumes an application endpoint. The runnable demo needs no API. Cleanup runs in reverse registration order. A disposer registered after cancellation runs immediately. Use a returned teardown for a complete mount and `onDispose` for resources acquired along the way. See [resource isolation](../../isolation.md).

## Lifetime and ownership

| Lifetime | Owner | Example | Verification |
| --- | --- | --- | --- |
| Document | Shell | Header and workspace | The same navigation element survives Back and Forward |
| Browser preference | Design host and local storage | Dark mode | Refresh keeps the theme |
| Workspace session | Runtime | Per-app filter, task IDs and estimate | Leave and return, then refresh to compare |
| Activation | Child app | Framework root, listeners and observers | Navigate away during a slow request |
| Backend | Product service | Authorization and permanent records | Verify independently of client permissions |

The shell calls `switchSession` when the host identity changes in applications that support it. Old state and subscriptions must expire. The demo uses one synthetic session. For cross-app interactions, prefer typed events for notifications and bounded commands for requests. See [session services](../../session-services.md) and [permissions](../../permissions.md).

## Failure diagnosis

| Symptom | Inspect first | Corrective action |
| --- | --- | --- |
| Opening a link works but refresh returns 404 | Hosting rules for document paths | Rewrite registered page paths to index.html |
| Browser rejects a module as HTML | Status and content type of the JS URL | Preserve real asset errors and correct the import map |
| Retry repeats the same network error | Failed URL, response cache and deployment version | Check the actual file before retrying. The demo changes the URL after a failed import |
| Two clicks trigger duplicate updates | Event listener ownership | Bind listeners to activation signals and remove host subscriptions on shutdown |
| Styles cross the app boundary | Global selectors and inherited variables | Scope styles or use a shadow root for style isolation |

Same-origin JavaScript shares browser privileges. Shadow DOM isolates selectors only. Keep registration and module origins under host control. For untrusted content evaluate the [sandbox and permission model](../../permissions.md). For route matching, redirects and guards read [advanced routing](../../routing.md). For runtime measurements see [diagnostics](../../diagnostics.md).
