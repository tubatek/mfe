import {createElement as h,useState} from 'react'
import {reactApp} from '../../packages/react/index.js'
import type {LabEvents} from './events.js'

export const counter=reactApp<LabEvents>(({context})=>{
  const [count,setCount]=useState(()=>Number(context.state.get('count')??0))
  const [failed,setFailed]=useState(false)
  if(failed)throw Error('Simulated render failure')
  return h('div',null,
    h('p',null,'Local state · '+count),
    h('button',{className:'primary',onClick:()=>{
      context.state.set('count',count+1)
      setCount(count+1)
    }},'Increment'),
    h('button',{onClick:()=>setFailed(true)},'Test render failure'))
},{strict:true})
