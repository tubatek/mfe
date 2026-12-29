import { createApp, type App, type Component } from 'vue'
import type { Application, Context, Dispose } from '../runtime/index.js'

export interface VueApplicationOptions<E extends object = {}> {
  component: Component
  /** Install plugins, provide services and optionally return a cleanup function. */
  setup?(app: App, ctx: Context<E>): void | Dispose | Promise<void | Dispose>
  /** Opt into route reuse. Check signal after awaiting work. */
  update?(app: App, ctx: Context<E>, signal: AbortSignal): void | Promise<void>
}

function adapter<E extends object>(
  component: (ctx: Context<E>) => Component,
  options?: VueApplicationOptions<E>
): Application<E> {
  const instances = new WeakMap<Context<E>, App>()
  const application: Application<E> = {
    async activate(ctx) {
      const app = createApp(component(ctx))
      let failed = false
      const fail = () => {
        if (failed || ctx.signal.aborted) return
        failed = true
        ctx.fail()
      }
      app.config.errorHandler = fail
      if (options?.setup) {
        const cleanup = await options.setup(app, ctx)
        if (cleanup) ctx.onDispose(cleanup)
        if (ctx.signal.aborted || failed) return
        const handler = app.config.errorHandler
        if (handler !== fail) app.config.errorHandler = (...args) => {
          try { handler?.(...args) } finally { fail() }
        }
      }
      if (ctx.signal.aborted) return
      instances.set(ctx, app)
      // Vue can trigger navigation synchronously in mounted(). A late
      // registration runs immediately when the scope has already closed.
      try {
        app.mount(ctx.root)
      } finally {
        ctx.onDispose(() => {
          instances.delete(ctx)
          app.unmount()
        })
      }
      if (failed) throw new Error('Vue activation failed')
    }
  }
  const update = options?.update
  if (update) application.update = (ctx, signal) => {
    const app = instances.get(ctx)
    if (!app || signal.aborted || ctx.signal.aborted) return
    return update(app, ctx, signal)
  }
  return application
}

/** Keep the original component factory and remount behavior. */
export function vueApp<E extends object = {}>(component: (ctx: Context<E>) => Component): Application<E> {
  return adapter(component)
}

export function defineVueApplication<E extends object = {}>(options: VueApplicationOptions<E>): Application<E> {
  return adapter(() => options.component, options)
}
