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
