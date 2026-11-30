// Browser reference comparison, not a physical e-paper device certification.
// Run against the production hosted build. Only trusted, authored fixture markup
// is executed in the reference page. Studio's actual runtime module handles the other side.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {gunzipSync}=require('node:zlib');
const {execFileSync}=require('node:child_process');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const out=process.env.FRAMEWORK_PARITY_DIR||path.join(root,'hosted','dist-parity');
const origin=process.env.STUDIO_URL||'http://127.0.0.1:8080';
const version='3.4.7';
const bundle=path.join(root,'hosted','dist','framework',version);
const requireEditor=createRequire(path.join(root,'editor','package.json'));
const moduleUrl=p=>pathToFileURL(path.join(root,'editor',p)).href;
const fixtures=[
 {id:'typography',source:'<div class="layout layout--col"><span class="title">Daily brief</span><span class="value">21°C</span><span class="label">Living room</span><span class="description">Updated at 09:00</span></div><div class="title_bar"><span class="title">Home</span><span class="instance">Today</span></div>'},
 {id:'clamp',source:'<div class="layout layout--col"><div style="width:100px;max-width:100px"><span id="probe" data-clamp="1" style="display:block;font:16px/20px Arial,sans-serif">A very long title that must fit inside this narrow area with an ellipsis</span></div><span class="label">Text clamping</span></div>'},
 {id:'table',source:'<div class="layout layout--col"><table class="table"><thead><tr><th>Room</th><th>Temp</th></tr></thead><tbody><tr><td>Kitchen</td><td>20°C</td></tr><tr><td>Bedroom</td><td>18°C</td></tr></tbody></table></div>'},
 {id:'progress',source:'<div class="layout layout--col"><span class="title">Daily target</span><div class="progress-bar"><div class="content"><span class="label">Progress</span><span class="value value--xxsmall">65%</span></div><div class="track"><div class="fill" style="width:65%"></div></div></div><span class="label md:label--large">Responsive label</span></div>'}
];
// Cover all four layouts, both orientations, all grayscale depths and each
// Studio profile, without the cost of a full Cartesian product.
const matrix=[
 ['og','landscape',2,'full',0],['og','landscape',1,'half_vertical',1],
 ['og','portrait',2,'half_horizontal',2],['og','portrait',4,'quadrant',3],
 ['compact','landscape',1,'full',1],['compact','portrait',2,'quadrant',0],
 ['compact','landscape',4,'half_horizontal',3],['compact','portrait',1,'half_vertical',2],
 ['large','landscape',4,'full',3],['large','portrait',2,'quadrant',1],
 ['hd','landscape',4,'half_horizontal',0],['hd','portrait',1,'half_vertical',2],
];
const shell=body=>'<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fff}</style></head><body>'+body+'</body></html>';
async function settle(page){
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled([...document.images].map(i=>i.decode()));});
}
async function metrics(page){
 return page.evaluate(()=>{
  const box=selector=>{const r=document.querySelector(selector)?.getBoundingClientRect();return r?{width:r.width,height:r.height,x:r.x,y:r.y}:null;};
  return {screen:box('.screen'),view:box('.view'),text:document.body.innerText,probe:document.querySelector('#probe')?.textContent??null};
 });
}
function comparePixels(a,b,width,height){
 const native=process.env.IMAGEMAGICK_BIN||'convert';
 const rgba=png=>execFileSync(native,['png:-','-alpha','off','-depth','8','rgb:-'],{input:png,maxBuffer:width*height*3+65536,timeout:15000});
 const x=rgba(a),y=rgba(b);assert.equal(x.length,width*height*3);assert.equal(x.length,y.length);
 let changed=0,error=0;
 for(let i=0;i<x.length;i+=3){const d=Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]));if(d)changed++;error+=d;}
 return {changedPixels:changed,totalPixels:width*height,percent:changed/(width*height)*100,meanAbsoluteMaxChannelError:error/(width*height)};
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const css=gunzipSync(await fs.readFile(path.join(bundle,'plugins.css.gz'))).toString();
 const js=await fs.readFile(path.join(bundle,'plugins.min.js'),'utf8');
 const manifest=JSON.parse(await fs.readFile(path.join(bundle,'manifest.json'),'utf8'));
 const {deviceProfile,slotDimensions}=await import(moduleUrl('display-profiles.mjs'));
 const {renderEinkPng}=await import(moduleUrl('eink-magick.mjs'));
 const {initializeImageMagick}=await import(pathToFileURL(requireEditor.resolve('@imagemagick/magick-wasm')).href);
 await initializeImageMagick(await fs.readFile(requireEditor.resolve('@imagemagick/magick-wasm/magick.wasm')));
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({deviceScaleFactor:1,serviceWorkers:'block'});
 // Serve only test modules from the checkout, not from deployed PWA assets.
 const modules=new Set(['framework.mjs','framework-runtime.mjs']);
 await context.route(origin+'/parity-harness.html',route=>route.fulfill({contentType:'text/html',body:shell('')}));
 await context.route(origin+'/__parity/**',async route=>{
  const name=new URL(route.request().url()).pathname.split('/').pop();
  if(name==='index.html')return route.fulfill({contentType:'text/html',body:shell('')});
  if(!modules.has(name))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await fs.readFile(path.join(root,'editor',name),'utf8')});
 });
 const results=[];
 try{
  for(const [id,orientation,depth,size,index] of matrix){
   const profile=deviceProfile(id,orientation,depth),layout={key:size,...slotDimensions(profile,size)};
   const {width,height}=layout;
   const fixture=fixtures[index],runtime=index===1; // runtime-specific clamp fixture
   const key=[id,orientation,depth,size,fixture.id].join('-');
   const row={key,profile,layout,fixture:fixture.id,runtime,status:'error'};
   results.push(row);
   const reference=await context.newPage(),studio=await context.newPage();
   try{
    await Promise.all([reference.setViewportSize({width,height}),studio.setViewportSize({width,height})]);
    // Independent reference uses explicit screen/view hierarchy and native slot
    // dimensions; this is a single-slot reference, not an actual mashup screen.
    const screenClass='screen screen--og screen--'+depth+'bit'+(orientation==='portrait'?' screen--portrait':'');
    const referenceBody='<div class="'+screenClass+'" style="width:'+width+'px!important;height:'+height+'px!important;padding:0!important"><div class="view view--'+size+'" style="width:100%!important;height:100%!important">'+fixture.source+'</div></div>';
    await reference.setContent(shell(referenceBody));
    await reference.evaluate(css=>{const style=document.createElement('style');style.textContent=css;document.head.prepend(style);},css);
    if(runtime){
     await reference.evaluate(()=>{window.__TRMNL_FRAMEWORK_BUILD__=true;window.__TRMNL_FRAMEWORK_PARENT_TERMINALIZE__=false;});
     await reference.addScriptTag({content:js});
     await settle(reference);await reference.evaluate(()=>window.terminalize());
     assert.equal(await reference.evaluate(()=>window.TRMNL_PLUGINS_READY),true);
    }
    await settle(reference);
    await studio.goto(origin+'/parity-harness.html');
    const result=await studio.evaluate(async ({source,profile,layout,runtime,css,version})=>{
     const {frameworkDocument}=await import('/__parity/framework.mjs');
     const {runFrameworkRuntime}=await import('/__parity/framework-runtime.mjs');
     const url=URL.createObjectURL(new Blob([css],{type:'text/css'}));
     const markup=frameworkDocument('<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fff}</style></head><body>'+source+'</body></html>',version,profile,layout,undefined,url);
     return await runFrameworkRuntime(markup,layout,{version,local:true,runtime,asset:{url}},new AbortController().signal);
    },{source:fixture.source,profile,layout,runtime,css,version});
    // Keep the same page/blob origin. Only static returned markup is rendered.
    await studio.setContent(result.html);
    await settle(studio);
    assert.equal(await studio.locator('link[data-studio-framework]').evaluate(el=>Boolean(el.sheet)),true);
    row.reference=await metrics(reference);row.studio=await metrics(studio);
    assert.ok(row.reference.screen&&row.studio.screen,'Screen wrapper missing');
    assert.ok(row.studio.text.trim().length>0,'Studio render blank');
    assert.equal(Math.round(row.studio.screen.width),width);
    assert.equal(Math.round(row.studio.screen.height),height);
    const a=await reference.screenshot({animations:'disabled'}),b=await studio.screenshot({animations:'disabled'});
    const refPng=renderEinkPng(new Uint8Array(a),false,depth),studioPng=renderEinkPng(new Uint8Array(b),false,depth);
    assert.equal(studioPng[24],depth);assert.equal(studioPng[25],0);
    await Promise.all([fs.writeFile(path.join(out,key+'-reference.png'),refPng),fs.writeFile(path.join(out,key+'-studio.png'),studioPng)]);
    row.pixelDiff=comparePixels(refPng,studioPng,width,height);
    row.status=row.pixelDiff.changedPixels===0?'exact':'difference';
    if(runtime&&row.reference.probe!==row.studio.probe)row.runtimeTextMismatch=true;
    console.log(key+': '+row.status+' · '+row.pixelDiff.percent.toFixed(3)+'% different');
   }catch(error){row.error=String(error.message??error);console.error(key+': '+row.error);}
   finally{await reference.close();await studio.close();}
  }
 }finally{await browser.close();await fs.writeFile(path.join(out,'report.json'),JSON.stringify({version,browser:'Chromium',deviceScaleFactor:1,manifest,method:'Direct official CSS/runtime vs Studio document preparation; identical Chromium screenshot and WASM quantization. Not the html-to-image capture pipeline or physical hardware.',results},null,2));}
 assert.equal(results.filter(r=>r.status==='error').length,0,'Structural parity harness failures; inspect report.json');
 // Pixel differences are reported rather than enforcing an uncalibrated threshold.
})().catch(error=>{console.error(error);process.exitCode=1;});
