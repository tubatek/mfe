import { test, expect } from '@playwright/test'

test.beforeEach(async ({page}) => {
  await page.route('**/shared-service-probe', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><main></main>'
  }))
  await page.goto('/shared-service-probe')
})

test('stop releases a shared slot bridge and ends the current notification', async ({page}) => {
  const result = await page.evaluate(async () => {
    const { createWorkspace } = await import('/packages/runtime/index.js')
    const slot = {name:'probe.count', version:1, validate:Number.isInteger}
    const listeners = new Set()
    const seen = []
    let releases = 0
    let forwarded = 0
    const publish = value => {
      for (const listener of listeners) listener(value)
    }
    const workspace = createWorkspace(document.querySelector('main'), [{
      id:'probe', path:'/shared-service-probe', async load() {
        return {activate({shared}) {
          shared.subscribe(slot, value => {
            seen.push(['first', value])
            if (value === 2) workspace.stop()
          })
          shared.subscribe(slot, value => seen.push(['second', value]))
        }}
      }
    }], {
      contracts:{slots:[slot]},
      bind(_events, _session, signal, {shared}) {
        const listener = value => {
          forwarded++
          shared.set(slot, value)
        }
        listeners.add(listener)
        signal.addEventListener('abort', () => {
          releases++
          listeners.delete(listener)
        }, {once:true})
      }
    })

    await workspace.start()
    const beforeStop = listeners.size
    publish(1)
    publish(2)
    const afterStop = listeners.size
    publish(3)
    workspace.stop()
    return {beforeStop, afterStop, phase:workspace.phase, releases, forwarded, seen}
  })

  expect(result).toEqual({
    beforeStop:1, afterStop:0, phase:'stopped', releases:1, forwarded:2,
    seen:[['first', 1], ['second', 1], ['first', 2]]
  })
})

test('an external callback queued before a session switch cannot update the replacement slot', async ({page}) => {
  const result = await page.evaluate(async () => {
    const { createWorkspace } = await import('/packages/runtime/index.js')
    const slot = {name:'probe.count', version:1, validate:Number.isInteger}
    const source = new EventTarget()
    const pending = []
    const attempts = []
    const notices = []
    let current
    const publish = value => source.dispatchEvent(new CustomEvent('value', {detail:value}))
    const workspace = createWorkspace(document.querySelector('main'), [{
      id:'probe', path:'/shared-service-probe', async load() {
        return {activate({session, shared}) {
          current = shared
          shared.subscribe(slot, value => notices.push([session.tenant, value]))
        }}
      }
    }], {
      session:{tenant:'sample-a', locale:'en'},
      contracts:{slots:[slot]},
      bind(_events, session, signal, {shared}) {
        source.addEventListener('value', ({detail}) => {
          pending.push(() => {
            attempts.push([session.tenant, detail])
            shared.set(slot, detail)
          })
        }, {signal})
      }
    })

    await workspace.start()
    publish(1)
    pending.shift()()
    publish(2)
    const deliverLate = pending.shift()

    await workspace.switchSession({tenant:'sample-b', locale:'en'})
    const initiallyEmpty = current.get(slot) === undefined
    publish(3)
    pending.shift()()
    const beforeLate = current.get(slot)
    let lateError
    try { deliverLate() } catch (error) { lateError = error.name }
    const afterLate = current.get(slot)
    const noticesAfterLate = notices.slice()

    publish(4)
    pending.shift()()
    const afterFresh = current.get(slot)
    workspace.stop()
    return {initiallyEmpty, beforeLate, lateError, afterLate, afterFresh, noticesAfterLate, notices, attempts}
  })

  expect(result).toEqual({
    initiallyEmpty:true, beforeLate:3, lateError:'AbortError', afterLate:3, afterFresh:4,
    noticesAfterLate:[['sample-a', 1], ['sample-b', 3]],
    notices:[['sample-a', 1], ['sample-b', 3], ['sample-b', 4]],
    attempts:[['sample-a', 1], ['sample-b', 3], ['sample-a', 2], ['sample-b', 4]]
  })
})
