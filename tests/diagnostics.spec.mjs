import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'

test('redaction by construction, bounded trace, role and tenant replacement',async({page})=>{
  await page.goto('/board?key=private-example#secret')
  const result=await page.evaluate(async()=>{
    const {createWorkspace,createComposition}=await import('/packages/runtime/index.js')
    const sensitive='private-example'
    const board=createComposition([{id:sensitive,slot:sensitive,label:sensitive,
      load:async()=>({activate({state,events}){state.set(sensitive,sensitive);events.emit(sensitive,{token:sensitive});throw Error(sensitive)}})}])
    const app=createWorkspace(document.createElement('div'),[
      {id:sensitive,path:'/board',load:async()=>board},
      {id:'hidden',path:'/hidden',load:async()=>{throw Error(sensitive)}}
    ],{session:{tenant:sensitive,locale:sensitive,role:sensitive},beforeEach:()=>true})
    await app.start()
    const api=app.diagnostics
    await app.open('/hidden?token=private-example')
    const copy=api.snapshot()
    copy.entries[0].code=sensitive
    const raw=api.exportJSON()
    const url='/hidden?token=private-example'
    for(let i=0;i<70;i++)await app.open(url)
    const full=api.snapshot()
    await app.switchSession({tenant:sensitive,role:'reviewer',locale:'en'})
    const afterRole=api.snapshot()
    await app.open('/board')
    await app.switchSession({tenant:'another',role:'reviewer',locale:'en'})
    const afterTenant=api.snapshot()
    app.stop()
    return {raw,full,afterRole,afterTenant,stopped:api.snapshot()}
  })
  expect(JSON.stringify(result)).not.toMatch(/private-example|secret|hidden|token|board|reviewer|another|https?:|stack/i)
  const entries=JSON.parse(result.raw).entries
  for(const e of entries){
    expect(Object.keys(e).sort()).toEqual(['code','index','ms','parent','span'])
    for(const k of ['index','ms','parent','span'])expect(Number.isSafeInteger(e[k]) && e[k]>=0).toBe(true)
  }
  expect(entries.some(e=>e.parent>0 && e.code==='activate.error')).toBe(true)
  expect(entries.map(e=>e.code)).toEqual(expect.arrayContaining(['guard.allow','dispose','load.error']))
  expect(result.full.entries).toHaveLength(256)
  expect(result.full.dropped).toBeGreaterThan(0)
  for(const snapshot of [result.afterRole,result.afterTenant]){
    expect(snapshot.dropped).toBe(0)
    expect(snapshot.entries[0].span).toBe(1)
    expect(snapshot.entries.filter(e=>e.code==='guard.allow')).toHaveLength(1)
  }
  expect(result.stopped.entries).toEqual([])
})

for(const boundary of ['session switch','stop']){
  test(`late activation failure leaves diagnostics unchanged after ${boundary}`,async({page})=>{
    await page.route('**/reports',route=>route.fulfill({
      contentType:'text/html',body:'<!doctype html><main></main>'
    }))
    await page.goto('/reports')
    const result=await page.evaluate(async boundary=>{
      const {createWorkspace}=await import('/packages/runtime/index.js')
      const outlet=document.querySelector('main')
      const previousTenant='fixture-previous-tenant'
      const currentTenant='fixture-current-tenant'
      let resolveActivationEntry,rejectActivation,previousSignal
      const entered=new Promise(resolve=>{resolveActivationEntry=resolve})
      const workspace=createWorkspace(outlet,[{
        id:'reports',path:'/reports',
        load:async()=>({
          activate({root,session,signal}){
            if(session.tenant===currentTenant){
              root.textContent='Current reports'
              return
            }
            previousSignal=signal
            return new Promise((_,reject)=>{
              rejectActivation=reject
              resolveActivationEntry()
            })
          }
        })
      }],{
        session:{tenant:previousTenant,locale:'en',role:'reader'},
        beforeEach:()=>true
      })
      const capture=()=>({
        snapshot:workspace.diagnostics.snapshot(),
        exported:workspace.diagnostics.exportJSON()
      })
      const pending=workspace.start()
      try{
        await entered
        const previous=capture()
        if(boundary==='session switch'){
          await workspace.switchSession({tenant:currentTenant,locale:'en',role:'reviewer'})
        }else{
          workspace.stop()
        }
        const before=capture()
        const currentView=outlet.firstElementChild
        rejectActivation(new Error('fixture-late-activation-failure'))
        await pending
        return {
          previous,before,after:capture(),aborted:previousSignal.aborted,
          phase:workspace.phase,tenant:workspace.session.tenant,route:workspace.route?.href??null,
          sameView:outlet.firstElementChild===currentView,text:outlet.textContent,
          empty:outlet.childNodes.length===0
        }
      }finally{
        workspace.stop()
      }
    },boundary)

    expect(result.previous.snapshot.entries.map(entry=>entry.code)).toEqual(['guard.allow','load','activate'])
    expect(result.aborted).toBe(true)
    expect(result.after).toEqual(result.before)
    for(const {snapshot,exported} of [result.previous,result.before,result.after]){
      expect(JSON.parse(exported)).toEqual(snapshot)
      expect(exported).not.toMatch(/fixture-previous-tenant|fixture-current-tenant|fixture-late-activation-failure/i)
    }
    if(boundary==='session switch'){
      expect(result.before.snapshot.entries.map(entry=>entry.code)).toEqual(['guard.allow','load','activate','active'])
      expect(result.before.snapshot.entries.map(entry=>entry.span)).toEqual([1,2,2,2])
      expect(result).toMatchObject({
        phase:'active',tenant:'fixture-current-tenant',route:'/reports',sameView:true,text:'Current reports'
      })
    }else{
      expect(result.before.snapshot).toEqual({schema:1,dropped:0,entries:[]})
      expect(result).toMatchObject({phase:'stopped',route:null,empty:true})
    }
  })
}

test('Lab inspects slots, dependency graph, guard, disposal and exports safe JSON',async({page},info)=>{
  await page.goto('/board?token=private-example#secret')
  await expect(page.locator('#graph')).toContainText('Projects → vue')
  await page.getByRole('textbox',{name:'Quick note'}).fill('do-not-export')
  await page.getByText('Simulate failure').click()
  await expect(page.locator('#slot-status')).toContainText('Health · error')
  await expect(page.locator('#last-error')).toHaveText('runtime.error')
  await page.getByRole('button',{name:'Retry Health check'}).click()
  await expect(page.locator('#slot-status')).toContainText('Health · active')
  await page.getByRole('link',{name:/North only/}).click()
  await expect(page.locator('#guard-status')).toHaveText('guard.allow')
  await expect(page.locator('#disposals')).not.toHaveText('0')
  await page.selectOption('#tenant','south')
  await expect(page.locator('#guard-status')).toHaveText('guard.deny')
  await page.getByRole('link',{name:'Board'}).click()
  await expect(page.locator('#slot-status')).toContainText('Health · active')
  await page.getByRole('textbox',{name:'Quick note'}).fill('do-not-export')
  await page.getByText('Simulate failure').click()
  await expect(page.locator('#slot-status')).toContainText('Health · error')
  await page.locator('.diagnostics').screenshot({path:info.outputPath('diagnostics.png')})
  const pending=page.waitForEvent('download')
  await page.locator('#export-trace').click()
  const file=await pending
  expect(file.suggestedFilename()).toBe('tubatek-trace.json')
  const text=readFileSync(await file.path(),'utf8')
  expect(text).not.toMatch(/south|north|board|private-example|do-not-export|viewer|secret|token|https?:|health|guard.allow/i)
  expect(JSON.parse(text).entries.map(e=>e.code)).toEqual(expect.arrayContaining(['guard.deny','runtime.error','dispose']))
  await page.locator('#clear').click()
  await expect(page.locator('#buffer')).toHaveText('0 / 256 · 0 dropped')
  await page.getByRole('button',{name:'Retry Health check'}).click()
  await expect(page.locator('#buffer')).not.toHaveText('0 / 256 · 0 dropped')
})
