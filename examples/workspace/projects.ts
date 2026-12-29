import { h, ref } from 'vue'
import { vueApp } from '../../packages/vue/index.js'
import type { LabEvents } from './events.js'

export const { activate } = vueApp<LabEvents>(ctx => ({
  setup() {
    const count = ref(Number(ctx.state.get('completed') ?? 0))
    ctx.events.on('shell.ping', () => ctx.events.emit('app.ready', undefined))
    let dialog: HTMLDialogElement | undefined
    function details(event: MouseEvent) {
      if (!dialog) {
        const opener=event.currentTarget as HTMLButtonElement
        dialog=ctx.resources.dialog('Sprint details')
        const heading=document.createElement('h2')
        heading.textContent='Sprint details'
        const summary=document.createElement('p')
        const close=document.createElement('button')
        close.textContent='Close'
        close.className='primary'
        dialog.append(heading,summary,close)
        ctx.resources.listen(close,'click',()=>dialog?.close())
        ctx.resources.listen(dialog,'close',()=>{if (opener.isConnected) opener.focus()})
      }
      dialog.querySelector('p')!.textContent=count.value+' tasks completed. Goal: 10 tasks this sprint.'
      dialog.showModal()
    }
    function complete() {
      ctx.state.set('completed', ++count.value)
      ctx.events.emit('projects.completed', { count: count.value })
    }
    return () => [
      h('div',{class:'bar'},[
        h('h2','Projects'),
        h('button',{class:'primary',onClick:complete},'Complete task (' + count.value + ')')
      ]),
      ctx.route?.name==='task' ? h('h3',{id:'task'},'Project '+ctx.route.params.projectId+' · Task '+ctx.route.params.taskId) :
        ctx.route?.name==='settings' ? h('h3','North Studio settings') : null,
      h('p','Local task tracker · ' + ctx.url.pathname),
      h('div',{class:'project'},[
        h('small', 'SPRINT PROGRESS'),
        h('h3', ctx.session.tenant === 'north' ? 'Workspace redesign' : 'Portal launch'),
        h('progress', {max:10, value:Math.min(count.value,10), 'aria-label':'Sprint progress'}),
        h('p', count.value + ' completed · 10 task goal'),
        h('button',{class:'details',onClick:details},'Sprint details')
      ])
    ]
  }
}))
