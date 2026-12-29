import type {Application,Context,Dispose} from '../runtime/index.js'

/** Register the definition once in the shell. Each mount gets a new element. */
export function elementApp<E extends object = {},T extends HTMLElement = HTMLElement>(
    tag:string,configure?:(element:T,context:Context<E>)=>void|Dispose):Application<E>{
  return {activate(context){
    context.signal.throwIfAborted()
    const definition=customElements.get(tag)
    if(!definition)throw Error('Missing custom element definition')
    const element=document.createElement(tag) as T
    if(!(element instanceof definition))throw Error('Custom element creation failed')
    context.onDispose(()=>element.remove())
    const dispose=configure?.(element,context)
    if(dispose)context.onDispose(dispose)
    context.signal.throwIfAborted()
    context.root.append(element)
  }}
}
