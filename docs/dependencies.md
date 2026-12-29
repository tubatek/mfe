# Dependency sharing and version resolution

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

Sprint 6 adds createDependencies to the private runtime archive. The host supplies reviewed module factories. Manifests contain data only. No runtime registry downloads or remote execution are needed.

## Integration

```ts
import { createDependencies } from '@tubatek/mfe'

const registry = createDependencies({
  host: [{name:'vue',range:'~3.5.0'}],
  projects: [{name:'vue',range:'^3.5.0'}, {name:'labels',range:'1.0.0',private:true}],
  billing: [{name:'vue',range:'3.5.48'}, {name:'labels',range:'2.0.0',private:true}]
}, [
  {name:'vue',version:'3.5.48',load:()=>import('vue')},
  {name:'labels',version:'1.0.0',load:()=>({title:'Projects'})},
  {name:'labels',version:'2.0.0',load:()=>({title:'Billing'})}
])
const [projects,billing] = await Promise.all([registry.load('projects'),registry.load('billing')])
console.assert(projects.vue === billing.vue && projects.labels !== billing.labels)
console.log(JSON.stringify(registry.lock))
```

The host must map vue to the indicated runtime. Keep one registry per host lifetime. Pure resolution runs before factories. Pass the saved lock array as the third argument to reject a changed selection on a later build. Rebuild and review the lock deliberately after changing providers. A lock records selected nodes and their imports. Verify consumer declarations separately, as the Lab does.

## Resolution rules

- Accept exact X.Y.Z, caret and tilde with three numeric components. Tilde keeps major and minor. Caret keeps the first nonzero component and all preceding components. ^0.0.0 is exact. No wildcard, prerelease, build suffix, union or comparator expressions.
- Order app IDs and requirements lexically. Try versions numerically from highest to lowest. Visit transitive requirements first and backtrack on a conflict or cycle. Choose the first complete acyclic solution. Limits are 256 selected nodes, 1024 pending edges and 10000 search calls. Split larger catalogues.
- Providers declare transitive requirements in requires. The factory receives only its direct imports. Shared requirements use scope *. A private requirement uses the app ID, including private descendants. A shared provider cannot depend on app-private state. Missing, duplicate or incompatible definitions stop resolution before loading.
- A single in-flight promise per selected node prevents duplicate initialization. Failure evicts the failed entry for retry. Unrelated entries stay lazy. Never put tenant data or credentials in long-lived factories.
- Private means distinct factory invocations per app. A factory returning a globally cached ESM namespace can still return the same object. Use fresh instances or separately bundled versions. This mechanism does not isolate untrusted code or rewrite bare imports. The host is responsible for mapping the actual module to the declared version.

## Lab and release gate

The Lab import map binds Vue to /vue.js. Host ~3.5.0 and Projects ^3.5.0 select 3.5.48. Contacts has no external imports. Pack checks the installed Vue version and esbuild import list. Schema 2 records each app's requirements and relevant lock entries. Promotion and browser activation compare them to the host policy. The loader checks the actual Vue version before importing the verified application. The inspector shows the selected module under Shared modules.

Existing schema 1 pointers can run with the legacy host policy or be restored from the previous pointer. Repack a legacy release under a fresh version for new promotions. A schema 2 pointer refuses a downgrade. For this local preview the host catalogue is static and sufficient for two fixtures. The generic resolver supports transitive and private providers through the API. Lab does not install arbitrary providers from JSON.

## Acceptance

Run npm run verify. See tests/dependencies.spec.mjs for version ordering, backtracking, stale locks, cycles, private scope, retries, namespace identity and network counts. The release suite covers metadata rejection and rollback. The private preview uses trusted host files and pointers. Signing is scheduled for Sprint 12.
