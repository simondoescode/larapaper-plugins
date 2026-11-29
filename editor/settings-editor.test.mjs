import test from 'node:test';
import assert from 'node:assert/strict';
import { readSettings, updateSettings, fieldWarnings } from './settings-editor.mjs';

test('edits custom fields lists without changing unrelated properties', () => {
    const original = '# Recipe comment\n- keyname: url\n  name: API URL\n  field_type: string\n  custom_extension: 42 # preserve this\n';
    const edited = updateSettings(original, { type:'field', index:0, key:'name', value:'API address' });
    assert.equal(readSettings(edited).fields[0].name, 'API address');
    assert.equal(readSettings(edited).fields[0].custom_extension, 42);
    assert.match(edited, /Recipe comment/);
    assert.match(edited, /preserve this/);
    assert.equal(updateSettings(edited, {type:'field',index:0,key:'name',value:'API address'}), edited);
});

test('supports full recipe documents, creating and reordering fields', () => {
    let source = 'name: Test\nstrategy: polling\npolling_url: https://example.test\nextra: {keep: true}\n';
    source = updateSettings(source,{type:'add'});
    source = updateSettings(source,{type:'add'});
    source = updateSettings(source,{type:'move',index:1,direction:-1});
    assert.deepEqual(readSettings(source).fields.map(field => field.keyname), ['new_field_2','new_field']);
    source = updateSettings(source,{type:'metadata',key:'name',value:'Changed'});
    source = updateSettings(source,{type:'remove',index:1});
    const settings = readSettings(source);
    assert.equal(settings.metadata.name,'Changed');
    assert.equal(settings.metadata.polling_url,'https://example.test');
    assert.deepEqual(settings.metadata.extra,{keep:true});
    assert.equal(settings.fields.length,1);
});

test('starts empty and round trips typed defaults and options', () => {
    let source = updateSettings('', {type:'add'});
    source = updateSettings(source, {type:'field',index:0,key:'field_type',value:'select'});
    source = updateSettings(source, {type:'field',index:0,key:'options',value:['Yes',{Week:7}]});
    source = updateSettings(source, {type:'field',index:0,key:'default',value:7});
    source = updateSettings(source, {type:'field',index:0,key:'multiple',value:true});
    assert.deepEqual(readSettings(source).fields[0].options,['Yes',{Week:7}]);
    assert.equal(readSettings(source).fields[0].default,7);
    assert.equal(readSettings(source).fields[0].multiple,true);
    source = updateSettings(source,{type:'unset',index:0,key:'default'});
    assert.equal(readSettings(source).fields[0].default,undefined);
});

test('invalid source stays in raw YAML mode and duplicate keys are flagged', () => {
    for (const source of ['invalid: [', 'hello', 'custom_fields: wrong', '- hello']) assert.throws(() => readSettings(source));
    const warnings = fieldWarnings([{keyname:'x',name:'One'},{keyname:'x',name:'Two'},{keyname:'bad key'}]);
    assert.match(warnings[0].join(' '), /unique/);
    assert.match(warnings[2].join(' '), /display label/);
});
