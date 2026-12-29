import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { registry } from '../release.mjs'
import { serve } from '../server.mjs'

const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const contacts='contacts'
const v1='1.0.0', v2='2.0.0'
let root, store
test.beforeEach(async ()=>{
  root=mkdtempSync(join(tmpdir(),'tubatek-'))
  store=registry(root)
  for (const app of [contacts,'projects']) {
    await store.pack(app,v1)
    store.promote(app,v1)
  }
})
test.afterEach(()=>rmSync(root,{recursive:true,force:true}))

test('reject wrong origin, route, version, schema, ABI and hash before switching', async ()=>{
  await store.pack(contacts,v2)
  const path=join(root,contacts,v2,'manifest.json')
  const data=JSON.parse(readFileSync(path))
  const current=join(root,contacts,'current.json')
  const baseline=hash(current)
  for (const change of [{entry:'https://invalid.example/app.js'}, {version:v1}, {id:'projects'},
    {route:'/projects'}, {schemaVersion:3}, {dependencies:[{name:'vue',range:'^4.0.0'}]}, {lock:[{}]}, {runtimeRange:'0.4.x'}, {files:[]}, {buildId:'0'.repeat(64)}]) {
    writeFileSync(path,JSON.stringify({...data,...change}))
    expect(()=>store.promote(contacts,v2)).toThrow()
    expect(hash(current)).toBe(baseline)
  }
  await expect(store.pack(contacts,v2)).rejects.toThrow(/Immutable/)
  expect(()=>store.promote(contacts,'../projects')).toThrow()
  expect(()=>store.rollback(contacts)).toThrow(/No previous/)
})

test('publish only Contacts, block tampered code, keep Projects live and restore v1', async ({page}, info)=>{
  const server=serve(0,root)
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  const version=page.locator('#release')
  const snapshot=()=>['dist/examples/workspace/main.js','dist/examples/workspace/events.js','examples/workspace/index.html',
    'examples/workspace/lab.css','dist/packages/runtime/index.js','dist/packages/runtime/events.js',
    'dist/packages/runtime/dependencies.js','dist/packages/runtime/resources.js','dist/packages/runtime/services.js','dist/packages/runtime/router.js','dist/packages/runtime/loader.js','dist/packages/runtime/manifest.js',
    join(root,'projects/current.json'),join(root,'projects/1.0.0/manifest.json'),
    join(root,'projects/1.0.0/app.js')].map(hash)
  const initial=snapshot()
  try {
    await page.goto(url+'/contacts')
    await expect(version).toHaveText(v1)
    await page.getByRole('searchbox').fill('Linh')
    await page.locator('a[href="/projects"]').click()
    await expect(page.locator('#app')).toHaveText('Projects')
    await page.locator('a[href="/contacts"]').click()
    await expect(page.getByRole('searchbox')).toHaveValue('Linh')
    const entry=join(root,'second.ts')
    writeFileSync(join(root,'events.ts'),readFileSync('examples/workspace/events.ts'))
    writeFileSync(entry,readFileSync('examples/workspace/contacts.ts','utf8').replace('Design','Studio'))
    const start=performance.now()
    const bundle=await store.pack(contacts,v2,entry)
    const buildMs=performance.now()-start
    store.promote(contacts,v2)
    store.promote(contacts,v2)
    expect(snapshot()).toEqual(initial)
    await page.reload()
    await expect(version).toHaveText(v2)
    await expect(page.locator('#outlet')).toContainText('Studio')
    const file=join(root,contacts,v2,'app.js')
    writeFileSync(file,'globalThis.tampered=true; export function activate(){}')
    expect(()=>store.promote(contacts,v2)).toThrow()
    await page.reload()
    await expect(page.locator('#phase')).toHaveText('error')
    expect(await page.evaluate(()=>globalThis.tampered)).toBeUndefined()
    await page.locator('a[href="/projects"]').click()
    await page.getByRole('button',{name:/Complete task/}).click()
    await expect(page.locator('#outlet')).toContainText('Complete task (1)')
    const rollback=performance.now()
    store.rollback(contacts)
    await page.locator('a[href="/contacts"]').click()
    await expect(version).toHaveText(v1)
    await expect(page.locator('#outlet')).toContainText('Design')
    const rollbackMs=performance.now()-rollback
    expect(snapshot()).toEqual(initial)
    expect(()=>store.rollback(contacts)).toThrow()
    expect(JSON.parse(readFileSync(join(root,contacts,'current.json'))).version).toBe(v1)
    const evidence={buildMs,rollbackMs,bundle,initial,after:snapshot()}
    console.log('drill',info.project.name,buildMs,rollbackMs,bundle.gzip)
    await info.attach('release-drill',{body:JSON.stringify(evidence),contentType:'application/json'})
  } finally { server.closeAllConnections(); server.close() }
})

test('browser rejects incompatible manifest before requesting executable',async ({page})=>{
  let requests=0
  await page.route('**/contacts/*/app.js',route=>{requests++;return route.abort()})
  await page.route('**/contacts/*/manifest.json',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,json:{...await response.json(),runtimeRange:'1.x'}})
  })
  await page.goto('/contacts')
  await expect(page.locator('#phase')).toHaveText('error')
  expect(requests).toBe(0)
})
