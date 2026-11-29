import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Plus, RefreshCw } from 'lucide-react';
import {
    Alert, AppBar, Box, Button, CircularProgress, CssBaseline, LinearProgress, Stack, Toolbar, Typography, useMediaQuery,
} from '@mui/material';
import { createTheme, ThemeProvider, useColorScheme } from '@mui/material/styles';
import { PluginBadge, PluginDialog, PluginSidebar, SidebarToggle, WorkspaceMenu } from './plugins';
import { SourcePane } from './source-pane';
import { PreviewPane } from './preview-pane';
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

    function openPlugin(plugin) {
        if (plugin.key !== view?.plugin) changeView(plugin.states[0].sample, view?.size ?? 'full');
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
                <Toolbar variant="dense" disableGutters sx={{ minHeight: 56, px: 1.5, gap: 1.25 }}>
                    {!docked && <SidebarToggle open={mobileOpen} onClick={toggleSidebar} />}
                    {active && <PluginBadge name={active.label} size={32} />}
                    <Typography variant="h6" component="h1" fontWeight={600} noWrap>
                        {active?.label ?? 'Plugins'}
                    </Typography>
                    {hosted?.activeFolder && <Typography variant="caption" color="text.secondary" noWrap>Local folder</Typography>}
                    {isHosted && <WorkspaceMenu model={model} />}
                </Toolbar>
                {loading && <LinearProgress aria-label="Loading plugin files" sx={{ position: 'absolute', inset: 'auto 0 0' }} />}
            </AppBar>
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
