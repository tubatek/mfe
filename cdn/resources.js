export function mountScope(host, isolation, owner, signal, onDispose) {
    const shadow = isolation === 'shadow' ? host.attachShadow({ mode: 'open' }) : undefined;
    const root = shadow ? document.createElement('div') : host;
    shadow?.append(root);
    const container = shadow ?? host;
    const sheets = shadow ?? owner;
    const key = 'tt-' + crypto.getRandomValues(new Uint32Array(4)).join('-');
    if (isolation === 'scoped')
        host.dataset.ttScope = key;
    const releases = new Set();
    function track(dispose) {
        const release = () => {
            if (releases.delete(release))
                dispose();
        };
        releases.add(release);
        if (signal.aborted)
            release();
        return release;
    }
    onDispose(() => {
        for (const release of [...releases].reverse()) {
            try {
                release();
            }
            catch {
                console.warn('TubaTek MFE resource cleanup failed');
            }
        }
    });
    const resources = {
        get count() { return releases.size; },
        listen(target, type, handler, capture = false) {
            signal.throwIfAborted();
            const wrapped = function (event) { if (!signal.aborted)
                handler.call(this, event); };
            target.addEventListener(type, wrapped, capture);
            return track(() => target.removeEventListener(type, wrapped, capture));
        },
        timeout(callback, ms) {
            signal.throwIfAborted();
            const id = window.setTimeout(() => { release(); if (!signal.aborted)
                callback(); }, ms);
            const release = track(() => window.clearTimeout(id));
            return release;
        },
        interval(callback, ms) {
            signal.throwIfAborted();
            const id = window.setInterval(() => { if (!signal.aborted)
                callback(); }, ms);
            return track(() => window.clearInterval(id));
        },
        frame(callback) {
            signal.throwIfAborted();
            const id = requestAnimationFrame(time => { release(); if (!signal.aborted)
                callback(time); });
            const release = track(() => cancelAnimationFrame(id));
            return release;
        },
        observe(observer) {
            return track(() => observer.disconnect());
        },
        async task(start) {
            signal.throwIfAborted();
            let end;
            const cancelled = new Promise((_, reject) => {
                end = track(() => reject(signal.reason));
            });
            try {
                const work = Promise.resolve().then(() => {
                    signal.throwIfAborted();
                    return start(signal);
                });
                const value = await Promise.race([cancelled, work]);
                signal.throwIfAborted();
                return value;
            }
            finally {
                releases.delete(end);
            }
        },
        style(css) {
            signal.throwIfAborted();
            const sheet = new CSSStyleSheet();
            if (shadow)
                sheet.replaceSync(css);
            else {
                host.dataset.ttScope = key;
                // A single parsed scope rule prevents additional top-level sibling rules.
                sheet.insertRule('@scope ([data-tt-scope="' + key + '"]) {' + css + '}');
                if (!sheet.cssRules[0]?.cssText.startsWith('@scope'))
                    throw Error('CSS scope unavailable');
            }
            sheets.adoptedStyleSheets = [...sheets.adoptedStyleSheets, sheet];
            return track(() => { sheets.adoptedStyleSheets = sheets.adoptedStyleSheets.filter(item => item !== sheet); });
        },
        dialog(label) {
            signal.throwIfAborted();
            const dialog = document.createElement('dialog');
            dialog.setAttribute('aria-label', label);
            container.append(dialog);
            track(() => {
                if (dialog.open)
                    dialog.close();
                dialog.remove();
            });
            return dialog;
        }
    };
    return { root, resources };
}
