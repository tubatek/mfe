import {createWorkspace} from '@tubatek/mfe'
import {runContract} from '@tubatek/mfe/testing'
import {defineVueApplication} from '@tubatek/mfe/vue'
import {getCurrentInstance,h,inject,nextTick,onUnmounted,ref} from 'vue'

function check(value,message){
  if(!value)throw new Error(message)
}

function trackNavigationListeners(){
  const listeners=new Map([['popstate',new Set()],['hashchange',new Set()]])
  const add=window.addEventListener
  const remove=window.removeEventListener
  window.addEventListener=function(type,callback,options){
    listeners.get(type)?.add(callback)
    return add.call(this,type,callback,options)
  }
  window.removeEventListener=function(type,callback,options){
    listeners.get(type)?.delete(callback)
    return remove.call(this,type,callback,options)
  }
  return {
    count:()=>[...listeners.values()].reduce((sum,callbacks)=>sum+callbacks.size,0),
    restore(){
      window.addEventListener=add
      window.removeEventListener=remove
    }
  }
}

async function checkVue(outlet,navigation){
  const key=Symbol('fixture')
  const contexts=new Map()
  const cleanup=[]
  const pulse=new EventTarget()
  let pulses=0
  let mounts=0
  const application=defineVueApplication({
    component:{setup(){
      const fixture=inject(key)
      check(fixture && getCurrentInstance()?.appContext.app===fixture.app,
        'Host Vue must see the adapter app and its injected value')
      mounts++
      onUnmounted(()=>cleanup.push('unmount '+fixture.tenant))
      return ()=>h('p',fixture.tenant+fixture.route.value)
    }},
    setup(app,ctx){
      const fixture={app,tenant:ctx.session.tenant,route:ref(ctx.route.href)}
      contexts.set(app,fixture)
      app.provide(key,fixture)
      ctx.resources.listen(pulse,'pulse',()=>pulses++)
      return ()=>{
        contexts.delete(app)
        cleanup.push('release '+fixture.tenant)
      }
    },
    update(app,ctx){
      contexts.get(app).route.value=ctx.route.href
    }
  })
  const workspace=createWorkspace(outlet,[
    {id:'fixture',path:'/contract',load:async()=>application}
  ],{session:{tenant:'first',locale:'en'}})
  const signal=()=>pulse.dispatchEvent(new Event('pulse'))

  try{
    await workspace.start()
    const first=outlet.querySelector('p')
    check(workspace.phase==='active' && first?.textContent==='first/contract','Vue must mount')
    check(navigation.count()===2,'Start must attach both navigation listeners')
    signal()
    await workspace.open('/contract?view=next')
    await nextTick()
    check(outlet.querySelector('p')===first && first.textContent==='first/contract?view=next',
      'Route update must reuse the DOM and render the host Vue ref')
    signal()
    await workspace.switchSession({tenant:'second',locale:'en'})
    check(!first.isConnected && outlet.textContent==='second/contract?view=next',
      'Session switch must mount a fresh Vue app')
    signal()
  }finally{
    workspace.stop()
  }
  workspace.stop()
  signal()
  check(mounts===2 && pulses===3 && contexts.size===0,'Expected two mounts and no retained resources')
  check(cleanup.join(',')==='unmount first,release first,unmount second,release second',
    'Expected one Vue unmount and one setup cleanup per session')
  check(workspace.phase==='stopped' && !outlet.childElementCount,'Stop must empty the outlet')
}

async function checkStopDuringBind(outlet,navigation,version){
  let mounts=0
  const workspace=createWorkspace(outlet,[{id:'fixture',path:'/contract',load:async()=>({
    activate(){mounts++}
  })}],{bind(){workspace.stop()}})
  try{
    await workspace.start()
    const actual=[workspace.phase,outlet.childElementCount,mounts,navigation.count()]
    // 1.2.0 restarted navigation after the bind callback had stopped the host.
    const expected=version==='1.2.0'?['active',1,1,2]:['stopped',0,0,0]
    check(actual.every((value,index)=>value===expected[index]),
      'Unexpected stop-during-bind result '+JSON.stringify(actual))
  }finally{
    workspace.stop()
  }
  check(navigation.count()===0 && !outlet.childElementCount,
    'Fixture must clear the outlet and release all navigation listeners')
}

window.checkRelease=async version=>{
  const navigation=trackNavigationListeners()
  try{
    let active=0
    const result=await runContract({activate({root,session}){
      root.textContent=session.tenant
      active++
      return ()=>{active--}
    }},{
      rendered:(root,tenant)=>root.textContent===tenant && active===1,
      released:()=>active===0
    })
    check(result.ok,'Public contract test failed: '+result.code)
    const outlet=document.querySelector('main')
    await checkVue(outlet,navigation)
    check(navigation.count()===0,'Normal stop must remove navigation listeners')
    await checkStopDuringBind(outlet,navigation,version)
  }finally{
    navigation.restore()
  }
}
