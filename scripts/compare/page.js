import {createWorkspace,createRetainedView,createWarmLoader} from '../../cdn/index.js'
import {registerApplication,start,getMountedApps} from 'single-spa'
import {mount} from 'fixture'

const root=document.querySelector('main')
const ids=['alpha','beta']
let go,stop
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
async function check(id){
  if(root.querySelectorAll('li').length!==100||root.querySelector('h1')?.textContent!==id||
     root.querySelector('li:last-child')?.textContent!==id+' 99')throw Error('Incorrect view: '+id)
}
async function run(mode){
  let mounts=0,disposed=0
  function create(node,id){
    mounts++
    const dispose=mount(node,id)
    return ()=>{disposed++;dispose()}
  }
  if(mode==='single-spa'){
    for(const id of ids){
      let dispose
      registerApplication({name:id,activeWhen:'/'+id,app:async()=>({
        bootstrap:async()=>{},
        mount:async()=>{
          const node=document.createElement('section')
          root.append(node)
          dispose=create(node,id)
        },
        unmount:async()=>{dispose();root.replaceChildren()}
      })})
    }
    const routed=()=>new Promise(resolve=>window.addEventListener('single-spa:routing-event',resolve,{once:true}))
    const initial=routed()
    start()
    await initial
    go=async id=>{
      const ready=routed()
      history.pushState(null,'','/'+id)
      await ready
      if(id&&getMountedApps().join()!==id)throw Error('Unexpected mounted apps')
    }
    stop=()=>go('')
  }else{
    const session=new AbortController()
    const host=createWorkspace(root,ids.map(id=>{
      const loader=createWarmLoader(session.signal,async()=>mode==='retained'
        ?createRetainedView(session.signal,({root})=>({
          dispose:create(root,id),suspend:()=>true,resume(){}
        }))
        :{activate:({root})=>create(root,id)})
      return {id,path:'/'+id,load:loader.load}
    }))
    await host.start()
    go=id=>host.open('/'+id)
    stop=()=>{session.abort();host.stop()}
  }
  const samples=[]
  for(let i=0;i<46;i++){
    const id=ids[i%2]
    await frame()
    const t=performance.now()
    await go(id)
    const commit=performance.now()-t
    await check(id)
    await frame()
    await frame()
    const ready=performance.now()-t
    await check(id)
    samples.push({commit,ready})
  }
  await stop()
  if(root.children.length||mounts!==disposed||mounts!==(mode==='retained'?2:46))throw Error('Cleanup failed')
  return {mounts,disposed,samples}
}
window.run=run
