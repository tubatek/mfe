import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {serve} from '../server.mjs'
import {registry} from '../release.mjs'
import {compare,summary} from './performance-gate.mjs'

const baseline='docs/perf-'+process.platform+'-'+process.arch+'.json'
const create=process.argv[2]==='--baseline'
const sample=process.argv[2]==='--sample'
const reportOnly=sample||process.argv[2]==='--report'
const reference=create||reportOnly?null:JSON.parse(readFileSync(baseline,'utf8'))
const root=mkdtempSync(join(tmpdir(),'tubatek-perf-'))
let browser,server
try{
  const store=registry(root)
  for(const id of ['contacts','projects']){
    await store.pack(id,'1.0.0')
    store.promote(id,'1.0.0')
  }
  server=serve(0,root)
  await once(server,'listening')
  browser=await chromium.launch()
  const url='http://127.0.0.1:'+server.address().port
  const runs=[]
  for(let index=0;index<5;index++){
    const page=await browser.newPage({viewport:{width:1280,height:900}})
    const client=await page.context().newCDPSession(page)
    await client.send('Network.enable')
    await client.send('Network.setCacheDisabled',{cacheDisabled:true})
    await page.addInitScript(()=>{
      window.initial=new Promise(resolve=>{
        const observer=new MutationObserver(()=>{
          const phase=document.querySelector('#outlet')?.dataset.phase
          if(phase==='active'||phase==='error'){
            observer.disconnect()
            resolve(phase==='active'?performance.now():-1)
          }
        })
        observer.observe(document,{attributes:true,subtree:true,attributeFilter:['data-phase']})
      })
    })
    const cold=[]
    for(let i=0;i<20;i++){
      await page.goto(url+'/contacts')
      await page.waitForSelector('#outlet[data-phase=active]',{timeout:10000})
      cold.push(await page.evaluate(()=>window.initial))
    }
    const warm=await page.evaluate(async()=>{
      const times=[]
      for(let i=0;i<60;i++){
        const outlet=document.querySelector('#outlet')
        const ready=new Promise((resolve,reject)=>{
          const observer=new MutationObserver(()=>{
            if(outlet.dataset.phase==='loading')return
            observer.disconnect()
            clearTimeout(timer)
            if(outlet.dataset.phase!=='active')reject(Error('Unexpected phase'))
            else resolve(performance.now())
          })
          observer.observe(outlet,{attributes:true,attributeFilter:['data-phase']})
          const timer=setTimeout(()=>{observer.disconnect();reject(Error('Switch timed out'))},5000)
        })
        const link=document.querySelector(i%2?'a[href="/contacts"]':'a[href="/projects"]')
        const start=performance.now()
        link.click()
        const duration=(await ready)-start
        if(i>=20)times.push(duration)
      }
      return times
    })
    await client.send('HeapProfiler.collectGarbage')
    const {usedSize}=await client.send('Runtime.getHeapUsage')
    runs.push({cold,warm,heap:usedSize})
    await page.close()
  }
  const report={schema:1,platform:process.platform,arch:process.arch,chromium:browser.version(),node:process.version,runs}
  const metrics=summary(report)
  console.log(metrics)
  if(sample){
    writeFileSync('dist/measurement.json',JSON.stringify({...metrics,node:report.node,chromium:report.chromium,platform:report.platform+'-'+report.arch}))
  }else if(reportOnly){
    const text = '### Performance ('+report.chromium+')\n\nMedian of five p95 runs. Cold activation '+metrics.coldP95.toFixed(2)+' ms, warm switch '+metrics.warmP95.toFixed(2)+' ms, heap '+metrics.heapBytes+' bytes.\n'
    if(process.env.GITHUB_STEP_SUMMARY)writeFileSync(process.env.GITHUB_STEP_SUMMARY,text,{flag:'a'})
  }else if(create)writeFileSync(baseline,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  else{
    const failures=compare(reference,report)
    if(failures.length)throw Error('Regression above 20%: '+failures.join(', '))
    console.log('Within baseline budget')
  }
}finally{
  await browser?.close()
  server?.close()
  rmSync(root,{recursive:true,force:true})
}
