import { useEffect, useReducer, useRef, useState } from 'react';
import { recordVersion, moveHistory } from './workspace-history.mjs';
import { downloadZip, hosted, isHosted, previewRequest } from './transport';

export function route(parameters) {
    const url = new URL(window.location.pathname, window.location.origin);
    url.search = new URLSearchParams(parameters);
    return url;
}

async function requestJson(url, options) {
    const response = await previewRequest(url, options);
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
        throw Object.assign(new Error(result?.error ?? 'The preview server could not complete the request.'), {
            status: response.status,
        });
    }
    return result;
}

function post(url, body) {
    return requestJson(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
}

const clean = text => text?.replace(/\r\n?/g, '\n');

export function fileDraft(file, drafts) {
    const text = clean(file.text);
    return drafts[file.id] ?? { original: text, text, revision: file.revision };
}

function replaceSavedFile(workspace, id, text, revision) {
    if (!workspace?.view) return workspace;
    const { view } = workspace;
    return {
        ...workspace,
        view: {
            ...view,
            sections: view.sections.map(section => ({
                ...section,
                files: section.files.map(file => file.id === id ? { ...file, text, revision } : file),
            })),
            layouts: view.layouts.map(layout => layout.template === id ? { ...layout, revision } : layout),
        },
    };
}

function changePluginKeys(entries, type, key, sample) {
    const result = { ...entries };
    const newKey = sample?.split('/')[0];
    for (const [id, entry] of Object.entries(entries)) {
        if (!id.startsWith(key + '/')) continue;
        delete result[id];
        if (type === 'rename') result[newKey + id.slice(key.length)] = entry;
    }
    return result;
}

function reducer(state, action) {
    const { drafts, saves } = state;
    if (action.type === 'loaded') return { ...state, workspace: action.workspace };
    if (action.type === 'draftsLoaded') return { ...state, drafts: action.drafts };
    if (action.type === 'fixture') {
        const nextDrafts = {...drafts}, nextSaves = {...saves};
        if (action.nextId && nextDrafts[action.id]) nextDrafts[action.nextId] = nextDrafts[action.id];
        delete nextDrafts[action.id]; delete nextSaves[action.id];
        return {...state,drafts:nextDrafts,saves:nextSaves};
    }
    if (action.type === 'plugin') {
        return {
            ...state,
            drafts: changePluginKeys(drafts, action.operation, action.key, action.sample),
            saves: changePluginKeys(saves, action.operation, action.key, action.sample),
        };
    }

    const { id } = action;
    const nextDrafts = { ...drafts };
    const nextSaves = { ...saves };
    if (action.type === 'edit') {
        const draft = fileDraft(action.file, drafts);
        if (action.text === draft.original && !saves[id]?.pending) delete nextDrafts[id];
        else nextDrafts[id] = { ...draft, text: action.text };
        if (!saves[id]?.pending && !saves[id]?.conflict) delete nextSaves[id];
    } else if (action.type === 'discard') {
        delete nextDrafts[id];
        delete nextSaves[id];
    } else if (action.type === 'saving') {
        nextSaves[id] = { pending: true };
    } else if (action.type === 'saveError') {
        if (drafts[id]?.text === drafts[id]?.original) delete nextDrafts[id];
        nextSaves[id] = { error: action.message, conflict: action.conflict };
    } else if (action.type === 'saved') {
        const { text, revision } = action;
        const latest = drafts[id]?.text ?? text;
        if (latest === text) delete nextDrafts[id];
        else nextDrafts[id] = { original: text, text: latest, revision };
        nextSaves[id] = {
            message: (hosted?.activeFolder ? 'Saved to folder' : isHosted ? 'Saved in this browser' : 'Saved to repo') + (latest === text ? '' : '. You have newer edits.'),
        };
        return {
            workspace: replaceSavedFile(state.workspace, id, text, revision),
            drafts: nextDrafts,
            saves: nextSaves,
        };
    }
    return { ...state, drafts: nextDrafts, saves: nextSaves };
}

export function useWorkspace(initialSample, initialSize) {
    const [state, dispatch] = useReducer(reducer, { workspace: null, drafts: {}, saves: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState(hosted?.folderError ?? '');
    const [draftError, setDraftError] = useState('');
    const [history, setHistory] = useState({});
    const [historyError, setHistoryError] = useState('');
    const historyRef = useRef({});
    async function changeHistory(change) {
        try {
            const result = hosted?.updateHistory ? await hosted.updateHistory(change) : change(historyRef.current);
            historyRef.current = result; setHistory(result); setHistoryError('');
        } catch { setHistoryError('Could not record version history. Saved files are unaffected.'); }
    }
    const loadRequest = useRef(null);
    const requestedView = useRef([initialSample, initialSize]);
    const saveCount = useRef(0);
    const pendingSaves = useRef(new Set());
    const pendingPlugin = useRef(false);
    const persistedDrafts = useRef(null);

    async function load(sample = initialSample, size = initialSize) {
        requestedView.current = [sample, size];
        loadRequest.current?.abort();
        const request = new AbortController();
        loadRequest.current = request;
        const before = saveCount.current;
        setLoading(true);
        setError('');
        try {
            const workspace = await requestJson(route({ workspace: '1', sample, size }), {
                cache: 'no-store', signal: request.signal,
            });
            if (request.signal.aborted) return false;
            if (before !== saveCount.current) return load(sample, size);
            dispatch({ type: 'loaded', workspace });
            return true;
        } catch (failure) {
            if (!request.signal.aborted) setError(failure.message);
            return false;
        } finally {
            if (loadRequest.current === request) {
                loadRequest.current = null;
                setLoading(false);
            }
        }
    }

    useEffect(() => {
        let cancelled = false;
        async function initialize() {
            if (hosted) {
                try {
                    const drafts = await hosted.readDrafts();
                    if (cancelled) return;
                    persistedDrafts.current = drafts;
                    dispatch({ type: 'draftsLoaded', drafts });
                } catch {
                    setDraftError('Could not load browser drafts.');
                }
            }
            if (hosted?.readHistory) {
                try { const versions = await hosted.readHistory(); if (!cancelled) { historyRef.current = versions; setHistory(versions); } }
                catch { if (!cancelled) setHistoryError('Could not load version history.'); }
            }
            if (!cancelled) load();
        }
        initialize();
        return () => {
            cancelled = true;
            loadRequest.current?.abort();
        };
    }, []);

    useEffect(() => {
        const previous = persistedDrafts.current;
        const next = state.drafts;
        if (!hosted || !previous || previous === next) return;
        const ids = new Set([...Object.keys(previous), ...Object.keys(next)]);
        const changes = Array.from(ids).filter(id => previous[id] !== next[id]).map(id => [id, next[id]]);
        persistedDrafts.current = next;
        if (changes.length) hosted.writeDrafts(changes).catch(() => setDraftError('Could not save browser drafts.'));
    }, [state.drafts]);

    async function save(file) {
        const { view } = state.workspace;
        const { id } = file;
        const draft = state.drafts[id];
        if (!file.writable || !draft || pendingSaves.current.has(id) || pendingPlugin.current) return;
        pendingSaves.current.add(id);
        dispatch({ type: 'saving', id });
        try {
            const result = await post(route({ save: '1', sample: view.sample, size: view.size }), {
                file: file.name, revision: draft.revision, content: draft.text,
            });
            saveCount.current += 1;
            dispatch({ type: 'saved', id, text: draft.text, revision: result.revision });
            await changeHistory(versions => recordVersion(versions, id, draft.original, draft.text));
        } catch (failure) {
            dispatch({ type: 'saveError', id, message: failure.message, conflict: failure.status === 409 });
        } finally {
            pendingSaves.current.delete(id);
        }
    }

    async function reloadApp() {
        if (pendingSaves.current.size || pendingPlugin.current) throw new Error('Finish the current save or operation first.');
        if (!hosted || !persistedDrafts.current || draftError) throw new Error('Browser drafts could not be verified. Save or back up your work before reloading.');
        // Wait for the current draft snapshot to be committed before leaving the page.
        await hosted.writeDrafts(Object.entries(state.drafts));
        await hosted.reloadApp();
    }

    async function reloadFolder() {
        if (pendingSaves.current.size || pendingPlugin.current) throw new Error('Finish the current save or operation first.');
        await requestJson(route({ hosted: 'reload-folder' }));
        await load(...requestedView.current);
    }

    async function switchFolder(action) {
        if (pendingSaves.current.size || pendingPlugin.current) throw new Error('Finish the current save or operation first.');
        await action();
    }

    async function discardConflict(id) {
        const { view } = state.workspace;
        try {
            if (hosted?.activeFolder) await requestJson(route({ hosted: 'reload-folder' }));
            if (await load(view.sample, view.size)) dispatch({ type: 'discard', id });
        } catch (error) { setError(error.message); }
    }

    async function exportPlugin(key) {
        if (pendingSaves.current.size) throw new Error('Wait for the current file save to finish, then try again.');
        const view = state.workspace.view;
        const response = await previewRequest(route({ plugins: '1' }), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'export', plugin: key,
                state: view?.plugin === key ? view.sample.split('/')[1] : undefined,
            }),
        });
        await downloadZip(response);
    }

    async function importZip(file) {
        if (pendingSaves.current.size) throw new Error('Wait for the current file save to finish, then try again.');
        if (file.size > 32 * 1024 * 1024) throw new Error('Choose a ZIP file under 32 MB.');
        const result = await requestJson(route({ hosted: 'import' }), {
            method: 'POST',
            headers: { 'X-Filename': encodeURIComponent(file.name) },
            body: new Uint8Array(await file.arrayBuffer()),
        });
        await load(result.sample, state.workspace?.view?.size ?? 'full');
    }

    async function backupWorkspace() {
        if (pendingSaves.current.size) throw new Error('Wait for the current file save to finish, then try again.');
        await downloadZip(await previewRequest(route({ hosted: 'backup' })));
    }

    async function manage(operation, key, slug, fromState, options = {}) {
        if (pendingSaves.current.size) throw new Error('Wait for the current file save to finish, then try again.');
        if (pendingPlugin.current) return;
        pendingPlugin.current = true;
        try {
            const { view } = state.workspace;
            const result = await post(route({ plugins: '1' }), {
                action: operation, plugin: key, slug, fromState, ...options,
                state: options.state ?? (view?.plugin === key ? view?.sample.split('/')[1] : undefined),
            });
            if (operation === 'rename' || operation === 'delete') {
                dispatch({ type: 'plugin', operation, key, sample: result.sample });
                await changeHistory(versions => moveHistory(versions,key,operation === 'rename' ? slug : null,true));
            }
            if (['rename-state','delete-state'].includes(operation)) {
                const oldState = options.state ?? view.sample.split('/')[1];
                const oldId = key + '/fixtures/' + oldState + '.json';
                dispatch({ type: 'fixture', id: oldId, nextId: operation === 'rename-state' ? key + '/fixtures/' + slug + '.json' : null });
                await changeHistory(versions => moveHistory(versions,oldId,operation === 'rename-state' ? key + '/fixtures/' + slug + '.json' : null));
            }
            const openResult = ['create', 'duplicate', 'create-state'].includes(operation) || view?.plugin === key;
            const sample = openResult ? result.sample : view?.sample;
            setNotice(result.warning ?? '');
            await load(sample ?? '', view?.size ?? 'full');
        } finally {
            pendingPlugin.current = false;
        }
    }

    return {
        ...state, loading, error, notice, draftError, history, historyError, clearHistory: id => changeHistory(versions => moveHistory(versions,id,null)), load, save, manage, exportPlugin, importZip, backupWorkspace, discardConflict,
        reloadFolder, switchFolder, reloadApp,
        retry: () => load(...requestedView.current),
        edit: (file, text) => dispatch({ type: 'edit', file, id: file.id, text }),
    };
}
