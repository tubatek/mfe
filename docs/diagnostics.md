# Sprint 13 · Diagnostics and performance

Open [the Lab Board](http://127.0.0.1:4173/board) after npm start. Use Simulate failure inside Health check, then retry. The inspector shows the dependency edges from the Lab catalogue and resolved lock, mounted Board slot phases, last guard outcome, recent disposal count, last failure and buffer usage. Use Export trace for a local JSON download. Clear empties both the timeline and the trace. The timeline filter only affects displayed timeline rows.

![Lab diagnostics with a failed health widget](diagnostics.png)

## Runtime API

Every workspace has a private recorder. The trusted host can call these methods without registering a collector.

~~~ts
const report = workspace.diagnostics.snapshot()
const json = workspace.diagnostics.exportJSON()
workspace.diagnostics.clear()
~~~

The version 1 report contains schema, dropped and entries. The recorder keeps the newest 256 entries and counts overwritten entries. A snapshot copies every entry. Consumers cannot mutate the recorder by changing the snapshot. Export always serializes a fresh snapshot.

| Entry | Meaning |
| --- | --- |
| span | Session-local integer grouping one lifecycle or guard sequence |
| parent | Parent span for a composed widget, zero for top-level activity |
| index | One-based registration position for an app or slot, zero for navigation |
| code | Fixed runtime event or failure category |
| ms | Rounded elapsed milliseconds from the span start, or teardown time for dispose |

Activation milestones are cumulative. Do not sum them. For example, subtract activate from active within a span to estimate activation time. A phase can be missing if the buffer rolled over, a load failed or the host cleared the trace. Retry creates a new span. Guard outcomes include allow, redirect, deny, timeout and error. Loading, activation, runtime, cleanup and navigation errors have separate codes. A deployment verification failure appears as load.error. Arbitrary provider errors are never copied.

## Data boundary

- The recorder accepts internal codes and numeric positions. It does not copy tenant, role, locale, user, route, query, fragment, app ID, slot name, event data, business state, credential, exception text or stack. No wall-clock timestamp or stable identity is collected. The runtime sends no trace requests and does not persist traces in browser storage.
- On switchSession the old session is closed, the trace generation changes and the new session starts with an empty recorder. Old spans cannot write into it. Stop resets the recorder. Clear removes entries and leaves existing spans available for future events.
- Existing observe callbacks and the local timeline serve the trusted host. Never forward arbitrary callback objects, page HTML, screenshots or debug logs as a substitute for exportJSON. Numeric timing and event sequences still describe activity. Control access to downloaded files and dispose of them after troubleshooting. Downloaded copies cannot be revoked.
- The screenshot above uses local fixtures. Browser automation checks redaction with synthetic sensitive strings in route, role, tenant, ID, slot, state, exception and payload fields. It also reads the actual browser download and checks that session replacement removed old events.

## Performance gate

Run npm run build and install Playwright Chromium before measuring. npm run test:gate checks the percentile calculation and the boundary in isolation. npm run perf:check measures a fresh five-run set against the checked-in platform baseline. Run it separately from the cross-browser suite on the same quiet machine. npm run perf:baseline creates a new reference only if the target file does not exist. Review environment or workload changes and preserve the previous baseline in Git before intentionally replacing it.

Each run uses a new Chromium page in an isolated context at 1280 by 900 with the network cache disabled. The local registry is freshly packed. Cold samples measure navigation start through the first active Contacts root on 20 full document loads. Warm samples measure 40 same-document switches between Projects and Contacts after 20 unmeasured switches. The runtime keeps the local verified modules in memory. The benchmark also records used JavaScript heap after explicit garbage collection. It does not measure network latency to a hosted CDN or first paint.

For each latency series use nearest-rank p95 within a run and take the median of the five p95 values. For heap use the median of the five readings. The gate exits nonzero for any metric above 120 percent of its own baseline, an incompatible platform, architecture, Node or Chromium version, or incomplete readings. Hardware, load, OS updates and power settings must also be comparable. Never pool Windows and Linux samples. Investigate a regression before changing the reference.

## Sprint 13 evidence

Measured with Node 24.11.1 and Chromium 151.0.7922.34. The references are the initial Sprint 13 implementation before batching inspector refreshes and preloading local shell modules. They are not historical Sprint 12 measurements. See the five raw runs for [Windows 11 x64](perf-win32-x64.json) and [Ubuntu 24.04.3 x64 under WSL2](perf-linux-x64.json).

| Platform | Metric | Reference | Final check | Limit |
| --- | --- | ---: | ---: | ---: |
| Windows | Cold median p95, ms | 50.2 | 56.7 | 60.24 |
| Windows | Warm median p95, ms | 1.0 | 0.9 | 1.20 |
| Windows | Median heap, bytes | 2,827,468 | 2,830,704 | 3,392,961.6 |
| Linux | Cold median p95, ms | 84.7 | 65.0 | 101.64 |
| Linux | Warm median p95, ms | 1.6 | 1.1 | 1.92 |
| Linux | Median heap, bytes | 2,826,996 | 2,829,768 | 3,392,395.2 |

Initial Windows checks reported cold/warm pairs of 104.5/1.3 and 59.2/1.3 ms. After coalescing inspector updates once per animation frame, both warm checks passed while cold remained above budget at 70.0 and 65.8 ms. The final run after adding module preloads passed both budgets without replacing the reference. The spread illustrates host noise, especially at low millisecond values. Treat these as local observations. Investigate future failures under equivalent conditions before attributing a change to one optimization.

The [mobile dark theme capture](diagnostics-mobile.png) was taken at 375 CSS pixels on the loopback Lab. The inspector used the same synthetic Board failure fixture without horizontal overflow.

The final revision passed 186/186 browser tests on each platform, 62 each in Chromium, Firefox and WebKit. Ubuntu used temporary browser libraries with automatic host discovery disabled. Both platforms passed the performance comparator unit test, preview consumer checks, template builds and the composition and permission stress drills.
