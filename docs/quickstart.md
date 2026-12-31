# Public Preview · 15-minute trial

Use Git, Node.js 24 and npm 11. Tested on Windows and Ubuntu with Node 24 and npm 11.18. Start the timer before cloning. No cloud account, keys or database required.

```sh
git clone https://github.com/tubatek/mfe.git
cd mfe
npm ci --ignore-scripts
npm start
```

Wait for `TubaTek Lab http://127.0.0.1:4173`. Opening the URL during the build can produce a connection refusal. Open [Contacts](http://127.0.0.1:4173/contacts). Expect Verified release 1.0.0 on a fresh checkout. This label identifies the fixture release. Check package.json for the runtime version. Filter by Linh, switch to Projects, complete one task and return. Confirm the filter survived. Simulate a load failure and retry. Expect Projects to recover with one completed task. Stop the server with Ctrl+C. Record the time and any blocked step. Use only the built-in fixtures.

## Troubleshooting

- 404 on clone. Check the repository URL and network connection. Never paste a token into a URL.
- Port 4173 busy. Stop your previous Lab or run `$env:PORT='4176'` in PowerShell before `npm start` and use port 4176 in the URL. Tests use a separate override, `TUBATEK_TEST_PORT`.
- Missing esbuild binary. Run npm ci --ignore-scripts --include=optional on the target platform.
- Separate checks. Install Gitleaks 8.28 and run npx playwright install chromium firefox webkit then npm run verify in the full checkout. Requires npm registry access for audit. Browser downloads and verification are outside the timed trial.

## Codex first-run trials

Two independent Codex AI agents used separate clean checkouts of [9dd486b](https://github.com/tubatek/mfe/commit/9dd486b1193e6f13628617526a1fd6c9caf277d7) on Windows 11 with Node 24.11.1 and npm 11.18.0. Times include shutdown.

| Trial | Performed by | Port | Elapsed | Browser observations |
| --- | --- | --- | --- | --- |
| A | Codex AI, completed | 4173 | 2m 23s | Linh filter retained, task count 0 → 1, Retry restored Projects with 1 |
| B | Codex AI, completed | 4176 | 2m 18s | Linh filter retained, task count 0 → 1, Retry restored Projects with 1 |

Both agents reached the server too early on the first attempt and recovered after startup. These runs establish technical reproducibility. They cannot measure how a first-time human reader understands the instructions.

## Independent developer feedback

TT-15D remains open for two human trials. Privately record commit, environment, elapsed time, assistance, filter, task, recovery and any blocker for each developer. Omit personal information. Success requires every step unassisted within 15 minutes.
