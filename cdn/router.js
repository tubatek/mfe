export function local(path) {
    if (!path.startsWith('/') || path.startsWith('//') || /[\\\x00-\x1f]/.test(path))
        throw Error('Only local paths allowed');
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin || url.pathname.startsWith('//'))
        throw Error('Only local paths allowed');
    return url;
}
function segment(value) {
    if (!value || value === '.' || value === '..' || /[\\/\x00-\x1f]/.test(value))
        throw Error('Invalid route parameter');
    return value;
}
export function router(apps) {
    const templates = new Map();
    function compile(routes, base, keys) {
        const siblings = new Set();
        return routes.map(({ name, path, beforeEnter, children = [] }) => {
            const dynamic = path.startsWith(':');
            const key = dynamic ? ':' : path;
            if (!/^[a-z][a-z0-9.-]*$/.test(name) || templates.has(name) ||
                !/^(?:[a-z0-9-]+|:[a-z][a-zA-Z0-9]*)$/.test(path) ||
                siblings.has(key) || keys.includes(path) ||
                (beforeEnter !== undefined && typeof beforeEnter !== 'function'))
                throw Error('Invalid or ambiguous route');
            siblings.add(key);
            const template = base + '/' + path;
            templates.set(name, template);
            return { path, name, guard: beforeEnter, children: compile(children, template, dynamic ? [...keys, path] : keys) };
        });
    }
    for (const app of apps)
        templates.set(app.id, app.path);
    const entries = apps.map(app => ({ app, nodes: compile(app.routes ?? [], app.path, []) }));
    function href(name, params = {}, query, hash) {
        const template = templates.get(name);
        if (!template)
            throw Error('Unknown route');
        const path = template.replace(/:([a-z][a-zA-Z0-9]*)/g, (_, key) => {
            if (!Object.hasOwn(params, key) || typeof params[key] !== 'string')
                throw Error('Missing route parameter');
            return encodeURIComponent(segment(params[key]));
        });
        const url = local(path);
        if (query)
            url.search = query.toString();
        if (hash)
            url.hash = hash;
        return url.pathname + url.search + url.hash;
    }
    function resolve(url) {
        const entry = entries.find(({ app }) => url.pathname === app.path || url.pathname.startsWith(app.path + '/'));
        if (!entry)
            return;
        const { app } = entry;
        const chain = [app.id];
        const params = {};
        const guards = [];
        let nodes = entry.nodes;
        const suffix = url.pathname.slice(app.path.length).replace(/\/$/, '');
        if (app.routes && suffix) {
            for (const part of suffix.slice(1).split('/')) {
                let value;
                try {
                    value = segment(decodeURIComponent(part));
                }
                catch {
                    return;
                }
                const found = nodes.find(n => !n.path.startsWith(':') && n.path === value) ??
                    nodes.find(n => n.path.startsWith(':'));
                if (!found)
                    return;
                if (found.path.startsWith(':'))
                    params[found.path.slice(1)] = value;
                if (found.guard)
                    guards.push(found.guard);
                chain.push(found.name);
                nodes = found.children;
            }
        }
        const route = Object.freeze({ app: app.id, name: chain.at(-1), matched: Object.freeze(chain),
            params: Object.freeze(params), href: url.pathname + url.search + url.hash });
        return { app, route, guards };
    }
    return { resolve, href };
}
