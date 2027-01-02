import {test,expect} from '@playwright/test'

test('fast switches do not flash, slow ones preserve height and cancel on supersession',async({page})=>{
  await page.goto('/unknown')
  const result=await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const node=document.body.appendChild(document.createElement('div'))
    const labels=[]
    const observer=new MutationObserver(events=>{
      for(const e of events)for(const child of e.addedNodes)
        if(child.nodeType===3 || child.role==='status')labels.push(child.textContent)
    })
    const fast={activate({root}){root.style.height='180px';root.textContent='ready'}}
    let resolve
    const w=createWorkspace(node,[
      {id:'first',path:'/unknown',load:async()=>fast},
      {id:'second',path:'/second',load:async()=>fast},
      {id:'slow',path:'/slow',load:()=>new Promise(done=>{resolve=done})}
    ])
    await w.start()
    observer.observe(node,{childList:true,subtree:true})
    await w.open('/second')
    const quick=labels.slice()
    const before=node.offsetHeight
    const pending=w.open('/slow')
    await new Promise(r=>setTimeout(r,220))
    const spinner=node.querySelector('[role=status]')
    const slow=[node.textContent,node.offsetHeight,spinner?.getAttribute('aria-label'),spinner?.firstChild.getAnimations().length]
    await w.open('/second')
    resolve(fast)
    await pending
    const final=[node.textContent,node.querySelector('[role=status]'),spinner?.firstChild.getAnimations().length]
    observer.disconnect()
    w.stop()
    return {quick,before,slow,final}
  })
  expect(result.quick).toEqual([])
  expect(result.before).toBe(180)
  expect(result.slow).toEqual(['',180,'Loading',1])
  expect(result.final).toEqual(['ready',null,0])
})

test('switching sessions clears pending navigation and ignores its late load',async({page})=>{
  await page.route('**/overview',route=>route.fulfill({
    contentType:'text/html',body:'<!doctype html><main></main>'
  }))
  await page.goto('/overview')
  await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const outlet=document.querySelector('main')
    const overview={activate({root,session}){root.textContent='Overview for '+session.tenant}}
    let signal,resolveReport,reportActivations=0
    const workspace=createWorkspace(outlet,[
      {id:'overview',path:'/overview',load:async()=>overview},
      {id:'report',path:'/report',load:loadSignal=>{
        signal=loadSignal
        return new Promise(resolve=>{resolveReport=resolve})
      }}
    ],{
      session:{tenant:'first',role:'reader',locale:'en'},
      beforeEach:({to,session})=>to.app==='report' && session.role!=='reader' ? '/overview' : true
    })
    await workspace.start()
    const pending=workspace.open('/report')
    window.switchWorkspaceSession=async()=>{
      const placeholder=outlet.querySelector('[data-mfe-pending]')
      await workspace.switchSession({tenant:'second',role:'viewer',locale:'en'})
      return {aborted:signal.aborted,detached:!placeholder.isConnected}
    }
    window.completePreviousLoad=async()=>{
      const current=outlet.firstElementChild
      resolveReport({activate({root}){reportActivations++;root.textContent='Old report'}})
      await pending
      return {reportActivations,sameView:outlet.firstElementChild===current,phase:workspace.phase}
    }
  })
  const outlet=page.locator('main')
  const loading=outlet.getByRole('status',{name:'Loading'})
  await expect(loading).toBeVisible()
  await expect(page).toHaveURL(/\/report$/)

  expect(await page.evaluate(()=>window.switchWorkspaceSession())).toEqual({aborted:true,detached:true})
  await expect(page).toHaveURL(/\/overview$/)
  await expect(outlet).toHaveText('Overview for second')
  await expect(loading).toHaveCount(0)

  expect(await page.evaluate(()=>window.completePreviousLoad())).toEqual({
    reportActivations:0,sameView:true,phase:'active'
  })
  await expect(page).toHaveURL(/\/overview$/)
  await expect(outlet).toHaveText('Overview for second')
  await expect(outlet.locator('[data-mfe-pending]')).toHaveCount(0)
  await expect(loading).toHaveCount(0)
})

test('reduced motion, first load, error, retry and stop',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/unknown')
  await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const node=document.body.appendChild(document.createElement('div'))
    node.id='pending-test'
    const w=createWorkspace(node,[{id:'first',path:'/unknown',
      load:()=>new Promise((_,reject)=>{window.rejectLoad=reject})}])
    window.stopWorkspace=()=>w.stop()
    void w.start()
  })
  const outlet=page.locator('#pending-test')
  const status=outlet.getByRole('status',{name:'Loading'})
  await expect(status).toBeVisible()
  expect(await status.evaluate(el=>el.firstChild.getAnimations().length)).toBe(0)
  await page.evaluate(()=>window.rejectLoad(new Error('fixture')))
  await expect(outlet).toContainText('App unavailable')
  await expect(status).toHaveCount(0)
  await outlet.getByRole('button',{name:'Retry'}).click()
  await expect(status).toBeVisible()
  await page.evaluate(()=>window.stopWorkspace())
  await expect(outlet).toBeEmpty()
})

test('a scrolled workspace keeps its place and shows feedback inside the viewport',async({page})=>{
  // The Lab above the fixture resizes asynchronously and triggers scroll anchoring in WebKit.
  await page.route('**/unknown',route=>route.fulfill({
    contentType:'text/html',body:'<!doctype html><html><body></body></html>'
  }))
  await page.goto('/unknown')
  await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const node=document.body.appendChild(document.createElement('div'))
    node.id='deep-navigation'
    const w=createWorkspace(node,[
      {id:'tall',path:'/unknown',load:async()=>({activate({root}){root.style.height='400vh'}})},
      {id:'later',path:'/later',load:()=>new Promise(()=>{})}
    ])
    await w.start()
    window.scrollTo(0,node.offsetTop+innerHeight*2)
    window.previousScroll=scrollY
    window.previousHeight=node.offsetHeight
    window.stopWorkspace=()=>w.stop()
    void w.open('/later')
  })
  await expect(page.locator('#deep-navigation [role=status] span')).toBeInViewport()
  expect(await page.locator('#deep-navigation').evaluate(node=>node.offsetHeight===window.previousHeight)).toBe(true)
  expect(await page.evaluate(()=>scrollY===window.previousScroll && scrollY>innerHeight)).toBe(true)
  await page.evaluate(()=>window.stopWorkspace())
})

test('slow widget has independent feedback until activation finishes',async({page})=>{
  await page.goto('/unknown')
  await page.evaluate(async()=>{
    const {createComposition,createWorkspace}=await import('/packages/runtime/index.js')
    const board=createComposition(['fast','slow'].map(id=>({id,slot:id,label:id,load:async()=>({
      async activate({root}){
        if(id==='slow')await new Promise(resolve=>{window.finishWidget=resolve})
        root.textContent='ready'
      }
    })})))
    const node=document.body.appendChild(document.createElement('div'))
    node.id='widgets'
    const w=createWorkspace(node,[{id:'board',path:'/unknown',load:async()=>board}])
    await w.start()
    window.stopWorkspace=()=>w.stop()
  })
  await expect(page.locator('#widgets [data-slot=slow] [role=status]')).toBeVisible()
  await expect(page.locator('#widgets [data-slot=fast]')).toContainText('ready')
  await page.evaluate(()=>window.finishWidget())
  await expect(page.locator('#widgets [data-slot=slow]')).toContainText('ready')
  await expect(page.locator('#widgets [role=status]')).toHaveCount(0)
  await page.evaluate(()=>window.stopWorkspace())
})

for (const transition of ['session switch', 'workspace stop']) {
  test(`a slow widget cannot restore its view or move focus after a ${transition}`, async ({page}) => {
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.route('**/board', route => route.fulfill({
      contentType:'text/html',
      body:'<!doctype html><button>Workspace controls</button><main></main>'
    }))
    await page.goto('/board')
    await page.evaluate(async () => {
      const {createComposition,createWorkspace}=await import('/packages/runtime/index.js')
      const outlet=document.querySelector('main')
      const activations=new Map()
      const board=createComposition([{
        id:'summary',slot:'summary',label:'Summary',load:async () => ({
          async activate({root,session,signal}) {
            const activation=Promise.withResolvers()
            const disposed=Promise.withResolvers()
            activations.set(session.tenant,{activation,disposed,signal})
            await activation.promise
            root.textContent='Summary for '+session.tenant
            return () => disposed.resolve()
          }
        })
      }])
      const session=tenant => ({tenant,role:'reader',locale:'en'})
      const workspace=createWorkspace(outlet,[{id:'board',path:'/board',load:async () => board}],{
        session:session('first')
      })
      await workspace.start()
      window.widgetTest={
        async teardown(transition) {
          const region=outlet.querySelector('[data-slot=summary]')
          const placeholder=region.querySelector('[data-mfe-pending]')
          const [animation]=placeholder.querySelector('span').getAnimations()
          if(transition==='session switch') await workspace.switchSession(session('second'))
          else workspace.stop()
          return {
            aborted:activations.get('first').signal.aborted,
            regionDetached:!region.isConnected,
            placeholderRemoved:placeholder.parentNode===null,
            animationState:animation.playState
          }
        },
        async finishPreviousWidget() {
          const previous=activations.get('first')
          previous.activation.resolve()
          await previous.disposed.promise
          return workspace.phase
        },
        finishCurrentWidget() {
          activations.get('second').activation.resolve()
        }
      }
    })

    const outlet=page.locator('main')
    const loading=outlet.getByRole('status',{name:'Loading'})
    const controls=page.getByRole('button',{name:'Workspace controls'})
    await expect(loading).toBeVisible()
    expect(await page.evaluate(transition => window.widgetTest.teardown(transition),transition)).toEqual({
      aborted:true,regionDetached:true,placeholderRemoved:true,animationState:'idle'
    })

    if(transition==='session switch') await expect(loading).toBeVisible()
    else await expect(outlet).toBeEmpty()
    await controls.focus()

    expect(await page.evaluate(() => window.widgetTest.finishPreviousWidget())).toBe(
      transition==='session switch'?'active':'stopped'
    )
    await expect(controls).toBeFocused()
    await expect(outlet).not.toContainText('Summary for first')

    if(transition==='session switch') {
      await expect(loading).toBeVisible()
      await page.evaluate(() => window.widgetTest.finishCurrentWidget())
      await expect(outlet).toContainText('Summary for second')
      await expect(loading).toHaveCount(0)
      await expect(controls).toBeFocused()
    } else {
      await expect(outlet).toBeEmpty()
      await expect(loading).toHaveCount(0)
    }
  })
}
