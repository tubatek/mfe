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

test('late Vue callbacks cannot overwrite the view after switching away and back',async({page})=>{
  const result=await page.evaluate(async()=>{
    const target=new EventTarget()
    const log=[]
    const callbacks=[]
    // A consumer-owned result shared by successive mounts makes stale writes visible.
    const value=ref('waiting')
    const {w,outlet}=make(defineVueApplication({
      component:{setup(){
        const name=inject('name')
        log.push('mount '+name)
        onUnmounted(()=>log.push('unmount '+name))
        return ()=>h('p',name+': '+value.value)
      }},
      setup(app,ctx){
        const name=ctx.session.tenant+'-'+(callbacks.length+1)
        app.provide('name',name)
        const listener=()=>log.push('event '+name)
        target.addEventListener('pulse',listener)
        ctx.onDispose(()=>{
          target.removeEventListener('pulse',listener)
          log.push('release '+name)
        })

        let finish
        // This promise deliberately ignores cancellation.
        const pending=new Promise(resolve=>{finish=resolve})
        const hostProbe=pending.then(()=>{
          try {
            const off=ctx.resources.listen(target,'pulse',()=>{})
            off()
            return 'allowed'
          } catch (error) {
            return error.name
          }
        })
        const applyResult=pending.then(result=>{
          if (ctx.signal.aborted) return
          value.value=result
        })
        callbacks.push({finish,hostProbe,applyResult,fail:ctx.fail})
        if (ctx.session.tenant==='beta') throw Error('setup')
      }
    }))

    await w.start()
    const first=outlet.querySelector('p')
    const initial=first?.textContent
    const alpha={tenant:'alpha',locale:'en'}
    await w.switchSession({tenant:'beta',locale:'en'})
    const failed=w.phase
    await w.switchSession(alpha)
    const current=outlet.querySelector('p')

    const [old,failedSetup,live]=callbacks
    live.finish('current result')
    const liveAccess=await live.hostProbe
    await live.applyResult
    const before=outlet.textContent

    // Probe host APIs separately from the consumer's post-await signal check.
    old.fail()
    failedSetup.fail()
    old.finish('stale result from unmount')
    failedSetup.finish('stale result from setup')
    const staleAccess=await Promise.all([old.hostProbe,failedSetup.hostProbe])
    await Promise.all([old.applyResult,failedSetup.applyResult])

    target.dispatchEvent(new Event('pulse'))
    const after=outlet.textContent
    const sameView=current===outlet.querySelector('p')
    const replaced=first!==current && !first?.isConnected
    const active=w.phase
    w.stop()
    target.dispatchEvent(new Event('pulse'))
    return {initial,failed,before,after,sameView,replaced,active,liveAccess,staleAccess,
      log,stopped:w.phase,remaining:outlet.childElementCount}
  })

  expect(result).toEqual({
    initial:'alpha-1: waiting',failed:'error',
    before:'alpha-3: current result',after:'alpha-3: current result',
    sameView:true,replaced:true,active:'active',liveAccess:'allowed',
    staleAccess:['AbortError','AbortError'],
    log:['mount alpha-1','unmount alpha-1','release alpha-1','release beta-2',
      'mount alpha-3','event alpha-3','unmount alpha-3','release alpha-3'],
    stopped:'stopped',remaining:0
  })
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
