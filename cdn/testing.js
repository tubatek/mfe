import { createWorkspace } from './index.js';
// Use a fresh browser page at /contract for each trusted fixture.
export async function runContract(app, options = {}) {
    const limit = options.timeoutMs ?? 3000;
    if (typeof document === 'undefined' || !document.body || location.pathname !== '/contract' ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 60000)
        return { ok: false, code: 'environment' };
    const outlet = document.createElement('div');
    document.body.append(outlet);
    let previous;
    let failure;
    let timer;
    function released() {
        try {
            if (!previous?.signal.aborted || previous.root.isConnected ||
                (options.released && options.released() !== true))
                failure ??= 'cleanup';
        }
        catch {
            failure ??= 'cleanup';
        }
    }
    function guard(fn) {
        return () => { try {
            fn();
        }
        catch {
            failure ??= 'cleanup';
        } };
    }
    const session = (tenant) => ({ tenant, locale: 'en', role: 'viewer' });
    const host = createWorkspace(outlet, [{ id: 'fixture', path: '/contract', load: async () => ({
                async activate(ctx) {
                    if (previous)
                        released();
                    if (ctx.state.size)
                        failure ??= 'isolation';
                    ctx.state.set('sdk.visit', true);
                    previous = ctx;
                    const dispose = await app.activate({ ...ctx, onDispose: fn => ctx.onDispose(guard(fn)) });
                    if (dispose !== undefined) {
                        if (typeof dispose !== 'function')
                            throw Error('Invalid disposer');
                        return guard(dispose);
                    }
                }
            }) }], { session: session('first') });
    async function exercise() {
        for (const tenant of ['first', 'second']) {
            if (tenant === 'first')
                await host.start();
            else
                await host.switchSession(session(tenant));
            if (failure)
                return;
            if (host.phase !== 'active' || !previous) {
                failure = 'activation';
                return;
            }
            if (previous.session.tenant !== tenant) {
                failure = 'isolation';
                return;
            }
            const root = previous.root;
            if (!outlet.contains(root) || !(options.rendered ? options.rendered(root, tenant) === true : root.hasChildNodes())) {
                failure = 'render';
                return;
            }
        }
    }
    try {
        await Promise.race([exercise(), new Promise(resolve => {
                timer = window.setTimeout(() => { failure = 'timeout'; resolve(); }, limit);
            })]);
    }
    catch {
        failure ??= 'activation';
    }
    finally {
        window.clearTimeout(timer);
        host.stop();
        if (previous)
            released();
        outlet.remove();
    }
    return failure ? { ok: false, code: failure } : { ok: true };
}
