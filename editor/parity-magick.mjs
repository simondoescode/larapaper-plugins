import {initializeImageMagick} from '@imagemagick/magick-wasm';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export async function initializeParityMagick(){await initializeImageMagick(await readFile(require.resolve('@imagemagick/magick-wasm/magick.wasm')));}
