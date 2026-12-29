import {once} from 'node:events'
import {chromium} from 'playwright'
import {serve} from '../server.mjs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {registry} from '../release.mjs'
import {prepare} from '../remote.mjs'
import {assetPath,checkOrigin,signedDelivery,verifyRollout} from '../dist/packages/runtime/remote.js'

const pointer='/releases/contacts/signed.json'
const read=file=>JSON.parse(readFileSync(file))
const versions=['1.0.0','2.0.0','1.0.0']
const policies=['public, max-age=31536000, immutable','no-cache, must-revalidate']
export async function createDrill(parent,origin){
  checkOrigin(origin)
  const root=mkdtempSync(join(parent,'drill-'))
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
  const trust={origin,keys:{trial:publicKey.export({format:'der',type:'spki'}).toString('base64')},minimum:1}
  writeFileSync(join(root,'trust.json'),JSON.stringify(trust))
  const store=registry(root),pins={}
  for(const version of new Set(versions)){
    const entry=join(root,version+'.js')
    writeFileSync(entry,"export function activate({root}){root.textContent='Cache probe "+version+"'}")
    pins[version]=await store.pack('contacts',version,entry)
  }
  for(const [index,version] of versions.entries()){
    const folder=join(root,String(index+1))
    const save=(path,bytes)=>{
      const file=join(folder,path)
      mkdirSync(dirname(file),{recursive:true})
      writeFileSync(file,bytes,{flag:'wx'})
    }
    const headers=[]
    function rule(path,cache){
      headers.push(path,'  Access-Control-Allow-Origin: *','  Cache-Control: '+cache,'  X-Robots-Tag: noindex','')
    }
    for(const pin of Object.values(pins)){
      const path=assetPath({...pin,id:'contacts'})
      save(path,readFileSync(join(root,'contacts',pin.version,'app.js')))
      rule(path,policies[0])
    }
    const signed=prepare(root,{id:'contacts',kid:'trial',stable:pins[version],revision:index+1,
      ttl:86400000,trust},privateKey)
    save(pointer,JSON.stringify(signed))
    rule(pointer,policies[1])
    save('_headers',headers.join('\n'))
  }
  return root
}

async function checkLab(trust,version){
  const server=serve(0,'dist/releases',{contacts:trust})
  let browser
  try{
    await once(server,'listening')
    browser=await chromium.launch()
    const page=await browser.newPage()
    page.setDefaultTimeout(12000)
    const session=await page.context().newCDPSession(page)
    const cached=new Set(),assets=new Set()
    session.on('Network.requestServedFromCache',e=>cached.add(e.requestId))
    session.on('Network.responseReceived',e=>{
      if(e.response.url.startsWith(trust.origin+'/releases/') && e.response.url.endsWith('.js')){
        assets.add(e.requestId)
        if(e.response.fromDiskCache)cached.add(e.requestId)
      }
    })
    await session.send('Network.enable')
    await page.goto('http://127.0.0.1:'+server.address().port+'/contacts')
    const marker=page.getByText('Cache probe '+version,{exact:true})
    await marker.waitFor()
    await page.getByRole('link',{name:'Access demo'}).click()
    await page.getByText('Read report').waitFor()
    await page.getByRole('link',{name:'Contacts'}).click()
    await marker.waitFor()
    assert([...assets].some(id=>cached.has(id)),'Chromium did not reuse the immutable module')
  }finally{
    await browser?.close()
    server.close()
  }
}

export async function probe(root,step,observe=false){
  assert([1,2,3].includes(step))
  const trust=read(join(root,'trust.json'))
  const hosted=new URL(trust.origin).protocol==='https:'
  const options={redirect:'error',signal:AbortSignal.timeout(30000)}
  const url=trust.origin+pointer
  const response=await fetch(url,options)
  assert.equal(response.status,200)
  const tag=response.headers.get('etag')
  assert(tag)
  assert.match(response.headers.get('cache-control')||'',/\bno-cache\b/i)
  assert.equal(response.headers.get('access-control-allow-origin'),'*')
  const envelope=await response.json()
  assert.deepEqual(envelope,read(join(root,String(step),pointer)))
  const plan=await verifyRollout(envelope,'contacts',trust)
  assert.equal(plan.revision,step)
  assert.equal(plan.stable.version,versions[step-1])
  const conditional=etag=>fetch(url,{...options,headers:{'if-none-match':etag}})
  assert.equal((await conditional(tag)).status,304)
  if(step>1){
    const prior=read(join(root,'result-'+(step-1)+'.json'))
    assert.equal(prior.origin,trust.origin)
    assert.notEqual(prior.tag,tag)
    const updated=await conditional(prior.tag)
    assert.equal(updated.status,200)
    assert.deepEqual(await updated.json(),envelope)
  }
  const load=signedDelivery('contacts',trust,'synthetic')
  const {release,data}=await load(options.signal)
  assert.deepEqual(release,plan.stable)
  const path=assetPath(release)
  assert.deepEqual(Buffer.from(data),readFileSync(join(root,String(step),path)))
  const asset=await fetch(trust.origin+path,options)
  assert.equal(asset.status,200)
  assert.equal(asset.headers.get('access-control-allow-origin'),'*')
  const cache=asset.headers.get('cache-control')||''
  assert.match(cache,/\bimmutable\b/i)
  assert.match(cache,/\bmax-age=31536000\b/i)
  assert.doesNotMatch(cache,/no-store|no-cache|max-age=0\b/i)
  assert.deepEqual(Buffer.from(await asset.arrayBuffer()),Buffer.from(data))
  const edge=asset.headers.get('cf-cache-status')
  if(hosted){
    assert(asset.headers.get('cf-ray'))
    if(!observe || edge!==null)assert.equal(edge,'HIT','Repeat after the edge is warm')
  }
  await checkLab(trust,release.version)
  const result={browserCache:true,cache,conditional:304,previousConditional:step>1?200:null,edgeHit:edge==='HIT',origin:trust.origin,step,tag,edge,version:release.version,hash:release.buildId,checked:new Date().toISOString()}
  if(step===3)assert.equal(result.hash,read(join(root,'result-1.json')).hash)
  writeFileSync(join(root,'result-'+step+'.json'),JSON.stringify(result))
  return result
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,action,target,step]=process.argv
  if(action==='create'){
    assert.match(target,/^https:\/\/[a-z0-9-]+\.pages\.dev$/)
    mkdirSync('dist',{recursive:true})
    console.log(await createDrill('dist',target))
  }else{
    assert(['probe','observe'].includes(action))
    assert.match(read(join(target,'trust.json')).origin,/^https:\/\/[a-z0-9-]+\.pages\.dev$/)
    console.log(await probe(target,Number(step),action==='observe'))
  }
}
