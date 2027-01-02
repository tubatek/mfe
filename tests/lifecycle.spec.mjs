import { test, expect } from '@playwright/test'

test('the shell remounts, recovers and removes each activation listener', async ({page}) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    // The native listener key includes the callback and its capture mode.
    const active = [new Set(), new Set()]
    const capture = options => Number(typeof options === 'boolean' ? options : !!options?.capture)
    const add = window.addEventListener
    const remove = window.removeEventListener
    window.addEventListener = function(type, listener, options) {
      add.call(this, type, listener, options)
      if (type === 'lifecycle-pulse') active[capture(options)].add(listener)
    }
    window.removeEventListener = function(type, listener, options) {
      remove.call(this, type, listener, options)
      if (type === 'lifecycle-pulse') active[capture(options)].delete(listener)
    }
    window.activePulseListeners = () => active[0].size + active[1].size
  })
  await page.goto('/lifecycle')
  const outlet = page.getByRole('main')
  const status = page.getByRole('status')
  const click = name => page.getByRole('button', {name, exact:true}).click()
  const listenerCount = () => page.evaluate(() => window.activePulseListeners())

  await expect(outlet).toHaveText('sample-a / en · Mount 1 · DOM 0 · Bus 0')
  const first = await outlet.locator('[data-app]').elementHandle()
  await click('Send pulse')
  await expect(outlet).toHaveText('sample-a / en · Mount 1 · DOM 1 · Bus 1')
  for (let mount = 2; mount <= 4; mount++) {
    await click('Remount module')
    await expect(outlet).toHaveText(`sample-a / en · Mount ${mount} · DOM 0 · Bus 0`)
    await expect(status).toHaveText('active · Bus subscribers 1')
    expect(await listenerCount()).toBe(1)
  }
  expect(await first.evaluate(root => root.isConnected)).toBe(false)

  await click('Change session')
  await expect(outlet).toHaveText('sample-b / fr · Mount 1 · DOM 0 · Bus 0')
  expect(await listenerCount()).toBe(1)
  await click('Open failing module')
  await expect(outlet).toContainText('App unavailable.')
  await expect(status).toHaveText('error · Bus subscribers 0')
  expect(await listenerCount()).toBe(0)
  await expect(page.getByRole('heading', {name:'Workspace lifecycle'})).toBeVisible()

  await click('Retry')
  await expect(outlet).toHaveText('sample-b / fr · Mount 2 · DOM 0 · Bus 0')
  expect(await listenerCount()).toBe(1)
  await click('Send pulse')
  await expect(outlet).toHaveText('sample-b / fr · Mount 2 · DOM 1 · Bus 1')
  await click('Open counter')
  await expect(outlet).toHaveText('sample-b / fr · Mount 2 · DOM 0 · Bus 0')
  expect(await listenerCount()).toBe(1)

  await click('Stop workspace')
  await expect(outlet).toBeEmpty()
  await expect(status).toHaveText('stopped · Bus subscribers 0')
  expect(await listenerCount()).toBe(0)
  expect(errors).toEqual([])
})

async function openProbe(page) {
  await page.route('**/lifecycle-probe', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><header>Shell</header><main></main>'
  }))
  await page.goto('/lifecycle-probe')
}

test('stop during DOM connection discards the committing activation', async ({page}) => {
  await openProbe(page)
  const result = await page.evaluate(async () => {
    const { createWorkspace } = await import('/packages/runtime/index.js')
    const outlet = document.querySelector('main')
    const steps = []
    let disposals = 0
    const workspace = createWorkspace(outlet, [{
      id:'probe', path:'/lifecycle-probe', async load() {
        return {
          activate(ctx) {
            ctx.root.append(document.createElement('stop-on-connection'))
            return () => { disposals++ }
          },
          update() {}
        }
      }
    }], {observe(event) { steps.push(event.step) }})
    customElements.define('stop-on-connection', class extends HTMLElement {
      connectedCallback() { workspace.stop() }
    })
    await workspace.start()
    return {phase: workspace.phase, children: outlet.childElementCount, disposals, steps}
  })
  expect(result).toEqual({phase:'stopped', children:0, disposals:1, steps:['load','activate','dispose']})
})

test('stop from an outgoing disposer ends the session switch', async ({page}) => {
  await openProbe(page)
  const result = await page.evaluate(async () => {
    const { createWorkspace } = await import('/packages/runtime/index.js')
    const outlet = document.querySelector('main')
    const binds = []
    const mounts = []
    let disposals = 0
    const workspace = createWorkspace(outlet, [{
      id:'probe', path:'/lifecycle-probe', async load() {
        return {activate(ctx) {
          mounts.push(ctx.session.tenant)
          return () => { disposals++; workspace.stop() }
        }}
      }
    }], {
      session:{tenant:'before',locale:'en'},
      bind(_events, session) { binds.push(session.tenant) }
    })
    await workspace.start()
    await workspace.switchSession({tenant:'after',locale:'fr'})
    return {phase:workspace.phase, children:outlet.childElementCount, disposals, binds, mounts}
  })
  expect(result).toEqual({phase:'stopped', children:0, disposals:1, binds:['before'], mounts:['before']})
})

test('stop from the shell bind callback prevents the next mount', async ({page}) => {
  await openProbe(page)
  const result = await page.evaluate(async () => {
    const { createWorkspace } = await import('/packages/runtime/index.js')
    async function run(stopOnTenant) {
      const outlet = document.querySelector('main')
      const mounts = []
      const workspace = createWorkspace(outlet, [{
        id:'probe', path:'/lifecycle-probe', async load() {
          return {activate(ctx) { mounts.push(ctx.session.tenant) }}
        }
      }], {
        session:{tenant:'before',locale:'en'},
        bind(_events, session) {
          if (session.tenant === stopOnTenant) workspace.stop()
        }
      })
      await workspace.start()
      if (stopOnTenant === 'after') await workspace.switchSession({tenant:'after',locale:'fr'})
      const snapshot = {phase:workspace.phase, children:outlet.childElementCount, mounts:[...mounts]}
      workspace.stop()
      return snapshot
    }
    return [await run('after'), await run('before')]
  })
  expect(result).toEqual([
    {phase:'stopped', children:0, mounts:['before']},
    {phase:'stopped', children:0, mounts:[]}
  ])
})
