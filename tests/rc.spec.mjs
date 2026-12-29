import {test,expect} from '@playwright/test'
import {manifest,validate} from '../dist/packages/runtime/manifest.js'

test('RC reads exact preview metadata and rejects unknown or downgraded pins',()=>{
  const args=['projects','1.0.0','b'.repeat(64)]
  const current=manifest(...args)
  expect(current.runtimeRange).toBe('1.0.x')
  const preview={...current,runtimeRange:'0.3.x'}
  expect(validate(current,...args,2)).toEqual(current)
  expect(validate(preview,...args,2)).toEqual(preview)
  const {dependencies,lock,...old}=preview
  const legacy={...old,schemaVersion:1}
  expect(validate(legacy,...args).schemaVersion).toBe(1)
  expect(()=>validate(legacy,...args,2)).toThrow()
  for(const change of [{lock:[]},{runtimeRange:'1.x'},{runtimeRange:'1.1.x'},{extra:true},{schemaVersion:3}]){
    expect(()=>validate({...preview,...change},...args,2)).toThrow()
  }
})

test('RC host keeps a preview app working next to a new app',async({page})=>{
  let intercepted=false
  await page.route('**/contacts/*/manifest.json',async route=>{
    const response=await route.fetch()
    const data=await response.json()
    expect(data.runtimeRange).toBe('1.0.x')
    intercepted=true
    await route.fulfill({response,json:{...data,runtimeRange:'0.3.x'}})
  })
  await page.goto('/contacts')
  await page.getByRole('searchbox').fill('Linh')
  expect(intercepted).toBe(true)
  await page.getByRole('link',{name:'Projects'}).click()
  await expect(page.getByRole('button',{name:/Complete task/})).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('Linh')
})
