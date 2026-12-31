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
