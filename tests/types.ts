import type { Events } from '../packages/runtime/index.js'
import type { LabEvents } from '../examples/workspace/events.js'

// Type-only contract. Removing a safeguard makes tsc reject an unused directive.
function check(bus: Events<LabEvents>) {
  bus.emit('projects.completed', { count: 3 })
  bus.on('contacts.filtered', payload => payload.matches.toFixed())
  // @ts-expect-error unknown topic
  bus.emit('contacts.created', {})
  // @ts-expect-error invalid payload
  bus.emit('projects.completed', { count: 'x' })
  // @ts-expect-error wrong listener signature
  bus.on('projects.completed', (value: number) => value)
}
void check
import type { Guard } from '../packages/runtime/index.js'
const policy: Guard = ({to,session})=>{
  // @ts-expect-error immutable match parameters
  to.params.id='another'
  // @ts-expect-error session fields are readonly
  session.tenant='another'
  return true
}
// @ts-expect-error a guard must explicitly decide
const empty: Guard = ()=>{}
void policy
void empty

import type { Command, Slot, SessionServices } from '../packages/runtime/index.js'
function serviceTypes(services:SessionServices, slot:Slot<number>, command:Command<string,number>) {
  services.shared.set(slot,4)
  services.shared.subscribe(slot,n=>n.toFixed())
  services.commands.handle(command,text=>text.length)
  const result:Promise<number>=services.commands.execute(command,'ok')
  // @ts-expect-error invalid shared value
  services.shared.set(slot,'oops')
  // @ts-expect-error invalid request type
  services.commands.execute(command,1)
  // @ts-expect-error invalid response type
  services.commands.handle(command,async()=>false)
  return result
}
void serviceTypes
