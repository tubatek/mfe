import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('board isolates failures and clears all slots on session switch',async({page})=>{
  await page.goto('/board')
  const note=page.getByRole('textbox',{name:'Quick note'})
  await note.fill('private')
  await page.getByText('Complete task · 0').click()
  for(let n=0;n<3;n++){
    await page.getByText('Simulate failure').click()
    await expect(page.locator('[data-slot][data-phase=active]')).toHaveCount(2)
    await page.getByRole('button',{name:'Retry Health check'}).click()
    await expect(note).toHaveValue('private')
    await expect(page.getByText('Complete task · 1')).toBeVisible()
  }
  await page.selectOption('#tenant',{index:1})
  await expect(note).toHaveValue('')
  await expect(page.getByText('Complete task · 0')).toBeVisible()
})

test('board keyboard order, history focus, title and accessibility',async({page})=>{
  test.setTimeout(60000)
  await page.setViewportSize({width:320,height:900})
  await page.goto('/board')
  await expect(page).toHaveTitle('Board · TubaTek Lab')
  await page.locator('[data-slot=draft] input').focus()
  for(const slot of ['progress','health']){
    await page.keyboard.press('Tab')
    await expect(page.locator('[data-slot='+slot+'] button')).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button',{name:'Retry Health check'})).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('link',{name:'Contacts'}).click()
  await expect(page).toHaveTitle('Contacts · TubaTek Lab')
  await page.goBack()
  await expect(page.locator('[data-slot=health]')).toBeFocused()
  await expect(page).toHaveTitle('Board · TubaTek Lab')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
  expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([])
  await page.goForward()
  await expect(page.getByRole('link',{name:'Contacts'})).toBeFocused()
})

test('reject duplicate owners, start concurrently and dispose late widgets',async({page})=>{
  await page.goto('/board')
  const evidence=await page.evaluate(async()=>{
    const {createComposition,createWorkspace}=await import('/packages/runtime/index.js')
    const log=[]
    let release
    const gate=new Promise(done=>release=done)
    const items=['slow','broken','fast'].map(id=>({id,slot:id,label:id,async load(signal){
      log.push(id)
      if(id==='broken')throw Error()
      return {async activate(ctx){
        ctx.onDispose(()=>log.push('close '+id))
        if(id==='slow')await gate
        ctx.root.textContent=id
        return ()=>log.push('dispose '+id)
      }}
    }}))
    for(const duplicate of [{...items[0],id:'other'},{...items[0],slot:'other'}]){
      try{createComposition([...items,duplicate])}catch{log.push('duplicate')}
    }
    const outlet=document.createElement('div')
    const board=createComposition(items)
    const app=createWorkspace(outlet,[{id:'demo',path:'/board',load:async()=>board}])
    await app.start()
    await new Promise(done=>setTimeout(done,0))
    const states=Array.from(outlet.querySelectorAll('[data-slot]'),r=>[r.dataset.slot,r.dataset.phase])
    app.stop()
    release()
    await new Promise(done=>setTimeout(done,0))
    return {states,log,empty:!outlet.childElementCount}
  })
  expect(evidence).toEqual({states:[['slow','loading'],['broken','error'],['fast','active']],
    log:['duplicate','duplicate','slow','broken','fast','dispose fast','close fast','close slow','dispose slow'],empty:true})
})

test('a pending slot loader cannot activate after tenant replacement',async({page})=>{
  await page.goto('/board')
  expect(await page.evaluate(async()=>{
    const {createComposition,createWorkspace}=await import('/packages/runtime/index.js')
    const outlet=document.createElement('div')
    let release,first=true
    const activated=[]
    const board=createComposition([{id:'report',slot:'summary',label:'Report',isolation:'shadow',
      async load(){
        if(first){
          first=false
          await new Promise(done=>release=done)
        }
        return {activate({session,root}){activated.push(session.tenant);root.textContent=session.tenant}}
      }
    }])
    const app=createWorkspace(outlet,[{id:'desk',path:'/board',load:async()=>board}])
    await app.start()
    await app.switchSession({tenant:'new',locale:'en'})
    release()
    await new Promise(done=>setTimeout(done,0))
    const text=outlet.querySelector('[data-app=report]').shadowRoot.textContent
    app.stop()
    return [activated,text]
  })).toEqual([['new'],'new'])
})
