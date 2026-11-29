import test from 'node:test';
import assert from 'node:assert/strict';
import { recordVersion, moveHistory, redactFixture, MAX_VERSIONS, MAX_HISTORY_BYTES } from './workspace-history.mjs';

test('records previous and saved versions, deduplicates consecutive saves and bounds history',()=>{
    let history=recordVersion({},'demo/full.blade.php','original','saved','2026-01-01T00:00:00Z');
    assert.deepEqual(history['demo/full.blade.php'].map(v=>v.text),['saved','original']);
    history=recordVersion(history,'demo/full.blade.php','saved','new','2026-01-02T00:00:00Z');
    assert.deepEqual(history['demo/full.blade.php'].map(v=>v.text),['new','saved','original']);
    for(let i=0;i<40;i++) history=recordVersion(history,'demo/full.blade.php',null,'change '+i);
    assert.equal(history['demo/full.blade.php'].length,MAX_VERSIONS);
    for(let i=0;i<20;i++) history=recordVersion(history,'demo/'+i,null,'x'.repeat(400000));
    assert.ok(Object.values(history).flat().reduce((sum,v)=>sum+v.text.length*2+100,0)<=MAX_HISTORY_BYTES);
});

test('moves or deletes only matching fixture or plugin histories',()=>{
    const input={'a/fixtures/sample.json':[{text:'one'}],'a/full.blade.php':[{text:'two'}],'ab/full.blade.php':[{text:'three'}]};
    const renamed=moveHistory(input,'a/fixtures/sample.json','a/fixtures/renamed.json');
    assert.equal(renamed['a/fixtures/sample.json'],undefined);
    assert.deepEqual(renamed['a/fixtures/renamed.json'],input['a/fixtures/sample.json']);
    const deleted=moveHistory(renamed,'a',null,true);
    assert.deepEqual(Object.keys(deleted),['ab/full.blade.php']);
});

test('redacts common secret keys and known test credentials in fixtures',()=>{
    const result=JSON.parse(redactFixture('{"token":"private","nested":{"api_key":"secret","value":"Bearer sample-token"},"number":42}', ['sample-token']));
    assert.equal(result.token,'[redacted]');
    assert.equal(result.nested.api_key,'[redacted]');
    assert.equal(result.nested.value,'Bearer [redacted]');
    assert.equal(result.number,42);
    assert.throws(()=>redactFixture('null'));
});
