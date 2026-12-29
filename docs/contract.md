# TubaTek MFE v0.1 · Sprint 1 contract

Private design experiment. We wrote this API from the following use cases. Background reading includes [application lifecycles](https://single-spa.js.org/docs/building-applications/) and [browser modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules/Modules_on_the_web). No framework code, tests or assets are imported. No compatibility promise with third-party APIs.

* MFE-01. One workspace owns one outlet. Only trusted local ESM loaders are registered by the host. No evaluation of user input, remote manifests, business data, credentials, cloud services or global router patches. Apps share the browser origin and are not security boundaries.
* MFE-02. Before starting, validate unique lowercase IDs and non-overlapping route segments. Each activation receives its own root, URL and AbortSignal. Register partial work via onDispose. Return an optional final disposer. Synchronous disposers run once in reverse order even if another throws.
* MFE-03. History navigation must handle initial deep links, back, forward, query changes and A to B to A. Each navigation aborts the previous request, detaches its root and ignores late results. Late disposers still run. Import itself cannot be cancelled. App authors must bind external work to the signal.
* MFE-04. Missing routes, loader and activation failures must leave the shell usable. Allow one user retry per navigation. No automatic retries. Exercise both sample apps and fault paths in Chromium. Disposing the workspace removes the history listener.

States are idle, loading, active, missing, error and stopped. Loading includes activation. Navigation reactivates even when only the child path changes. Browser refresh requires a history fallback to the shell. Use the bundled loopback server.

Before any release review provenance, ownership, trademarks, license, dependencies, disclosure policy and repository history. Apache-2.0 is a candidate only. Sprint 2 covers a Vue adapter, context and stress testing. Sprint 3 covers versioned artifacts, integrity and rollback.
