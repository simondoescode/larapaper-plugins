import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {ImageMagick,initializeImageMagick,MagickFormat} from '@imagemagick/magick-wasm';
import {renderEinkPng} from './eink-magick.mjs';
const require=createRequire(import.meta.url);
await initializeImageMagick(await readFile(require.resolve('@imagemagick/magick-wasm/magick.wasm')));
function source(width,height,pixel) {
    const bytes=Buffer.alloc(width*height*3);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) bytes.set(pixel(x,y),(y*width+x)*3);
    return ImageMagick.read(Buffer.concat([Buffer.from('P6\n'+width+' '+height+'\n255\n'),bytes]),MagickFormat.Ppm,image=>image.write(MagickFormat.Png,data=>new Uint8Array(data)));
}
function pixels(png) {
    return ImageMagick.read(png,MagickFormat.Png,image=>image.getPixels(p=>{
        const out=[];
        for(let y=0;y<image.height;y++) for(let x=0;x<image.width;x++) out.push(p.getPixel(x,y)[0]);
        return out;
    }));
}
test('WASM supports 1, 2 and 4-bit native grayscale PNGs',()=>{
    const input=source(32,4,x=>[x*8,x*8,x*8]);
    for(const depth of [1,2,4]) {
        const png=renderEinkPng(input,false,depth);
        assert.equal(png[24],depth);
        assert.equal(png[25],0);
        const levels=Array.from({length:1<<depth},(_,i)=>Math.round(i*255/((1<<depth)-1)));
        assert.ok(pixels(png).every(v=>levels.includes(v)));
    }
});
const cli=process.env.IMAGEMAGICK_BIN;
function native(input,dither) {
    // Exact argument sequence from retired renderer/capture.cjs.
    return execFileSync(cli,['png:-','(','xc:#000000','xc:#555555','xc:#aaaaaa','xc:#ffffff','+append','-write','mpr:og-palette','+delete',')',...(dither?['-dither','FloydSteinberg']:['+dither']),'-remap','mpr:og-palette','-quantize','Gray','-colors','4','-depth','2','-define','png:color-type=0','-define','png:bit-depth=2','png:-'],{input,timeout:15000});
}
test('compare WASM pixels with original native command',{skip:!cli},t=>{
    const exact=source(64,16,x=>{const n=Math.floor(x/16)*85;return [n,n,n];});
    const gradient=source(64,32,(x,y)=>[Math.round(x*255/63),Math.round(y*255/31),128]);
    for(const dither of [false,true]) {
        assert.deepEqual(pixels(renderEinkPng(exact,dither)),pixels(native(exact,dither)));
        const a=pixels(renderEinkPng(gradient,dither)),b=pixels(native(gradient,dither));
        assert.equal(a.length,b.length);
        const diff=a.filter((value,i)=>value!==b[i]).length;
        const mae=a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
        t.diagnostic('Dither '+dither+': '+diff+'/'+a.length+' differing pixels; mean absolute shade error '+mae.toFixed(2)+' (native build dependent)');
    }
});
