import type { Registration, Session } from './index.js'

export interface RouteMatch {
  readonly app: string
  readonly name: string
  readonly matched: readonly string[]
  readonly params: Readonly<Record<string,string>>
  readonly href: string
}
export interface Navigation {
  readonly from?: RouteMatch
  readonly to: RouteMatch
  readonly session: Readonly<Session>
  readonly signal: AbortSignal
}
export type Decision = boolean | string
export type Guard = (navigation: Navigation) => Decision | Promise<Decision>
export interface Route {
  name: string
  path: string
  beforeEnter?: Guard
  children?: readonly Route[]
}
interface Node {
  name: string
  path: string
  guard?: Guard
  children: Node[]
}
export function local(path: string) {
  if (!path.startsWith('/') || path.startsWith('//') || /[\\\x00-\x1f]/.test(path))
    throw Error('Only local paths allowed')
  const url = new URL(path, location.origin)
  if (url.origin !== location.origin || url.pathname.startsWith('//')) throw Error('Only local paths allowed')
  return url
}
function segment(value:string) {
  if (!value || value==='.' || value==='..' || /[\\/\x00-\x1f]/.test(value))
    throw Error('Invalid route parameter')
  return value
}
export function router<E extends object>(apps:readonly Registration<E>[]) {
  const templates = new Map<string,string>()
  function compile(routes:readonly Route[],base:string,keys:string[]):Node[] {
    const siblings=new Set<string>()
    return routes.map(({name,path,beforeEnter,children=[]})=>{
      const dynamic=path.startsWith(':')
      const key=dynamic ? ':' : path
      if (!/^[a-z][a-z0-9.-]*$/.test(name) || templates.has(name) ||
          !/^(?:[a-z0-9-]+|:[a-z][a-zA-Z0-9]*)$/.test(path) ||
          siblings.has(key) || keys.includes(path) ||
          (beforeEnter!==undefined && typeof beforeEnter!=='function')) throw Error('Invalid or ambiguous route')
      siblings.add(key)
      const template=(base==='/'?'':base)+'/'+path
      templates.set(name,template)
      return {path,name,guard:beforeEnter,children:compile(children,template,dynamic?[...keys,path]:keys)}
    })
  }
  for (const app of apps) templates.set(app.id,app.path)
  const entries=apps.flatMap(app=>{
    const nodes=compile(app.routes??[],app.path,[])
    return [app.path,...(app.aliases??[])].map(base=>({app,nodes,base}))
  })
  const fallback=entries.find(e=>e.app.fallback && e.base==='/')
  function href(name:string,params:Record<string,string>={},query?:URLSearchParams,hash?:string) {
    const template=templates.get(name)
    if (!template) throw Error('Unknown route')
    const path=template.replace(/:([a-z][a-zA-Z0-9]*)/g,(_,key:string)=>{
      if (!Object.hasOwn(params,key) || typeof params[key]!=='string') throw Error('Missing route parameter')
      return encodeURIComponent(segment(params[key]))
    })
    const url=local(path)
    if (query) url.search=query.toString()
    if (hash) url.hash=hash
    return url.pathname+url.search+url.hash
  }
  function resolve(url:URL) {
    const entry=entries.find(({base})=>url.pathname===base || url.pathname.startsWith(base+'/')) ?? fallback
    if (!entry) return
    const {app}=entry
    const chain=[app.id]
    const params:Record<string,string>={}
    const guards:Guard[]=[]
    let nodes=entry.nodes
    const suffix=url.pathname.slice(entry.base==='/'?0:entry.base.length).replace(/\/$/,'')
    if (app.routes && suffix) {
      for (const part of suffix.slice(1).split('/')) {
        let value:string
        try { value=segment(decodeURIComponent(part)) } catch { return }
        const found=nodes.find(n=>!n.path.startsWith(':') && n.path===value) ??
          nodes.find(n=>n.path.startsWith(':'))
        if (!found) return
        if (found.path.startsWith(':')) params[found.path.slice(1)]=value
        if (found.guard) guards.push(found.guard)
        chain.push(found.name)
        nodes=found.children
      }
    }
    const route:RouteMatch=Object.freeze({app:app.id,name:chain.at(-1)!,matched:Object.freeze(chain),
      params:Object.freeze(params),href:url.pathname+url.search+url.hash})
    return {app,route,guards}
  }
  return {resolve,href}
}
