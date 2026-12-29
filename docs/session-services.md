# Shared state, commands and context

Private preview 0.3.5. The host registers contracts when creating a workspace. Apps exchange data through the activation context. Session services live in memory inside one workspace. No local storage, cross-tab channel or backend is used.

## Choosing an API

| Need | API | Lifetime |
| --- | --- | --- |
| Private view state | ctx.state | Per app ID and session, retained across routes |
| Shared current value | ctx.shared.get, set, subscribe | Per versioned slot and session |
| Request and reply | ctx.commands.handle, execute | One live handler per command version in a session |
| Transient notification | ctx.events.on, emit | Synchronous, no replay |
| Long-lived host coordination | Fourth argument of bind | Revoked on session change or stop |
| Session identity | ctx.session | Frozen tenant and locale supplied by the host |

## Minimal integration

```ts
import { createWorkspace, type Command, type Slot } from '@tubatek/mfe'

const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const total: Slot<number> = {name:'tasks.total', version:1, validate:isCount}
const add: Command<number, number> = {
  name:'tasks.add', version:1, request:isCount, response:isCount
}

const host = createWorkspace(document.querySelector('main')!, [{
  id:'tasks', path:'/tasks', async load() {
    return {
      activate({root, shared, commands, signal}) {
        const button = document.createElement('button')
        const render = (n:number) => { button.textContent = 'Tasks: '+n }
        render(shared.get(total) ?? 0)
        shared.subscribe(total,render)
        button.addEventListener('click',async () => {
          try { await commands.execute(add,1,{timeoutMs:2000}) }
          catch { if (!signal.aborted) button.textContent = 'Retry' }
        },{signal})
        root.append(button)
      }
    }
  }
}], {
  contracts:{slots:[total], commands:[add]},
  session:{tenant:'north',locale:'en'},
  bind(_events,_session,_signal,{shared,commands}) {
    commands.handle(add,(amount,{signal}) => {
      signal.throwIfAborted()
      const next = (shared.get(total) ?? 0) + amount
      shared.set(total,next)
      return next
    })
  }
})
await host.start()
await host.open('/tasks')
```

## Contract and concurrency rules

- Each state or command key requires a name and positive integer version. Match by name and version across independent bundles. Host validators are authoritative. Unknown versions and duplicate registrations fail. supports checks the contract, not the existence of a handler. Register old and new versions side by side during migrations.
- Use plain JSON data. Input, response and state snapshots are copied. Subscribers receive independent copies. Undefined denotes an unset slot. Cycles, functions, non-finite numbers, dates, binary buffers and shared-memory objects are outside the contract. Validators must be synchronous, pure and check all fields and sizes required by the application.
- Subscribers receive future writes only. Read the initial snapshot explicitly. Remove a subscription or command handler early using the returned disposer. Application bindings expire at unmount. Host handlers can coordinate apps that are never mounted together.
- Pass contracts.events to require an exact allowlist of topics with runtime validators. Use distinct topics such as update@1 and update@2 to version event payloads. Legacy unconfigured channels retain their original behavior without validation. Undefined is allowed for a validated signal-only event. Lab retains its existing topic names.
- execute returns a typed promise. The handler receives the immutable session and a signal combining caller lifetime, handler lifetime, optional caller signal and deadline. The per-request deadline defaults to 10 seconds. A timeout rejects with TimeoutError. Removal or session teardown rejects pending work with AbortError. Passing a custom abort reason propagates that reason. There is no automatic retry.
- Abort is cooperative. Pass the command signal to asynchronous operations and check it again before side effects. A late response is discarded. Already committed changes are not rolled back. Parallel calls do not provide transaction or ordering guarantees.

## Tenant boundary

switchSession creates a fresh store, event channel and handler registry even for the same tenant ID. On a switch or stop, old maps are cleared, active views and handlers revoked, and pending calls cancelled. A previously copied value cannot be recalled. Do not retain data in module globals, URLs, telemetry, browser storage or singleton provider objects. When a URL identifies a private record, move to a neutral page before switching sessions.

All apps run as trusted JavaScript. A declared slot is available to all trusted apps in that session. The host must derive tenant identity from authenticated context. APIs must independently enforce tenant membership and record permissions. These tests do not certify API or database isolation.

## Lab exercise and evidence

Filter Contacts by Linh in North Studio. Projects displays only the count. Complete a task, return to Contacts and check the inspector. Switch to South Studio, then back. Neither the filter nor the previous task count should return. When upgrading an older local Lab, pack and promote both fixtures under fresh versions and refresh the page.

Run npm run verify. The services suite checks independent workspaces, copied values, validation, conflicting handlers, cancellation, late writes and 1,000 A/B switches per browser. The resource suite separately tests 1,000 mount/unmount cycles. All records are synthetic.
