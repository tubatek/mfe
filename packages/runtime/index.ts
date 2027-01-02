export {signedDelivery,verifyRollout,cohortBucket} from './remote.js'
export type {Trust,Rollout,Envelope} from './remote.js'
import {policy,type Capability,type Permissions} from './permissions.js'
export {createSandbox} from './permissions.js'
export type {Capability,Principal,Permissions,SandboxOptions} from './permissions.js'
import { services, type Contracts, type SessionServices } from './services.js'
export type { Slot, Command, Contracts, Invocation, SessionServices } from './services.js'
import { mountScope, type Isolation, type Resources } from './resources.js'
export type { Isolation, Resources } from './resources.js'
import { router, local, type Guard, type Decision, type Route, type RouteMatch } from './router.js'
export type { Guard, Route, RouteMatch, Navigation, Decision } from './router.js'
import { channel, type Events } from './events.js'
export { createDependencies } from './dependencies.js'
export type { Requirement, Provider, Modules, Pin } from './dependencies.js'
export type { Events } from './events.js'

export type Dispose = () => void
export type Phase = 'idle' | 'loading' | 'active' | 'missing' | 'blocked' | 'error' | 'stopped'
export interface Session {
  role?: string
  tenant: string
  locale: string
}
export interface Context<E extends object = {}> extends SessionServices {
  readonly permissions: Permissions
  root: HTMLElement
  resources: Resources
  url: URL
  route: RouteMatch
  signal: AbortSignal
  session: Readonly<Session>
  events: Events<E>
  state: Map<string, unknown>
  onDispose: (release: Dispose) => void
  fail: () => void
}
export interface Application<E extends object = {}> {
  /** Opt into same-app navigation. The second signal expires on the next navigation. */
  update?(ctx: Context<E>, navigation: AbortSignal): void | Promise<void>
  activate(ctx: Context<E>): void | Dispose | Promise<void | Dispose>
}
export interface Registration<E extends object = {}> {
  id: string
  path: string
  aliases?: readonly string[]
  fallback?: boolean
  isolation?: Isolation
  styles?: string
  routes?: readonly Route[]
  load(signal: AbortSignal): Promise<Application<E>>
}
export interface Transition {
  app: string
  step: 'load' | 'activate' | 'active' | 'dispose' | 'error' | 'missing' | 'blocked'
  duration: number
}
export interface Timing {
  app: string
  step: 'guards' | 'dispose' | 'load' | 'activate' | 'commit' | 'second-frame'
  duration: number
}
interface Options<E extends object> {
  capabilities?: readonly Capability[]
  contracts?: Contracts
  guardTimeoutMs?: number
  beforeEach?: Guard
  session?: Session
  measure?: (event: Timing) => void
  observe?: (event: Transition) => void
  bind?: (events: Events<E>, session: Readonly<Session>, signal: AbortSignal, services: SessionServices) => void
}

const matches = (prefix: string, path: string) =>
  path === prefix || path.startsWith(prefix + '/')

// The recorder is private to a workspace. No free-form strings cross the export boundary.
type TraceCode = 'guard.allow'|'guard.redirect'|'guard.deny'|'guard.timeout'|'guard.error'|
  'route.missing'|'navigation.error'|'load'|'activate'|'active'|'dispose'|
  'load.error'|'activate.error'|'runtime.error'|'cleanup.error'|'retry'

function diagnostics(){
  const entries:{span:number,parent:number,index:number,code:TraceCode,ms:number}[]=[]
  let next=0,dropped=0,generation=0
  function span(index:number,parent=0){
    const id=++next, epoch=generation
    const start=performance.now()
    function record(code:TraceCode,since=start){
      if(epoch!==generation)return
      if(entries.length===256){entries.shift();dropped++}
      entries.push({span:id,parent,index,code,ms:Math.max(0,Math.round(performance.now()-since))})
    }
    return {record,child:(position:number):Span=>span(position,id)}
  }
  type Span={record:(code:TraceCode,since?:number)=>void,child:(position:number)=>Span}
  function clear(){entries.length=0;dropped=0}
  function reset(){generation++;next=0;clear()}
  function snapshot(){return {schema:1,dropped,entries:entries.map(entry=>({...entry}))}}
  return {span,reset,api:Object.freeze({clear,snapshot,exportJSON:()=>JSON.stringify(snapshot())})}
}
type TraceSpan=ReturnType<ReturnType<typeof diagnostics>['span']>

// Keep geometry, never the outgoing application's DOM or session data.
function pendingView(container: HTMLElement, signal: AbortSignal, height = 0) {
  const doc = container.ownerDocument
  const placeholder = doc.createElement('div')
  placeholder.dataset.mfePending = ''
  if (height) placeholder.style.height = height + 'px'
  container.replaceChildren(placeholder)
  let motion: Animation | undefined
  const timer = setTimeout(() => {
    if (signal.aborted || placeholder.parentNode !== container) return
    const frame = doc.createElement('div')
    frame.setAttribute('role', 'status')
    frame.setAttribute('aria-label', 'Loading')
    frame.style.position = 'sticky'
    frame.style.top = '0'
    frame.style.display = 'grid'
    frame.style.placeItems = 'center'
    frame.style.height = height ? 'min(100%, 100vh)' : '48px'
    const ring = doc.createElement('span')
    ring.setAttribute('aria-hidden', 'true')
    Object.assign(ring.style, {
      boxSizing: 'border-box', width: '24px', height: '24px',
      maxHeight: '100%', border: '3px solid currentColor', borderRightColor: 'transparent', borderRadius: '50%'
    })
    frame.append(ring)
    placeholder.append(frame)
    if (!doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches)
      motion = ring.animate?.([{transform: 'rotate(0deg)'}, {transform: 'rotate(360deg)'}],
        {duration: 800, iterations: Infinity})
  }, 120)
  function finish() {
    clearTimeout(timer)
    motion?.cancel()
    signal.removeEventListener('abort', finish)
    placeholder.remove()
  }
  signal.addEventListener('abort', finish, {once: true})
  return finish
}

function scope(app: string, span:TraceSpan) {
  const controller = new AbortController()
  const releases: Dispose[] = []
  function release(fn: Dispose) {
    try { fn() } catch { span.record('cleanup.error'); console.warn('TubaTek MFE cleanup failed') }
  }
  return {
    app,
    signal: controller.signal,
    onDispose(fn: Dispose) {
      if (controller.signal.aborted) release(fn)
      else releases.push(fn)
    },
    close() {
      if(controller.signal.aborted)return
      const since=performance.now()
      controller.abort()
      while (releases.length) release(releases.pop()!)
      span.record('dispose',since)
    }
  }
}

function sessionFor<E extends object>({tenant, locale, role}: Session, grants:ReturnType<typeof policy>, contracts?:Contracts) {
  if ((role!==undefined && (typeof role!=='string'||!role.trim())) || !tenant.trim() || !locale.trim()) throw new Error('Invalid session')
  const appState = new Map<string, Map<string, unknown>>()
  const bus = channel<E>(contracts?.events)
  const controller = new AbortController()
  const info=Object.freeze(role===undefined?{tenant,locale}:{tenant,locale,role})
  return {
    info, grants, services:services(info,controller.signal,contracts),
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
  const recorder=diagnostics()
  const apps: Registration<E>[] = []
  const prefixes: string[]=[]
  for (const app of entries) {
    if (!/^[a-z][a-z0-9-]*$/.test(app.id) ||
        (app.aliases!==undefined && !Array.isArray(app.aliases)) ||
        (app.fallback!==undefined && (typeof app.fallback!=='boolean' || (app.fallback && app.path!=='/'))) ||
        typeof app.load !== 'function' ||
        !['light','scoped','shadow'].includes(app.isolation ?? 'light') ||
        (app.styles!==undefined && typeof app.styles!=='string'))
      throw new TypeError('Invalid registration')
    if (apps.some(a => a.id === app.id)) throw new Error('Duplicate ID or ambiguous route')
    const aliases=Array.from(app.aliases??[])
    for (const path of [app.path,...aliases]) {
      if (typeof path!=='string' || (path!=='/' && !/^([/][a-z0-9-]+)+$/.test(path)))
        throw new TypeError('Invalid registration')
      if (prefixes.some(p=>matches(p,path)||matches(path,p)))
        throw new Error('Duplicate ID or ambiguous route')
      prefixes.push(path)
    }
    apps.push({ ...app,aliases })
  }
  const guardTimeout=options.guardTimeoutMs ?? 10000
  if (!Number.isInteger(guardTimeout) || guardTimeout<1 || guardTimeout>2147483647)
    throw RangeError('Invalid guard timeout')
  const routes = router(apps)
  let selected: RouteMatch | undefined
  let pending: AbortController | undefined
  const grants=policy(options.capabilities)
  let session = sessionFor<E>(options.session ?? {tenant:'local', locale:'en'},grants,options.contracts)
  let current: ReturnType<typeof scope> | undefined
  let refresh: ((url:URL, route:RouteMatch, signal:AbortSignal)=>Promise<void>) | undefined
  let phase: Phase = 'idle'
  function bind() {
    options.bind?.(session.bus.view(session.signal), session.info, session.signal, session.services.view(session.signal))
  }
  function trace(app: string, step: Transition['step'], since: number) {
    try { options.observe?.({ app, step, duration: performance.now() - since }) }
    catch { console.warn('TubaTek MFE observer failed') }
  }
  function measure(app:string, step:Timing['step'], since:number) {
    const listener=options.measure
    if(!listener)return
    const duration=performance.now()-since
    queueMicrotask(()=>{
      try { listener({app,step,duration}) }
      catch { console.warn('Timing listener failed') }
    })
  }
  function status(next: Phase, message?: string) {
    phase = next
    outlet.dataset.phase = phase
    if (message !== undefined) outlet.textContent = message
  }
  function dispose(run?: ReturnType<typeof scope>) {
    if (!run || run.signal.aborted) return
    const since = performance.now()
    refresh=undefined
    run.close()
    if (run.app) {
      measure(run.app,'dispose',since)
      trace(run.app, 'dispose', since)
    }
  }

  type Mode = 'push' | 'replace' | 'location' | 'retry'
  async function navigate(url:URL, mode:Mode) {
    const started=performance.now()
    const request=new AbortController()
    const old=pending
    pending=request
    old?.abort()
    const {signal}=request
    const seen=new Set<string>()
    const previousURL=location.href
    const guardSpan=recorder.span(0)
    function deny(reason:'guard.timeout'|'guard.deny'|'guard.error'='guard.deny') {
      if(!signal.aborted)guardSpan.record(reason)
      if (signal.aborted) return
      if (mode==='location' || mode==='retry' || selected?.href!==location.pathname+location.search+location.hash) {
        const old=current
        current=undefined
        selected=undefined
        dispose(old)
        if (signal.aborted) return
        status('blocked','Navigation blocked')
      }
      trace('', 'blocked', performance.now())
    }
    async function waitForGuard(result:Promise<Decision>) {
      let timer:number | undefined
      let cancel:()=>void
      const interrupted=new Promise<false>(resolve=>{
        cancel=()=>resolve(false)
        signal.addEventListener('abort',cancel,{once:true})
        timer=window.setTimeout(()=>{
          deny('guard.timeout')
          request.abort()
        },guardTimeout)
      })
      try { return await Promise.race([result,interrupted]) }
      finally {
        window.clearTimeout(timer)
        signal.removeEventListener('abort',cancel!)
      }
    }
    let target=routes.resolve(url)
    while (target && !signal.aborted) {
      if (seen.has(url.href) || seen.size>=9) return deny()
      seen.add(url.href)
      const guards=options.beforeEach ? [options.beforeEach,...target.guards] : target.guards
      let redirected=false
      for (const guard of guards) {
        try {
          const result=guard({from:selected,to:target.route,signal,session:session.info})
          if (signal.aborted) return
          const decision=typeof result==='object' ? await waitForGuard(result) : result
          if (signal.aborted) return
          if (typeof decision==='string') {
            guardSpan.record('guard.redirect')
            url=local(decision)
            target=routes.resolve(url)
            if (!target) return deny()
            redirected=true
            break
          }
          if (decision!==true) return deny()
          guardSpan.record('guard.allow')
        } catch { return deny('guard.error') }
      }
      if (!redirected) break
    }
    if (signal.aborted || previousURL!==location.href) return
    if (url.href!==location.href) {
      if (mode==='push') history.pushState(null,'',url)
      else history.replaceState(history.state,'',url)
    }
    if(target)measure(target.app.id,'guards',started)
    selected=target?.route
    if (target && phase==='active' && current?.app===target.app.id &&
        !current.signal.aborted && refresh && mode!=='retry')
      return refresh(url,target.route,signal)
    return render(url,target,mode==='retry',started)
  }
  async function render(url: URL, target:ReturnType<typeof routes.resolve>, retried:boolean, started:number) {
    const app = target?.app
    const previous = current
    const span=recorder.span(app?apps.findIndex(a=>a.id===app.id)+1:0)
    const run = scope(app?.id ?? '',span)
    if(retried)span.record('retry')
    refresh=undefined
    const height = previous && (phase === 'active' || phase === 'loading')
      ? (outlet.firstElementChild as HTMLElement | null)?.offsetHeight : 0
    current = run
    dispose(previous)
    if (run.signal.aborted) return
    const since = performance.now()
    if (!app || !target) {
      span.record('route.missing')
      status('missing', 'Page not found')
      trace('', 'missing', since)
      return
    }
    status('loading')
    const finishLoading = pendingView(outlet, run.signal, height)
    span.record('load')
    let failure:TraceCode='load.error'
    trace(app.id, 'load', since)
    const host = document.createElement('section')
    host.dataset.app = app.id
    host.dataset.isolation = app.isolation ?? 'light'
    function fail() {
      if (run.signal.aborted) return
      span.record(failure)
      run.close()
      if (current !== run) return
      status('error', 'App unavailable. ')
      trace(run.app, 'error', since)
      if (!retried) {
        const retry = document.createElement('button')
        retry.textContent = 'Retry'
        retry.onclick = () => { if (current === run) void navigate(new URL(location.href),'retry').catch(()=>fail()) }
        outlet.append(retry)
      }
    }
    try {
      const loading=performance.now()
      const module = await app.load(run.signal)
      measure(app.id,'load',loading)
      if (run.signal.aborted) return
      failure='activate.error'
      span.record('activate')
      trace(app.id, 'activate', since)
      if (run.signal.aborted) return
      const tree=outlet.getRootNode()
      const {root,resources}=mountScope(host,app.isolation ?? 'light',
        tree instanceof ShadowRoot ? tree : document,run.signal,run.onDispose)
      if (app.styles) resources.style(app.styles)
      const context:Context<E> = {
        ...session.services.view(run.signal),
        permissions:grants(session.info,[app.id],run.signal,session.signal),
        root, resources, url, route:target.route, signal: run.signal, onDispose: run.onDispose,
        session: session.info, state: session.state(app.id),
        events: session.bus.view(run.signal), fail: () => queueMicrotask(fail)
      }
      owners.set(context,{session,path:[app.id],span})
      run.onDispose(()=>owners.delete(context))
      const activating=performance.now()
      const disposeApp = await module.activate(context)
      measure(app.id,'activate',activating)
      if (disposeApp) run.onDispose(disposeApp)
      if (run.signal.aborted) return
      const commit=performance.now()
      outlet.replaceChildren(host)
      // A connected callback can synchronously stop or replace this activation.
      if (run.signal.aborted) return
      measure(app.id,'commit',commit)
      if(options.measure){
        const navigation=pending
        resources.frame(()=>resources.frame(()=>{
          if(navigation===pending && host.parentNode===outlet)measure(app.id,'second-frame',started)
        }))
      }
      failure='runtime.error'
      if (module.update) {
        const update=module.update.bind(module)
        refresh=async (next,route,signal)=>{
          const started=performance.now()
          context.url=next
          context.route=route
          try {
            await update(context,signal)
            if (!signal.aborted && !run.signal.aborted) trace(app.id,'active',started)
          } catch {
            if (!signal.aborted) fail()
          }
        }
        run.onDispose(()=>{ if (current===run) refresh=undefined })
      }
      span.record('active')
      status('active')
      trace(app.id, 'active', since)
    } catch { fail() } finally { finishLoading() }
  }
  // Traversal can fire popstate followed by hashchange for the same URL.
  let eventURL: string | undefined
  const onHash = (event: HashChangeEvent) => {
    if (event.newURL===location.href && eventURL!==location.href &&
        selected?.href!==location.pathname+location.search+location.hash) onPop()
  }
  const onPop = () => {
    const href=eventURL=location.href
    void navigate(new URL(href),'location').catch(()=>{
      if (eventURL!==href || phase==='stopped') return
      selected=undefined
      dispose(current)
      recorder.span(0).record('navigation.error')
      status('error','Navigation unavailable')
      trace('', 'error', performance.now())
    }).finally(()=>{ if (eventURL===href) eventURL=undefined })
  }
  function requireActive() {
    if (phase === 'idle' || phase === 'stopped') throw new Error('Inactive workspace')
  }
  return {
    diagnostics:recorder.api,
    href: routes.href,
    resolve(path:string) { return routes.resolve(local(path))?.route },
    get route() { return selected },
    get phase() { return phase },
    get session() { return session.info },
    get listeners() { return session.bus.count() },
    start() {
      if (phase !== 'idle') throw new Error('Workspace already started or stopped')
      status('loading')
      const initial = session
      bind()
      if (session.signal.aborted) return Promise.resolve()
      window.addEventListener('popstate', onPop)
      window.addEventListener('hashchange', onHash)
      if (session !== initial) return Promise.resolve()
      return navigate(new URL(location.href),'location')
    },
    /** Reconcile an external router's completed pushState/replaceState. */
    sync() {
      requireActive()
      return navigate(new URL(location.href),'location')
    },
    open(path: string) {
      requireActive()
      return navigate(local(path),'push')
    },
    replace(path:string) {
      requireActive()
      return navigate(local(path),'replace')
    },
    switchSession(next: Session) {
      requireActive()
      const fresh = sessionFor<E>(next,grants,options.contracts)
      const outgoing = session
      const superseded = () => phase === 'stopped' || session !== outgoing
      pending?.abort()
      if (superseded()) return Promise.resolve()
      selected=undefined
      status('loading')
      const active = current
      current = undefined
      outlet.replaceChildren()
      outgoing.clear()
      dispose(active)
      // DOM and cleanup callbacks can stop the workspace or switch again.
      if (superseded()) return Promise.resolve()
      recorder.reset()
      session = fresh
      bind()
      if (fresh.signal.aborted || session !== fresh) return Promise.resolve()
      return navigate(new URL(location.href),'location')
    },
    stop() {
      pending?.abort()
      selected=undefined
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('hashchange', onHash)
      const previous = current
      current = undefined
      status('stopped', '')
      session.clear()
      dispose(previous)
      recorder.reset()
    }
  }
}

export interface Widget<E extends object = {}> extends Omit<Registration<E>,'path'|'routes'|'aliases'|'fallback'> {
  slot: string
  label: string
}

// Keep session authority in the host. Children receive revocable views only.
type Owner<E extends object> = ReturnType<typeof sessionFor<E>>
const owners=new WeakMap<object,{session:unknown,path:string[],span:TraceSpan}>()

export function createComposition<E extends object = {}>(widgets:readonly Widget<E>[]):Application<E>{
  const names=new Set<string>()
  const ids=new Set<string>()
  const plan=widgets.map(item=>{
    const {id,slot,label,isolation,styles,load}=item
    if(![slot,id].every(key=>typeof key==='string' && /^[a-z][a-z0-9-]*$/.test(key)) ||
       names.has(slot) || ids.has(id) || typeof label!=='string' || !label.trim() ||
       !['light','shadow','scoped'].includes(isolation??'light') ||
       (styles!==undefined && typeof styles!=='string') || typeof load!=='function')
      throw TypeError('Invalid or duplicate widget registration')
    names.add(slot)
    ids.add(id)
    return {...item}
  })
  return {activate(parent){
    const binding=owners.get(parent)
    if(!binding || parent.signal.aborted)throw Error('Inactive composition')
    const parentSpan=binding.span
    const owner=binding.session as Owner<E>
    const grid=document.createElement('div')
    grid.dataset.composition=''
    parent.root.append(grid)
    const starts=plan.map((widget,index)=>{
      const path=[...binding.path,widget.slot,widget.id]
      const region=document.createElement('section')
      region.dataset.slot=widget.slot
      region.setAttribute('aria-label',widget.label)
      region.tabIndex=-1
      const heading=document.createElement('h3')
      heading.textContent=widget.label
      const body=document.createElement('div')
      region.append(heading,body)
      grid.append(region)
      let current:ReturnType<typeof scope>|undefined
      parent.onDispose(()=>{current?.close();region.remove()})
      async function start(){
        if(parent.signal.aborted || (current && !current.signal.aborted))return
        const span=parentSpan.child(index+1)
        if(current)span.record('retry')
        const run=current=scope(widget.id,span)
        span.record('load')
        let failure:TraceCode='load.error'
        region.dataset.phase='loading'
        const finishLoading = pendingView(body, run.signal)
        function fail(){
          if(run.signal.aborted)return
          span.record(failure)
          const focused=region.contains(region.getRootNode() instanceof ShadowRoot ?
            (region.getRootNode() as ShadowRoot).activeElement : document.activeElement)
          run.close()
          if(parent.signal.aborted || current!==run)return
          region.dataset.phase='error'
          const retry=document.createElement('button')
          retry.textContent='Retry'
          retry.setAttribute('aria-label','Retry '+widget.label)
          retry.onclick=()=>{
            if(current!==run || parent.signal.aborted)return
            region.focus()
            void start()
          }
          body.replaceChildren('Widget unavailable. ',retry)
          if(focused)retry.focus()
        }
        try{
          const app=await widget.load(run.signal)
          if(run.signal.aborted)return
          failure='activate.error'
          span.record('activate')
          const host=document.createElement('div')
          host.dataset.app=widget.id
          const tree=grid.getRootNode()
          const {root,resources}=mountScope(host,widget.isolation??'light',
            tree instanceof ShadowRoot?tree:document,run.signal,run.onDispose)
          if(widget.styles)resources.style(widget.styles)
          const ctx:Context<E>={
            permissions:owner.grants(owner.info,path,run.signal,owner.signal),
            ...owner.services.view(run.signal),session:owner.info,events:owner.bus.view(run.signal),
            state:owner.state(JSON.stringify(path)),
            root,resources,url:new URL(parent.url),route:parent.route,signal:run.signal,
            onDispose:run.onDispose,fail:()=>queueMicrotask(fail)
          }
          owners.set(ctx,{session:owner,path,span})
          run.onDispose(()=>owners.delete(ctx))
          const dispose=await app.activate(ctx)
          if(dispose)run.onDispose(dispose)
          if(run.signal.aborted)return
          body.replaceChildren(host)
          failure='runtime.error'
          span.record('active')
          region.dataset.phase='active'
        }catch{fail()}finally{finishLoading()}
      }
      return start
    })
    for(const start of starts)void start()
  }}
}
export {createWarmLoader,createStylesheet,createPrefetchBudget} from './resources.js'

export interface RetainedView<E extends object> {
  /** Return true only after detaching active subscriptions and pausing background work. */
  suspend(): boolean
  resume(context:Context<E>): void
  dispose(): void
}

/** A single detached view, never a retained activation context. Use one per registration. */
export function createRetainedView<E extends object = {}>(
  lifetime:AbortSignal, mount:(ctx:Context<E>)=>RetainedView<E>
):Application<E>{
  let saved:{node:HTMLElement,view:RetainedView<E>,session:Readonly<Session>}|undefined
  function clear(){
    const old=saved
    saved=undefined
    old?.view.dispose()
  }
  lifetime.addEventListener('abort',clear,{once:true})
  return {
    activate(ctx){
      lifetime.throwIfAborted()
      if(saved&&saved.session!==ctx.session)clear()
      const {session}=ctx
      const previous=saved
      saved=undefined
      const node=previous?.node??document.createElement('div')
      ctx.root.append(node)
      let failed=false
      const active={...ctx,root:node,fail(){failed=true;ctx.fail()}}
      const view=previous?.view??mount(active)
      try { if(previous)view.resume(active) }
      catch(error){view.dispose();throw error}
      return ()=>{
        try {
          if(!failed&&!lifetime.aborted&&view.suspend()===true&&!lifetime.aborted){
            clear()
            node.remove()
            saved={node,view,session}
            return
          }
        } catch(error){view.dispose();throw error}
        view.dispose()
      }
    }
  }
}
