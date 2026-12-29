import { copy } from './services.js';
// A channel belongs to one workspace session. Each view is bound to an abort signal.
export function channel(checks) {
    const validators = checks && new Map(Object.entries(checks));
    function validate(topic) {
        const check = validators?.get(topic);
        if (validators && typeof check !== 'function')
            throw Error('Unsupported event contract');
        return check;
    }
    const topics = new Map();
    function view(signal) {
        return {
            on(topic, fn) {
                if (signal.aborted)
                    return () => { };
                validate(topic);
                const handlers = topics.get(topic) ?? new Set();
                topics.set(topic, handlers);
                const receive = value => fn(value);
                handlers.add(receive);
                const off = () => {
                    signal.removeEventListener('abort', off);
                    if (handlers.delete(receive) && !handlers.size)
                        topics.delete(topic);
                };
                signal.addEventListener('abort', off, { once: true });
                return off;
            },
            emit(topic, payload) {
                if (signal.aborted)
                    return;
                const check = validate(topic);
                const snapshot = check && payload !== undefined ? copy(payload) : payload;
                if (check && check(snapshot) !== true)
                    throw TypeError('Invalid event payload');
                const handlers = topics.get(topic);
                if (!handlers)
                    return;
                for (const receive of [...handlers]) {
                    if (signal.aborted)
                        break;
                    if (!handlers.has(receive))
                        continue;
                    try {
                        receive(check && snapshot !== undefined ? copy(snapshot) : snapshot);
                    }
                    catch {
                        console.warn('TubaTek MFE event handler failed');
                    }
                }
            }
        };
    }
    return { view, count: () => [...topics.values()].reduce((n, set) => n + set.size, 0) };
}
