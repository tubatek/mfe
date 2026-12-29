export type Dispose = () => void
export interface Context {
  root: HTMLElement
  url: URL
  signal: AbortSignal
  onDispose: (release: Dispose) => void
}
export interface Application {
  activate(ctx: Context): void | Dispose | Promise<void | Dispose>
}
export interface Registration {
  id: string
  path: string
  load(signal: AbortSignal): Promise<Application>
}
export type Phase = 'idle' | 'loading' | 'active' | 'missing' | 'error' | 'stopped'

const matches = (prefix: string, path: string) =>
  path === prefix || path.startsWith(prefix + '/')

function scope() {
  const controller = new AbortController()
  const releases: Dispose[] = []
  function release(fn: Dispose) {
    try { fn() } catch { console.warn('TubaTek MFE cleanup failed') }
  }
  return {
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

export function createWorkspace(outlet: HTMLElement, entries: readonly Registration[]) {
  const apps: Registration[] = []
  for (const app of entries) {
    if (!/^[a-z][a-z0-9-]*$/.test(app.id) ||
        !/^([/][a-z0-9-]+)+$/.test(app.path) || typeof app.load !== 'function')
      throw new TypeError('Invalid registration')
    if (apps.some(a => a.id === app.id || matches(a.path, app.path) || matches(app.path, a.path)))
      throw new Error('Duplicate ID or ambiguous route')
    apps.push({ ...app })
  }
  let current: ReturnType<typeof scope> | undefined
  let phase: Phase = 'idle'
  function status(next: Phase, message?: string) {
    phase = next
    outlet.dataset.phase = phase
    if (message !== undefined) outlet.textContent = message
  }

  async function render(retried = false) {
    const previous = current
    const run = scope()
    current = run
    previous?.close()
    if (run.signal.aborted) return
    const url = new URL(location.href)
    const app = apps.find(a => matches(a.path, url.pathname))
    if (!app) {
      status('missing', 'Page not found')
      return
    }
    status('loading', 'Loading…')
    const root = document.createElement('section')
    root.dataset.app = app.id
    try {
      const module = await app.load(run.signal)
      if (run.signal.aborted) return
      const dispose = await module.activate({ root, url, signal: run.signal, onDispose: run.onDispose })
      if (dispose) run.onDispose(dispose)
      if (run.signal.aborted) return
      outlet.replaceChildren(root)
      status('active')
    } catch {
      if (run.signal.aborted) return
      run.close()
      if (current !== run) return
      status('error', 'App unavailable. ')
      if (!retried) {
        const retry = document.createElement('button')
        retry.textContent = 'Retry'
        retry.onclick = () => { if (current === run) void render(true) }
        outlet.append(retry)
      }
    }
  }
  const onPop = () => { void render() }
  return {
    get phase() { return phase },
    start() {
      if (phase !== 'idle') throw new Error('Workspace already started or stopped')
      window.addEventListener('popstate', onPop)
      return render()
    },
    open(path: string) {
      if (phase === 'idle' || phase === 'stopped') throw new Error('Inactive workspace')
      const url = new URL(path, location.href)
      if (!path.startsWith('/') || url.origin !== location.origin || url.username || url.password)
        throw new Error('Only local paths allowed')
      history.pushState(null, '', url)
      return render()
    },
    stop() {
      window.removeEventListener('popstate', onPop)
      const previous = current
      current = undefined
      status('stopped', '')
      previous?.close()
    }
  }
}
