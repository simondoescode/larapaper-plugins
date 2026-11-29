import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { ImageMagick, initializeImageMagick, MagickFormat } from '@imagemagick/magick-wasm';
import { renderEinkPng } from './eink-magick.mjs';

const require = createRequire(import.meta.url);
await initializeImageMagick(await readFile(require.resolve('@imagemagick/magick-wasm/magick.wasm')));

test('ImageMagick WASM produces a native-size four-shade 2-bit PNG', () => {
    for (const [w, h] of [[800,480], [385,460], [780,225], [385,225]]) {
        const header = Buffer.from('P6\n' + w + ' ' + h + '\n255\n');
        const pixels = Buffer.alloc(w * h * 3);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 3;
            pixels.fill(Math.round(x * 255 / (w - 1)), i, i + 3);
        }
        const source = ImageMagick.read(Buffer.concat([header, pixels]), MagickFormat.Ppm,
            image => image.write(MagickFormat.Png, bytes => new Uint8Array(bytes)));
        for (const dither of [false, true]) {
        const result = renderEinkPng(source, dither);
        const ihdr = new DataView(result.buffer, result.byteOffset, result.byteLength);
        assert.equal(ihdr.getUint32(16), w);
        assert.equal(ihdr.getUint32(20), h);
        assert.equal(result[24], 2);
        assert.equal(result[25], 0); // PNG grayscale, not indexed
        ImageMagick.read(result, MagickFormat.Png, image => {
            image.getPixels(p => {
                const shades = new Set();
                for (let x = 0; x < w; x++) {
                    const value = p.getPixel(x, 0)[0];
                    assert.ok([0, 85, 170, 255].includes(value), 'Unexpected shade: ' + value);
                    shades.add(value);
                }
                assert.equal(shades.size, 4);
            });
        });
        }
    }
});

test('dithering is opt-in and flat backgrounds stay uniform without it', () => {
    const header = Buffer.from('P6\n64 64\n255\n');
    const pixels = Buffer.alloc(64 * 64 * 3, 120);
    const source = ImageMagick.read(Buffer.concat([header, pixels]), MagickFormat.Ppm,
        image => image.write(MagickFormat.Png, bytes => new Uint8Array(bytes)));
    const shades = png => ImageMagick.read(png, MagickFormat.Png, image => image.histogram().size);
    assert.equal(shades(renderEinkPng(source)), 1);
    assert.ok(shades(renderEinkPng(source, true)) > 1);
});
