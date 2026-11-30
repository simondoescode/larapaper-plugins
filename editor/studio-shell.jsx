import {useEffect,useRef} from 'react';
import {Box,Button,IconButton,Stack,Tooltip,Typography} from '@mui/material';
import {X,FileCode,Braces,FileJson,Layers,Image,Blocks,Files,Search,ShieldCheck,FlaskConical,Monitor,Sun,Moon,PanelLeft,PanelRight,PanelsTopLeft,Code2,WifiOff,CheckCircle2,AlertCircle,Command,Settings2} from 'lucide-react';

export function StudioMark({size=24}){
    return <Box component="svg" viewBox="0 0 32 32" aria-hidden="true" sx={{width:size,height:size,flexShrink:0,display:'block'}}>
        <rect width="32" height="32" rx="5" fill="#bd521c"/>
        <path fill="#fff" d="M12 7H9v3H6v4H3v4h3v4h3v3h3v-4H9v-4H6v-2h3v-4h3z M20 7h3v3h3v4h3v4h-3v4h-3v3h-3v-4h3v-4h3v-2h-3v-4h-3z M17 9h3l-5 14h-3z"/>
    </Box>;
}
export function ActivityRail({open,activeView,onExplorer,onSearch,onAssets,onComponents,onData,onValidate,onPlayground,onPreview,onTheme,dark,hasView,onSettings}){
    const items=[
        [Files,'Explorer',onExplorer,open&&activeView==='explorer',false],
        [Search,'Find in workspace',onSearch,open&&activeView==='search',!hasView],
        [Image,'Assets',onAssets,open&&activeView==='assets',!hasView],
        [Blocks,'Components',onComponents,open&&activeView==='components',!hasView],
        [Braces,'Data explorer',onData,open&&activeView==='data',!hasView],
        [FlaskConical,'Transform playground',onPlayground,false,!hasView],
        [ShieldCheck,'Validate plugin',onValidate,false,!hasView],
        [Monitor,'Focus preview',onPreview,false,!hasView],
    ];
    return <Box component="nav" className="studio-rail" aria-label="Studio activity">
        <StudioMark size={26}/>
        <Stack spacing={0.25} sx={{width:'100%',mt:1}}>
            {items.map(([Icon,label,action,selected,disabled])=><Tooltip title={label} placement="right" key={label}><span><IconButton className={'rail-action'+(selected?' is-active':'')} aria-label={label} aria-pressed={['Explorer','Find in workspace','Assets','Components','Data explorer'].includes(label)?selected:undefined} disabled={disabled} onClick={action}><Icon size={20}/></IconButton></span></Tooltip>)}
        </Stack>
        <Box sx={{flex:1}}/>
        <Tooltip title={dark?'Paper Light':'Midnight Ink'} placement="right"><IconButton className="rail-action" aria-label="Switch Studio theme" onClick={onTheme}>{dark?<Sun size={19}/>:<Moon size={19}/>}</IconButton></Tooltip>
        <Tooltip title="Studio settings" placement="right"><IconButton className="rail-action" aria-label="Studio settings" onClick={onSettings}><Settings2 size={19}/></IconButton></Tooltip>
    </Box>;
}
export function LayoutControls({focus,onChange}){
    return <Stack direction="row" spacing={0} className="studio-layout-controls">
        {[[PanelsTopLeft,'workbench','Workbench'],[Code2,'code','Code only'],[Monitor,'preview','Display only']].map(([Icon,value,label])=><Tooltip title={label} key={value}><IconButton size="small" aria-label={label} aria-pressed={focus===value} onClick={()=>onChange(value)} sx={{color:focus===value?'primary.main':'text.secondary'}}><Icon size={17}/></IconButton></Tooltip>)}
    </Stack>;
}
export function MobileNav({active,onChange,onFiles}){
    return <Box component="nav" className="studio-mobile-nav" aria-label="Mobile workspace">
        {[[Files,'files','Files'],[Code2,'code','Code'],[Monitor,'preview','Preview']].map(([Icon,value,label])=><Button key={value} color={active===value?'primary':'inherit'} aria-pressed={active===value} onClick={value==='files'?onFiles:()=>onChange(value)} startIcon={<Icon size={18}/>} sx={{flex:1,minHeight:46}}>{label}</Button>)}
    </Box>;
}
export function StudioStatus({view,model,report,online,isHosted,folder,version,tab,onProblems}){
    const dirty=Object.keys(model.drafts).length;
    const pending=Object.values(model.saves).some(s=>s.pending);
    const failed=Object.values(model.saves).some(s=>s.error||s.conflict);
    const saveLabel=pending?'Saving…':failed?'Save needs attention':dirty?dirty+' unsaved file'+(dirty===1?'':'s'):'No unsaved files';
    const language=view?.sections.find(s=>s.key===tab)?.files[0]?.language;
    return <Box component="footer" className="studio-status" aria-label="Workspace status">
        <span>{folder?'Local folder':isHosted?'Browser workspace':'Local preview'}</span>
        <span role="status" className={dirty||failed?'studio-dirty':''}>{saveLabel}</span>
        {view&&<Button color="inherit" size="small" onClick={onProblems} sx={{minWidth:0,p:0,fontSize:'inherit'}}>{report?.error?<AlertCircle size={13}/>:<CheckCircle2 size={13}/>}<span>{report?.error?'Preview error':report?.pending?'Rendering…':'Preview ready'}</span></Button>}
        <Box sx={{flex:1}}/>
        {!online&&<span><WifiOff size={13}/> Offline</span>}
        {language&&<span className="studio-desktop-status">{({blade:'Blade',data:'JSON',settings:'YAML',transform:'JavaScript'})[language]??language}</span>}
        <span>v{version}</span>
    </Box>;
}

export function FileTabs({tabs,active,drafts,loading,onOpen,onClose}){
    const strip=useRef(null);
    useEffect(()=>{const selected=strip.current?.querySelector('.studio-file-tab.active');if(selected){const parent=strip.current;if(selected.offsetLeft<parent.scrollLeft)parent.scrollLeft=selected.offsetLeft;else if(selected.offsetLeft+selected.offsetWidth>parent.scrollLeft+parent.clientWidth)parent.scrollLeft=selected.offsetLeft+selected.offsetWidth-parent.clientWidth;}},[active,tabs.length]);
    return <Box ref={strip} className="studio-file-tabs" role="group" aria-label="Open files">
        {tabs.map(t=>{
            const Icon=({blade:FileCode,data:Braces,settings:Settings2,shared:Layers,transform:FileJson})[t.kind]??FileCode;
            const duplicate=tabs.some(other=>other.id!==t.id&&other.name===t.name);
            const dirty=Boolean(drafts[t.id]);
            return <Box key={t.id} className={'studio-file-tab'+(active===t.id?' active':'')} title={t.id}>
                <Button className="studio-file-tab-open" size="small" color="inherit" disabled={loading} aria-label={'Switch to '+t.id} aria-current={active===t.id?'page':undefined} onClick={()=>onOpen(t)} startIcon={<Icon size={15} className={'studio-file-icon file-'+t.kind}/>}>
                    <span>{t.name}</span>{duplicate&&<small>{t.plugin}</small>}{dirty&&<span aria-label="Unsaved" className="studio-tab-dirty">●</span>}
                </Button>
                <IconButton size="small" aria-label={'Close '+t.id} disabled={loading} onClick={()=>onClose(t)}><X size={13}/></IconButton>
            </Box>;
        })}
    </Box>;
}
