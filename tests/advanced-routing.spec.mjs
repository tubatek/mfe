import { test, expect } from '@playwright/test'

test.beforeEach(async ({page})=>{
  await page.goto('/unknown')
  await expect(page.locator('#phase')).toHaveText('missing')
  await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    window.make=(apps,options)=>createWorkspace(document.createElement('main'),apps,options)
    window.idle=async()=>({activate(){}})
    history.replaceState(null,'','/')
  })
})

test('exact root, opt-in fallback, segment boundaries and canonical alias links',async({page})=>{
  expect(await page.evaluate(()=>{
    const root={id:'home',path:'/',load:idle}
    const exact=make([root])
    const aliases=['/extra']
    const w=make([{...root,fallback:true},{id:'shop',path:'/store',aliases,load:idle,
      routes:[{name:'product',path:':id'}]}])
    aliases.push('/mutated')
    const link=w.resolve('/extra/blue?q=1#part')
    return [exact.resolve('/')?.app,!!exact.resolve('/a'),w.resolve('/storehouse').app,
      w.resolve('/mutated').app,w.href('product',link.params),link.href,
      !!w.resolve('/extra/blue/zzz'),!!w.resolve('/store/%2f'),
      make([{...root,routes:[{name:'start',path:'start'}],fallback:true}]).href('start')]
  })).toEqual(['home',false,'home','home','/store/blue','/extra/blue?q=1#part',false,false,'/start'])
})

test('ambiguous aliases and unsafe fallback declarations fail at registration',async({page})=>{
  expect(await page.evaluate(()=>['/a','/a/b','/b','/','//host','/x?query',''].map(path=>{
    try{make([{id:'a',path:'/a',aliases:[path],load:idle},{id:'b',path:'/b',load:idle},
      {id:'c',path:'/',load:idle}]);return false}catch{return true}
  }))).toEqual(Array(7).fill(true))
  expect(await page.evaluate(()=>{
    try{make([{id:'a',path:'/a',fallback:true,load:idle}]);return false}catch{return true}
  })).toBe(true)
})

test('in-place updates honor guards and session cleanup, old apps still remount',async({page})=>{
  const events=await page.evaluate(async()=>{
    const log=[]
    const w=make([{id:'home',path:'/',aliases:['/a'],load:async()=>({
      activate(ctx){log.push(ctx.session.tenant);return ()=>log.push('dispose')},
      update(ctx){log.push(ctx.route.href)}
    })},{id:'other',path:'/other',load:async()=>({activate(){log.push('legacy')}})}],
    {beforeEach:({to})=>to.href!=='/a/private'})
    await w.start()
    await w.open('/a/list')
    await w.open('/a/private')
    log.push(location.pathname)
    await w.switchSession({tenant:'fresh',locale:'en'})
    await w.open('/other')
    await w.replace('/other/2')
    w.stop()
    return log
  })
  expect(events).toEqual(['local','/a/list','/a/list','dispose','fresh','dispose','legacy','legacy'])
})

test('hash changes, external history and Back deliver one update each',async({page})=>{
  await page.evaluate(async()=>{
    window.log=[]
    window.w=make([{id:'home',path:'/',fallback:true,load:async()=>({
      activate(){},update(ctx){log.push(ctx.route.href)}
    })}])
    await w.start()
    history.pushState({},'', '/list?q=2')
    await w.sync()
    location.hash='/one'
  })
  await expect.poll(()=>page.evaluate(()=>log)).toEqual(['/list?q=2','/list?q=2#/one'])
  await page.goBack()
  await expect.poll(()=>page.evaluate(()=>log)).toEqual(['/list?q=2','/list?q=2#/one','/list?q=2'])
  await page.evaluate(()=>{w.stop();location.hash='done'})
  await expect.poll(()=>page.evaluate(()=>w.phase)).toBe('stopped')
})

test('stale asynchronous updates cannot fail the next view; active errors can retry',async({page})=>{
  expect(await page.evaluate(async()=>{
    let reject,signal
    const w=make([{id:'home',path:'/',fallback:true,load:async()=>({
      activate(){},update(ctx,s){
        if(ctx.url.pathname==='/slow'){signal=s;return new Promise((_,fail)=>{reject=fail})}
        if(ctx.url.pathname==='/bad')throw Error()
      }
    })}])
    await w.start()
    const slow=w.open('/slow')
    await w.open('/fast')
    reject(Error())
    await slow
    const before=[signal.aborted,w.phase,w.route.href]
    await w.open('/bad')
    return [...before,w.phase]
  })).toEqual([true,'active','/fast','error'])
})
