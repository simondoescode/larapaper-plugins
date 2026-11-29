const secret = /authorization|cookie|token|secret|password|api[-_]?key|credential|session|signature/i;
const safeHeaders = new Set(['accept','content-type','content-length','cache-control','date','expires','last-modified','etag']);

export function safeUrl(value) {
    try {
        const url = new URL(value);
        url.username = ''; url.password = ''; url.hash = '';
        for (const key of [...new Set(url.searchParams.keys())]) url.searchParams.set(key,'[hidden]');
        return url.href;
    } catch { return '[invalid or relative URL]'; }
}

export function maskHeaders(headers) {
    try { return [...new Headers(headers)].map(([key,value]) => [key, safeHeaders.has(key) && !secret.test(key) ? value : '[hidden]']); }
    catch { return []; }
}

export function bodyPreview(body) {
    if (body == null) return '';
    const text = typeof body === 'string' ? body : new TextDecoder().decode(body);
    try {
        const value = JSON.parse(text);
        return JSON.stringify(value,(key,item)=>secret.test(key)?'[hidden]':item,2).slice(0,16000);
    } catch { return text.slice(0,16000); }
}

export function networkEntry(request, { id, mode, response, error, duration } = {}) {
    return {
        id, mode, method:String(request?.method || 'GET').slice(0,20), url:safeUrl(request?.url),
        requestHeaders:maskHeaders(request?.headers), responseHeaders:maskHeaders(response?.headers),
        status:response?.status ?? null, duration:Math.max(0,Math.round(duration || 0)),
        error:error ? 'Request failed. See the transform error for details.' : null,
        body:bodyPreview(response?.body),
    };
}
