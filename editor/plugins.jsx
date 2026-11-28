import { useState } from 'react';
import {
    Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Drawer,
    FormControlLabel, IconButton, List, ListItem, ListItemButton, ListItemText, Menu, MenuItem, Paper, Radio, RadioGroup,
    Stack, TextField, Typography,
} from '@mui/material';

function PluginList({ catalog, canManage, active, drafts, onOpen, onManage }) {
    const [menu, setMenu] = useState(null);
    const ids = Object.keys(drafts);

    function choose(mode) {
        const plugin = menu.plugin;
        setMenu(null);
        onManage(mode, plugin);
    }

    return <>
        <Stack className="sidebar-heading" direction="row" alignItems="center" justifyContent="space-between" gap={1}>
            <Typography variant="subtitle1" component="h2">Plugins</Typography>
            {canManage && <Button size="small" variant="contained" onClick={() => onManage('create')}>New plugin</Button>}
        </Stack>
        <List disablePadding aria-label="Plugins">
            {catalog.map(plugin => {
                const unsaved = ids.some(id => id.startsWith(plugin.key + '/'));
                return <ListItem key={plugin.key} disablePadding className="plugin-row">
                    <ListItemButton selected={active === plugin.key} aria-current={active === plugin.key ? 'true' : undefined}
                        onClick={() => onOpen(plugin)}>
                        <ListItemText primary={plugin.label} slotProps={{ primary: { variant: 'body2' } }} />
                        {unsaved && <Chip label="Unsaved" size="small" variant="outlined" className="draft-chip" />}
                    </ListItemButton>
                    {canManage && <IconButton size="small" aria-label={'Actions for ' + plugin.label} aria-haspopup="menu"
                        aria-expanded={menu?.plugin.key === plugin.key} onClick={event => setMenu({ anchor: event.currentTarget, plugin })}>
                        <span aria-hidden="true">⋯</span>
                    </IconButton>}
                </ListItem>;
            })}
        </List>
        <Menu anchorEl={menu?.anchor ?? null} open={Boolean(menu)} onClose={() => setMenu(null)}>
            <MenuItem onClick={() => choose('rename')}>Rename</MenuItem>
            <MenuItem onClick={() => choose('delete')} sx={{ color: 'error.main' }}>Delete</MenuItem>
        </Menu>
    </>;
}

export function PluginSidebar({ open, docked, onClose, ...props }) {
    if (docked) return open ? <Paper component="aside" square variant="outlined" id="plugin-sidebar"
        className="plugin-sidebar" aria-label="Plugins">
        <PluginList {...props} />
    </Paper> : null;

    return <Drawer open={open} onClose={onClose} slotProps={{ paper: {
        id: 'plugin-sidebar', className: 'plugin-drawer', component: 'aside', 'aria-label': 'Plugins',
    } }}>
        <PluginList {...props} />
    </Drawer>;
}

function folderName(name) {
    return name.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function PluginDialog({ operation, onClose, onStateCreated, model }) {
    const { mode, plugin } = operation;
    const [name, setName] = useState(mode === 'rename' ? plugin.label : '');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [startFrom, setStartFrom] = useState('saved');
    const slug = folderName(name);
    const deleting = mode === 'delete';
    const create = mode === 'create';
    const addingState = mode === 'create-state';
    const selectedState = addingState ? plugin.states.find(state => state.sample === model.workspace.view?.sample) : null;
    const unsaved = plugin && Object.keys(model.drafts).some(id => id.startsWith(plugin.key + '/'));
    const title = addingState ? 'Add state' : create ? 'New plugin'
        : mode === 'rename' ? 'Rename ' + plugin.label : 'Delete ' + plugin.label + '?';
    const submitLabel = addingState ? 'Create state' : create ? 'Create plugin' : mode === 'rename' ? 'Rename plugin' : 'Delete plugin';
    const valid = deleting || (slug.length > 0 && slug.length <= 64 && (mode !== 'rename' || slug !== plugin?.key));

    async function submit(event) {
        event.preventDefault();
        if (!valid || pending) return;
        setPending(true);
        setError('');
        try {
            const fromState = startFrom === 'saved' ? selectedState?.sample.split('/')[1] : undefined;
            await model.manage(mode, plugin?.key, deleting ? undefined : slug, fromState);
            if (addingState) onStateCreated();
            onClose();
        } catch (failure) {
            setError(failure.message);
        } finally {
            setPending(false);
        }
    }

    return <Dialog open onClose={() => { if (!pending) onClose(); }} fullWidth maxWidth="xs"
        aria-labelledby="plugin-dialog-title" aria-describedby="plugin-dialog-note">
        <Box component="form" onSubmit={submit}>
            <DialogTitle id="plugin-dialog-title">{title}</DialogTitle>
            <DialogContent>
                <DialogContentText id="plugin-dialog-note" sx={{ mb: 2 }}>
                    {deleting
                        ? 'This removes plugins/' + plugin.key + '/ and all its files from the local checkout.'
                            + (unsaved ? ' Unsaved drafts for this plugin will also be discarded.' : '')
                        : addingState ? 'Create a sample JSON fixture for ' + plugin.label + '.'
                            : create ? 'Start with a Blade template, sample JSON, a JavaScript transform and YAML settings.'
                            : 'Renaming moves the plugin’s folder and keeps its files and drafts.'}
                </DialogContentText>
                {!deleting && <TextField label={addingState ? 'State name' : 'Plugin name'} value={name} autoFocus fullWidth required size="small" disabled={pending}
                    slotProps={{ htmlInput: { maxLength: 100 } }}
                    helperText={slug ? (addingState ? 'fixtures/' + slug + '.json' : 'plugins/' + slug + '/') : undefined}
                    onChange={event => { setName(event.target.value); setError(''); }} />}
                {addingState && selectedState && <RadioGroup aria-label="Starting data" value={startFrom}
                    onChange={event => { setStartFrom(event.target.value); setError(''); }} sx={{ mt: 1 }}>
                    <FormControlLabel value="saved" control={<Radio size="small" />} disabled={pending}
                        label={'Copy saved JSON from ' + selectedState.label} />
                    <FormControlLabel value="blank" control={<Radio size="small" />} disabled={pending} label="Start with blank JSON" />
                </RadioGroup>}
                {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            </DialogContent>
            <DialogActions>
                <Button type="button" onClick={onClose} autoFocus={deleting} disabled={pending}>Cancel</Button>
                <Button type="submit" variant="contained" color={deleting ? 'error' : 'primary'} disabled={!valid || pending}>
                    {pending ? 'Working…' : submitLabel}
                </Button>
            </DialogActions>
        </Box>
    </Dialog>;
}
