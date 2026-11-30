// Extract literal CSS class selectors, including escaped responsive modifiers.
const decode=value=>value.replace(/\\([0-9a-f]{1,6})(?:\r\n|[ \t\r\n\f])?|\\([^\r\n])/gi,(_,hex,char)=>hex?String.fromCodePoint(Math.min(0x10ffff,parseInt(hex,16))||0xfffd):char);
export function extractFrameworkClasses(css){
 const found=new Set();
 let start=0,quote='',comment=false,paren=0,bracket=0;
 for(let i=0;i<css.length;i++){
  const c=css[i],next=css[i+1];
  if(comment){if(c==='*'&&next==='/'){comment=false;i++;}continue;}
  if(c==='\\'){i++;continue;}
  if(quote){if(c===quote)quote='';continue;}
  if(c==='/'&&next==='*'){comment=true;i++;continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='('){paren++;continue;}if(c===')'){paren=Math.max(0,paren-1);continue;}
  if(c==='['){bracket++;continue;}if(c===']'){bracket=Math.max(0,bracket-1);continue;}
  if(paren||bracket)continue;
  if(c==='{' ){
   const selector=css.slice(start,i).replace(/\/\*[\s\S]*?\*\//g,'').trim();
   if(!selector.startsWith('@')){
    // Strip quoted attribute values so ".class" inside a string is not indexed.
    const clean=selector.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,'');
    const re=/\.((?:\\[0-9a-f]{1,6}(?:\r\n|[ \t\r\n\f])?|\\[^\r\n]|[\w-])+)/gi;
    for(const m of clean.matchAll(re)){const name=decode(m[1]);if(/^[\w-][\w:!/%.[\]()+-]{0,159}$/.test(name))found.add(name);}
   }
   start=i+1;
  }else if(c===';'||c==='}')start=i+1;
 }
 return [...found].sort();
}
const groups=[
 ['title_bar','Screen title bar','title_bar'],['progress-bar','Progress indicator','progress'],['progress-dots','Discrete progress steps','progress'],
 ['title','Heading typography','title'],['value','Prominent numeric/text value','value'],['label','Caption or status text','label'],['description','Supporting text','description'],
 ['layout','Primary view layout','layout'],['flex','Flexbox alignment and direction','flex'],['grid','Grid arrangement','grid'],['gap','Container spacing','gap'],
 ['item','List item','item'],['table','Tabular data','table'],['divider','Visual separator','divider'],['image','Image fitting and display','image'],
 ['w','Width utility','size'],['h','Height utility','size'],['min-w','Minimum width','size'],['max-w','Maximum width','size'],['min-h','Minimum height','size'],['max-h','Maximum height','size'],
 ['text','Text utility','text_size'],['screen','Device screen context','screen'],['view','Plugin slot wrapper','view'],
];
export function describeClass(label,version){
 const parts=label.split(':'),base=parts.pop();
 const group=groups.find(([prefix])=>base===prefix||base.startsWith(prefix+'--'));
 const responsive=parts.length?' · '+parts.join(' / ')+' variant':'';
 return {label,type:'class',detail:(group?.[1]??'Framework CSS class')+responsive,info:'TRMNL '+version+' · '+(group?.[1]??'Present in the bundled stylesheet')+(responsive?'. Conditional variant: '+parts.join(', '):'')+'\nDocs: https://trmnl.com/framework/docs/3.4/'+(group?.[2]??'responsive')+'/'};
}
export function classOptions(index,token,existing,version,limit=200){
 const prefix=token.toLowerCase(),used=new Set(existing);
 // Preserve the modifier chain. Do not synthesize variants absent from the stylesheet.
 const matches=[];
 for(const label of index){if(used.has(label)||!label.toLowerCase().startsWith(prefix))continue;matches.push(label);}
 matches.sort((a,b)=>Number(a.includes(':'))-Number(b.includes(':'))||a.length-b.length||a.localeCompare(b));
 return matches.slice(0,limit).map(label=>describeClass(label,version));
}
// Detect literal quoted class attributes across lines; do not enter Blade expressions.
export function classAttributeContext(before,after=''){
 const match=before.match(/(?:^|[\s<])class\s*=\s*(["'])([^"'<>]*)$/s);
 if(!match||/\{\{|@(?:class|if|php)\b/.test(match[2]))return null;
 const value=match[2],token=value.match(/[^\s]*$/)?.[0]??'';
 const remainder=after.match(/^[^\s"'<>]*/)?.[0]??'';
 return {token,fromOffset:token.length,toOffset:remainder.length,existing:value.slice(0,value.length-token.length).trim().split(/\s+/).filter(Boolean)};
}
