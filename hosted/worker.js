import { PHP, loadPHPRuntime } from '@php-wasm/universal';
import { strToU8, unzipSync } from 'fflate';
import * as loader from './runtime/php_8_4.js';
import { checkWorkspaceSize, firstFixture, mergeImport, readImport, workspaceBackup } from './archives.js';
import { readWorkspace, writeWorkspace } from './store.js';
import { commitFolder, readFolder } from './folders.js';

const pluginRoot = '/app/plugins';
const base = new URL('./', import.meta.url);
let phpArchive;
let starterFiles;
let samplePhoto;
let editorRuntime;
let renderRuntime;
let renderedPlugin;
let renderedFiles;
let renderedVersion=-1;
let editorVersion = -1;
let queue = Promise.resolve();
const waiting=new Set();
const cancelled=new Set();
let activeFolder;
let folderCurrent;

async function persist(current, files) {
    if (!activeFolder) return writeWorkspace(current.version, files);
    const save = () => commitFolder(activeFolder, current.files, files);
    if (globalThis.navigator?.locks) await navigator.locks.request('larapaper-folder:' + activeFolder.id, save);
    else await save();
    folderCurrent = { version: current.version + 1, files };
    return true;
}

async function loadArchive(name) {
    const response = await fetch(new URL(name, base));
    if (!response.ok) throw new Error('Could not load ' + name + '. Reload the page to retry.');
    return unzipSync(new Uint8Array(await response.arrayBuffer()));
}

function mount(php, root, files) {
    for (const [name, contents] of Object.entries(files)) {
        const path = root + '/' + name;
        php.mkdir(path.slice(0, path.lastIndexOf('/')));
        php.writeFile(path, contents);
    }
}

async function boot() {
    phpArchive ??= loadArchive('php.zip').catch(error => { phpArchive = undefined; throw error; });
    const [engine, files] = await Promise.all([loadPHPRuntime(loader), phpArchive]);
    const php = new PHP(engine);
    mount(php, '/app', files);
    return php;
}

function replacePlugins(php, files) {
    if (php.isDir(pluginRoot)) php.rmdir(pluginRoot, { recursive: true });
    php.mkdir(pluginRoot);
    mount(php, pluginRoot, files);
}

function snapshotPlugins(php, directory = pluginRoot) {
    const result = {};
    for (const name of php.listFiles(directory)) {
        const path = directory + '/' + name;
        if (name.startsWith('.')) continue;
        if (php.isDir(path)) Object.assign(result, snapshotPlugins(php, path));
        else if (php.isFile(path)) result[path.slice(pluginRoot.length + 1)] = php.readFileAsBuffer(path);
    }
    return result;
}

async function getCurrent() {
    if (activeFolder) return folderCurrent;
    const stored = await readWorkspace();
    if (stored) return stored;
    starterFiles ??= loadArchive('starters.zip').then(entries =>
        Object.fromEntries(Object.entries(entries).map(([name, bytes]) => [name.slice('plugins/'.length), bytes])),
    ).catch(error => { starterFiles = undefined; throw error; });
    return { version: 0, files: await starterFiles };
}

function json(data, status = 200) {
    return { status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
}

function runPreview(php, { query, method, headers, body }) {
    return php.run({
        scriptPath: '/app/preview/index.php',
        relativeUri: '/' + query,
        method, body: typeof body === 'string' ? strToU8(body) : body,
        headers: { ...headers, host: 'localhost', origin: 'http://localhost', 'sec-fetch-site': 'same-origin' },
    });
}

async function render(input, params, current) {
    const plugin = params.get('sample')?.split('/')[0] + '/';
    if (renderRuntime && renderedPlugin !== plugin) {
        (await renderRuntime).exit();
        renderRuntime = undefined;
    }
    renderedPlugin = plugin;
    renderRuntime ??= boot().catch(error => { renderRuntime = undefined; throw error; });
    const php = await renderRuntime;
    // Keep editable PHP in a separate runtime from the workspace and mount only the selected plugin.
    if(renderedVersion!==current.version||renderedFiles?.plugin!==plugin){
        renderedFiles={plugin,files:Object.fromEntries(Object.entries(current.files).filter(([name])=>name.startsWith(plugin)))};
        renderedVersion=current.version;
    }
    replacePlugins(php,renderedFiles.files);
    const response = await runPreview(php, input);
    if (response.httpStatusCode !== 200) return phpResult(response);
    let markup = response.text;
    const bundledPhoto = 'src="/assets/sample-photo.jpg"';
    if (markup.includes(bundledPhoto)) {
        samplePhoto ??= fetch(new URL('assets/sample-photo.jpg', base)).then(async response => {
            if (!response.ok) throw new Error('Could not load the bundled sample photo.');
            // A sandboxed iframe cannot access the app's offline cache.
            return new FileReaderSync().readAsDataURL(await response.blob());
        }).catch(error => { samplePhoto = undefined; throw error; });
        markup = markup.replaceAll(bundledPhoto, 'src="' + await samplePhoto + '"');
    }
    return { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: markup };
}

function phpResult(response) {
    return { status: response.httpStatusCode, headers: response.headers, body: response.bytes };
}

async function importWorkspace(input, php, current) {
    try {
        const filename = decodeURIComponent(input.headers['x-filename'] || 'imported-plugin.zip');
        const items = readImport(input.body, filename);
        if (!items.length) throw new Error('There are no plugins in this workspace ZIP.');
        for (const item of items) {
            if (firstFixture(item.files)) continue;
            item.files['settings.yml'] ??= strToU8('strategy: static\n');
            php.writeFile('/tmp/recipe-settings.yml', item.files['settings.yml']);
            const result = await php.run({ scriptPath: '/app/hosted/import.php' });
            const settings = JSON.parse(result.text);
            if (settings.error) throw new Error(settings.error);
            item.name = settings.name || item.name;
            item.files['fixtures/sample.json'] = strToU8(JSON.stringify(settings.fixture, null, 4) + '\n');
        }
        const { combined, sample } = mergeImport(current.files, items);
        checkWorkspaceSize(combined);
        if (!await persist(current, combined)) return workspaceConflict();
        return json({ sample });
    } catch (error) {
        return json({ error: error.message }, error.status ?? 422);
    } finally {
        if (php.isFile('/tmp/recipe-settings.yml')) php.unlink('/tmp/recipe-settings.yml');
    }
}

function workspaceConflict() {
    return json({ error: 'Another tab changed the browser workspace. Reload the latest files and try again.' }, 409);
}

async function request(input) {
    const params = new URLSearchParams(input.query);
    if (input.folder && !activeFolder) {
        const files = await readFolder(input.folder);
        activeFolder = input.folder;
        folderCurrent = { version: 0, files };
    }
    if (params.get('hosted') === 'reload-folder') {
        if (!activeFolder) return json({ error: 'No local folder is open.' }, 400);
        folderCurrent = { version: folderCurrent.version + 1, files: await readFolder(activeFolder) };
        editorVersion = -1;
        return json({ ok: true });
    }
    const current = await getCurrent();
    if (activeFolder?.single && (params.get('hosted') === 'import' || (params.has('plugins') &&
        !['export', 'create-state', 'rename-state', 'delete-state'].includes(JSON.parse(input.body ?? '{}').action)))) {
        return json({ error: 'Open the parent workspace to manage or import plugins.' }, 422);
    }
    if (params.has('screen')) return render(input, params, current);
    if (params.get('hosted') === 'backup') {
        return {
            status: 200, body: workspaceBackup(current.files),
            headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="larapaper-workspace.zip"' },
        };
    }

    editorRuntime ??= boot().catch(error => { editorRuntime = undefined; throw error; });
    const php = await editorRuntime;
    if (params.get('hosted') === 'import') return importWorkspace(input, php, current);
    if (editorVersion !== current.version) {
        replacePlugins(php, current.files);
        editorVersion = current.version;
    }
    const response = await runPreview(php, input);
    const changesFiles = params.has('save') || (params.has('plugins') && JSON.parse(input.body ?? '{}').action !== 'export');
    if (changesFiles && response.httpStatusCode === 200) {
        // Refresh the virtual filesystem after failed or competing writes.
        editorVersion = -1;
        const saved = snapshotPlugins(php);
        checkWorkspaceSize(saved);
        if (!await persist(current, saved)) return workspaceConflict();
        editorVersion = current.version + 1;
    }
    if (activeFolder?.single && params.has('workspace') && response.httpStatusCode === 200) {
        const workspace = JSON.parse(response.text);
        workspace.canManage = false; // Single recipe: save files and add states, not sibling plugins.
        return json(workspace);
    }
    return phpResult(response);
}

self.addEventListener('message', ({ data }) => {
    if(data.cancel!==undefined){if(waiting.has(data.cancel))cancelled.add(data.cancel);return;}
    waiting.add(data.id);
    queue = queue.then(async () => {
        waiting.delete(data.id);
        if(cancelled.delete(data.id)){self.postMessage({id:data.id,...json({error:'Request cancelled.'},499)});return;}
        try {
            self.postMessage({ id: data.id, ...await request(data) });
        } catch (error) {
            console.error(error);
            self.postMessage({ id: data.id, ...json({ error: error.message || 'Browser PHP could not complete this request.' }, error.status ?? 500) });
        }
    });
});
