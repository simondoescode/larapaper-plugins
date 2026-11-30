export const studioName='LaraPaper Studio';
export const layoutKey='larapaper-studio-layout-v1';
export const defaults={share:50,focus:'workbench',density:'compact'};
export function studioLayout(value){
    let parsed;
    try{parsed=JSON.parse(value??'null');}catch{}
    return {
        share:Number.isFinite(parsed?.share)?Math.min(65,Math.max(30,Math.round(parsed.share))):defaults.share,
        focus:['workbench','code','preview'].includes(parsed?.focus)?parsed.focus:defaults.focus,
        density:['compact','comfortable'].includes(parsed?.density)?parsed.density:defaults.density,
    };
}
// The explorer describes actual loaded files, not fabricated layout variants.
// Fallback layouts share a Blade file; show it only once.
export function explorerFiles(view,plugin){
    if(!view||view.plugin!==plugin.key)return [];
    const entries=[],seen=new Set();
    for(const layout of view.layouts){
        if(seen.has(layout.template))continue;
        seen.add(layout.template);
        entries.push({id:layout.template,name:layout.template.split('/').at(-1),section:'blade',sample:view.sample,size:layout.key,kind:'blade'});
    }
    for(const section of view.sections){
        if(['blade','data'].includes(section.key))continue;
        for(const file of section.files){
            if(file.text===null||file.id.endsWith('/sample-settings'))continue;
            entries.push({id:file.id,name:file.name,section:section.key,sample:view.sample,size:view.size,kind:section.key});
        }
    }
    for(const state of plugin.states){
        const current=state.sample===view.sample?view.sections.find(s=>s.key==='data')?.files[0]:null;
        const name=current?.name??state.sample.split('/').at(-1)+'.json';
        entries.push({id:current?.id??plugin.key+'/fixtures/'+name,name,section:'data',sample:state.sample,size:view.size,kind:'data'});
    }
    return entries;
}

// Persist only file identities and preview context, never source contents.
export function fileTabKey(scope){return 'larapaper-studio-files-v1:'+scope;}
export function restoreFileTabs(value){
    let parsed;try{parsed=JSON.parse(value??'[]');}catch{return [];}
    if(!Array.isArray(parsed))return [];
    return parsed.filter(t=>t&&typeof t.id==='string'&&typeof t.sample==='string'&&typeof t.size==='string').slice(0,100).map(({id,sample,size})=>({id,sample,size}));
}
export function reconcileFileTabs(tabs,catalog){
    const files=new Map(catalog.flatMap(p=>(p.files??[]).map(f=>[f.id,{...f,plugin:p.key}])));
    const seen=new Set();
    return tabs.flatMap(t=>{
        const file=files.get(t.id);
        if(!file||seen.has(t.id))return [];
        seen.add(t.id);
        const plugin=catalog.find(p=>p.key===file.plugin);
        const sample=file.section==='data'?file.sample:plugin.states.some(s=>s.sample===t.sample)?t.sample:file.sample;
        const size=file.section==='blade'&&file.size!=='full'?file.size:['full','half_horizontal','half_vertical','quadrant'].includes(t.size)?t.size:'full';
        return [{...file,sample,size:file.section==='blade'&&file.size==='full'&&size!=='full'&&plugin.files.some(f=>f.section==='blade'&&f.size===size)?'full':size}];
    });
}
export function rememberFileTab(tabs,file){
    if(!file)return tabs;
    return tabs.some(t=>t.id===file.id)?tabs.map(t=>t.id===file.id?file:t):[...tabs,file].slice(-100);
}
export function currentFile(view,section,id){
    const files=view?.sections.find(s=>s.key===section)?.files??[];
    const file=files.find(f=>f.id===id)??files[0];
    if(!file)return null;
    return {id:file.id,name:file.name,plugin:view.plugin,section,kind:section,sample:view.sample,size:view.size};
}
export function closeFileTab(tabs,id,active){
    const index=tabs.findIndex(t=>t.id===id);
    const remaining=tabs.filter(t=>t.id!==id);
    return {remaining,next:id===active?remaining[Math.min(index,remaining.length-1)]??null:undefined};
}

export const panelKey='larapaper-studio-panel-v1';
export const panelNames=['problems','output','transform','tests'];
export function clampPanelHeight(value){return Number.isFinite(value)?Math.min(70,Math.max(20,Math.round(value))):36;}
export function panelLayout(value){
    let parsed;try{parsed=JSON.parse(value??'null');}catch{}
    return {open:parsed?.open===true,tab:panelNames.includes(parsed?.tab)?parsed.tab:'problems',height:clampPanelHeight(parsed?.height)};
}
export function appendRenderOutput(log,key,report,at){
    if(report.pending)return log;
    const entry={key,sample:report.sample,at,error:Boolean(report.error),message:report.error?.message??'Rendered successfully.'};
    return [...log,entry].slice(-100);
}

export const studioShortcuts=[
 ['Ctrl / Command + K','Command palette'],
 ['Ctrl / Command + P','Quick open file'],
 ['Ctrl / Command + Shift + P','Command palette'],
 ['Ctrl / Command + Shift + F','Find in workspace'],
 ['Ctrl / Command + S','Save active file'],
 ['Ctrl / Command + B','Toggle sidebar'],
 ['Ctrl / Command + Backtick','Toggle developer panel'],
 ['Alt + Page Up / Down','Previous / next file tab'],
];
export function shortcutAction(e){
 if(e.defaultPrevented||e.isComposing||e.repeat)return null;
 const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
 if(e.altKey&&!mod&&!e.shiftKey&&['pageup','pagedown'].includes(key))return key==='pageup'?'previous':'next';
 if(!mod||e.altKey)return null;
 if(key==='p')return e.shiftKey?'commands':'files';
 if(key==='k'&&!e.shiftKey)return 'commands';
 if(key==='f'&&e.shiftKey)return 'search';
 if(key==='s'&&!e.shiftKey)return 'save';
 if(key==='b'&&!e.shiftKey)return 'sidebar';
 if(key.charCodeAt(0)===96&&!e.shiftKey)return 'panel';
 return null;
}
export function adjacentFile(tabs,active,direction){
 if(!tabs.length)return null;
 const index=tabs.findIndex(t=>t.id===active);
 return tabs[index<0?(direction<0?tabs.length-1:0):(index+direction+tabs.length)%tabs.length];
}
