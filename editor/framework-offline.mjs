export const offlineFrameworkVersions=['3.4.7'];
export function offlineFrameworkAsset(version,href){
    return offlineFrameworkVersions.includes(version)?new URL('framework/'+version+'/plugins.css.gz',href).href:null;
}
// Share the decompression across concurrent slots. No decompression at app startup.
const pending=new Map();
export async function loadOfflineFramework(version,href,fetcher=globalThis.fetch){
    const url=offlineFrameworkAsset(version,href);
    if(!url)throw Error('No bundled framework for this version.');
    if(!pending.has(url)){
        const work=(async()=>{
            const response=await fetcher(url);
            if(!response.ok||!response.body)throw Error('Local framework bundle unavailable.');
            const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
            const blob=await new Response(stream,{headers:{'Content-Type':'text/css'}}).blob();
            if(!blob.size)throw Error('Empty framework stylesheet.');
            return URL.createObjectURL(blob);
        })();
        pending.set(url,work);
        work.catch(()=>pending.delete(url));
    }
    return pending.get(url);
}
