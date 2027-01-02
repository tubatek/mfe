# TubaTek MFE

[![CI](https://github.com/tubatek/mfe/actions/workflows/pull-request-ci.yml/badge.svg?branch=main)](https://github.com/tubatek/mfe/actions/workflows/pull-request-ci.yml) [![Root ESM Brotli bytes](docs/dashboard/size.svg)](docs/dashboard/) [![Warm activation p95](docs/dashboard/latency.svg)](docs/dashboard/) · **[Quality dashboard](docs/dashboard/)**

**1.2.1** · Browser micro frontends · Native ES modules · TypeScript · [Apache-2.0](LICENSE)

Use one host to route between independently released applications, mount widgets side by side and clean up resources when the active tenant changes. The runtime has no npm dependencies. Source integrations cover Vanilla, Vue, React, Angular and Custom Elements.

[Quality checks](docs/quality.md) · [Technical guide](docs/guide/tech/README.md) · [Microfrontend Wiki](https://github.com/tubatek/mfe/wiki) · [Online demo](https://tubatek-mfe.speechy.vn/) · [Demo source](https://github.com/tubatek/mfe-demo) · [Release notes](CHANGELOG.md) · [Quickstart](docs/quickstart.md) · [Download runtime](https://github.com/tubatek/mfe/releases/download/v1.2.1/tubatek-mfe-1.2.1.tgz) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Install from npm

```sh
npm install @tubatek/mfe
```

[Runtime, testing and Vue examples](docs/consumer.md)

[Offline npm upgrade and rollback drill](docs/offline-rollback.md)

## Try it without a build step

Serve the following page at /hello over HTTP or HTTPS. Configure the host server to serve the same page on deep links.

~~~html
<!doctype html>
<html lang="en">
<title>TubaTek MFE example</title>
<main></main>
<script type="module">
  import { createWorkspace } from 'https://cdn.jsdelivr.net/gh/tubatek/mfe@v1.2.1/cdn/index.js'

  const host = createWorkspace(document.querySelector('main'), [{
    id: 'hello',
    path: '/hello',
    load: async () => ({
      activate({ root }) {
        root.textContent = 'Hello from TubaTek MFE'
      }
    })
  }], { session: { tenant: 'demo', locale: 'en' } })

  await host.start()
</script>
</html>
~~~

For a separate application, replace the inline loader with a dynamic import of a module exporting activate. Call host.stop() when disposing the workspace. Only load trusted code in the host realm. Enforce authorization on your backend.

- [Runtime ESM](https://cdn.jsdelivr.net/gh/tubatek/mfe@v1.2.1/cdn/index.js) and [Testing SDK](https://cdn.jsdelivr.net/gh/tubatek/mfe@v1.2.1/cdn/testing.js)
- [Checksums](cdn/SHA256SUMS) and [runtime archive installation](docs/consumer.md)
- [Routing](docs/routing.md), [composition](docs/composition.md), [shared state](docs/session-services.md), [dependency policy](docs/dependencies.md) and [CSS isolation](docs/isolation.md)
- [Permissions](docs/permissions.md), [signed delivery](docs/remote.md), [diagnostics](docs/diagnostics.md) and [adapters](docs/adapters.md)
- [Vue and Vanilla CLI templates](docs/cli.md), [Testing SDK](docs/testing.md) and [offline guides](docs/portal/index.html)
- [Blueprint](docs/blueprint.md), [roadmap](docs/roadmap.md) and [backlog](docs/backlog.csv)

## Release from a version bump

1. Open [Prepare release PR](https://github.com/tubatek/mfe/actions/workflows/prepare-release.yml). Choose **Run workflow** on **main**, select **patch**, **minor** or **major**, and start the run.
2. Follow the PR link in the run summary. The workflow links an existing release PR instead of opening a second one.
3. Review the changelog, version, inventory, documentation, CDN files, checksum and CI results. Merge the PR when ready. The workflow never approves or merges its own PR.

The GitHub App opens the PR so that normal PR checks run. Its credential is scoped to the `release-pr` environment on `main`. The repository token pushes the generated branch. Only the later npm publication job requests an OIDC token. If `main` changes during preparation, start a fresh run. Close an unwanted release PR before choosing a different increment.

The release PR adds a section to **CHANGELOG.md** using titles and links from PRs merged into main between the current version tag and the preparation commit. The release PR itself is excluded. Review or edit that section before merging. If other PRs land while the release PR is open, close it and prepare a fresh one to include those changes. GitHub Release notes use the reviewed section verbatim.

### Prepare locally

Use Node.js 24.11.1 and npm 11.18.0 on a feature branch with dependencies installed, the previous version tag and its Git history available, and access to the GitHub API.

```sh
npm run bump -- patch
```

Use `minor` or `major` for a larger change. Review the generated version, lockfile, SBOM, documentation, CDN files and `.github/npm-release.sha256`. Commit the changes together and open a PR to `main`. The command creates no commit or tag. Editing only the version string leaves the checksums and inventory out of date.

The [release workflow](.github/workflows/npm-publish.yml) tests the PR without publishing. After a merged PR increases the stable version, CI rebuilds and verifies the archive, creates the GitHub tag and Release at the merge commit, uses the changelog section as release notes and attaches the archive, SHA-256 file, CDN checksums and SBOM.

CI checks versioned jsDelivr files and browser imports before publishing to npm with OIDC. It then installs the exact npm version anonymously and checks integrity and exports. A failure after GitHub publication leaves the tag and assets in place. Retry failed jobs on the original run after resolving the cause. Existing tags are never moved. A manual run on `main` checks an existing release and can resume npm publication if the version is missing.

## Navigation feedback

The runtime removes the outgoing application immediately and reserves its rendered height while the next application loads. After 120 ms, a small spinner appears in the current text color. Fast loads finish without showing it. The spinner has an accessible Loading label and stays still when reduced motion is requested.

Use `[data-mfe-pending]` to style the temporary container. Widget slots use the same delay independently. Success, failure, navigation away and workspace shutdown remove the indicator. Error messages and retry controls remain available.

## Run TubaTek Lab

Use Node.js 24.11.1 and npm 11.18.0 to reproduce the release. From the repository root run:

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
```

Open [the workspace](http://127.0.0.1:4173/contacts) or [Board](http://127.0.0.1:4173/board). Try the [Access demo](http://127.0.0.1:4173/access) to change mock roles. Set PORT to change the local server port. Tests require port 4173 to be free. For the full suite install the other two engines as well.

```sh
npx playwright install firefox webkit
npm run test:all
```

The server only listens on loopback. It serves an allowlist of compiled modules, the Vue browser runtime, a stylesheet and the demo HTML. No CDN or API is used.

## Try the lab

1. Filter Contacts. Switch to Projects, complete a task, then go Back. Per-app state survives navigation.
2. Set a 1.5 second loader delay, switch apps and change tenant. The new session gets a fresh cache and channel. All contact names and projects are local fixtures.
3. Simulate a failure. Retry once or navigate elsewhere. The shell remains usable.
4. Filter the timeline or clear it. Toggle dark theme and compact density independently. Touch devices keep larger targets.

The inspector reports the last activation, live bus subscription count and application events received by the host. The rolling timeline keeps 60 entries, newest first. Timings are elapsed from navigation start, except disposal measured from cleanup start. Single-run timings include instrumentation and any artificial delay.

## Integration

```ts
import { createWorkspace } from './packages/runtime/index.js'
import type { LabEvents } from './examples/workspace/events.js'

const app = createWorkspace<LabEvents>(document.querySelector('main')!, [
  { id: 'contacts', path: '/contacts', load: () => import('./examples/workspace/contacts.js') },
  { id: 'projects', path: '/projects', load: () => import('./examples/workspace/projects.js') }
], {
  session: { tenant: 'north', locale: 'en' },
  bind(events) {
    events.on('projects.completed', ({ count }) => console.log(count))
  }
})
await app.start()
await app.open('/projects/42')
await app.switchSession({ tenant: 'south', locale: 'en' })
app.stop()
```

See the [contract](docs/contract.md), [Vue example](examples/workspace/projects.ts), [typed events](examples/workspace/events.ts) and [compatibility tests](tests/check.spec.mjs). The loopback example resolves Vue with an import map. Consumers can use a bundler instead.

## Try the workspace

Filter Contacts, switch to Projects, complete a task and return. Switch from North Studio to South Studio to check that the session resets. Use **Loader delay** to simulate a slow connection or **Simulate load failure** to practice recovery. Use only demo data.

## Independent releases

After the first build, edit one app and use a fresh numeric version. Run from a second terminal while the Lab server is running.

```sh
npm run release -- pack contacts 2.1.0
npm run release -- deploy contacts 2.1.0
# Refresh Contacts and check Verified release
npm run release -- rollback contacts
```

Use projects in place of contacts for Vue. Ordinary builds preserve active releases. Tests build fresh fixtures separately. See the [release runbook and drill](docs/releases.md).
