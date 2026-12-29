import {chromium} from 'playwright'
import {serve} from '../server.mjs'
import assert from 'node:assert/strict'
const server=serve(0)
let browser
try{
  browser=await chromium.launch()
  const page=await browser.newPage()
  await page.goto('http://127.0.0.1:'+server.address().port+'/board')
  const stats=await page.evaluate(async()=>{
    const {createComposition,createWorkspace}=await import('/packages/runtime/index.js')
    const outlet=document.createElement('div')
    const counters={mounts:0,disposed:0,events:0,stale:0}
    const board=createComposition(['light','scoped','shadow'].map(isolation=>({
      id:isolation,slot:isolation,label:isolation,isolation,
      async load(){
        return {activate({state,signal,resources}){
          counters.mounts++
          if(state.size)counters.stale++
          state.set('visited',true)
          resources.listen(window,'widget-ping',()=>{
            counters.events++
            if(signal.aborted)counters.stale++
          })
          return ()=>{counters.disposed++}
        }}
      }
    })))
    const workspace=createWorkspace(outlet,[{id:'test',path:'/board',load:async()=>board}])
    for(let i=0;i<1000;i++){
      if(i===0)await workspace.start()
      else await workspace.switchSession({tenant:i%2?'a':'b',locale:'en'})
      await Promise.resolve()
      if(outlet.querySelectorAll('[data-slot][data-phase=active]').length!==3)throw Error('Missing widget')
      window.dispatchEvent(new Event('widget-ping'))
    }
    workspace.stop()
    window.dispatchEvent(new Event('widget-ping'))
    return counters
  })
  console.log(process.platform,stats)
  assert.deepEqual(stats,{mounts:3000,disposed:3000,events:3000,stale:0})
}finally{
  await browser?.close()
  server.close()
}
