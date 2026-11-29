import { readDrafts, writeDrafts, readFolders, writeFolders, readHistory, updateHistory } from './store.js';
import { describeFolder } from './folders.js';
import { reloadApp } from './reload.js';

const folderKey = 'larapaper-folder:' + new URL('./', import.meta.url).pathname;
const canOpenFolder = typeof window.showDirectoryPicker === 'function';
let activeFolder = null;
let folderError = '';
let workerFailed = false;

async function openFolder(recent, create = false) {
    if (!canOpenFolder) throw new Error('This browser does not support local folder access. Use Import ZIP instead.');
    // Permission requests and the picker must run directly from a click.
    const handle = recent ? recent.handle : await window.showDirectoryPicker({ mode: 'readwrite' });
    if (recent && await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('Folder access was not granted.');
    const folders = await readFolders();
    let match = recent;
    if (!match) {
        for (const item of folders) if (await handle.isSameEntry(item.handle)) { match = item; break; }
    }
    const id = match?.id ?? crypto.randomUUID();
    const description = await describeFolder(handle, id, create);
    const record = { id, handle, name: description.name };
    await writeFolders([record, ...folders.filter(item => item.id !== id)].slice(0, 12));
    sessionStorage.setItem(folderKey, id);
    location.reload();
}

function closeFolder() {
    sessionStorage.removeItem(folderKey);
    location.reload();
}

async function restoreFolder() {
    const id = sessionStorage.getItem(folderKey);
    if (!id) return;
    try {
        const record = (await readFolders()).find(item => item.id === id);
        if (!record || await record.handle.queryPermission({ mode: 'readwrite' }) !== 'granted') {
            throw new Error('Folder permission expired. Reopen it from Recent folders; the browser workspace is open instead.');
        }
        activeFolder = await describeFolder(record.handle, id);
    } catch (error) {
        folderError = error.message;
        sessionStorage.removeItem(folderKey);
    }
}

let worker;
let nextId = 0;
const pending = new Map();

function stopWorker(error) {
    if (activeFolder) workerFailed = true;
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
    if (workerFailed) return Promise.reject(new Error('The folder renderer stopped. Reload the app before saving again.'));
    const { signal } = options;
    if (signal?.aborted) return Promise.reject(signal.reason);
    worker ??= openWorker();
    return new Promise((resolve, reject) => {
        const id = ++nextId;
        const onAbort = () => {
            reject(signal.reason);
            // The worker may already be executing PHP; its watchdog remains active.
            // Obsolete requests that have not started can be skipped entirely.
            worker?.postMessage({cancel:id});
        };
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
            id, folder: activeFolder, query: url.search, method: options.method ?? 'GET',
            headers: Object.fromEntries(new Headers(options.headers)), body: options.body,
        });
    });
}

await restoreFolder();
const draftScope = activeFolder ? 'drafts:' + activeFolder.id : 'drafts';
globalThis.larapaperHosted = {
    request, readDrafts: () => readDrafts(draftScope), writeDrafts: changes => writeDrafts(changes, draftScope),
    readHistory: () => readHistory(draftScope + ':history'), updateHistory: change => updateHistory(draftScope + ':history', change),
    baselineScope: draftScope,
    canOpenFolder, activeFolder: activeFolder && { name: activeFolder.name, single: Boolean(activeFolder.single) },
    folderError, openFolder, closeFolder, readFolders, reloadApp,
};

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(new URL('./sw.js', import.meta.url), { updateViaCache: 'none' }).catch(console.error);
}

import('./app.js').catch(() => {
    document.getElementById('root').textContent = 'Could not load the editor. Reload the page to retry.';
});

