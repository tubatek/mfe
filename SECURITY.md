# TubaTek MFE security

Report issues against the latest 1.0.x release. [Report a vulnerability privately](https://github.com/tubatek/mfe/security/advisories/new) or use an existing private channel with the repository owner. Include the commit, affected component, steps using synthetic data, expected behavior and impact. Do not post credentials, customer data or exploit details in a public issue. If a credential is exposed, revoke it first and notify the owner.

- Trusted apps share the host origin and JavaScript realm. Session cleanup does not provide authorization or isolate hostile code. Enforce tenant permissions at the API.
- Run the Lab on loopback with synthetic fixtures only. Do not expose it through a tunnel or hosting service. The demo allows blob module imports. SHA-256 checks depend on a trusted writer, pointer, Vue runtime and host. The default local mode remains unsigned. [Signed delivery](docs/remote.md) requires explicit app trust configuration, a separately protected signing key, and a trusted release floor. Keep test signing keys separate from production keys.
- Install with npm ci --ignore-scripts. Review new dependency sources, hooks, licenses, lockfile and SBOM before merging. The Lab requires the platform esbuild optional binary.
- Run npm run verify on a trusted checkout with full Git history. Never grant external pull requests credentials, write access, cloud identity or publish permissions. Review untrusted changes before running scripts.
- Stop release on a failed check. Investigate alerts with redacted output. Do not suppress findings globally. Rebuild from a reviewed commit and recheck integrity before resuming.

See the [permissions and sandbox trust review](docs/permissions.md) for origin isolation, capability policy, session replacement, server enforcement and outstanding review.
