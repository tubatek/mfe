import {createWorkspace, type Application} from './vendor/runtime/index.js'

const nav=document.querySelector('nav')!
const outlet=document.querySelector('main')!
const list: {id:string, template:string, sha256:string}[]=await fetch('/manifest.json',{redirect:'error'}).then(r=>r.json()).then(m=>m.apps)
const workspace=createWorkspace(outlet,list.map(({id,sha256})=>{
  const path='/'+id
  let cached: Application | undefined
  return {id,path,async load(signal){
    if (cached) return cached
    const response=await fetch('/apps/'+id+'.js',{signal,redirect:'error',mode:'same-origin'})
    if (!response.ok) throw Error('Missing entry')
    const bytes=await response.arrayBuffer()
    const digest=await crypto.subtle.digest('SHA-256',bytes)
    const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
    if (hash!==sha256) throw Error('Integrity mismatch')
    signal.throwIfAborted()
    const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}))
    try {
      const module=await import(url)
      if(typeof module.activate!=='function') throw Error('Invalid entry')
      cached=module as Application
      return cached
    } finally {URL.revokeObjectURL(url)}
  }}
}),{observe({app,step}){
  if(step==='dispose')return
  for(const link of nav.querySelectorAll('a')){
    if(link.pathname==='/'+app)link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
}})
for(const {id,template} of list){
  const link=document.createElement('a')
  link.href='/'+id
  link.textContent=id+' · '+template
  link.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return
    event.preventDefault()
    void workspace.open(link.pathname)
  })
  nav.append(link)
}
if(location.pathname==='/' && list.length) history.replaceState(null,'','/'+list[0].id)
if(list.length) await workspace.start()
else outlet.textContent='Add an app with npm run tubatek -- add contacts --template vue'
