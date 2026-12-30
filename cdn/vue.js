import { createApp } from 'vue';
function adapter(component, options) {
    const instances = new WeakMap();
    const application = {
        async activate(ctx) {
            const app = createApp(component(ctx));
            let failed = false;
            const fail = () => {
                if (failed || ctx.signal.aborted)
                    return;
                failed = true;
                ctx.fail();
            };
            app.config.errorHandler = fail;
            if (options?.setup) {
                const cleanup = await options.setup(app, ctx);
                if (cleanup)
                    ctx.onDispose(cleanup);
                if (ctx.signal.aborted || failed)
                    return;
                const handler = app.config.errorHandler;
                if (handler !== fail)
                    app.config.errorHandler = (...args) => {
                        try {
                            handler?.(...args);
                        }
                        finally {
                            fail();
                        }
                    };
            }
            if (ctx.signal.aborted)
                return;
            instances.set(ctx, app);
            // Vue can trigger navigation synchronously in mounted(). A late
            // registration runs immediately when the scope has already closed.
            try {
                app.mount(ctx.root);
            }
            finally {
                ctx.onDispose(() => {
                    instances.delete(ctx);
                    app.unmount();
                });
            }
            if (failed)
                throw new Error('Vue activation failed');
        }
    };
    const update = options?.update;
    if (update)
        application.update = (ctx, signal) => {
            const app = instances.get(ctx);
            if (!app || signal.aborted || ctx.signal.aborted)
                return;
            return update(app, ctx, signal);
        };
    return application;
}
/** Keep the original component factory and remount behavior. */
export function vueApp(component) {
    return adapter(component);
}
export function defineVueApplication(options) {
    return adapter(() => options.component, options);
}
