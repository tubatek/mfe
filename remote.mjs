import {sign,createHash,createPrivateKey} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {registry} from './release.mjs'
import {assetPath,checkOrigin,checkPlan,verifyRollout} from './dist/packages/runtime/remote.js'

const hash=data=>createHash('sha256').update(data).digest('hex')
const immutable='public, max-age=31536000, immutable'
const revalidate='no-cache, must-revalidate'

export function prepare(root,options,key){
  const {id,revision,kid,stable,canary,percent=0,trust,ttl=3600000}=options
  if(key.type!=='private' || key.asymmetricKeyType!=='ec' || key.asymmetricKeyDetails.namedCurve!=='prime256v1')
    throw Error('Expected P-256 signing key')
  const store=registry(root)
  function inspect(pin){
    if(typeof pin?.buildId!=='string')throw Error('Missing approved build hash')
    return store.inspect(id,pin.version,pin.buildId,2)
  }
  const issued=Date.now()
  const plan={format:'tubatek-release/1',origin:trust.origin,id,revision,issued,expires:issued+ttl,
    stable:inspect(stable),canary:canary==null?null:inspect(canary),percent}
  checkPlan(plan,id,trust.origin,trust.minimum)
  const payload=JSON.stringify(plan)
  const signature=sign('sha256',Buffer.from('tubatek-release/1\n'+kid+'\n'+payload),
    {key,dsaEncoding:'ieee-p1363'}).toString('base64')
  return {kid,payload,signature}
}

// The write endpoint must implement conditional PUT. Never send credentials to the read endpoint.
export async function publish(root,envelope,{trust,writeOrigin,previousETag,id},token){
  const plan=await verifyRollout(envelope,id,trust)
  const base=checkOrigin(writeOrigin)
  if(!token || (previousETag!==null && (typeof previousETag!=='string' ||
      !/^"[a-zA-Z0-9._-]+"$/.test(previousETag))))throw Error('Missing write authorization or precondition')
  async function put(path,body,type,cache,condition){
    const response=await fetch(base+path,{method:'PUT',body,redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{authorization:'Bearer '+token,'content-type':type,'cache-control':cache,...condition}})
    await response.body?.cancel()
    return response
  }
  for(const release of [plan.stable,plan.canary]){
    if(!release)continue
    const bytes=readFileSync(join(root,id,release.version,'app.js'))
    if(hash(bytes)!==release.buildId)throw Error('Bundle changed after signing')
    const path=assetPath(release)
    const written=await put(path,bytes,'text/javascript',immutable,{'if-none-match':'*'})
    if(!written.ok && written.status!==412)throw Error('Asset upload failed')
    const read=await fetch(plan.origin+path,{redirect:'error',signal:AbortSignal.timeout(15000)})
    if(!read.ok || hash(Buffer.from(await read.arrayBuffer()))!==release.buildId)
      throw Error('CDN verification failed')
  }
  checkPlan(plan,id,trust.origin,trust.minimum)
  const result=await put('/releases/'+id+'/signed.json',JSON.stringify(envelope),'application/json',
    revalidate,previousETag===null?{'if-none-match':'*'}:{'if-match':previousETag})
  if(!result.ok)throw Error('Pointer update rejected: '+result.status)
  return {id,revision:plan.revision,etag:result.headers.get('etag')}
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const options=JSON.parse(readFileSync(process.argv[2],'utf8'))
  const root=process.env.RELEASE_DIR||'dist/releases'
  const key=createPrivateKey(readFileSync(process.env.TUBATEK_KEY_FILE))
  const signed=prepare(root,options,key)
  console.log(await publish(root,signed,options,process.env.TUBATEK_UPLOAD_TOKEN))
}
