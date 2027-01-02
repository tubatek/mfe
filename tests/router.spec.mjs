import {test,expect} from '@playwright/test'

test('nested task supports deep links, refresh, query, hash and back',async ({page})=>{
  await page.goto('/projects/42/tasks/7?view=detail#task')
  await expect(page.locator('#task')).toHaveText('Project 42 · Task 7')
  await expect(page.locator('#matched')).toHaveText('task')
  await page.reload()
  await expect(page.locator('#task')).toBeVisible()
  await page.getByRole('link',{name:'Project 42'}).click()
  await expect(page.locator('#matched')).toHaveText('project')
  await page.goBack()
  await expect(page.locator('#task')).toBeVisible()
  await expect(page).toHaveURL(/tasks\/7\?view=detail#task$/)
  await page.goForward()
  await expect(page.locator('#matched')).toHaveText('project')
})

test('literal wins, tenant switch clears restricted screen and denial preserves active app',async({page})=>{
  await page.goto('/projects/settings')
  await expect(page.locator('#matched')).toHaveText('settings')
  await expect(page.locator('#outlet')).toContainText('North Studio settings')
  await page.selectOption('#tenant','south')
  await expect(page.locator('#outlet')).toHaveText('Navigation blocked')
  await page.getByRole('link',{name:'Contacts'}).click()
  await page.getByRole('searchbox').fill('Sam')
  await page.getByRole('link',{name:/North only/}).click()
  await expect(page.locator('#navigation-error')).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveValue('Sam')
  await expect(page).toHaveURL(/\/contacts$/)
  await page.goBack()
  await expect(page.locator('#outlet')).toHaveText('Navigation blocked')
  await page.goForward()
  await expect(page.getByRole('searchbox')).toBeVisible()
})

test('legacy link replaces current entry and unknown descendants stay missing',async({page})=>{
  await page.goto('/projects/overview')
  await expect(page).toHaveURL(/\/projects$/)
  await page.goto('/projects/42/unknown')
  await expect(page.locator('#phase')).toHaveText('missing')
})

async function isolated(page,fn) {
  await page.goto('/unknown')
  await expect(page.locator('#phase')).toHaveText('missing')
  return page.evaluate(fn)
}

test('named links round trip UTF-8, repeated query, hash and reject malformed paths',async({page})=>{
  const result=await isolated(page,async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const w=createWorkspace(document.createElement('main'),[{id:'shop',path:'/shop',
      routes:[{name:'item',path:':id',children:[{name:'info',path:'info'}]}],load:async()=>({activate(){}})}])
    const link=w.href('info',{id:'Hà Nội'},new URLSearchParams('v=1&v=2'),'details')
    const route=w.resolve(link)
    const invalid=['/shop/%2f','/shop/%5C','/shop/%E0','/shop//info','/shop/a/info/no']
    const rejected=[()=>w.href('info'),()=>w.href('info',{id:'..'}),()=>w.href('item',{id:'x/y'}),
      ()=>w.resolve('//'+location.host+'/shop'),()=>w.resolve('/\\evil'),()=>w.href('missing')]
    return [route.params.id,route.matched,route.href.endsWith('?v=1&v=2#details'),
      Object.isFrozen(route.params),invalid.every(p=>!w.resolve(p)),rejected.every(f=>{try{f();return false}catch{return true}})]
  })
  expect(result).toEqual(['Hà Nội',['shop','item','info'],true,true,true,true])
})

test('registration rejects ambiguous trees and duplicate parameters',async({page})=>{
  expect(await isolated(page,async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const a={name:'one',path:':id'}
    return [[a,{name:'two',path:':other'}],[a,{name:'one',path:'ok'}],[{...a,name:'shop'}],
      [{...a,children:[{name:'two',path:':id'}]}],[{...a,path:'bad/path'}],[{...a,beforeEnter:42}]]
      .every(routes=>{try{createWorkspace(document.createElement('div'),[{id:'shop',path:'/shop',load(){},routes}]);return false}catch{return true}})
  })).toBe(true)
})

test('global then ancestor then leaf, local redirects, replace, fail closed and bounded loops',async({page})=>{
  const value=await isolated(page,async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const root=document.createElement('main'),log=[]
    const w=createWorkspace(root,[{id:'demo',path:'/demo',routes:[
      {name:'parent',path:'p',beforeEnter:()=>{log.push('parent');return true},children:[
        {name:'leaf',path:':id',beforeEnter:async()=>{log.push('leaf');return true}}]},
      {name:'old',path:'old',beforeEnter:()=>'/demo/p/1'},
      {name:'loop',path:'loop',beforeEnter:()=>'/demo/loop'},
      {name:'external',path:'external',beforeEnter:()=>'//invalid.example'},
      {name:'err',path:'err',beforeEnter:async()=>{throw Error('denied')}}
    ],load:async()=>{log.push('load');return {activate({route,root}){root.textContent=route.params.id}}}}],
      {beforeEach:({to})=>{log.push(to.name);return true}})
    await w.start()
    const n=history.length
    await w.open('/demo/old')
    await w.replace('/demo/p/2')
    for(const p of ['loop','external','err']) await w.open('/demo/'+p)
    const state=[root.textContent,location.pathname,history.length-n,log]
    w.stop()
    return state
  })
  expect(value).toEqual(['2','/demo/p/2',1,['old','leaf','parent','leaf','load','leaf','parent','leaf','load','loop','external','err']])
})

test('superseded guards settle without loading and cannot cross sessions or stop',async({page})=>{
  const result=await isolated(page,async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const log=[]
    const w=createWorkspace(document.createElement('main'),[{id:'a',path:'/a',routes:[
      {name:'slow',path:'slow',beforeEnter:({signal})=>new Promise(()=>{
        signal.addEventListener('abort',()=>log.push('abort'))
      })}],load:async()=>({activate({session}){log.push(session.tenant)}})}])
    await w.start()
    for(const change of [()=>w.open('/a'),()=>w.switchSession({tenant:'fresh',locale:'en'}),()=>w.stop()]){
      const pending=w.open('/a/slow')
      await change()
      await pending
    }
    return [log,location.pathname,w.phase]
  })
  expect(result).toEqual([['abort','local','abort','fresh','abort'],'/a','stopped'])
})

test('guard deadline aborts pending work, preserves URL and permits recovery',async({page})=>{
  const state=await isolated(page,async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    let aborted=false
    const w=createWorkspace(document.createElement('div'),[{id:'app',path:'/app',
      load:async()=>({activate(){}})}],{guardTimeoutMs:30,beforeEach:({signal,to})=>{
        if(to.href==='/app') return true
        return new Promise(()=>signal.addEventListener('abort',()=>{aborted=true}))
      }})
    await w.start()
    await w.open('/app')
    await w.open('/app/slow')
    const snapshot=[aborted,w.phase,location.pathname]
    await w.replace('/app')
    snapshot.push(w.phase)
    w.stop()
    return snapshot
  })
  expect(state).toEqual([true,'active','/app','active'])
})

test('Forward recovers while a Back guard is pending and ignores its late denial',async({page})=>{
  await page.route('**/catalog',route=>route.fulfill({
    contentType:'text/html',body:'<!doctype html><main></main>'
  }))
  await page.goto('/catalog')

  const catalog='/catalog?sort=name#items'
  const inbox='/inbox?filter=unread#messages'
  await page.evaluate(async({catalog,inbox})=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const started=Promise.withResolvers()
    const decision=Promise.withResolvers()
    let delayCatalog=false
    const workspace=createWorkspace(document.querySelector('main'),[
      {id:'catalog',path:'/catalog',load:async()=>({activate({root}){root.textContent='Catalog app'}})},
      {id:'inbox',path:'/inbox',load:async()=>({activate({root}){root.textContent='Inbox app'}})}
    ],{beforeEach:({to,signal})=>{
      if (!delayCatalog || to.href!==catalog) return true
      started.resolve(signal)
      return decision.promise
    }})
    window.historyGuard={
      started:async()=>{await started.promise},
      aborted:async()=>(await started.promise).aborted,
      deny:async()=>{
        delayCatalog=false
        decision.resolve(false)
        await decision.promise
      }
    }
    await workspace.start()
    await workspace.replace(catalog)
    await workspace.open(inbox)
    delayCatalog=true
  },{catalog,inbox})

  const outlet=page.locator('main')
  await expect(outlet).toHaveText('Inbox app')
  await expect(page).toHaveURL(inbox)

  await page.goBack()
  await page.evaluate(()=>window.historyGuard.started())
  await expect(page).toHaveURL(catalog)
  expect(await page.evaluate(()=>window.historyGuard.aborted())).toBe(false)

  await page.goForward()
  await expect(page).toHaveURL(inbox)
  await expect(outlet).toHaveText('Inbox app')
  expect(await page.evaluate(()=>window.historyGuard.aborted())).toBe(true)

  await page.evaluate(()=>window.historyGuard.deny())
  await expect(page).toHaveURL(inbox)
  await expect(outlet).toHaveText('Inbox app')

  await page.goBack()
  await expect(page).toHaveURL(catalog)
  await expect(outlet).toHaveText('Catalog app')
})
