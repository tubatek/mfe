import { test, expect } from '@playwright/test'
import { build } from 'esbuild'

test('independent releases via a native import map, promotion and rollback', async ({page}) => {
  const apps = new Map()
  for (const [name,version] of [['orders',1],['orders',2],['stock',1]]) {
    // Each pipeline can produce this ESM entry without a shell dependency.
    const result = await build({stdin:{contents:`
      export function activate(ctx) { ctx.root.textContent = '${name} v${version}' }
    `},write:false,bundle:true,format:'esm'})
    apps.set('https://'+name+'.example.test/v'+version+'/app.js',result.outputFiles[0].text)
  }
  const shell = `
    import {createWorkspace} from '@tubatek/mfe'
    const host = createWorkspace(document.querySelector('main'),[
      {id:'orders',path:'/orders',load:()=>import('@demo/orders')},
      {id:'stock',path:'/stock',load:()=>import('@demo/stock')}
    ])
    await host.start()
    document.querySelector('button').onclick=()=>host.open('/stock')
  `
  let version=1
  const fetched=[]
  await page.route('https://*.example.test/**',route=>{
    const url=route.request().url()
    fetched.push(url)
    return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:apps.get(url)})
  })
  await page.route('**/orders',route=>{
    const imports={
      '@tubatek/mfe':'/packages/runtime/index.js',
      '@demo/orders':'https://orders.example.test/v'+version+'/app.js',
      '@demo/stock':'https://stock.example.test/v1/app.js'
    }
    return route.fulfill({contentType:'text/html',body:`<!doctype html>
      <script type="importmap">${JSON.stringify({imports})}</script>
      <main></main><button>Stock</button><script type="module">${shell}</script>`})
  })
  for (const release of [1,2,1]) {
    version=release
    fetched.length=0
    await page.goto('/orders')
    await expect(page.locator('main')).toHaveText('orders v'+release)
    expect(fetched).toEqual(['https://orders.example.test/v'+release+'/app.js'])
    await page.getByRole('button').click()
    await expect(page.locator('main')).toHaveText('stock v1')
    expect(fetched[1]).toBe('https://stock.example.test/v1/app.js')
  }
})
