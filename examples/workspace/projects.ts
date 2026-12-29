import { h, ref } from 'vue'
import { vueApp } from '../../packages/vue/index.js'
import type { LabEvents } from './events.js'

export const { activate } = vueApp<LabEvents>(ctx => ({
  setup() {
    const count = ref(Number(ctx.state.get('completed') ?? 0))
    ctx.events.on('shell.ping', () => ctx.events.emit('app.ready', undefined))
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
        h('p', count.value + ' completed · 10 task goal')
      ])
    ]
  }
}))
