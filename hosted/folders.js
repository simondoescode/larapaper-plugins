import { checkWorkspaceSize } from './archives.js';

const pluginKey = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const safeSegment = /^[a-zA-Z0-9_][a-zA-Z0-9_. -]*$/;
const fixture = /^fixtures\/[a-zA-Z0-9_-]+\.json$/;

async function optional(action) {
    try { return await action(); }
    catch (error) { if (error.name === 'NotFoundError') return null; throw error; }
}
const directory = (root, name) => optional(() => root.getDirectoryHandle(name));
const file = (root, name) => optional(() => root.getFileHandle(name));
const same = (a, b) => a === b || Boolean(a && b && a.byteLength === b.byteLength && a.every((value, i) => value === b[i]));
export function sameFiles(a, b) {
    return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(path => same(a[path], b[path]));
}
function conflict() {
    return Object.assign(new Error('The folder changed on disk. Reload from disk before saving; your drafts are preserved.'), { status: 409 });
}
function keyFor(name) {
    return name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plugin';
}

export async function describeFolder(handle, id, create = false) {
    let root = handle;
    let single = null;
    if (create) {
        for await (const _ of root.values()) throw new Error('Choose a new, empty folder for the workspace.');
    } else if (await file(root, 'full.blade.php')) {
        single = keyFor(root.name);
    } else {
        root = await directory(handle, 'plugins') ?? handle;
    }
    const folder = { handle, root, single, id, name: handle.name };
    const files = await readFolder(folder);
    if (single && !Object.keys(files).some(path => fixture.test(path.slice(single.length + 1)))) {
        throw new Error('This plugin folder needs at least one JSON file under fixtures/. Import its ZIP into a browser workspace if it has no fixtures.');
    }
    return folder;
}

export async function readFolder(folder) {
    const files = Object.create(null);
    let count = 0, bytes = 0;
    async function walk(dir, prefix) {
        for await (const [name, entry] of dir.entries()) {
            if (!safeSegment.test(name)) continue; // Never traverse hidden metadata or unsafe paths.
            const path = prefix + '/' + name;
            if (entry.kind === 'directory') await walk(entry, path);
            else if (entry.kind === 'file') {
                const data = await entry.getFile();
                if (++count >= 2000 || (bytes += data.size) > 32 * 1024 * 1024 - 65536) {
                    throw new Error('The folder exceeds the workspace size limit (2,000 files or 32 MB).');
                }
                files[path] = new Uint8Array(await data.arrayBuffer());
            }
        }
    }
    if (folder.single) await walk(folder.root, folder.single);
    else {
        for await (const [name, entry] of folder.root.entries()) {
            if (entry.kind !== 'directory' || !pluginKey.test(name)) continue;
            if (await file(entry, 'full.blade.php')) await walk(entry, name);
        }
    }
    checkWorkspaceSize(files);
    return files;
}

async function parentFor(folder, path, create) {
    const [key, ...parts] = path.split('/');
    if (!pluginKey.test(key) || !parts.length || !parts.every(part => safeSegment.test(part))) throw new Error('Unsupported folder path.');
    if (folder.single && key !== folder.single) throw new Error('Open the parent workspace to create, rename, duplicate or import other plugins.');
    let dir = folder.root;
    if (!folder.single) dir = await dir.getDirectoryHandle(key, { create });
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create });
    return [dir, parts.at(-1)];
}

async function readPath(folder, path) {
    return optional(async () => {
        const [dir, name] = await parentFor(folder, path, false);
        const handle = await dir.getFileHandle(name);
        return new Uint8Array(await (await handle.getFile()).arrayBuffer());
    });
}

async function prune(folder, path) {
    const parts = path.split('/').slice(0, -1);
    const minimum = folder.single ? 2 : 1;
    while (parts.length >= minimum) {
        const relative = folder.single ? parts.slice(1) : parts;
        let parent = folder.root;
        for (const part of relative.slice(0, -1)) parent = await parent.getDirectoryHandle(part);
        const name = relative.at(-1);
        const dir = await directory(parent, name);
        if (!dir) return;
        for await (const _ of dir.values()) return;
        await parent.removeEntry(name); // Never recursively delete hidden/unmanaged files.
        parts.pop();
    }
}

export async function commitFolder(folder, before, after) {
    checkWorkspaceSize(after);
    if (!sameFiles(await readFolder(folder), before)) throw conflict();
    const changed = Object.keys(after).filter(path => !same(before[path], after[path]));
    const removed = Object.keys(before).filter(path => !Object.hasOwn(after, path));
    const oldKeys = new Set(Object.keys(before).map(path => path.split('/')[0]));
    const newKeys = new Set(changed.map(path => path.split('/')[0]).filter(key => !oldKeys.has(key)));
    if (folder.single && (newKeys.size || !Object.keys(after).length)) throw new Error('Open the parent workspace to manage plugin folders.');
    for (const key of newKeys) {
        // A directory not recognised as a plugin may contain unrelated files.
        if (await directory(folder.root, key) || await file(folder.root, key)) throw conflict();
    }
    for (const path of [...changed, ...removed]) {
        if (!same(await readPath(folder, path), before[path] ?? null)) throw conflict();
    }
    // Create/copy before deleting so a failed rename never destroys the original.
    for (const path of changed) {
        if (!same(await readPath(folder, path), before[path] ?? null)) throw conflict();
        const [dir, name] = await parentFor(folder, path, true);
        const handle = await dir.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        try {
            const current = new Uint8Array(await (await handle.getFile()).arrayBuffer());
            if (before[path] ? !same(current, before[path]) : current.length !== 0) throw conflict();
            await writable.write(after[path]);
            await writable.close();
        } catch (error) {
            await writable.abort().catch(() => {});
            throw error;
        }
    }
    for (const path of removed) {
        if (!same(await readPath(folder, path), before[path])) throw conflict();
        const [dir, name] = await parentFor(folder, path, false);
        await dir.removeEntry(name);
        await prune(folder, path);
    }
    const actual = await readFolder(folder);
    if (!sameFiles(actual, after)) throw conflict();
}
