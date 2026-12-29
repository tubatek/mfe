# TubaTek MFE · Runtime contract

## Sprint 1 · MFE-01 to MFE-04

Private design experiment. We wrote this API from the following use cases. Background reading includes [application lifecycles](https://single-spa.js.org/docs/building-applications/) and [browser modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules/Modules_on_the_web). Runtime code and tests are independently implemented. Vue is a development dependency for the adapter and Lab. No compatibility promise with third-party APIs.

* MFE-01. One workspace owns one outlet. Only trusted local ESM loaders are registered by the host. No evaluation of user input, remote manifests, business data, credentials, cloud services or global router patches. Apps share the browser origin and are not security boundaries.
* MFE-02. Before starting, validate unique lowercase IDs and non-overlapping route segments. Each activation receives its own root, URL and AbortSignal. Register partial work via onDispose. Return an optional final disposer. Synchronous disposers run once in reverse order even if another throws.
* MFE-03. History navigation must handle initial deep links, back, forward, query changes and A to B to A. Each navigation aborts the previous request, detaches its root and ignores late results. Late disposers still run. Import itself cannot be cancelled. App authors must bind external work to the signal.
* MFE-04. Missing routes, loader and activation failures must leave the shell usable. Allow one user retry per navigation. No automatic retries. Exercise both sample apps and fault paths in Chromium. Disposing the workspace removes the history listener.

States are idle, loading, active, missing, error and stopped. Loading includes activation. Navigation reactivates even when only the child path changes. Browser refresh requires a history fallback to the shell. Use the bundled loopback server.

Before any release review provenance, ownership, trademarks, license, dependencies, disclosure policy and repository history. Apache-2.0 is a candidate only. Sprint 2 covers a Vue adapter, context and stress testing. Sprint 3 covers versioned artifacts, integrity and rollback.

## Sprint 2 · MFE-05 and MFE-06

- The immutable session snapshot contains tenant and locale. The workspace gives each app a separate in-memory map for the lifetime of the current session. On a session change, the outlet is emptied synchronously, old subscriptions and requests are aborted, state maps are cleared and the current URL is reactivated. Keep sensitive state out of URLs, module globals, browser storage and event payloads. The shell must choose a neutral route before switching when a URL contains a tenant-specific record identifier.
- Registration loaders receive an AbortSignal. App authors must cancel external work explicitly. Only the latest activation may attach a root. An app reporting a fatal error calls ctx.fail(). The runtime schedules teardown on a microtask so a framework can finish mounting. The Vue adapter creates a fresh app, forwards component errors and unmounts on disposal.
- The event map defines topic names and payloads at compile time. Dispatch is synchronous with no retained payload or replay. Subscribe with on, call the returned function for early removal or rely on scope cleanup. A failed synchronous listener cannot block the next listener. Handle asynchronous exceptions in the listener. The shell binds once per session and app handlers expire per activation.
- Session switching is a lifecycle mechanism for trusted apps. It does not authenticate users, isolate arbitrary JS or replace server authorization. Validate payloads from external sources separately. The examples do not persist any business data.
- The host observer receives app ID, lifecycle step and elapsed milliseconds. It must not initiate navigation reentrantly. The demo keeps only event names and timings in its timeline. The tenant picker deliberately resets all history and state in the lab, while browser navigation history remains owned by the browser.

### Verification

The check suite exercises both ESM entry points in a separate outlet. Type tests ensure invalid event names and payloads fail compilation. UI tests cover session changes, fault recovery, keyboard actions, 320/768/1440 px layouts and automated axe checks. Automated checks do not certify WCAG compliance.

The stress test warms up 20 times to populate the bounded log, alternates apps 100 times and checks exactly one mounted root and four bus listeners after each switch. Chromium additionally compares DevTools counters after two animation frames and forced garbage collection. It flags increased listener count, more than ten additional nodes or heap growth of 2 MiB or more. These are regression thresholds for this lab, not proof of leak freedom. WebKit runs with a 125 ms pause before each navigation to respect its History rate limit. This pause is excluded from timings. The test reports warm navigation p50 and p95, not cold download time or paint latency.

## Sprint 5 · Advanced routing

The [routing contract](routing.md) extends registration and context. A denied location may enter the blocked phase. One workspace still owns a single outlet.

## Sprint 8 · Session services

[Shared state and commands](session-services.md) extend Context and the host bind callback. Event validation is opt-in for existing channels.
