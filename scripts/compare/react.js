import {createElement as h} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
export function mount(root,id){
  const app=createRoot(root)
  const List=()=>h('article',null,h('h1',null,id),h('ul',null,
    Array.from({length:100},(_,i)=>h('li',{key:i},id+' '+i))))
  flushSync(()=>app.render(h(List)))
  return ()=>app.unmount()
}
