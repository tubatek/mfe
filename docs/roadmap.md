# TubaTek MFE 1.0 roadmap

For work after 1.0, see the [engineering plan](guide/tech/plan.md).

This historical plan allocates one month per sprint. Sprints 5–16 span twelve months. Sprint numbers do not predict release dates. Validate integrations in the Lab before moving live ERP workloads or provisioning cloud resources.

[Blueprint](blueprint.md) · [Backlog CSV](backlog.csv) · [Quickstart](quickstart.md)

| Sprint | Deliverable | Acceptance criteria |
|---|---|---|
| 1 | Runtime and lifecycle | Single root, cleanup, deep links and retries |
| 2 | Vue, event bus and Lab | Two apps, three browsers and 100 stable switches |
| 3 | Independent releases | Upgrade and restore Contacts without changing Shell or Projects hashes |
| 4 | Internal preview | SBOM, standalone archive and secret scan. Two external trials and rights review pending at this stage |
| 5 | Advanced routing | Nested routes, parameters, guards, redirects and history across three browsers |
| 6 | Shared dependencies | Resolve versions, check singletons and isolate conflicts before execution |
| 7 | CSS and resources | Check styles, focus, overlays, timers and observers after unmount |
| 8 | Communication and state | Command timeouts, session stores, contract tests and revocation |
| 9 | [CLI and templates](cli.md) | One workflow to create, run, build and test a clean sample |
| 10 | [Concurrent apps](composition.md) | Layouts, slots, widgets, local failures and keyboard navigation |
| 11 | [Permissions and sandbox](permissions.md) | Capability revocation, iframe bridge and default denial |
| 12 | [Remote delivery](remote.md) | Local signature, canary and rollback drills. TT-12B required CDN approval |
| 13 | [DevTools and performance](diagnostics.md) | Redacted traces, load budgets, memory and regression comparisons |
| 14 | [Adapters](adapters.md) | Shared contract for React, Web Components, Angular, Vue and vanilla |
| 15 | [SDK, portal and integration](testing.md) | Host example, migration, compatibility matrix and two independent trials pending feedback |
| 16 | [RC and 1.0](release-candidate.md) | API freeze, audit, recovery drill and internal release decision |

## Monthly cycle

1. Define deliverables and contracts. Write failure cases first.
2. Implement runtime changes and working Lab examples.
3. Run clean installs, regression and security checks and performance measurements.
4. Demonstrate results and record evidence. The founder accepts, requests changes or defers work. Deferred items stay open.

The founder owns scope and acceptance. AI can implement and reproduce tests. Independent participants record their own feedback. Never simulate feedback or sign for someone else.

## Milestones

S8 completes core contracts. S12 validates integration and recovery. S15 completes developer tooling. S16 requires evidence for mandatory items, no critical defects, clean runs on three engines, security and recovery checks, tested upgrade instructions and founder approval before tagging v1.0. Document any gaps in live CDN testing.

Run `npm run readiness` for completed items and open P0s. Track evidence in the CSV. Done means technical evidence exists, Review awaits confirmation and Planned means work has yet to start. MFE-01 through MFE-09 are legacy IDs. TT IDs distinguish framework work from ERP integration. [1.0.0](stable.md) licenses TubaTek-owned work under Apache-2.0. TT-15D tracks outstanding Public Preview feedback.
