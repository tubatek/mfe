# Evaluating @tubatek/mfe

Open [Pull request CI](https://github.com/tubatek/mfe/actions/workflows/pull-request-ci.yml) and select a run for the commit under review. Check all three jobs and the summary. These checks use the repository toolchain and GitHub Actions. No third-party dashboard login or publishing token is needed.

| Question | Evidence | How to interpret it |
| --- | --- | --- |
| How quickly can a user switch apps? | Chromium Lab, five runs of 20 cold and 40 warm observations each | Compare median p95 and heap on equivalent machines. Activation ends at the active DOM phase, before any guaranteed screen paint. |
| How much code ships? | npm tar and minified ES2022 root entry from esbuild | The actual tgz includes types and notices. The root entry excludes optional subpaths. Brotli is a local compression estimate. |
| What could leak or contain known vulnerabilities? | Inventory, npm audit at low severity, checksum-verified Gitleaks on package, directory and Git history | Review findings before merging. The audit includes development dependencies. |
| Where should reviewers look first? | TypeScript AST scan of runtime and Vue | Inspect long functions, branch-heavy code and repeated bodies. Read the actual code before refactoring. |
| What is compatible? | Node 24 Chromium suite, Node 22 archive consumer and Firefox/WebKit suites | Adapter tests exercise Angular, React, Vue and custom elements. These are specific combinations, not every browser and framework version. |
| What ran? | Node test coverage and Playwright scenarios including navigation, state, cleanup and failed loads | Node coverage applies to scripts exercised by unit tests. Chromium reports executed source offsets in loaded runtime modules for one navigation and recovery test. Never combine those percentages. |

## Reproduce locally

Use a clean clone, Node 24, npm 11.18 and Gitleaks on PATH. Run from the root.

```sh
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm run security
node scripts/quality.mjs
node --experimental-test-coverage --test scripts/*.test.mjs
npm run test:all
node scripts/benchmark.mjs --report
```

On Linux CI the browser install also uses `--with-deps`. Repeat the archive check with `npm run preview` on Node 22. To focus on recovery after a build, run `npx playwright test tests/runtime-coverage.spec.mjs`.

## Review changes

Compare two runs with identical tool versions. A larger tar with unchanged JS can indicate documentation or type changes. If JS grows, inspect new imports first. For slow switches, isolate the loader from activation work and reproduce on the same machine. Shared runner timings are informational. The existing `npm run perf:check` enforces a 20% tolerance on a matching platform, architecture, Node and browser baseline.

The branch count includes loops, if statements, conditional expressions, case clauses and catches. Nested functions are scored separately. Lines include nested declarations. Duplication means exact function body text of at least 120 characters. Formatting changes and renamed copies can escape this check. Size, complexity and coverage numbers are review signals. Failed tests, scanner findings and broken measurements fail their respective jobs.

## Release dashboard

[Open the public dashboard](dashboard/) or download [the history](dashboard/history.json). GitHub renders the Markdown and SVG files directly. The CI badge follows main. The other badges describe the last reviewed snapshot, not the latest branch run.

**Release preparation.** The Prepare release PR workflow builds the candidate, installs Chromium, records one new version and stages the generated files alongside the version change. For a manual bump run `node scripts/dashboard.mjs --record` after `npm run bump -- patch` with Chromium installed. Commit the generated directory with the version. A duplicate version is rejected. For a revised candidate restore just its unmerged snapshot from the base branch before recording again.

**Release verification.** After `npm run verify`, the publish workflow runs `node scripts/dashboard.mjs --gate` before release assets, CDN verification and npm publication. The gate requires the reviewed version, matching CDN runtime module digest and minified byte counts, matching esbuild version, fresh charts and badges, and positive finite numbers within [the limits](../scripts/budgets.mjs) for both reviewed and fresh samples. Existing approval environments still apply. Ordinary PRs check rendering and run the benchmark. A runtime change can land before its version bump.

**Policy.** Size ceilings leave about 10–12% headroom over 1.1.5. Initial timing and heap ceilings are intentionally wider to tolerate hosted runner noise. They catch large regressions. Use the stricter matched-machine comparison for small changes. Review threshold changes in a PR with measurements. Investigate a failure before retrying or raising a limit.

**Reproduction.** After `npm run build` and Chromium installation, use a clone with tags and run the following from the repository root. Use Node 24.11.1 and the locked dependencies to reproduce the initial series. The Lab and loader stay fixed while browser modules come from each tag. The SHA-256 covers sorted module names followed by their contents, excluding the separate Vue adapter. Timings vary by host and load.

```sh
node --input-type=module -e "import {measure} from './scripts/measure.mjs'; console.log(await measure('v1.1.5'))"
node --test scripts/budgets.test.mjs
node scripts/dashboard.mjs --check
```

`--render` regenerates charts from saved history without benchmarking. Retain the original samples. Asset verification and security checks remain separate from the chart.
