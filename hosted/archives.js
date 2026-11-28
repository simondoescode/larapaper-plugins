import { strToU8, unzipSync, zipSync } from 'fflate';

const backupMarker = 'larapaper-workspace.json';
const maxFiles = 2000;
const maxBytes = 32 * 1024 * 1024;
const pluginKey = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const pathSegment = /^[a-z0-9_][a-z0-9_. -]*$/i;
const fixturePath = /^fixtures\/[a-zA-Z0-9_-]+\.json$/;

export function checkWorkspaceSize(files) {
    const entries = Object.values(files);
    if (entries.length >= maxFiles || entries.reduce((bytes, file) => bytes + file.byteLength, 0) > maxBytes - 65536) {
        throw new Error('The workspace can hold up to 2,000 files and 32 MB of source data.');
    }
}

export function workspaceBackup(files) {
    return zipSync({
        [backupMarker]: strToU8(JSON.stringify({ version: 1 })),
        ...Object.fromEntries(Object.entries(files).map(([name, bytes]) => ['plugins/' + name, bytes])),
    });
}

function readZip(bytes) {
    if (!bytes?.length || bytes.length > maxBytes) throw new Error('Choose a ZIP file under 32 MB.');
    let total = 0;
    let count = 0;
    try {
        return unzipSync(bytes, { filter: file => {
            total += file.originalSize;
            if (++count > maxFiles || total > maxBytes) throw new Error('ZIP contents exceed the allowed size.');
            if (file.name === '__proto__' || !file.name.replace(/\/$/, '').split('/').every(part => pathSegment.test(part))) {
                throw new Error('The ZIP contains an unsupported file path.');
            }
            return !file.name.endsWith('/');
        } });
    } catch (error) {
        throw new Error('Could not open the ZIP. ' + error.message);
    }
}

function availableKey(suggested, taken) {
    const base = suggested.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
        .replace(/[^a-z0-9]+/g, '-').slice(0, 55).replace(/^-|-$/g, '') || 'imported-plugin';
    let key = base;
    for (let counter = 2; taken.has(key); counter++) key = base + '-' + counter;
    taken.add(key);
    return key;
}

export function readImport(bytes, filename) {
    const entries = readZip(bytes);
    if (!entries[backupMarker]) {
        const templates = Object.keys(entries).filter(path => /(^|\/)full\.blade\.php$/.test(path));
        if (templates.length !== 1) throw new Error('Choose a LaraPaper recipe ZIP with one full.blade.php template.');
        const prefix = templates[0].slice(0, -'full.blade.php'.length);
        return [{
            name: filename.replace(/\.zip$/i, ''),
            files: Object.fromEntries(Object.entries(entries)
                .filter(([path]) => path.startsWith(prefix))
                .map(([path, content]) => [path.slice(prefix.length), content])),
        }];
    }

    let manifest;
    try {
        manifest = JSON.parse(new TextDecoder().decode(entries[backupMarker]));
    } catch {
        throw new Error('The workspace manifest is invalid.');
    }
    if (manifest?.version !== 1) throw new Error('This workspace backup uses an unsupported format.');
    const groups = new Map();
    for (const [path, bytes] of Object.entries(entries)) {
        if (path === backupMarker) continue;
        const [root, key, ...parts] = path.split('/');
        if (root !== 'plugins' || !pluginKey.test(key) || !parts.length) {
            throw new Error('The workspace ZIP contains an invalid plugin path.');
        }
        if (!groups.has(key)) groups.set(key, Object.create(null));
        groups.get(key)[parts.join('/')] = bytes;
    }
    return [...groups].map(([name, files]) => ({ name, files }));
}

export function firstFixture(files) {
    return Object.keys(files).find(path => fixturePath.test(path));
}

export function mergeImport(files, imports) {
    const taken = new Set(Object.keys(files).map(path => path.split('/')[0]));
    const combined = { ...files };
    let sample;
    for (const item of imports) {
        const key = availableKey(item.name, taken);
        const fixture = firstFixture(item.files);
        if (!item.files['full.blade.php'] || !fixture) throw new Error('An imported plugin is missing its template or sample data.');
        for (const [path, bytes] of Object.entries(item.files)) {
            for (let index = path.indexOf('/'); index !== -1; index = path.indexOf('/', index + 1)) {
                if (Object.hasOwn(item.files, path.slice(0, index))) throw new Error('The ZIP contains conflicting file and folder paths.');
            }
            combined[key + '/' + path] = bytes;
        }
        sample ??= key + '/' + fixture.slice('fixtures/'.length, -'.json'.length);
    }
    return { combined, sample };
}
