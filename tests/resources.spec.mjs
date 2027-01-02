import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function setup(page) {
  await page.goto('/unknown')
  await expect(page.locator('#phase')).toHaveText('missing')
}

test('conflicting selectors stay local, inherit tokens and preserve host styles',async({page})=>{
  await setup(page)
  const result=await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const outer=document.createElement('div')
    document.body.append(outer)
    outer.innerHTML='<span class="collision">Host</span><div></div><div></div>'
    const sheet=new CSSStyleSheet()
    sheet.replaceSync('.collision{color:rgb(10, 20, 30)}')
    document.adoptedStyleSheets=[...document.adoptedStyleSheets,sheet]
    const children=[...outer.children]
    const active=[]
    const views=[]
    for(const [i,isolation] of ['scoped','shadow'].entries()){
      const w=createWorkspace(children[i+1],[{id:'probe',path:'/unknown',isolation,
        styles:'.collision{color:rgb('+(i+1)+', 2, 3);background:var(--action)}',
        load:async()=>({activate({root}){
          root.innerHTML='<span class="collision">App</span>'
          views.push(root.firstChild)
        }})}])
      await w.start()
      active.push(w)
    }
    const colors=()=>[children[0],...views].map(node=>getComputedStyle(node).color)
    const light=views.map(node=>getComputedStyle(node).backgroundColor)
    document.body.dataset.theme='dark'
    const dark=views.map(node=>getComputedStyle(node).backgroundColor)
    const before=colors()
    active.forEach(w=>w.stop())
    return {before,light,dark,host:getComputedStyle(children[0]).color,
      remaining:document.adoptedStyleSheets.length}
  })
  expect(result.before).toEqual(['rgb(10, 20, 30)','rgb(1, 2, 3)','rgb(2, 2, 3)'])
  expect(result.light).toEqual(['rgb(22, 91, 73)','rgb(22, 91, 73)'])
  expect(result.dark[0]).toBe(result.dark[1])
  expect(result.dark[0]).not.toBe(result.light[0])
  expect(result.host).toBe(result.before[0])
  expect(result.remaining).toBe(1)
})

test('Vue shadow dialog supports keyboard, focus return and teardown on history navigation',async({page})=>{
  test.setTimeout(60000)
  await page.goto('/contacts')
  await page.getByRole('link',{name:'Projects',exact:true}).click()
  await expect(page.locator('#isolation')).toHaveText('shadow')
  const opener=page.getByRole('button',{name:'Sprint details'})
  const dialog=page.getByRole('dialog',{name:'Sprint details'})
  await opener.press('Enter')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button')).toBeFocused()
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
  expect(axe.violations.map(v=>v.id)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await opener.press('Enter')
  await dialog.getByRole('button').click()
  await expect(opener).toBeFocused()
  await opener.press('Enter')
  await expect(dialog).toBeVisible()
  await page.goBack()
  await expect(page.locator('#isolation')).toHaveText('scoped')
  await expect(dialog).toHaveCount(0)
  await page.getByRole('searchbox').fill('Linh')
  await expect(page.locator('#outlet tbody tr')).toHaveCount(1)
})

for(const transition of ['switch session','stop workspace']){
  test(`${transition} releases an open shadow dialog and leaves the adjacent workspace usable`,async({page})=>{
    await page.route('**/dialog-fixture',route=>route.fulfill({contentType:'text/html',body:
      '<!doctype html><button>Host control</button><div id="adjacent"></div><div id="primary"></div>'
    }))
    await page.goto('/dialog-fixture')
    await page.evaluate(async()=>{
      const {createWorkspace}=await import('/packages/runtime/index.js')
      const path='/dialog-fixture'
      const keyPresses={first:0,second:0}
      // An aborted callback can be silent even if its native listener is still registered.
      const keyboardTarget=document.body
      const registered=new Set()
      const add=keyboardTarget.addEventListener.bind(keyboardTarget)
      const remove=keyboardTarget.removeEventListener.bind(keyboardTarget)
      keyboardTarget.addEventListener=(type,listener,options)=>{
        add(type,listener,options)
        if(type==='keydown') registered.add(listener)
      }
      keyboardTarget.removeEventListener=(type,listener,options)=>{
        remove(type,listener,options)
        if(type==='keydown') registered.delete(listener)
      }
      let primaryView
      const adjacent=createWorkspace(document.querySelector('#adjacent'),[{id:'adjacent',path,
        isolation:'shadow',load:async()=>({activate({root,resources}){
          const button=root.appendChild(document.createElement('button'))
          let actions=0
          button.textContent='Adjacent actions: 0'
          resources.listen(button,'click',()=>{button.textContent=`Adjacent actions: ${++actions}`})
        }})}])
      const session={tenant:'first',role:'reader',locale:'en'}
      const primary=createWorkspace(document.querySelector('#primary'),[{id:'primary',path,
        isolation:'shadow',load:async()=>({activate({root,resources,session}){
          const opener=root.appendChild(document.createElement('button'))
          opener.textContent=`Open details for ${session.tenant}`
          const dialog=resources.dialog('Details')
          const close=dialog.appendChild(document.createElement('button'))
          close.textContent='Close details'
          resources.listen(opener,'click',()=>dialog.showModal())
          resources.listen(close,'click',()=>dialog.close())
          resources.listen(keyboardTarget,'keydown',event=>{if(event.key==='ArrowRight') keyPresses[session.tenant]++})
          primaryView={opener,dialog,resources}
        }})}],{session})
      await adjacent.start()
      await primary.start()
      window.dialogFixture={
        keyboardState:()=>({keyPresses,registrations:registered.size}),
        async teardown(transition){
          const {opener,dialog,resources}=primaryView
          const shadow=dialog.getRootNode()
          if(transition==='switch session') await primary.switchSession({...session,tenant:'second'})
          else primary.stop()
          return {
            dialogOpen:dialog.open,dialogRemoved:dialog.parentNode===null,
            openerConnected:opener.isConnected,oldShadowFocused:shadow.activeElement!==null,
            resources:resources.count,phase:primary.phase,adjacentPhase:adjacent.phase
          }
        }
      }
    })

    const adjacent=page.locator('#adjacent').getByRole('button',{name:/Adjacent actions/})
    await adjacent.focus()
    await page.keyboard.press('Enter')
    await expect(adjacent).toHaveText('Adjacent actions: 1')
    const originalAdjacent=await adjacent.elementHandle()
    const primary=page.locator('#primary')
    const opener=primary.getByRole('button',{name:'Open details for first'})
    const dialog=primary.getByRole('dialog',{name:'Details'})
    await opener.focus()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button',{name:'Close details'})).toBeFocused()
    await page.keyboard.press('ArrowRight')
    expect(await page.evaluate(()=>window.dialogFixture.keyboardState())).toEqual({
      keyPresses:{first:1,second:0},registrations:1
    })

    expect(await page.evaluate(transition=>window.dialogFixture.teardown(transition),transition)).toEqual({
      dialogOpen:false,dialogRemoved:true,openerConnected:false,oldShadowFocused:false,resources:0,
      phase:transition==='switch session'?'active':'stopped',adjacentPhase:'active'
    })
    await expect(dialog).toHaveCount(0)
    await expect(opener).toHaveCount(0)
    if(transition==='switch session'){
      await expect(primary.getByRole('button',{name:'Open details for second'})).toBeVisible()
    } else await expect(primary).toBeEmpty()
    expect(await adjacent.evaluate((button,original)=>button===original,originalAdjacent)).toBe(true)
    await expect(adjacent).toHaveText('Adjacent actions: 1')
    const host=page.getByRole('button',{name:'Host control'})
    await host.focus()
    await expect(host).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(adjacent).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(adjacent).toBeFocused()
    await page.keyboard.press('ArrowRight')
    expect(await page.evaluate(()=>window.dialogFixture.keyboardState())).toEqual({
      keyPresses:{first:1,second:transition==='switch session'?1:0},
      registrations:transition==='switch session'?1:0
    })
    await page.keyboard.press('Enter')
    await expect(adjacent).toHaveText('Adjacent actions: 2')
  })
}

test('failed activation cleans partial resources, late handles and one-shot registrations',async({page})=>{
  await setup(page)
  expect(await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const output=document.createElement('main')
    let saved,disposals=0,calls=0
    const workspace=createWorkspace(output,[{id:'bad',path:'/unknown',isolation:'scoped',
      styles:'p{color:red}',load:async()=>({async activate({resources:r}){
        saved=r
        const release=r.listen(window,'test',()=>calls++)
        release(); release()
        await new Promise(resolve=>r.timeout(resolve,0))
        await new Promise(resolve=>r.frame(resolve))
        await r.task(async()=>true)
        if(r.count!==1) throw Error('one-shot leak')
        r.observe({disconnect(){disposals++}})
        r.observe({disconnect(){throw Error('fixture')}})
        r.dialog('Failure fixture')
        throw Error('failed')
      }})}])
    await workspace.start()
    window.dispatchEvent(new Event('test'))
    let refused=false
    try{saved.interval(()=>{},50)}catch{refused=true}
    saved.observe({disconnect(){disposals++}})
    const result=[workspace.phase,saved.count,document.adoptedStyleSheets.length,disposals,calls,refused]
    workspace.stop()
    return result
  })).toEqual(['error',0,0,2,0,true])
})

test('1000 full mounts and unmounts release native resources and stale work',async({page,browserName},info)=>{
  test.setTimeout(120000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await setup(page)
  const cdp=browserName==='chromium' ? await page.context().newCDPSession(page) : null
  async function sample(){
    if(!cdp) return null
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    await cdp.send('HeapProfiler.collectGarbage')
    await cdp.send('HeapProfiler.collectGarbage')
    const {nodes,jsEventListeners}=await cdp.send('Memory.getDOMCounters')
    const {usedSize}=await cdp.send('Runtime.getHeapUsage')
    return {nodes,jsEventListeners,usedSize}
  }
  await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const {loader}=await import('/packages/runtime/loader.js')
    const apps=[loader('contacts'),loader('projects')]
    const outlet=document.createElement('main')
    document.body.append(outlet)
    window.exercise=async turns=>{
      const sheets=document.adoptedStyleSheets.length
      let stale=0,aborted=0,mounts=0,removed=0,disconnects=0,events=0
      const timers=new Set(),frames=new Set()
      const native={}
      for(const [add,clear,set] of [['setInterval','clearInterval',timers],['setTimeout','clearTimeout',timers],
          ['requestAnimationFrame','cancelAnimationFrame',frames]]){
        native[add]=window[add]
        native[clear]=window[clear]
        window[add]=(...args)=>{const id=native[add].apply(window,args);set.add(id);return id}
        window[clear]=id=>{set.delete(id);native[clear].call(window,id)}
      }
      try {
        for(let i=0;i<turns;i++){
          const vue=i%2===1
          let r,root,modal,job,tree
          const w=createWorkspace(outlet,[{id:vue?'projects':'contacts',path:'/unknown',
            isolation:vue?'shadow':'scoped',styles:'h2{color:var(--action)}',
            async load(signal){
              const module=await apps[Number(vue)](signal)
              return {async activate(ctx){
                root=ctx.root
                r=ctx.resources
                r.interval(()=>stale++,60000)
                r.timeout(()=>stale++,60000)
                r.frame(()=>stale++)
                r.listen(window,'tt-check',()=>events++)
                const observer=new MutationObserver(()=>stale++)
                observer.observe(outlet,{attributes:true,attributeFilter:['data-probe']})
                r.observe({disconnect(){observer.disconnect();disconnects++}})
                job=r.task(signal=>new Promise(resolve=>signal.addEventListener('abort',()=>{
                  aborted++
                  resolve('late')
                },{once:true}))).then(()=>stale++,error=>{if(error.name!=='AbortError')throw error})
                const dispose=await module.activate(ctx)
                mounts++
                return ()=>{dispose?.();removed++}
              }}
            }}])
          await w.start()
          if (w.phase!=='active' || !root.querySelector('h2') || outlet.childElementCount!==1)
            throw Error('Activation failed at '+i)
          tree=root.getRootNode()
          modal=r.dialog('Test overlay')
          modal.showModal()
          window.dispatchEvent(new Event('tt-check'))
          if(!modal.open || r.count!==8 || events!==i+1) throw Error('Resource acquisition failed at '+i)
          w.stop()
          outlet.dataset.probe=String(i)
          window.dispatchEvent(new Event('tt-check'))
          await job
          if (outlet.childElementCount || root.isConnected || root.__vue_app__ || modal.open || modal.parentNode ||
              r.count || timers.size || frames.size || w.listeners || events!==i+1 || stale ||
              tree.adoptedStyleSheets.length!==(vue?0:sheets) || document.adoptedStyleSheets.length!==sheets)
            throw Error('Residual resource at '+i+' '+JSON.stringify({events,stale,timers:timers.size,frames:frames.size}))
        }
      } finally {Object.assign(window,native)}
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      return {mounts,removed,aborted,disconnects,events,stale}
    }
  })
  await page.evaluate(()=>window.exercise(30))
  const before=await sample()
  const totals=await page.evaluate(()=>window.exercise(1000))
  const after=await sample()
  console.log('mount report',browserName,JSON.stringify({before,after,totals}))
  await info.attach('mount-report',{body:JSON.stringify({before,after,totals}),contentType:'application/json'})
  expect(totals).toEqual({mounts:1000,removed:1000,aborted:1000,disconnects:1000,events:1000,stale:0})
  expect(errors).toEqual([])
  if(cdp){
    expect(after.nodes).toBeLessThanOrEqual(before.nodes+10)
    expect(after.jsEventListeners).toBeLessThanOrEqual(before.jsEventListeners)
    expect(after.usedSize).toBeLessThan(before.usedSize+2*1024*1024)
  }
})
