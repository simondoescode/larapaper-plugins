import { readDrafts, writeDrafts } from './store.js';

let worker;
let nextId = 0;
const pending = new Map();

function stopWorker(error) {
    worker?.terminate();
    worker = undefined;
    for (const task of pending.values()) task.finish(() => task.reject(error));
}

function openWorker() {
    const instance = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    instance.addEventListener('message', ({ data }) => {
        const task = pending.get(data.id);
        task?.finish(() => task.resolve(new Response(data.body, { status: data.status, headers: data.headers })));
    });
    instance.addEventListener('error', () => stopWorker(new Error('Could not start the browser PHP renderer.')));
    return instance;
}

function request(url, options = {}) {
    const { signal } = options;
    if (signal?.aborted) return Promise.reject(signal.reason);
    worker ??= openWorker();
    return new Promise((resolve, reject) => {
        const id = ++nextId;
        const onAbort = () => reject(signal.reason);
        // Keep the watchdog active for abandoned renders. PHP can be stuck in a loop.
        const timeout = setTimeout(() => stopWorker(new Error('Browser PHP timed out. Check the template and try again.')), 45000);
        pending.set(id, {
            resolve, reject,
            finish: callback => {
                clearTimeout(timeout);
                pending.delete(id);
                signal?.removeEventListener('abort', onAbort);
                callback();
            },
        });
        signal?.addEventListener('abort', onAbort, { once: true });
        worker.postMessage({
            id, query: url.search, method: options.method ?? 'GET',
            headers: Object.fromEntries(new Headers(options.headers)), body: options.body,
        });
    });
}

globalThis.larapaperHosted = { request, readDrafts, writeDrafts };

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(new URL('./sw.js', import.meta.url)).catch(console.error);
}

import('./app.js').catch(() => {
    document.getElementById('root').textContent = 'Could not load the editor. Reload the page to retry.';
});

