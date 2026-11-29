const store = 'workspace';
const name = 'larapaper-preview:' + new URL('./', import.meta.url).pathname;
let database;

function openDatabase() {
    database ??= new Promise((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(store);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    }).catch(error => { database = undefined; throw error; });
    return database;
}

async function read(key) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export const readWorkspace = () => read('current');
export const readDrafts = async (scope = 'drafts') => (await read(scope)) ?? {};
export const readFolders = async () => (await read('folders')) ?? [];
export async function writeFolders(folders) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(folders, 'folders');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Could not remember the folder.'));
    });
}

export async function writeDrafts(changes, scope = 'drafts') {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(store, 'readwrite');
        const storage = transaction.objectStore(store);
        const request = storage.get(scope);
        request.onsuccess = () => {
            const drafts = request.result ?? {};
            for (const [id, draft] of changes) {
                if (draft === undefined) delete drafts[id];
                else drafts[id] = draft;
            }
            storage.put(drafts, scope);
        };
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error ?? new Error('Could not save the browser drafts.'));
    });
}

export async function writeWorkspace(version, files) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(store, 'readwrite');
        const storage = transaction.objectStore(store);
        const request = storage.get('current');
        let saved = false;
        request.onsuccess = () => {
            if ((request.result?.version ?? 0) !== version) return;
            storage.put({ version: version + 1, files }, 'current');
            saved = true;
        };
        transaction.oncomplete = () => resolve(saved);
        transaction.onabort = () => reject(transaction.error ?? new Error('Could not save the browser workspace.'));
    });
}


export const readHistory = async scope => (await read(scope)) ?? {};
export async function updateHistory(scope, change) {
    const db = await openDatabase();
    return new Promise((resolve,reject)=>{
        const tx=db.transaction(store,'readwrite');
        const storage=tx.objectStore(store);
        const request=storage.get(scope);
        let result;
        request.onsuccess=()=>{
            try {
                result=change(request.result ?? {});
                storage.put(result,scope);
            } catch(error) {tx.abort();}
        };
        tx.oncomplete=()=>resolve(result);
        tx.onabort=()=>reject(tx.error ?? new Error('Could not save version history.'));
    });
}
