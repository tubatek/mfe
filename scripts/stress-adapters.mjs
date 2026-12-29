import {chromium} from 'playwright'
import {build} from 'esbuild'
import assert from 'node:assert/strict'

const output=await build({entryPoints:['tests/adapter-fixture.ts'],bundle:true,write:false,
  define:{'process.env.NODE_ENV':'"development"'},format:'esm',target:'es2022'})
const browser=await chromium.launch()
try{
  for(const id of ['vanilla','vue','react','element','angular']){
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',error=>errors.push(error.name))
    await page.route('**/*',route=>route.request().url().endsWith('/fixture.js')
      ?route.fulfill({contentType:'text/javascript',body:Buffer.from(output.outputFiles[0].contents)})
      :route.fulfill({contentType:'text/html',body:'<!doctype html><main></main><script type="module" src="/fixture.js"></script>'}))
    await page.goto('http://127.0.0.1:4173/'+id)
    await page.waitForSelector('main[data-phase=active]')
    const report=await page.evaluate(async()=>{
      let stale=0
      const main=document.querySelector('main')
      for(let i=0;i<200;i++){
        // Interrupt a bootstrap before the adapter finishes, then settle the new owner.
        const pending=workspace.switchSession({tenant:'old',locale:'en'})
        await Promise.resolve()
        const tenant='current-'+i
        await Promise.all([pending,workspace.switchSession({tenant,locale:'en'})])
        if(main.childElementCount!==1 || !main.textContent.startsWith(tenant) ||
            stats.opened-stats.closed!==1)stale++
        window.dispatchEvent(new Event('adapter-ping'))
      }
      workspace.stop()
      window.dispatchEvent(new Event('adapter-ping'))
      return {...stats,stale,children:main.childElementCount}
    })
    assert.deepEqual(errors,[])
    assert.equal(report.stale,0)
    assert.equal(report.opened,report.closed)
    assert.equal(report.children,0)
    assert.equal(report.hits,200)
    console.log(process.platform,id,report.opened,report.closed,report.hits,report.stale)
    await page.close()
  }
}finally{await browser.close()}
