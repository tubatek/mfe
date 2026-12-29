import { test, expect } from '@playwright/test'

// TubaTek Check: exercise a trusted ESM entry in a second, isolated outlet.
// Future apps can reuse this contract by supplying a path and expected title.
for (const [id,title] of [['contacts','Contacts'],['projects','Projects']]) {
  test('entry contract · '+id, async ({page}) => {
    await page.goto('/unknown')
    await expect(page.locator('#outlet')).toHaveAttribute('data-phase','missing')
    const result = await page.evaluate(async id => {
      const {createWorkspace}=await import('/packages/runtime/index.js')
      const node=document.createElement('div')
      const trace=[]
      const {loader}=await import('/packages/runtime/loader.js')
      const registers=[{id,path:'/'+id,load:loader(id)}]
      const w=createWorkspace(node,registers,{observe:({step})=>trace.push(step)})
      await w.start()
      await w.open('/'+id)
      const title=node.querySelector('h2')?.textContent
      const first=node.firstElementChild
      await w.open('/'+id)
      const distinct=first !== node.firstElementChild
      const second=node.firstElementChild
      w.stop()
      return {title,distinct,trace,empty:!node.childElementCount,listeners:w.listeners,
        vueReleased: id!=='projects'||(!first.__vue_app__ && !second.__vue_app__)}
    },id)
    expect(result).toEqual({title,distinct:true,empty:true,listeners:0,vueReleased:true,
      trace:['missing','load','activate','active','dispose','load','activate','active','dispose']})
  })
}

test('subscriber failure and unsubscribe during dispatch do not interrupt other subscribers',async({page})=>{
  await page.goto('/')
  const seen=await page.evaluate(async()=>{
    const {channel}=await import('/packages/runtime/events.js')
    const controller=new AbortController()
    const bus=channel()
    const view=bus.view(controller.signal)
    const seen=[]
    view.on('ping',()=>{throw Error('handler')})
    view.on('ping',()=>remove())
    const remove=view.on('ping',()=>seen.push('removed'))
    view.on('ping', value=>seen.push(value))
    view.emit('ping',1)
    controller.abort()
    view.emit('ping',2)
    return [seen,bus.count()]
  })
  expect(seen).toEqual([[1],0])
})
