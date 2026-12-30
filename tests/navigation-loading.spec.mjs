import {test,expect} from '@playwright/test'

test('navigation suppresses transient loading and cancels stale messages',async({page})=>{
  await page.goto('/unknown')
  const result=await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const node=document.createElement('div')
    const labels=[]
    const observer=new MutationObserver(events=>{
      for(const e of events)for(const child of e.addedNodes)if(child.nodeType===3)labels.push(child.textContent)
    })
    const fast={activate({root}){root.textContent='ready'}}
    let resolve
    const w=createWorkspace(node,[
      {id:'first',path:'/unknown',load:async()=>fast},
      {id:'second',path:'/second',load:async()=>fast},
      {id:'slow',path:'/slow',load:()=>new Promise(done=>{resolve=done})}
    ])
    await w.start()
    observer.observe(node,{childList:true})
    await w.open('/second')
    const quick=labels.slice()
    const pending=w.open('/slow')
    await new Promise(r=>setTimeout(r,220))
    const slow=node.textContent
    await w.open('/second')
    resolve(fast)
    await pending
    const final=node.textContent
    observer.disconnect()
    w.stop()
    return {quick,slow,final}
  })
  expect(result.quick).not.toContain('Loading…')
  expect(result.slow).toBe('Loading…')
  expect(result.final).toBe('ready')
})
