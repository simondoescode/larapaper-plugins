import YAML from 'yaml';
import { networkEntry } from './network-inspector.mjs';

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function readFields(source) {
    const settings = YAML.parse(source || '', { maxAliasCount: 30 });
    const fields = Array.isArray(settings) ? settings : settings?.custom_fields ?? [];
    if (!Array.isArray(fields)) throw new Error('custom_fields must be a YAML list.');
    const keys = new Set();
    return fields.filter(field => field?.keyname).map(field => {
        const key = String(field.keyname);
        if (keys.has(key) || ['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('Invalid or duplicate field: ' + key);
        keys.add(key);
        const type = String(field.field_type || 'string');
        const fallback = field.default ?? field.default_value ?? (type === 'boolean' ? false : '');
        return { key, name: String(field.name || key), type, help: String(field.help_text || ''), fallback };
    });
}

export function buildInput(raw, fields, values) {
    if (!isRecord(raw)) throw new Error('Transform input must be a JSON object.');
    const trmnl = isRecord(raw.trmnl) ? raw.trmnl : {};
    const settings = isRecord(trmnl.plugin_settings) ? trmnl.plugin_settings : {};
    const existing = isRecord(settings.custom_fields_values) ? settings.custom_fields_values : {};
    const configured = Object.fromEntries(fields.map(field => [
        field.key, own(values, field.key) ? values[field.key] : own(existing, field.key) ? existing[field.key] : field.fallback,
    ]));
    return { ...raw, trmnl: { ...trmnl, plugin_settings: { ...settings, custom_fields_values: { ...existing, ...configured } } } };
}

export function previewPayload(result, fixture) {
    if (!isRecord(result)) throw new Error('Transform must return a JSON object for Blade preview.');
    // Keep fixture clock/device metadata, unless the transform provides its own.
    return JSON.stringify({ ...(fixture?._preview ? { _preview: fixture._preview } : {}), ...result }, null, 2);
}

export async function liveHttp(request, { signal, fetcher = globalThis.fetch } = {}) {
    const url = new URL(request.url);
    const method = String(request.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD'].includes(method)) throw new Error('Live playground requests support GET and HEAD only.');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Live requests require an HTTP(S) URL without embedded credentials.');
    const headers = new Headers(request.headers);
    let response;
    try {
        response = await fetcher(url.href, { method, headers, credentials: 'omit', mode: 'cors',
            redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal });
    } catch {
        throw new Error('Network request failed. Check the API address, CORS, HTTPS, local network permissions and connectivity.');
    }
    const chunks = [];
    let length = 0;
    if (response.body) {
        const reader = response.body.getReader();
        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                length += value.byteLength;
                if (length > 2_000_000) throw new Error('HTTP response exceeds 2 MB.');
                chunks.push(value);
            }
        } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
        }
    }
    const body = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    return { status: response.status, statusText: response.statusText, headers: [...response.headers],
        body: method === 'HEAD' || [204, 205, 304].includes(response.status) ? null : body };
}

// This function is serialized into an isolated worker, so it must not close over imports.
export function transformWorker() {
    const pending = new Map();
    let sequence = 0;
    self.onmessage = async ({ data }) => {
        if (data.type === 'http-response') {
            const task = pending.get(data.id);
            if (task) {
                pending.delete(data.id);
                if (data.error) task.reject(new Error(data.error));
                else {
                    const { body, ...init } = data.response;
                    try { task.resolve(new Response(body, init)); } catch (error) { task.reject(error); }
                }
            }
            return;
        }
        const logs = [];
        const format = value => {
            try { return typeof value === 'string' ? value : JSON.stringify(value) ?? String(value); }
            catch { return String(value); }
        };
        for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
            console[level] = (...args) => {
                if (logs.length < 100) logs.push({ level, text: args.map(format).join(' ').slice(0, 4000) });
            };
        }
        self.fetch = async (request, options) => {
            if (data.live) {
                const source = new Request(request, options);
                const id = ++sequence;
                return new Promise((resolve, reject) => {
                    pending.set(id, { resolve, reject });
                    self.postMessage({ type: 'http-request', id, request: {
                        url: source.url, method: source.method, headers: [...source.headers],
                    } });
                });
            }
            const url = typeof request === 'string' ? request : String(request.url ?? request);
            const started = performance.now();
            const traceRequest = {url, method:options?.method || request?.method || 'GET',
                headers:data.inspect ? [...new Headers(options?.headers || request?.headers)] : []};
            function trace(response, error) {
                if (data.inspect) self.postMessage({type:'mock-http', id:++sequence, request:traceRequest, response, error, duration:performance.now()-started});
            }
            if (!Object.prototype.hasOwnProperty.call(data.mocks, url)) {
                trace(null, true);
                throw new Error('No mock HTTP response for ' + url + '. Live requests are disabled.');
            }
            const mock = data.mocks[url];
            if (!mock || typeof mock !== 'object' || Array.isArray(mock)) throw new Error('Mock must contain body and optional status.');
            const body = typeof mock.body === 'string' ? mock.body : JSON.stringify(mock.body ?? null);
            const status = mock.status ?? 200;
            const response = new Response([204, 205, 304].includes(status) ? null : body, { status, headers:mock.headers });
            trace({status, headers:[...response.headers], body:[204,205,304].includes(status)?null:body});
            return response;
        };
        try {
            const evaluate = new Function(data.code + '\n;return typeof run === "function" ? run : null;');
            const run = evaluate();
            if (!run) throw new Error('Define a function run(input) in transform.js.');
            const result = await run(data.input);
            const json = JSON.stringify(result);
            if (json === undefined) throw new Error('Transform returned no JSON data.');
            if (json.length > 2_000_000) throw new Error('Transform result exceeds 2 MB.');
            self.postMessage({ result: JSON.parse(json), logs });
        } catch (error) {
            self.postMessage({ error: String(error?.message ?? error), logs });
        }
    };
}

// The opaque-origin frame cannot access workspace storage. Its inherited CSP blocks
// networking in the blob worker; the worker also makes runaway code interruptible.
export function executeTransform(code, input, mocks, { signal, timeout = 5000, live = false, onNetwork } = {}) {
    if (!isRecord(mocks)) return Promise.reject(new Error('HTTP mocks must be a JSON object keyed by URL.'));
    if (signal?.aborted) return Promise.reject(new Error('Transform cancelled.'));
    return new Promise((resolve, reject) => {
        const network = new AbortController();
        let requestCount = 0;
        const frame = document.createElement('iframe');
        frame.hidden = true;
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.setAttribute('title', 'Isolated transform runner');
        const script = '(' + transformWorker.toString() + ')();';
        const bridge = `const source = ${JSON.stringify(script)};
            let worker;
            addEventListener('message', event => {
                if (event.source !== parent) return;
                if (worker) {
                    if (event.data?.type === 'http-response') worker.postMessage(event.data);
                    return;
                }
                try {
                    const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
                    worker = new Worker(url);
                    URL.revokeObjectURL(url);
                    worker.onmessage = event => {
                        if (['http-request','mock-http'].includes(event.data?.type)) parent.postMessage(event.data, '*');
                        else parent.postMessage({type:'result', payload:event.data}, '*');
                    };
                    worker.onerror = event => parent.postMessage({type:'failure', error:event.message || 'Worker failed'}, '*');
                    worker.postMessage(event.data);
                } catch (error) { parent.postMessage({type:'failure', error:error.message}, '*'); }
            });
            parent.postMessage({type:'ready'}, '*');`;
        const csp = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
        frame.srcdoc = '<meta http-equiv="Content-Security-Policy" content="' + csp + '"><script>' + bridge.replace(/<\/script/gi, '<\\/script') + '</script>';
        let timer;
        function cleanup() {
            clearTimeout(timer);
            network.abort();
            window.removeEventListener('message', receive);
            signal?.removeEventListener('abort', cancel);
            frame.remove();
        }
        function fail(message) { cleanup(); reject(new Error(message)); }
        function cancel() { fail('Transform cancelled.'); }
        function receive(event) {
            if (event.source !== frame.contentWindow) return;
            if (event.data?.type === 'ready') frame.contentWindow.postMessage({ code, input, mocks, live: live === true, inspect: Boolean(onNetwork) }, '*');
            if (event.data?.type === 'mock-http' && live !== true && onNetwork && ++requestCount <= 50) {
                const {id, request, response, error, duration} = event.data;
                try { onNetwork(networkEntry(request,{id,mode:'mock',response,error,duration})); } catch {}
            }
            if (event.data?.type === 'http-request' && live === true) {
                const { id, request } = event.data;
                const started = performance.now();
                const reply = payload => {
                    if (!network.signal.aborted) {
                        if (onNetwork && requestCount <= 50) {
                            try { onNetwork(networkEntry(request,{id,mode:'live',...payload,duration:performance.now()-started})); } catch {}
                        }
                        frame.contentWindow?.postMessage({ type: 'http-response', id, ...payload }, '*');
                    }
                };
                if (++requestCount > 20) reply({ error: 'Live HTTP request limit (20 per run) exceeded.' });
                else liveHttp(request, { signal: network.signal }).then(
                    response => reply({ response }), error => reply({ error: error.message }),
                );
            }
            if (event.data?.type === 'failure') fail(event.data.error);
            if (event.data?.type === 'result') { cleanup(); resolve(event.data.payload); }
        }
        window.addEventListener('message', receive);
        signal?.addEventListener('abort', cancel, { once: true });
        timer = setTimeout(() => fail('Transform timed out or the browser blocked the isolated worker.'), timeout);
        document.body.append(frame);
    });
}
