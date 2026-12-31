import {test,expect} from '@playwright/test'
import {appendFileSync} from 'node:fs'

test('Chromium runtime coverage for navigation and recovery',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Uses Chromium V8 ranges')
  await page.coverage.startJSCoverage()
  await page.goto('/contacts')
  await page.getByRole('searchbox').fill('An')
  await page.getByRole('link',{name:'Projects'}).click()
  await page.getByRole('button',{name:/Complete task/}).click()
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('An')
  await page.locator('#fault').click()
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.locator('#outlet')).toContainText('Complete task (1)')
  const entries=(await page.coverage.stopJSCoverage()).filter(e=>e.url.includes('/packages/runtime/'))
  expect(entries.length).toBeGreaterThan(0)
  let used=0,total=0
  for(const entry of entries){
    const hits=new Uint8Array(entry.source.length)
    // Inner ranges override enclosing function counts.
    const ranges=entry.functions.flatMap(f=>f.ranges)
    ranges.sort((a,b)=>(b.endOffset-b.startOffset)-(a.endOffset-a.startOffset))
    for(const r of ranges)hits.fill(Number(r.count>0),r.startOffset,r.endOffset)
    used+=hits.reduce((a,b)=>a+b,0)
    total+=hits.length
  }
  expect(used).toBeGreaterThan(0)
  const line='Chromium navigation and retry covered '+(100*used/total).toFixed(2)+'% of loaded runtime JS source offsets ('+used+'/'+total+').'
  console.log(line)
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,line+'\n')
})
