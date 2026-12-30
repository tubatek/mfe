# TubaTek CLI · Sprint 9

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

Use Node.js 22+ and npm. This private preview used npm scripts before publication. Run these commands from the repository root in PowerShell or Bash.

~~~sh
npm ci --ignore-scripts
npm run build
npm run tubatek -- create ../my-workspace
cd ../my-workspace
npm ci --ignore-scripts
npm run tubatek -- add contacts --template vue
npm run tubatek -- add projects --template vanilla
npm run dev
~~~

Open http://127.0.0.1:4180/contacts and navigate to `/projects`. Each app has its own counter. Edit `apps/contacts/index.ts` or `apps/projects/index.ts` and reload to recompile. Development mode skips type checking. Press Ctrl+C before serving a build on the same port.

~~~sh
npm run build -- --version 1.0.0
npm run check -- --version 1.0.0
npm run serve -- --version 1.0.0 --port 4180
~~~

## Workspace conventions

- `create` needs an empty or new directory under an existing parent. The workspace includes the shell, CLI, templates, lockfile and compiled runtime and adapters under `vendor`. You can move it and rerun `npm ci`. Keep private preview copies private. Update vendored files separately when the upstream runtime changes.
- `add` creates `apps/<id>/app.json` and `index.ts`. Start IDs with a lowercase ASCII letter and use up to 63 lowercase ASCII letters, digits or hyphens. Windows device names, `apps` and duplicate IDs are reserved. Apps export `activate` and appear in ID order. Vue shares a runtime through an import map. Vanilla uses DOM APIs.
- `build` runs strict TypeScript checks and stages ESM bundles in a temporary directory before writing `releases/X.Y.Z`. The default version is 1.0.0. Choose a new version for each change. Existing releases cannot be overwritten.
- `check` fails on invalid manifests or versions, missing or extra files and checksum mismatches. `serve` validates the snapshot before serving it from memory. Use `--version` to replay a release. Both servers bind to loopback. Use `--port 0` for an available port.
- The shell checks SHA-256 before importing an app. Trust both the manifest and the shell origin. Anyone able to replace both files can change the bundle and its checksum together. Only run trusted same-origin code. Sprint 12 covers signatures and CDN delivery. Local workspace manifests are separate from Lab app releases.

## Tests

Build the repository, install Playwright browsers and run `npx playwright test tests/cli.spec.mjs --browser all`. Each engine installs a locked workspace under a path containing spaces and exercises both servers, app switching, deep links and failures. `npm run test:all` includes this suite. Set `TUBATEK_TEST_PORT` if 4173 is busy.

## Sprint 9 acceptance

Tests used Node 24.11.1 on Windows 11 Enterprise x64 and Ubuntu 24.04.3 x64 under WSL2. Ubuntu loaded extra browser libraries from a temporary directory. Playwright skipped system library detection and ran all three engines.

After `npm run build`, run `npm run test:templates` to create two isolated workspaces and build orders 2.0.1. Only the Vue release includes `vue.js`. Manifest checksums matched across operating systems in this run.

| Template | SHA-256 of manifest.json |
| --- | --- |
| Vanilla | 13a129f30fcc00f64b4c3857b1092ba959d28b6b7ff4894774ff9a63d28c75e6 |
| Vue | c0bb512a00a4a8cd874019b20797037728d0595769c6391b10211e967c6e7f46 |

Both systems passed 153/153 tests, 51 each on Chromium, Firefox and WebKit. Windows ran `npm run verify` including Gitleaks. Ubuntu ran `npm run test:all`, `npm run preview` and `npm audit`.
