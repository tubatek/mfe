import { channel, type Events } from './events.js'
export type { Events } from './events.js'

export type Dispose = () => void
export type Phase = 'idle' | 'loading' | 'active' | 'missing' | 'error' | 'stopped'
export interface Session {
  tenant: string
  locale: string
}
export interface Context<E extends object = {}> {
  root: HTMLElement
  url: URL
  signal: AbortSignal
  session: Readonly<Session>
  events: Events<E>
  state: Map<string, unknown>
  onDispose: (release: Dispose) => void
  fail: () => void
}
export interface Application<E extends object = {}> {
  activate(ctx: Context<E>): void | Dispose | Promise<void | Dispose>
}
export interface Registration<E extends object = {}> {
  id: string
  path: string
  load(signal: AbortSignal): Promise<Application<E>>
}
export interface Transition {
  app: string
  step: 'load' | 'activate' | 'active' | 'dispose' | 'error' | 'missing'
  duration: number
}
interface Options<E extends object> {
  session?: Session
  observe?: (event: Transition) => void
  bind?: (events: Events<E>, session: Readonly<Session>, signal: AbortSignal) => void
}

const matches = (prefix: string, path: string) =>
  path === prefix || path.startsWith(prefix + '/')

function scope(app: string) {
  const controller = new AbortController()
  const releases: Dispose[] = []
  function release(fn: Dispose) {
    try { fn() } catch { console.warn('TubaTek MFE cleanup failed') }
  }
  return {
    app,
    signal: controller.signal,
    onDispose(fn: Dispose) {
      if (controller.signal.aborted) release(fn)
      else releases.push(fn)
    },
    close() {
      controller.abort()
      while (releases.length) release(releases.pop()!)
    }
  }
}

function sessionFor<E extends object>({tenant, locale}: Session) {
  if (!tenant.trim() || !locale.trim()) throw new Error('Invalid session')
  const appState = new Map<string, Map<string, unknown>>()
  const bus = channel<E>()
  const controller = new AbortController()
  return {
    info: Object.freeze({tenant, locale}),
    bus, signal: controller.signal,
    state(id: string) {
      const values = appState.get(id) ?? new Map<string, unknown>()
      appState.set(id, values)
      return values
    },
    clear() {
      controller.abort()
      for (const values of appState.values()) values.clear()
      appState.clear()
    }
  }
}

export function createWorkspace<E extends object = {}>(
  outlet: HTMLElement, entries: readonly Registration<E>[], options: Options<E> = {}
) {
  const apps: Registration<E>[] = []
  for (const app of entries) {
    if (!/^[a-z][a-z0-9-]*$/.test(app.id) ||
        !/^([/][a-z0-9-]+)+$/.test(app.path) || typeof app.load !== 'function')
      throw new TypeError('Invalid registration')
    if (apps.some(a => a.id === app.id || matches(a.path, app.path) || matches(app.path, a.path)))
      throw new Error('Duplicate ID or ambiguous route')
    apps.push({ ...app })
  }
  let session = sessionFor<E>(options.session ?? {tenant:'local', locale:'en'})
  let current: ReturnType<typeof scope> | undefined
  let phase: Phase = 'idle'
  function bind() {
    options.bind?.(session.bus.view(session.signal), session.info, session.signal)
  }
  function trace(app: string, step: Transition['step'], since: number) {
    try { options.observe?.({ app, step, duration: performance.now() - since }) }
    catch { console.warn('TubaTek MFE observer failed') }
  }
  function status(next: Phase, message?: string) {
    phase = next
    outlet.dataset.phase = phase
    if (message !== undefined) outlet.textContent = message
  }
  function dispose(run?: ReturnType<typeof scope>) {
    if (!run || run.signal.aborted) return
    const since = performance.now()
    run.close()
    if (run.app) trace(run.app, 'dispose', since)
  }

  async function render(retried = false) {
    const url = new URL(location.href)
    const app = apps.find(a => matches(a.path, url.pathname))
    const previous = current
    const run = scope(app?.id ?? '')
    current = run
    dispose(previous)
    if (run.signal.aborted) return
    const since = performance.now()
    if (!app) {
      status('missing', 'Page not found')
      trace('', 'missing', since)
      return
    }
    status('loading', 'Loading…')
    trace(app.id, 'load', since)
    const root = document.createElement('section')
    root.dataset.app = app.id
    function fail() {
      if (run.signal.aborted) return
      run.close()
      if (current !== run) return
      status('error', 'App unavailable. ')
      trace(run.app, 'error', since)
      if (!retried) {
        const retry = document.createElement('button')
        retry.textContent = 'Retry'
        retry.onclick = () => { if (current === run) void render(true) }
        outlet.append(retry)
      }
    }
    try {
      const module = await app.load(run.signal)
      if (run.signal.aborted) return
      trace(app.id, 'activate', since)
      if (run.signal.aborted) return
      const disposeApp = await module.activate({
        root, url, signal: run.signal, onDispose: run.onDispose,
        session: session.info, state: session.state(app.id),
        events: session.bus.view(run.signal), fail: () => queueMicrotask(fail)
      })
      if (disposeApp) run.onDispose(disposeApp)
      if (run.signal.aborted) return
      outlet.replaceChildren(root)
      status('active')
      trace(app.id, 'active', since)
    } catch { fail() }
  }
  const onPop = () => { void render() }
  function requireActive() {
    if (phase === 'idle' || phase === 'stopped') throw new Error('Inactive workspace')
  }
  return {
    get phase() { return phase },
    get session() { return session.info },
    get listeners() { return session.bus.count() },
    start() {
      if (phase !== 'idle') throw new Error('Workspace already started or stopped')
      bind()
      window.addEventListener('popstate', onPop)
      return render()
    },
    open(path: string) {
      requireActive()
      const url = new URL(path, location.href)
      if (!path.startsWith('/') || url.origin !== location.origin || url.username || url.password)
        throw new Error('Only local paths allowed')
      if (url.href !== location.href) history.pushState(null, '', url)
      return render()
    },
    switchSession(next: Session) {
      requireActive()
      const fresh = sessionFor<E>(next)
      const active = current
      current = undefined
      outlet.replaceChildren()
      session.clear()
      dispose(active)
      session = fresh
      bind()
      return render()
    },
    stop() {
      window.removeEventListener('popstate', onPop)
      const previous = current
      current = undefined
      status('stopped', '')
      session.clear()
      dispose(previous)
    }
  }
}
