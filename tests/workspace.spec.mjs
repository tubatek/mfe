import { test, expect } from '@playwright/test'

test('deep links, back/forward, app state and refresh', async ({ page }) => {
  await page.goto('/projects/42')
  const root = page.locator('#outlet')
  await expect(root).toContainText('/projects/42')
  await root.getByRole('button',{name:/Complete task/}).click()
  await page.getByText('Contacts', {exact:true}).first().click()
  await page.getByRole('searchbox').fill('An')
  await page.goBack()
  await expect(root).toContainText('Complete task (1)')
  await page.goForward()
  await expect(page.getByRole('searchbox')).toHaveValue('An')
  await page.reload()
  await expect(page.getByRole('searchbox')).toHaveValue('')
})

test('a loader failure can retry without losing the shell', async ({page}) => {
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.locator('#fault').click()
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.locator('#outlet h2')).toHaveText('Projects')
  await page.locator('#fault').click()
  await page.getByRole('link',{name:'Projects'}).click()
  await expect(page.locator('#outlet h2')).toHaveText('Projects')
})

test('unknown segment keeps shell and does not match a prefix', async ({page}) => {
  await page.goto('/contacts-old')
  await expect(page.locator('#outlet')).toHaveText('Page not found')
  await page.getByRole('link',{name:'Contacts'}).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
})

test.beforeEach(async ({page}) => {
  await page.setViewportSize({width:375,height:780})
})

async function isolated(page, scenario) {
  await page.goto('/unknown')
  await expect(page.locator('#outlet')).toHaveAttribute('data-phase','missing')
  return page.evaluate(scenario)
}

test('reject duplicate id, conflicting segments, invalid paths and external navigation', async ({page}) => {
  const result = await isolated(page, async () => {
    const {createWorkspace} = await import('/packages/runtime/index.js')
    const entry = {id:'a',path:'/a',load:async()=>({activate(){}})}
    const root = document.createElement('div')
    const blocked = [{id:'a',path:'/b'}, {id:'b',path:'/a'}, {id:'b',path:'/a/b'}, {id:'b',path:'//bad'}].map(x=>{
      try {createWorkspace(root,[entry,{...entry,...x}]);return false} catch {return true}
    })
    const w = createWorkspace(root, [entry,{...entry,id:'b',path:'/a-b'}])
    await w.start()
    try {await w.open('//example.org')} catch {blocked.push(true)}
    w.stop()
    return blocked
  })
  expect(result).toEqual([true,true,true,true,true])
})

test('A → B → A ignores late load, disposes late activation and removes history handler', async ({page}) => {
  const result = await isolated(page, async () => {
    const {createWorkspace} = await import('/packages/runtime/index.js')
    const root = document.createElement('div')
    const log = []
    let finish, ready, loaded, release
    const waiting = new Promise(resolve=>{finish=resolve})
    const started = new Promise(resolve=>{ready=resolve})
    const slowLoad = new Promise(resolve=>{release=resolve})
    let calls=0
    const w = createWorkspace(root, [
      {id:'a',path:'/a',load:async()=>({activate({root,url,onDispose}){
        root.textContent=url.search
        onDispose(()=>log.push('first'))
        return ()=>log.push('last')
      }})},
      {id:'b',path:'/b',load:async()=>{
        if (++calls===2) return slowLoad
        return {async activate({root,signal,onDispose}){
          onDispose(()=>log.push('aborted:'+signal.aborted))
          ready()
          await waiting
          root.textContent='obsolete'
          return ()=>log.push('late')
        }}
      }}
    ])
    await w.start()
    await w.open('/a?first')
    const pending = w.open('/b')
    await started
    await w.open('/a?latest')
    finish()
    await pending
    loaded=w.open('/b')
    await w.open('/a?final')
    release({activate(){log.push('wrong')}})
    await loaded
    const text=root.textContent
    w.stop()
    w.stop()
    window.dispatchEvent(new PopStateEvent('popstate'))
    return {text,log,phase:w.phase,roots:root.childElementCount}
  })
  expect(result).toEqual({text:'?final',log:['last','first','aborted:true','late','last','first','last','first'],phase:'stopped',roots:0})
})

test('partial activation failure cleans resources and limits retry', async ({page}) => {
  const result=await isolated(page,async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    let count=0
    const node=document.createElement('div')
    const w=createWorkspace(node,[{id:'fail',path:'/fail',load:async()=>({activate({onDispose}){
      onDispose(()=>count++)
      onDispose(()=>{throw Error('cleanup')})
      throw Error('activation')
    }})}])
    await w.start()
    await w.open('/fail')
    node.querySelector('button').click()
    await new Promise(resolve=>setTimeout(resolve,0))
    const state=[w.phase,count,node.querySelectorAll('button').length]
    w.stop()
    return state
  })
  expect(result).toEqual(['error',2,0])
})
