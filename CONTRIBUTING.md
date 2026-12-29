# Contributing to TubaTek MFE

Use a feature branch and a pull request. Document behavior, failure handling, new dependencies, source provenance and tests. Use synthetic examples only. Do not import customer code, internal configuration, third-party design assets or proprietary workflows.

Read the [Developer Certificate of Origin 1.1](https://developercertificate.org/). If you can personally certify the contribution, use git commit -s with your own identity. Do not sign for someone else. Flag missing provenance for owner review. Sign-off does not by itself grant a public license.

Review the diff and run npm run verify before merging. For lockfile changes review registry URLs, integrity, hooks, transitive licenses and bundled code first. Regenerate with npm run sbom, review both inventory diffs and rerun verification. Keep credentials and private reports out of the repository. Never publish as part of a pull request.
