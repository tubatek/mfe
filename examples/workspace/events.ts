import type { Slot, Command, Contracts } from '../../packages/runtime/index.js'

const count=(value:unknown):value is number=>typeof value==='number' && Number.isSafeInteger(value) && value>=0
const empty=(value:unknown)=>value===undefined
const property=(key:string)=>(value:unknown)=>!!value && typeof value==='object' &&
  Object.keys(value).length===1 && count((value as Record<string,unknown>)[key])

export const matches:Slot<number>={name:'contacts.matches',version:1,validate:count}
export const completed:Slot<number>={name:'projects.completed',version:1,validate:count}
export const completeTask:Command<null,number>={
  name:'projects.complete',version:1,request:(v):v is null=>v===null,response:count
}
export const contracts:Contracts={
  slots:[matches,completed],commands:[completeTask],
  events:{'contacts.filtered':property('matches'),'projects.completed':property('count'),
    'shell.ping':empty,'app.ready':empty}
}

export interface LabEvents {
  'contacts.filtered': { matches: number }
  'projects.completed': { count: number }
  'shell.ping': undefined
  'app.ready': undefined
}
