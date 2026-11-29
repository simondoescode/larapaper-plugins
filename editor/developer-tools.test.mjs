import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSources, isZip } from './plugin-validation.mjs';
import { networkEntry, safeUrl } from './network-inspector.mjs';
import { completionData, suggestions, formatStructured } from './smart-editor.mjs';

test('validation detects malformed sources and duplicate field keys without executing code', () => {
    const issues = validateSources({fixture:'{',settings:'- keyname: same\n  name: A\n- keyname: same\n  name: B',transform:'function run( {',layouts:[]});
    assert.ok(issues.some(issue=>issue.label==='Sample JSON' && issue.severity==='error'));
    assert.ok(issues.some(issue=>issue.message.includes('Duplicate')));
    assert.ok(issues.some(issue=>issue.label==='Transform' && issue.severity==='error'));
    assert.ok(issues.some(issue=>issue.label==='Templates' && issue.severity==='error'));
    const valid = validateSources({fixture:'{}',settings:'custom_fields: []',transform:'throw new Error("must not execute"); function run(input) {}',layouts:[{key:'full'}]});
    assert.equal(valid.filter(issue=>issue.severity==='error').length,0);
    assert.equal(isZip(new Uint8Array([80,75,3,4])),true);
    assert.equal(isZip(new Uint8Array([1,2,3])),false);
});

test('network inspector masks headers, query values and common secret keys', () => {
    const trace = networkEntry({url:'https://user:password@example.test/api?token=topsecret&city=London#private',headers:[['Authorization','Bearer topsecret'],['x-custom','private'],['Accept','application/json']]},{
        mode:'live',id:1,duration:23.8,response:{status:200,headers:[['content-type','application/json'],['set-cookie','private']],body:new TextEncoder().encode('{"token":"topsecret","result":42}')},
    });
    assert.equal(trace.status,200);
    assert.equal(trace.duration,24);
    assert.ok(!JSON.stringify(trace).includes('topsecret'));
    assert.ok(!trace.url.includes('London'));
    assert.equal(Object.fromEntries(trace.requestHeaders).authorization,'[hidden]');
    assert.equal(Object.fromEntries(trace.requestHeaders).accept,'application/json');
    assert.equal(JSON.parse(trace.body).result,42);
    assert.equal(safeUrl('not a URL'),'[invalid or relative URL]');
});

test('completions use fixture paths and configured fields; structured formatting preserves semantics', () => {
    const context = completionData('{"weather":{"temp":21},"_preview":{"clock":"now"}}','custom_fields:\n  - keyname: location\n');
    assert.deepEqual(context.variables,['weather','weather.temp']);
    assert.deepEqual(context.fields,['location']);
    assert.ok(suggestions('blade','@for',context).some(option=>option.label==='@foreach'));
    assert.ok(suggestions('blade','<div class="lay',context).some(option=>option.label==='layout'));
    assert.ok(suggestions('transform','loc',context).some(option=>option.label==='location'));
    assert.equal(formatStructured('data','{"a":1}'),'{\n  "a": 1\n}\n');
    assert.match(formatStructured('settings','# comment\nkey: value\n'),/# comment/);
    assert.throws(()=>formatStructured('data','{'));
    assert.equal(formatStructured('blade','<div></div>'),null);
});
