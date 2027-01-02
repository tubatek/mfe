import { test, expect } from '@playwright/test'

test('custom elements reconnect within a session and isolate sibling workspaces', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/element-lifecycle', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><main id="primary"></main><main id="sibling"></main>'
  }))
  await page.goto('/element-lifecycle')

  const result = await page.evaluate(async () => {
    const { createWorkspace } = await import('/packages/runtime/index.js')
    const { elementApp } = await import('/packages/elements/index.js')
    const target = new EventTarget()
    const mounts = []
    const connections = []
    const releases = []
    const hits = []
    const label = context => `${context.session.tenant} ${context.session.locale}`
    const tag = 'sample-counter'

    class Counter extends HTMLElement {
      count = 0

      onPulse = () => {
        hits.push(label(this.context))
        this.count++
        this.render()
      }

      render() {
        this.textContent = `${label(this.context)} ${this.count}`
      }

      connectedCallback() {
        connections.push(`connect ${label(this.context)}`)
        // Each connection owns a distinct subscription, so a leak causes duplicate hits.
        this.listener = () => this.onPulse()
        target.addEventListener('pulse', this.listener)
        this.render()
      }

      disconnectedCallback() {
        connections.push(`disconnect ${label(this.context)}`)
        target.removeEventListener('pulse', this.listener)
      }
    }

    customElements.define(tag, Counter)
    const app = elementApp(tag, (element, context) => {
      element.context = context
      mounts.push({ element, context })
      return () => releases.push(label(context))
    })

    function make(id, tenant) {
      const outlet = document.getElementById(id)
      const workspace = createWorkspace(outlet, [{
        id: 'counter', path: '/element-lifecycle', load: async () => app
      }], { session: { tenant, locale: 'en' } })
      return { outlet, workspace }
    }

    function pulse() {
      hits.length = 0
      target.dispatchEvent(new Event('pulse'))
      return [...hits].sort()
    }

    const primary = make('primary', 'alpha')
    const sibling = make('sibling', 'sibling')
    await primary.workspace.start()
    await sibling.workspace.start()
    const [first, retained] = mounts
    const parent = first.element.parentNode
    const initialHits = pulse()

    first.element.remove()
    const detached = {
      hits: pulse(),
      disconnected: !first.element.isConnected,
      active: primary.workspace.phase,
      aborted: first.context.signal.aborted,
      releases: [...releases]
    }

    parent.append(first.element)
    const reconnected = {
      sameMount: mounts.length === 2 && primary.outlet.querySelector(tag) === first.element &&
        first.element.context === first.context,
      beforePulse: first.element.textContent,
      hits: pulse(),
      afterPulse: first.element.textContent
    }

    await primary.workspace.switchSession({ tenant: 'beta', locale: 'fr' })
    const current = mounts[2]
    const changed = {
      fresh: current.element !== first.element && current.context !== first.context &&
        primary.outlet.querySelector(tag) === current.element,
      oldDisconnected: !first.element.isConnected,
      signals: [first, current, retained].map(mount => mount.context.signal.aborted),
      current: current.element.textContent,
      siblingPreserved: sibling.outlet.querySelector(tag) === retained.element,
      siblingText: retained.element.textContent,
      releases: [...releases],
      hits: pulse()
    }

    primary.workspace.stop()
    const afterPrimaryStop = pulse()
    sibling.workspace.stop()
    return { initialHits, detached, reconnected, changed, afterPrimaryStop, connections, releases,
      finalHits: pulse(), remaining: [primary.outlet.childElementCount, sibling.outlet.childElementCount],
      definitionPreserved: customElements.get(tag) === Counter }
  })

  expect(result).toEqual({
    initialHits: ['alpha en', 'sibling en'],
    detached: {
      hits: ['sibling en'], disconnected: true, active: 'active', aborted: false, releases: []
    },
    reconnected: {
      sameMount: true, beforePulse: 'alpha en 1', hits: ['alpha en', 'sibling en'], afterPulse: 'alpha en 2'
    },
    changed: {
      fresh: true, oldDisconnected: true, signals: [true, false, false], current: 'beta fr 0',
      siblingPreserved: true, siblingText: 'sibling en 3', releases: ['alpha en'], hits: ['beta fr', 'sibling en']
    },
    afterPrimaryStop: ['sibling en'],
    connections: [
      'connect alpha en', 'connect sibling en', 'disconnect alpha en', 'connect alpha en',
      'disconnect alpha en', 'connect beta fr', 'disconnect beta fr', 'disconnect sibling en'
    ],
    releases: ['alpha en', 'beta fr', 'sibling en'],
    finalHits: [],
    remaining: [0, 0],
    definitionPreserved: true
  })
  expect(errors).toEqual([])
})
