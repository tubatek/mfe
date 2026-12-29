# TubaTek MFE · Blueprint v1.0

**Product boundary.** A browser-first TypeScript framework for independently built applications in a host that owns navigation. The first integration target is a Vue ERP. Keep the framework in one repository through v1.0. Prioritize finishing MFE. Use the Lab as the integration surface. UI library development, ERP feature migration and marketplace operations have separate release decisions.

[Roadmap](roadmap.md) · [Acceptance backlog](backlog.csv) · [Routing contract](routing.md) · [Dependencies](dependencies.md) · [Isolation](isolation.md) · [State and commands](session-services.md) · [Release drill](releases.md)

## Architecture and ownership

| Boundary | Implemented through S16 | Required before 1.0 |
| --- | --- | --- |
| Host and registry | Explicit registrations, one outlet, native History API, nested match, name lookup, async guards, [named slots](composition.md), per-widget retry, Lab focus and title policy | Verify remote widgets under sandbox policies |
| Runtime | ESM activation, abort and cleanup, one retry, typed events, session maps, shared and private dependency resolution, resource scopes, versioned state and command contracts | Validate host policies in a real integration |
| Adapters | [Vanilla, Vue, React, Custom Elements and Angular](adapters.md) with common browser lifecycle tests | External SDK trials and compatibility commitments |
| Isolation | Trusted same-realm code, local session reset, CSP in Lab, scoped CSS, Shadow DOM, [sandbox bridge and capability revocation](permissions.md) | Hosted origin validation |
| Delivery | Local immutable versions, single bundle, manifest schema 2, SHA-256, atomic pointer, [signed plans, canary and rollback](remote.md) on loopback | Approved CDN integration and edge recovery drill |
| Tooling | Lab inspector, example apps, local runtime archive, SBOM, browser suite, [CLI with Vue and Vanilla templates](cli.md), [bounded trace export and performance gates](diagnostics.md), [Testing SDK, offline guides and host ports](testing.md) | Independent user feedback and sign-off |
| Host services | Synthetic identity, flag, audit and permission ports in Lab | Review production host policies and telemetry. No credentials in modules |

### Target execution sequence

1. The host supplies immutable session metadata, registrations, outlet ownership and approved trust policy. Fail fast on invalid registrations. Keep tokens and API authorization in host services.
2. Resolve one local URL into a route chain. Evaluate global then ancestor and leaf guards with cancellation. Commit history once for the final accepted destination. Only the host writes browser history.
3. Resolve an app release and its dependency constraints. Verify metadata, origin and exact downloaded bytes before evaluating. Local mode pins the graph until refresh. Signed remote mounts revalidate the pointer and reject unsigned or expired metadata and incompatible graphs.
4. Allocate a scope for each mount, load through an adapter and attach the root only after activation succeeds. Keep reverse-order disposers. Each navigation invalidates obsolete work. Widget failures remain local to the affected slot.
5. Emit sanitized lifecycle and timing data. On logout or tenant switch revoke old subscriptions, state and in-flight work before authorizing the next session. Recheck access at the backend.
6. Publish immutable app artifacts separately from release selection. Promote only after contract tests and approval. On failure publish a higher revision pointing to the previous verified bundle. Rollback does not reverse data migrations.

### Trust and distribution

- Trusted code has the privileges of the host. Shadow DOM protects styles only. Untrusted extensions require a separately hosted sandbox with a restricted message vocabulary, verified origin and source, and no default access to host state.
- Allowlisted host services mediate data access. Never treat route guards as server authorization. Avoid raw URLs, query values, tenant identifiers, tokens and business payloads in exported traces. Keep the inspector local.
- The open-source target is the complete TubaTek MFE repository. Include the runtime, every adapter, routing, state, permissions, CLI, templates, Lab, examples, diagnostics, signing and deployment tools, tests, workflows and documentation. Keep all framework features available from source. ERP applications, hosted operations, customer-specific integrations, credentials, private keys and tenant data belong outside this repository.
- Keep the developer preview private and UNLICENSED until the separate license and release decisions. A stable technical release does not grant redistribution rights. Independent founder approval, provenance, license review and user trials remain mandatory before public release.

## Compatibility decisions

The [RC](release-candidate.md) emits the 1.0.x Lab ABI and reads approved 0.3.x manifests. Version package, application, manifest schema and adapter compatibility independently. Announce breaking changes with migration fixtures and rollback instructions. Freeze the public API at RC, then require a major version for incompatible stable APIs. Keep Vue and other frameworks optional outside core. No mandatory Azure account, paid resource or telemetry endpoint for local development.

## Failure and recovery obligations

| Failure | Observable result | Verification |
| --- | --- | --- |
| Missing route or blocked entry | Missing or blocked screen, or previous active view on rejected push | router.spec |
| Slow guard, load or activation | Only current request can commit | router, workspace and lab specs |
| Invalid release, origin, ABI or bytes | No execution, other apps usable, rollback possible | release.spec |
| Tenant switch | Prior app disposed and listeners revoked | lab and router specs |
| Future dependency clash, frame violation or signing failure | Reject before mount, audit a safe reason, keep healthy slots | S6, S10–S12 gates |
| Release regression | Stop promotion, restore prior artifacts and repeat acceptance | S12 and S16 |
