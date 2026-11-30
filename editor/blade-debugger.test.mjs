import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRenderError,sourceExcerpt,debugSnapshot,matchingLines} from './blade-debugger.mjs';
test('source mapping preserves uncertainty and routes shared errors',()=>{
 const e=normalizeRenderError({error:'bad',editor:'shared',line:3,compiled_line:7,exception:'ParseError',stage:'blade',mapping:'unique-match'},{shared:'p/shared.blade.php'});
 assert.equal(e.file,'p/shared.blade.php');assert.equal(e.line,3);assert.equal(e.compiledLine,7);
 const unknown=normalizeRenderError({error:'bad',editor:'blade',compiled_line:5,mapping:'unmapped'},{template:'p/full.blade.php'});
 assert.equal(unknown.line,null);assert.equal(unknown.compiledLine,5);
 assert.equal(normalizeRenderError({editor:'data'},{fixture:'p/sample.json',jsonPosition:{line:2,column:4}}).column,4);
});
test('source snippets use actual line numbers and do not invent a mapping',()=>{
 assert.deepEqual(sourceExcerpt('a\r\nb\r\nc',2,1),[{number:1,text:'a',active:false},{number:2,text:'b',active:true},{number:3,text:'c',active:false}]);
 assert.deepEqual(sourceExcerpt('a',null),[]);assert.deepEqual(sourceExcerpt('a',2),[]);
});
test('bounded snapshots and search preserve literal text',()=>{
 assert.deepEqual(debugSnapshot('<script>x</script>',8),{html:'<script>',characters:18,truncated:true});
 assert.deepEqual(matchingLines('one\n<span>Two</span>\nthree','TWO'),[{number:2,text:'<span>Two</span>'}]);
 assert.equal(matchingLines('x\n'.repeat(400),'x').length,200);
});
