import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import MenuIcon from '@mui/icons-material/Menu';
import {
    Alert, AppBar, Box, Button, CircularProgress, CssBaseline, IconButton, LinearProgress, Stack, Toolbar, Tooltip,
    Typography, useMediaQuery,
} from '@mui/material';
import { createTheme, ThemeProvider, useColorScheme } from '@mui/material/styles';
import { PluginDialog, PluginSidebar } from './plugins';
import { SourcePane } from './source-pane';
import { PreviewPane } from './preview-pane';
import { Divider, Picker } from './ui';
import { route, useWorkspace } from './workspace';
import '@fontsource/roboto/latin-300.css';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import './editor.css';

const query = new URLSearchParams(window.location.search);
const themeKey = 'larapaper-theme';
const sidebarKey = 'larapaper-plugins-sidebar';
const theme = createTheme({
    colorSchemes: { dark: true },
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
        if (!workspace) return;
        const parameters = view ? { sample: view.sample, size: view.size } : {};
        if (compare) parameters.compare = '1';
        if (greys) parameters.greys = '1';
        history.replaceState(null, '', route(parameters));
    }, [workspace, view, compare, greys]);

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

    function manage(mode, plugin) {
        setOperation({ mode, plugin });
    }

    const layouts = view?.layouts.filter(layout => compare || layout.key === view.size) ?? [];
    const applicableReports = layouts.map(layout => reports[layout.key]).filter(report => report?.sample === view?.sample && report.greys === greys);
    const sourceReport = applicableReports.find(report => report.error?.line)
        ?? applicableReports.find(report => report.error)
        ?? { pending: !applicableReports.length || applicableReports.some(report => report.pending) };

    return <Box className="app-shell">
        <AppBar position="static" color="default">
            <Toolbar sx={{ flexWrap: 'wrap', gap: 1.5, px: { xs: 1, sm: 2 }, py: 1 }}>
                {workspace && (catalog.length || workspace.canManage) ? <Tooltip title="Plugins">
                    <IconButton color="inherit" aria-label="Plugins" aria-expanded={sidebarOpen}
                        aria-controls={sidebarOpen ? 'plugin-sidebar' : undefined} onClick={toggleSidebar}>
                        <MenuIcon />
                    </IconButton>
                </Tooltip> : null}
                <Typography component="h1" variant="h6" noWrap sx={{ flex: 1, minWidth: 0 }}>LaraPaper preview</Typography>
                {active && <Box sx={{ order: { xs: 1, sm: 0 }, flexBasis: { xs: '100%', sm: 'auto' } }}>
                    <Picker label="Plugin" id="plugin" value={active.key} onChange={key => openPlugin(catalog.find(plugin => plugin.key === key))}
                        options={catalog.map(plugin => ({ value: plugin.key, label: plugin.label }))}
                        sx={{ width: { xs: '100%', sm: 180 } }} />
                </Box>}
                <Tooltip title={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
                    <IconButton color="inherit" aria-label="Dark mode" aria-pressed={dark}
                        onClick={() => setMode(dark ? 'light' : 'dark')}>
                        {dark ? <LightModeIcon /> : <DarkModeIcon />}
                    </IconButton>
                </Tooltip>
            </Toolbar>
            {loading && <LinearProgress aria-label="Loading plugin files" sx={{ position: 'absolute', inset: 'auto 0 0' }} />}
        </AppBar>
        {model.error && <Alert severity="error" action={<Button color="inherit" onClick={model.retry}>Retry</Button>}>
            {model.error}
        </Alert>}
        {model.notice && <Alert severity="warning">{model.notice}</Alert>}
        <Box component="main" className="workspace-body">
            {workspace && <PluginSidebar docked={docked} open={sidebarOpen} onClose={() => setMobileOpen(false)}
                catalog={catalog} active={view?.plugin} canManage={workspace.canManage} drafts={model.drafts}
                onOpen={openPlugin} onManage={manage} />}
            {!workspace && loading && <Box className="empty-content"><CircularProgress size={26} aria-label="Loading preview" /></Box>}
            {workspace && !view && <Stack className="empty-content" spacing={1.5} sx={{ alignItems: 'center' }}>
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
                    setGreys={setGreys} chooseSize={chooseSize} states={active.states}
                    chooseState={sample => changeView(sample, view.size)} addState={() => manage('create-state', active)}
                    model={model} reports={reports} onReport={onReport} />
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
