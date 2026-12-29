import '@angular/compiler'
import {Component,inject} from '@angular/core'
import {createElement as h,useLayoutEffect,useState} from 'react'
import {h as vueH,onMounted,onUnmounted} from 'vue'
import {createWorkspace,type Application,type Context} from '../packages/runtime/index.js'
import {angularApp,MFE_CONTEXT} from '../packages/angular/index.js'
import {elementApp} from '../packages/elements/index.js'
import {reactApp} from '../packages/react/index.js'
import {vueApp} from '../packages/vue/index.js'

const stats={opened:0,closed:0,hits:0,commits:0}
function listen(ctx:Context){
  stats.opened++
  const ping=()=>{stats.hits++}
  window.addEventListener('adapter-ping',ping)
  const fail=()=>ctx.fail()
  window.addEventListener('adapter-fail',fail)
  return ()=>{
    stats.closed++
    window.removeEventListener('adapter-ping',ping)
    window.removeEventListener('adapter-fail',fail)
  }
}
class Draft extends HTMLElement{
  context!:Context
  off?:()=>void
  connectedCallback(){this.textContent=this.context.session.tenant;this.off=listen(this.context)}
  disconnectedCallback(){this.off?.()}
}
customElements.define('tt-contract',Draft)

class Sample {
  context=inject(MFE_CONTEXT)
  off=listen(this.context)
  ngOnDestroy(){this.off()}
}
Component({standalone:true,selector:'tt-sample',template:'{{context.session.tenant}}'})(Sample)

const apps:Record<string,Application>={
  vanilla:{activate(ctx){ctx.root.textContent=ctx.session.tenant;return listen(ctx)}},
  vue:vueApp(ctx=>({setup(){
    let off:()=>void
    onMounted(()=>{off=listen(ctx)})
    onUnmounted(()=>off())
    return ()=>vueH('span',ctx.session.tenant)
  }})),
  react:reactApp(({context})=>{
    useLayoutEffect(()=>{stats.commits++})
    useLayoutEffect(()=>listen(context),[context])
    const [n,set]=useState(0)
    return h('button',{onClick:()=>set(value=>value+1)},context.session.tenant+' '+n)
  },{strict:true}),
  element:elementApp<{},Draft>('tt-contract',(el,ctx)=>{el.context=ctx}),
  angular:angularApp(Sample)
}
const id=location.pathname.slice(1)
const workspace=createWorkspace(document.querySelector('main')!,[
  {id,path:'/'+id,load:async()=>apps[id]}
],{session:{tenant:'first',locale:'en'}})
Object.assign(window,{workspace,stats})
void workspace.start()
