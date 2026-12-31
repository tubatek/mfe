import {createApp,h} from 'vue'
export function mount(root,id){
  const app=createApp({render:()=>h('article',[h('h1',id),h('ul',Array.from({length:100},(_,i)=>h('li',id+' '+i)))])})
  app.mount(root)
  return ()=>app.unmount()
}
