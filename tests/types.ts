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
