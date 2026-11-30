import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canvasPreferences,stepZoom,pixelPosition,pixelAt,inkCoverage,rulerTicks} from './display-canvas.mjs';
test('zoom preferences are bounded and invalid values reset',()=>{
    assert.deepEqual(canvasPreferences('bad'),{zoom:'fit',rulers:false,guides:false});
    assert.equal(canvasPreferences('{"zoom":999}').zoom,'fit');
    assert.equal(stepZoom(200,1),200);assert.equal(stepZoom(25,-1),25);
    assert.equal(stepZoom('fit',1),100);
});
test('maps pointer coordinates into native pixel coordinates without overflow',()=>{
    const rect={left:10,top:20,width:400,height:240};
    assert.deepEqual(pixelPosition(210,140,rect,800,480),{x:400,y:240});
    assert.equal(pixelPosition(410,260,rect,800,480),null);
    assert.equal(pixelPosition(0,0,rect,800,480),null);
});
test('measures real raster shades and transparent pixels against white',()=>{
    const rgba=new Uint8ClampedArray([0,0,0,255,85,85,85,255,170,170,170,255,0,0,0,0]);
    assert.deepEqual(pixelAt(rgba,4,1,3,0),{x:3,y:0,rgb:[255,255,255],gray:255,hex:'#ffffff'});
    const result=inkCoverage(rgba,2);
    assert.deepEqual(result.shades.map(s=>s.count),[1,1,1,1]);
    assert.equal(result.total,4);assert.ok(Math.abs(result.ink-50)<.001);
});
test('rulers include both endpoints and adapt to scale',()=>{
    assert.deepEqual(rulerTicks(240,1),[0,50,100,150,200,240]);
    assert.deepEqual(rulerTicks(240,.25),[0,200,240]);
});
