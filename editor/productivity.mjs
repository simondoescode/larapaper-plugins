export function findMatches(files,drafts,query,caseSensitive=false,limit=500) {
    if(!query || query.includes('\n') || query.includes('\r'))return {matches:[],truncated:false};
    const needle=caseSensitive?query:query.toLowerCase(),matches=[];
    for(const file of files) {
        const source=(drafts[file.id]?.text??file.text??'').replace(/\r\n?/g,'\n');
        const lines=source.split('\n');
        for(let i=0;i<lines.length;i++){
            const line=lines[i], haystack=caseSensitive?line:line.toLowerCase();
            let offset=0;
            while((offset=haystack.indexOf(needle,offset))!==-1){
                if(matches.length>=limit)return {matches,truncated:true};
                matches.push({file,line:i+1,column:offset,excerpt:line.slice(Math.max(0,offset-50),offset+query.length+90)});
                offset+=needle.length;
            }
        }
    }
    return {matches,truncated:false};
}
export function replaceLiteral(source,query,replacement,caseSensitive=false) {
    if(!query||/[\r\n]/.test(query))return source;
    const escaped=query.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
    return source.replace(new RegExp(escaped,caseSensitive?'g':'gi'),()=>replacement);
}
export function rememberTab(tabs,view,section) {
    const next={plugin:view.plugin,sample:view.sample,size:view.size,section,label:view.sampleLabel.split(' · ')[0]};
    return tabs.some(t=>t.plugin===view.plugin)?tabs.map(t=>t.plugin===view.plugin?next:t):[...tabs,next];
}
export const assetTypes={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml',woff2:'font/woff2',woff:'font/woff'};
export function assetType(name) {return assetTypes[name.split('.').at(-1).toLowerCase()]??null;}
export function assetSnippet(asset) {
    const mime=assetType(asset.name);
    if(!mime || !asset.url.startsWith('data:'+mime+';base64,') || !/^data:[a-z0-9+./-]+;base64,[a-zA-Z0-9+/=]+$/.test(asset.url))throw new Error('Invalid asset data.');
    const name=asset.name.replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,60)||'asset';
    if(mime.startsWith('font/'))return '<style>\n@font-face { font-family: "asset-'+name+'"; src: url("'+asset.url+'") format("'+(mime.endsWith('woff2')?'woff2':'woff')+'"); }\n</style>';
    return '<img src="'+asset.url+'" alt="" style="max-width:100%;height:auto">';
}
