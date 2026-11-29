import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bladePath,exploreData,components,componentMarkup} from './authoring.mjs';
test('nested JSON paths distinguish numeric array indexes and special keys',()=>{
    const {rows}=exploreData(JSON.stringify({a:[{"x.y":"yes","a'b":"ok"}],_preview:{secret:1}}));
    assert.equal(rows[2].expression,"$data['a'][0]['x.y']");
    assert.equal(rows[3].expression,"$data['a'][0]['a\\'b']");
    assert.equal(rows.length,4);
    assert.equal(bladePath(['a\\b']),"$data['a\\\\b']");
});
test('explorer validates and bounds data',()=>{
    assert.throws(()=>exploreData('null'));
    assert.throws(()=>exploreData('{'));
    assert.equal(exploreData('{"a":1,"b":2}',1).truncated,true);
});
test('component snippets support defaults and escape text',()=>{
    for(const component of components) assert.ok(componentMarkup(component.id).startsWith('<'));
    const markup=componentMarkup('metric',{value:'<script>@php {{',label:'&'});
    assert.ok(markup.includes('&lt;script&gt;&#64;php &#123;&#123;'));
    assert.ok(markup.includes('&amp;'));
    assert.ok(componentMarkup('progress',{value:'300'}).includes('width:100%'));
});