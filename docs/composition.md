# Multi-app composition · Sprint 10

Run npm start and open [Board](http://127.0.0.1:4173/board). Enter a note, complete a task and choose **Simulate failure** inside Health check. Retry that widget. The other two keep their DOM and session data. The toolbar action **Simulate load failure** exercises the separate top-level route failure path.

## Registering a board

~~~ts
import {createComposition, createWorkspace} from '@tubatek/mfe'

const board = createComposition([
  {slot:'draft', id:'notes', label:'Quick note', load:()=>import('./notes.js')},
  {slot:'progress', id:'work', label:'Tasks completed', load:()=>import('./tasks.js')},
  {slot:'health', id:'monitor', label:'Health check', load:()=>import('./health.js')}
])
const workspace = createWorkspace(document.querySelector('main')!, [
  {id:'board', path:'/board', load:async()=>board}
])
await workspace.start()
~~~

The example assumes a local runtime package and three modules exporting activate. The Lab uses local TypeScript registrations in examples/workspace/main.ts. A loader can also adapt an existing verified source. Load only trusted code in this preview.

## Ownership and lifecycle

- The shell owns the URL, title and history. A composition is an Application mounted by createWorkspace. Each widget receives the parent route and a separate URL copy. Widgets do not register popstate listeners.
- Supply a unique slot name, unique app ID, accessible label and loader per sibling. Names start with a lowercase ASCII letter and accept lowercase letters, digits and hyphens. Duplicate owners are rejected at registration. Each layout snapshots its registration list.
- Layout order follows declaration order. All regions are created before loading begins. Each loader starts without waiting for siblings. The parent becomes active when the layout mounts. Read data-phase on each data-slot for loading, active or error. Use data-composition to style the container.
- Each widget has its own abort signal, resource scope, disposal stack and optional light, scoped or shadow isolation. State keys include the host ID and the entire sequence of slot and widget IDs. State survives local retry and route re-entry within one session. Shared contracts and events use the current session.
- A loader rejection, activation exception or explicit context.fail() closes only the affected scope. Call fail from asynchronous event or framework error handlers. A Retry button starts a fresh scope on user request. No automatic retries. A loader that never settles stays loading until the host leaves or switches session.
- Leaving the route closes children in reverse declaration order. A stale result cannot attach after disposal. A disposer returned by a late activation runs immediately. Tenant replacement clears all state and invalidates service views.
- This provides lifecycle isolation for cooperative apps sharing a JS realm. Untrusted code, iframe permissions and remote delivery are outside this preview.

## Accessibility and regression checks

Run npx playwright test tests/composition.spec.mjs --browser all after building. Test coverage includes:

| Scenario | Expected result |
| --- | --- |
| Keyboard at 320 px | Tab follows draft, progress, health. Enter triggers failure and moves focus to Retry. No horizontal overflow. |
| Back and Forward | The Lab restores the last focused Board region or the active navigation link and updates the document title. History stores the slot name only. |
| Automated accessibility | axe checks the Board with WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags. Manual assistive technology review remains separate. |
| Three retries | A sibling note and completed count survive. Both reset when switching tenant. |
| Slow, broken and ready widgets | Regions stay ordered. A late activation disposes after stop. A pending loader from the previous tenant cannot activate. |

Run node scripts/stress-composition.mjs after npm run build with Chromium installed. This exercises 1,000 board lifecycles in one page, starting once and replacing the session 999 times. Each board contains a light, scoped and shadow widget. Both Windows 11 and Ubuntu 24.04 under WSL2 recorded 3,000 activations, 3,000 disposals, 3,000 expected events and zero stale observations. This measures lifecycle behavior and does not establish a heap bound.

Sprint 10 verification on Node 24.11.1 passed 165/165 tests per OS, 55 each in Chromium, Firefox and WebKit. Ubuntu 24.04.3 ran in WSL2 with temporary browser libraries and host library discovery disabled. Windows 11 ran npm run verify including Gitleaks. Both systems passed the runtime preview consumer checks and npm audit.
