import type { Application } from './index.js'
import { checkId, manifest, validate } from './manifest.js'

export function loader<E extends object>(id: string, guard?: (signal:AbortSignal)=>Promise<void>,
    verified?: (version:string)=>void) {
  checkId(id)
  // Pin a verified app for this page. A refresh discovers a new deployment.
  let cached: {app:Application<E>, version:string} | undefined
  return async (signal: AbortSignal) => {
    await guard?.(signal)
    signal.throwIfAborted()
    if (!cached) {
      async function get(path:string) {
        const response=await fetch(path,{signal,redirect:'error',mode:'same-origin',cache:'no-store'})
        if (!response.ok) throw Error('Missing release')
        return response
      }
      const {version,buildId}=await (await get('/releases/'+id+'/current.json')).json()
      const expected=manifest(id,version,buildId)
      const data=await (await get(expected.entry.replace('app.js','manifest.json'))).json()
      validate(data,id,version,buildId)
      const bytes=await (await get(expected.entry)).arrayBuffer()
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
      if (hash!==buildId) throw Error('Integrity mismatch')
      signal.throwIfAborted()
      const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}))
      try {
        const app=await import(url)
        signal.throwIfAborted()
        if (typeof app.activate!=='function') throw Error('Invalid entry')
        cached={app,version}
      } finally { URL.revokeObjectURL(url) }
    }
    verified?.(cached.version)
    return cached.app
  }
}
