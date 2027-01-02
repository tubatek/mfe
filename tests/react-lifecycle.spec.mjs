import { test, expect } from '@playwright/test'
import { build } from 'esbuild'

test('React session remount releases the old root and preserves a sibling workspace', async ({ page }) => {
  const bundle = await build({
    entryPoints: ['tests/react-lifecycle-fixture.mjs'],
    bundle: true,
    define: { 'process.env.NODE_ENV': '"development"' },
    format: 'esm',
    target: 'es2022',
    write: false
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/react-lifecycle', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><main id="primary"></main><main id="sibling"></main>' +
      '<script type="module" src="/react-lifecycle-fixture.js"></script>'
  }))
  await page.route('**/react-lifecycle-fixture.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: Buffer.from(bundle.outputFiles[0].contents)
  }))
  await page.goto('/react-lifecycle')
  const primaryButton = page.locator('#primary button')
  const siblingButton = page.locator('#sibling button')
  await primaryButton.click()
  await siblingButton.click()
  await expect(primaryButton).toHaveText('alpha en 1')
  await expect(siblingButton).toHaveText('sibling en 1')

  const result = await page.evaluate(async () => {
    const { primary, sibling, mounts, released, applied, pulse } = window
    const original = primary.outlet.querySelector('button')
    const siblingButton = sibling.outlet.querySelector('button')
    const [old, retained] = mounts
    const initialHits = pulse()

    await primary.workspace.switchSession({ tenant: 'beta', locale: 'fr' })
    const intermediate = primary.outlet.querySelector('button')
    const changed = intermediate.textContent
    const changedHits = pulse()
    await primary.workspace.switchSession({ tenant: 'alpha', locale: 'en' })
    const current = primary.outlet.querySelector('button')
    const [, , replaced, live] = mounts

    live.finish('current result')
    const liveAccess = await live.completion
    old.context.fail()
    replaced.context.fail()
    old.finish('first stale result')
    replaced.finish('second stale result')
    const staleAccess = await Promise.all([old.completion, replaced.completion])

    const active = {
      primary: primary.workspace.phase,
      sibling: sibling.workspace.phase,
      current: primary.outlet.textContent,
      freshRoot: current !== original && current !== intermediate &&
        !original.isConnected && !intermediate.isConnected &&
        current === primary.outlet.querySelector('button'),
      freshContext: new Set(mounts.map(mount => mount.context)).size === 4,
      signals: [old, replaced, live, retained].map(mount => mount.context.signal.aborted),
      siblingPreserved: sibling.outlet.querySelector('button') === siblingButton,
      siblingText: sibling.outlet.textContent,
      hits: pulse()
    }
    primary.workspace.stop()
    const afterPrimaryStop = {
      remaining: primary.outlet.childElementCount,
      siblingPreserved: sibling.outlet.querySelector('button') === siblingButton,
      hits: pulse()
    }
    sibling.workspace.stop()
    return {
      initialHits, changed, changedHits, liveAccess, staleAccess, applied, active,
      afterPrimaryStop, released, finalHits: pulse(),
      finalRoots: [primary.outlet.childElementCount, sibling.outlet.childElementCount]
    }
  })

  expect(result).toEqual({
    initialHits: ['alpha-1', 'sibling-2'],
    changed: 'beta fr 0',
    changedHits: ['sibling-2', 'beta-3'],
    liveAccess: 'allowed',
    staleAccess: ['AbortError', 'AbortError'],
    applied: ['current result'],
    active: {
      primary: 'active',
      sibling: 'active',
      current: 'alpha en 0',
      freshRoot: true,
      freshContext: true,
      signals: [true, true, false, false],
      siblingPreserved: true,
      siblingText: 'sibling en 1',
      hits: ['sibling-2', 'alpha-4']
    },
    afterPrimaryStop: { remaining: 0, siblingPreserved: true, hits: ['sibling-2'] },
    released: ['alpha-1', 'beta-3', 'alpha-4', 'sibling-2'],
    finalHits: [],
    finalRoots: [0, 0]
  })
  expect(errors).toEqual([])
})
