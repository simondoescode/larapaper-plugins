import {useEffect,useMemo,useRef,useState} from 'react';
import {Alert,Box,Button,Checkbox,Dialog,DialogActions,DialogContent,DialogTitle,FormControlLabel,LinearProgress,MenuItem,Stack,TextField,Typography} from '@mui/material';
import {Camera,Download,Play,Upload,Trash2} from 'lucide-react';
import {scenarios,scenarioPayload,baselineKey} from './scenarios.mjs';
import {readBaseline,writeBaseline,compareImages,listBaselines,importBaselines} from './baselines.mjs';
import {route,fileDraft} from './workspace';
import {hosted,previewRequest} from './transport';
import {slotDimensions} from './display-profiles.mjs';
import {EinkPreview} from './eink-preview';
import {frameworkDocument,frameworkLabel} from './framework.mjs';
import {measureFramework} from './framework-measure';
import {ToolSurface} from './tool-surface';

async function request(params,options) {
    const response=await previewRequest(route(params),options);
    if(!response.ok) {
        const detail=await response.json().catch(()=>null);
        throw new Error(detail?.error??'Preview request failed ('+response.status+').');
    }
    return response;
}
const fixtureFile=view=>view.sections.find(s=>s.key==='data').files[0];
function Regression({result,profile,scope,onApply,frameworkContext}) {
    const {width,height}=slotDimensions(profile,result.layout.key);
    const key=baselineKey(scope,result.sample,result.scenario,result.time,result.layout.key,width,height,profile.depth,frameworkContext.key,frameworkContext.version==='standalone'?'':profile.id+':'+profile.width+'x'+profile.height);
    const html=useMemo(()=>result.preparedHtml??frameworkDocument(result.html,frameworkContext.version,profile,{...result.layout,width,height},undefined,frameworkContext.asset?.url),[result.preparedHtml,result.html,result.layout.key,width,height,profile.id,profile.width,profile.height,profile.depth,frameworkContext.version,frameworkContext.asset?.url]);
    const [capture,setCapture]=useState(null);
    const [baseline,setBaseline]=useState(null);
    const [diff,setDiff]=useState(null);
    const [threshold,setThreshold]=useState(0);
    const [message,setMessage]=useState('');
    const [loading,setLoading]=useState(true);
    const [busy,setBusy]=useState(false);
    const [inspection,setInspection]=useState(null);
    useEffect(()=>{
        let alive=true;
        readBaseline(key).then(value=>{if(alive)setBaseline(value??null);}).catch(error=>{if(alive)setMessage(error.message);}).finally(()=>{if(alive)setLoading(false);});
        return()=>{alive=false;};
    },[key]);
    useEffect(()=>{
        let alive=true;setDiff(null);
        if(baseline&&capture&&!capture.fallback)compareImages(baseline.png,capture.png,width,height,threshold).then(value=>{if(alive)setDiff(value);}).catch(error=>{if(alive)setMessage(error.message);});
        return()=>{alive=false;};
    },[baseline,capture,width,height,threshold]);
    async function save(remove=false) {
        if(!remove&&(!capture||capture.fallback))return;
        if(baseline&&!window.confirm(remove?'Delete this saved baseline?':'Replace the saved baseline with the current screenshot?'))return;
        setBusy(true);setMessage('');
        try {
            const value=remove?null:{png:capture.png,at:new Date().toISOString()};
            await writeBaseline(key,value);setBaseline(value);
        } catch(error){setMessage(error.message);}
        finally{setBusy(false);}
    }
    const parent=useRef(null);
    const [scale,setScale]=useState(1);
    useEffect(()=>{
        const observer=new ResizeObserver(([entry])=>setScale(entry.contentRect.width/width));
        observer.observe(parent.current);return()=>observer.disconnect();
    },[width]);
    return <Stack spacing={1.5}>
        <Typography variant="subtitle2">Screenshot regression · {width} × {height} · {profile.depth}-bit · {frameworkLabel(frameworkContext.version,frameworkContext.runtime)}</Typography>
        <Box ref={parent} sx={{position:'relative',overflow:'hidden',aspectRatio:width+'/'+height,width:'100%',maxWidth:width,bgcolor:'#fff',border:1,borderColor:'divider'}} className="screen">
            <EinkPreview html={html} title="Current test render" width={width} height={height} scale={scale} compare mode="eink" depth={profile.depth} highlight onFrameworkStatus={frameworkContext.version==='standalone'?undefined:status=>{if(status!=='loaded')setMessage('Framework stylesheet unavailable; no baseline can be captured.');}} onCapture={setCapture} onInspection={setInspection}/>
        </Box>
        {inspection&&<Alert severity={inspection.items.length?'warning':'success'}>{inspection.items.length?inspection.items.length+' overflowing element(s) detected.':'No element overflow detected.'}</Alert>}
        {capture?.fallback&&<Alert severity="warning">Approximate browser fallback cannot be saved or compared as an ImageMagick baseline.</Alert>}
        {message&&<Alert severity="error">{message}</Alert>}
        <Stack direction="row" spacing={1} useFlexGap sx={{flexWrap:'wrap',alignItems:'center'}}>
            <Button variant="outlined" startIcon={<Camera size={16}/>} disabled={!capture||capture.fallback||loading||busy} onClick={()=>save()}>{baseline?'Replace baseline':'Save baseline'}</Button>
            {baseline&&<Button color="error" startIcon={<Trash2 size={16}/>} disabled={busy} onClick={()=>save(true)}>Delete baseline</Button>}
            <Button onClick={()=>onApply(result.payload)}>Use scenario in display</Button>
            <TextField select size="small" label="Pixel tolerance" value={threshold} onChange={e=>setThreshold(Number(e.target.value))} sx={{minWidth:130}}>
                {[0,5,15,30].map(n=><MenuItem key={n} value={n}>{n} / 255</MenuItem>)}
            </TextField>
        </Stack>
        {baseline&&<Typography variant="caption" color="text.secondary">Baseline saved {new Date(baseline.at).toLocaleString()} · local browser storage</Typography>}
        {diff&&<Alert severity={diff.changed?'warning':'success'}>{diff.changed?diff.percent.toFixed(2)+'% changed ('+diff.changed.toLocaleString()+' of '+diff.total.toLocaleString()+' pixels)':'No pixel differences at this tolerance.'}</Alert>}
        {baseline&&capture&&<Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(3,minmax(0,1fr))'},gap:1}}>
            {[['Baseline',baseline.png],['Current',capture.png],['Difference',diff?.diff]].filter(([,src])=>src).map(([label,src])=><Box key={label}><Typography variant="caption">{label}</Typography><Box component="img" src={src} alt={label} sx={{display:'block',width:'100%',border:1,borderColor:'divider'}}/></Box>)}
        </Box>}
    </Stack>;
}
export function TestingDialog({view,model,states,profile,frameworkContext,transformData,onApply,onClose,embedded=false}) {
    const [selected,setSelected]=useState(['original','empty','missing','nulls','long','large','error']);
    const [allStates,setAllStates]=useState(false);
    const [time,setTime]=useState('');
    const [results,setResults]=useState([]);
    const [active,setActive]=useState('');
    const [progress,setProgress]=useState(null);
    const [error,setError]=useState('');
    const [packBusy,setPackBusy]=useState(false);
    const [packFixtures,setPackFixtures]=useState([]);
    const packInput=useRef(null);
    const runRef=useRef(null);
    const scope=hosted?.baselineScope??'local';
    useEffect(()=>()=>runRef.current?.abort(),[]);
    function toggle(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
    async function exportPack(){setPackBusy(true);setError('');try{
        const baselines=(await listBaselines()).filter(item=>{try{return JSON.parse(item.key)[0]===scope;}catch{return false;}});
        const fixtureStates=allStates?states.slice(0,10):[{sample:view.sample,label:view.sampleLabel}];
        const fixtures=await Promise.all(fixtureStates.map(async state=>{
            if(state.sample===view.sample)return {sample:state.sample,label:state.label,json:fileDraft(fixtureFile(view),model.drafts).text};
            const response=await request({workspace:'1',sample:state.sample,size:view.size},{cache:'no-store'});
            const loaded=(await response.json()).view;
            return {sample:state.sample,label:state.label,json:fileDraft(fixtureFile(loaded),model.drafts).text};
        }));
        const pack={format:'larapaper-visual-test-pack',version:1,createdAt:new Date().toISOString(),scope,scenarios:selected,simulatedTime:time,fixtures,baselines};
        const blob=new Blob([JSON.stringify(pack)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='larapaper-visual-test-pack.json';link.click();URL.revokeObjectURL(url);
    }catch(e){setError(e.message);}finally{setPackBusy(false);}}
    async function importPack(file){setPackBusy(true);setError('');try{
        if(file.size>30*1024*1024)throw new Error('Test pack is larger than 30 MB.');
        const pack=JSON.parse(await file.text());
        if(pack.format!=='larapaper-visual-test-pack'||pack.version!==1||!Array.isArray(pack.baselines)||!Array.isArray(pack.fixtures)||pack.fixtures.length>10)throw new Error('This is not a supported LaraPaper visual test pack.');
        const sampleMap=new Map();
        const fixtures=pack.fixtures.map((fixture,i)=>{if(typeof fixture?.json!=='string'||fixture.json.length>800000)throw new Error('Test pack contains invalid or oversized fixture data.');JSON.parse(fixture.json);const sample='imported-'+i;sampleMap.set(fixture.sample,sample);return {sample,label:String(fixture.label||'Imported fixture'),source:fixture.json};});
        const entries=pack.baselines.map(({key,value})=>{let parts;try{parts=JSON.parse(key);}catch{throw new Error('Test pack contains an invalid baseline key.');}if(!Array.isArray(parts)||parts.length<8)throw new Error('Test pack contains an invalid baseline key.');parts[0]=scope;if(sampleMap.has(parts[1]))parts[1]=sampleMap.get(parts[1]);return {key:JSON.stringify(parts),value};});
        await importBaselines(entries);
        setPackFixtures(fixtures);
        setAllStates(fixtures.length>0);
        if(Array.isArray(pack.scenarios))setSelected(pack.scenarios.filter(id=>scenarios.some(s=>s.id===id)));
        if(typeof pack.simulatedTime==='string')setTime(pack.simulatedTime);
        setError('Imported '+entries.length+' visual baseline(s). Run tests to compare them.');
    }catch(e){setError(e.message);}finally{setPackBusy(false);}}
    async function run() {
        if(runRef.current||frameworkContext.status!=='ready')return;
        const controller=new AbortController();runRef.current=controller;
        const signal=controller.signal;
        setResults([]);setActive('');setError('');setProgress({done:0,total:0});
        let done=0;
        try{
            const fixtures=allStates?[...packFixtures,...states.slice(0,Math.max(0,10-packFixtures.length))].slice(0,10):[{sample:view.sample,label:view.sampleLabel}];
            const total=fixtures.length*selected.length*view.layouts.length;
            setProgress({done,total});
            for(const state of fixtures){
                let source;
                try{
                    if(state.source)source=state.source;
                    else if(state.sample===view.sample)source=transformData??fileDraft(fixtureFile(view),model.drafts).text;
                    else{
                        const response=await request({workspace:'1',sample:state.sample,size:view.size},{signal,cache:'no-store'});
                        source=fileDraft(fixtureFile((await response.json()).view),model.drafts).text;
                    }
                }catch(error){if(signal.aborted)break;source=null;}
                for(const scenario of selected)for(const layout of view.layouts){
                    if(signal.aborted)return;
                    const id=JSON.stringify([state.sample,scenario,layout.key]);
                    let result={id,sample:state.sample,stateLabel:state.label,scenario,layout,time};
                    try{
                        if(source===null)throw new Error('Could not load fixture.');
                        const payload=scenarioPayload(source,scenario,time);
                        const shared=view.sections.find(s=>s.key==='shared')?.files[0];
                        const response=await request({screen:'1',sample:state.source?view.sample:state.sample,size:layout.key},{method:'POST',signal,headers:{Accept:'application/json, text/html','Content-Type':'application/json'},body:JSON.stringify({data:payload,blade:model.drafts[layout.template]?.text,shared:model.drafts[shared?.id]?.text})});
                        const html=await response.text();
                        const measured=await measureFramework(html,{...layout,...slotDimensions(profile,layout.key)},profile,frameworkContext,signal);
                        result={...result,payload,html,preparedHtml:measured.preparedHtml,overflow:measured.overflow,asset:measured.asset};
                    }catch(error){result={...result,error:error.message};}
                    if(signal.aborted)return;
                    setResults(old=>[...old,result]);setProgress({done:++done,total});
                }
            }
        }catch(error){if(!signal.aborted)setError(error.message);}
        finally{if(runRef.current===controller){runRef.current=null;if(!signal.aborted)setProgress(null);}}
    }
    function cancel(){runRef.current?.abort();runRef.current=null;setProgress(null);}
    const chosen=results.find(r=>r.id===active);
    return <ToolSurface embedded={embedded} title="Plugin testing" onClose={onClose} maxWidth="lg"><Stack spacing={2} sx={{pt:1}}>
            <Typography color="text.secondary" variant="body2">Run Blade with temporary data across all layouts. Export a test pack to share fixture JSON, scenarios and saved visual baselines with another workspace. Imported fixtures stay in this test session and never overwrite plugin files. Context: {frameworkLabel(frameworkContext.version,frameworkContext.runtime)} · {profile.width} × {profile.height} · {profile.depth}-bit.</Typography>
            <Box sx={{display:'flex',flexWrap:'wrap'}}>{scenarios.map(s=><FormControlLabel key={s.id} label={s.label} control={<Checkbox checked={selected.includes(s.id)} disabled={!!progress} onChange={()=>toggle(s.id)}/>}/>)}</Box>
            <FormControlLabel label="Include all saved fixture states (up to 10)" control={<Checkbox checked={allStates} disabled={!!progress} onChange={e=>setAllStates(e.target.checked)}/>}/>
            {allStates&&states.length>10&&<Alert severity="info">Only the first 10 fixture states will be tested.</Alert>}
            <Stack direction="row" spacing={1} useFlexGap sx={{flexWrap:'wrap',alignItems:'center'}}>
                <Button size="small" startIcon={<Download size={16}/>} disabled={packBusy} onClick={exportPack}>Export test pack</Button>
                <Button size="small" startIcon={<Upload size={16}/>} disabled={packBusy} onClick={()=>packInput.current?.click()}>Import test pack</Button>
                <input ref={packInput} hidden type="file" accept="application/json,.json" onChange={e=>{const f=e.target.files?.[0];if(f)importPack(f);e.target.value='';}}/>
                <TextField type="datetime-local" label="Simulated date and time (UTC)" value={time} disabled={!!progress} onChange={e=>setTime(e.target.value)} slotProps={{inputLabel:{shrink:true}}} size="small"/>
                <Button disabled={!!progress||!time} onClick={()=>setTime('')}>Use fixture time</Button>
                <Button variant="contained" startIcon={<Play size={16}/>} disabled={!!progress||!selected.length||frameworkContext.status!=='ready'} onClick={run}>Run tests</Button>
                {progress&&<Button onClick={cancel}>Cancel</Button>}
            </Stack>
            <Typography variant="caption" color="text.secondary">Time overrides TRMNL system.timestamp_utc only; native PHP clocks, JavaScript and upstream event dates are not frozen. A simulated API error is a fixture, not a network failure.</Typography>
            {frameworkContext.status!=='ready'&&<Alert severity="warning">Selected framework bundle is {frameworkContext.status}.</Alert>}
            {error&&<Alert severity="error">{error}</Alert>}
            {progress&&<><LinearProgress variant={progress.total?'determinate':'indeterminate'} value={progress.total?progress.done/progress.total*100:0}/><Typography variant="caption">{progress.done} / {progress.total} rendered</Typography></>}
            {results.length>0&&<>
                <Alert severity={results.some(r=>r.error||r.asset!==true||r.overflow)?'warning':'success'}>{results.filter(r=>!r.error).length} rendered successfully · {results.filter(r=>r.error).length} errors · {results.filter(r=>!r.error&&(r.asset!==true||r.overflow)).length} layout warnings{progress?' · running':''}. Successful rendering does not guarantee correct content or layout.</Alert>
                <Box sx={{maxHeight:220,overflow:'auto',border:1,borderColor:'divider',borderRadius:1}}>
                    {results.map(r=><Stack key={r.id} direction="row" spacing={1} sx={{p:1,alignItems:'center',borderBottom:1,borderColor:'divider',bgcolor:active===r.id?'action.selected':undefined}}>
                        <Typography variant="body2" sx={{flex:1,overflowWrap:'anywhere'}}>{r.stateLabel} · {scenarios.find(s=>s.id===r.scenario)?.label} · {r.layout.label}{!r.error&&<Typography component="span" display="block" color={r.asset!==true||r.overflow?'warning.main':'text.secondary'} variant="caption">{r.asset!==true?'CSS/layout measurement unavailable':r.overflow?'Possible overflow':'No measured overflow'}</Typography>}{r.error&&<Typography component="span" display="block" color="error" variant="caption">{r.error}</Typography>}</Typography>
                        <Button size="small" disabled={!!r.error||Boolean(frameworkContext.runtime&&!r.preparedHtml)} onClick={()=>setActive(r.id)}>{r.error?'Failed':'Inspect'}</Button>
                    </Stack>)}
                </Box>
            </>}
            {chosen&&!chosen.error&&(!frameworkContext.runtime||chosen.preparedHtml)&&<Regression key={chosen.id} result={chosen} profile={profile} frameworkContext={frameworkContext} scope={scope} onApply={payload=>{onApply(payload);if(!embedded)onClose();}}/>}
        </Stack></ToolSurface>;
}
