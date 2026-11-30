import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../editor/node_modules/esbuild/lib/main.js';
import { zipSync } from 'fflate';
import {bundleFramework} from './framework-assets.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const output = join(here, 'dist');
const require = createRequire(import.meta.url);

async function filesIn(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
        const path = join(directory, entry.name);
        if (entry.isDirectory()) files.push(...await filesIn(path));
        else if (entry.isFile()) files.push(path);
    }
    return files.sort();
}

async function archive(paths, name) {
    const entries = [];
    for (const path of paths) {
        entries.push([relative(root, path).replaceAll('\\', '/'), await readFile(path)]);
    }
    await writeFile(join(output, name), zipSync(Object.fromEntries(entries)));
}

await rm(output, { recursive: true, force: true });
await mkdir(join(output, 'runtime'), { recursive: true });
const runtime = dirname(require.resolve('@php-wasm/web-8-4/package.json'));
// The Asyncify build also runs in browsers that do not support JSPI.
await Promise.all([
    cp(join(runtime, 'asyncify'), join(output, 'runtime'), {
        recursive: true, filter: path => !path.endsWith(join('asyncify', 'extensions')),
    }),
    cp(join(runtime, 'LICENSE'), join(output, 'runtime', 'LICENSE')),
    ...['app.js', 'app.css', 'eink-worker.js', 'magick.wasm', 'magick-LICENSE.txt', 'magick-NOTICE.txt'].map(name => cp(join(root, 'editor', 'dist', name), join(output, name))),
    cp(join(root, 'preview', 'assets'), join(output, 'assets'), { recursive: true }),
    ...['index.html', 'manifest.webmanifest', 'icon.svg'].map(name => cp(join(here, name), join(output, name))),
]);
await Promise.all([
    archive([join(root, 'preview', 'index.php'), join(here, 'import.php'),
        ...await filesIn(join(root, 'renderer')).then(paths => paths.filter(path => path.endsWith('.php'))),
        ...await filesIn(join(root, 'vendor')).then(paths => paths.filter(path => !path.includes(join('vendor', 'bin')))),
    ], 'php.zip'),
    archive(await filesIn(join(root, 'plugins')), 'starters.zip'),
    ...['entry', 'worker'].map(name => build({
        entryPoints: [join(here, name + '.js')],
        outfile: join(output, name + '.js'),
        bundle: true,
        format: 'esm',
        minify: true,
        external: ['./runtime/*', './app.js', 'worker_threads'],
    })),
]);
// Keep example recipe downloads available to existing workspaces without overwriting files.
await mkdir(join(output,'examples'),{recursive:true});
for(const key of ['example-daily-brief','example-energy-dashboard']) {
    const directory=join(root,'plugins',key);
    const entries=await Promise.all((await filesIn(directory)).map(async path=>[relative(directory,path).replaceAll('\\','/'),await readFile(path)]));
    await writeFile(join(output,'examples',key+'.zip'),zipSync(Object.fromEntries(entries)));
}
await bundleFramework(output);
const assets = await filesIn(output);
const hash = createHash('sha256');
for (const path of assets) hash.update(await readFile(path));
const serviceWorker = await readFile(join(here, 'sw.js'), 'utf8');
await writeFile(join(output, 'sw.js'), serviceWorker
    .replace('BUILD_ID', hash.digest('hex').slice(0, 16))
    .replace('BUILD_ASSETS', JSON.stringify(assets.map(path => relative(output, path).replaceAll('\\', '/')))));
await writeFile(join(output, '.nojekyll'), '');
