import {signedDelivery,type Trust} from './remote.js'
import type { Application } from './index.js'
import { checkId, manifest, validate, labDependencies, vueVersion } from './manifest.js'

const shared=labDependencies(async()=>{
  const vue=await import('vue')
  if (vue.version!==vueVersion) throw Error('Unexpected Vue version')
  return vue
})

export function loader<E extends object>(id: string, guard?: (signal:AbortSignal)=>Promise<void>,
    verified?: (version:string, dependencies:string)=>void, remote?:Trust & {cohort:string}) {
  checkId(id)
  const deliver=remote?signedDelivery(id,remote,remote.cohort):undefined
  // Local deployments stay pinned for this page. Signed remote pointers revalidate on each mount.
  let cached: {app:Application<E>, version:string, dependencies:string} | undefined
  return async (signal: AbortSignal) => {
    await guard?.(signal)
    signal.throwIfAborted()
    if (deliver || !cached) {
      async function local(){
        async function get(path:string) {
          const response=await fetch(path,{signal,redirect:'error',mode:'same-origin',cache:'no-store'})
          if (!response.ok) throw Error('Missing release')
          return response
        }
        const {version,buildId,schemaVersion}=await (await get('/releases/'+id+'/current.json')).json()
        const expected=manifest(id,version,buildId)
        const data=await (await get(expected.entry.replace('app.js','manifest.json'))).json()
        const release=validate(data,id,version,buildId,schemaVersion)
        const bytes=await (await get(expected.entry)).arrayBuffer()
        const digest=await crypto.subtle.digest('SHA-256',bytes)
        const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
        if (hash!==buildId) throw Error('Integrity mismatch')
        return {release,data:bytes,expires:Infinity}
      }
      const {release,data:bytes,expires}=await (deliver?deliver(signal):local())
      const {version}=release
      signal.throwIfAborted()
      await shared.load(id)
      signal.throwIfAborted()
      if(Date.now()>=expires)throw Error("Expired release")
      const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}))
      try {
        const app=await import(url)
        signal.throwIfAborted()
        if (typeof app.activate!=='function') throw Error('Invalid entry')
        cached={app,version,dependencies:release.lock.map(p=>p.name+'@'+p.version).join(', ') || 'None'}
      } finally { URL.revokeObjectURL(url) }
    }
    verified?.(cached.version,cached.dependencies)
    return cached.app
  }
}
