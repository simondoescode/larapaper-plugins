import test from 'node:test';
import assert from 'node:assert/strict';
import { ditherRgba } from './eink.mjs';

test('preserves the four display levels', () => {
    const pixels = new Uint8ClampedArray([0,0,0,255,85,85,85,255,170,170,170,255,255,255,255,255]);
    const expected = pixels.slice();
    assert.deepEqual(ditherRgba(pixels, 4, 1), expected);
});
test('composites transparent pixels on white', () => {
    assert.deepEqual([...ditherRgba(new Uint8ClampedArray([0,0,0,0]), 1, 1)], [255,255,255,255]);
});
test('diffuses error across a row', () => {
    const pixels = new Uint8ClampedArray([40,40,40,255,40,40,40,255]);
    assert.deepEqual([...ditherRgba(pixels, 2, 1)], [0,0,0,255,85,85,85,255]);
});
test('handles all four native slot sizes deterministically', () => {
    for (const [w,h] of [[800,480],[385,460],[780,225],[385,225]]) {
        const input = new Uint8ClampedArray(w*h*4).fill(127);
        for (let p=3; p<input.length; p+=4) input[p]=255;
        const result = ditherRgba(input.slice(),w,h);
        assert.deepEqual(result,ditherRgba(input.slice(),w,h));
        for (let p=0;p<result.length;p+=4) {
            assert.ok([0,85,170,255].includes(result[p]));
            assert.equal(result[p],result[p+1]);
            assert.equal(result[p],result[p+2]);
            assert.equal(result[p+3],255);
        }
    }
});

test('fallback does not diffuse error when dithering is disabled', () => {
    const pixels = new Uint8ClampedArray([40,40,40,255,40,40,40,255]);
    assert.deepEqual([...ditherRgba(pixels, 2, 1, false)], [0,0,0,255,0,0,0,255]);
});
