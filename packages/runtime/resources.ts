export type Isolation = 'light' | 'scoped' | 'shadow'
type Release = () => void
export interface Resources {
  readonly count: number
  listen(target: EventTarget, type: string, handler: EventListener, capture?: boolean): Release
  timeout(callback: Release, ms: number): Release
  interval(callback: Release, ms: number): Release
  frame(callback: FrameRequestCallback): Release
  observe(observer: {disconnect(): void}): Release
  task<T>(start: (signal: AbortSignal) => Promise<T>): Promise<T>
  style(css: string): Release
  dialog(label: string): HTMLDialogElement
}

export function mountScope(host: HTMLElement, isolation: Isolation, owner: Document | ShadowRoot,
    signal: AbortSignal, onDispose: (fn: Release)=>void) {
  const shadow=isolation==='shadow' ? host.attachShadow({mode:'open'}) : undefined
  const root=shadow ? document.createElement('div') : host
  shadow?.append(root)
  const container=shadow ?? host
  const sheets=shadow ?? owner
  const key='tt-'+crypto.getRandomValues(new Uint32Array(4)).join('-')
  if (isolation==='scoped') host.dataset.ttScope=key
  const releases=new Set<Release>()
  function track(dispose:Release) {
    const release=()=>{
      if (releases.delete(release)) dispose()
    }
    releases.add(release)
    if (signal.aborted) release()
    return release
  }
  onDispose(()=>{
    for (const release of [...releases].reverse()) {
      try { release() } catch { console.warn('TubaTek MFE resource cleanup failed') }
    }
  })
  const resources:Resources={
    get count(){return releases.size},
    listen(target,type,handler,capture=false) {
      signal.throwIfAborted()
      const wrapped:EventListener=function(this:EventTarget,event){if (!signal.aborted) handler.call(this,event)}
      target.addEventListener(type,wrapped,capture)
      return track(()=>target.removeEventListener(type,wrapped,capture))
    },
    timeout(callback,ms) {
      signal.throwIfAborted()
      const id=window.setTimeout(()=>{release(); if (!signal.aborted) callback()},ms)
      const release=track(()=>window.clearTimeout(id))
      return release
    },
    interval(callback,ms) {
      signal.throwIfAborted()
      const id=window.setInterval(()=>{if (!signal.aborted) callback()},ms)
      return track(()=>window.clearInterval(id))
    },
    frame(callback) {
      signal.throwIfAborted()
      const id=requestAnimationFrame(time=>{release(); if (!signal.aborted) callback(time)})
      const release=track(()=>cancelAnimationFrame(id))
      return release
    },
    observe(observer) {
      return track(()=>observer.disconnect())
    },
    async task(start) {
      signal.throwIfAborted()
      let end!:Release
      const cancelled=new Promise<never>((_,reject)=>{
        end=track(()=>reject(signal.reason))
      })
      try {
        const work=Promise.resolve().then(()=>{
          signal.throwIfAborted()
          return start(signal)
        })
        const value=await Promise.race([cancelled,work])
        signal.throwIfAborted()
        return value
      } finally { releases.delete(end) }
    },
    style(css) {
      signal.throwIfAborted()
      const sheet=new CSSStyleSheet()
      if (shadow) sheet.replaceSync(css)
      else {
        host.dataset.ttScope=key
        // A single parsed scope rule prevents additional top-level sibling rules.
        sheet.insertRule('@scope ([data-tt-scope="'+key+'"]) {'+css+'}')
        if (!sheet.cssRules[0]?.cssText.startsWith('@scope')) throw Error('CSS scope unavailable')
      }
      sheets.adoptedStyleSheets=[...sheets.adoptedStyleSheets,sheet]
      return track(()=>{sheets.adoptedStyleSheets=sheets.adoptedStyleSheets.filter(item=>item!==sheet)})
    },
    dialog(label) {
      signal.throwIfAborted()
      const dialog=document.createElement('dialog')
      dialog.setAttribute('aria-label',label)
      container.append(dialog)
      track(()=>{
        if (dialog.open) dialog.close()
        dialog.remove()
      })
      return dialog
    }
  }
  return {root,resources}
}

// Scope each handle to one immutable release and one workspace session.
// The producer owns verification. A failed attempt never poisons a retry.
export function createWarmLoader<T>(lifetime:AbortSignal, prepare:(signal:AbortSignal)=>Promise<T>){
  let pending:Promise<T>|undefined
  lifetime.addEventListener('abort',()=>{pending=undefined},{once:true})
  async function load(){
    lifetime.throwIfAborted()
    const work=pending??=Promise.resolve().then(()=>{
      lifetime.throwIfAborted()
      return prepare(lifetime)
    })
    try {
      const value=await work
      lifetime.throwIfAborted()
      return value
    } catch(error) {
      if(work===pending)pending=undefined
      throw error
    }
  }
  return {load,prefetch:()=>load().then(()=>true,()=>false)}
}

// Document styles only. Shadow/scoped styles stay owned by mountScope.
export function createStylesheet(lifetime:AbortSignal,href:string,integrity:string){
  const url=new URL(href,document.baseURI)
  if(url.protocol!=='https:'||!/^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity))
    throw TypeError('Invalid stylesheet')
  let users=0
  const loader=createWarmLoader(lifetime,signal=>new Promise<HTMLLinkElement>((resolve,reject)=>{
    const link=document.createElement('link')
    link.rel='stylesheet'
    link.crossOrigin='anonymous'
    link.integrity=integrity
    link.href=url.href
    link.media='not all'
    function remove(){
      link.remove()
      reject(Error('Styles unavailable'))
    }
    signal.addEventListener('abort',remove,{once:true})
    link.onerror=()=>{
      signal.removeEventListener('abort',remove)
      remove()
    }
    link.onload=()=>{
      link.onload=link.onerror=null
      resolve(link)
    }
    document.head.append(link)
  }))
  return {
    prefetch:loader.prefetch,
    async use(signal:AbortSignal){
      signal.throwIfAborted()
      const link=await loader.load()
      signal.throwIfAborted()
      lifetime.throwIfAborted()
      const sheet=link.sheet
      if(!sheet||!link.isConnected)throw Error('Styles unavailable')
      if(!users++)sheet.media.mediaText='all'
      signal.addEventListener('abort',()=>{
        if(!--users)sheet.media.mediaText='not all'
      },{once:true})
    }
  }
}

/** Admit speculative work only. Never delay or block foreground navigation. */
export function createPrefetchBudget(signal:AbortSignal,
  {concurrency=2,requests=8,bytes=1048576}={}){
  if(![concurrency,requests,bytes].every(n=>Number.isSafeInteger(n)&&n>0))throw RangeError('Invalid budget')
  let running=0
  return async (estimate:number,prepare:(signal:AbortSignal)=>Promise<boolean>)=>{
    const net=(navigator as Navigator & {connection?:{saveData?:boolean,effectiveType?:string}}).connection
    const type=net?.effectiveType
    if(signal.aborted||document.hidden||net?.saveData||type==='slow-2g'||type==='2g'||
       running>=(type==='3g'?1:concurrency)||!requests||
       !Number.isSafeInteger(estimate)||estimate<1||estimate>bytes)return false
    running++
    requests--
    bytes-=estimate
    try { return await prepare(signal)&&!signal.aborted }
    catch { return false }
    finally { running-- }
  }
}
