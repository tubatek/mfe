import {createElement,StrictMode,type ComponentType} from 'react'
import {flushSync} from 'react-dom'
import {createRoot} from 'react-dom/client'
import type {Application,Context} from '../runtime/index.js'

export interface ReactProps<E extends object = {}>{context:Context<E>}

/** One React 19 root per activation. Keep errors out of the host trace. */
export function reactApp<E extends object = {}>(component:ComponentType<ReactProps<E>>,
    options:{strict?:boolean}={}):Application<E>{
  return {activate(context){
    context.signal.throwIfAborted()
    let failed=false
    const root=createRoot(context.root,{
      onUncaughtError(){
        failed=true
        if(!context.signal.aborted)context.fail()
      }
    })
    context.onDispose(()=>root.unmount())
    const child=createElement(component,{context})
    flushSync(()=>root.render(options.strict?createElement(StrictMode,null,child):child))
    if(failed)throw Error('React activation failed')
  }}
}
