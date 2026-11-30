import {useEffect,useMemo,useRef,useState} from 'react';
import {Alert,Box,Button,Checkbox,Dialog,DialogActions,DialogContent,DialogTitle,FormControlLabel,LinearProgress,List,ListItemButton,ListItemText,Stack,TextField,Typography} from '@mui/material';
import {X,Search,Upload,Trash2,Copy} from 'lucide-react';
import {findMatches,replaceLiteral,assetType,assetSnippet} from './productivity.mjs';
import {route,fileDraft} from './workspace';
import {hosted,previewRequest} from './transport';
import {ToolSurface} from './tool-surface';

export function CommandPalette({commands,onClose,quickOpen=false}) {
    const [query,setQuery]=useState('');
    const [index,setIndex]=useState(0);
    const items=commands.filter(c=>!c.disabled && (c.label+' '+(c.keywords??'')).toLowerCase().includes(query.toLowerCase().trim()));
    const list=useRef(null);
    useEffect(()=>{list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});},[index]);
    const run=command=>{if(command){onClose();command.run();}};
    return <Dialog open fullWidth maxWidth="sm" onClose={onClose}>
        <DialogTitle>{quickOpen?'Quick open file':'Command palette'}</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth size="small" placeholder={quickOpen?'Type a file or plugin name…':'Type a command or plugin name…'} slotProps={{htmlInput:{'aria-label':quickOpen?'Find file':'Search commands'}}} value={query} onChange={e=>{setQuery(e.target.value);setIndex(0);}} onKeyDown={e=>{
            if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setIndex(i=>Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowDown'?1:-1))));}
            if(e.key==='Enter'){e.preventDefault();run(items[index]);}
        }}/>
        <List ref={list} dense role="listbox" aria-label={quickOpen?'Matching files':'Matching commands'} sx={{maxHeight:360,overflow:'auto'}}>{items.map((c,i)=><ListItemButton key={c.id} role="option" aria-selected={i===index} selected={i===index} onMouseEnter={()=>setIndex(i)} onClick={()=>run(c)}><ListItemText primary={c.label} secondary={c.hint}/></ListItemButton>)}</List>
        {!items.length&&<Typography color="text.secondary">No matching commands.</Typography>}</DialogContent>
        <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>;
}
export function WorkspaceTabs({tabs,active,drafts,onOpen,onClose}) {
    return <Stack direction="row" spacing={0.5} sx={{overflowX:'auto',flexShrink:0,borderBottom:1,borderColor:'divider',px:0,py:0}} aria-label="Open plugins">
        {tabs.map(t=><Stack key={t.plugin} direction="row" sx={{flexShrink:0,alignItems:'center',borderRadius:0,borderTop:2,borderColor:t.plugin===active?'primary.main':'transparent',bgcolor:t.plugin===active?'background.paper':'transparent'}}>
            <Button size="small" color="inherit" aria-current={t.plugin===active?'page':undefined} onClick={()=>onOpen(t)} sx={{textTransform:'none',whiteSpace:'nowrap'}}>{t.label}{Object.keys(drafts).some(id=>id.startsWith(t.plugin+'/'))?' •':''}</Button>
            <Button size="small" color="inherit" aria-label={'Close '+t.label} disabled={tabs.length===1} onClick={()=>onClose(t)} sx={{minWidth:28,p:0.5}}><X size={14}/></Button>
        </Stack>)}
    </Stack>;
}
export function GlobalSearch({model,onOpen,onClose,embedded=false,active=true}) {
    const [query,setQuery]=useState(''),[replacement,setReplacement]=useState(''),[caseSensitive,setCase]=useState(false);
    const [index,setIndex]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
    useEffect(()=>{
        if(!active)return;
        const controller=new AbortController();
        setError('');setIndex(null);
        previewRequest(route({sourceIndex:'1'}),{signal:controller.signal,cache:'no-store'}).then(async response=>{
            if(!response.ok)throw new Error('Could not read workspace sources.');
            const result=await response.json();if(!controller.signal.aborted)setIndex(result);
        }).catch(error=>{if(!controller.signal.aborted)setError(error.message);});
        return()=>controller.abort();
    },[active,model.workspace]);
    const {matches,truncated}=useMemo(()=>findMatches(index?.files??[],model.drafts,query,caseSensitive),[index,model.drafts,query,caseSensitive]);
    const matchedFiles=[...new Map(matches.filter(m=>m.file.writable&&!model.saves[m.file.id]?.pending&&!model.saves[m.file.id]?.conflict).map(m=>[m.file.id,m.file])).values()];
    function replaceAll() {
        if(!matchedFiles.length||truncated||index?.truncated)return;
        if(!window.confirm('Replace all literal matches in '+matchedFiles.length+' editable file(s)? Changes remain drafts until you save each file.'))return;
        for(const file of matchedFiles)model.edit(file,replaceLiteral(fileDraft(file,model.drafts).text,query,replacement,caseSensitive));
        setNotice('Updated '+matchedFiles.length+' file drafts. Review and save each file to persist the changes.');
    }
    return <ToolSurface embedded={embedded} title="Search workspace" onClose={onClose} maxWidth="md"><Stack spacing={1} sx={{pt:0.5}}>
            <TextField autoFocus={active} label="Find text" value={query} onChange={e=>{setQuery(e.target.value);setNotice('');}} size="small"/>
            <FormControlLabel control={<Checkbox checked={caseSensitive} onChange={e=>setCase(e.target.checked)}/>} label="Match case"/>
            <Stack direction={embedded?'column':'row'} spacing={1}><TextField fullWidth label="Replace with (literal)" value={replacement} onChange={e=>setReplacement(e.target.value)} size="small"/><Button disabled={!matchedFiles.length||truncated||index?.truncated} onClick={replaceAll}>Replace in drafts</Button></Stack>
            {!index&&!error&&<LinearProgress/>}{error&&<Alert severity="error">{error}</Alert>}{notice&&<Alert severity="info">{notice}</Alert>}
            {(truncated||index?.truncated)&&<Alert severity="warning">Search results or source index are limited. Bulk replacement is disabled; narrow the search or open files individually.</Alert>}
            <Typography variant="caption">{matches.length}{truncated?'+':''} matches · {index?.files.length??0} indexed source files · drafts included</Typography>
            <List dense sx={{maxHeight:embedded?undefined:'48vh',overflow:'auto',minWidth:0}}>{matches.map((m,i)=><ListItemButton key={m.file.id+':'+m.line+':'+m.column+':'+i} onClick={()=>{if(!embedded)onClose();onOpen(m);}}><ListItemText slotProps={{primary:{sx:{overflowWrap:'anywhere',fontSize:12}},secondary:{sx:{fontFamily:'monospace',overflowWrap:'anywhere'}}}} primary={m.file.id+':'+m.line} secondary={m.excerpt}/></ListItemButton>)}</List>
        </Stack></ToolSurface>;
}
let db;
function assetDb(){
    db??=new Promise((resolve,reject)=>{const r=indexedDB.open('larapaper-assets:'+location.pathname,1);r.onupgradeneeded=()=>r.result.createObjectStore('assets');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}).catch(e=>{db=undefined;throw e;});
    return db;
}
async function readAssets(scope){
    const d=await assetDb();return new Promise((resolve,reject)=>{const r=d.transaction('assets').objectStore('assets').get(scope);r.onsuccess=()=>resolve(r.result??[]);r.onerror=()=>reject(r.error);});
}
async function changeAssets(scope,change){
    const d=await assetDb();return new Promise((resolve,reject)=>{const tx=d.transaction('assets','readwrite'),store=tx.objectStore('assets'),r=store.get(scope);let result;r.onsuccess=()=>{try{result=change(r.result??[]);store.put(result,scope);}catch(e){reject(e);tx.abort();}};tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error??new Error('Asset storage failed.'));});
}
async function readAsset(file){
    const mime=assetType(file.name);
    if(!mime||!file.size||file.size>200000)throw new Error('Choose a supported image or WOFF font under 200 KB.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
    const asset={id:crypto.randomUUID(),name:file.name,url:'data:'+mime+';base64,'+btoa(binary),size:file.size};
    if(mime.startsWith('image/')){const img=new Image();img.src=asset.url;await img.decode();}
    else {const font=new FontFace('asset-validation','url("'+asset.url+'")');await font.load();}
    return asset;
}
export function AssetManager({plugin,onInsert,onClose,embedded=false,canInsert=true}){
    const scope=JSON.stringify([hosted?.baselineScope??'local',plugin]);
    const [assets,setAssets]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(true);
    useEffect(()=>{let live=true;readAssets(scope).then(a=>{if(live)setAssets(a);}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[scope]);
    async function upload(file){
        if(!file)return;setBusy(true);setError('');
        try{const asset=await readAsset(file);setAssets(await changeAssets(scope,old=>{if(old.length>=30||old.reduce((n,a)=>n+a.size,0)+asset.size>3000000)throw new Error('Library limit: 30 assets or 3 MB.');return [...old,asset];}));}catch(e){setError(e.message);}finally{setBusy(false);}
    }
    async function remove(asset){if(!window.confirm('Remove this asset from the library? Existing inserted code is unchanged.'))return;setBusy(true);try{setAssets(await changeAssets(scope,old=>old.filter(a=>a.id!==asset.id)));}catch(e){setError(e.message);}finally{setBusy(false);}}
    return <ToolSurface embedded={embedded} title="Asset manager" onClose={onClose} maxWidth="md"><Stack spacing={1.5}>
        <Typography color="text.secondary" variant="body2">Import local images, SVGs or WOFF fonts. Insertion embeds a portable data URL into Blade. Library files stay in this browser; inserted code is included in recipe exports.</Typography>
        <Button component="label" variant="outlined" disabled={busy} startIcon={<Upload size={16}/>}>Import asset<input hidden type="file" accept=".png,.jpg,.jpeg,.gif,.webp,.svg,.woff,.woff2" onChange={e=>{upload(e.target.files?.[0]);e.target.value='';}}/></Button>
        {busy&&<LinearProgress/>}{error&&<Alert severity="error">{error}</Alert>}
        {!assets.length&&!busy&&<Typography color="text.secondary">No assets imported yet.</Typography>}
        <Box sx={{display:'grid',gridTemplateColumns:embedded?'minmax(0,1fr)':'repeat(auto-fit,minmax(160px,1fr))',gap:1}}>
            {assets.map(a=><Stack key={a.id} spacing={1} sx={{p:1,border:1,borderColor:'divider',borderRadius:1,minWidth:0}}>
                {assetType(a.name)?.startsWith('image/')?<Box component="img" src={a.url} alt={a.name} sx={{height:80,width:'100%',objectFit:'contain',bgcolor:'#fff'}}/>:<Box sx={{height:80,display:'grid',placeItems:'center',fontSize:24}}>Aa · Font</Box>}
                <Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{a.name}</Typography><Typography variant="caption">{Math.ceil(a.size/1024)} KB</Typography>
                <Button size="small" disabled={busy||!canInsert} onClick={()=>{onInsert(assetSnippet(a));if(!embedded)onClose();}}>Insert {assetType(a.name)?.startsWith('font/')?'CSS':'image'}</Button>
                <Button size="small" color="error" disabled={busy} startIcon={<Trash2 size={14}/>} onClick={()=>remove(a)}>Remove</Button>
            </Stack>)}
        </Box>
    </Stack></ToolSurface>;
}
