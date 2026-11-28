import YAML from 'yaml';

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

// This function is serialized into an isolated worker, so it must not close over imports.
export function transformWorker() {
    self.onmessage = async ({ data }) => {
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
        self.fetch = async (request) => {
            const url = typeof request === 'string' ? request : String(request.url ?? request);
            if (!Object.prototype.hasOwnProperty.call(data.mocks, url)) {
                throw new Error('No mock HTTP response for ' + url + '. Live requests are disabled.');
            }
            const mock = data.mocks[url];
            if (!mock || typeof mock !== 'object' || Array.isArray(mock)) throw new Error('Mock must contain body and optional status.');
            const body = typeof mock.body === 'string' ? mock.body : JSON.stringify(mock.body ?? null);
            const status = mock.status ?? 200;
            return new Response([204, 205, 304].includes(status) ? null : body, { status });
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
export function executeTransform(code, input, mocks, { signal, timeout = 5000 } = {}) {
    if (!isRecord(mocks)) return Promise.reject(new Error('HTTP mocks must be a JSON object keyed by URL.'));
    if (signal?.aborted) return Promise.reject(new Error('Transform cancelled.'));
    return new Promise((resolve, reject) => {
        const frame = document.createElement('iframe');
        frame.hidden = true;
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.setAttribute('title', 'Isolated transform runner');
        const script = '(' + transformWorker.toString() + ')();';
        const bridge = `const source = ${JSON.stringify(script)};
            let worker;
            addEventListener('message', event => {
                if (event.source !== parent || worker) return;
                try {
                    const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
                    worker = new Worker(url);
                    URL.revokeObjectURL(url);
                    worker.onmessage = event => parent.postMessage({type:'result', payload:event.data}, '*');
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
            window.removeEventListener('message', receive);
            signal?.removeEventListener('abort', cancel);
            frame.remove();
        }
        function fail(message) { cleanup(); reject(new Error(message)); }
        function cancel() { fail('Transform cancelled.'); }
        function receive(event) {
            if (event.source !== frame.contentWindow) return;
            if (event.data?.type === 'ready') frame.contentWindow.postMessage({ code, input, mocks }, '*');
            if (event.data?.type === 'failure') fail(event.data.error);
            if (event.data?.type === 'result') { cleanup(); resolve(event.data.payload); }
        }
        window.addEventListener('message', receive);
        signal?.addEventListener('abort', cancel, { once: true });
        timer = setTimeout(() => fail('Transform timed out or the browser blocked the isolated worker.'), timeout);
        document.body.append(frame);
    });
}
