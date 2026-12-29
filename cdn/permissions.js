import { copy } from './services.js';
const valid = (name) => typeof name === 'string' && /^[a-z][a-z0-9.-]{0,79}$/.test(name);
function deny() { throw Error('Permission denied'); }
// Bound work before copying. Reject shared references, cycles and exotic objects.
function bounded(value) {
    const seen = new Set();
    let nodes = 1024, units = 16384;
    function visit(item, depth) {
        if (--nodes < 0 || depth > 16)
            deny();
        if (typeof item === 'string' && (units -= item.length) < 0)
            deny();
        if (!item || typeof item !== 'object')
            return;
        if (seen.has(item))
            deny();
        seen.add(item);
        if (Array.isArray(item)) {
            if (item.length > nodes)
                deny();
            for (const entry of item)
                visit(entry, depth + 1);
            return;
        }
        const proto = Object.getPrototypeOf(item);
        if (proto !== null && proto !== Object.prototype)
            deny();
        for (const key of Object.keys(item)) {
            if ((units -= key.length) < 0 || ['__proto__', 'constructor', 'prototype'].includes(key))
                deny();
            visit(item[key], depth + 1);
        }
    }
    visit(value, 0);
    return copy(value);
}
export function policy(definitions = []) {
    const rules = new Map();
    for (const item of definitions) {
        const rule = Object.freeze({ ...item });
        if (!valid(rule.name) || rules.has(rule.name) ||
            ![rule.authorize, rule.request, rule.response, rule.handle].every(fn => typeof fn === 'function'))
            throw TypeError('Invalid capability');
        rules.set(rule.name, rule);
    }
    return (session, path, mount, lifetime) => {
        const principal = Object.freeze({ session, path: Object.freeze([...path]) });
        const live = () => !mount.aborted && !lifetime.aborted;
        function allows(name) {
            try {
                return live() && !!session.role && rules.get(name)?.authorize(principal) === true && live();
            }
            catch {
                return false;
            }
        }
        async function invoke(name, input) {
            const rule = rules.get(name);
            if (!rule || !allows(name))
                return deny();
            const controller = new AbortController();
            const { signal } = controller;
            const abort = () => controller.abort();
            let timer;
            try {
                const data = bounded(input);
                if (rule.request(data) !== true || !allows(name))
                    return deny();
                mount.addEventListener('abort', abort, { once: true });
                lifetime.addEventListener('abort', abort, { once: true });
                const revoked = new Promise((_, reject) => {
                    signal.addEventListener('abort', () => reject(Error('Revoked')), { once: true });
                    timer = window.setTimeout(abort, 10000);
                });
                const result = await Promise.race([revoked, Promise.resolve().then(() => {
                        if (signal.aborted || !allows(name))
                            return deny();
                        return rule.handle(copy(data), { ...principal, signal });
                    })]);
                if (signal.aborted || !allows(name))
                    return deny();
                const output = bounded(result);
                if (rule.response(output) !== true || !allows(name))
                    return deny();
                return copy(output);
            }
            catch {
                return deny();
            }
            finally {
                window.clearTimeout(timer);
                mount.removeEventListener('abort', abort);
                lifetime.removeEventListener('abort', abort);
            }
        }
        return Object.freeze({ allows, invoke });
    };
}
const protocol = 'tubatek/1';
export function createSandbox({ src, origin, title, expose }) {
    const url = new URL(src);
    const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !local) || url.origin !== origin || origin === location.origin ||
        url.username || url.password || url.search || url.hash || !title.trim() ||
        !Array.isArray(expose) || !expose.every(valid))
        throw TypeError('Invalid sandbox');
    const names = new Set(expose);
    return { activate({ root, resources, permissions, signal, onDispose, fail }) {
            const frame = document.createElement('iframe');
            frame.title = title;
            frame.sandbox.add('allow-scripts', 'allow-same-origin');
            frame.referrerPolicy = 'no-referrer';
            frame.allow = "camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'";
            let ready = false, sequence = 0, pending = 0;
            const channel = crypto.randomUUID();
            const close = () => { ready = false; frame.remove(); };
            onDispose(close);
            resources.listen(frame, 'load', () => {
                if (ready) {
                    close();
                    fail();
                    return;
                }
                ready = true;
                frame.contentWindow?.postMessage({ protocol, channel, type: 'ready' }, origin);
            });
            resources.listen(window, 'message', event => {
                const e = event;
                if (!ready || !frame.contentWindow || e.source !== frame.contentWindow || e.origin !== origin || e.ports.length)
                    return;
                const msg = e.data;
                if (!msg || Object.getPrototypeOf(msg) !== Object.prototype ||
                    Object.keys(msg).sort().join(',') !== 'channel,id,input,name,protocol' ||
                    msg.protocol !== protocol || msg.channel !== channel || msg.id !== sequence + 1 ||
                    !Number.isSafeInteger(msg.id) || !valid(msg.name))
                    return;
                const { id, name, input } = msg;
                sequence = id;
                function reply(ok, result = null) {
                    if (ready && !signal.aborted)
                        frame.contentWindow?.postMessage({ protocol, channel, id, ok, result }, origin);
                }
                if (!names.has(name) || pending >= 8) {
                    reply(false);
                    return;
                }
                pending++;
                void permissions.invoke(name, input).then(value => reply(true, value), () => reply(false))
                    .finally(() => { pending--; });
            });
            frame.src = url.href;
            root.append(frame);
        } };
}
