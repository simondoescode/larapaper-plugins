import {pixelDiff} from './scenarios.mjs';
let database;
function open() {
    database ??= new Promise((resolve,reject)=>{
        const request=indexedDB.open('larapaper-visual-tests:'+location.pathname,1);
        request.onupgradeneeded=()=>request.result.createObjectStore('baselines');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
    }).catch(error=>{database=undefined;throw error;});
    return database;
}
export async function readBaseline(key) {
    const db=await open();
    return new Promise((resolve,reject)=>{
        const request=db.transaction('baselines').objectStore('baselines').get(key);
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
    });
}
export async function writeBaseline(key,value) {
    const db=await open();
    return new Promise((resolve,reject)=>{
        const tx=db.transaction('baselines','readwrite'),store=tx.objectStore('baselines');
        if(value)store.put(value,key);else store.delete(key);
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error??new Error('Could not save baseline.'));
    });
}
export async function listBaselines() {
    const db=await open();
    return new Promise((resolve,reject)=>{
        const request=db.transaction('baselines').objectStore('baselines').getAll();
        const keys=db.transaction('baselines').objectStore('baselines').getAllKeys();
        let values, names;
        request.onsuccess=()=>{values=request.result;if(names)resolve(names.map((key,i)=>({key,value:values[i]})));};
        keys.onsuccess=()=>{names=keys.result;if(values)resolve(names.map((key,i)=>({key,value:values[i]})));};
        request.onerror=keys.onerror=()=>reject(request.error??keys.error);
    });
}
export async function importBaselines(entries) {
    if(!Array.isArray(entries))throw new Error('Test pack baselines must be a list.');
    const db=await open();
    return new Promise((resolve,reject)=>{
        const tx=db.transaction('baselines','readwrite'),store=tx.objectStore('baselines');
        for(const item of entries){
            if(typeof item?.key!=='string'||item.key.length>2000||typeof item.value?.png!=='string'||!item.value.png.startsWith('data:image/png;base64,')||typeof item.value.at!=='string'){
                tx.abort();reject(new Error('Test pack contains an invalid visual baseline.'));return;
            }
            store.put(item.value,item.key);
        }
        tx.oncomplete=()=>resolve(entries.length);
        tx.onabort=()=>reject(tx.error??new Error('Could not import test pack baselines.'));
    });
}
async function decode(src,width,height) {
    const image=new Image();image.src=src;await image.decode();
    if(image.naturalWidth!==width||image.naturalHeight!==height)throw new Error('Image dimensions do not match this profile.');
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,width,height);
}
export async function compareImages(before,after,width,height,threshold) {
    const [a,b]=await Promise.all([decode(before,width,height),decode(after,width,height)]);
    const result=pixelDiff(a.data,b.data,threshold);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    canvas.getContext('2d').putImageData(new ImageData(result.diff,width,height),0,0);
    return {...result,diff:canvas.toDataURL('image/png')};
}
