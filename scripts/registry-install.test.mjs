import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const workflow = readFileSync(new URL('../.github/workflows/npm-publish.yml', import.meta.url), 'utf8')
  .replaceAll('\r\n', '\n')
const install = workflow.match(/      - name: Install anonymously[^\n]*\n        run: \|\n([\s\S]*?\n          BASH)\n/)[1]
  .replace(/^ {10}/gm, '')

function runInstall(t, scenario, { expectTimeout = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'registry-install-'))
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))
  const result = spawnSync('bash', ['-e', '-s'], {
    cwd: directory,
    env: { ...process.env, LC_ALL: 'C', VERSION: '1.2.3', SCENARIO: scenario },
    encoding: 'utf8',
    timeout: 15_000,
    input: `
npm() {
  if [[ "$*" != "install --json --ignore-scripts --no-audit --no-fund --prefer-online --fetch-retries=0 --cache $PWD/.npm-cache @tubatek/mfe@1.2.3" ]]; then
    echo 'Unexpected npm command' >&2
    return 99
  fi
  echo install >> attempts
  npm_calls=$((npm_calls + 1))
  case "$SCENARIO" in
    late)
      if [[ "$npm_calls" == 3 ]]; then
        echo '{}'
        return 0
      fi
      ;;
    integrity)
      echo '{"error":{"code":"EINTEGRITY","detail":"E404 is unrelated"}}'
      return 17
      ;;
    other)
      echo '{"error":{"code":"E403"}}'
      return 19
      ;;
    malformed)
      echo 'E404'
      return 23
      ;;
    hung)
      while true; do :; done
      ;;
  esac
  echo '{"error":{"code":"E404"}}'
  return 1
}
sleep() {
  [[ "$1" == 10 ]]
  echo wait >> attempts
  if [[ "$SCENARIO" == missing && "$npm_calls" == 2 ]]; then
    while true; do :; done
  fi
}
timeout() {
  [[ "$1 $2 $3" == '--verbose --kill-after=5s 8m' ]]
  shift 3
  command timeout --verbose --kill-after=1s 2s "$@"
}
export -f npm sleep
${install}
`,
  })
  assert.ifError(result.error)
  if (expectTimeout) {
    // GNU timeout returns 137 if the kill-after grace period expires.
    assert.ok([124, 137].includes(result.status), `Unexpected exit status: ${result.status}`)
    assert.match(result.stderr, /sending signal TERM/)
  }
  const attempts = readFileSync(join(directory, 'consumer', 'attempts'), 'utf8').trim().split(/\r?\n/)
  return { status: result.status, attempts }
}

test('retries E404 until the exact version installs', (t) => {
  assert.deepEqual(runInstall(t, 'late'), {
    status: 0,
    attempts: ['install', 'wait', 'install', 'wait', 'install'],
  })
})

for (const [scenario, status] of [['integrity', 17], ['other', 19], ['malformed', 23]]) {
  test(`stops on ${scenario} failure`, (t) => {
    assert.deepEqual(runInstall(t, scenario), { status, attempts: ['install'] })
  })
}

test('times out when E404 persists', (t) => {
  const { attempts } = runInstall(t, 'missing', { expectTimeout: true })
  assert.deepEqual(attempts, ['install', 'wait', 'install', 'wait'])
})

test('times out when a single install hangs', (t) => {
  const { attempts } = runInstall(t, 'hung', { expectTimeout: true })
  assert.deepEqual(attempts, ['install'])
})
