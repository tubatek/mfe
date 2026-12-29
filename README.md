# TubaTek MFE

Private Sprint 16 Release Candidate · v1.0.0-rc.1 · TypeScript, native ESM and Vue 3.

One shell runs a plain TypeScript Contacts app and a Vue Projects app. The core runtime has zero external package dependencies. The [framework adapters](docs/adapters.md) are optional. React loads on the Frameworks route. Angular runs in an isolated test fixture. All npm dependencies here are development dependencies. No public license or npm release yet.

[Quickstart · English / Tiếng Việt](docs/quickstart.md) · [Runtime package](docs/consumer.md) · [Review status](docs/review.md) · [Security](SECURITY.md)

The open-source plan covers the entire MFE repository, including all adapters, CLI, templates, Lab, examples, tests, tooling and documentation. This candidate remains private and UNLICENSED pending release approval. The [GitHub Packages rehearsal](docs/private-packages.md) packs the dependency-free runtime separately.

[RC compatibility and rollback](docs/release-candidate.md) · [Build evidence](docs/rc-evidence.json) · Run npm run readiness to see the outstanding approval gates. Stable 1.0 remains on hold.

## Framework plan

[Blueprint](docs/blueprint.md) · [Roadmap to 1.0](docs/roadmap.md) · [Acceptance backlog](docs/backlog.csv) · [Advanced routing](docs/routing.md) · [Dependency sharing](docs/dependencies.md) · [Isolation and cleanup](docs/isolation.md) · [State and commands](docs/session-services.md)

[Testing SDK, host integration and upgrade rehearsal](docs/testing.md) · [Offline developer guides](docs/portal/index.html) · Run npm run docs:build and open dist/portal/index.html. Run npm run test:sdk for a standalone Chromium consumer check.

The v1.0 plan prioritizes framework completion. The current private candidate includes shared state, typed commands, versioned session contracts, [Vue and Vanilla CLI templates](docs/cli.md), [multi-app composition](docs/composition.md), [permissions and sandbox](docs/permissions.md), [signed remote delivery](docs/remote.md), [diagnostics](docs/diagnostics.md) and [five framework integrations](docs/adapters.md) through Sprint 16. Independent trials and ownership review remain open.

## Run TubaTek Lab

Use Node.js 24.11.1 and npm 11.18.0 to reproduce the candidate. From the repository root run:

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
await app.switchSession({ tenant: 'south', locale: 'vi' })
app.stop()
```

See the [contract](docs/contract.md), [Vue example](examples/workspace/projects.ts), [typed events](examples/workspace/events.ts) and [compatibility tests](tests/check.spec.mjs). The loopback example resolves Vue with an import map. Consumers can use a bundler instead.

## Chạy thử bằng tiếng Việt

Cài các công cụ theo hướng dẫn trên. Trong Contacts, lọc danh sách và chuyển sang Projects. Thử hoàn thành một công việc rồi quay lại. Đổi North Studio sang South Studio để kiểm tra xóa dữ liệu phiên. Chọn Loader delay để mô phỏng mạng chậm hoặc Simulate load failure để thử phục hồi. Đây là bản thử nội bộ với dữ liệu giả. Không nhập dữ liệu khách hàng.

## Independent releases

After the first build, edit one app and use a fresh numeric version. Run from a second terminal while the Lab server is running.

```sh
npm run release -- pack contacts 2.1.0
npm run release -- deploy contacts 2.1.0
# Refresh Contacts and check Verified release
npm run release -- rollback contacts
```

Use projects in place of contacts for Vue. Ordinary builds preserve active releases. Tests build fresh fixtures separately. See the [release runbook and drill](docs/releases.md).
