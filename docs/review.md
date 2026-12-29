# MFE-09 · Private preview review

**Decision: internal evaluation only.** Keep private on GitHub and UNLICENSED. Do not publish npm packages, send archives outside the organization or open the repository. Apache-2.0 is a candidate for a later decision. This review does not grant a license.

## Evidence and scope

- History at review: 44e6375 (core), 8c51fea (Vue and Lab), d1bc8e8 (releases). All three carry the TubaTek author label and lack DCO trailers. History alone cannot establish title. The design references in the contract are background. Review AI-assisted code, rights to names, assets, employment and contributor agreements with the founder before external release. Do not backdate attestations.
- [CycloneDX 1.5](sbom.cdx.json) inventories the pre-build npm lock including optional platforms. [License list](licenses.csv) records 57 packages, 48 MIT, 4 Apache-2.0, 2 MPL-2.0, one each BSD-2-Clause, BSD-3-Clause and ISC. These are declared package licenses. They do not cover every vendored file, browser binary, Node installation or operating system.
- Vue 3.5.48 is MIT and served separately by Lab. Its runtime banner and installed LICENSE were inspected. Preserve applicable notices and review bundled dependencies before distributing the Lab. The two MPL entries are axe-core and its Playwright adapter, test-only. Playwright and TypeScript are development tools. The lock flags install hooks for esbuild and optional fsevents. Install with scripts disabled.
- The approved local runtime package contains index, dependencies, resources, services, router and events ESM plus their declarations, README, SECURITY and package metadata. No external imports beyond the local events, dependencies, resources, services and router modules, third-party binaries, business apps, Vue, test tools, credentials or release infrastructure are intended. No runtime npm dependencies. Direct packing from the checkout is blocked by prepack. Use npm run preview. The digest beside the archive is a comparison aid, not a signature.
- npm run verify builds and checks the package, scans its fifteen byte-matched files, local Git refs and working tree using Gitleaks, runs npm audit and the three-browser suite. Requires a non-shallow clone. Secret scanning is heuristic. Audit covers reported registry advisories. The inventory compares components, graph, hashes and license declarations while ignoring generator metadata, UUID and timestamp.
- External CI is not provisioned. Before accepting untrusted PRs require read-only jobs, no secrets or WIF, pinned actions and no publication trigger. Keep production rollout blocked pending signed provenance, a reviewed CSP and isolated authorization.

## Outstanding approval gates

1. Two independent developers complete the [timed quickstart](quickstart.md). Record friction and retest failures.
2. Owner reviews provenance, brand clearance, third-party obligations, DCO history and final license and notices. Review the actual redistribution payload again if its scope changes.
3. Rerun verification on the release commit. Obtain separate founder approval before any change to repository visibility or publication.
