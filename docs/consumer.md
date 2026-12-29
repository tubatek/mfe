# TubaTek MFE core - private Release Candidate

This local package contains the browser runtime, optional testing entry point and its TypeScript declarations. No public license or redistribution grant. It has no npm dependencies, Vue adapter, Lab, server or release CLI. Use a modern browser and a bundler that resolves npm ESM imports. Serve a fallback to the host page for deep links.

From the private source checkout run npm run preview. In a separate project run npm install --ignore-scripts /path/to/dist/preview/tubatek-mfe-1.0.0-rc.1.tgz. Compare its SHA-256 with the trusted build output before installation.

Mount a trusted application at /hello with an empty main element in the host.

```ts
import { createWorkspace } from '@tubatek/mfe'

const workspace = createWorkspace(document.querySelector('main')!, [{
  id: 'hello',
  path: '/hello',
  async load() {
    return {
      activate({root}) {
        root.textContent = 'Hello from TubaTek'
      }
    }
  }
}])
await workspace.start()
await workspace.open('/hello')
// Call workspace.stop() when tearing down the host.
```

All code runs with host privileges. Only load reviewed applications. Never use client routing or the session context to authorize access to data. Private evaluation only. The RC freezes the package entry points and declarations for review.

Use the separate @tubatek/mfe/testing entry point in a disposable browser page at /contract. Call await runContract(app) and check result.ok. The SDK exercises two synthetic tenants. Only run trusted fixtures.
