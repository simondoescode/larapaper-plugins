import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findMatches,replaceLiteral,rememberTab,assetType,assetSnippet} from './productivity.mjs';
test('global search overlays drafts and returns line and column',()=>{
    const files=[{id:'a',text:'old\r\nHello hello'},{id:'b',text:'hello'}];
    const result=findMatches(files,{b:{text:'no match'}},'hello');
    assert.deepEqual(result.matches.map(m=>[m.file.id,m.line,m.column]),[['a',2,0],['a',2,6]]);
    assert.equal(findMatches(files,{},'hello',true).matches.length,2);
    assert.equal(findMatches(files,{},'hello',false,1).truncated,true);
});
test('replacement is literal and does not interpret dollar syntax',()=>{
    assert.equal(replaceLiteral('a.b A.B abc','a.b','$&'),'$& $& abc');
    assert.equal(replaceLiteral('a.b A.B','a.b','',true),' A.B');
});
test('tabs are unique and retain the last visited state',()=>{
    let tabs=rememberTab([],{plugin:'a',sample:'a/one',size:'full',sampleLabel:'A · One'},'blade');
    tabs=rememberTab(tabs,{plugin:'b',sample:'b/one',size:'full',sampleLabel:'B · One'},'data');
    tabs=rememberTab(tabs,{plugin:'a',sample:'a/two',size:'quadrant',sampleLabel:'A · Two'},'shared');
    assert.equal(tabs.length,2);assert.equal(tabs[0].sample,'a/two');assert.equal(tabs[0].section,'shared');
});
test('portable asset snippets validate data URLs',()=>{
    assert.equal(assetType('Photo.JPG'),'image/jpeg');
    assert.equal(assetType('app.js'),null);
    assert.ok(assetSnippet({name:'a.svg',url:'data:image/svg+xml;base64,AAAA'}).includes('<img'));
    assert.ok(assetSnippet({name:'a.woff2',url:'data:font/woff2;base64,AAAA'}).includes('@font-face'));
    assert.throws(()=>assetSnippet({name:'a.png',url:'https://example.com/a.png'}));
});