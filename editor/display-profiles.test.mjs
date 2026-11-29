import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deviceProfile,slotDimensions,overflowRect,clipRect} from './display-profiles.mjs';
import {ditherRgba,grayscaleRgba} from './eink.mjs';
test('OG preserves all native layouts',()=>{
    const profile=deviceProfile('og');
    for(const [key,width,height] of [['full',800,480],['half_vertical',385,460],['half_horizontal',780,225],['quadrant',385,225]]) assert.deepEqual(slotDimensions(profile,key),{width,height});
});
test('orientation and depth are independent',()=>{
    const p=deviceProfile('compact','portrait',4);
    assert.deepEqual([p.width,p.height,p.depth],[300,400,4]);
    assert.deepEqual(slotDimensions(p,'quadrant'),{width:135,height:185});
});
test('overflow tolerates rounding and respects clipping',()=>{
    const rect={left:-5,top:10,right:110,bottom:40};
    assert.deepEqual(overflowRect(rect,100,100).edges,['left','right']);
    assert.equal(overflowRect({...rect,left:-0.5,right:100.5},100,100),null);
    assert.equal(overflowRect(clipRect(rect,{left:0,right:100,top:0,bottom:100},true,false),100,100),null);
});
test('grayscale and bit depth',()=>{
    assert.deepEqual([...grayscaleRgba(new Uint8ClampedArray([255,0,0,255,0,0,0,0]))],[76,76,76,255,255,255,255,255]);
    for(const depth of [1,2,4]) {
        const out=ditherRgba(new Uint8ClampedArray([120,120,120,255]),1,1,false,depth);
        assert.equal(out[0],Math.round(120/ (255/((1<<depth)-1)))*(255/((1<<depth)-1)));
    }
});
