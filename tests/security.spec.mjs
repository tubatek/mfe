import { test, expect } from '@playwright/test'
import http from 'node:http'

test('Lab isolates the preview and refuses unrecognized hosts', async ({request})=>{
  const res=await request.get('/contacts')
  expect(res.status()).toBe(200)
  const headers=res.headers()
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('no-referrer')
  expect(headers['cross-origin-resource-policy']).toBe('same-origin')
  for (const directive of ['frame-ancestors','form-action','worker-src','base-uri','object-src'])
    expect(headers['content-security-policy']).toContain(directive+" 'none'")
  const denied=await new Promise((resolve,reject)=>{
    http.get(res.url(),{headers:{host:'untrusted.invalid'}},r=>{
      r.resume()
      resolve(r.statusCode)
    }).on('error',reject)
  })
  expect(denied).toBe(403)
  expect((await request.post('/contacts')).status()).toBe(404)
  for (const path of ['/.env','/package-lock.json','/releases/contacts/current.json.bak'])
    expect((await request.get(path)).status()).toBe(404)
})

test('unknown application rejected before a release lookup',async ({page})=>{
  await page.goto('/unknown')
  expect(await page.evaluate(async ()=>{
    const {loader}=await import('/packages/runtime/loader.js')
    try { loader('unknown'); return false }
    catch (error) { return error.message==='Invalid application' }
  })).toBe(true)
})
