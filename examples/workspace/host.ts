import type {Capability,Session} from '../../packages/runtime/index.js'

type Decision='allowed'|'denied'|'unavailable'
type Ports={
  identity:()=>Session
  enabled:()=>boolean
  audit:(decision:Decision)=>void
}
export function reportHost(ports:Ports){
  function available(){
    try{return ports.enabled()===true}catch{return false}
  }
  const capability:Capability={
    name:'report.read',
    authorize:({session,path})=>available() && path.length===1 && path[0]==='access' &&
      session.tenant==='north' && session.role==='reviewer',
    request:value=>value===null,
    response:value=>typeof value==='string',
    handle:()=> 'Sample report · 3 open tasks'
  }
  function record(ok:boolean){
    const decision=!available()?'unavailable':ok?'allowed':'denied'
    ports.audit(decision)
    return decision
  }
  return {identity:ports.identity,capability,record}
}
