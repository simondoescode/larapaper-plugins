import { initializeImageMagick } from '@imagemagick/magick-wasm';
import { renderEinkPng } from './eink-magick.mjs';

// A worker handles only the locally captured PNG, never plugin code or URLs.
self.onmessage = async ({ data }) => {
    try {
        await initializeImageMagick(new URL(data.wasmUrl));
        const png = renderEinkPng(data.png, data.dither, data.depth);
        self.postMessage({ png }, [png.buffer]);
    } catch (error) {
        self.postMessage({ error: String(error?.message ?? error) });
    }
};
