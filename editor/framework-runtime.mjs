// Only the bundled upstream runtime and the fixed bridge receive a fresh nonce.
export function runtimeSupported(context){return context.local&&context.version==='3.4.7';}
export function runtimeCsp(nonce){
 if(!/^[a-f0-9]{32}$/.test(nonce))throw Error('Invalid runtime nonce');
 return "default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
}
export function acceptRuntimeMessage(event,source,nonce){
 const data=event.data;
 return event.source===source&&event.origin==='null'&&data?.type==='studio-framework-runtime'&&data.nonce===nonce&&typeof data.ok==='boolean'&&(data.ok?typeof data.body==='string'&&data.body.length<=4_000_000:typeof data.error==='string');
}
const cache=new Map();
async function loadAssets(context){
 if(!runtimeSupported(context)||!context.asset?.url)throw Error('Local framework assets are not ready.');
 const jsUrl=new URL('framework/'+context.version+'/plugins.min.js',location.href).href;
 const key=context.asset.url+'|'+jsUrl;
 if(!cache.has(key)){
  const work=Promise.all([context.asset.url,jsUrl].map(async url=>{
   const response=await fetch(url);if(!response.ok)throw Error('Framework runtime asset unavailable.');
   return response.text();
  })).then(([css,js])=>{
   if(!css||!js.includes('terminalize')||/<\/(?:style|script)\b/i.test(css)||/<\/script\b/i.test(js))throw Error('Unexpected framework asset content.');
   return {css,js};
  });
  cache.set(key,work);work.catch(()=>cache.delete(key));
 }
 return cache.get(key);
}
// Remove executable, navigation and embedding nodes. CSP is the primary execution boundary,
// not this sanitizer. The static result is also sanitized before handing it to capture.
export function stripRuntimeMarkup(doc){
 doc.querySelectorAll('script,iframe,frame,frameset,object,embed,base,meta[http-equiv],form,template,portal,link').forEach(n=>n.remove());
 for(const el of doc.querySelectorAll('*')){
  for(const a of [...el.attributes]){
   if(/^on/i.test(a.name)||['nonce','srcdoc','autofocus','ping'].includes(a.name.toLowerCase()))el.removeAttribute(a.name);
   else if(['href','src','xlink:href','action','formaction'].includes(a.name.toLowerCase())&&/^\s*javascript:/i.test(a.value))el.removeAttribute(a.name);
  }
 }
 return doc;
}
// This bridge is static authored code, never constructed from plugin content.
function bridge(nonce){
 return '('+function(nonce){
  // Upstream's own documented test/host switch disables its automatic pass.
  window.__TRMNL_FRAMEWORK_BUILD__=true;
  window.__TRMNL_FRAMEWORK_PARENT_TERMINALIZE__=false;
  let stats=null;
  window.addEventListener('trmnl:terminalize:stats',event=>{stats=event.detail;});
  window.addEventListener('load',async()=>{
   try{
    await document.fonts?.ready;
    if(typeof window.terminalize!=='function')throw Error('Official terminalize function unavailable.');
    await window.terminalize();
    if(!stats||window.TRMNL_PLUGINS_READY!==true)throw Error('Official runtime did not settle.');
    if(stats.errors?.length)throw Error('Runtime engine errors: '+stats.errors.map(e=>e.engine+': '+e.message).join('; ').slice(0,800));
    parent.postMessage({type:'studio-framework-runtime',nonce,ok:true,body:document.body.innerHTML,engines:Number(stats.engineCount)||0},'*');
   }catch(error){parent.postMessage({type:'studio-framework-runtime',nonce,ok:false,error:String(error.message??error).slice(0,1000)},'*');}
  },{once:true});
 }.toString()+')('+JSON.stringify(nonce)+');';
}
export async function runFrameworkRuntime(markup,layout,context,signal){
 if(!context.runtime)return {html:markup,engines:0};
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 if(markup.length>2_000_000)throw Error('Runtime markup exceeds 2 MB.');
 const {css,js}=await loadAssets(context);
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 const parser=new DOMParser();
 const original=parser.parseFromString(markup,'text/html');
 const stylesheet=original.head.querySelector('link[data-studio-framework]')?.cloneNode(true);
 const doc=stripRuntimeMarkup(parser.parseFromString(markup,'text/html'));
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content=runtimeCsp(nonce);doc.head.prepend(csp);
 const style=doc.createElement('style');style.textContent=css;csp.after(style);
 const script=source=>{const node=doc.createElement('script');node.setAttribute('nonce',nonce);node.textContent=source;return node;};
 doc.head.append(script(bridge(nonce)),script(js));
 const frame=document.createElement('iframe');
 frame.setAttribute('sandbox','allow-scripts'); // No same-origin access, forms, popups or navigation.
 frame.referrerPolicy='no-referrer';frame.title='Isolated TRMNL layout runtime';frame.tabIndex=-1;
 frame.setAttribute('aria-hidden','true');
 frame.style.cssText='position:fixed;left:0;top:0;opacity:0;z-index:-1;border:0;pointer-events:none;width:'+layout.width+'px;height:'+layout.height+'px';
 return new Promise((resolve,reject)=>{
  let done=false,timer;
  function finish(error,result){
   if(done)return;done=true;clearTimeout(timer);window.removeEventListener('message',receive);signal.removeEventListener('abort',abort);frame.remove();
   if(error)reject(error);else resolve(result);
  }
  function abort(){finish(new DOMException('Aborted','AbortError'));}
  function receive(event){
   if(!acceptRuntimeMessage(event,frame.contentWindow,nonce))return;
   const data=event.data;
   if(!data.ok)return finish(Error(data.error));
   try{
    const result=stripRuntimeMarkup(original);
    const body=stripRuntimeMarkup(parser.parseFromString('<!doctype html><html><body>'+data.body+'</body></html>','text/html'));
    result.body.replaceChildren(...body.body.childNodes);
    if(stylesheet)result.head.prepend(stylesheet);
    finish(null,{html:'<!doctype html>'+result.documentElement.outerHTML,engines:Number(data.engines)||0});
   }catch(error){finish(error);}
  }
  if(signal.aborted)return abort();
  window.addEventListener('message',receive);signal.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish(Error('TRMNL runtime timed out.')),22000);
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;document.body.append(frame);
 });
}
