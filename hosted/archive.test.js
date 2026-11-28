import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { firstFixture, mergeImport, readImport } from './archives.js';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));

function exportPlugin(plugins, key, state) {
    return execFileSync('php', ['-r', `
        require 'renderer/plugins.php';
        require 'renderer/plugin-archive.php';
        $plugins = previewPlugins($argv[1]);
        exportPreviewPlugin($argv[1] . '/' . $argv[2], $plugins[$argv[2]], $argv[3]);
    `, plugins, key, state], { cwd: root });
}

function assertRoundTrip(zip, directory, key) {
    const archive = unzipSync(zip);
    const names = readdirSync(join(directory, 'fixtures')).filter(name => name.endsWith('.json')).sort();
    assert.deepEqual(Object.keys(archive).filter(path => path.startsWith('fixtures/')).sort(),
        names.map(name => 'fixtures/' + name));
    const imported = readImport(zip, key + '.zip');
    assert.equal(imported.length, 1);
    assert.ok(firstFixture(imported[0].files));
    const { combined, sample } = mergeImport({}, imported);
    assert.ok(sample.startsWith(key + '/'));
    for (const name of names) {
        const original = readFileSync(join(directory, 'fixtures', name));
        assert.deepEqual(Buffer.from(combined[key + '/fixtures/' + name]), original);
    }
    assert.ok(archive['settings.yml']);
    assert.ok(archive['full.blade.php']);
    return archive;
}

for (const key of ['family-calendar', 'google-photos', 'home-assistant']) {
    test('all saved states survive export and workspace import: ' + key, () => {
        const plugins = join(root, 'plugins');
        const directory = join(plugins, key);
        const state = readdirSync(join(directory, 'fixtures'))[0].replace(/\.json$/, '');
        assertRoundTrip(exportPlugin(plugins, key, state), directory, key);
    });
}

test('static export keeps selected payload and preview-only metadata separate', () => {
    const plugins = realpathSync(mkdtempSync(join(tmpdir(), 'larapaper-fixtures-')));
    try {
        const key = 'static-example';
        const directory = join(plugins, key);
        mkdirSync(join(directory, 'fixtures'), { recursive: true });
        writeFileSync(join(directory, 'full.blade.php'), '<div>Example</div>');
        writeFileSync(join(directory, 'settings.yml'), 'strategy: static\n');
        writeFileSync(join(directory, 'fixtures', 'first.json'), '{"title":"First"}\n');
        writeFileSync(join(directory, 'fixtures', 'second.json'), '{"title":"Second","_preview":{"trmnl":{"now":"2026-11-28"}}}\n');
        const archive = assertRoundTrip(exportPlugin(plugins, key, 'second'), directory, key);
        const staticData = execFileSync('php', ['-r', `
            require 'vendor/autoload.php';
            $settings = Symfony\\Component\\Yaml\\Yaml::parse(stream_get_contents(STDIN));
            echo $settings['static_data'];
        `], { cwd: root, input: Buffer.from(archive['settings.yml']) });
        assert.deepEqual(JSON.parse(staticData.toString()), { title: 'Second' });
    } finally {
        rmSync(plugins, { recursive: true, force: true });
    }
});
