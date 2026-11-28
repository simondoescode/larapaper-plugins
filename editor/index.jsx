import { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
    Alert, AppBar, Box, Button, CircularProgress, CssBaseline, LinearProgress, Stack, Toolbar, Typography, useMediaQuery,
} from '@mui/material';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { PluginDialog, PluginSidebar } from './plugins';
import { SourcePane } from './source-pane';
import { PreviewPane } from './preview-pane';
import { Divider, PanelIcon, Picker, ThemeIcon } from './ui';
import { route, useWorkspace } from './workspace';
import './editor.css';

const query = new URLSearchParams(window.location.search);
const mediaTheme = window.matchMedia('(prefers-color-scheme: dark)');
const themeKey = 'larapaper-theme';
const sidebarKey = 'larapaper-plugins-sidebar';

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

function appearance(dark) {
    return createTheme({
        palette: {
            mode: dark ? 'dark' : 'light',
            primary: { main: dark ? '#a9d7bc' : '#305e4d', contrastText: dark ? '#15261e' : '#fff' },
            background: { default: dark ? '#171e1b' : '#eef1ed', paper: dark ? '#202a25' : '#fff' },
        },
        shape: { borderRadius: 8 },
        typography: { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
        components: {
            MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { textTransform: 'none' } } },
            MuiTab: { styleOverrides: { root: { textTransform: 'none', minWidth: 0, minHeight: 42, paddingInline: 12 } } },
            MuiTabs: { styleOverrides: { root: { minHeight: 42 } } },
            MuiToggleButton: { styleOverrides: { root: { textTransform: 'none' } } },
        },
    });
}

function App() {
    const model = useWorkspace(query.get('sample') ?? '', query.get('size') ?? 'full');
    const { workspace, loading } = model;
    const view = workspace?.view;
    const catalog = workspace?.plugins ?? [];
    const active = catalog.find(plugin => plugin.key === view?.plugin);
    const [preferred, setPreferred] = useState(() => storage(themeKey));
    const [systemDark, setSystemDark] = useState(mediaTheme.matches);
    const dark = preferred === 'dark' || (preferred !== 'light' && systemDark);
    const theme = useMemo(() => appearance(dark), [dark]);
    const [compare, setCompare] = useState(query.get('compare') === '1');
    const [greys, setGreys] = useState(query.get('greys') === '1');
    const [tab, setTab] = useState('blade');
    const [jump, setJump] = useState(null);
    const [reports, setReports] = useState({});
    const [share, setShare] = useState(40);
    const docked = useMediaQuery('(min-width:1100px)');
    const [dockOpen, setDockOpen] = useState(() => storage(sidebarKey) === 'true');
    const [mobileOpen, setMobileOpen] = useState(false);
    const sidebarOpen = docked ? dockOpen : mobileOpen;
    const [operation, setOperation] = useState(null);

    useEffect(() => {
        function update(event) { setSystemDark(event.matches); }
        mediaTheme.addEventListener('change', update);
        return () => mediaTheme.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    }, [dark]);

    useEffect(() => {
        if (!workspace) return;
        const parameters = view ? { sample: view.sample, size: view.size } : {};
        if (compare) parameters.compare = '1';
        if (greys) parameters.greys = '1';
        history.replaceState(null, '', route(parameters));
    }, [workspace, view, compare, greys]);

    const onReport = useCallback((key, report) => {
        setReports(previous => ({ ...previous, [key]: report }));
    }, []);

    function toggleTheme() {
        const next = dark ? 'light' : 'dark';
        remember(themeKey, next);
        setPreferred(next);
    }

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

    function manage(mode, plugin) {
        setOperation({ mode, plugin });
    }

    const layouts = view?.layouts.filter(layout => compare || layout.key === view.size) ?? [];
    const applicableReports = layouts.map(layout => reports[layout.key]).filter(report => report?.sample === view?.sample && report.greys === greys);
    const sourceReport = applicableReports.find(report => report.error?.line)
        ?? applicableReports.find(report => report.error)
        ?? { pending: !applicableReports.length || applicableReports.some(report => report.pending) };

    return <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box component="main" className="app-shell">
            <AppBar position="static" color="inherit" elevation={0} className="workspace-header">
                <Toolbar variant="dense" className="top-toolbar">
                    <Typography component="h1" variant="subtitle1" className="app-title">LaraPaper preview</Typography>
                    {workspace && (catalog.length || workspace.canManage) ? <Button variant={sidebarOpen ? 'outlined' : 'text'}
                        startIcon={<PanelIcon />} onClick={toggleSidebar} aria-controls={sidebarOpen ? 'plugin-sidebar' : undefined}
                        aria-expanded={sidebarOpen} className="top-plugins">
                        Plugins
                    </Button> : null}
                    {active && <Stack direction="row" gap={1.5} className="selection-controls">
                        <Picker label="Plugin" id="plugin" value={active.key} onChange={key => openPlugin(catalog.find(plugin => plugin.key === key))}
                            options={catalog.map(plugin => ({ value: plugin.key, label: plugin.label }))} />
                        {active.states.length > 1 && <Picker label="State" id="state" value={view.sample} onChange={sample => changeView(sample, view.size)}
                            options={active.states.map(state => ({ value: state.sample, label: state.label }))} />}
                    </Stack>}
                    <Button className="theme-button" onClick={toggleTheme} startIcon={<ThemeIcon dark={dark} />} aria-pressed={dark}>
                        Dark mode
                    </Button>
                </Toolbar>
                {loading && <LinearProgress className="workspace-progress" aria-label="Loading plugin files" />}
            </AppBar>
            {model.error && <Alert severity="error" action={<Button color="inherit" onClick={model.retry}>Retry</Button>}>
                {model.error}
            </Alert>}
            {model.notice && <Alert severity="warning">{model.notice}</Alert>}
            <Box className="workspace-body">
                {workspace && <PluginSidebar docked={docked} open={sidebarOpen} onClose={() => setMobileOpen(false)}
                    catalog={catalog} active={view?.plugin} canManage={workspace.canManage} drafts={model.drafts}
                    onOpen={openPlugin} onManage={manage} />}
                {!workspace && loading && <Box className="empty-content"><CircularProgress size={26} aria-label="Loading preview" /></Box>}
                {workspace && !view && <Stack className="empty-content" gap={1.5} alignItems="center">
                    <Typography component="h2" variant="h6">No plugins yet</Typography>
                    {workspace.canManage
                        ? !sidebarOpen && <Button variant="contained" onClick={() => manage('create')}>New plugin</Button>
                        : <Typography color="text.secondary">The plugins folder needs to be writable to create a plugin.</Typography>}
                </Stack>}
                {view && <Box className="preview-workspace" style={{ '--editor-share': share + 'fr', '--preview-share': 100 - share + 'fr' }}>
                    <SourcePane view={view} dark={dark} model={model} tab={tab} setTab={chooseTab}
                        report={sourceReport} jump={jump} setJump={setJump} />
                    <Divider share={share} setShare={setShare} />
                    <PreviewPane view={view} layouts={layouts} compare={compare} setCompare={setCompare} greys={greys}
                        setGreys={setGreys} chooseSize={chooseSize} model={model} reports={reports} onReport={onReport} />
                </Box>}
            </Box>
            {operation && <PluginDialog operation={operation} model={model} onClose={() => setOperation(null)} />}
        </Box>
    </ThemeProvider>;
}

createRoot(document.getElementById('root')).render(<App />);
