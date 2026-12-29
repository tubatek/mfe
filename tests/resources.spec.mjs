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
