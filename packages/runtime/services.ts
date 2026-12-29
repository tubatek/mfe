import type { Session } from './index.js'

type Check<T> = (value:unknown)=>value is T
interface Key { name:string; version:number }
export interface Slot<T> extends Key { validate:Check<T> }
export interface Command<I,O> extends Key { request:Check<I>; response:Check<O> }
export interface Contracts {
  events?: Readonly<Record<string,(value:unknown)=>boolean>>
  slots?: readonly Slot<unknown>[]
  commands?: readonly Command<unknown,unknown>[]
}
export interface Invocation {
  readonly signal: AbortSignal
  readonly session: Readonly<Session>
}
export interface SessionServices {
  readonly shared: {
    supports(key:Key):boolean
    get<T>(key:Slot<T>):T|undefined
    set<T>(key:Slot<T>, value:NoInfer<T>):void
    subscribe<T>(key:Slot<T>, listener:(value:T)=>void):()=>void
  }
  readonly commands: {
    supports(key:Key):boolean
    handle<I,O>(key:Command<I,O>, handler:(input:I, context:Invocation)=>NoInfer<O>|Promise<NoInfer<O>>):()=>void
    execute<I,O>(key:Command<I,O>, input:NoInfer<I>, options?:{signal?:AbortSignal; timeoutMs?:number}):Promise<O>
  }
}

function id(key:Key) {
  if(typeof key.name!=='string' || !/^[a-z][a-z0-9.-]*$/.test(key.name) ||
    !Number.isSafeInteger(key.version) || key.version<1) throw TypeError('Invalid contract')
  return key.name+'@'+key.version
}
function catalogue<T extends Key>(items:readonly T[]) {
  const all=new Map<string,T>()
  for(const item of items) {
    const name=id(item)
    if(all.has(name)) throw Error('Duplicate contract')
    all.set(name,Object.freeze({...item}))
  }
  return all
}

// Copy only JSON data. Structured cloning alone can preserve shared memory.
export function copy(value:unknown, seen=new Set<object>()):unknown {
  if(value===null || typeof value==='string' || typeof value==='boolean' ||
      (typeof value==='number' && Number.isFinite(value))) return value
  if(typeof value!=='object' || seen.has(value)) throw TypeError('Invalid data')
  seen.add(value)
  try {
    if(Array.isArray(value)) return Array.from(value,item=>copy(item,seen))
    if(Object.getPrototypeOf(value)!==Object.prototype && Object.getPrototypeOf(value)!==null)
      throw TypeError('Expected plain data')
    return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,copy(v,seen)]))
  } finally { seen.delete(value) }
}
function checked(value:unknown, validate:Check<unknown>) {
  const data=copy(value)
  if(validate(data)!==true) throw TypeError('Invalid payload')
  return copy(data)
}
function cleanup(signal:AbortSignal, release:()=>void) {
  const off=()=>{
    signal.removeEventListener('abort',off)
    release()
  }
  signal.addEventListener('abort',off,{once:true})
  return off
}

export function services(session:Readonly<Session>, lifetime:AbortSignal, contracts:Contracts={}) {
  const slots=catalogue(contracts.slots??[])
  const commands=catalogue(contracts.commands??[])
  const values=new Map<string,unknown>()
  type Listener=(data:unknown)=>void
  const subscribers=new Map<string,Set<Listener>>()
  type Handler={signal:AbortSignal; run:(input:unknown,context:Invocation)=>unknown}
  const handlers=new Map<string,Handler>()
  lifetime.addEventListener('abort',()=>{
    values.clear()
    subscribers.clear()
    handlers.clear()
  },{once:true})

  function view(mount:AbortSignal):SessionServices {
    const active=mount===lifetime ? lifetime : AbortSignal.any([mount,lifetime])
    function contract<T extends Key>(map:Map<string,T>,key:Key) {
      active.throwIfAborted()
      const item=map.get(id(key))
      if(!item) throw Error('Unsupported contract version')
      return item
    }
    const shared:SessionServices['shared']={
      supports:key=>!active.aborted && slots.has(id(key)),
      get<T>(key:Slot<T>) {
        const name=id(contract(slots,key))
        return values.has(name) ? copy(values.get(name)) as T : undefined
      },
      set(key,value) {
        const spec=contract(slots,key)
        const name=id(spec)
        const data=checked(value,spec.validate)
        active.throwIfAborted()
        values.set(name,data)
        const listeners=subscribers.get(name)
        if(!listeners) return
        for(const listener of [...listeners]) {
          if(active.aborted || values.get(name)!==data) break
          if(listeners.has(listener)) {
            try { listener(copy(data)) } catch { console.warn('TubaTek MFE subscriber failed') }
          }
        }
      },
      subscribe<T>(key:Slot<T>,fn:(value:T)=>void) {
        const name=id(contract(slots,key))
        const listeners=subscribers.get(name)??new Set<Listener>()
        const receive:Listener=value=>{if(!active.aborted) fn(value as T)}
        listeners.add(receive)
        subscribers.set(name,listeners)
        return cleanup(active,()=>listeners.delete(receive))
      }
    }
    const bus:SessionServices['commands']={
      supports:key=>!active.aborted && commands.has(id(key)),
      handle(key,fn) {
        const name=id(contract(commands,key))
        if(handlers.has(name)) throw Error('Duplicate command handler')
        const owner=new AbortController()
        const handler:Handler={signal:AbortSignal.any([active,owner.signal]),run:fn as Handler['run']}
        handlers.set(name,handler)
        return cleanup(active,()=>{
          if(handlers.get(name)===handler) handlers.delete(name)
          owner.abort()
        })
      },
      async execute<I,O>(key:Command<I,O>,input:I,options:{signal?:AbortSignal;timeoutMs?:number}={}) {
        const spec=contract(commands,key)
        const handler=handlers.get(id(spec))
        if(!handler) throw Error('Missing command handler')
        const ms=options.timeoutMs??10000
        if(!Number.isInteger(ms) || ms<1 || ms>2147483647) throw RangeError('Invalid command deadline')
        const deadline=new AbortController()
        const signals=[active,handler.signal,deadline.signal]
        if(options.signal) signals.push(options.signal)
        const signal=AbortSignal.any(signals)
        signal.throwIfAborted()
        const request=checked(input,spec.request)
        signal.throwIfAborted()
        const timer=setTimeout(()=>deadline.abort(new DOMException('Command timed out','TimeoutError')),ms)
        let remove!:()=>void
        const cancelled=new Promise<never>((_,reject)=>{
          const abort=()=>reject(signal.reason)
          signal.addEventListener('abort',abort,{once:true})
          remove=()=>signal.removeEventListener('abort',abort)
        })
        try {
          const work=Promise.resolve().then(()=>{
            signal.throwIfAborted()
            return handler.run(request,Object.freeze({signal,session}))
          })
          const output=await Promise.race([work,cancelled])
          signal.throwIfAborted()
          const response=checked(output,spec.response)
          signal.throwIfAborted()
          return response as O
        } finally {
          clearTimeout(timer)
          remove()
        }
      }
    }
    return Object.freeze({shared:Object.freeze(shared),commands:Object.freeze(bus)})
  }
  return {view}
}
