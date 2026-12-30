# TubaTek MFE · Internal v1.0 review

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

**HOLD** · Candidate 1.0.0-rc.1 at 03f0475 had no official tag. The repository remained private and UNLICENSED. Internal approval did not authorize public access, registry publication or external distribution.

## MFE-09 · Rights and provenance

| Scope | Findings | Required follow-up |
| --- | --- | --- |
| History through 03f0475 | 16 commits attributed to TubaTek without signatures or Signed-off-by trailers | Founder to verify internal rights covering contributions, AI-assisted code, names, images and contractual restrictions. Never backdate approval. |
| [Licenses](licenses.csv) and [SBOM](sbom.cdx.json) | 68 pinned components including 57 MIT, five Apache-2.0, two MPL-2.0 and four others | Review obligations for each distribution scope and repeat before expanding it. |
| [Runtime archive](rc-evidence.json) | 23 files without runtime npm dependencies. Excludes Lab, CLI, adapters and CDN drills. | Review repository distribution separately. |
| Lab and tooling | Installed licenses found for Vue, React, React DOM, scheduler, Angular core, RxJS and two axe packages. Lab bundles React and loads Vue separately. | Preserve required notices and review embedded files and transitive dependencies. |

Owner confirmation and two trials were outstanding for MFE-09. See [contribution guidelines](../CONTRIBUTING.md) and [review scope](review.md).

## TT-15D · Independent trials

Use the [quickstart and A/B table](quickstart.md). Each participant has 15 minutes on a clean installation. Record commit, OS, Node/npm, elapsed time, Linh filter, task completion, return navigation, Retry, blockers and confirmation of independent work. Record fixes and retests. Exclude identities, credentials and real data. Automated runs do not qualify. Obtain approval before granting access.

## TT-12B · Free CDN trial

### Why evaluate static hosting?

Registries manage package versions. CDNs serve files over HTTPS. We need immutable modules and an updatable signed pointer at a stable URL. Read-only HEAD requests against public Vue metadata measured endpoint behavior at the time of testing. TubaTek assets required separate validation.

| Service | Pinned URL | Version alias | Assessment |
| --- | --- | --- | --- |
| [jsDelivr](https://www.jsdelivr.com/) | [Vue 3.5.48](https://cdn.jsdelivr.net/npm/vue@3.5.48/package.json) returned 200, one year immutable and 304 on matching ETag | [Vue 3](https://cdn.jsdelivr.net/npm/vue@3/package.json) returned 200, max-age 604800 and s-maxage 43200 | Suitable for pinned public modules. Aliases lack per-mount revalidation. |
| [UNPKG](https://unpkg.com/) | [Vue 3.5.48](https://unpkg.com/vue@3.5.48/package.json) returned 200, max-age 31536000 and no visible ETag | [Vue 3](https://unpkg.com/vue@3/package.json) returned 302 | Suitable for pinned public npm packages. The loader rejects redirects. |
| [GitHub Packages](https://docs.github.com/en/packages/learn-github-packages/introduction-to-github-packages) | Private registry requires authentication and has quotas | Local packaging drill only | Keep registry tokens out of browsers. |
| [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/headers/) | Per-path `_headers` | Stable `signed.json` across deployments | Tested on pages.dev below. |

A dedicated free [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) project used the default pages.dev domain and [static assets](https://developers.cloudflare.com/pages/functions/pricing/) only. No GitHub connection, Functions, DNS changes, purchases or Azure Front Door. Stop if payment is required. Obtain approval before uploading public fixtures. Project identifiers, URLs, fixtures and signature metadata can become public.

### Observed results under review

[Three deployments](pages-evidence.json) shared tubatek-mfe-cache-trial.pages.dev. Only two synthetic text modules and signed metadata were public. The runtime and ephemeral private key stayed local. The 24-hour validity window does not remove uploaded files.

| Revision | Deployment | Version | Current ETag | Previous ETag | Chromium |
| --- | --- | --- | --- | --- | --- |
| 1 | 4d0f86c4 | 1.0.0 | 304 | — | Reused module |
| 2 | 407d2dfc | 2.0.0 | 304 | 200 | Reused module |
| 3 | 1f4b0e40 | 1.0.0 | 304 | 200 | Reused module |

The table shows successful probes. Initial requests included a 522. During propagation the same hostname sometimes returned older revisions or 304 for the previous ETag. Chromium timed out once after 12 seconds during rollback. A retry succeeded and revision 3 matched the original hash. Confirm propagation before advancing and enforce a minimum revision on the host.

CF-Ray identified HKG and SIN. Missing CF-Cache-Status left edge HIT unverified. `probe` requires HIT. Substitute `observe` to collect diagnostics when the header is absent. An explicit MISS still fails. Strict acceptance requires further evidence or review.

### Offline preparation

~~~sh
npm ci --ignore-scripts
npm run build
npx playwright install chromium
node --test scripts/pages-drill.test.mjs
~~~

The drill generates two synthetic Cache probe modules, an in-memory key and three snapshots. Only the public key persists in the parent directory. Each snapshot contains two hash-addressed modules, signed.json and _headers. No app source, runtime, customer data or live secrets are required. Tests reject altered bytes and incorrect pointer versions. See [remote delivery](remote.md) for conditional writes and conflicts.

### After public upload approval

1. Confirm the dedicated free Pages account and project. Use its exact HTTPS origin and fresh fixtures valid for up to 24 hours.
2. Run `create` below. Preserve the generated tree. Upload only the **contents of one numbered directory** at a time to the same primary origin. Never upload the parent or all of dist.
3. Run the matching probe after each upload and retain results locally. Wait for edge warmup and retry until the step passes.
4. Verify 1.0.0 → 2.0.0 → 1.0.0 across revisions 1–3. Require correct hashes, one year immutable caching, CORS, Cloudflare HIT and a no-cache pointer. Expect 304 for the current ETag and 200 with fresh content for the previous one. Verify the original hash after rollback.
5. The Chromium probe visits permissions and returns to check browser cache reuse. Compare replay behavior with local tests. Save sanitized timings, response codes and hashes. Obtain cleanup approval after acceptance. Public caches may retain copies.

~~~sh
node scripts/pages-drill.mjs create https://PROJECT.pages.dev
node scripts/pages-drill.mjs probe dist/drill-XXXXXX 1
node scripts/pages-drill.mjs probe dist/drill-XXXXXX 2
node scripts/pages-drill.mjs probe dist/drill-XXXXXX 3
~~~

Replace PROJECT with the lowercase project name and XXXXXX with the generated suffix. Probe each snapshot after upload. Verify [Pages caching](https://developers.cloudflare.com/pages/configuration/serving-pages/) on the approved origin.

## TT-16C · Final decision

No GitHub issues were open at candidate review. Also check trial feedback, CDN results and [RC performance variability](release-candidate.md). Repeat tests, secret scanning, dependency inventory, archive comparison and rollback on the final release commit. A stable version change requires a new digest.

| Field | Status at review |
| --- | --- |
| Trial results and rights | Pending |
| Live CDN | Tested, edge cache evidence pending |
| Stable commit, hash and report | Pending |
| Approver, date and signature evidence | Pending |
| Founder decision | Unrecorded |

Once evidence is available, the founder records GO or HOLD for a specific commit. Only GO permits an internal stable tag. CI alone cannot change status or authorize publication.
