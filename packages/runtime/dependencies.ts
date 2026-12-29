/** Trusted host catalogue. Requirements describe data only, never executable URLs. */
export interface Requirement {
  name: string
  range: string
  private?: boolean
}
export type Modules = Readonly<Record<string, unknown>>
export interface Provider {
  name: string
  version: string
  requires?: readonly Requirement[]
  load: (imports: Modules) => unknown | Promise<unknown>
}
export interface Pin {
  readonly scope: string
  readonly name: string
  readonly version: string
  readonly imports: readonly string[]
}

const exact = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
function parse(version:string) {
  if (typeof version!=='string' || !exact.test(version)) throw Error('Invalid dependency version')
  const parts=version.split('.').map(Number)
  if (!parts.every(Number.isSafeInteger)) throw Error('Unsafe dependency version')
  return parts
}
function compare(a:number[],b:number[]) {
  return a[0]-b[0] || a[1]-b[1] || a[2]-b[2]
}
function accepts(range:string) {
  if (typeof range!=='string') throw Error('Invalid dependency range')
  const prefix=range[0]
  const flexible=prefix==='^' || prefix==='~'
  const base=parse(flexible ? range.slice(1) : range)
  const last=prefix==='~' ? 1 : base[0] ? 0 : base[1] ? 1 : 2
  return (version:string)=>{
    const candidate=parse(version)
    if (!flexible) return compare(candidate,base)===0
    return compare(candidate,base)>=0 && base.slice(0,last+1).every((v,i)=>candidate[i]===v)
  }
}
function byName(a:{name:string},b:{name:string}) {
  return a.name<b.name ? -1 : a.name>b.name ? 1 : 0
}
function valid(name:string) {
  if (typeof name!=='string' || !/^(?:@[a-z0-9-]+\/)?[a-z0-9][a-z0-9._-]*$/.test(name))
    throw Error('Invalid dependency name')
}
function requirements(items:readonly Requirement[]) {
  const seen=new Set<string>()
  return items.map(item=>{
    valid(item.name)
    if (seen.has(item.name) || (item.private!==undefined && typeof item.private!=='boolean'))
      throw Error('Invalid or duplicate requirement')
    seen.add(item.name)
    return {name:item.name,private:item.private===true,matches:accepts(item.range)}
  }).sort(byName)
}
type Needs=ReturnType<typeof requirements>
type Choice={version:string,load:Provider['load'],needs:Needs}
type Edge={key:string,scope:string,need:Needs[number]}
type Graph=Map<string,Choice>
function edges(owner:string,needs:Needs):Edge[] {
  return needs.map(need=>{
    const scope=need.private ? owner : '*'
    if (need.private && owner==='*') throw Error('Shared provider cannot depend on app-private state')
    return {key:scope+':'+need.name,scope,need}
  })
}

export function createDependencies(apps:Readonly<Record<string,readonly Requirement[]>>,
    catalogue:readonly Provider[], expected?:readonly Pin[]) {
  const choices=new Map<string,Choice[]>()
  for (const item of catalogue) {
    valid(item.name)
    parse(item.version)
    const list=choices.get(item.name) ?? []
    if (typeof item.load!=='function' || list.some(c=>c.version===item.version))
      throw Error('Duplicate or invalid provider')
    list.push({version:item.version,load:item.load,needs:requirements(item.requires??[])})
    choices.set(item.name,list)
  }
  for (const list of choices.values()) list.sort((a,b)=>compare(parse(b.version),parse(a.version)))
  const roots=new Map<string,Edge[]>()
  for (const id of Object.keys(apps).sort()) {
    valid(id)
    roots.set(id,edges(id,requirements(apps[id])))
  }
  function imports(key:string,choice:Choice) {
    return edges(key.split(':')[0],choice.needs)
  }
  // Check all edges, including cycles introduced by a later root sharing a prior selection.
  function acyclic(graph:Graph) {
    const stack=new Set<string>(), done=new Set<string>()
    function visit(key:string):boolean {
      if (stack.has(key)) return false
      if (done.has(key)) return true
      stack.add(key)
      if (!imports(key,graph.get(key)!).every(edge=>visit(edge.key))) return false
      stack.delete(key)
      done.add(key)
      return true
    }
    return [...graph.keys()].every(visit)
  }
  let budget=10000
  function solve(todo:Edge[],graph:Graph):Graph|undefined {
    if (--budget<0 || graph.size>256 || todo.length>1024) throw Error('Dependency graph limit exceeded')
    while (todo.length) {
      const edge=todo.shift()!
      const chosen=graph.get(edge.key)
      if (chosen) {
        if (!edge.need.matches(chosen.version)) return
        continue
      }
      for (const choice of choices.get(edge.need.name)??[]) {
        if (!edge.need.matches(choice.version)) continue
        if (edge.scope==='*' && choice.needs.some(n=>n.private)) continue
        const branch=new Map(graph)
        branch.set(edge.key,choice)
        const solution=solve([...imports(edge.key,choice),...todo],branch)
        if (solution) return solution
      }
      return
    }
    if (acyclic(graph)) return graph
  }
  const result=solve([...roots.values()].flat(),new Map())
  if (!result) throw Error('Dependency conflict: missing, cyclic or incompatible provider')
  const graph:Graph=result
  const lock=Object.freeze([...graph.keys()].sort().map(key=>{
    const [scope,name]=key.split(':')
    const choice=graph.get(key)!
    return Object.freeze({scope,name,version:choice.version,
      imports:Object.freeze(imports(key,choice).map(e=>e.key))})
  }))
  if (expected && (expected.length!==lock.length || lock.some((pin,i)=>{
    const old=expected[i]
    return !old || pin.name!==old.name || pin.scope!==old.scope || pin.version!==old.version ||
      !Array.isArray(old.imports) || old.imports.length!==pin.imports.length ||
      pin.imports.some((value,j)=>value!==old.imports[j])
  }))) throw Error('Stale dependency lock')

  const cache=new Map<string,Promise<unknown>>()
  async function loadImports(list:Edge[]):Promise<Modules> {
    return Object.freeze(Object.fromEntries(await Promise.all(list.map(async edge=>
      [edge.need.name,await load(edge.key)] as const))))
  }
  function load(key:string):Promise<unknown> {
    const existing=cache.get(key)
    if (existing) return existing
    const choice=graph.get(key)!
    const pending=loadImports(imports(key,choice)).then(values=>choice.load(values))
    cache.set(key,pending)
    pending.catch(()=>cache.delete(key))
    return pending
  }
  return Object.freeze({lock,async load(app:string) {
    const root=roots.get(app)
    if (!root) throw Error('Unknown dependency consumer')
    return loadImports(root)
  }})
}
