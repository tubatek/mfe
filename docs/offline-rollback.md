# Rehearse an offline npm upgrade and rollback

From a source checkout, use Node 22 or later and a recent npm CLI that supports
`npm audit signatures --json --include-attestations`. Install the test tools and
prepare evidence while connected. Choose a new artifact directory outside the
checkout and keep it in trusted storage.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm exec -- playwright install chromium
npm exec --offline -c "node scripts/offline-rollback.mjs prepare ../mfe-offline-artifacts"
```

Preparation uses npm's [provenance verifier](https://docs.npmjs.com/viewing-package-provenance/)
on exact registry installs with lifecycle scripts disabled. The drill checks the
verified signer and source workflow, release commit, reviewed SHA-256 and the
SHA-512 shared by the lockfile, attestation and downloaded archive. Use only
artifacts and audit reports from a trusted preparation run. The offline step
checks the saved evidence and hashes again. It relies on the successful
connected verification for the signature and transparency log checks.

Disconnect from the network and run from the same source checkout:

```sh
npm exec --offline -c "node scripts/offline-rollback.mjs run ../mfe-offline-artifacts"
```

One disposable npm consumer installs 1.2.0, upgrades to 1.2.1, then reinstalls
1.2.0 with the same pinned Vue dependency graph. Each stage uses a fresh offline
Chromium context and the three public package entry points. The probe checks the
shared Vue runtime, route updates, session changes, and DOM, listener and plugin
cleanup. It also distinguishes the patch fix. After a synchronous stop from the
shell bind callback, 1.2.0 mounts the app and attaches two navigation listeners.
Version 1.2.1 stays stopped with an empty outlet and no navigation listeners.
The fixture performs a final stop to clean up the 1.2.0 workspace.

For an application rollback, restore the reviewed dependency manifest and
lockfile together, then reinstall with the prepared cache and restart or rebuild
the application as required by its deployment. Run your own smoke checks with
the restored lockfile. This drill exercises package and browser behavior with
synthetic data.
