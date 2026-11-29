import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studioLayout,explorerFiles} from './studio.mjs';
test('layout preferences are validated and clamped',()=>{
    assert.deepEqual(studioLayout('bad'),{share:50,focus:'workbench',density:'compact'});
    assert.deepEqual(studioLayout('{"share":100,"focus":"preview","density":"comfortable"}'),{share:65,focus:'preview',density:'comfortable'});
});
test('explorer deduplicates fallback layouts and lists fixture states',()=>{
    const view={plugin:'a',sample:'a/busy',size:'full',layouts:[{key:'full',template:'a/full.blade.php'},{key:'quadrant',template:'a/full.blade.php'}],sections:[{key:'blade',files:[]},{key:'data',files:[{id:'a/fixtures/busy.json',name:'busy.json'}]},{key:'settings',files:[{id:'a/settings.yml',name:'settings.yml',text:'strategy: static'}]}]};
    const plugin={key:'a',states:[{sample:'a/busy'},{sample:'a/empty'}]};
    assert.deepEqual(explorerFiles(view,plugin).map(f=>f.name),['full.blade.php','settings.yml','busy.json','empty.json']);
    assert.deepEqual(explorerFiles(view,{key:'b'}),[]);
});
