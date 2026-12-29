import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const currentOnly=process.argv[2]==='--current-only'
const prior='0.3.11-preview.1'
const current=JSON.parse(readFileSync('package.json')).version
const old=resolve(process.argv[2]||'dist/preview/tubatek-mfe-'+prior+'.tgz')
const next=resolve('dist/preview/tubatek-mfe-'+current+'.tgz')
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
if(!currentOnly)assert.equal(hash(old),'1e6a9d1d04ee557342fb2462f642d2867210cafedf32c2ce74336c55744a653d')
assert.equal(hash(next),readFileSync(next+'.sha256','utf8').trim().split(/\s+/)[0])
const dir=mkdtempSync(join(tmpdir(),'tubatek-consumer-'))
const browser=await chromium.launch()
try{
  writeFileSync(join(dir,'package.json'),'{"private":true,"type":"module"}')
  writeFileSync(join(dir,'fixture.mjs'),readFileSync('examples/sdk/fixture.mjs'))
  let original
  for(const file of currentOnly?[next]:[old,next,old]){
    execFileSync(process.execPath,[process.env.npm_execpath,'install','--ignore-scripts','--offline',
      '--no-audit','--no-fund','--save-exact',file],{cwd:dir})
    const installed=join(dir,'node_modules/@tubatek/mfe')
    const version=JSON.parse(readFileSync(join(installed,'package.json'))).version
    assert.equal(version,file===old?prior:current)
    if(file===old){
      original??=hash(join(installed,'index.js'))
      assert.equal(hash(join(installed,'index.js')),original)
    }
    const host=`import {createWorkspace} from '@tubatek/mfe'
      const outlet=document.querySelector('main')
      const host=createWorkspace(outlet,[{id:'sample',path:'/contract',load:async()=>({
        activate({root,session}){root.textContent=session.tenant}
      })}],{session:{tenant:'sample',locale:'en'}})
      window.verify=async()=>{
        await host.start()
        const value=outlet.textContent
        host.stop()
        return value==='sample' && host.phase==='stopped'
      }`
    const sdk=file===next?"import {checkFixture} from './fixture.mjs';window.checkFixture=checkFixture":''
    const bundle=await build({stdin:{contents:host+'\n'+sdk,resolveDir:dir},bundle:true,write:false})
    const page=await browser.newPage()
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}))
    await page.goto('http://localhost/contract')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    assert.equal(await page.evaluate(()=>window.verify()),true)
    if(file===next)assert.deepEqual(await page.evaluate(()=>window.checkFixture()),{ok:true})
    else assert.equal(JSON.parse(readFileSync(join(installed,'package.json'))).exports['./testing'],undefined)
    await page.close()
    console.log('Verified',version,hash(file))
  }
}finally{
  await browser.close()
  rmSync(dir,{recursive:true,force:true})
}
