import { cp, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dist = join(here, 'dist');
const wasm = require.resolve('@imagemagick/magick-wasm/magick.wasm');
const packageRoot = dirname(dirname(dirname(wasm)));
await mkdir(dist, { recursive: true });
await Promise.all([
    build({
        entryPoints: [join(here, 'eink-worker.mjs')],
        outfile: join(dist, 'eink-worker.js'),
        bundle: true, minify: true, format: 'esm', platform: 'browser',
        external: ['node:*'],
    }),
    cp(wasm, join(dist, 'magick.wasm')),
    cp(join(packageRoot, 'LICENSE'), join(dist, 'magick-LICENSE.txt')),
    cp(join(packageRoot, 'NOTICE'), join(dist, 'magick-NOTICE.txt')),
]);
