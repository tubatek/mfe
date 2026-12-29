# CSS isolation and resource lifetime

Sprint 7 adds optional registration fields and a resource manager to each activation. The core ESM package includes the implementation and types. Use trusted app code and trusted CSS. No mode is a JavaScript security boundary.

## Choosing a mode

| isolation | DOM | Style behavior |
| --- | --- | --- |
| light (default) | ctx.root is the existing section | Existing host rules and inheritance remain. Explicit managed styles use the same scoping mechanism as scoped mode. |
| scoped | Section marked with a unique data-tt-scope | Native CSS @scope constrains managed selectors to the subtree. Host rules still participate in the cascade. |
| shadow | Section with an open ShadowRoot and an inner HTML div for the adapter | Constructed stylesheets live inside that shadow root. Ordinary host selectors do not cross it. Inherited values and CSS custom properties remain available. |

Use registration.styles to install a stylesheet before activation. Use ctx.resources.style(css) to attach additional activation-owned rules. Use :scope for the scope root in light DOM and :host for a shadow host. Keep global declarations, imports and font definitions in the shell. Use modern engines with adoptedStyleSheets, constructable stylesheets and native @scope for scoped styles. There is no fallback to global CSS on unsupported scope parsing. Do not use this API for user-provided CSS.

The example registration for Contacts scopes avatar styles. Projects uses Shadow DOM and inherits theme variables such as --action and --surface. In the Lab open Projects, toggle dark mode, open Sprint details with Enter and dismiss it with Escape. Focus returns to the trigger. Browser Back also removes the modal and its backdrop. For an older local release, pack and deploy a fresh Projects version before trying the new button.

## Example

```ts
import type { Registration } from '@tubatek/mfe'

const example: Registration = {
  id: 'news', path: '/news', isolation: 'shadow',
  styles: 'p { color: var(--action, darkgreen) }',
  async load() {
    return {
      activate({root, resources}) {
        const text = document.createElement('p')
        root.append(text)
        const update = () => { text.textContent = new Date().toLocaleTimeString() }
        update()
        resources.interval(update, 1000)
        resources.listen(window, 'focus', update)
        const observer = new ResizeObserver(update)
        observer.observe(root)
        resources.observe(observer)
      }
    }
  }
}
```

## Lifetime contract

- Each activation owns a new manager. listen, timeout, interval, frame, observe and style return an idempotent release function. One-shot callbacks release themselves before invocation. observe takes ownership of a dedicated observer with disconnect(). An observer registered after disposal is disconnected immediately.
- task(start) supplies the activation AbortSignal. Forward it to fetch or other cancellable operations. Handle AbortError on cancellation. The wrapper rejects when disposed. It cannot stop arbitrary work that ignores the signal or undo side effects.
- dialog(label) appends a labeled native dialog inside the mount boundary. Keep one instance per reusable overlay, supply visible controls and call showModal only after attachment. Closing hides it. Disposal closes and removes it. Use a scoped close listener to restore focus to a still-connected opener.
- count is the number of managed handles. It excludes application-owned objects, session bus listeners and native registrations created outside this API. Use ctx.onDispose for other subscriptions and framework unmounting.
- Navigation, session changes, activation failures, stop and obsolete runs trigger the existing abort and reverse cleanup path. One throwing release does not prevent other releases. Only the owned stylesheet is removed. The host and sibling apps retain their own sheets.

## Verification

Run npm run verify, or run npm run build followed by npx playwright test tests/resources.spec.mjs --browser all. The focused suite covers conflicting selectors in simultaneous outlets, theme updates, dialog keyboard and axe checks, early release, partial activation failure and teardown.

Each engine performs 30 warmups followed by 1,000 measured start/stop pairs on the same page. The fixture alternates the real Contacts and Projects modules using scoped and shadow mounts. It adds a stylesheet, modal, listener, observer, pending task, frame and timers per activation. It checks native timer and frame handles, detached roots, Vue unmount, stale callbacks, listeners, aborted work, stylesheet and overlay removal. This differs from the separate 100-switch navigation benchmark.

Chromium additionally samples DOM nodes, JavaScript listeners and heap after two animation frames and forced garbage collection. The assertions allow at most 10 additional nodes, no net additional listeners and less than 2 MiB of heap growth. The other engines report lifecycle counters only. A passing bounded run does not establish that all applications are leak-free.

## 0.3.4-preview.1 local baseline

Measured on Windows with Playwright. Warmups excluded. Values are counts.

| Engine | Mounted | Disposed | Pending tasks aborted | Observers disconnected | Stale callbacks |
| --- | ---: | ---: | ---: | ---: | ---: |
| chromium | 1000 | 1000 | 1000 | 1000 | 0 |
| firefox | 1000 | 1000 | 1000 | 1000 | 0 |
| webkit | 1000 | 1000 | 1000 | 1000 | 0 |

Chromium after forced collection: DOM nodes 346 to 346, listeners 29 to 29, heap 2,288,124 to 2,549,220 bytes.
