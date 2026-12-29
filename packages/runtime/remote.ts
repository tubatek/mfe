import {checkId,validate,type manifest} from './manifest.js'

type Release=ReturnType<typeof manifest>
export interface Trust {
  origin:string
  keys:Readonly<Record<string,string>>
  minimum:number
}
export interface Rollout {
  format:'tubatek-release/1'
  origin:string
  id:string
  revision:number
  issued:number
  expires:number
  stable:Release
  canary:Release|null
  percent:number
}
export interface Envelope {kid:string;payload:string;signature:string}
const encode=(s:string)=>new TextEncoder().encode(s)
function requireValue(ok:unknown):asserts ok {
  if(!ok)throw Error('Untrusted release')
}
export function checkOrigin(origin:string){
  const url=new URL(origin)
  requireValue(url.origin===origin && (url.protocol==='https:' ||
    (url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname))))
  return origin
}
function bytes(s:string){
  requireValue(typeof s==='string' && s.length<=512)
  const raw=atob(s)
  requireValue(btoa(raw)===s)
  return Uint8Array.from(raw,ch=>ch.charCodeAt(0))
}
function fields(value:object,keys:string){
  requireValue(value && Object.keys(value).sort().join(',')===keys)
}
export function checkPlan(plan:Rollout,id:string,origin:string,minimum:number){
  fields(plan,'canary,expires,format,id,issued,origin,percent,revision,stable')
  checkId(id)
  const now=Date.now()
  requireValue(plan.format==='tubatek-release/1' && plan.origin===checkOrigin(origin) && plan.id===id &&
    Number.isSafeInteger(minimum) && minimum>0 && Number.isSafeInteger(plan.revision) && plan.revision>=minimum &&
    Number.isSafeInteger(plan.issued) && Number.isSafeInteger(plan.expires) &&
    plan.issued<=now && plan.expires>now && plan.expires-plan.issued<=86400000 &&
    Number.isInteger(plan.percent) && plan.percent>=0 && plan.percent<100 &&
    (plan.canary===null)===(plan.percent===0))
  const stable=validate(plan.stable,id,plan.stable.version,plan.stable.buildId,2)
  if(plan.canary!==null){
    validate(plan.canary,id,plan.canary.version,plan.canary.buildId,2)
    requireValue(stable.version!==plan.canary.version)
  }
}
export async function verifyRollout(envelope:Envelope,id:string,trust:Trust):Promise<Rollout>{
  fields(envelope,'kid,payload,signature')
  const {kid,payload,signature}=envelope
  requireValue(typeof kid==='string' && /^[a-z0-9-]{1,64}$/.test(kid) &&
    Object.hasOwn(trust.keys,kid) && typeof payload==='string' && payload.length<=16384)
  const key=await crypto.subtle.importKey('spki',bytes(trust.keys[kid]),
    {name:'ECDSA',namedCurve:'P-256'},false,['verify'])
  requireValue(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(signature),
    encode('tubatek-release/1\n'+kid+'\n'+payload)))
  const plan=JSON.parse(payload)
  checkPlan(plan,id,trust.origin,trust.minimum)
  return plan
}
export async function cohortBucket(id:string,cohort:string){
  checkId(id)
  requireValue(typeof cohort==='string' && cohort.length>0 && cohort.length<=256)
  const digest=await crypto.subtle.digest('SHA-256',encode(JSON.stringify([id,cohort])))
  return Math.floor(new DataView(digest).getUint32(0)*100/4294967296)
}
export function assetPath(release:Release){
  return '/releases/'+release.id+'/'+release.version+'/'+release.buildId+'.js'
}
export function signedDelivery(id:string,config:Trust,cohort:string){
  checkId(id)
  const trust={...config,keys:{...config.keys}}
  const origin=checkOrigin(trust.origin)
  let highest=0,last=''
  return async(signal:AbortSignal)=>{
    const options={signal,mode:'cors',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'} as const
    const pointer=await fetch(origin+'/releases/'+id+'/signed.json',{...options,cache:'no-cache'})
    requireValue(pointer.ok)
    const envelope=await pointer.json()
    const plan=await verifyRollout(envelope,id,trust)
    const bucket=await cohortBucket(id,cohort)
    requireValue(plan.revision>highest || (plan.revision===highest && envelope.payload===last))
    highest=plan.revision
    last=envelope.payload
    const release=plan.canary && bucket<plan.percent ? plan.canary : plan.stable
    const response=await fetch(origin+assetPath(release),options)
    requireValue(response.ok)
    const data=await response.arrayBuffer()
    const hash=await crypto.subtle.digest('SHA-256',data)
    signal.throwIfAborted()
    requireValue(plan.revision===highest && plan.expires>Date.now() &&
      Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===release.buildId)
    return {release,data,expires:plan.expires}
  }
}
