export const scenarios = [
    {id:'original',label:'Original data'},
    {id:'empty',label:'Empty payload'},
    {id:'missing',label:'Missing fields'},
    {id:'nulls',label:'Null values'},
    {id:'long',label:'Long strings'},
    {id:'large',label:'Large arrays'},
    {id:'error',label:'API error payload'},
];
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function walk(value, kind, depth=0) {
    if(depth>=16) return value;
    if(Array.isArray(value)) {
        if(kind==='large' && value.length) return Array.from({length:Math.min(40,Math.max(value.length,20))},(_,i)=>walk(value[i%value.length],'original',depth+1));
        return value.slice(0,100).map(item=>walk(item,kind,depth+1));
    }
    if(record(value)) return Object.fromEntries(Object.entries(value).filter(([_,v],i)=>kind!=='missing'||i%2===0).map(([k,v])=>[k,walk(v,kind,depth+1)]));
    if(kind==='nulls') return null;
    if(kind==='long' && typeof value==='string') return (value+' — Example long display text ').repeat(5).slice(0,240);
    return value;
}
export function scenarioPayload(source,kind='original',time='') {
    if(!scenarios.some(s=>s.id===kind)) throw new Error('Unknown test scenario.');
    const parsed=JSON.parse(source);
    if(!record(parsed)&&!Array.isArray(parsed)) throw new Error('Sample data must be an object or array.');
    if(Array.isArray(parsed) && time) throw new Error('Time simulation requires an object payload to hold TRMNL metadata.');
    const metadata=record(parsed._preview)?parsed._preview:undefined;
    const payload=Array.isArray(parsed)?parsed:Object.fromEntries(Object.entries(parsed).filter(([k])=>k!=='_preview'));
    let result=kind==='empty'?(Array.isArray(payload)?[]:{}):kind==='error'?{error:'Simulated upstream API failure',status:503}:kind==='original'?payload:walk(payload,kind);
    if(metadata && !Array.isArray(result)) result={...result,_preview:metadata};
    if(time) {
        // The control explicitly uses UTC; avoid interpreting it in browser local time.
        if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)) throw new Error('Enter a valid UTC date and time.');
        const instant=new Date(time+':00Z');
        if(!Number.isFinite(instant.getTime())||instant.toISOString().slice(0,16)!==time) throw new Error('Enter a valid UTC date and time.');
        const trmnl=record(metadata?.trmnl)?metadata.trmnl:{};
        result={...result,_preview:{...metadata,trmnl:{...trmnl,system:{...(record(trmnl.system)?trmnl.system:{}),timestamp_utc:Math.floor(instant.getTime()/1000)}}}};
    }
    const text=JSON.stringify(result);
    if(new TextEncoder().encode(text).length>800000) throw new Error('Generated scenario exceeds 800 KB. Reduce the fixture size.');
    return text;
}
export function pixelDiff(before,after,threshold=0) {
    if(before.length!==after.length || !before.length || before.length%4) throw new Error('Image dimensions must match.');
    const diff=new Uint8ClampedArray(before.length);
    let changed=0, absolute=0;
    for(let i=0;i<before.length;i+=4) {
        const delta=Math.max(...[0,1,2,3].map(n=>Math.abs(before[i+n]-after[i+n])));
        absolute+=delta;
        if(delta>threshold){changed++;diff.set([220,35,45,255],i);}
        else {const v=Math.round(200+after[i]*55/255);diff.set([v,v,v,255],i);}
    }
    return {changed,total:before.length/4,percent:changed/(before.length/4)*100,meanDelta:absolute/(before.length/4),diff};
}
export function baselineKey(scope,sample,scenario,time,layout,width,height,depth,framework='standalone',device='') {
    // Preserve old standalone keys for the original default device; separate framework contexts.
    const base=[scope,sample,scenario,time,layout,width,height,depth];
    return JSON.stringify(framework==='standalone'&&!device?base:[...base,framework,device]);
}
