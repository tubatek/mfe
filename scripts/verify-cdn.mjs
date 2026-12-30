import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {chromium} from '@playwright/test'

const {version}=JSON.parse(readFileSync('package.json'))
assert.match(version,/^\d+\.\d+\.\d+$/)
const base='https://cdn.jsdelivr.net/gh/tubatek/mfe@v'+version+'/cdn/'
const sums=readFileSync('cdn/SHA256SUMS')
const hash=data=>createHash('sha256').update(data).digest('hex')
const expected=new Map([['SHA256SUMS',hash(sums)]])
for(const line of sums.toString().trimEnd().split('\n')){
  const match=/^([a-f0-9]{64})  ([\w.-]+)$/.exec(line)
  assert.ok(match,'Invalid checksum entry')
  const [,digest,file]=match
  assert.ok(!expected.has(file),'Duplicate '+file)
  expected.set(file,digest)
}
assert.deepEqual([...expected.keys()].sort(),readdirSync('cdn').sort())
for(const [file,digest] of expected){
  assert.equal(hash(readFileSync('cdn/'+file)),digest,file)
  if(file!=='SHA256SUMS')assert.equal(hash(readFileSync('dist/preview-unpacked/package/'+file)),digest,'npm mismatch: '+file)
}

if(process.argv.includes('--local')){
  console.log('CDN manifest and npm archive match')
  process.exit(0)
}

async function download(url,digest,js=false){
  for(let attempt=1;attempt<=12;attempt++){
    let response,bytes
    try{
      response=await fetch(url,{signal:AbortSignal.timeout(15000)})
      if(!response.ok)throw Error('HTTP '+response.status)
      bytes=Buffer.from(await response.arrayBuffer())
    }catch(error){
      if(attempt===12)throw Error(url+': '+error.message)
      console.warn(url,error.message,'retrying in 15s')
      await sleep(15000)
      continue
    }
    assert.equal(hash(bytes),digest,'SHA-256 mismatch: '+url)
    if(js){
      assert.match(response.headers.get('content-type')??'',/^(application|text)\/javascript\b/i,url)
      assert.equal(response.headers.get('access-control-allow-origin'),'*',url)
    }
    console.log('Verified',url)
    return bytes
  }
}

await download('https://github.com/tubatek/mfe/releases/download/v'+version+'/SHA256SUMS',hash(sums))
const assets=new Map()
await Promise.all([...expected].map(async ([file,digest])=>{
  assets.set(base+file,await download(base+file,digest,file.endsWith('.js')))
}))

// Only execute bytes already checked against the reviewed build and npm archive.
const browser=await chromium.launch()
try{
  const page=await browser.newPage()
  const host='http://localhost:19877/'
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(url===host)return route.fulfill({contentType:'text/html',body:
      '<script type="importmap">{"imports":{"vue":"/vue-peer.js"}}</script><main></main>'})
    if(url===host+'vue-peer.js')return route.fulfill({path:'node_modules/vue/dist/vue.esm-browser.prod.js',contentType:'application/javascript'})
    if(!assets.has(url))return route.abort()
    return route.fulfill({body:assets.get(url),contentType:'application/javascript',headers:{'access-control-allow-origin':'*'}})
  })
  await page.goto(host)
  const actual=await page.evaluate(async base=>{
    const entries={}
    for(const name of ['index','testing','vue']){
      const mod=await import(base+name+'.js')
      entries[name==='index'?'.':'./'+name]=Object.keys(mod).sort()
    }
    const {createWorkspace}=await import(base+'index.js')
    const app=createWorkspace(document.querySelector('main'),[{id:'hello',path:'/hello',
      async load(){return {activate({root}){root.textContent='TubaTek'}}}}])
    await app.start()
    await app.open('/hello')
    const text=document.querySelector('main').textContent
    await app.stop()
    return {entries,text}
  },base)
  assert.equal(actual.text,'TubaTek')
  assert.deepEqual(actual.entries,JSON.parse(readFileSync('docs/api-1.1.json')).bindings)
  console.log('Verified',assets.size,'CDN files and Chromium runtime, testing and Vue exports for',version)
}finally{await browser.close()}
