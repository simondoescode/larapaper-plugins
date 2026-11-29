import { initializeImageMagick } from '@imagemagick/magick-wasm';
import { renderEinkPng } from './eink-magick.mjs';

// A worker handles only the locally captured PNG, never plugin code or URLs.
let initialization;
self.onmessage = async ({ data }) => {
    try {
        initialization ??= initializeImageMagick(new URL(data.wasmUrl));
        await initialization;
        const png = renderEinkPng(data.png, data.dither, data.depth);
        self.postMessage({ id:data.id, png }, [png.buffer]);
    } catch (error) {
        self.postMessage({ id:data.id, error: String(error?.message ?? error) });
    }
};
