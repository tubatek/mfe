# Sprint 11 · Permissions and sandbox

## Try the Lab

Run npm start and open [Access demo](http://127.0.0.1:4173/access). The local mock starts as Viewer. Read report is denied. Select Reviewer under North Studio and retry. Downgrade to Viewer or switch to South Studio. The sample result disappears and access is denied. The selector simulates identity changes for development. Never use a client-selected role as proof of identity.

## Host integration

~~~ts
import {createSandbox, createWorkspace} from '@tubatek/mfe'

const report = createSandbox({
  origin:'https://reports.example.net',
  src:'https://reports.example.net/widget',
  title:'Open items',
  expose:['report.count']
})
const workspace = createWorkspace(document.querySelector('main')!, [
  {id:'reports',path:'/reports',load:async()=>report}
], {
  session:verifiedSession,
  capabilities:[{
    name:'report.count',
    authorize:({session,path})=>path.length===1 && path[0]==='reports' &&
      session.tenant==='north' && session.role==='reviewer',
    request:value=>value===null,
    response:value=>Number.isSafeInteger(value) && Number(value)>=0,
    handle:(_, {session,signal})=>readAuthorizedCount(session.tenant,signal)
  }]
})
await workspace.start()
~~~

Provide verifiedSession and readAuthorizedCount in the trusted host. Keep credentials there. The backend must authenticate each request, enforce tenant membership, role and object-level access and return only the approved count. Use the handler signal in fetch. An abort cannot undo a committed server write.

Call workspace.switchSession(nextVerifiedSession) immediately on a role or tenant change, even when the URL stays the same. It replaces the entire session, including state, subscriptions and frame. Call stop on logout or loss of a valid identity. The runtime does not watch an identity provider. Changing a claim on the server alone cannot notify an offline browser.

Trusted applications call context.permissions.allows(name) for UI hints and await context.permissions.invoke(name,input) for execution. The host provides the principal. A widget path contains the root app ID followed by pairs of slot and child IDs. Compare the entire path. Role omission denies all capability calls. Empty policy, unknown services, exceptions, non-true authorization and invalid data fail closed. Legacy in-process shared slots, commands and events are trusted APIs outside this new policy. Never register an untrusted application as a local module.

## Frame protocol

Use a dedicated extension origin separate from the host and unrelated tenants. Pin both origin and source URL in trusted host configuration. The runtime requires HTTPS except for HTTP loopback development. No URL credentials, query or fragment. The extension is granted scripts and its own origin so the browser supplies a checkable sender origin. It can access its own origin's storage. Use a separate cookie scope with no host credentials. Deny embedding of host pages, restrict host frame-src to the extension origin, and restrict extension frame-ancestors to the host. Avoid redirects and untrusted content on that origin. The normal Lab CSP stays local. tests/permissions.spec.mjs serves a separate pair of HTTP origins for the bridge.

The parent sends a ready message to the exact configured origin after load. The child verifies event.origin against its pinned host and event.source against parent. A minimal exchange follows.

~~~json
{"protocol":"tubatek/1","type":"ready","channel":"<per-mount UUID>"}
{"protocol":"tubatek/1","channel":"<per-mount UUID>","id":1,"name":"report.count","input":null}
{"protocol":"tubatek/1","channel":"<per-mount UUID>","id":1,"ok":true,"result":3}
~~~

Send requests with parent.postMessage(request, pinnedHostOrigin). IDs start at 1 and advance by one. Consume an ID for each accepted envelope, including denied requests. Match replies by channel and ID. Replies can arrive out of order. Denials carry ok=false and result=null. Wrong origin, source, protocol, channel, keys, transferred ports or sequence get no reply. A second frame load tears down the bridge. The channel correlates a mount and is never a substitute for origin validation.

## TT-11C · Trust review record

| Risk | Control and verification | Residual responsibility |
| --- | --- | --- |
| Forged or replayed request | Match exact origin and frame window, version, channel, keys and sequence. Real cross-origin exchange plus synthetic wrong-source and wrong-origin events in tests/permissions.spec.mjs. | Trust the complete dedicated origin. A different page on that origin shares its authority. |
| Confused deputy | Require both explicit expose and host authorization. Validate request and response, return generic errors. Tests cover hidden, undeclared, malformed and stale calls. | Review every handler and response schema. A handler that intentionally returns secrets under an overly permissive validator can leak them. |
| Old role, tenant or mount | Recheck access before dispatch and delivery. Abort pending calls on session teardown or disposal. Test saved closures, late replies, role restoration and remounted frames. | Propagate verified identity changes promptly and reauthorize server-side. |
| Excess work | Limit a frame to eight pending calls. Handler deadline is ten seconds. Input and output bounds are 1,024 nodes, depth 16 and 16,384 UTF-16 units for keys and strings. | Browser message deserialization happens first. Apply API quotas and monitor availability separately. |
| Host data leakage | No session, event bus, command bus, token or raw exception in the protocol. Test checks the entire ready and response envelopes. | Review CSP, cookie boundaries and origins before deploying external extensions. |

Reproduce with npm run build, npx playwright test tests/permissions.spec.mjs --browser all and node scripts/stress-permissions.mjs. The Chromium stress run alternates 250 role downgrades and 250 tenant switches with re-grants. On Windows 11 and Ubuntu 24.04 WSL2 each run observed 1,000 session replacements, 500 aborted handlers, 1,500 rejected promises and zero stale successes.

Technical review completed for the private preview. Founder approved TT-11C before Sprint 12 for the private preview. No production identity provider, hosted extension or external security assessment was used.

Browser references include [postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage) and [iframe sandbox](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe).

Sprint 11 regression results on Node 24.11.1 were 174/174 per platform, 58 on each of Chromium, Firefox and WebKit. Ubuntu 24.04.3 used temporary libraries under WSL2 with automatic system library discovery disabled. Windows 11 ran npm run verify including Gitleaks. The two runtime archives had identical SHA-256 digests.
