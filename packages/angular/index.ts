import {createComponent,ErrorHandler,InjectionToken,type Type,type Provider,type EnvironmentProviders} from '@angular/core'
import {createApplication} from '@angular/platform-browser'
import type {Application,Context} from '../runtime/index.js'

export const MFE_CONTEXT=new InjectionToken<Context>('TubaTek host context')

/** Standalone Angular components, each with a private application injector. */
export function angularApp<E extends object = {}>(component:Type<unknown>,
    providers:readonly (Provider|EnvironmentProviders)[]=[]):Application<E>{
  return {async activate(context){
    context.signal.throwIfAborted()
    const app=await createApplication({providers:[
      ...providers,
      {provide:MFE_CONTEXT,useValue:context},
      {provide:ErrorHandler,useValue:{handleError:()=>context.fail()}}
    ]})
    // onDispose runs immediately if a navigation won the bootstrap race.
    context.onDispose(()=>app.destroy())
    context.signal.throwIfAborted()
    const ref=createComponent(component,{hostElement:context.root,environmentInjector:app.injector})
    context.onDispose(()=>{if(!ref.hostView.destroyed)ref.destroy()})
    app.attachView(ref.hostView)
    ref.changeDetectorRef.detectChanges()
  }}
}
