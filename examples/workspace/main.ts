import { createWorkspace } from '../../packages/runtime/index.js'

const outlet = document.querySelector<HTMLElement>('#outlet')!
const links = document.querySelectorAll('nav a')
let fail = false
function guard() {
  if (fail) {
    fail = false
    throw new Error('Simulated load failure')
  }
}
const workspace = createWorkspace(outlet, [
  { id:'contacts', path:'/contacts', async load() { guard(); return import('./contacts.js') } },
  { id:'projects', path:'/projects', async load() { guard(); return import('./projects.js') } }
])
if (location.pathname === '/') history.replaceState(null, '', '/contacts')
new MutationObserver(() => {
  document.querySelector('#status')!.textContent = location.pathname + ' · ' + workspace.phase
  for (const link of links) {
    if (location.pathname.split('/')[1] === link.getAttribute('href')!.slice(1))
      link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
}).observe(outlet, { attributes:true })
for (const link of links) link.addEventListener('click', event => {
  if (event instanceof MouseEvent && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return
  event.preventDefault()
  void workspace.open(link.getAttribute('href')!)
})
document.querySelector('#fault')!.addEventListener('click', () => {
  fail = true
  void workspace.open(location.pathname.startsWith('/projects') ? '/contacts' : '/projects')
})
await workspace.start()
