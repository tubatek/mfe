import {test,expect} from '@playwright/test'

test('timings are isolated, URL-free and ignore stale frames',async({page})=>{
  await page.goto('/unknown')
  const events=await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const events=[]
    const w=createWorkspace(document.body.appendChild(document.createElement('main')),
      ['unknown','next'].map(id=>({id,path:'/'+id,load:async()=>({activate(){}})})),
      {beforeEach:async()=>true,measure(e){events.push(e);throw Error('observer')}})
    await w.start()
    await w.open('/next?private=value')
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    w.stop()
    return events
  })
  expect(events.filter(e=>e.app==='next').map(e=>e.step)).toEqual(['guards','load','activate','commit','second-frame','dispose'])
  expect(events.some(e=>e.app==='unknown'&&e.step==='second-frame')).toBe(false)
  expect(events.every(e=>e.duration>=0&&Object.keys(e).sort().join()==='app,duration,step')).toBe(true)
})
