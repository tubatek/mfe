import type { Context } from '../../packages/runtime/index.js'

let filter = ''
export function activate({ root, signal }: Context) {
  root.innerHTML = '<h2>Contacts</h2><p>Your filter stays here when you switch apps.</p><label>Filter contacts<input type="search" placeholder="Search by name"></label><p>No local contacts</p>'
  const input = root.querySelector('input')!
  input.value = filter
  input.addEventListener('input', () => { filter = input.value }, { signal })
}
