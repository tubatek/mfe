import { createElement, useLayoutEffect, useState } from 'react'
import { reactApp } from '../packages/react/index.js'
import { createWorkspace } from '../packages/runtime/index.js'

const target = new EventTarget()
const mounts = []
const released = []
const hits = []
const applied = []

const application = reactApp(function Counter({ context }) {
  const [count, setCount] = useState(0)
  const { tenant, locale } = context.session

  useLayoutEffect(() => {
    const id = tenant + '-' + (mounts.length + 1)
    const listener = () => hits.push(id)
    target.addEventListener('pulse', listener)

    let finish
    const result = new Promise(resolve => { finish = resolve })
    const completion = result.then(value => {
      // Probe the captured host context independently of the consumer's abort check.
      let access = 'allowed'
      try {
        context.resources.listen(target, 'probe', () => {})()
      } catch (error) {
        access = error.name
      }
      if (!context.signal.aborted) applied.push(value)
      return access
    })
    mounts.push({ context, finish, completion })

    return () => {
      target.removeEventListener('pulse', listener)
      released.push(id)
    }
  }, [context, tenant])

  return createElement('button', { onClick: () => setCount(value => value + 1) },
    tenant + ' ' + locale + ' ' + count)
})

function makeWorkspace(id, tenant) {
  const outlet = document.getElementById(id)
  const workspace = createWorkspace(outlet, [
    { id: 'counter', path: '/react-lifecycle', load: async () => application }
  ], { session: { tenant, locale: 'en' } })
  return { outlet, workspace }
}

const primary = makeWorkspace('primary', 'alpha')
const sibling = makeWorkspace('sibling', 'sibling')
await primary.workspace.start()
await sibling.workspace.start()

function pulse() {
  target.dispatchEvent(new Event('pulse'))
  return hits.splice(0)
}

Object.assign(window, { primary, sibling, mounts, released, applied, pulse })
