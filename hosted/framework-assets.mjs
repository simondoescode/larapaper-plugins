import {mkdir,writeFile} from 'node:fs/promises';
import {join,basename} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {unzipSync} from 'fflate';
import {extractFrameworkClasses} from '../editor/framework-class-index.mjs';

const version='3.4.7';
const cssUrl='https://trmnl.com/css/'+version+'/plugins.min.css';
const origin='https://trmnl.com';
const bundles=['trmnl','classic'];
const fontMime={woff2:'font/woff2',woff:'font/woff',ttf:'font/ttf',otf:'font/otf'};
async function download(url,limit=25*1024*1024){
    const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw Error('Framework asset download failed: '+url+' ('+response.status+')');
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(!bytes.length||bytes.length>limit)throw Error('Invalid asset size: '+url);
    return bytes;
}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function embedFrameworkFonts(css,fonts){
    const used=new Set();
    const result=css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi,(original,a,b,c)=>{
        const raw=(a??b??c).trim();
        if(/^data:|^#/i.test(raw))return original;
        const url=new URL(raw,cssUrl);
        if(url.origin!==origin||!url.pathname.startsWith('/fonts/'))throw Error('Unbundled framework resource: '+url.href);
        const name=decodeURIComponent(basename(url.pathname));
        const data=fonts.get(name);
        if(!data)throw Error('Missing licensed font in official bundles: '+name);
        used.add(name);
        const mime=fontMime[name.split('.').at(-1).toLowerCase()];
        return 'url("data:'+mime+';base64,'+Buffer.from(data).toString('base64')+'")';
    });
    if(/@import\b/i.test(result))throw Error('Framework CSS contains an external import; audit required.');
    return {css:result,used:[...used].sort()};
}
export async function bundleFramework(output){
    const dir=join(output,'framework',version);
    await mkdir(dir,{recursive:true});
    const fonts=new Map(),sources=[];
    for(const name of bundles){
        const url=origin+'/fonts/bundles/'+name+'/trmnl-fonts-bundle--'+name+'.zip';
        const archive=await download(url);
        const files=unzipSync(archive);
        const notices=Object.entries(files).filter(([path])=>/^(README\.md|OFL\.txt|CC-BY-3\.0\.txt)$/i.test(basename(path)));
        if(!notices.some(([path])=>/^README\.md$/i.test(basename(path)))||!notices.some(([path])=>/^OFL\.txt$/i.test(basename(path))))throw Error('Missing font licence notices in '+name);
        if(name==='classic'&&!notices.some(([path])=>/^CC-BY-3\.0\.txt$/i.test(basename(path))))throw Error('Missing Classic CC BY notice');
        await Promise.all(notices.map(([path,bytes])=>writeFile(join(dir,name+'-'+basename(path)),bytes)));
        for(const [path,bytes] of Object.entries(files)){
            const file=basename(path);
            if(!fontMime[file.split('.').at(-1).toLowerCase()])continue;
            if(fonts.has(file)&&sha(fonts.get(file))!==sha(bytes))throw Error('Conflicting font bundle file: '+file);
            fonts.set(file,bytes);
        }
        sources.push({url,sha256:sha(archive)});
    }
    const runtimeUrl=origin+'/js/'+version+'/plugins.min.js';
    const runtime=await download(runtimeUrl,2*1024*1024);
    const runtimeText=new TextDecoder().decode(runtime);
    if(!runtimeText.includes('terminalize')||!runtimeText.includes('TRMNL_PLUGINS_READY')||/<\/script\b/i.test(runtimeText))throw Error('Expected official TRMNL runtime JavaScript.');
    if(!sha(runtime).startsWith('619c7a48'))throw Error('TRMNL 3.4.7 runtime checksum differs from the published release.');
    await writeFile(join(dir,'plugins.min.js'),runtime);
    sources.push({url:runtimeUrl,sha256:sha(runtime)});
    const bytes=await download(cssUrl);
    const raw=new TextDecoder().decode(bytes);
    if(!raw.includes('.screen')||raw.trimStart().startsWith('<'))throw Error('Expected official framework CSS.');
    const classes=extractFrameworkClasses(raw);
    for(const required of ['layout','value','label','flex','md:value--large'])if(!classes.includes(required))throw Error('Framework class index missing '+required);
    await writeFile(join(dir,'classes.json'),JSON.stringify({version,classes}));
    console.log('Indexed '+classes.length+' framework class selectors.');
    const {css,used}=embedFrameworkFonts(raw,fonts);
    const licenseUrl='https://raw.githubusercontent.com/usetrmnl/trmnl-framework/main/LICENSE';
    const license=await download(licenseUrl,65536);
    if(!new TextDecoder().decode(license).includes('Permission is hereby granted'))throw Error('Expected upstream MIT licence');
    await writeFile(join(dir,'LICENSE'),license);
    const noticesUrl='https://raw.githubusercontent.com/usetrmnl/trmnl-framework/main/THIRD_PARTY_NOTICES.md';
    const notices=await download(noticesUrl,262144);
    await writeFile(join(dir,'THIRD_PARTY_NOTICES.md'),notices);
    const compressed=gzipSync(css,{level:9});
    await writeFile(join(dir,'plugins.css.gz'),compressed);
    await writeFile(join(dir,'manifest.json'),JSON.stringify({version,sources:[{url:cssUrl,sha256:sha(bytes)},...sources],fonts:used,compressedBytes:compressed.length,sha256:sha(compressed),changes:'Font URLs embedded for offline use; no other CSS transformations.'},null,2));
    console.log('Bundled TRMNL '+version+': '+compressed.length+' compressed bytes, '+used.length+' referenced font files.');
}
