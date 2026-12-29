import {chromium} from 'playwright'
import {serve} from '../server.mjs'
import assert from 'node:assert/strict'

const server=serve(0)
let browser
try{
  browser=await chromium.launch()
  const page=await browser.newPage()
  await page.goto('http://127.0.0.1:'+server.address().port+'/access')
  const result=await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const metrics={aborted:0,denied:0,entered:0,stale:0}
    let current
    const workspace=createWorkspace(document.createElement('div'),[{
      id:'report',path:'/access',load:async()=>({activate({permissions}){current=permissions}})
    }],{capabilities:[{
      name:'read',authorize:({session})=>session.role==='reader' && session.tenant==='north',
      request:x=>x===null,response:x=>x===42,
      handle:(_, {signal})=>{
        metrics.entered++
        return new Promise(resolve=>signal.addEventListener('abort',()=>{
          metrics.aborted++
          resolve(42)
        },{once:true}))
      }
    }]})
    const allowed={tenant:'north',role:'reader',locale:'en'}
    const observe=p=>p.then(()=>metrics.stale++,()=>metrics.denied++)
    await workspace.start()
    for(let i=0;i<500;i++){
      await workspace.switchSession(allowed)
      const old=current
      if(!old.allows('read'))throw Error('Missing grant')
      const pending=observe(old.invoke('read',null))
      await Promise.resolve()
      const replacement=workspace.switchSession(i%2?{...allowed,tenant:'south'}:{...allowed,role:'viewer'})
      if(old.allows('read'))metrics.stale++
      await replacement
      await Promise.all([pending,observe(old.invoke('read',null)),observe(current.invoke('read',null))])
    }
    workspace.stop()
    return metrics
  })
  console.log(process.platform,result)
  assert.deepEqual(result,{aborted:500,denied:1500,entered:500,stale:0})
}finally{
  await browser?.close()
  server.close()
}
