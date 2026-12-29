# Sprint 12 · Signed remote delivery

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

## Scope

Private preview. The Founder approved TT-11C before this sprint and selected local rehearsal only for TT-12B. No external CDN deployment or public distribution is authorized by this drill. The loopback origin exercises HTTP delivery with a separate Lab host. It does not model edge propagation, provider configuration, TLS certificates or regional outages.

See the [free static CDN rehearsal](private-v1-review.md) for an isolated read-path test. Use node --test scripts/pages-drill.test.mjs after building to run three local snapshots and check browser cache reuse. A loopback pass does not grant TT-12B acceptance.

## Reproduce the drill

~~~sh
npm ci --ignore-scripts
npm run build
npx playwright install chromium firefox webkit
npx playwright test tests/remote.spec.mjs --browser all
~~~

The test creates disposable P-256 keys in memory, a temporary release directory and HTTP servers on random loopback ports. No cloud or signing credentials are needed. It packs Contacts and Projects, serves Projects locally, and configures only Contacts for remote verification. A configured app never falls back to the local unsigned pointer when verification fails.

## Release contract

The trusted host owns the application ID, read origin, key IDs, public keys and minimum acceptable revision. For Lab use TUBATEK_TRUST_FILE referring to a private JSON file keyed by app ID. This example shows the shape with placeholders.

~~~json
{
  "contacts": {
    "origin": "https://assets.example.org",
    "keys": {"release-a": "<base64 DER SubjectPublicKeyInfo>"},
    "minimum": 1
  }
}
~~~

The built-in manifest policy supports Contacts and Projects with schema 2 and runtime 1.0.x, retaining exact 0.3.x preview metadata for rollback. The generated CLI workspace has a separate release format. A trusted shell supplies the policy outside the delivery origin. Lab configuration is read on server startup and sent to the browser. Include public keys only. The Lab defaults to its existing local registry when the variable is absent. For a deployment that requires signing, enforce presence of all required app entries in the host configuration before startup.

The browser fetches /releases/{id}/signed.json without credentials, referrer or redirects. This file contains kid, payload and signature. The signed message is UTF-8 of tubatek-release/1, a newline, the exact kid, a newline and the exact payload string. Node signs using ECDSA P-256 with SHA-256 and IEEE P1363 encoding. Web Crypto verifies against the pinned SPKI before parsing the payload. Both signature and SPKI use standard base64.

The signed plan binds origin, app, revision, issue and expiration times in milliseconds, full stable and optional candidate manifests, and canary percentage. Duration defaults to one hour and cannot exceed 24 hours. Refresh plans before expiry. Every signed mount revalidates the pointer. The loader verifies the dependency lock, ABI, route and SHA-256 of the selected bundle before import. Already running JavaScript continues until unmount. Use a trusted shell refresh for immediate key policy changes.

The core exports verifyRollout, cohortBucket and signedDelivery. The latter returns a loader for verified bytes. The Lab loader integrates it with activation and shared Vue resolution. A random local browser cohort ID is bucketed with the app ID. It is never sent to the delivery origin. Stable assignment lasts while site storage is retained. Changing that value can change a rollout bucket, so never rely on cohort assignment for authorization.

## Publisher and origin requirements

Run npm run release -- pack contacts 2.0.0 and retain the approved version and buildId from the reviewed build. The publisher uses a separate plan file outside source control. Example shape for a 5 percent canary:

~~~json
{
  "id": "contacts",
  "revision": 2,
  "kid": "release-b",
  "ttl": 3600000,
  "stable": {"version":"1.0.0","buildId":"<approved SHA-256>"},
  "canary": {"version":"2.0.0","buildId":"<approved SHA-256>"},
  "percent": 5,
  "trust": {
    "origin": "https://assets.example.org",
    "keys": {"release-a":"<public SPKI A>","release-b":"<public SPKI B>"},
    "minimum": 2
  },
  "writeOrigin": "https://publisher.example.org",
  "previousETag": "\"revision-one\""
}
~~~

For an approved environment, npm run remote -- /secure/plan.json reads TUBATEK_KEY_FILE (a file path to a P-256 private key) and TUBATEK_UPLOAD_TOKEN from the protected publisher environment. Keep both out of the host, Git and CDN. RELEASE_DIR defaults to dist/releases. prepare and publish in remote.mjs can also be invoked separately. The publisher checks the local manifest against each approved digest and verifies the signed envelope with the supplied public trust policy.

- Use an HTTPS write gateway supporting bearer-authenticated conditional PUT. The private preview includes the HTTP client and test fixture. A provider-specific gateway or equivalent conditional storage API is required for production.
- Store /releases/{id}/{version}/{buildId}.js with If-None-Match * and Cache-Control public, max-age=31536000, immutable. A conflict requires matching bytes. The publisher reads each asset back through the delivery origin before switching the pointer. Allow credential-free CORS GET from the approved shell origin.
- Keep /releases/{id}/signed.json revalidated with Cache-Control no-cache, must-revalidate and a strong ETag. Use previousETag null for first publication and the quoted current ETag thereafter. Update the pointer last with a conditional write. On conflict, inspect the latest release and reapprove the plan. The gateway must support atomic replacement and preserve cache metadata. Do not grant write access to the browser.
- Set a new revision on every promotion, renewal or rollback. The loader rejects lower revisions and conflicting payloads at the same revision in that loader instance. Across reloads the trusted minimum is the replay floor. Advance it through trusted host configuration after confirming rollout. An old valid envelope at or above that floor can still be replayed to a new page until expiry. ETags prevent lost updates and do not replace this floor.

## Rotation, promotion and recovery

1. Distribute the new public key B alongside A through the trusted shell. Confirm clients have both keys before signing with B.
2. Sign the next revision with B and verify it in a clean browser. Once active clients have transitioned, retire A from the host, update the minimum revision and refresh the shell. For suspected compromise remove A immediately and restore a known-good build with a trusted key.
3. Canary accepts integer percentages from 1 to 99. Promote by setting stable to the reviewed candidate pin, omitting canary and setting percent to 0. Never change the bundle at an existing URL.
4. On failure, use the last healthy stable version and approved hash in a fresh signed revision. Omit canary, set percent to 0, use the current ETag and update only the affected app. Remount or refresh and verify the release and behavior. If cached bytes were corrupt, repack the fix under a new version before restarting the rollout.
5. TT-12B remains pending until an approved CDN is available for independent verification of CORS, TLS, conditional writes, 304 responses, cache headers and recovery timing at the edge.

## Local acceptance evidence · 0.3.9-preview.1

Each cell measures one run in milliseconds from starting the corrective publication to confirming the expected active version and UI. Detection time and human approval are excluded. The test budgets 15 seconds per local recovery. Results are observations on one workstation, not a production SLA.

| Platform | Browser | Corrupt canary bundle | Invalid pointer signature |
| --- | --- | ---: | ---: |
| Windows 11 | Chromium | 53 | 59 |
| Windows 11 | Firefox | 148 | 131 |
| Windows 11 | WebKit | 219 | 223 |
| Ubuntu 24.04 WSL2 | Chromium | 97 | 84 |
| Ubuntu 24.04 WSL2 | Firefox | 113 | 116 |
| Ubuntu 24.04 WSL2 | WebKit | 118 | 132 |

The exercise used a 50 percent split. After revision 2 failed, revision 3 restored 1.0.0. Revision 4 delivered 2.0.1 to the same canary bucket and 1.0.0 to control. Revision 5 promoted 2.0.1. After simulated signature corruption, revision 6 restored 1.0.0. Projects remained usable with an unchanged pointer. Each platform verified an explicit conditional GET returning 304, asset immutability and a conflicting pointer write returning 412. WebKit re-fetched the pointer without relying on automatic 304 responses.

Run node scripts/check-remote.mjs after building to reproduce the separate replay test. On both systems a long-lived loader rejected a valid but older signed plan and a conflicting same-revision plan before asset transfer. A repeated identical plan and the next revision were accepted.

Full regression on Node 24.11.1 passed 180/180 tests on Windows 11 and 180/180 on Ubuntu 24.04.3 under WSL2, 60 per browser on each platform. Ubuntu used temporary browser libraries with automatic system library discovery disabled. Both systems passed template, runtime consumer, permission and composition stress checks. The final runtime archive SHA-256 was a96916d76bf31599e1ba923f39089de33b60846accde37f6ab601f70aa0f16b6 on both.
