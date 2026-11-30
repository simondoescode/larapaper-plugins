import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractFrameworkClasses,classOptions,classAttributeContext} from './framework-class-index.mjs';
test('indexes only selector classes and decodes responsive and arbitrary CSS escapes',()=>{
 const css=String.raw`.layout,.md\:value--large{color:red;background:url("data:image/png;base64,.fake{xx}")} /* .comment { */ @media(width>600px){.portrait\:flex--col:hover,.grid--cols-2{gap:4px}} .label[data-x=".fake"]{content:".fake"} .w--\[12px\]{width:12px}`;
 assert.deepEqual(extractFrameworkClasses(css),['grid--cols-2','label','layout','md:value--large','portrait:flex--col','w--[12px]']);
});
test('suggestions only include real prefixed classes and exclude already used classes',()=>{
 const index=['value','md:value--small','md:value--large','md:label'];
 assert.deepEqual(classOptions(index,'md:value',['md:value--small'],'3.4.7').map(c=>c.label),['md:value--large']);
 assert.ok(classOptions(index,'md:v',[],'3.4.7')[0].info.includes('TRMNL 3.4.7'));
});
test('class context preserves modifiers, handles multiline attributes and replaces complete token',()=>{
 assert.deepEqual(classAttributeContext('<div class="layout\n md:val','ue--small">'),{token:'md:val',fromOffset:6,toOffset:9,existing:['layout']});
 assert.equal(classAttributeContext('<div title="hi'),null);
 assert.equal(classAttributeContext('<div class="{{ $data'),null);
});
