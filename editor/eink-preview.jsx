import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, LinearProgress, Stack } from '@mui/material';
import { Download } from 'lucide-react';
import { toCanvas } from 'html-to-image';
import { ditherRgba } from './eink.mjs';

// Only the capture frame needs DOM access. Never grant it script execution.
function captureDocument(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, iframe, frame, object, embed, base, meta[http-equiv]').forEach(node => node.remove());
    return '<!doctype html>' + doc.documentElement.outerHTML;
}

function processPixels(pixels, width, height, signal) {
    if (typeof Worker === 'undefined') return Promise.resolve(ditherRgba(pixels, width, height));
    return new Promise((resolve, reject) => {
        let worker, url, timer;
        const finish = (error, result) => {
            clearTimeout(timer);
            worker?.terminate();
            if (url) URL.revokeObjectURL(url);
            signal.removeEventListener('abort', abort);
            if (error) reject(error); else resolve(result);
        };
        const abort = () => finish(new DOMException('Aborted', 'AbortError'));
        if (signal.aborted) return abort();
        signal.addEventListener('abort', abort, { once: true });
        try {
            const source = 'const dither = (' + ditherRgba.toString() + ');self.onmessage=({data})=>{const out=dither(data.pixels,data.width,data.height);self.postMessage(out,[out.buffer]);}';
            url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
            worker = new Worker(url);
            worker.onmessage = event => finish(null, event.data);
            worker.onerror = () => finish(null, ditherRgba(pixels, width, height));
            timer = setTimeout(() => finish(null, ditherRgba(pixels, width, height)), 5000);
            // Keep a copy on the main thread for browsers that block blob workers.
            worker.postMessage({ pixels, width, height });
        } catch {
            finish(null, ditherRgba(pixels, width, height));
        }
    });
}

export function EinkPreview({ html, title, width, height, scale, compare }) {
    const frame = useRef(null);
    const active = useRef(null);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const srcDoc = useMemo(() => captureDocument(html), [html]);
    useEffect(() => () => active.current?.abort(), []);

    async function capture() {
        active.current?.abort();
        const controller = new AbortController();
        active.current = controller;
        const { signal } = controller;
        setResult(null);
        setError('');
        let timer;
        try {
            const doc = frame.current?.contentDocument;
            if (!doc?.body) throw new Error('Cannot access the capture frame.');
            const work = async () => {
                await doc.fonts?.ready;
                await Promise.all([...doc.images].map(async image => {
                    image.loading = 'eager';
                    await image.decode();
                    const src = new URL(image.currentSrc || image.src, doc.baseURI);
                    if (/^https?:$/.test(src.protocol) && src.origin !== location.origin) {
                        const response = await fetch(src.href, { mode: 'cors', credentials: 'omit', signal });
                        if (!response.ok) throw new Error('Image could not be fetched.');
                    }
                }));
                if (signal.aborted) return;
                const canvas = await toCanvas(doc.body, {
                    width, height, canvasWidth: width, canvasHeight: height,
                    pixelRatio: 1, skipAutoScale: true, backgroundColor: '#fff',
                    includeQueryParams: true,
                });
                if (signal.aborted) return;
                const context = canvas.getContext('2d', { willReadFrequently: true });
                const image = context.getImageData(0, 0, width, height);
                image.data.set(await processPixels(image.data, width, height, signal));
                if (signal.aborted) return;
                context.putImageData(image, 0, 0);
                return canvas.toDataURL('image/png');
            };
            const png = await Promise.race([work(), new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('Image capture timed out.')), 15000);
            })]);
            if (!signal.aborted && png) setResult(png);
        } catch {
            if (!signal.aborted) {
                setError('2-bit capture unavailable. Check image CORS permissions or unsupported CSS; showing HTML instead.');
                controller.abort();
            }
        } finally {
            clearTimeout(timer);
        }
    }

    const style = { transform: 'scale(' + scale + ')' };
    return <>
        <iframe ref={frame} title={title} srcDoc={srcDoc} width={width} height={height}
            sandbox="allow-same-origin" referrerPolicy="no-referrer" tabIndex={-1}
            onLoad={capture} style={{ ...style, pointerEvents: 'none', visibility: result ? 'hidden' : 'visible' }} />
        {result && <img className="eink-image" src={result} alt={title + ' · four-shade preview'}
            width={width} height={height} style={style} />}
        {!result && !error && <LinearProgress aria-label="Processing 2-bit preview" sx={{ position: 'absolute', inset: '0 0 auto', zIndex: 1 }} />}
        {error && <Alert severity="warning" sx={{ position: 'absolute', inset: 'auto 0 0', zIndex: 1, fontSize: '0.75rem' }}>{error}</Alert>}
        {result && !compare && <Stack sx={{ position: 'absolute', inset: 'auto 4px 4px auto', zIndex: 1 }}>
            <Button component="a" href={result} download={'trmnl-' + width + 'x' + height + '.png'}
                size="small" variant="contained" startIcon={<Download size={16} aria-hidden="true" />} sx={{ opacity: 0.9 }}>PNG</Button>
        </Stack>}
    </>;
}
