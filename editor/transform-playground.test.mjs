import test from 'node:test';
import assert from 'node:assert/strict';
import { readFields, buildInput, previewPayload, transformWorker, parseLiveOrigins, liveHttp } from './transform-playground.mjs';

test('accepts a custom fields list and full recipe settings', () => {
    const yaml = '- keyname: token\n  name: API token\n  field_type: password\n  help_text: Test only\n';
    assert.deepEqual(readFields(yaml), readFields('name: Demo\ncustom_fields:\n' + yaml.split('\n').filter(Boolean).map(line => '  ' + line).join('\n')));
    assert.equal(readFields(yaml)[0].type, 'password');
    assert.throws(() => readFields('custom_fields: invalid'), /list/);
    assert.throws(() => readFields('- keyname: x\n- keyname: x'), /duplicate/);
    assert.throws(() => readFields('- keyname: __proto__'), /Invalid/);
});

test('merges values without losing existing raw data or TRMNL metadata', () => {
    const raw = { data: [1, 2], trmnl: { device: { id: 'demo' }, plugin_settings: { custom_fields_values: { a: 'raw', extra: 1 } } } };
    const fields = readFields('- keyname: a\n- keyname: b\n  default: hello\n- keyname: c\n  field_type: boolean');
    const input = buildInput(raw, fields, { a: '', c: false });
    assert.deepEqual(input.trmnl.plugin_settings.custom_fields_values, { a: '', b: 'hello', c: false, extra: 1 });
    assert.deepEqual(input.data, raw.data);
    assert.equal(input.trmnl.device.id, 'demo');
    assert.equal(raw.trmnl.plugin_settings.custom_fields_values.a, 'raw');
    assert.throws(() => buildInput([], fields, {}), /object/);
});

test('preview preserves fixture metadata and rejects non-object results', () => {
    assert.deepEqual(JSON.parse(previewPayload({ value: 1 }, { _preview: { clock: 'now' }, old: true })), { _preview: { clock: 'now' }, value: 1 });
    assert.deepEqual(JSON.parse(previewPayload({ _preview: { clock: 'new' } }, { _preview: { clock: 'old' } })), { _preview: { clock: 'new' } });
    assert.throws(() => previewPayload([]), /object/);
});

test('worker executes async transforms with mocked HTTP and captures console and errors', async () => {
    const previous = { self: globalThis.self, fetch: globalThis.fetch, console: Object.fromEntries(['log','info','warn','error','debug'].map(level => [level, console[level]])) };
    let outcome;
    globalThis.self = globalThis;
    const post = globalThis.postMessage;
    const handler = globalThis.onmessage;
    globalThis.postMessage = value => { outcome = value; };
    try {
        transformWorker();
        await globalThis.onmessage({ data: {
            code: 'async function run(input) { const response = await fetch("https://test.invalid"); console.log("status", response.status); return { data: await response.json(), input }; }',
            input: { sample: true }, mocks: { 'https://test.invalid': { status: 200, body: [1, 2] } },
        } });
        assert.deepEqual(outcome.result, { data: [1, 2], input: { sample: true } });
        assert.deepEqual(outcome.logs, [{ level: 'log', text: 'status 200' }]);
        await globalThis.onmessage({ data: { code: 'async function run() { return fetch("https://test.invalid"); }', input: {}, mocks: {} } });
        assert.match(outcome.error, /Live requests are disabled/);
    } finally {
        globalThis.self = previous.self;
        globalThis.fetch = previous.fetch;
        globalThis.postMessage = post;
        globalThis.onmessage = handler;
        Object.assign(console, previous.console);
    }
});

test('live mode requires exact HTTP origins', () => {
    assert.deepEqual(parseLiveOrigins('https://example.test, http://homeassistant.local:8123'), ['https://example.test', 'http://homeassistant.local:8123']);
    for (const value of ['', '*', 'https://example.test/api', 'https://user:pass@example.test', 'file:///tmp']) assert.throws(() => parseLiveOrigins(value));
});

test('live HTTP forwards allowed read-only requests without cookies or redirects', async () => {
    let calls = 0;
    const fetcher = async (url, init) => {
        calls++;
        assert.equal(url, 'https://example.test/api/states');
        assert.equal(init.method, 'GET');
        assert.equal(init.headers.get('authorization'), 'Bearer test');
        assert.equal(init.credentials, 'omit');
        assert.equal(init.redirect, 'error');
        assert.equal(init.cache, 'no-store');
        return new Response('{"ok":true}', {status: 200, headers: {'content-type':'application/json'}});
    };
    const request = {url:'https://example.test/api/states', headers:[['Authorization','Bearer test']]};
    const origins = ['https://example.test'];
    const outcome = await liveHttp(request, origins, {fetcher});
    assert.equal(outcome.status, 200);
    assert.deepEqual(JSON.parse(new TextDecoder().decode(outcome.body)), {ok:true});
    await assert.rejects(liveHttp({...request, method:'POST'}, origins, {fetcher}), /GET and HEAD/);
    await assert.rejects(liveHttp({...request, url:'https://other.test'}, origins, {fetcher}), /not allowed/);
    assert.equal(calls, 1);
    await assert.rejects(liveHttp(request, origins, {fetcher:async () => {throw new Error('blocked');}}), /CORS/);
    await assert.rejects(liveHttp(request, origins, {fetcher:async () => new Response('a'.repeat(2_000_001))}), /2 MB/);
});
