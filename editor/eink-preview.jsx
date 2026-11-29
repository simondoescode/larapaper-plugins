import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { Download } from 'lucide-react';
import { toCanvas } from 'html-to-image';
import { inspectOverflow } from './display-profiles.mjs';
import { ditherRgba, grayscaleRgba } from './eink.mjs';

// Only the capture frame needs DOM access. Never grant it script execution.
function captureDocument(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, iframe, frame, object, embed, base, meta[http-equiv]').forEach(node => node.remove());
    return '<!doctype html>' + doc.documentElement.outerHTML;
}

function processPixels(pixels, width, height, signal, dither, depth) {
    if (typeof Worker === 'undefined') return Promise.resolve(ditherRgba(pixels, width, height, dither, depth));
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
            const source = 'const dither = (' + ditherRgba.toString() + ');self.onmessage=({data})=>{const out=dither(data.pixels,data.width,data.height,data.dither,data.depth);self.postMessage(out,[out.buffer]);}';
            url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
            worker = new Worker(url);
            worker.onmessage = event => finish(null, event.data);
            worker.onerror = () => finish(null, ditherRgba(pixels, width, height, dither, depth));
            timer = setTimeout(() => finish(null, ditherRgba(pixels, width, height, dither, depth)), 5000);
            // Keep a copy on the main thread for browsers that block blob workers.
            worker.postMessage({ pixels, width, height, dither, depth });
        } catch {
            finish(null, ditherRgba(pixels, width, height, dither, depth));
        }
    });
}

function editorAsset(name) {
    const url = new URL(location.href);
    if (globalThis.larapaperHosted) return new URL(name, url).href;
    url.search = '';
    url.hash = '';
    url.searchParams.set('asset', name);
    return url.href;
}

function magickWorker(png, signal, dither, depth) {
    return new Promise((resolve, reject) => {
        let worker, timer, settled = false;
        const finish = (error, result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            worker?.terminate();
            signal.removeEventListener('abort', abort);
            if (error) reject(error); else resolve(result);
        };
        const abort = () => finish(new DOMException('Aborted', 'AbortError'));
        if (signal.aborted) return abort();
        signal.addEventListener('abort', abort, { once: true });
        try {
            worker = new Worker(editorAsset('eink-worker.js'), { type: 'module' });
            worker.onmessage = ({ data }) => data.png ? finish(null, data.png) : finish(new Error(data.error));
            worker.onerror = () => finish(new Error('ImageMagick worker unavailable.'));
            timer = setTimeout(() => finish(new Error('ImageMagick timed out.')), 10000);
            worker.postMessage({ png, dither, depth, wasmUrl: editorAsset('magick.wasm') }, [png.buffer]);
        } catch (error) { finish(error); }
    });
}

async function magickCapture(canvas, signal, dither, depth) {
    const blob = await new Promise((resolve, reject) => canvas.toBlob(
        value => value ? resolve(value) : reject(new Error('Could not encode capture.')), 'image/png'));
    const bytes = await magickWorker(new Uint8Array(await blob.arrayBuffer()), signal, dither, depth);
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([bytes], { type: 'image/png' }));
    });
}

export function EinkPreview({ html, title, width, height, scale, compare, mode='eink', depth=2, highlight=false, onCapture, onInspection }) {
    const frame = useRef(null);
    const active = useRef(null);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [fallback, setFallback] = useState(false);
    const [overflow,setOverflow]=useState(null);
    const srcDoc = useMemo(() => captureDocument(html), [html]);
    useEffect(() => () => active.current?.abort(), []);

    async function capture() {
        active.current?.abort();
        const controller = new AbortController();
        active.current = controller;
        const { signal } = controller;
        setResult(null);
        setError('');
        setFallback(false);
        setOverflow(null);
        let timer;
        try {
            const doc = frame.current?.contentDocument;
            if (!doc?.body) throw new Error('Cannot access the capture frame.');
            const work = async () => {
                await doc.fonts?.ready;
                if(mode==='html') {
                    await Promise.allSettled([...doc.images].map(image=>image.decode()));
                    if(!signal.aborted && highlight){const found=inspectOverflow(doc,width,height);setOverflow(found);onInspection?.(found);}
                    return null;
                }
                // Match Docker: only explicit image markers enable dithering for the slot.
                const dither = Boolean(doc.querySelector('img.image-dither, img.image--dither'));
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
                if(highlight){const found=inspectOverflow(doc,width,height);setOverflow(found);onInspection?.(found);}
                const canvas = await toCanvas(doc.body, {
                    width, height, canvasWidth: width, canvasHeight: height,
                    pixelRatio: 1, skipAutoScale: true, backgroundColor: '#fff',
                    includeQueryParams: true,
                });
                if (signal.aborted) return;
                let raw, gray;
                if(mode==='comparison'||mode==='gray') {
                    raw=canvas.toDataURL('image/png');
                    const grayCanvas=document.createElement('canvas');grayCanvas.width=width;grayCanvas.height=height;
                    const ctx=grayCanvas.getContext('2d');ctx.drawImage(canvas,0,0);
                    const image=ctx.getImageData(0,0,width,height);grayscaleRgba(image.data);ctx.putImageData(image,0,0);
                    gray=grayCanvas.toDataURL('image/png');
                    if(mode==='gray') return {png:gray,raw,gray};
                }
                try {
                    const png=await magickCapture(canvas, signal, dither, depth);
                    return {png,raw,gray,fallback:false,dither};
                } catch {
                    if (signal.aborted) return;
                    setFallback(true);
                }
                const context = canvas.getContext('2d', { willReadFrequently: true });
                const image = context.getImageData(0, 0, width, height);
                image.data.set(await processPixels(image.data, width, height, signal, dither, depth));
                if (signal.aborted) return;
                context.putImageData(image, 0, 0);
                return {png:canvas.toDataURL('image/png'),raw,gray,fallback:true,dither};
            };
            const png = await Promise.race([work(), new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('Image capture timed out.')), 25000);
            })]);
            if (!signal.aborted && png) {setResult(png.png);onCapture?.(png);}
        } catch {
            if (!signal.aborted) {
                setError(mode==='html'?'Overflow inspection unavailable.':'Image capture unavailable. Check image CORS permissions or unsupported CSS; showing HTML instead.');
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
        {result && <img className="eink-image" src={result} alt={title + (mode==='gray'?' · grayscale preview':' · '+(1<<depth)+'-shade preview')}
            width={width} height={height} style={style} />}
        {mode!=='html' && !result && !error && <LinearProgress aria-label="Processing image preview" sx={{ position: 'absolute', inset: '0 0 auto', zIndex: 1 }} />}
        {result && fallback && <Alert severity="warning" sx={{ position: 'absolute', inset: 'auto 0 36px', zIndex: 1, fontSize: '0.75rem' }}>ImageMagick unavailable; using the approximate browser fallback.</Alert>}
        {error && <Alert severity="warning" sx={{ position: 'absolute', inset: 'auto 0 0', zIndex: 1, fontSize: '0.75rem' }}>{error}</Alert>}
        {highlight && overflow?.items.map((rect,i)=><Box key={i} title={rect.label+' · '+rect.edges.join(', ')} sx={{position:'absolute',zIndex:1,pointerEvents:'none',border:'2px solid #d32f2f',boxSizing:'border-box',left:(rect.left===width?Math.max(0,width-3):rect.left)/width*100+'%',top:(rect.top===height?Math.max(0,height-3):rect.top)/height*100+'%',width:Math.max(3,rect.right-rect.left)/width*100+'%',height:Math.max(3,rect.bottom-rect.top)/height*100+'%'}}/>)}
        {result && !compare && <Stack sx={{ position: 'absolute', inset: 'auto 4px 4px auto', zIndex: 1 }}>
            <Button component="a" href={result} download={(mode==='gray'?'grayscale-':'eink-'+depth+'bit-') + width + 'x' + height + '.png'}
                size="small" variant="contained" startIcon={<Download size={16} aria-hidden="true" />} sx={{ opacity: 0.9 }}>PNG</Button>
        </Stack>}
    </>;
}
