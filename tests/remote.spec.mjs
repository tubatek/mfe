import {test,expect} from '@playwright/test'
import {createServer} from 'node:http'
import {generateKeyPairSync,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {registry} from '../release.mjs'
import {serve} from '../server.mjs'
import {prepare,publish} from '../remote.mjs'
import {verifyRollout,cohortBucket,assetPath} from '../dist/packages/runtime/remote.js'

const id='contacts'
function pair(){
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
  return {key:privateKey,public:publicKey.export({type:'spki',format:'der'}).toString('base64')}
}
const a=pair(),b=pair()
let root,store,stable
test.beforeEach(async()=>{
  root=mkdtempSync(join(tmpdir(),'tubatek-remote-'))
  store=registry(root)
  stable=await store.pack(id,'1.0.0')
})
test.afterEach(()=>rmSync(root,{recursive:true,force:true}))

test('offline trust overlap, expiry, retirement and signed identity',async()=>{
  const trust={origin:'https://cdn.example.org',keys:{a:a.public,b:b.public},minimum:1}
  const options={trust,id,stable,kid:'a',revision:1}
  const first=prepare(root,options,a.key)
  const next=prepare(root,{...options,kid:'b',revision:2},b.key)
  expect((await verifyRollout(first,id,trust)).revision).toBe(1)
  expect((await verifyRollout(next,id,{...trust,keys:{b:b.public}})).revision).toBe(2)
  for(const change of [{keys:{b:b.public}},{keys:{a:b.public}},{origin:'https://other.example.org'},{minimum:2}]){
    await expect(verifyRollout(first,id,{...trust,...change})).rejects.toThrow()
  }
  for(const change of [{kid:'b'},{payload:first.payload+' '},{signature:''},{extra:1}]){
    await expect(verifyRollout({...first,...change},id,trust)).rejects.toThrow()
  }
  await expect(verifyRollout(first,'projects',trust)).rejects.toThrow()
  const short=prepare(root,{...options,ttl:50},a.key)
  await new Promise(done=>setTimeout(done,70))
  await expect(verifyRollout(short,id,trust)).rejects.toThrow()
  expect(()=>prepare(root,{...options,stable:{...stable,buildId:'0'.repeat(64)}},a.key)).toThrow()
  expect(()=>prepare(root,{...options,percent:10},a.key)).toThrow()
})

test('CDN drill revalidates signed cohorts, blocks altered code and rolls back only Contacts',async({page},info)=>{
  test.setTimeout(90000)
  const objects=new Map(),token=randomUUID(),pointer='/releases/contacts/signed.json'
  let revalidated=0,credentials=0,wrong=false,appReads=0
  const cdn=createServer(async(req,res)=>{
    const path=req.url,old=objects.get(path)
    res.setHeader('Access-Control-Allow-Origin','*')
    if(req.method==='PUT'){
      if(req.headers.authorization!=='Bearer '+token)return res.writeHead(403).end()
      if(old?req.headers['if-match']!==old.etag:req.headers['if-none-match']!=='*')
        return res.writeHead(412).end()
      const chunks=[]
      for await(const chunk of req)chunks.push(chunk)
      const etag='"'+randomUUID()+'"'
      objects.set(path,{etag,body:Buffer.concat(chunks),cache:req.headers['cache-control'],type:req.headers['content-type']})
      return res.writeHead(201,{etag}).end()
    }
    if(req.headers.cookie || req.headers.authorization || req.headers.referer)credentials++
    if(!old)return res.writeHead(404).end()
    const headers={'cache-control':old.cache,etag:old.etag,'content-type':old.type}
    if(path!==pointer)appReads++
    if(path===pointer && req.headers['if-none-match']===old.etag){
      revalidated++
      return res.writeHead(304,headers).end()
    }
    res.writeHead(200,headers).end(wrong && path.endsWith('.js')?'window.unverified=true':old.body)
  }).listen(0,'127.0.0.1')
  await once(cdn,'listening')
  const origin='http://127.0.0.1:'+cdn.address().port
  const trust={origin,keys:{a:a.public,b:b.public},minimum:1}
  const host=serve(0,root,{contacts:trust})
  await once(host,'listening')
  const url='http://127.0.0.1:'+host.address().port
  try{
    await store.pack('projects','1.0.0')
    store.promote('projects','1.0.0')
    const projects=()=>readFileSync(join(root,'projects/current.json'),'utf8')
    const initial=projects()
    const entry=join(root,'candidate.ts')
    writeFileSync(join(root,'events.ts'),readFileSync('examples/workspace/events.ts'))
    writeFileSync(entry,readFileSync('examples/workspace/contacts.ts','utf8').replace('Design','Studio'))
    const canary=await store.pack(id,'2.0.0',entry)
    let previousETag=null
    async function deploy(revision,extra={}){
      const kid=revision===1?'a':'b'
      const opts={trust,id,stable,kid,revision,writeOrigin:origin,previousETag,...extra}
      const envelope=prepare(root,opts,kid==='a'?a.key:b.key)
      const result=await publish(root,envelope,opts,token)
      previousETag=result.etag
      return envelope
    }
    const first=await deploy(1)
    expect(objects.get(pointer).cache).toBe('no-cache, must-revalidate')
    expect(objects.get(assetPath(JSON.parse(first.payload).stable)).cache).toContain('immutable')
    const find=async enabled=>{
      for(let i=0;i<100;i++)if(((await cohortBucket(id,'group'+i))<50)===enabled)return 'group'+i
      throw Error('Missing cohort')
    }
    const chosen=await find(true),control=await find(false)
    await page.goto(url+'/projects')
    await expect(page.locator('#phase')).toHaveText('active')
    const choose=group=>page.evaluate(g=>localStorage.setItem('tubatek.cohort',g),group)
    const load=async version=>{
      await page.goto(url+'/contacts')
      await expect(page.locator('#phase')).toHaveText('active')
      await expect(page.locator('#release')).toHaveText(version)
      await expect(page.locator('#outlet')).toContainText(version==='1.0.0'?'Design':'Studio')
    }
    await choose(chosen)
    await load('1.0.0')
    await load('1.0.0')
    const second=await deploy(2,{canary,percent:50})
    await expect(publish(root,first,{trust,id,writeOrigin:origin,previousETag:null},token)).rejects.toThrow(/412/)
    const conditional=await fetch(origin+pointer,{headers:{'if-none-match':previousETag}})
    expect(conditional.status).toBe(304)
    wrong=true
    await page.goto(url+'/contacts')
    await expect(page.locator('#phase')).toHaveText('error')
    expect(await page.evaluate(()=>window.unverified)).toBeUndefined()
    wrong=false
    const failedAt=performance.now()
    await deploy(3)
    await load('1.0.0')
    const rollbackMs=Math.round(performance.now()-failedAt)
    expect(rollbackMs).toBeLessThan(15000)
    // A corrupt response may remain in browser caches. Never reuse its URL.
    const repaired=await store.pack(id,'2.0.1',entry)
    await deploy(4,{canary:repaired,percent:50})
    await load('2.0.1')
    await load('2.0.1')
    await choose(control)
    await load('1.0.0')
    await choose(chosen)
    await deploy(5,{stable:repaired})
    await choose(control)
    await load('2.0.1')
    const before=appReads
    const broken=objects.get(pointer)
    broken.body=Buffer.from(JSON.stringify({...second,signature:''}))
    broken.etag='"bad"'
    previousETag=broken.etag
    await page.goto(url+'/contacts')
    await expect(page.locator('#phase')).toHaveText('error')
    expect(appReads).toBe(before)
    await page.getByRole('link',{name:'Projects'}).click()
    await expect(page.locator('#phase')).toHaveText('active')
    const start=performance.now()
    await deploy(6)
    await load('1.0.0')
    const recoveryMs=Math.round(performance.now()-start)
    expect(projects()).toBe(initial)
    expect(credentials).toBe(0)
    expect(recoveryMs).toBeLessThan(15000)
    console.log('recovery',process.platform,info.project.name,rollbackMs,recoveryMs,'ms, HTTP 304 count',revalidated)
  }finally{
    for(const server of [host,cdn]){server.close();server.closeAllConnections()}
  }
})
