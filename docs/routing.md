# Advanced Routing · 0.3.2 preview

## Try in the Lab

Open /projects/42/tasks/7?view=detail#task. The inspector displays task and the Vue view displays both identifiers. Use Project 42 and Back. Open Settings in North Studio and switch to South Studio. The protected screen is removed. Navigate to Contacts and try Settings again. The blocked push leaves Contacts and its URL unchanged. These are synthetic navigation policies only.

For a pre-S5 installation, the Projects artifact is pinned. Pack and deploy a fresh Projects version following [the release drill](releases.md), then refresh. A new checkout builds both fixtures at 1.0.0.

## Host example

```ts
import { createWorkspace, type Application } from '@tubatek/mfe'

declare const loadProjects: (signal: AbortSignal) => Promise<Application>
const host = createWorkspace(document.querySelector('main')!, [{
  id: 'projects', path: '/projects', load: loadProjects,
  routes: [
    {name:'project', path:':projectId', children:[
      {name:'tasks', path:'tasks', children:[{name:'task', path:':taskId'}]}
    ]},
    {name:'settings', path:'settings', beforeEnter:({session}) => session.tenant === 'north'},
    {name:'legacy', path:'overview', beforeEnter:() => '/projects'}
  ]
}], {guardTimeoutMs: 10000, beforeEach: ({signal}) => !signal.aborted})
const url = host.href('task', {projectId:'42',taskId:'7'}, new URLSearchParams('view=detail'), 'task')
await host.start()
await host.open(url)
await host.replace('/projects')
```

## Contract

- App IDs and route names occupy one namespace. The app ID names its base URL. Without routes, prefix matching remains unchanged. An explicit array enables strict matching. Each child consumes one literal or one named parameter. No optional segments or wildcard syntax. Static siblings take priority without backtracking. Repeated parameter names within one chain and duplicate sibling patterns are errors.
- Resolve decodes each segment once. Invalid escapes and encoded separators do not match strict descendants. The browser normalizes URL dot segments. Use href for named URLs. Reserved literal values such as settings cannot double as IDs at the same depth.
- host.resolve(path) is pure matching without authorization or loading. host.route and ctx.route expose the selected name, app, matched chain, params and local href. Read repeated query values and fragments through ctx.url.searchParams and ctx.url.hash. Nested matching still mounts one root.
- beforeEach runs for each matched destination, then beforeEnter runs from ancestor to leaf, including on retry. Guards may return true, false or a local redirect path, synchronously or by promise. Use from for leave checks between matched views. Missing routes show the missing screen. Guards are navigation policy only.
- Deny on exceptions, unknown redirect destinations, cycles, external redirects, over eight redirects or a timeout. Each async guard defaults to 10 seconds. Pass signal to cancellable work. A new navigation, stop or session change cancels obsolete decisions. The host cannot undo arbitrary side effects performed in a guard.
- A denied push or replace retains the current matching view. A denied initial entry, popstate, retry or tenant switch shows blocked at the requested URL. Back and Forward remain usable. Successful redirects commit only the final URL. Refresh and history redirects replace the current entry. Handle rejected history writes in the host.
- Use server fallback for app paths, without shadowing asset and release URLs. Lab accepts ASCII letters, numbers, underscores, hyphens, percent escapes and slashes for fallback. No arbitrary remote URLs or untrusted application code.
