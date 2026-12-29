import type { Context } from '../../packages/runtime/index.js'
import { matches, type LabEvents } from './events.js'

const fixtures = [
  ['An Nguyen', 'Design', 'Active'],
  ['Linh Tran', 'Engineering', 'Active'],
  ['Alex Morgan', 'Operations', 'Invited'],
  ['Kai Park', 'Product', 'Active']
]
export function activate({ root, signal, session, state, events, shared }: Context<LabEvents>) {
  const rows = session.tenant === 'north' ? fixtures : [['Sam Lee','Product','Active'],['Mai Ho','Design','Invited']]
  root.innerHTML = '<div class="bar"><h2>Contacts</h2><input type="search" aria-label="Filter contacts" placeholder="Search contacts…"></div><table><thead><tr><th>Name</th><th>Team</th><th>Status</th></tr></thead><tbody></tbody></table><p hidden>No matching contacts</p>'
  const input = root.querySelector('input')!
  input.value = String(state.get('filter') ?? '')
  function render() {
    const body = root.querySelector('tbody')!
    body.replaceChildren()
    for (const [name, team, status] of rows) {
      if (!name.toLowerCase().includes(input.value.toLowerCase().trim())) continue
      const row = body.insertRow()
      const avatar = document.createElement('span')
      avatar.className = 'avatar'
      avatar.setAttribute('aria-hidden','true')
      avatar.textContent = name.split(' ').map(n => n[0]).join('')
      row.insertCell().append(avatar, name)
      row.insertCell().textContent = team
      const chip = document.createElement('span')
      chip.className = status === 'Active' ? 'pill' : 'pill pending'
      chip.textContent = status
      row.insertCell().append(chip)
    }
    root.querySelector('p')!.hidden = !!body.rows.length
    if (shared?.supports(matches)) shared.set(matches,body.rows.length)
    return body.rows.length
  }
  input.addEventListener('input', () => {
    state.set('filter',input.value)
    events.emit('contacts.filtered', { matches:render() })
  }, {signal})
  events.on('shell.ping', () => events.emit('app.ready', undefined))
  render()
}
