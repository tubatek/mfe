# GitHub Packages · private rehearsal

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

The target is @tubatek/mfe on https://npm.pkg.github.com with the preview tag. The main checkout remains private and UNLICENSED. The goal is to open the full MFE source after a separate founder decision. Shipping the standalone runtime separately keeps applications free to choose their own framework.

## Local verification

~~~sh
npm ci --ignore-scripts
npm run packages:check
~~~

- The checkout and normal local preview remain marked private. A temporary staging directory receives only the runtime allowlist, declarations, README, security policy and generated package metadata. The GitHub candidate alone omits the npm private flag, which would block publication entirely. Its publishConfig targets the GitHub registry with restricted access. Repository metadata links to tubatek/mfe.
- npm pack creates a versioned candidate and SHA-256 sidecar in dist/github-packages. Treat that directory as private. The script compares all 23 files against the allowlist, installs into a disposable offline consumer, verifies bytes, runs ESM and TypeScript checks and compares the dry-run integrity with the packed tarball.
- The publish rehearsal always uses --offline --dry-run --ignore-scripts. npm may warn that an authenticated login is required for a real upload. No token is required for this step. The rehearsal does not verify namespace availability, permissions or live visibility.
- The manually dispatched workflow in .github/workflows/private-package-check.yml is restricted to the private main branch, reads repository contents and does not request packages write access. It does not upload artifacts or publish. Local npm commands were tested separately from the hosted runner.

## Before any real publication

Obtain owner approval for the target package and visibility. Check whether the name exists, confirm the organization package creation settings, inspect inherited access, verify the selected commit and review the tarball and digests. Use a separate approved release job with a short-lived credential scoped to the intended package. Verify the resulting package is private and test authorized installation and anonymous denial. Keep secrets out of .npmrc, artifacts and Git history. Public source visibility, an open-source license, public npm availability and a hosted CDN each require an explicit release decision.

See [GitHub Packages and npm](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry) and the [preview review](review.md).

## Sprint 14 local verification

The Windows 11 and Ubuntu 24.04.3 WSL2 rehearsals produced the same 19,171-byte GitHub candidate with 21 files and SHA-256 c70b0a5d9169ef83f8c9ed6e436f5b7fe10f1ce5d3260d7e84eb5a6ed41ae38b. The ordinary local preview has different package metadata and a separate digest. No npm or GitHub package was published. The workflow definition was checked for a manual trigger, read-only permission and pinned action references. Hosted workflow execution and live registry acceptance are outside this rehearsal.

## Sprint 15 local verification

The optional testing subpath adds one ESM file and its declaration. Both systems produced the same 20,178-byte restricted candidate with 23 files and SHA-256 ffd93c93f4e9e76fa2d8cbb5728d9558369225502d5024aa059fe17d5a84fb7b. Both offline dry runs passed. No registry upload occurred.
