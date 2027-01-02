import { createWorkspace, type Context, type Session } from '../../packages/runtime/index.js'

type Events = { pulse: number }
const counterPath = '/lifecycle'
const failurePath = '/lifecycle-failure'
const pulseEvent = 'lifecycle-pulse'
const sessions: Session[] = [{tenant:'sample-a',locale:'en'}, {tenant:'sample-b',locale:'fr'}]
const outlet = document.querySelector('main')!
const status = document.querySelector('#status')!
const heading = document.querySelector('header')!
let sessionIndex = 0
let routeVersion = 0
let sendPulse = () => {}

function listen(ctx: Context<Events>) {
  const output = document.createElement('p')
  const mounts = Number(ctx.state.get('mounts') ?? 0) + 1
  ctx.state.set('mounts', mounts)
  let dom = 0, bus = 0
  function render() {
    output.textContent = `${ctx.session.tenant} / ${ctx.session.locale} · Mount ${mounts} · DOM ${dom} · Bus ${bus}`
  }
  ctx.resources.listen(window, pulseEvent, () => { dom++; render() })
  ctx.events.on('pulse', value => { bus += value; render() })
  ctx.root.append(output)
  render()
}

let failNextActivation = true
const workspace = createWorkspace<Events>(outlet, [{
  id: 'counter', path: counterPath, async load() {
    return {activate: listen}
  }
}, {
  id: 'failure', path: failurePath, async load() {
    return {activate(ctx) {
      listen(ctx)
      if (failNextActivation) {
        failNextActivation = false
        throw Error('Synthetic activation failure')
      }
    }}
  }
}], {
  session: sessions[0],
  bind(events, _session, signal) {
    sendPulse = () => events.emit('pulse', 1)
    signal.addEventListener('abort', () => { sendPulse = () => {} }, {once:true})
  },
  observe() { showStatus() }
})

function showStatus() {
  status.textContent = `${workspace.phase} · Bus subscribers ${workspace.listeners}`
}

function button(id: string, action: () => void) {
  document.querySelector<HTMLButtonElement>('#' + id)!.onclick = action
}

button('remount', () => { void workspace.open(counterPath + '?view=' + ++routeVersion) })
button('session', () => {
  sessionIndex = (sessionIndex + 1) % sessions.length
  void workspace.switchSession(sessions[sessionIndex])
})
button('failure', () => {
  failNextActivation = true
  void workspace.open(failurePath)
})
button('recover', () => { void workspace.open(counterPath) })
button('pulse', () => { window.dispatchEvent(new Event(pulseEvent)); sendPulse() })
button('stop', () => {
  workspace.stop()
  for (const control of heading.querySelectorAll('button')) control.disabled = true
  showStatus()
})
await workspace.start()
showStatus()
