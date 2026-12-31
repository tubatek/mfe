# Warm navigation comparison

Run from the repository root with the locked development toolchain.

```sh
npm ci --ignore-scripts
npm run build
npm ci --prefix scripts/compare --ignore-scripts
npx --no-install playwright install chromium
node scripts/compare/run.mjs
```

The comparison uses a separate private fixture with single-spa 6.0.3 (MIT, npm registry, exact lockfile, no transitive dependencies). Neither its implementation nor its generated bundles ship in the SDK. The runner builds production ES modules in memory and serves them only on a loopback port. It excludes the unused router at build time so history patches cannot affect the other runtime.

Each framework renders a heading and 100 list items in each of two synthetic views. React flushes the initial render synchronously. Angular shares one initialized application injector per document and destroys each component on unmount. Vue mounts a root per view. Within each framework both routers use identical render and cleanup functions. The comparison uses warm, in-memory workloads, with no remote APIs, authentication, background work, guards or stylesheet downloads.

- **single-spa** uses registered applications and browser history. Commit ends at the completed routing event with the expected application mounted.
- **remount** uses the candidate workspace router and a prepared module per view. Commit ends when the navigation promise settles. Compare this mode with single-spa.
- **retained** uses the same router with an opt-in detached view per registration. These static views have no subscriptions to pause. The result illustrates a memory versus remount trade-off. It is a different lifecycle and is not a claim about one router outperforming another.

The harness rotates execution order across three rounds. Each run uses a fresh document, discards six warm-up transitions, then measures 40 alternating navigations. It checks the heading, list length and last row at commit and again after two animation callbacks. The second interval includes the first DOM check. Mount and teardown counts must match. It reports the median of three nearest-rank percentiles for each scenario, in milliseconds. The machine's frame cadence and load affect the results. These are neither cold-load measurements nor field Web Vitals.

Raw samples are in `dist/comparison.json`. Expect 27 runs for a complete comparison. The statistics array contains commit p50, commit p95, second-frame p50, second-frame p95 in that order. Re-run on the same hardware before drawing conclusions from small differences.

## Candidate measurements

Windows x64, Node 24.11.1, headless Chromium 151.0.7922.34, 1280 × 900. Vue 3.5.48, React 19.3.1 and Angular 21.2.28. The candidate is the source on this branch. The comparison includes 1,080 measured transitions across 27 runs. See [individual runs](runs.csv).

| Framework | Lifecycle | Commit p50 | Commit p95 | Frame 2 p50 | Frame 2 p95 |
| --- | --- | ---: | ---: | ---: | ---: |
| Vue | single-spa | 1.5 | 2.0 | 33.0 | 38.8 |
| Vue | remount | 1.6 | 2.0 | 32.9 | 34.1 |
| Vue | retained | 1.1 | 1.6 | 33.1 | 36.0 |
| React | single-spa | 1.8 | 2.4 | 33.2 | 36.5 |
| React | remount | 1.9 | 2.6 | 32.9 | 39.2 |
| React | retained | 1.2 | 1.7 | 33.0 | 36.6 |
| Angular | single-spa | 1.7 | 2.3 | 33.1 | 37.5 |
| Angular | remount | 2.0 | 2.6 | 33.1 | 39.9 |
| Angular | retained | 1.1 | 1.6 | 33.2 | 35.6 |

The remount comparison has no consistent winner at the second frame. Retention reduced commit p95 in all three fixtures relative to remounting. That advantage did not consistently carry through to the second frame. Retaining views also keeps component state and detached DOM in memory. This test does not quantify memory cost or justify enabling retention by default.
