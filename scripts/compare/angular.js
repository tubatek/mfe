import '@angular/compiler'
import {createApplication} from '@angular/platform-browser'
import {Component,createComponent,enableProdMode} from '@angular/core'
enableProdMode()
const app=await createApplication()
class List { rows=Array.from({length:100},(_,i)=>i) }
Component({standalone:true,selector:'sample-list',
  template:'<article><h1>{{id}}</h1><ul>@for(i of rows;track i){<li>{{id}} {{i}}</li>}</ul></article>'})(List)
export function mount(root,id){
  const ref=createComponent(List,{hostElement:root,environmentInjector:app.injector})
  ref.instance.id=id
  app.attachView(ref.hostView)
  ref.changeDetectorRef.detectChanges()
  return ()=>ref.destroy()
}
