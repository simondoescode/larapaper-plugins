import { useCallback, useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Plus, RefreshCw, Search, Command, CircleHelp } from 'lucide-react';
import {
    Alert, AppBar, Box, Button, CircularProgress, CssBaseline, LinearProgress, Stack, Toolbar, Typography, useMediaQuery,
} from '@mui/material';
import { ActivityRail, LayoutControls, MobileNav, StudioStatus, StudioMark, FileTabs } from './studio-shell';
import { StudioSettings } from './studio-settings';
import { useFrameworkIndex } from './framework-index';
import { useFrameworkContext } from './framework-context';
import { DeveloperPanel } from './developer-panel';
import { deviceProfile } from './display-profiles.mjs';
import { shortcutAction, adjacentFile, panelKey, panelLayout, appendRenderOutput, studioLayout, layoutKey, fileTabKey, restoreFileTabs, reconcileFileTabs, rememberFileTab, currentFile, closeFileTab } from './studio.mjs';
import { createTheme, ThemeProvider, useColorScheme } from '@mui/material/styles';
import { PluginBadge, PluginDialog, PluginSidebar, SidebarToggle, WorkspaceMenu } from './plugins';
import { SourcePane } from './source-pane';
import { PreviewPane } from './preview-pane';
import { CommandPalette, GlobalSearch, AssetManager } from './productivity';
import { ComponentLibrary, DataExplorer } from './authoring';
import { Welcome } from './welcome';
import { onboardingKey, version } from './release.mjs';

import { Divider } from './ui';
import { route, useWorkspace, fileDraft } from './workspace';
import { hosted, isHosted } from './transport';
import '@fontsource/roboto/latin-300.css';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import './editor.css';

const query = new URLSearchParams(window.location.search);
const themeKey = 'larapaper-theme';
const sidebarKey = 'larapaper-plugins-sidebar';
const theme = createTheme({
    typography: {fontFamily:'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',fontSize:13,button:{textTransform:'none',fontWeight:500}},
    shape:{borderRadius:4},
    components:{MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{root:{minHeight:28}}},MuiTab:{styleOverrides:{root:{minHeight:34,minWidth:0,padding:'6px 12px',textTransform:'none'}}},MuiTabs:{styleOverrides:{root:{minHeight:34}}}},
    colorSchemes: {
        light: {
            palette: {
                primary: { main: '#ad4518', contrastText: '#fff' },
                background: { default: '#f4f2e9', paper: '#fff' },
                text: { primary: '#24231f', secondary: '#5e594f' },
                divider: '#d5d0c4',
                action: { hover: 'rgba(173, 69, 24, 0.08)', selected: 'rgba(173, 69, 24, 0.14)' },
                workspace: { sidebar: '#e9e5da', display: '#e8e4d9' },
            },
        },
        dark: {
            palette: {
                primary: { main: '#f0a36f', contrastText: '#29231e' },
                background: { default: '#24231f', paper: '#2b2925' },
                text: { primary: '#eee8da', secondary: '#bbb3a5' },
                divider: '#48443c',
                action: { hover: 'rgba(240, 163, 111, 0.08)', selected: 'rgba(240, 163, 111, 0.15)' },
                workspace: { sidebar: '#2c2a25', display: '#333029' },
            },
        },
    },
    cssVariables: { colorSchemeSelector: 'data' },
});

function storage(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function remember(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch {}
}

function App() {
    const model = useWorkspace(query.get('sample') ?? '', query.get('size') ?? 'full');
    const { workspace, loading } = model;
    const view = workspace?.view;
    const catalog = workspace?.plugins ?? [];
    const active = catalog.find(plugin => plugin.key === view?.plugin);
    const { mode, systemMode, setMode } = useColorScheme();
    const dark = (mode === 'system' ? systemMode : mode) === 'dark';
    const [compare, setCompare] = useState(query.get('compare') === '1');
    const [tab, setTab] = useState(()=>['blade','data','shared','settings','transform','none'].includes(query.get('section'))?query.get('section'):'blade');
    const [selectedFile,setSelectedFile]=useState(query.get('file'));
    const [jump, setJump] = useState(null);
    const [transformPreview, setTransformPreview] = useState(null);
    const folder = hosted?.activeFolder;
    const applied = transformPreview?.sample === view?.sample && transformPreview?.folder === folder ? transformPreview?.data : undefined;
    useEffect(() => { setTransformPreview(null); }, [view?.sample, folder]);
    const [reports, setReports] = useState({});
    const [output,setOutput]=useState([]);
    const [panel,setPanel]=useState(()=>{const saved=panelLayout(storage(panelKey));return ['validation','playground'].includes(query.get('section'))?{...saved,open:true,tab:query.get('section')==='validation'?'problems':'transform'}:saved;});
    useEffect(()=>remember(panelKey,JSON.stringify(panel)),[panel]);
    const [displaySettings,setDisplaySettings]=useState({profileId:'og',orientation:'landscape',depth:null});
    const profile=deviceProfile(displaySettings.profileId,displaySettings.orientation,displaySettings.depth);
    const frameworkContext=useFrameworkContext(view?.plugin);
    const frameworkIndex=useFrameworkIndex(frameworkContext);
    const [testData,setTestData]=useState(null);
    const testPayload=testData?.sample===view?.sample?testData?.payload:undefined;
    useEffect(()=>setTestData(null),[view?.sample,applied]);
    function openDeveloper(tab){setPanel(old=>({...old,tab,open:true}));}
    function applyTransform(data){setTestData(null);setTransformPreview({sample:view.sample,folder,data});}
    const [layout,setLayout]=useState(()=>studioLayout(storage(layoutKey)));
    const {share,focus,density}=layout;
    const setShare=share=>setLayout(old=>({...old,share}));
    const setFocus=focus=>setLayout(old=>({...old,focus}));
    const [mobileView,setMobileView]=useState('preview');
    const narrow=useMediaQuery('(max-width:767px)');
    useEffect(()=>remember(layoutKey,JSON.stringify(layout)),[layout]);
    const docked = useMediaQuery('(min-width:1100px)');
    const [dockOpen, setDockOpen] = useState(() => storage(sidebarKey) !== 'false');
    const [mobileOpen, setMobileOpen] = useState(false);
    const sidebarOpen = docked ? dockOpen : mobileOpen;
    const [operation, setOperation] = useState(null);
    const tabsKey=fileTabKey(hosted?.baselineScope??'local');
    const [openTabs,setOpenTabs]=useState(()=>restoreFileTabs(storage(tabsKey)));
    const activeFile=currentFile(view,tab,selectedFile);
    const visibleTabs=workspace?reconcileFileTabs(openTabs,catalog):[];
    const [online,setOnline]=useState(navigator.onLine);
    useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
    const [tool,setTool]=useState(null);
    const shortcutHandler=useRef(null);
    const [sidebarView,setSidebarView]=useState('explorer');
    const [buildTool,setBuildTool]=useState('components');
    const [visitedTools,setVisitedTools]=useState({});
    const insertTarget=useRef(null);
    const [insertNotice,setInsertNotice]=useState('');
    useEffect(()=>setInsertNotice(''),[activeFile?.id]);
    const bladeSelected=Boolean(activeFile&&['blade','shared'].includes(activeFile.section)&&view?.sections.find(s=>s.key===activeFile.section)?.files.find(f=>f.id===activeFile.id)?.writable);
    const fixtureFile=view?.sections.find(s=>s.key==='data')?.files[0];
    const fixtureText=fixtureFile?fileDraft(fixtureFile,model.drafts).text:'{}';
    function openSidebar(name){const build=['assets','components','data'].includes(name);if(build){setBuildTool(name);setVisitedTools(old=>({...old,[name]:true}));name='build';}else if(name==='build'){setVisitedTools(old=>({...old,[buildTool]:true}));}else setVisitedTools(old=>({...old,[name]:true}));setSidebarView(name);setInsertNotice('');if(docked){setDockOpen(true);remember(sidebarKey,'true');}else setMobileOpen(true);}
    function selectBuildTool(name){setBuildTool(name);setVisitedTools(old=>({...old,[name]:true}));setInsertNotice('');}
    function selectSidebar(name){if(sidebarOpen&&sidebarView===name)toggleSidebar();else openSidebar(name);}
    function insertSnippet(value){if(loading||!bladeSelected||insertTarget.current?.id!==activeFile.id||!insertTarget.current.insert(value)){setInsertNotice('Open an editable Blade file and exit diff mode before inserting.');return;}setInsertNotice('Inserted into '+activeFile.name+' · unsaved draft');if(!docked){setMobileOpen(false);setMobileView('code');}if(focus==='preview')setFocus('workbench');}
    const [welcome,setWelcome]=useState(()=>storage(onboardingKey)!=='seen');
    function closeWelcome(){remember(onboardingKey,'seen');setWelcome(false);}
    useEffect(()=>{if(workspace&&!loading)setOpenTabs(old=>rememberFileTab(reconcileFileTabs(old,catalog),currentFile(view,tab,selectedFile)));},[workspace,tab,selectedFile,loading]);
    useEffect(()=>{if(workspace&&!loading)remember(tabsKey,JSON.stringify(visibleTabs.map(({id,sample,size})=>({id,sample,size}))));},[openTabs,workspace,loading,tabsKey]);
    const selectedSource=view?.sections.find(s=>s.key===tab)?.files.find(f=>f.id===activeFile?.id);
    function resetLayout(){
        setLayout(studioLayout(null));setPanel(panelLayout(null));
        setDockOpen(true);remember(sidebarKey,'true');setSidebarView('explorer');
        setMobileOpen(false);setMobileView('preview');
    }
    shortcutHandler.current=e=>{
        if(tool||welcome||operation||document.activeElement?.closest('[role="dialog"],[role="menu"]'))return;
        const action=shortcutAction(e);if(!action)return;
        if(['save','panel','previous','next'].includes(action)&&!view)return;
        e.preventDefault();
        if(action==='commands'||action==='files')setTool(action);
        else if(action==='search')openSidebar('search');
        else if(action==='sidebar')toggleSidebar();
        else if(action==='panel')setPanel(old=>({...old,open:!old.open}));
        else if(action==='save'){if(!loading&&selectedSource?.writable&&model.drafts[selectedSource.id]&&!model.saves[selectedSource.id]?.pending&&!model.saves[selectedSource.id]?.conflict)model.save(selectedSource);}
        else {const next=adjacentFile(visibleTabs,activeFile?.id,action==='previous'?-1:1);if(next)openWorkspaceTab(next);}
    };
    useEffect(()=>{const listener=e=>shortcutHandler.current?.(e);window.addEventListener('keydown',listener,true);return()=>window.removeEventListener('keydown',listener,true);},[]);

    useEffect(() => {
        if (!workspace) return;
        const parameters = view ? { sample: view.sample, size: view.size } : {};
        if (compare) parameters.compare = '1';
        if(view){parameters.section=tab;if(activeFile)parameters.file=activeFile.id;}
        history.replaceState(null, '', route(parameters));
    }, [workspace, view, compare, tab, selectedFile]);

    const onReport = useCallback((key, report) => {
        setReports(previous => ({ ...previous, [key]: report }));
        if(!report.pending){const at=Date.now();setOutput(old=>appendRenderOutput(old,key,report,at));}
    }, []);

    function toggleSidebar() {
        if (docked) {
            remember(sidebarKey, String(!dockOpen));
            setDockOpen(!dockOpen);
        } else {
            setMobileOpen(!mobileOpen);
        }
    }

    function changeView(sample, size) {
        if (sample === view?.sample && size === view?.size) return;
        setJump(null);
        model.load(sample, size);
    }

    async function openWorkspaceTab(entry) {
        if(loading)return false;
        if(entry.sample!==view?.sample||entry.size!==view?.size){
            if(!await model.load(entry.sample,entry.size))return false;
        }
        chooseTab(entry.section,entry.id);
        return true;
    }
    async function closeWorkspaceTab(entry) {
        if(loading)return;
        const {remaining,next}=closeFileTab(visibleTabs,entry.id,activeFile?.id);
        if(next&&!await openWorkspaceTab(next))return;
        if(next===null)chooseTab('none');
        setOpenTabs(old=>old.filter(t=>t.id!==entry.id));
    }
    function openPlugin(plugin) {
        if(loading)return;
        const previous=[...visibleTabs].reverse().find(t=>t.plugin===plugin.key);
        const file=previous??plugin.files?.find(f=>f.section==='blade');
        if(file)openWorkspaceTab(file).then(ok=>{if(ok)setMobileOpen(false);});
        else if(plugin.states[0]){chooseTab('blade');changeView(plugin.states[0].sample,'full');setMobileOpen(false);}
    }
    function chooseTab(next,id=null) {
        if(next==='playground'||next==='validation'){openDeveloper(next==='playground'?'transform':'problems');return;}
        if(narrow)setMobileView('code');
        if(focus==='preview')setFocus('workbench');
        setJump(null);
        setSelectedFile(id);
        setTab(next);
    }
    async function openExplorerFile(file){
        const same=file.plugin===view?.plugin;
        const size=file.section==='blade'?file.size:same?view.size:file.size;
        const sample=file.section==='data'?file.sample:same?view.sample:file.sample;
        if(await openWorkspaceTab({...file,size,sample}))setMobileOpen(false);
    }
    function focusPreview(){if(narrow)setMobileView('preview');else setFocus(focus==='preview'?'workbench':'preview');}
    function chooseSize(size) {
        if (compare && size !== view.size) chooseTab('blade');
        changeView(view.sample, size);
    }

    function manage(mode, plugin, fixtureContent) {
        setOperation({ mode, plugin, fixtureContent });
    }

    async function openSearchResult(match){
        const file=match.file;
        if(await model.load(file.sample,file.size)){
            chooseTab(file.section,file.id);setJump({file:file.id,line:match.line,column:match.column});if(!docked)setMobileOpen(false);
        }
    }
    async function jumpToProblem(key,error){
        const file=active?.files?.find(f=>f.id===error.file);
        if(!file)return;
        const size=file.section==='blade'?key:view.size;
        const sample=file.section==='data'?file.sample:view.sample;
        if(await openWorkspaceTab({...file,size,sample})){setJump({...error});setPanel(old=>({...old,open:false}));}
    }
    const commands=[
        {id:'studio-settings',label:'Studio settings',run:()=>setTool('settings')},
        {id:'quick-open',label:'Quick open file',hint:'Ctrl/⌘+P',run:()=>setTool('files')},
        {id:'reset-layout',label:'Reset workspace layout',run:resetLayout},
        {id:'help',label:'Getting started and help',run:()=>setWelcome(true)},
        {id:'workbench',label:'Layout: Workbench',run:()=>setFocus('workbench')},
        {id:'code-only',label:'Layout: Code only',run:()=>{setFocus('code');setMobileView('code');}},
        {id:'preview-only',label:'Layout: Display only',run:()=>{setFocus('preview');setMobileView('preview');}},
        {id:'density',label:density==='compact'?'Use comfortable density':'Use compact density',run:()=>setLayout(old=>({...old,density:old.density==='compact'?'comfortable':'compact'}))},
        {id:'search',label:'Search workspace',hint:'Ctrl/⌘+Shift+F',run:()=>openSidebar('search'),disabled:!view},
        ...[['assets','Open asset manager'],['components','Open component library'],['data','Open JSON data explorer']].map(([name,label])=>({id:name,label,disabled:!view,run:()=>openSidebar(name)})),
        {id:'theme',label:dark?'Switch to Paper Light':'Switch to Midnight Ink',run:()=>setMode(dark?'light':'dark')},
        {id:'sidebar',label:'Toggle plugin sidebar',run:toggleSidebar},
        {id:'new',label:'New plugin',disabled:!workspace?.canManage,run:()=>manage('create')},
        {id:'compare',label:compare?'Single layout preview':'Compare all layouts',disabled:!view,run:()=>setCompare(!compare)},
        ...((view?.sections??[]).map(s=>({id:'section-'+s.key,label:'Open '+s.label,run:()=>chooseTab(s.key)}))),
        {id:'playground',label:'Open transform playground',disabled:!view,run:()=>chooseTab('playground')},
        {id:'validate',label:'Validate plugin',disabled:!view,run:()=>openDeveloper('problems')},
        {id:'output',label:'Show render output',disabled:!view,run:()=>openDeveloper('output')},
        {id:'tests',label:'Show test results',disabled:!view,run:()=>openDeveloper('tests')},
        {id:'toggle-panel',label:'Toggle developer panel',disabled:!view,run:()=>setPanel(old=>({...old,open:!old.open}))},
        ...((view?.sections.find(s=>s.key===tab)?.files??[]).filter(file=>file.id===activeFile?.id&&file.writable&&model.drafts[file.id]&&!model.saves[file.id]?.pending&&!model.saves[file.id]?.conflict).map(file=>({id:'save-'+file.id,label:'Save '+file.name,run:()=>model.save(file)}))),
        ...catalog.map(p=>({id:'plugin-'+p.key,label:'Open plugin: '+p.label,run:()=>openPlugin(p)})),
        ...catalog.flatMap(p=>(p.files??[]).map(file=>({id:'file-'+file.id,label:'Open '+file.name+' · '+p.label,keywords:file.id,run:()=>openExplorerFile(file)}))),
    ];
    const layouts = view?.layouts.filter(layout => compare || layout.key === view.size) ?? [];
    const applicableReports = layouts.map(layout => reports[layout.key]).filter(report => report?.sample === view?.sample);
    const sourceReport = applicableReports.find(report => report.error?.line)
        ?? applicableReports.find(report => report.error)
        ?? { pending: !applicableReports.length || applicableReports.some(report => report.pending) };
    return <Box className={'app-shell studio-shell density-'+density}>
        <ActivityRail open={sidebarOpen} activeView={sidebarView} onExplorer={()=>selectSidebar('explorer')} onSearch={()=>selectSidebar('search')} onBuild={()=>selectSidebar('build')} onTheme={()=>setMode(dark?'light':'dark')} dark={dark} hasView={Boolean(view)} onSettings={()=>setTool('settings')}/>
        <PluginSidebar docked={docked} open={sidebarOpen} onClose={() => setMobileOpen(false)} onToggle={toggleSidebar}
            dark={dark} onToggleTheme={() => setMode(dark ? 'light' : 'dark')} catalog={catalog}
            active={view?.plugin} canManage={workspace?.canManage} drafts={model.drafts}
            sidebarView={sidebarView} onSelectView={openSidebar} buildTool={buildTool} onSelectBuildTool={selectBuildTool} hasView={Boolean(view)} toolContent={<>
                {visitedTools.search&&<Box hidden={sidebarView!=='search'}><GlobalSearch embedded active={sidebarOpen&&sidebarView==='search'} model={model} onOpen={openSearchResult}/></Box>}
                {view&&sidebarView==='build'&&<Box className="studio-insert-target"><Typography variant="caption" color="text.secondary">{bladeSelected?'Insert into '+activeFile.name:'Open an editable Blade file to insert snippets.'}</Typography>{insertNotice&&<Typography role="status" variant="caption" color="primary">{insertNotice}</Typography>}</Box>}
                {view&&visitedTools.assets&&<Box hidden={sidebarView!=='build'||buildTool!=='assets'}><AssetManager key={view.plugin} embedded plugin={view.plugin} canInsert={bladeSelected&&!loading} onInsert={insertSnippet}/></Box>}
                {view&&visitedTools.components&&<Box hidden={sidebarView!=='build'||buildTool!=='components'}><ComponentLibrary embedded frameworkContext={frameworkContext} profile={profile} layout={view.size} canInsert={bladeSelected&&!loading} onInsert={insertSnippet}/></Box>}
                {view&&visitedTools.data&&<Box hidden={sidebarView!=='build'||buildTool!=='data'}><DataExplorer key={view.sample} embedded fixture={fixtureText} previewData={testPayload??applied} canInsert={bladeSelected&&!loading} onInsert={insertSnippet}/></Box>}
            </>} view={view} activeFile={activeFile?.id} activeSection={tab} onOpenFile={openExplorerFile} onOpen={openPlugin} onManage={manage} onReload={isHosted ? model.reloadApp : undefined} />
        <Box component="main" className="workspace-body">
            <AppBar position="static" color="inherit" elevation={0}
                sx={{ position: 'relative', bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
                <Toolbar variant="dense" disableGutters sx={{ minHeight: 40, px: {xs:0.75,sm:1}, gap: {xs:0.25,sm:0.75} }}>
                    {narrow && <><SidebarToggle open={mobileOpen} onClick={toggleSidebar}/><StudioMark size={24}/></>}
                    <Typography className="studio-workspace-title" variant="h6" component="h1" fontWeight={600} noWrap sx={{minWidth:0,flexShrink:1,fontSize:'0.875rem'}}>
                        {active?.label ?? 'Plugins'}
                    </Typography>
                    {hosted?.activeFolder && <Typography variant="caption" color="text.secondary" noWrap>Local folder</Typography>}
                    <Box sx={{flex:1}}/>
                    <Button className="studio-command" color="inherit" size="small" aria-label="Command palette" title="Ctrl/⌘+K" onClick={()=>setTool('commands')} startIcon={<Search size={16}/>} sx={{minWidth:32}}><span>Search or run a command</span><kbd>Ctrl K</kbd></Button>
                    {!narrow&&view&&<LayoutControls focus={focus} onChange={setFocus}/>}

                    <Button size="small" aria-label="Help and getting started" title={'LaraPaper Studio v'+version} onClick={()=>setWelcome(true)} sx={{minWidth:32}}><CircleHelp size={18}/></Button>
                    {isHosted && <WorkspaceMenu model={model} />}
                </Toolbar>
                {loading && <LinearProgress aria-label="Loading plugin files" sx={{ position: 'absolute', inset: 'auto 0 0' }} />}
            </AppBar>

            {(tool==='commands'||tool==='files')&&<CommandPalette key={tool} commands={tool==='files'?commands.filter(c=>c.id.startsWith('file-')):commands} quickOpen={tool==='files'} onClose={()=>setTool(null)}/>}
            {tool==='settings'&&<StudioSettings mode={mode} onTheme={setMode} layout={layout} onDensity={density=>setLayout(old=>({...old,density}))} onReset={resetLayout} onClose={()=>setTool(null)}/>}

            {!online&&<Alert severity="info" sx={{py:0}}>Offline · local editing may continue; remote assets and live requests require a connection.</Alert>}
            {model.error && <Alert severity="error" action={<Button color="inherit" startIcon={<RefreshCw size={16} aria-hidden="true" />} onClick={model.retry}>Retry</Button>}>
                {model.error}
            </Alert>}
            {model.notice && <Alert severity="warning">{model.notice}</Alert>}
            {model.draftError && <Alert severity="warning">{model.draftError}</Alert>}
            {model.historyError && <Alert severity="warning">{model.historyError}</Alert>}
            {!workspace && loading && <Box className="empty-content"><CircularProgress size={26} aria-label="Loading preview" /></Box>}
            {workspace && !view && <Stack className="empty-content" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Typography component="h2" variant="h6">No plugins yet</Typography>
                {workspace.canManage
                    ? !sidebarOpen && <Button variant="contained" startIcon={<Plus size={16} aria-hidden="true" />} onClick={() => manage('create')}>New plugin</Button>
                    : <Typography color="text.secondary">The plugins folder needs to be writable to create a plugin.</Typography>}
            </Stack>}
            {view && <Box className={'preview-workspace focus-'+focus+' mobile-'+mobileView} style={{ '--editor-share': share + 'fr', '--preview-share': 100 - share + 'fr' }}>
                <SourcePane view={view} frameworkContext={frameworkContext} frameworkIndex={frameworkIndex} dark={dark} model={model} tab={tab} setTab={chooseTab} activeFile={activeFile?.id} fileTabs={<FileTabs tabs={visibleTabs} active={activeFile?.id} drafts={model.drafts} loading={loading} onOpen={openWorkspaceTab} onClose={closeWorkspaceTab}/>} onExplorer={()=>openSidebar('explorer')} onTool={openSidebar} insertTarget={insertTarget}
                    report={sourceReport} jump={jump} setJump={setJump}
                    previewData={testPayload??applied} onDeveloper={openDeveloper} />
                <Divider share={share} setShare={setShare} />
                <PreviewPane view={view} layouts={layouts} compare={compare} setCompare={setCompare}
                    chooseSize={chooseSize} states={active.states}
                    chooseState={sample => changeView(sample, view.size)} addState={() => manage('create-state', active)} renameState={() => manage('rename-state', active)} deleteState={() => manage('delete-state', active)}
                    model={model} reports={reports} onReport={onReport} transformData={applied} testPayload={testPayload} onClearTest={()=>setTestData(null)} onOpenTests={()=>openDeveloper('tests')} displaySettings={displaySettings} setDisplaySettings={setDisplaySettings} frameworkContext={frameworkContext} />
            </Box>}
            {view&&<DeveloperPanel key={view.sample} view={view} model={model} panel={panel} onPanel={setPanel} profile={profile} frameworkContext={frameworkContext} states={active.states} reports={reports} output={output} onClearOutput={()=>setOutput([])} onJump={jumpToProblem} transformData={applied} onTransform={applyTransform} onClearTransform={()=>setTransformPreview(null)} onSaveFixture={view.canAddState?data=>manage('create-state',active,data):undefined} onTestApply={payload=>setTestData({sample:view.sample,payload})}/>}
            {view&&<MobileNav active={mobileOpen?'files':mobileView} onChange={setMobileView} onFiles={()=>openSidebar('explorer')}/>}
            <StudioStatus view={view} model={model} report={sourceReport} online={online} isHosted={isHosted} folder={folder} version={version} tab={tab} onProblems={()=>openDeveloper('problems')}/>
        </Box>
        {workspace&&!loading&&welcome&&<Welcome catalog={catalog} canManage={workspace.canManage} isHosted={isHosted} onOpenPlugin={openPlugin} onImportExample={isHosted&&workspace.canManage?async key=>{const response=await fetch(new URL('examples/'+key+'.zip',window.location.href));if(!response.ok)throw new Error('Could not download the example recipe.');const file=new File([await response.blob()],key+'.zip',{type:'application/zip'});await model.importZip(file);}:undefined} onCreate={()=>manage('create')} onClose={closeWelcome}/>}
        {operation && <PluginDialog operation={operation} model={model}
            onStateCreated={() => chooseTab('data')} onClose={() => setOperation(null)} />}
    </Box>;
}

createRoot(document.getElementById('root')).render(
    <ThemeProvider theme={theme} modeStorageKey={themeKey}>
        <CssBaseline enableColorScheme />
        <App />
    </ThemeProvider>,
);
