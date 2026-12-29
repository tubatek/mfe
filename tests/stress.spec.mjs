import { test, expect } from '@playwright/test'

test('100 warm transitions keep one root and stable listener counts', async ({page,browserName}, info) => {
  test.setTimeout(90000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/contacts')
  await expect(page.locator('#phase')).toHaveText('active')
  const client = browserName==='chromium' ? await page.context().newCDPSession(page) : null
  async function sample() {
    await page.evaluate(() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    if (!client) return null
    await client.send('HeapProfiler.collectGarbage')
    await client.send('HeapProfiler.collectGarbage')
    const {nodes, jsEventListeners} = await client.send('Memory.getDOMCounters')
    const {usedSize} = await client.send('Runtime.getHeapUsage')
    return {nodes, jsEventListeners, heapBytes:usedSize}
  }
  async function cycle(n) {
    return page.evaluate(async ({turns, pause}) => {
      const elapsed = []
      for (let i=0; i<turns; i++) {
        const target=i%2 ? 'contacts' : 'projects'
        // WebKit limits History mutations. Do not count the pacing interval as latency.
        if (pause) await new Promise(resolve=>setTimeout(resolve,pause))
        const start=performance.now()
        const outlet=document.querySelector('#outlet')
        const done=new Promise((resolve,reject)=>{
          const observer=new MutationObserver(()=>{
            if (outlet.dataset.phase==='loading') return
            observer.disconnect()
            if (outlet.dataset.phase!=='active') reject(Error('Unexpected phase'))
            else resolve()
          })
          observer.observe(outlet,{attributes:true})
        })
        document.querySelector('a[href="/'+target+'"]').click()
        await done
        elapsed.push(performance.now()-start)
        if (outlet.childElementCount!==1 || outlet.firstElementChild.dataset.app!==target ||
            document.querySelector('#listeners').textContent!=='4')
          throw Error('Activation invariant failed on switch '+i)
      }
      return elapsed
    },{turns:n, pause:browserName==='webkit'?125:0})
  }
  // Warm Vue, both ESM entries and the 60-row rolling history first.
  await cycle(20)
  const before=await sample()
  const times=(await cycle(100)).sort((a,b)=>a-b)
  const after=await sample()
  const report = {before,after,p50:times[49],p95:times[94]}
  console.log(JSON.stringify(report))
  await info.attach('warm-switches',{body:JSON.stringify(report),contentType:'application/json'})
  expect(errors).toEqual([])
  await expect(page.locator('#history tr')).toHaveCount(60)
  if (!client) return
  expect(after.jsEventListeners).toBeLessThanOrEqual(before.jsEventListeners)
  expect(after.nodes).toBeLessThanOrEqual(before.nodes+10)
  expect(after.heapBytes).toBeLessThan(before.heapBytes+2*1024*1024)
})
