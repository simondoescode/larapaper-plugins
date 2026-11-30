import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shortcutAction,adjacentFile,panelLayout,clampPanelHeight,appendRenderOutput,studioLayout,explorerFiles,restoreFileTabs,reconcileFileTabs,rememberFileTab,currentFile,closeFileTab} from './studio.mjs';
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

test('file tabs are keyed by actual file identity across plugins',()=>{
    const a={id:'a/full.blade.php',name:'full.blade.php',sample:'a/busy',size:'full',section:'blade',plugin:'a'};
    const b={...a,id:'b/full.blade.php',sample:'b/busy',plugin:'b'};
    let tabs=rememberFileTab([],a);tabs=rememberFileTab(tabs,b);tabs=rememberFileTab(tabs,{...a,sample:'a/empty'});
    assert.equal(tabs.length,2);assert.equal(tabs[0].sample,'a/empty');
    assert.deepEqual(closeFileTab(tabs,a.id,a.id),{remaining:[b],next:b});
    assert.equal(closeFileTab([b],b.id,b.id).next,null);
    assert.equal(closeFileTab(tabs,b.id,a.id).next,undefined);
});
test('restored tabs reconcile removed fixtures and plugins',()=>{
    const files=[{id:'a/full.blade.php',section:'blade',size:'full',sample:'a/busy'},{id:'a/fixtures/busy.json',section:'data',size:'full',sample:'a/busy'}];
    const old=restoreFileTabs(JSON.stringify([{id:files[0].id,sample:'a/deleted',size:'quadrant'},{id:'a/fixtures/deleted.json',sample:'a/deleted',size:'full'},{id:'b/full.blade.php',sample:'b/one',size:'full'}]));
    const tabs=reconcileFileTabs(old,[{key:'a',files,states:[{sample:'a/busy'}]}]);
    assert.equal(tabs.length,1);assert.equal(tabs[0].sample,'a/busy');assert.equal(tabs[0].size,'quadrant');
    assert.deepEqual(restoreFileTabs('bad'),[]);
});
test('currentFile picks the requested transform file and ignores tool panels',()=>{
    const view={plugin:'a',sample:'a/busy',size:'full',sections:[{key:'transform',files:[{id:'a/transform.js',name:'transform.js'},{id:'a/transform.php',name:'transform.php'}]}]};
    assert.equal(currentFile(view,'transform','a/transform.php').id,'a/transform.php');
    assert.equal(currentFile(view,'validation',null),null);
});

test('developer panel settings validate stored size and tab',()=>{
    assert.deepEqual(panelLayout('bad'),{open:false,tab:'problems',height:36});
    assert.deepEqual(panelLayout('{"open":true,"tab":"tests","height":100}'),{open:true,tab:'tests',height:70});
    assert.equal(clampPanelHeight(-10),20);
});
test('render output keeps only completed events and bounds the session log',()=>{
    let log=[];
    assert.equal(appendRenderOutput(log,'full',{pending:true,sample:'a/b'},1),log);
    for(let i=0;i<110;i++)log=appendRenderOutput(log,'full',{sample:'a/b',error:i===109?{message:'bad template'}:undefined},i);
    assert.equal(log.length,100);assert.equal(log[0].at,10);assert.equal(log.at(-1).message,'bad template');assert.equal(log.at(-1).error,true);
});

test('keyboard shortcuts handle platform modifiers and ignore composition or repeats',()=>{
 assert.equal(shortcutAction({key:'p',ctrlKey:true}),'files');
 assert.equal(shortcutAction({key:'P',metaKey:true,shiftKey:true}),'commands');
 assert.equal(shortcutAction({key:'s',ctrlKey:true}),'save');
 assert.equal(shortcutAction({key:'PageDown',altKey:true}),'next');
 assert.equal(shortcutAction({key:'s',ctrlKey:true,isComposing:true}),null);
 assert.equal(shortcutAction({key:'s',ctrlKey:true,altKey:true}),null);
 assert.equal(shortcutAction({key:'s',ctrlKey:true,repeat:true}),null);
 assert.equal(shortcutAction({key:'f',ctrlKey:true}),null);
});
test('adjacent file navigation wraps without inventing tabs',()=>{
 const tabs=[{id:'a'},{id:'b'}];
 assert.equal(adjacentFile(tabs,'a',-1),tabs[1]);
 assert.equal(adjacentFile(tabs,'b',1),tabs[0]);
 assert.equal(adjacentFile(tabs,null,1),tabs[0]);
 assert.equal(adjacentFile([],null,1),null);
});
