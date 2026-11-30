import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeComponents,nativeMarkup,nativeDefaults,nativePreviewMarkup} from './framework-components.mjs';
test('all native entries generate markup and link to their documentation',()=>{
 assert.equal(nativeComponents.length,14);
 assert.equal(new Set(nativeComponents.map(c=>c.id)).size,14);
 for(const c of nativeComponents){const markup=nativeMarkup(c.id,nativeDefaults(c));assert.ok(markup.startsWith('<'));assert.ok(c.doc);assert.ok(nativePreviewMarkup(c,markup).includes(markup));}
});
test('text cannot inject HTML or Blade and modifiers are allowlisted',()=>{
 const markup=nativeMarkup('heading',{text:'<script>{{ $secret }} @php',size:'large" onclick="x'});
 assert.ok(markup.includes('&lt;script&gt;'));assert.ok(markup.includes('&#123;'));assert.ok(!markup.includes('onclick'));assert.ok(!markup.includes('@php'));
});
test('numeric progress is clamped and layout preview is not nested',()=>{
 assert.ok(nativeMarkup('progress',{percent:900}).includes('width:100%'));
 assert.ok(nativeMarkup('progress',{percent:-12}).includes('width:0%'));
 const c=nativeComponents.find(c=>c.id==='layout');const markup=nativeMarkup(c.id);
 assert.equal(nativePreviewMarkup(c,markup),markup);
});
