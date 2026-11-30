import {useEffect,useState} from 'react';
import {Box,Button,IconButton,Stack,Tab,Tabs,Tooltip,Typography,Alert} from '@mui/material';
import {ChevronDown,ChevronUp,Maximize2,Minimize2,Trash2} from 'lucide-react';
import {RenderProblem,RenderInspector} from './blade-debugger';
import {PluginValidation} from './plugin-validation';
import {TransformPlayground} from './transform-playground';
import {TestingDialog} from './testing';
import {fileDraft} from './workspace';
import {clampPanelHeight} from './studio.mjs';

export function DeveloperPanel({view,model,panel,onPanel,profile,frameworkContext,states,reports,output,onClearOutput,onJump,transformData,onTransform,onClearTransform,onSaveFixture,onTestApply}){
    const [maximized,setMaximized]=useState(false);
    const [visited,setVisited]=useState({});
    useEffect(()=>{if(panel.open)setVisited(old=>old[panel.tab]?old:{...old,[panel.tab]:true});else setMaximized(false);},[panel.open,panel.tab]);
    const visible={...visited,[panel.tab]:panel.open||visited[panel.tab]};
    const files=view.sections.flatMap(s=>s.files);
    const draftText=file=>file?fileDraft(file,model.drafts).text:'';
    const fixture=draftText(view.sections.find(s=>s.key==='data')?.files[0]);
    const transform=draftText(files.find(f=>f.name==='transform.js'));
    const settings=draftText(files.find(f=>f.name==='settings.yml'));
    const problems=Object.entries(reports).filter(([,r])=>r.sample===view.sample&&r.error);
    const renderLog=output.filter(r=>r.sample===view.sample);
    function select(tab){setVisited(old=>({...old,[panel.tab]:panel.open||old[panel.tab],[tab]:true}));onPanel({...panel,open:true,tab});}
    function toggle(){if(panel.open){setVisited(old=>({...old,[panel.tab]:true}));setMaximized(false);}onPanel({...panel,open:!panel.open});}
    function resize(value){setMaximized(false);onPanel({...panel,height:clampPanelHeight(value)});}
    return <Box component="section" aria-label="Developer panel" className={'studio-developer-panel'+(panel.open?' is-open':'')+(panel.open&&maximized?' maximized':'')} style={{'--developer-height':panel.height+'%'}}>
        {panel.open&&<div role="separator" aria-label="Developer panel height" aria-orientation="horizontal" tabIndex={0} aria-valuemin={20} aria-valuemax={70} aria-valuenow={panel.height} className="studio-panel-divider"
            onPointerDown={e=>{if(e.button===0){e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);}}}
            onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){const bounds=e.currentTarget.parentElement.parentElement.getBoundingClientRect();resize((bounds.bottom-e.clientY)/bounds.height*100);}}}
            onKeyDown={e=>{const values={ArrowUp:panel.height+5,ArrowDown:panel.height-5,Home:20,End:70};if(e.key in values){e.preventDefault();resize(values[e.key]);}}}/>}
        <Stack className="studio-panel-toolbar" direction="row" alignItems="center">
            <Tabs value={panel.open?panel.tab:false} onChange={(_,tab)=>select(tab)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label="Developer tools" sx={{flex:1,minWidth:0}}>
                {[['problems','Problems'+(problems.length?' ('+problems.length+')':'')],['output','Output'],['transform','Transform'],['tests','Test results']].map(([id,label])=><Tab key={id} id={'dev-tab-'+id} aria-controls={'dev-body-'+id} value={id} label={label}/>)}
            </Tabs>
            {panel.open&&<Tooltip title={maximized?'Restore developer panel':'Maximize developer panel'}><IconButton size="small" aria-label={maximized?'Restore developer panel':'Maximize developer panel'} onClick={()=>setMaximized(v=>!v)}>{maximized?<Minimize2 size={15}/>:<Maximize2 size={15}/>}</IconButton></Tooltip>}
            <Tooltip title={panel.open?'Collapse developer panel':'Expand developer panel'}><IconButton size="small" aria-label={panel.open?'Collapse developer panel':'Expand developer panel'} aria-expanded={panel.open} onClick={toggle}>{panel.open?<ChevronDown size={17}/>:<ChevronUp size={17}/>}</IconButton></Tooltip>
        </Stack>
        <Box className="studio-panel-content" hidden={!panel.open}>
            <Box role="tabpanel" id="dev-body-problems" aria-labelledby="dev-tab-problems" hidden={panel.tab!=='problems'}>
                <Stack spacing={1}>
                    <Typography variant="subtitle2">Live preview problems</Typography>
                    {!problems.length?<Typography color="text.secondary" variant="body2">No current preview errors. Run validation to check all layouts and the recipe export.</Typography>:problems.map(([key,r])=><RenderProblem key={key+':'+r.error.message+':'+r.error.line} layout={key} error={r.error} source={draftText(files.find(f=>f.id===r.error.file))} onJump={error=>onJump(key,error)}/>)}
                    {visible.problems&&<PluginValidation key={view.sample} view={view} drafts={model.drafts} settings={settings} fixture={fixture} transform={transform} profile={profile} frameworkContext={frameworkContext} previewData={transformData}/>}
                </Stack>
            </Box>
            <Box role="tabpanel" id="dev-body-output" aria-labelledby="dev-tab-output" hidden={panel.tab!=='output'}>
                <Stack direction="row" alignItems="center" sx={{mb:1}}><Typography variant="subtitle2">Render output · current fixture</Typography><Box sx={{flex:1}}/><Button size="small" startIcon={<Trash2 size={14}/>} onClick={onClearOutput} disabled={!output.length}>Clear output</Button></Stack>
                {!renderLog.length?<Typography color="text.secondary" variant="body2">No completed render messages yet.</Typography>:<Box component="ul" className="studio-output-log">{renderLog.map((r,i)=><li key={r.at+':'+i} className={r.error?'error':''}><time>{new Date(r.at).toLocaleTimeString()}</time> <strong>{r.key}</strong> {r.message}</li>)}</Box>}
                <Typography variant="caption" color="text.secondary">Last 100 completed preview renders for this session. Transform console and network logs remain in Transform.</Typography>
                {visible.output&&<RenderInspector view={view} reports={reports}/>}
            </Box>
            <Box role="tabpanel" id="dev-body-transform" aria-labelledby="dev-tab-transform" hidden={panel.tab!=='transform'}>
                {visible.transform&&<TransformPlayground key={view.sample} transform={transform} settings={settings} fixture={fixture} applied={transformData!==undefined} onApply={onTransform} onClear={onClearTransform} onSaveFixture={onSaveFixture}/>}
            </Box>
            <Box role="tabpanel" id="dev-body-tests" aria-labelledby="dev-tab-tests" hidden={panel.tab!=='tests'}>
                {visible.tests&&<TestingDialog key={JSON.stringify([view.sample,frameworkContext.key,profile.id,profile.width,profile.height,profile.depth])} embedded view={view} model={model} states={states} profile={profile} frameworkContext={frameworkContext} transformData={transformData} onApply={onTestApply}/>}
            </Box>
        </Box>
    </Box>;
}
