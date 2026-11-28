import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeFolder, readFolder, commitFolder, sameFiles } from './folders.js';

const bytes = text => new TextEncoder().encode(text);
const text = data => new TextDecoder().decode(data);
const missing = () => Object.assign(new Error('Not found'), { name: 'NotFoundError' });
class MemoryFile {
    kind = 'file';
    constructor(name, content = '') { this.name = name; this.data = bytes(content); }
    async getFile() {
        const copy = this.data.slice();
        return { size: copy.length, arrayBuffer: async () => copy.buffer };
    }
    async createWritable() {
        let pending;
        return { write: async data => { pending = data.slice(); },
            close: async () => { this.data = pending; }, abort: async () => {} };
    }
}
class MemoryDir {
    kind = 'directory';
    constructor(name) { this.name = name; this.children = new Map(); }
    async *entries() { yield* this.children; }
    async *values() { yield* this.children.values(); }
    get(name, kind, create) {
        if (!this.children.has(name)) {
            if (!create) throw missing();
            this.children.set(name, kind === 'file' ? new MemoryFile(name) : new MemoryDir(name));
        }
        const entry = this.children.get(name);
        if (entry.kind !== kind) throw Object.assign(new Error('Wrong kind'), { name: 'TypeMismatchError' });
        return entry;
    }
    async getFileHandle(name, { create = false } = {}) { return this.get(name, 'file', create); }
    async getDirectoryHandle(name, { create = false } = {}) { return this.get(name, 'directory', create); }
    async removeEntry(name) {
        const entry = this.children.get(name);
        if (!entry) throw missing();
        if (entry.kind === 'directory' && entry.children.size) throw new Error('Not empty');
        this.children.delete(name);
    }
}
async function addPlugin(root, key) {
    const dir = await root.getDirectoryHandle(key, { create: true });
    dir.children.set('full.blade.php', new MemoryFile('full.blade.php', '<div>Original</div>'));
    const fixtures = await dir.getDirectoryHandle('fixtures', { create: true });
    fixtures.children.set('sample.json', new MemoryFile('sample.json', '{"title":"Sample"}'));
    return dir;
}

test('repository workspace saves only plugin files and detects external edits', async () => {
    const repo = new MemoryDir('repo');
    repo.children.set('README.md', new MemoryFile('README.md', 'untouched'));
    const root = await repo.getDirectoryHandle('plugins', { create: true });
    const plugin = await addPlugin(root, 'calendar');
    const folder = await describeFolder(repo, 'repo-id');
    assert.equal(folder.root, root);
    const before = await readFolder(folder);
    const edited = { ...before, 'calendar/full.blade.php': bytes('<div>Edited</div>') };
    await commitFolder(folder, before, edited);
    assert.ok(sameFiles(await readFolder(folder), edited));
    assert.equal(text(repo.children.get('README.md').data), 'untouched');
    plugin.children.get('full.blade.php').data = bytes('external change');
    await assert.rejects(commitFolder(folder, edited, before), { status: 409 });
    assert.equal(text(plugin.children.get('full.blade.php').data), 'external change');
});

test('workspace operations create, duplicate, rename and delete without touching other directories', async () => {
    const root = new MemoryDir('plugins');
    await addPlugin(root, 'calendar');
    const folder = await describeFolder(root, 'workspace');
    const before = await readFolder(folder);
    const duplicate = { ...before };
    for (const [path, value] of Object.entries(before)) duplicate[path.replace('calendar/', 'copy/')] = value;
    await commitFolder(folder, before, duplicate);
    assert.ok(root.children.has('copy'));
    const renamed = Object.fromEntries(Object.entries(duplicate).map(([path, value]) => [path.replace(/^copy\//, 'renamed/'), value]));
    await commitFolder(folder, duplicate, renamed);
    assert.equal(root.children.has('copy'), false);
    assert.ok(root.children.has('renamed'));
    const unrelated = await root.getDirectoryHandle('unrelated', { create: true });
    unrelated.children.set('notes.txt', new MemoryFile('notes.txt', 'keep'));
    await assert.rejects(commitFolder(folder, renamed, { ...renamed, 'unrelated/full.blade.php': bytes('bad') }), { status: 409 });
    await commitFolder(folder, renamed, before);
    assert.equal(root.children.has('renamed'), false);
    assert.equal(text(unrelated.children.get('notes.txt').data), 'keep');
});

test('single-plugin folder saves files and adds fixtures but cannot create siblings', async () => {
    const root = new MemoryDir('parent');
    const plugin = await addPlugin(root, 'calendar');
    const folder = await describeFolder(plugin, 'single');
    assert.equal(folder.single, 'calendar');
    const before = await readFolder(folder);
    const after = { ...before, 'calendar/fixtures/second.json': bytes('{}') };
    await commitFolder(folder, before, after);
    assert.ok(sameFiles(await readFolder(folder), after));
    await assert.rejects(commitFolder(folder, after, { ...after, 'other/full.blade.php': bytes('no') }), /parent workspace/);
    assert.equal(root.children.has('other'), false);
});

test('empty workspace can create a plugin and hidden files are not deleted', async () => {
    const root = new MemoryDir('empty');
    const folder = await describeFolder(root, 'empty', true);
    const after = { 'test/full.blade.php': bytes('<div>New</div>'), 'test/fixtures/sample.json': bytes('{}') };
    await commitFolder(folder, await readFolder(folder), after);
    const plugin = root.children.get('test');
    plugin.children.set('.keep', new MemoryFile('.keep', 'keep'));
    await commitFolder(folder, after, {});
    assert.equal(text(plugin.children.get('.keep').data), 'keep');
    assert.deepEqual(Object.keys(await readFolder(folder)), []);
});
