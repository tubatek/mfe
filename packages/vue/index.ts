import { createApp, type Component } from 'vue'
import type { Application, Context } from '../runtime/index.js'

/** Create a fresh Vue app per activation. The runtime owns its lifetime. */
export function vueApp<E extends object = {}>(component: (ctx: Context<E>) => Component): Application<E> {
  return {
    activate(ctx) {
      const app = createApp(component(ctx))
      let failed = false
      app.config.errorHandler = () => { failed = true; ctx.fail() }
      ctx.onDispose(() => app.unmount())
      app.mount(ctx.root)
      if (failed) throw new Error('Vue activation failed')
    }
  }
}
