import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {registry} from '../release.mjs'
import {prepare} from '../remote.mjs'
import {signedDelivery} from '../dist/packages/runtime/remote.js'

// Serve valid signed plans out of order to one long-lived loader.
const root=mkdtempSync(join(tmpdir(),'tubatek-replay-'))
let pointer,downloads=0
const server=createServer((req,res)=>{
  if(req.url.endsWith('/signed.json'))return res.end(JSON.stringify(pointer))
  downloads++
  res.end(readFileSync(join(root,'contacts/1.0.0/app.js')))
}).listen(0,'127.0.0.1')
try{
  await once(server,'listening')
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
  const trust={origin:'http://127.0.0.1:'+server.address().port,minimum:1,
    keys:{test:publicKey.export({type:'spki',format:'der'}).toString('base64')}}
  const id='contacts'
  const stable=await registry(root).pack(id,'1.0.0')
  const sign=(revision,ttl=60000)=>prepare(root,{id,stable,kid:'test',revision,trust,ttl},privateKey)
  const delivery=signedDelivery(id,trust,'stable-cohort')
  const load=()=>delivery(new AbortController().signal)
  const current=sign(2)
  pointer=current
  await load()
  for(pointer of [sign(1),sign(2,120000)]){
    await assert.rejects(load,/Untrusted release/)
  }
  assert.equal(downloads,1)
  pointer=current
  await load()
  pointer=sign(3)
  await load()
  assert.equal(downloads,3)
  console.log(process.platform,'Replay and revision collision blocked before asset fetch. Renewal accepted.')
}finally{
  server.close()
  server.closeAllConnections()
  rmSync(root,{recursive:true,force:true})
}
