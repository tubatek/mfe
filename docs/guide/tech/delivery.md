# Repository and pipeline choices

[Guide home](README.md) · [Runtime architecture](architecture.md)

Choose source ownership, build boundaries and release boundaries separately. One repository can produce many artifacts. Several repositories can also feed one coordinated deployment.

| Model | Build trigger | Release owner | Rollback unit | Good fit |
| --- | --- | --- | --- | --- |
| One repository, one pipeline | Every PR | Demo maintainer | Entire site | Local learning and small teams |
| One repository, several pipelines | Affected package and dependencies | Platform team or individual feature owner | Site snapshot or version pointer | Shared tooling and different delivery schedules |
| Several repositories, one release pipeline | Each repo publishes a candidate | Integration team | Approved manifest and assets | Coordinated testing or regulated releases |
| Several repositories, independent pipelines | Feature pipeline proposes a version | Feature owner within platform rules | One application mapping | Independent teams with stable contracts |

## 1. One repository and one pipeline

```mermaid
flowchart LR
  Repo["Shell, apps and lockfile"] --> CI["Install and build"]
  CI --> Test["Test routes in three engines"]
  Test --> Artifact["One dist snapshot"]
  Artifact --> Stage["Preview host"]
  Stage --> Gate{"Approve?"}
  Gate -->|Yes| Live["Static site"]
  Gate -->|No| Keep["Retain current release"]
```

This is the default build topology of [mfe-demo](https://github.com/tubatek/mfe-demo). CI checks changes. An operator can select one cloud target in a separate manual run. Preview and approval are operational choices. Keep the tested directory together. The demo uses stable filenames, so use short cache lifetimes or revalidation. A partial upload can briefly mix old and new assets.

**Exercise:** change the feed headline. Build the site, run `npm run build -w @demo/feed` and inspect `dist/feed/app.js`. This command shortens local iteration. The release pipeline still validates the whole site.

## 2. One repository and several pipelines

Run a shared workflow per affected workspace. A feed-only change can build Feed. A change to the shell, common appearance, App map, compiler or lockfile must also test dependent apps. Keep a full integration run before promotion until dependency tracking is reliable.

```mermaid
flowchart TD
  Commit["Monorepo commit"] --> Paths{"Affected code"}
  Paths -->|Feed| F["Feed job"]
  Paths -->|React| R["React job"]
  Paths -->|Shared code| All["All workspaces"]
  F --> Join["Compose candidate with unchanged artifacts"]
  R --> Join
  All --> Join
  Join --> Tests["Compatibility and browser checks"]
  Tests --> Publish["Promote one snapshot"]
```

Keep a record of the commit, lockfile digest, artifact digest, public entry and supported host versions for each job. Never infer the deployed version from the newest successful build.

## 3. Several repositories and one coordinated release

A platform repository owns the shell and approved version manifest. Each app repository publishes a versioned artifact and compatibility metadata. An integration pipeline pins all versions and runs end-to-end scenarios against the assembled candidate. A single reviewer promotes the resulting snapshot. A failed feature build leaves the previous pin in place.

## 4. Independent releases

```mermaid
flowchart LR
  A["Feed repo"] --> P["Feed pipeline"]
  B["Tasks repo"] --> Q["Tasks pipeline"]
  P --> S["Immutable versioned files"]
  Q --> S
  S --> Check["Contract and integration checks"]
  Check --> M["Reviewed version mapping"]
  M --> Host["Shell resolves approved entries"]
  Host --> Users["Browser sessions"]
  Users --> Monitor["Activation errors and latency"]
  Monitor -->|Regression| Roll["Promote previous artifact with a new revision"]
  Roll --> M
```

For example, a host can generate the following [App map](architecture.md#app-map) from a reviewed manifest **before** its first module runs. These illustrative URLs require an artifact store.

```json
{
  "imports": {
    "@demo/feed": "/releases/feed/1.4.0/app.js",
    "@demo/react": "/releases/tasks/2.1.0/app.js"
  }
}
```

1. Upload immutable artifacts first. Keep older releases available for open tabs and rollback.
2. Verify integrity, shared dependency versions, allowed origins, browser MIME types and CORS where applicable. Test direct links, fallback, session cleanup and accessibility.
3. Compare the current manifest revision before writing. Reject competing updates and rebase onto the latest reviewed mapping.
4. Promote one pointer and observe load errors, failed activations and navigation times. Existing documents may retain their original module map. Reload to test a new document.
5. To undo a faulty feed release, point Feed back to the last verified bytes in a **new** revision. Verify the shell and Tasks digests stayed unchanged.

The demo uses a fixed App map and same-origin assets. Moving to this model also requires changing its retry loader to resolve the approved versioned URL. Import maps alone provide no signature validation. Study the [release drill](../../releases.md), [remote delivery experiment](../../remote.md) and [dependency contracts](../../dependencies.md) before adapting the design.

## When to split

Stay with a single snapshot until the team can identify a real bottleneck, such as coordinated release delays. Start by measuring build times and assigning owners. Introduce separate artifacts next. Move ownership across repositories only after compatibility checks, on-call responsibility and a rehearsed rollback exist.
