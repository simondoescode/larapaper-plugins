// Keep diagnostics bounded and plain-text; never execute or insert inspected HTML.
export function normalizeRenderError(detail,{fixture,template,shared,jsonPosition}={}){
 const stage=detail?.stage??(detail?.editor==='data'?'fixture':detail?.editor?'blade':'request');
 const line=Number.isSafeInteger(detail?.line)&&detail.line>0?detail.line:null;
 const location=detail?.editor==='data'&&!line&&jsonPosition?jsonPosition:{line};
 return {message:String(detail?.error??'The preview could not render this layout.').slice(0,4000),
  file:detail?.editor==='data'?fixture:detail?.editor==='blade'?template:detail?.editor==='shared'?shared:null,
  stage,exception:typeof detail?.exception==='string'?detail.exception.slice(0,100):null,
  compiledLine:Number.isSafeInteger(detail?.compiled_line)&&detail.compiled_line>0?detail.compiled_line:null,
  mapping:detail?.mapping??null,...location};
}
export function sourceExcerpt(source,line,radius=3){
 if(typeof source!=='string'||!Number.isSafeInteger(line)||line<1)return [];
 const lines=source.split(/\r?\n/);if(line>lines.length)return [];
 return lines.slice(Math.max(0,line-radius-1),line+radius).map((text,i)=>({number:Math.max(0,line-radius-1)+i+1,text,active:Math.max(0,line-radius-1)+i+1===line}));
}
export function debugSnapshot(html,limit=250000){
 if(typeof html!=='string')return null;
 return {html:html.slice(0,limit),characters:html.length,truncated:html.length>limit};
}
export function matchingLines(text,query,limit=200){
 const rows=text.split('\n');const q=query.trim().toLowerCase();
 return rows.map((text,i)=>({number:i+1,text})).filter(row=>!q||row.text.toLowerCase().includes(q)).slice(0,limit);
}
