import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Plus, Square, LayoutGrid, Monitor, Pencil, Trash2, Scan, FlaskConical, SlidersHorizontal, MoreVertical, ZoomIn, ZoomOut, Ruler, Crosshair, Frame } from 'lucide-react';
import {
    Alert, Box, Button, Card, CardActionArea, LinearProgress, Stack, ToggleButton,
    ToggleButtonGroup, Typography, Menu, MenuItem, IconButton, Popover, Tooltip,
} from '@mui/material';
import { route } from './workspace';
import { isHosted, previewRequest } from './transport';
import { sampleErrorPosition } from './code-editor';
import { Picker } from './ui';
import { profiles, deviceProfile, slotDimensions } from './display-profiles.mjs';

import {canvasPreferences,stepZoom,zoomLevels} from './display-canvas.mjs';
import {Rulers,SafeGuides,PixelInspector,InkStats} from './display-inspector';
import {offlineFrameworkVersions} from './framework-offline.mjs';
import {frameworkVersions,frameworkDocument} from './framework.mjs';
import {useRuntimePreview} from './framework-runtime-preview';
import { EinkPreview } from './eink-preview';

function screenError(detail) {
    if (detail?.error) return detail;
    return {
        error: 'The preview could not render this layout.',
    };
}

function DeviceFrame({ layout, view, fixture, draftBlade, draftData, shared, draftShared, onReport, report, compare, mode, profile, highlight, canvas, inspectPixels, framework, frameworkAsset, frameworkContext }) {
    const { key, label, width, height, template, revision } = layout;
    const sample = view.sample;
    const hasDraft = draftBlade !== undefined || draftData !== undefined || draftShared !== undefined;
    const [output, setOutput] = useState(null);
    const [capture,setCapture]=useState(null);
    const [inspection,setInspection]=useState(null);
    const [stats,setStats]=useState(null);
    const [frameworkStatus,setFrameworkStatus]=useState(null);
    const html=useMemo(()=>output?.html===undefined?undefined:frameworkDocument(output.html,framework,profile,{...layout,width,height},undefined,frameworkAsset?.url),[output?.html,framework,frameworkAsset?.url,profile.width,profile.height,profile.depth,key,width,height]);
    const runtime=useRuntimePreview(html,layout,frameworkContext);
    const onStats=useCallback(value=>setStats(value),[]);
    const screen = useRef(null);
    const [scale, setScale] = useState(1);
    const fixtureRevision = fixture.revision;

    useLayoutEffect(() => {
        const element = screen.current;
        const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / width));
        observer.observe(element);
        return () => observer.disconnect();
    }, [width]);

    useEffect(() => {
        const request = new AbortController();
        onReport(key, { sample, pending: true });

        async function render() {
            try {
                const url = route({ screen: '1', sample, size: key });
                const headers = { Accept: 'application/json, text/html' };
                const options = { cache: 'no-store', signal: request.signal, headers };
                if (hasDraft) Object.assign(options, {
                    method: 'POST',
                    headers: { ...headers, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ blade: draftBlade, data: draftData, shared: draftShared }),
                });
                const response = await previewRequest(url, options);
                const type = response.headers.get('Content-Type') ?? '';
                if (!response.ok) {
                    const detail = screenError(type.includes('application/json') ? await response.json() : null);
                    if (!request.signal.aborted) onReport(key, {
                        sample, error: {
                            message: detail.error,
                            file: detail.editor === 'data' ? fixture.id : detail.editor === 'blade' ? template : detail.editor === 'shared' ? shared?.id : null,
                            ...(detail.editor === 'data' && !detail.line && draftData !== undefined
                                ? sampleErrorPosition(draftData) : { line: detail.line }),
                        },
                    });
                    return;
                }

                const body = await response.text();
                if (request.signal.aborted) return;
                setOutput({ html: body });
                onReport(key, { sample });
            } catch (error) {
                if (!request.signal.aborted) onReport(key, {
                    sample, error: { message: isHosted ? error.message : 'Could not reach the preview server.' },
                });
            }
        }

        const timer = setTimeout(render, hasDraft ? 380 : 0);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [key, template, revision, sample, fixture.id, fixtureRevision, draftBlade, draftData, draftShared, shared?.id, shared?.revision, hasDraft, onReport]);

    const title = view.sampleLabel + ' · ' + label;
    const emptySlots = key === 'full' ? 0 : key === 'quadrant' ? 3 : 1;
    const pending = !report || report.pending;
    const captureKey=JSON.stringify([output?.html,width,height,mode,profile.depth,highlight,framework,frameworkAsset?.url,frameworkContext.key,runtime.html]);
    const currentCapture=capture?.key===captureKey?capture.data:null;
    const currentInspection=inspection?.key===captureKey?inspection.data:null;
    const displayStyle={'--canvas-width':(canvas.zoom==='fit'?profile.width:profile.width*canvas.zoom/100)+10+'px','--device-ratio':profile.width/profile.height,'--device-width':profile.width+'px','--slot-x':10/profile.width*100+'%','--slot-y':10/profile.height*100+'%','--gap-x':10/(profile.width-20)*100+'%','--gap-y':10/(profile.height-20)*100+'%'};
    return <div className={'device-stage'+(mode==='comparison'||highlight||inspectPixels?' has-inspection':'')+(canvas.zoom!=='fit'&&!compare?' has-zoom':'')+(canvas.rulers?' has-rulers':'')} style={displayStyle}>
        <div className="device-frame">
            <div className="device-display" aria-busy={pending}>
                <div className="device-slots" data-size={key}>
                    <div className="screen" ref={screen}>
                        {output?.html !== undefined && !frameworkAsset?.pending && !frameworkAsset?.error && !runtime.pending && !runtime.error && (mode!=='html'||highlight||framework!=='standalone'
                            ? <EinkPreview key={captureKey} html={runtime.html} title={title} width={width} height={height} scale={scale} compare={compare} mode={mode} depth={profile.depth} highlight={highlight} onFrameworkStatus={framework!=='standalone'?status=>setFrameworkStatus({key:captureKey,status}):undefined} onCapture={data=>setCapture({key:captureKey,data})} onInspection={data=>setInspection({key:captureKey,data})}/>
                            : <iframe title={title} srcDoc={output.html} width={width} height={height}
                            sandbox={isHosted ? '' : undefined} referrerPolicy={isHosted ? 'no-referrer' : undefined}
                            tabIndex={compare ? -1 : undefined}
                            style={{ transform: 'scale(' + scale + ')' }} />)}
                        {canvas.guides&&<SafeGuides width={width} height={height}/>}
                        {inspectPixels&&<PixelInspector key={captureKey} capture={currentCapture} width={width} height={height} depth={profile.depth} enabled onStats={onStats}/>}
                    </div>
                    {Array.from({ length: emptySlots }, (_, index) => <div key={index} className="empty-slot" aria-hidden="true" />)}
                </div>
                {canvas.rulers&&<Rulers width={profile.width} height={profile.height} scale={scale}/>}
                {pending && <LinearProgress aria-label={'Rendering ' + label} sx={{ position: 'absolute', inset: '0 0 auto' }} />}
            </div>
        </div>
        {framework!=='standalone'&&<Box sx={{width:'100%',mt:0.5}}>{runtime.error?<Alert severity="warning" sx={{py:0}}>Runtime failed: {runtime.error}. Disable the runtime to use CSS-only preview.</Alert>:runtime.pending&&frameworkContext.runtime&&!frameworkAsset?.error?<Typography variant="caption" color="text.secondary">Running isolated TRMNL layout…</Typography>:frameworkAsset?.error?<Alert severity="warning" sx={{py:0}}>Local framework bundle unavailable. Select Standalone or reload the app cache.</Alert>:frameworkStatus?.key===captureKey?(frameworkStatus.status==='loaded'?<Typography variant="caption" color="text.secondary">Framework {framework} CSS loaded · {frameworkAsset?.url?'local bundle':'online'} · {frameworkContext.runtime?'isolated runtime settled':'runtime JS disabled'}</Typography>:<Alert severity="warning" sx={{py:0}}>Framework stylesheet unavailable. Preview is not framework-accurate.</Alert>):<Typography variant="caption" color="text.secondary">Loading framework {framework} CSS…</Typography>}</Box>}
        {frameworkContext.runtime&&runtime.html&&<Typography variant="caption" color="text.secondary">Runtime: {runtime.engines} engines changed content · network resources blocked during layout.</Typography>}
        {inspectPixels&&<Box className="studio-ink-stats"><InkStats stats={currentCapture?stats:null} depth={profile.depth} fallback={currentCapture?.fallback}/></Box>}
        {highlight && currentInspection && <Alert severity={currentInspection.items.length?'warning':'success'} sx={{mt:1,py:0}}>{currentInspection.items.length?(currentInspection.truncated?'At least ':'')+currentInspection.items.length+' element(s) extend beyond the slot: '+[...new Set(currentInspection.items.flatMap(item=>item.edges))].join(', '):'No element overflow detected.'}</Alert>}
        {mode==='comparison' && currentCapture && <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(3,minmax(0,1fr))'},gap:1,mt:1,width:'100%'}}>{[['Original',currentCapture.raw],['Grayscale',currentCapture.gray],[profile.depth+'-bit e-ink',currentCapture.png]].map(([label,src])=><Box key={label} sx={{minWidth:0}}><Typography variant="caption">{label}</Typography><Box component="img" src={src} alt={title+' · '+label} sx={{width:'100%',display:'block',border:1,borderColor:'divider',bgcolor:'#fff'}}/></Box>)}<Typography variant="caption" sx={{gridColumn:'1 / -1'}}>{currentCapture.fallback?'Approximate browser fallback':'ImageMagick WASM'} · {currentCapture.dither?'Floyd–Steinberg':'No dithering'} · same source capture</Typography></Box>}
    </div>;
}

export function PreviewPane({
    view, layouts, compare, setCompare, chooseSize, states, chooseState, addState, renameState, deleteState,
    model, reports, onReport, transformData, testPayload, onClearTest, onOpenTests, displaySettings, setDisplaySettings, frameworkContext,
}) {
    const [mode,setMode]=useState('html');
    const {version:framework,local:useLocal,asset:frameworkAsset,choose:chooseFramework}=frameworkContext;
    const [canvas,setCanvas]=useState(()=>{try{return canvasPreferences(localStorage.getItem('larapaper-studio-canvas-v1'));}catch{return canvasPreferences(null);}});
    const [inspectPixels,setInspectPixels]=useState(false);
    useEffect(()=>{try{localStorage.setItem('larapaper-studio-canvas-v1',JSON.stringify(canvas));}catch{}},[canvas]);
    function togglePixels(){if(!inspectPixels)setMode('eink');setInspectPixels(v=>!v);}
    function changeMode(next){setMode(next);if(next!=='eink'&&next!=='comparison')setInspectPixels(false);}
    const effectiveCanvas=compare?{...canvas,zoom:'fit',rulers:false}:canvas;
    const {profileId,orientation,depth}=displaySettings;
    const setProfileId=profileId=>setDisplaySettings(old=>({...old,profileId}));
    const setOrientation=orientation=>setDisplaySettings(old=>({...old,orientation}));
    const setDepth=depth=>setDisplaySettings(old=>({...old,depth}));
    const [highlight,setHighlight]=useState(false);

    const [settingsAnchor,setSettingsAnchor]=useState(null);
    const [stateAnchor,setStateAnchor]=useState(null);

    const profile=deviceProfile(profileId,orientation,depth);
    const fixture = view.sections.find(section => section.key === 'data').files[0];
    const shared = view.sections.find(section => section.key === 'shared')?.files[0];

    return <Box component="section" className="preview-pane" aria-labelledby="preview-title">
        <Stack direction="row" spacing={1} sx={{alignItems:'center',justifyContent:'space-between'}}><Typography id="preview-title" variant="subtitle1" component="h2" fontWeight={600}>Display</Typography><Typography variant="caption" color="text.secondary" noWrap>{profile.width} × {profile.height} · {profile.depth}-bit</Typography></Stack>
        <Stack className="studio-display-controls" direction="row" useFlexGap spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Picker label="State" id="state" value={view.sample} onChange={chooseState} sx={{ width: 170 }}
                    options={states.map(state => ({ value: state.sample, label: state.label }))} />
                {view.canAddState && <><Tooltip title="Manage fixture states"><IconButton size="small" aria-label="Manage fixture states" aria-haspopup="menu" aria-expanded={Boolean(stateAnchor)} onClick={e=>setStateAnchor(e.currentTarget)}><MoreVertical size={18}/></IconButton></Tooltip><Menu anchorEl={stateAnchor} open={Boolean(stateAnchor)} onClose={()=>setStateAnchor(null)}>{[[addState,'Add state',Plus],[renameState,'Rename state',Pencil],[deleteState,'Delete state',Trash2]].map(([action,label,Icon])=><MenuItem key={label} disabled={action===deleteState&&states.length<=1} onClick={()=>{setStateAnchor(null);action();}} sx={{gap:1}}><Icon size={16}/>{label}</MenuItem>)}</Menu></>}
            </Stack>
            <ToggleButtonGroup exclusive size="small" color="primary" value={compare ? 'compare' : 'single'}
                aria-label="Preview mode" onChange={(_, mode) => { if (mode) setCompare(mode === 'compare'); }}>
                <ToggleButton value="single" sx={{ gap: 0.75 }}><Square size={16} aria-hidden="true" />Single</ToggleButton>
                <ToggleButton value="compare" sx={{ gap: 0.75 }}><LayoutGrid size={16} aria-hidden="true" />Compare</ToggleButton>
            </ToggleButtonGroup>
            <Picker label="Rendering" id="rendering" value={mode} onChange={changeMode} sx={{minWidth:150}} options={[{value:'html',label:'Original HTML'},{value:'gray',label:'Grayscale'},{value:'eink',label:profile.depth+'-bit e-ink'},{value:'comparison',label:'Compare renders'}]}/>
            <Button size="small" startIcon={<SlidersHorizontal size={16}/>} aria-expanded={Boolean(settingsAnchor)} onClick={e=>setSettingsAnchor(e.currentTarget)}>Display settings{highlight?' •':''}</Button>
            <Popover anchorEl={settingsAnchor} open={Boolean(settingsAnchor)} onClose={()=>setSettingsAnchor(null)} anchorOrigin={{vertical:'bottom',horizontal:'right'}} transformOrigin={{vertical:'top',horizontal:'right'}}>
                <Stack spacing={1.5} sx={{p:2,minWidth:240,maxWidth:'calc(100vw - 48px)'}}>
                    <Typography variant="subtitle2">Device and diagnostics</Typography>
                    <Picker label="Framework" id="framework-version" value={framework} onChange={chooseFramework} sx={{minWidth:200}} options={[{value:'standalone',label:'Standalone (existing markup)'},...frameworkVersions.map(v=>({value:v,label:'TRMNL '+v+(isHosted&&offlineFrameworkVersions.includes(v)?' · offline CSS':' · online CSS')}))]}/>
                    {framework!=='standalone'&&<Typography variant="caption" color="text.secondary">{useLocal?'Bundled CSS and fonts are available offline after the app cache is installed.':'Downloads official CSS and fonts from trmnl.com.'} Experimental single-slot styling; {frameworkContext.runtime?'official layout runtime only.':'runtime JavaScript is disabled.'}</Typography>}
                    {useLocal&&<><ToggleButton size="small" value="runtime" selected={Boolean(frameworkContext.runtime)} aria-label="Isolated framework runtime" onChange={()=>frameworkContext.chooseRuntime(!frameworkContext.runtime)}>Isolated framework runtime</ToggleButton><Typography variant="caption" color="text.secondary">Opt-in: runs official TRMNL layout engines only. Plugin scripts and runtime network access stay blocked. External images, charts and maps may differ.</Typography></>}
            <Picker label="Device" id="device-profile" value={profileId} onChange={id=>{setProfileId(id);setDepth(null);}} sx={{minWidth:180}} options={profiles.map(p=>({value:p.id,label:p.label}))}/>
            <Picker label="Orientation" id="orientation" value={orientation} onChange={setOrientation} sx={{minWidth:130}} options={[{value:'landscape',label:'Landscape'},{value:'portrait',label:'Portrait'}]}/>
            <Picker label="Color depth" id="color-depth" value={profile.depth} onChange={setDepth} sx={{minWidth:110}} options={[1,2,4].map(n=>({value:n,label:n+'-bit'}))}/>
            <ToggleButton size="small" value="overflow" selected={highlight} onChange={()=>setHighlight(v=>!v)} aria-label="Highlight overflow" color="primary" sx={{gap:0.75}}><Scan size={16}/>Overflow</ToggleButton>
                    <Button onClick={()=>{setProfileId('og');setOrientation('landscape');setDepth(null);setHighlight(false);}}>Reset device settings</Button>
                </Stack>
            </Popover>
            <Button size="small" startIcon={<FlaskConical size={16}/>} onClick={onOpenTests}>Test</Button>
            {!compare && <Picker label="Size" id="size" value={view.size} onChange={chooseSize} sx={{ width: 160 }}
                options={view.layouts.map(layout => ({ value: layout.key, label: layout.label }))} />}
        </Stack>
        <Stack className="studio-canvas-toolbar" direction="row" alignItems="center" useFlexGap spacing={0.5} flexWrap="wrap">
            <Tooltip title="Zoom out"><span><IconButton size="small" aria-label="Zoom out" disabled={compare||canvas.zoom===25} onClick={()=>setCanvas(old=>({...old,zoom:stepZoom(old.zoom,-1)}))}><ZoomOut size={16}/></IconButton></span></Tooltip>
            <Picker label="Zoom" id="canvas-zoom" value={effectiveCanvas.zoom} onChange={zoom=>{if(!compare)setCanvas(old=>({...old,zoom}));}} sx={{minWidth:86}} options={[{value:'fit',label:'Fit'},...zoomLevels.map(n=>({value:n,label:n+'%'}))]}/>
            <Tooltip title="Zoom in"><span><IconButton size="small" aria-label="Zoom in" disabled={compare||canvas.zoom===200} onClick={()=>setCanvas(old=>({...old,zoom:stepZoom(old.zoom,1)}))}><ZoomIn size={16}/></IconButton></span></Tooltip>
            <Button size="small" disabled={compare} onClick={()=>setCanvas(old=>({...old,zoom:'fit'}))}>Fit</Button>
            <Box sx={{flex:1}}/>
            <Tooltip title="Native display rulers"><span><ToggleButton size="small" value="rulers" selected={canvas.rulers&&!compare} disabled={compare} aria-label="Show rulers" onChange={()=>setCanvas(old=>({...old,rulers:!old.rulers}))}><Ruler size={16}/></ToggleButton></span></Tooltip>
            <Tooltip title="Illustrative 10 pixel safe-area guides"><ToggleButton size="small" value="guides" selected={canvas.guides} aria-label="Show safe-area guides" onChange={()=>setCanvas(old=>({...old,guides:!old.guides}))}><Frame size={16}/></ToggleButton></Tooltip>
            <Tooltip title="Inspect actual e-ink capture pixels and shade distribution"><span><ToggleButton size="small" value="pixels" selected={inspectPixels&&!compare} disabled={compare} aria-label="Inspect pixels" onChange={togglePixels}><Crosshair size={16}/></ToggleButton></span></Tooltip>
            {compare&&<Typography variant="caption" color="text.secondary">Fit · single layout for pixel inspection</Typography>}
        </Stack>
        {testPayload!==undefined && <Alert severity="info" action={<Button size="small" onClick={onClearTest}>Restore data</Button>}>Preview source: test scenario (temporary)</Alert>}
        {testPayload===undefined && transformData !== undefined && <Alert severity="info" sx={{ py: 0 }}>Preview source: transform output (temporary)</Alert>}
        <div className={(compare ? 'preview-displays is-comparing' : 'preview-displays')+(effectiveCanvas.zoom!=='fit'?' canvas-zoomed':'')}>
            {layouts.map(originalLayout => {
                const layout={...originalLayout,...slotDimensions(profile,originalLayout.key)};
                const report = reports[layout.key];
                const matching = report?.sample === view.sample ? report : null;
                const frame = <DeviceFrame layout={layout} view={view} fixture={fixture}
                    draftBlade={model.drafts[layout.template]?.text} draftData={testPayload ?? transformData ?? model.drafts[fixture.id]?.text}
                    shared={shared} draftShared={model.drafts[shared?.id]?.text}
                    onReport={onReport} report={matching} compare={compare} mode={mode} profile={profile} highlight={highlight} canvas={effectiveCanvas} inspectPixels={inspectPixels&&!compare} framework={framework} frameworkAsset={frameworkAsset} frameworkContext={frameworkContext} />;
                const error = matching?.error && <Alert severity="error" className="preview-error">{matching.error.message}</Alert>;
                const selected = layout.key === view.size;
                if (compare) return <Card key={layout.key} component="figure" className="preview-tile" data-layout={layout.key}
                    variant="outlined" sx={{ borderColor: selected ? 'primary.main' : undefined }}>
                    <CardActionArea component="div" onClick={() => chooseSize(layout.key)} aria-current={selected ? 'true' : undefined}
                        sx={{ p: 1 }}>
                        <Stack direction="row" useFlexGap spacing={1} sx={{ justifyContent: 'space-between', flexWrap: 'wrap', mb: 1 }}>
                            <Typography variant="subtitle2" component="span">{layout.label}</Typography>
                            <Typography variant="caption" component="span" color="text.secondary">{layout.width} × {layout.height}</Typography>
                        </Stack>
                        {frame}
                    </CardActionArea>
                    {error}
                </Card>;
                return <figure key={layout.key+'-'+view.plugin} className="preview-tile" data-layout={layout.key}>
                    {frame}
                    {error}
                    <Typography component="figcaption" variant="caption" color="text.secondary" sx={{ textAlign: 'end', mt: 1 }}>
                        {layout.width} × {layout.height}
                    </Typography>
                </figure>;
            })}
        </div>
    </Box>;
}
