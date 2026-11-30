import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scenarioPayload,pixelDiff,baselineKey,scenarios} from './scenarios.mjs';
const source=JSON.stringify({title:'Hello',number:42,items:[{name:'A'}],_preview:{trmnl:{system:{timestamp_utc:1},device:{battery:30}}}});
test('scenarios preserve preview metadata and original fixture',()=>{
    for(const s of scenarios){const p=JSON.parse(scenarioPayload(source,s.id));assert.equal(p._preview.trmnl.device.battery,30);}
    assert.equal(JSON.parse(scenarioPayload(source,'large')).items.length,20);
    assert.ok(JSON.parse(scenarioPayload(source,'long')).title.length>100);
    assert.equal(JSON.parse(scenarioPayload(source,'nulls')).number,null);
    assert.deepEqual(JSON.parse(scenarioPayload(source,'empty')),{_preview:JSON.parse(source)._preview});
    assert.equal(JSON.parse(scenarioPayload(source,'error')).status,503);
});
test('UTC simulation is deterministic and preserves device context',()=>{
    const p=JSON.parse(scenarioPayload(source,'original','2026-12-25T12:00'));
    assert.equal(p._preview.trmnl.system.timestamp_utc,Date.parse('2026-12-25T12:00:00Z')/1000);
    assert.equal(p._preview.trmnl.device.battery,30);
    assert.throws(()=>scenarioPayload(source,'original','2026-02-30T12:00'));
    assert.throws(()=>scenarioPayload('[]','original','2026-12-25T12:00'));
    assert.throws(()=>scenarioPayload('null'));
});
test('pixel comparison counts changes and respects tolerance',()=>{
    const a=new Uint8ClampedArray([0,0,0,255,255,255,255,255]);
    const b=new Uint8ClampedArray([10,0,0,255,255,255,255,255]);
    assert.equal(pixelDiff(a,b).percent,50);
    assert.equal(pixelDiff(a,b,10).changed,0);
    assert.deepEqual([...pixelDiff(a,b).diff.slice(0,4)],[220,35,45,255]);
    assert.throws(()=>pixelDiff(a,b.slice(0,4)));
});
test('baseline keys isolate workspace, scenario, time, layout and profile',()=>{
    const args=['folder-a','calendar/sample','original','','full',800,480,2];
    for(let i=0;i<args.length;i++){const copy=[...args];copy[i]='different';assert.notEqual(baselineKey(...args),baselineKey(...copy));}
});

test('framework and device baseline keys do not mix with standalone or other versions',()=>{
 const args=['local','a/b','original','','full',800,480,2];
 assert.equal(baselineKey(...args),baselineKey(...args,'standalone'));
 assert.notEqual(baselineKey(...args),baselineKey(...args,'3.4.7:local','og:800x480'));
 assert.notEqual(baselineKey(...args,'3.4.7:local','og:800x480'),baselineKey(...args,'3.4.7:online','og:800x480'));
});
