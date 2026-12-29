# TubaTek MFE

Private Sprint 1 preview · v0.1.0-alpha.1 · TypeScript and native ES modules.

A browser workspace that activates one trusted app per URL. The runtime has no package dependencies. TypeScript and Playwright are development tools. There is no npm release or public license yet.

## Run the lab

Use Node.js 22+ and npm. From the repository root run:

```sh
npm ci
npx playwright install chromium
npm test
npm start
```

Open [the workspace](http://127.0.0.1:4173/contacts). Stop the dev server before running tests on the same port. Try typing a filter, switching to Projects, using browser history and simulating a failed import. Retry once or navigate away. Refresh resets sample state. No API or account required.

## Integration

```ts
import { createWorkspace } from './packages/runtime/index.js'

const app = createWorkspace(document.querySelector('main')!, [
  { id: 'contacts', path: '/contacts', load: () => import('./examples/workspace/contacts.js') },
  { id: 'projects', path: '/projects', load: () => import('./examples/workspace/projects.js') }
])
await app.start()
await app.open('/projects/42')
app.stop()
```

A trusted module exports activate(context). Its root stays detached until activation completes. Use signal for abortable work, onDispose for partial setup and an optional returned function for final teardown. Avoid module-level side effects. The shell isolates lifecycle failures, but cannot contain arbitrary JS, timers or rogue DOM writes.

See [design and acceptance contract](docs/contract.md). The loopback server serves this demo only. Production hosting, Vue integration, independent remote deployments and publishing are out of scope for this sprint.

## Chạy thử bằng tiếng Việt

Cài theo bốn lệnh trên. Mở Contacts, nhập bộ lọc rồi chuyển sang Projects. Dùng nút quay lại để kiểm tra bộ lọc. Chọn Simulate load failure rồi Retry để thử phục hồi. Không dùng dữ liệu khách hàng. Chạy npm test khi cổng 4173 đang trống.
