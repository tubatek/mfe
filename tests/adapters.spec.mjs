import {test,expect} from '@playwright/test'
import {build} from 'esbuild'

let bundle
test.beforeAll(async()=>{
  const result=await build({entryPoints:['tests/adapter-fixture.ts'],bundle:true,
    define:{'process.env.NODE_ENV':'"development"'},format:'esm',target:'es2022',write:false})
  bundle=result.outputFiles[0].contents
})
for(const id of ['vanilla','vue','react','element','angular']){
  test('common adapter lifecycle · '+id,async({page})=>{
    test.setTimeout(60000)
    const errors=[]
    page.on('pageerror',error=>errors.push(error.name))
    // Isolate the Angular JIT compiler in an artificial document outside Lab.
    await page.route('**/'+id,r=>r.fulfill({contentType:'text/html',
      body:'<!doctype html><main></main><script type="module" src="/kit.js"></script>'}))
    await page.route('**/kit.js',r=>r.fulfill({contentType:'text/javascript',body:Buffer.from(bundle)}))
    await page.goto('/'+id)
    const root=page.locator('main')
    await expect(root).toContainText('first')
    if(id==='react'){
      await page.evaluate(async()=>{for(let i=0;i<25;i++){document.querySelector('button').click();await Promise.resolve()}})
      await expect(root).toContainText('first 25')
      expect(await page.evaluate(()=>stats.opened)).toBe(2)
      expect(await page.evaluate(()=>stats.commits)).toBeGreaterThanOrEqual(26)
    }
    await page.evaluate(()=>window.dispatchEvent(new Event('adapter-fail')))
    await expect(root).toHaveAttribute('data-phase','error')
    await page.getByText('Retry').click()
    await expect(root).toHaveAttribute('data-phase','active')
    const result=await page.evaluate(async()=>{
      const ping=()=>window.dispatchEvent(new Event('adapter-ping'))
      for(let i=0;i<25;i++){
        const tenant='session-'+i
        await workspace.switchSession({tenant,locale:'en'})
        const root=document.querySelector('main')
        if(root.childElementCount!==1 || !root.textContent.startsWith(tenant) ||
           stats.opened-stats.closed!==1)throw Error('Mount contract failed')
        ping()
      }
      workspace.stop()
      ping()
      return {...stats,roots:document.querySelector('main').childElementCount}
    })
    expect(result.closed).toBe(result.opened)
    expect(result.hits).toBe(25)
    expect(result.roots).toBe(0)
    expect(errors).toEqual([])
  })
}

test('Lab lazy React render recovery keeps sibling draft and resets on tenant change',async({page})=>{
  const requests=[]
  page.on('request',r=>{if(/\/(react-demo|element-demo|packages\/elements\/index)\.js$/.test(r.url()))requests.push(new URL(r.url()).pathname)})
  await page.goto('/contacts')
  await expect(page.locator('#phase')).toHaveText('active')
  expect(requests).toEqual([])
  await page.getByRole('link',{name:'Frameworks'}).click()
  const draft=page.getByLabel('Element draft')
  await draft.fill('local note')
  await page.getByText('Increment').click()
  await expect(page.getByText('Local state · 1')).toBeVisible()
  await page.getByText('Test render failure').click()
  await page.getByRole('button',{name:'Retry React 19'}).click()
  await expect(draft).toHaveValue('local note')
  await expect(page.getByText('Local state · 1')).toBeVisible()
  await page.selectOption('#tenant','south')
  await expect(draft).toHaveValue('')
  await expect(page.getByText('Local state · 0')).toBeVisible()
  expect(requests.sort()).toEqual(['/element-demo.js','/packages/elements/index.js','/react-demo.js'])
})
