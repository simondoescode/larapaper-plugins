// The preview exposes the fixture as $data, with _preview metadata removed.
export function bladePath(path) {
    return '$data' + path.map(key => typeof key === 'number' ? '['+key+']' : "['"+key.replaceAll('\\','\\\\').replaceAll("'","\\'")+"']").join('');
}
export function exploreData(source, limit = 1000) {
    const data = JSON.parse(source || '{}');
    if (!data || typeof data !== 'object') throw new Error('Expected a JSON object or array.');
    const rows = [];
    let truncated = false;
    function walk(value, path) {
        for (const [key, item] of Object.entries(value)) {
            if (!path.length && key === '_preview') continue;
            if (rows.length >= limit) { truncated = true; return; }
            const next = [...path, Array.isArray(value) ? Number(key) : key];
            const type = item === null ? 'null' : Array.isArray(item) ? 'array' : typeof item;
            const group = type === 'array' || (type === 'object' && item !== null);
            rows.push({path:next, expression:bladePath(next), type, group, value:group ? Object.keys(item).length+' items' : JSON.stringify(item)});
            if (group && next.length < 20) walk(item, next);
            else if (group && Object.keys(item).length) truncated = true;
        }
    }
    walk(data, []);
    return {rows,truncated};
}
const escapeHtml = value => String(value).replace(/[&<>"'@{}]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','@':'&#64;','{':'&#123;','}':'&#125;'}[char]));
// Inline fallback styles keep these snippets usable in the standalone preview and on device.
export const components = [
    {id:'title', name:'Title bar', description:'A heading and optional instance name', fields:{title:'Dashboard',label:'Home'}, render:({title,label})=>'<div class="title_bar" style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #000;padding:6px 0"><span class="title" style="font-size:20px;font-weight:700">'+title+'</span><span class="instance">'+label+'</span></div>'},
    {id:'metric', name:'Metric', description:'A large value with a supporting label',fields:{value:'21°C',label:'Temperature'},render:({value,label})=>'<div class="item" style="display:flex;flex-direction:column;gap:4px"><span class="value" style="font-size:36px;font-weight:700">'+value+'</span><span class="label" style="font-size:14px">'+label+'</span></div>'},
    {id:'row', name:'List item', description:'Two aligned values in a row',fields:{title:'School run',value:'09:00'},render:({title,value})=>'<div class="item" style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #aaa"><span>'+title+'</span><strong>'+value+'</strong></div>'},
    {id:'grid', name:'Two-column layout',description:'A responsive pair of content areas',fields:{title:'Left',label:'Right'},render:({title,label})=>'<div class="layout" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px"><div>'+title+'</div><div>'+label+'</div></div>'},
    {id:'progress',name:'Progress bar',description:'A monochrome progress indicator',fields:{label:'Progress',value:'65'},render:({label,value})=>{const n=Math.max(0,Math.min(100,Number(value)||0));return '<div class="item"><div class="label">'+label+' · '+n+'%</div><div style="height:12px;border:1px solid #000"><div style="height:100%;background:#000;width:'+n+'%"></div></div></div>';}},
    {id:'divider',name:'Divider',description:'Separate groups of information',fields:{},render:()=>'<hr class="divider" style="border:0;border-top:1px solid #000;margin:8px 0">'},
    {id:'badge',name:'Label badge',description:'A compact status marker',fields:{label:'Online'},render:({label})=>'<span class="label" style="display:inline-block;border:1px solid #000;border-radius:4px;padding:3px 8px">'+label+'</span>'},
];
export function componentMarkup(id, values={}) {
    const component=components.find(item=>item.id===id);
    if (!component) throw new Error('Unknown component');
    return component.render(Object.fromEntries(Object.entries({...component.fields,...values}).map(([key,value])=>[key,escapeHtml(value)])));
}
