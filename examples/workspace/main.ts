import {reportHost} from './host.js'
import {policies,labDependencies} from '../../packages/runtime/manifest.js'
import { loader } from '../../packages/runtime/loader.js'
import { createComposition, createWorkspace, type Transition, type Events } from '../../packages/runtime/index.js'
import { matches, completed, completeTask, contracts, type LabEvents } from './events.js'

const delivery=document.querySelector<HTMLMetaElement>('meta[name=delivery]')
const trust=delivery?JSON.parse(atob(delivery.content)):undefined
function remote(id:string){
  if(!trust || !Object.hasOwn(trust,id))return
  const key='tubatek.cohort'
  const cohort=localStorage.getItem(key)||crypto.randomUUID()
  localStorage.setItem(key,cohort)
  return {...trust[id],cohort}
}
const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const links = document.querySelectorAll('nav a')
const labels: Record<string,string> = {contacts:'Contacts',projects:'Projects',board:'Board',access:'Access',integrations:'Frameworks'}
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
  scheduleDiagnostics()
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
    el('framework').textContent = app==='integrations' ? 'React + Elements' : app === 'projects' ? 'Vue 3' : app ? 'TypeScript' : '—'
    el('isolation').textContent = phase==='active' ? (el('outlet').firstElementChild as HTMLElement).dataset.isolation! : '—'
    el('matched').textContent = workspace.route?.name ?? '—'
    el('path').textContent = app && labels[app] ? '/'+app : '—'
    el('listeners').textContent = String(workspace.listeners)
    el('duration').textContent = step === 'active' ? duration.toFixed(1) + ' ms' : '—'
    for (const link of links) {
      if ('/'+app === link.getAttribute('href')) link.setAttribute('aria-current','page')
      else link.removeAttribute('aria-current')
    }
  }
  record(app,step,duration)
  if(step==='active'){
    document.title=labels[app]+' · TubaTek Lab'
    const slot=history.state?.boardSlot
    const target=app==='board' && Array.from(el('outlet').querySelectorAll<HTMLElement>('[data-slot]')).find(r=>r.dataset.slot===slot)
    if(target)target.focus()
    else if(restoring)document.querySelector<HTMLElement>('nav [aria-current]')?.focus()
    restoring=false
  }else if(['error','missing','blocked'].includes(step)){
    document.title='Unavailable · TubaTek Lab'
    restoring=false
  }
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
const contactStyles = `
.avatar{display:inline-grid;place-items:center;border-radius:50%;width:30px;height:30px;margin-right:10px;font-size:11px;color:#165b49;background:#ddf3e9}
tr:nth-child(2) .avatar{background:#e1eafb;color:#254691}
tr:nth-child(3) .avatar{background:#fbe8d8;color:#87411c}
tr:nth-child(4) .avatar{background:#eee4fa;color:#673c85}
@media(max-width:600px){.avatar{display:none}}
`
const projectStyles = `
*{box-sizing:border-box}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:16px}
p,h2{margin:0;overflow-wrap:anywhere}
h2,h3{font-size:22px}
h3{margin:8px 0}
small{font-weight:650;letter-spacing:.1em;color:var(--muted)}
button{min-height:var(--control);font:600 14px system-ui;cursor:pointer;color:var(--action);background:var(--surface);
 border:1px solid var(--outline);padding:0 12px;border-radius:var(--radius)}
button:hover{background:var(--selected)}
.primary{background:var(--action);color:var(--on-action);border-color:transparent}
.primary:hover{background:var(--action);filter:brightness(1.12)}
.project{margin-top:16px;background:var(--canvas);padding:20px;border-radius:10px}
progress{width:100%;accent-color:var(--action)}
.details{margin-top:14px}
dialog{width:min(380px,90vw);padding:24px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink)}
dialog::backdrop{background:rgb(8 28 23 / 55%)}
dialog p{margin:10px 0 20px}
`
let restoring=false
window.addEventListener('popstate',()=>{restoring=true})
el('outlet').addEventListener('focusin',event=>{
  const slot=(event.target as Element).closest<HTMLElement>('[data-slot]')?.dataset.slot
  if(slot && location.pathname==='/board' && history.state?.boardSlot!==slot)
    history.replaceState({...history.state,boardSlot:slot},'',location.href)
})
const board=createComposition<LabEvents>([
  {slot:'draft',id:'notes',label:'Quick note',load:async()=>({
    activate({root,state,resources}){
      const input=document.createElement('input')
      input.placeholder='Write a follow-up'
      input.setAttribute('aria-label','Quick note')
      input.value=String(state.get('note')??'')
      resources.listen(input,'input',()=>state.set('note',input.value))
      root.append(input)
    }
  })},
  {slot:'progress',id:'work',label:'Tasks completed',load:async()=>({
    activate({root,shared,resources}){
      const button=document.createElement('button')
      button.className='primary'
      function render(){button.textContent='Complete task · '+(shared.get(completed)??0)}
      shared.subscribe(completed,render)
      resources.listen(button,'click',()=>shared.set(completed,(shared.get(completed)??0)+1))
      render()
      root.append(button)
    }
  })},
  {slot:'health',id:'monitor',label:'Health check',load:async()=>({
    activate({root,resources,fail}){
      const button=document.createElement('button')
      button.textContent='Simulate failure'
      resources.listen(button,'click',fail)
      root.append(button)
    }
  })}
])
const integrations=createComposition<LabEvents>([
  {id:'counter',slot:'counter',label:'React 19',load:async()=>(await import('./react-demo.js')).counter},
  {id:'draft',slot:'draft',label:'Custom Element',load:async()=>(await import('./element-demo.js')).draft}
])
let role='viewer'
let flag='enabled'
const host=reportHost({
  identity:()=>({tenant:select('tenant').value,locale:'en',role}),
  enabled:()=>{if(flag==='offline')throw Error();return flag==='enabled'},
  audit:decision=>{el('decision').textContent='Last decision · '+decision}
})
const workspace = createWorkspace<LabEvents>(el('outlet'), [
  {id:'integrations',path:'/integrations',load:async()=>integrations},
  {id:'access',path:'/access',load:async()=>({
    activate({root,permissions,resources,session,signal}){
      const title=document.createElement('h2')
      title.textContent='Permission check'
      const description=document.createElement('p')
      description.textContent='Demo only · Reviewers at North Studio can read the sample report.'
      const selector=document.createElement('select')
      selector.setAttribute('aria-label','Demo role')
      selector.add(new Option('Viewer','viewer'))
      selector.add(new Option('Reviewer','reviewer'))
      selector.value=session.role!
      resources.listen(selector,'change',()=>{role=selector.value;resetSession()})
      const toggle=document.createElement('select')
      toggle.setAttribute('aria-label','Report feature')
      for(const mode of ['enabled','disabled','offline'])toggle.add(new Option(mode,mode))
      toggle.value=flag
      resources.listen(toggle,'change',()=>{flag=toggle.value;resetSession()})
      const audit=document.createElement('p')
      audit.id='decision'
      const action=document.createElement('button')
      action.textContent='Read report'
      const result=document.createElement('p')
      result.setAttribute('role','status')
      result.textContent=permissions.allows('report.read')?'Allowed':'Denied'
      resources.listen(action,'click',()=>{
        void permissions.invoke('report.read',null).then(value=>{
          if(!signal.aborted)result.textContent=host.record(true)==='allowed'?String(value):'Report unavailable'
        },()=>{if(!signal.aborted)result.textContent=host.record(false)==='unavailable'?'Report unavailable':'Permission denied'})
      })
      const controls=document.createElement('div')
      controls.className='actions'
      controls.append(selector,toggle,action)
      root.append(title,description,controls,result,audit)
    }
  })},
  {id:'board',path:'/board',load:async()=>board},
  {id:'contacts',path:'/contacts',isolation:'scoped',styles:contactStyles,load:loader<LabEvents>('contacts',guard,verified,remote('contacts'))},
  {id:'projects',path:'/projects',isolation:'shadow',styles:projectStyles,routes:[
    {name:'project',path:':projectId',children:[
      {name:'tasks',path:'tasks',children:[{name:'task',path:':taskId'}]}
    ]},
    {name:'settings',path:'settings',beforeEnter:({session})=>session.tenant==='north'},
    {name:'legacy',path:'overview',beforeEnter:()=>'/projects'}
  ],load:loader<LabEvents>('projects',guard,verified,remote('projects'))}
], {
  session: host.identity(), observe,
  capabilities:[host.capability],
  contracts,
  bind(events, _session, _signal, {shared,commands}) {
    el('matches').textContent='—'
    el('completed').textContent='0'
    shared.subscribe(matches,value=>{el('matches').textContent=String(value)})
    shared.subscribe(completed,value=>{el('completed').textContent=String(value)})
    commands.handle(completeTask,(_, {signal})=>{
      signal.throwIfAborted()
      const next=(shared.get(completed)??0)+1
      shared.set(completed,next)
      return next
    })
    bus = events
    for (const topic of ['contacts.filtered','projects.completed','app.ready'] as const) {
      events.on(topic, () => {
        el('events').textContent = String(++count)
        record(workspace.route?.app??'',topic)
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
const pins=labDependencies(()=>undefined).lock
el('graph').textContent=Object.entries(policies).map(([id,needs])=>
  labels[id]+' → '+(needs.map(n=>n.name+' '+pins.find(p=>p.name===n.name)?.version).join(', ')||'Standalone')
).join('\n')+'\nFrameworks → React + Elements'
let scheduled=false
function scheduleDiagnostics(){
  if(scheduled)return
  scheduled=true
  requestAnimationFrame(()=>{
    scheduled=false
    refreshDiagnostics()
  })
}
function refreshDiagnostics(){
  const {entries,dropped}=workspace.diagnostics.snapshot()
  const recent=entries.reverse()
  el('guard-status').textContent=recent.find(e=>e.code.startsWith('guard.'))?.code??'No guard run'
  el('last-error').textContent=recent.find(e=>e.code.endsWith('.error'))?.code??'None'
  el('disposals').textContent=String(entries.filter(e=>e.code==='dispose').length)
  el('buffer').textContent=entries.length+' / 256 · '+dropped+' dropped'
  const slots=Array.from(el('outlet').querySelectorAll<HTMLElement>('[data-slot]'))
  el('slot-status').textContent=slots.map((slot,i)=>{
    const state=['loading','active','error'].find(s=>s===slot.dataset.phase)??'unknown'
    return ((workspace.route?.app==='integrations'?['React','Element']:['Draft','Progress','Health'])[i]??'Slot')+' · '+state
  }).join('\n')||'No mounted slots'
}
new MutationObserver(scheduleDiagnostics).observe(el('outlet'),{subtree:true,attributes:true,attributeFilter:['data-phase']})
el('export-trace').onclick=()=>{
  const file=new Blob([workspace.diagnostics.exportJSON()],{type:'application/json'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download='tubatek-trace.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
el('clear').onclick = () => { workspace.diagnostics.clear(); refreshDiagnostics();log.length=0; showLog() }
select('filter').onchange = showLog
select('tenant').onchange = resetSession
function resetSession(){
  log.length = 0
  showLog()
  count = 0
  el('events').textContent = '0'
  select('filter').value = ''
  replacing = true
  try { void workspace.switchSession(host.identity()) }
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
