import { loader } from '../../packages/runtime/loader.js'
import { createWorkspace, type Transition, type Events } from '../../packages/runtime/index.js'
import type { LabEvents } from './events.js'

const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const links = document.querySelectorAll('nav a')
const labels: Record<string,string> = {contacts:'Contacts',projects:'Projects'}
type RecordLine = { time: string; app: string; step: string; ms?: number }
const log: RecordLine[] = []
let count = 0
let replacing = false
let fail = false
let bus: Events<LabEvents>

function addRow(body: HTMLTableSectionElement, entry: RecordLine, index: number) {
  const row = body.insertRow(index)
  row.insertCell().textContent = entry.time
  row.insertCell().textContent = labels[entry.app] ?? 'Shell'
  row.insertCell().textContent = entry.step
  row.insertCell().textContent = entry.ms == null ? '—' : entry.ms.toFixed(1) + ' ms'
  row.dataset.step = entry.step
}
function showLog() {
  const body = el('history') as HTMLTableSectionElement
  body.replaceChildren()
  for (const entry of log) {
    if (select('filter').value && entry.app !== select('filter').value) continue
    addRow(body,entry,-1)
  }
  el('empty').hidden = !!body.rows.length
}
function record(app: string, step: string, ms?: number) {
  log.unshift({time:new Date().toISOString().slice(11,23), app, step, ms})
  const filter = select('filter').value
  const body = el('history') as HTMLTableSectionElement
  if (!filter || filter === app) addRow(body, log[0], 0)
  if (log.length > 60) {
    const removed = log.pop()!
    if (!filter || filter === removed.app) body.deleteRow(-1)
  }
  el('empty').hidden = !!body.rows.length
}
function observe({app,step,duration}:Transition) {
  if (step==='blocked' && workspace.phase!=='blocked') {
    const alert=el('navigation-error')
    alert.textContent='Navigation blocked. Project settings require North Studio.'
    alert.hidden=false
    record(app,step)
    return
  }
  if (replacing && step === 'dispose') return
  if (step !== 'dispose') {
    el('navigation-error').hidden = true
    const phase = workspace.phase
    el('phase').className = 'pill ' + phase
    el('phase').textContent = phase
    el('app').textContent = phase === 'active' ? labels[app] : '—'
    if (step !== 'active' && step !== 'activate') {
      el('release').textContent = '—'
      el('shared').textContent = '—'
    }
    el('framework').textContent = app === 'projects' ? 'Vue 3' : app ? 'TypeScript' : '—'
    el('matched').textContent = workspace.route?.name ?? '—'
    el('path').textContent = location.pathname
    el('listeners').textContent = String(workspace.listeners)
    el('duration').textContent = step === 'active' ? duration.toFixed(1) + ' ms' : '—'
    for (const link of links) {
      if ('/'+app === link.getAttribute('href')) link.setAttribute('aria-current','page')
      else link.removeAttribute('aria-current')
    }
  }
  record(app,step,duration)
  if (step === 'active') bus.emit('shell.ping',undefined)
}
async function guard(signal: AbortSignal) {
  const shouldFail = fail
  fail = false
  const delay = Number(select('delay').value)
  if (delay) await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve,delay)
    signal.addEventListener('abort',() => { clearTimeout(timer); reject(signal.reason) },{once:true})
  })
  signal.throwIfAborted()
  if (shouldFail) throw new Error('Simulated failure')
}
function verified(version:string, dependencies:string) {
  el('release').textContent=version
  el('shared').textContent=dependencies
}
const workspace = createWorkspace<LabEvents>(el('outlet'), [
  {id:'contacts',path:'/contacts',load:loader<LabEvents>('contacts',guard,verified)},
  {id:'projects',path:'/projects',routes:[
    {name:'project',path:':projectId',children:[
      {name:'tasks',path:'tasks',children:[{name:'task',path:':taskId'}]}
    ]},
    {name:'settings',path:'settings',beforeEnter:({session})=>session.tenant==='north'},
    {name:'legacy',path:'overview',beforeEnter:()=>'/projects'}
  ],load:loader<LabEvents>('projects',guard,verified)}
], {
  session: {tenant:select('tenant').value,locale:'en'}, observe,
  bind(events) {
    bus = events
    for (const topic of ['contacts.filtered','projects.completed','app.ready'] as const) {
      events.on(topic, () => {
        el('events').textContent = String(++count)
        record(location.pathname.split('/')[1],topic)
      })
    }
  }
})
if (location.pathname === '/') history.replaceState(null,'','/contacts')
async function navigate(path: string) {
  const alert = el('navigation-error')
  alert.hidden = true
  try {
    await workspace.open(path)
  } catch (error) {
    fail = false
    if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
    alert.textContent = 'The browser paused navigation. Wait a few seconds and try again.'
    alert.hidden = false
  }
}
for (const link of document.querySelectorAll('nav a, .route-demo a')) link.addEventListener('click', event => {
  if (event instanceof MouseEvent && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return
  event.preventDefault()
  navigate(link.getAttribute('href')!)
})
el('fault').onclick = () => {
  fail = true
  navigate(location.pathname.startsWith('/projects') ? '/contacts' : '/projects')
}
el('reload').onclick = () => { navigate(location.pathname + location.search + location.hash) }
el('clear').onclick = () => { log.length=0; showLog() }
select('filter').onchange = showLog
select('tenant').onchange = () => {
  log.length = 0
  showLog()
  count = 0
  el('events').textContent = '0'
  select('filter').value = ''
  replacing = true
  try { void workspace.switchSession({tenant:select('tenant').value,locale:'en'}) }
  finally { replacing = false }
}
for (const [id,value] of [['theme','dark'],['density','compact']]) {
  el(id).onclick = () => {
    const on = document.body.dataset[id] !== value
    document.body.dataset[id] = on ? value : ''
    el(id).setAttribute('aria-pressed',String(on))
  }
}
await workspace.start()
