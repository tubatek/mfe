import {test,expect} from '@playwright/test'

test('timings are isolated, URL-free and ignore stale frames',async({page})=>{
  await page.goto('/unknown')
  const events=await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const events=[]
    const w=createWorkspace(document.body.appendChild(document.createElement('main')),
      ['unknown','next'].map(id=>({id,path:'/'+id,load:async()=>({activate(){}})})),
      {beforeEach:async()=>true,measure(e){events.push(e);throw Error('observer')}})
    await w.start()
    await w.open('/next?private=value')
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    w.stop()
    return events
  })
  expect(events.filter(e=>e.app==='next').map(e=>e.step)).toEqual(['guards','load','activate','commit','second-frame','dispose'])
  expect(events.some(e=>e.app==='unknown'&&e.step==='second-frame')).toBe(false)
  expect(events.every(e=>e.duration>=0&&Object.keys(e).sort().join()==='app,duration,step')).toBe(true)
})

test('warm assets share work, retry and keep prefetched CSS inactive',async({page})=>{
  await page.route('https://assets.invalid/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<body></body>'})
    return route.fulfill({response:await page.request.get(path)})
  })
  await page.goto('https://assets.invalid/')
  const css='body{--sample:enabled}'
  let hits=0
  await page.route('https://assets.invalid/style.css',route=>{
    hits++
    return route.fulfill({body:css,contentType:'text/css',headers:{'access-control-allow-origin':'*'}})
  })
  const values=await page.evaluate(async css=>{
    const {createWarmLoader,createStylesheet}=await import('/packages/runtime/index.js')
    const session=new AbortController(),a=new AbortController(),b=new AbortController()
    let count=0
    const m=createWarmLoader(session.signal,async()=>{
      if(!count++)throw Error('offline')
      return count
    })
    const attempts=await Promise.all([m.prefetch(),m.prefetch()])
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(css))
    const s=createStylesheet(session.signal,'https://assets.invalid/style.css',
      'sha256-'+btoa(String.fromCharCode(...new Uint8Array(hash))))
    const read=()=>getComputedStyle(document.body).getPropertyValue('--sample').trim()
    const results=[...attempts,await m.load(),await m.load(),await s.prefetch(),read()]
    await s.use(a.signal)
    await s.use(b.signal)
    a.abort()
    results.push(read())
    b.abort()
    results.push(read())
    await s.use(new AbortController().signal)
    results.push(read())
    session.abort()
    results.push(read(),await m.prefetch(),document.querySelectorAll('link[href*="assets.invalid"]').length)
    return results
  },css)
  expect(values).toEqual([false,false,2,2,true,'','enabled','','enabled','',false,0])
  expect(hits).toBe(1)
})

test('explicit suspension preserves a view but expires old resources and sessions',async({page})=>{
  await page.goto('/unknown')
  const log=await page.evaluate(async()=>{
    const {createWorkspace,createRetainedView}=await import('/packages/runtime/index.js')
    const log=[]
    let app
    const w=createWorkspace(document.body.appendChild(document.createElement('main')),[
      {id:'one',path:'/unknown',load:async()=>app},
      {id:'two',path:'/two',load:async()=>({activate(){}})}
    ],{bind(_,session,lifetime){
      app=createRetainedView(lifetime,ctx=>{
        log.push('mount')
        const node=ctx.root
        ctx.signal.addEventListener('abort',()=>log.push('aborted'))
        return {
          suspend(){log.push('suspend');return true},
          resume(next){log.push(node===next.root&&!next.signal.aborted?'resume':'invalid')},
          dispose(){log.push('dispose')}
        }
      })
    }})
    await w.start()
    await w.open('/two')
    await w.open('/unknown')
    await w.open('/two')
    await w.switchSession({tenant:'different',locale:'en'})
    await w.open('/unknown')
    w.stop()
    return log
  })
  expect(log).toEqual(['mount','aborted','suspend','resume','suspend','dispose','mount','aborted','dispose'])
})

test('intent admission honors network, concurrency, byte and session limits',async({page})=>{
  await page.goto('/unknown')
  const result=await page.evaluate(async()=>{
    const {createPrefetchBudget}=await import('/packages/runtime/index.js')
    const net={saveData:true,effectiveType:'3g'}
    Object.defineProperty(navigator,'connection',{value:net})
    const session=new AbortController()
    const admit=createPrefetchBudget(session.signal,{bytes:10,requests:3})
    const ok=async()=>true
    const results=[await admit(1,ok)]
    net.saveData=false
    let finish
    const pending=admit(6,()=>new Promise(resolve=>{finish=resolve}))
    results.push(await admit(1,ok))
    finish(true)
    results.push(await pending,await admit(5,ok),await admit(3,ok))
    session.abort()
    return [...results,await admit(1,ok)]
  })
  expect(result).toEqual([false,false,true,false,true,false])
})

test('late preparation cannot revive an expired session or start a second request',async({page})=>{
  await page.goto('/unknown')
  const result=await page.evaluate(async()=>{
    const {createWarmLoader,createPrefetchBudget}=await import('/packages/runtime/index.js')
    const lifetime=new AbortController()
    let release,calls=0
    const loader=createWarmLoader(lifetime.signal,()=>new Promise(resolve=>{calls++;release=resolve}))
    const warm=loader.prefetch()
    await Promise.resolve()
    const load=loader.load().then(()=>false,e=>e.name==='AbortError')
    lifetime.abort()
    release('late')
    const invalid=[-1,0,1.5,Infinity].every(bytes=>{
      try {createPrefetchBudget(lifetime.signal,{bytes});return false}
      catch(e){return e instanceof RangeError}
    })
    return [await warm,await load,await loader.prefetch(),calls,invalid]
  })
  expect(result).toEqual([false,true,false,1,true])
})

test('a broken resume is disposed once and a retry gets a new view',async({page})=>{
  await page.goto('/unknown')
  const result=await page.evaluate(async()=>{
    const {createWorkspace,createRetainedView}=await import('/packages/runtime/index.js')
    let mounts=0,closed=0,view
    const w=createWorkspace(document.body.appendChild(document.createElement('main')),[
      {id:'first',path:'/unknown',load:async()=>view},
      {id:'other',path:'/other',load:async()=>({activate(){}})}
    ],{bind(_,session,signal){
      view=createRetainedView(signal,()=>{
        mounts++
        return {suspend:()=>true,resume(){throw Error('broken')},dispose(){closed++}}
      })
    }})
    await w.start()
    await w.open('/other')
    await w.open('/unknown')
    const phase=w.phase
    await w.open('/unknown')
    const retry=w.phase
    w.stop()
    return [phase,retry,mounts,closed]
  })
  expect(result).toEqual(['error','active',2,2])
})
