import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Plus, RefreshCw, Search, Command, CircleHelp } from 'lucide-react';
import {
    Alert, AppBar, Box, Button, CircularProgress, CssBaseline, LinearProgress, Stack, Toolbar, Typography, useMediaQuery,
} from '@mui/material';
import { createTheme, ThemeProvider, useColorScheme } from '@mui/material/styles';
import { PluginBadge, PluginDialog, PluginSidebar, SidebarToggle, WorkspaceMenu } from './plugins';
import { SourcePane } from './source-pane';
import { PreviewPane } from './preview-pane';
import { CommandPalette, GlobalSearch, WorkspaceTabs } from './productivity';
import { Welcome } from './welcome';
import { onboardingKey, version } from './release.mjs';
import { rememberTab } from './productivity.mjs';
import { Divider } from './ui';
import { route, useWorkspace } from './workspace';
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
    colorSchemes: {
        light: {
            palette: {
                primary: { main: '#2e6656', contrastText: '#fff' },
                background: { default: '#fbfcfa', paper: '#fff' },
                text: { primary: '#22302a', secondary: '#4e6157' },
                divider: '#d8e3db',
                action: { hover: 'rgba(46, 102, 86, 0.07)', selected: 'rgba(46, 102, 86, 0.13)' },
                workspace: { sidebar: '#eff5ef', display: '#edf3ef' },
            },
        },
        dark: {
            palette: {
                primary: { main: '#a5d7c2', contrastText: '#173429' },
                background: { default: '#1b231f', paper: '#222d26' },
                text: { primary: '#e8f0eb', secondary: '#b6c9be' },
                divider: '#3b4b41',
                action: { hover: 'rgba(165, 215, 194, 0.08)', selected: 'rgba(165, 215, 194, 0.15)' },
                workspace: { sidebar: '#223029', display: '#263731' },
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
    const [tab, setTab] = useState('blade');
    const [jump, setJump] = useState(null);
    const [transformPreview, setTransformPreview] = useState(null);
    const folder = hosted?.activeFolder;
    const applied = transformPreview?.sample === view?.sample && transformPreview?.folder === folder ? transformPreview?.data : undefined;
    useEffect(() => { setTransformPreview(null); }, [view?.sample, folder]);
    const [reports, setReports] = useState({});
    const [share, setShare] = useState(40);
    const docked = useMediaQuery('(min-width:1100px)');
    const [dockOpen, setDockOpen] = useState(() => storage(sidebarKey) !== 'false');
    const [mobileOpen, setMobileOpen] = useState(false);
    const sidebarOpen = docked ? dockOpen : mobileOpen;
    const [operation, setOperation] = useState(null);
    const [openTabs,setOpenTabs]=useState([]);
    const [online,setOnline]=useState(navigator.onLine);
    useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
    const [tool,setTool]=useState(null);
    const [welcome,setWelcome]=useState(()=>storage(onboardingKey)!=='seen');
    function closeWelcome(){remember(onboardingKey,'seen');setWelcome(false);}
    useEffect(()=>{if(view&&!loading)setOpenTabs(old=>rememberTab(old.filter(t=>catalog.some(p=>p.key===t.plugin)),view,tab));},[view,tab,loading]);
    useEffect(()=>{const shortcut=e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();setTool('commands');}else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();setTool('search');}};window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);},[]);

    useEffect(() => {
        if (!workspace) return;
        const parameters = view ? { sample: view.sample, size: view.size } : {};
        if (compare) parameters.compare = '1';
        history.replaceState(null, '', route(parameters));
    }, [workspace, view, compare]);

    const onReport = useCallback((key, report) => {
        setReports(previous => ({ ...previous, [key]: report }));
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
        if(entry.plugin===view?.plugin||loading)return false;
        setJump(null);
        if(await model.load(entry.sample,entry.size)){setTab(entry.section);return true;}
        return false;
    }
    function closeWorkspaceTab(entry) {
        if(loading)return;
        const remaining=openTabs.filter(t=>t.plugin!==entry.plugin);
        if(!remaining.length)return;
        if(entry.plugin===view?.plugin){openWorkspaceTab(remaining.at(-1)).then(ok=>{if(ok)setOpenTabs(old=>old.filter(t=>t.plugin!==entry.plugin));});}
        else setOpenTabs(remaining);
    }
    function openPlugin(plugin) {
        const existing=openTabs.find(t=>t.plugin===plugin.key);
        if(existing)openWorkspaceTab(existing);
        else if (plugin.key !== view?.plugin) { chooseTab('blade');changeView(plugin.states[0].sample, view?.size ?? 'full'); }
        setMobileOpen(false);
    }

    function chooseTab(next) {
        setJump(null);
        setTab(next);
    }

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
            setTab(file.section);setJump({file:file.id,line:match.line,column:match.column});
        }
    }
    const commands=[
        {id:'help',label:'Getting started and help',run:()=>setWelcome(true)},
        {id:'search',label:'Search workspace',hint:'Ctrl/⌘+Shift+F',run:()=>setTool('search'),disabled:!view},
        {id:'theme',label:dark?'Switch to light mode':'Switch to dark mode',run:()=>setMode(dark?'light':'dark')},
        {id:'sidebar',label:'Toggle plugin sidebar',run:toggleSidebar},
        {id:'new',label:'New plugin',disabled:!workspace?.canManage,run:()=>manage('create')},
        {id:'compare',label:compare?'Single layout preview':'Compare all layouts',disabled:!view,run:()=>setCompare(!compare)},
        ...((view?.sections??[]).map(s=>({id:'section-'+s.key,label:'Open '+s.label,run:()=>chooseTab(s.key)}))),
        {id:'playground',label:'Open transform playground',disabled:!view,run:()=>chooseTab('playground')},
        {id:'validate',label:'Validate plugin',disabled:!view,run:()=>chooseTab('validation')},
        ...((view?.sections.find(s=>s.key===tab)?.files??[]).filter(file=>file.writable&&model.drafts[file.id]&&!model.saves[file.id]?.pending&&!model.saves[file.id]?.conflict).map(file=>({id:'save-'+file.id,label:'Save '+file.name,run:()=>model.save(file)}))),
        ...catalog.map(p=>({id:'plugin-'+p.key,label:'Open plugin: '+p.label,run:()=>openPlugin(p)})),
    ];
    const layouts = view?.layouts.filter(layout => compare || layout.key === view.size) ?? [];
    const applicableReports = layouts.map(layout => reports[layout.key]).filter(report => report?.sample === view?.sample);
    const sourceReport = applicableReports.find(report => report.error?.line)
        ?? applicableReports.find(report => report.error)
        ?? { pending: !applicableReports.length || applicableReports.some(report => report.pending) };
    return <Box className="app-shell">
        <PluginSidebar docked={docked} open={sidebarOpen} onClose={() => setMobileOpen(false)} onToggle={toggleSidebar}
            dark={dark} onToggleTheme={() => setMode(dark ? 'light' : 'dark')} catalog={catalog}
            active={view?.plugin} canManage={workspace?.canManage} drafts={model.drafts}
            onOpen={openPlugin} onManage={manage} onReload={isHosted ? model.reloadApp : undefined} />
        <Box component="main" className="workspace-body">
            <AppBar position="static" color="inherit" elevation={0}
                sx={{ position: 'relative', bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
                <Toolbar variant="dense" disableGutters sx={{ minHeight: 56, px: {xs:0.75,sm:1.5}, gap: {xs:0.25,sm:1.25} }}>
                    {!docked && <SidebarToggle open={mobileOpen} onClick={toggleSidebar} />}
                    {active && <PluginBadge name={active.label} size={32} />}
                    <Typography variant="h6" component="h1" fontWeight={600} noWrap sx={{minWidth:0,flexShrink:1,fontSize:{xs:'1rem',sm:'1.25rem'}}}>
                        {active?.label ?? 'Plugins'}
                    </Typography>
                    {hosted?.activeFolder && <Typography variant="caption" color="text.secondary" noWrap>Local folder</Typography>}
                    <Box sx={{flex:1}}/>
                    <Button size="small" aria-label="Command palette" title="Ctrl/⌘+K" onClick={()=>setTool('commands')} sx={{minWidth:32}}><Command size={18}/></Button>
                    <Button size="small" aria-label="Search workspace" disabled={!view} onClick={()=>setTool('search')} sx={{minWidth:32}}><Search size={18}/></Button>
                    <Button size="small" aria-label="Help and getting started" title={'LaraPaper Editor v'+version} onClick={()=>setWelcome(true)} sx={{minWidth:32}}><CircleHelp size={18}/></Button>
                    {isHosted && <WorkspaceMenu model={model} />}
                </Toolbar>
                {loading && <LinearProgress aria-label="Loading plugin files" sx={{ position: 'absolute', inset: 'auto 0 0' }} />}
            </AppBar>
            {!!openTabs.length && <WorkspaceTabs tabs={openTabs} active={view?.plugin} drafts={model.drafts} onOpen={openWorkspaceTab} onClose={closeWorkspaceTab}/>}
            {tool==='commands'&&<CommandPalette commands={commands} onClose={()=>setTool(null)}/>}
            {tool==='search'&&<GlobalSearch model={model} onOpen={openSearchResult} onClose={()=>setTool(null)}/>}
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
            {view && <Box className="preview-workspace" style={{ '--editor-share': share + 'fr', '--preview-share': 100 - share + 'fr' }}>
                <SourcePane view={view} dark={dark} model={model} tab={tab} setTab={chooseTab}
                    report={sourceReport} jump={jump} setJump={setJump}
                    previewData={applied} applied={applied !== undefined} onApply={data => setTransformPreview({ sample: view.sample, folder, data })}
                    onClear={() => setTransformPreview(null)} onSaveFixture={view.canAddState ? data => manage('create-state', active, data) : undefined} />
                <Divider share={share} setShare={setShare} />
                <PreviewPane view={view} layouts={layouts} compare={compare} setCompare={setCompare}
                    chooseSize={chooseSize} states={active.states}
                    chooseState={sample => changeView(sample, view.size)} addState={() => manage('create-state', active)} renameState={() => manage('rename-state', active)} deleteState={() => manage('delete-state', active)}
                    model={model} reports={reports} onReport={onReport} transformData={applied} />
            </Box>}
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
