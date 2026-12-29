import {test,expect} from '@playwright/test'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

test('SDK exercises both tenants and returns only bounded failure codes',async({page})=>{
  await page.route('**/contract',route=>route.fulfill({contentType:'text/html',body:'<body><main>untouched</main>'}))
  await page.goto('/contract')
  const results=await page.evaluate(async()=>{
    const {runContract}=await import('/packages/runtime/testing.js')
    const render=({root,session})=>{root.textContent=session.tenant}
    const fail=()=>{throw Error('private detail')}
    let active=0,aborted=false
    const good=await runContract({activate(ctx){
      render(ctx)
      active++
      ctx.onDispose(()=>active--)
    }},{rendered:(root,id)=>root.textContent===id&&active===1,released:()=>active===0})
    const failures=[
      await runContract({activate:fail}),
      await runContract({activate:()=>{}}),
      await runContract({activate:()=>42}),
      await runContract({activate(ctx){render(ctx);return fail}}),
      await runContract({activate:render},{released:()=>false}),
      await runContract({activate({root}){root.textContent='first'}},{rendered:(root,id)=>root.textContent===id}),
      await runContract({activate({signal}){signal.onabort=()=>{aborted=true};return new Promise(()=>{})}},{timeoutMs:60}),
      await runContract({activate:render},{timeoutMs:0})
    ]
    return {good,failures,aborted,html:document.body.innerHTML}
  })
  expect(results).toEqual({good:{ok:true},aborted:true,html:'<main>untouched</main>',
    failures:['activation','render','activation','cleanup','cleanup','render','timeout','environment'].map(code=>({ok:false,code}))})
})

test('offline bilingual guides work at mobile width without a server',async({page,context})=>{
  const remote=[]
  page.on('request',r=>{if(!r.url().startsWith('file:'))remote.push(r.url())})
  await context.route(/^https?:/,route=>route.abort())
  await page.setViewportSize({width:360,height:720})
  await page.goto(pathToFileURL(resolve('dist/portal/index.html')).href)
  await expect(page.locator('h1:visible')).toHaveText('Developer guides')
  await page.getByText('Tiếng Việt').click()
  await expect(page.locator('h1:visible')).toHaveText('Hướng dẫn phát triển')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360)
  expect(remote).toEqual([])
})

test('flag outage fails closed and clears the last audit decision',async({page})=>{
  await page.goto('/access')
  await page.getByLabel('Demo role').selectOption('reviewer')
  const read=page.getByText('Read report')
  await read.click()
  await expect(page.locator('#decision')).toHaveText('Last decision · allowed')
  for(const mode of ['offline','disabled']){
    await page.getByLabel('Report feature').selectOption(mode)
    await read.click()
    await expect(page.locator('#decision')).toHaveText('Last decision · unavailable')
    await expect(page.getByText('Report unavailable')).toBeVisible()
  }
  await page.selectOption('#tenant','south')
  await page.getByLabel('Report feature').selectOption('enabled')
  await expect(page.locator('#decision')).toBeEmpty()
  await read.click()
  await expect(page.locator('#decision')).toHaveText('Last decision · denied')
})

test('private quickstart from search through retry and guides',async({page})=>{
  await page.goto('/contacts')
  await page.getByRole('searchbox').fill('Linh')
  await page.getByRole('link',{name:'Projects'}).click()
  await page.getByRole('button',{name:/Complete task/}).click()
  await expect(page.getByText('Complete task (1)')).toBeVisible()
  await page.getByRole('link',{name:'Contacts'}).click()
  await expect(page.getByRole('searchbox')).toHaveValue('Linh')
  await page.click('#fault')
  await page.getByText('Retry',{exact:true}).click()
  await expect(page.getByText('Complete task (1)')).toBeVisible()
  await page.getByRole('link',{name:'Contacts'}).click()
  await expect(page.getByRole('searchbox')).toHaveValue('Linh')
  await page.getByText('Developer guides').click()
  await expect(page.locator('h1:visible')).toHaveText('Developer guides')
})
