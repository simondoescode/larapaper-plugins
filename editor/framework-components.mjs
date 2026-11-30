// Original configurable snippets built from the documented TRMNL 3.4 component API.
// Text fields are escaped for HTML and Blade; enumerated modifiers are allowlisted.
const escape=value=>String(value??'').replace(/[&<>"'@{}]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','@':'&#64;','{':'&#123;','}':'&#125;'}[c]));
const field=(value,options)=>({value,options});
const size=()=>field('base',['small','base','large','xlarge','xxlarge']);
const mod=(name,value)=>value==='base'?'': ' '+name+'--'+value;
export const nativeComponents=[
 {id:'heading',name:'Title',category:'Typography',doc:'title',description:'Screen heading.',fields:{text:field('Today'),size:size()},render:v=>'<span class="title'+mod('title',v.size)+'">'+v.text+'</span>'},
 {id:'value',name:'Value',category:'Typography',doc:'value',description:'A prominent numeric or text value.',fields:{text:field('21°C'),size:size()},render:v=>'<span class="value'+mod('value',v.size)+'">'+v.text+'</span>'},
 {id:'label',name:'Label',category:'Typography',doc:'label',description:'Short caption or status chip.',fields:{text:field('Online'),style:field('base',['base','outline','filled','underline','inverted'])},render:v=>'<span class="label'+mod('label',v.style)+'">'+v.text+'</span>'},
 {id:'description',name:'Description',category:'Typography',doc:'description',description:'Supporting text.',fields:{text:field('Updated just now')},render:v=>'<span class="description">'+v.text+'</span>'},
 {id:'title-bar',name:'Title bar',category:'Structure',doc:'title_bar',description:'Place beside the layout, not inside it.',fields:{title:field('Daily brief'),instance:field('Home')},render:v=>'<div class="title_bar"><span class="title">'+v.title+'</span><span class="instance">'+v.instance+'</span></div>',outsideLayout:true},
 {id:'layout',name:'Layout',category:'Structure',doc:'layout',description:'One layout per view. Do not nest layouts.',fields:{direction:field('col',['row','col']),text:field('Content')},render:v=>'<div class="layout layout--'+v.direction+'"><span class="label">'+v.text+'</span></div>',outsideLayout:true},
 {id:'flex',name:'Flex',category:'Structure',doc:'flex',description:'Natural row or column alignment.',fields:{direction:field('row',['row','col']),first:field('Left'),second:field('Right')},render:v=>'<div class="flex flex--'+v.direction+'"><span class="label">'+v.first+'</span><span class="label">'+v.second+'</span></div>'},
 {id:'grid',name:'Grid',category:'Structure',doc:'grid',description:'Equal-width columns.',fields:{columns:field('2',['2','3','4']),text:field('Cell')},render:v=>'<div class="grid grid--cols-'+v.columns+'">'+Array.from({length:Number(v.columns)},(_,i)=>'<div><span class="label">'+v.text+' '+(i+1)+'</span></div>').join('')+'</div>'},
 {id:'divider',name:'Divider',category:'Structure',doc:'divider',description:'Horizontal separator.',fields:{},render:()=>'<div class="divider"></div>'},
 {id:'item',name:'List item',category:'Data display',doc:'item',description:'Title and supporting details.',fields:{title:field('School run'),description:field('Leave at 08:15'),label:field('Today')},render:v=>'<div class="item"><div class="meta"></div><div class="content"><span class="title title--small">'+v.title+'</span><span class="description">'+v.description+'</span><span class="label label--small">'+v.label+'</span></div></div>'},
 {id:'metric',name:'Metric',category:'Data display',doc:'item',description:'Value and label in a standard item.',fields:{value:field('21°C'),label:field('Living room')},render:v=>'<div class="item"><div class="meta"></div><div class="content"><span class="value value--small">'+v.value+'</span><span class="label">'+v.label+'</span></div></div>'},
 {id:'table',name:'Table',category:'Data display',doc:'table',description:'Two columns and two rows; no runtime table limiter.',fields:{heading:field('Room'),heading2:field('Temp'),row1:field('Kitchen'),value1:field('20°C'),row2:field('Bedroom'),value2:field('18°C')},render:v=>'<table class="table"><thead><tr><th><span class="title">'+v.heading+'</span></th><th><span class="title">'+v.heading2+'</span></th></tr></thead><tbody><tr><td>'+v.row1+'</td><td>'+v.value1+'</td></tr><tr><td>'+v.row2+'</td><td>'+v.value2+'</td></tr></tbody></table>'},
 {id:'progress',name:'Progress bar',category:'Data display',doc:'progress',description:'Completion percentage.',fields:{label:field('Daily target'),percent:field('65'),size:field('base',['xsmall','small','base','large'])},render:v=>{const n=Math.max(0,Math.min(100,Number(v.percent)||0));return '<div class="progress-bar'+mod('progress-bar',v.size)+'"><div class="content"><span class="label">'+v.label+'</span><span class="value value--xxsmall">'+n+'%</span></div><div class="track"><div class="fill" style="width:'+n+'%"></div></div></div>';}},
 {id:'dots',name:'Progress dots',category:'Data display',doc:'progress',description:'Five discrete steps.',fields:{current:field('3',['1','2','3','4','5'])},render:v=>'<div class="progress-dots"><div class="track">'+Array.from({length:5},(_,i)=>'<div class="dot'+(i+1<Number(v.current)?' dot--filled':i+1===Number(v.current)?' dot--current':'')+'"></div>').join('')+'</div></div>'}
];
export function nativeDefaults(component){return Object.fromEntries(Object.entries(component.fields).map(([k,f])=>[k,f.value]));}
export function nativeMarkup(id,values={}){
 const c=nativeComponents.find(x=>x.id===id);if(!c)throw Error('Unknown TRMNL component');
 const safe=Object.fromEntries(Object.entries(c.fields).map(([k,f])=>[k,f.options?(f.options.includes(values[k])?values[k]:f.value):escape(values[k]??f.value)]));
 return c.render(safe);
}
export function nativePreviewMarkup(component,markup){
 return component.id==='title-bar'?'<div class="layout"><span class="label">Example layout</span></div>'+markup:component.outsideLayout?markup:'<div class="layout layout--col">'+markup+'</div>';
}
