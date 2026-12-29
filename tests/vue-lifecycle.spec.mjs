import {test,expect} from '@playwright/test'

test.beforeEach(async({page})=>{
  await page.goto('/unknown')
  await expect(page.locator('#phase')).toHaveText('missing')
  await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const {defineVueApplication}=await import('/packages/vue/index.js')
    const {h,inject,onUnmounted,ref}=await import('vue')
    Object.assign(window,{defineVueApplication,h,inject,onUnmounted,ref})
    window.make=(module,tenant='alpha')=>{
      const outlet=document.createElement('main')
      document.body.append(outlet)
      const w=createWorkspace(outlet,[{id:'sample',path:'/',fallback:true,load:async()=>module}],
        {session:{tenant,locale:'en'}})
      return {w,outlet}
    }
  })
})

test('Vue plugins, isolated mounts, reuse, tenant replacement and cleanup order',async({page})=>{
  const result=await page.evaluate(async()=>{
    const log=[]
    const routes=new WeakMap()
    const module=defineVueApplication({
      component:{setup(){
        const name=inject('name'),path=inject('path')
        onUnmounted(()=>log.push('unmount '+name))
        return ()=>h('p',name+path.value)
      }},
      async setup(app,ctx){
        const name=ctx.session.tenant,path=ref(ctx.route.href)
        routes.set(app,path)
        app.use({install(instance){instance.provide('name',name)}})
        app.provide('path',path)
        return ()=>log.push('release '+name)
      },
      update(app,ctx){routes.get(app).value=ctx.route.href}
    })
    const a=make(module),b=make(module,'beta')
    history.replaceState(null,'','/base')
    await Promise.all([a.w.start(),b.w.start()])
    const el=a.outlet.querySelector('p')
    await a.w.open('/next')
    const first=[a.outlet.textContent,b.outlet.textContent,a.outlet.querySelector('p')===el]
    await a.w.switchSession({tenant:'gamma',locale:'en'})
    const second=a.outlet.textContent
    a.w.stop();b.w.stop()
    return {first,second,log}
  })
  expect(result).toEqual({first:['alpha/next','beta/base',true],second:'gamma/next',
    log:['unmount alpha','release alpha','unmount gamma','release gamma','unmount beta','release beta']})
})

test('late async setup never mounts after cancellation and releases exactly once',async({page})=>{
  expect(await page.evaluate(async()=>{
    let resume,started
    const ready=new Promise(resolve=>{started=resolve})
    const log=[]
    const {w,outlet}=make(defineVueApplication({
      component:{mounted(){log.push('mounted')},render(){return null}},
      async setup(app,ctx){
        ctx.onDispose(()=>log.push('early'))
        await new Promise(resolve=>{resume=resolve;started()})
        return ()=>log.push('late')
      }
    }))
    const run=w.start()
    await ready
    w.stop()
    resume()
    await run
    return [log,w.phase,outlet.childElementCount]
  })).toEqual([['early','late'],'stopped',0])
})

test('failed setup cleans partial resources and retry uses a fresh instance',async({page})=>{
  await page.evaluate(async()=>{
    window.apps=new Set()
    window.released=0
    window.sample=make(defineVueApplication({
      component:{render:()=>h('p','Ready')},
      setup(app,ctx){
        apps.add(app)
        ctx.onDispose(()=>released++)
        if(apps.size===1)throw Error('setup')
      }
    }))
    await sample.w.start()
  })
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>sample.outlet.textContent)).toBe('Ready')
  expect(await page.evaluate(()=>{sample.w.stop();return [apps.size,released]})).toEqual([2,2])
})

test('plugin error handlers still notify host on render failure',async({page})=>{
  expect(await page.evaluate(async()=>{
    let handled=0,release=0
    const {w}=make(defineVueApplication({
      component:{render(){throw Error('render')}},
      setup(app){app.config.errorHandler=()=>handled++;return ()=>release++}
    }))
    await w.start()
    return [handled,release,w.phase]
  })).toEqual([1,1,'error'])
})

test('1000 Vue mounts release every app and plugin',async({page})=>{
  test.setTimeout(90000)
  expect(await page.evaluate(async()=>{
    let mounts=0,unmounts=0,cleanups=0
    const {w}=make(defineVueApplication({
      component:{mounted(){mounts++},unmounted(){unmounts++},render:()=>h('span','test')},
      setup(){return ()=>cleanups++}
    }))
    await w.start()
    // Exercise the mount cycle without flooding the browser history API.
    for(let i=1;i<1000;i++)await w.sync()
    w.stop()
    return [mounts,unmounts,cleanups]
  })).toEqual([1000,1000,1000])
})
