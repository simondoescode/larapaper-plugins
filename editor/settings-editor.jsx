import { useMemo, useState } from 'react';
import { Plus, ArrowUp, ArrowDown, Trash2, Eye, Settings2 } from 'lucide-react';
import { Alert, Box, Button, Checkbox, FormControlLabel, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { readSettings, updateSettings, fieldWarnings } from './settings-editor.mjs';

const types = ['string', 'text', 'password', 'number', 'boolean', 'checkbox', 'select', 'multi_select'];
const metadataFields = [
    ['name', 'Recipe name'], ['strategy', 'Data strategy'], ['polling_verb', 'Polling method'],
    ['polling_url', 'Polling URLs'], ['no_screen_padding', 'No screen padding'], ['dark_mode', 'Dark mode'],
];
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const scalar = value => value == null || ['string', 'number', 'boolean'].includes(typeof value);

function DefaultValue({ field, change, disabled }) {
    const key = own(field, 'default_value') && !own(field, 'default') ? 'default_value' : 'default';
    const value = field[key];
    if (!scalar(value)) return <Typography variant="caption" color="text.secondary">Structured default: edit in YAML.</Typography>;
    return <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        {field.field_type === 'boolean' || field.field_type === 'checkbox'
            ? <FormControlLabel label="Default checked" control={<Checkbox disabled={disabled} checked={value === true || value === 'true'} onChange={event => change(key, event.target.checked)} />} />
            : <TextField label="Default value" size="small" fullWidth disabled={disabled} type={field.field_type === 'number' ? 'number' : 'text'}
                value={value ?? ''} onChange={event => change(key, field.field_type === 'number' && event.target.value !== '' ? Number(event.target.value) : event.target.value)} />}
        {own(field, key) && <Button size="small" disabled={disabled} onClick={() => change(key, undefined)}>Clear</Button>}
    </Stack>;
}

function PreviewField({ field, index }) {
    const initial = field.default ?? field.default_value ?? '';
    const [value, setValue] = useState(initial);
    const label = field.name || field.keyname || 'Unnamed field';
    const options = Array.isArray(field.options) ? field.options.flatMap(option => {
        if (scalar(option)) return [{ label: String(option), value: String(option) }];
        if (option && scalar(option.value) && option.value != null) return [{ label: String(option.label ?? option.name ?? option.value), value: String(option.value) }];
        if (option && typeof option === 'object') return Object.entries(option).filter(([, val]) => scalar(val)).map(([name, val]) => ({ label: name, value: String(val) }));
        return [];
    }) : [];
    if (['boolean', 'checkbox'].includes(field.field_type)) return <Box>
        <FormControlLabel label={label} control={<Checkbox checked={value === true || value === 'true' || value === 'yes'} onChange={event => setValue(event.target.checked)} />} />
        {field.help_text && <Typography display="block" variant="caption" color="text.secondary">{String(field.help_text)}</Typography>}
    </Box>;
    const selection = field.field_type === 'select' && options.length > 0;
    const text = scalar(value) ? String(value ?? '') : JSON.stringify(value);
    return <TextField id={'settings-preview-' + index} label={label} size="small" fullWidth select={selection}
        type={field.field_type === 'password' ? 'password' : field.field_type === 'number' ? 'number' : 'text'}
        autoComplete="off" multiline={field.field_type === 'text'} minRows={field.field_type === 'text' ? 2 : undefined}
        value={selection && !options.some(option => option.value === text) ? '' : text}
        onChange={event => setValue(event.target.value)}
        helperText={String(field.help_text || '')}>
        {selection && [<MenuItem key="empty" value="">Select…</MenuItem>, ...options.map((option, i) => <MenuItem key={i} value={option.value}>{option.label}</MenuItem>)]}
    </TextField>;
}

export function SettingsEditor({ text, onEdit, disabled }) {
    const parsed = useMemo(() => {
        try { return readSettings(text); } catch (error) { return { error: error.message }; }
    }, [text]);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(false);

    function change(action) {
        try {
            setError('');
            onEdit(updateSettings(text, action));
        } catch (failure) { setError(failure.message); }
    }
    if (parsed.error) return <Alert severity="error">Cannot display these settings: {parsed.error} Switch to YAML to fix the source.</Alert>;
    const { fields, recipe, metadata } = parsed;
    const warnings = fieldWarnings(fields);
    return <Stack spacing={2} sx={{ minHeight: 0, overflow: 'auto', flex: 1, pb: 1 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="subtitle2">{recipe ? 'Recipe settings' : 'Custom fields'}</Typography>
            <Button size="small" startIcon={preview ? <Settings2 size={16} /> : <Eye size={16} />} onClick={() => setPreview(!preview)}>
                {preview ? 'Edit fields' : 'Preview form'}
            </Button>
        </Stack>
        {error && <Alert severity="error">{error}</Alert>}
        {preview ? <>
            <Alert severity="info">Preview of the configuration form. Test values are not saved to YAML.</Alert>
            {fields.length ? fields.map((field, index) => <PreviewField key={index + ':' + JSON.stringify(field)} field={field} index={index} />)
                : <Typography variant="body2" color="text.secondary">No fields to preview.</Typography>}
        </> : <>
            {recipe && <Stack spacing={1.5}>
                {metadataFields.filter(([key]) => own(metadata, key) && scalar(metadata[key])).map(([key, label]) => <TextField
                    key={key} label={label} value={metadata[key] ?? ''} size="small" fullWidth disabled={disabled}
                    multiline={key === 'polling_url'} minRows={key === 'polling_url' ? 2 : undefined}
                    onChange={event => change({ type: 'metadata', key, value: event.target.value })} />)}
                <Typography variant="caption" color="text.secondary">Additional recipe properties are preserved. Use YAML to edit advanced settings.</Typography>
            </Stack>}
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="subtitle2">Fields ({fields.length})</Typography>
                <Button size="small" startIcon={<Plus size={16} />} disabled={disabled} onClick={() => change({ type: 'add' })}>Add field</Button>
            </Stack>
            {!fields.length && <Typography variant="body2" color="text.secondary">Add a custom field to configure your plugin.</Typography>}
            {fields.map((field, index) => {
                const set = (key, value) => change({ type: value === undefined ? 'unset' : 'field', index, key, value });
                const type = String(field.field_type || 'string');
                const supported = types.includes(type);
                return <Box key={index} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                    <Stack spacing={1.5}>
                        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
                            <Typography variant="subtitle2" noWrap sx={{ flex: 1 }}>{field.name || field.keyname || 'Field ' + (index + 1)}</Typography>
                            <Tooltip title="Move up"><span><IconButton size="small" aria-label={'Move field ' + (index + 1) + ' up'} disabled={disabled || index === 0} onClick={() => change({type:'move', index, direction:-1})}><ArrowUp size={16} /></IconButton></span></Tooltip>
                            <Tooltip title="Move down"><span><IconButton size="small" aria-label={'Move field ' + (index + 1) + ' down'} disabled={disabled || index === fields.length - 1} onClick={() => change({type:'move', index, direction:1})}><ArrowDown size={16} /></IconButton></span></Tooltip>
                            <Tooltip title="Remove field"><span><IconButton color="error" size="small" aria-label={'Remove field ' + (index + 1)} disabled={disabled} onClick={() => change({type:'remove', index})}><Trash2 size={16} /></IconButton></span></Tooltip>
                        </Stack>
                        <TextField label="Display label" value={field.name ?? ''} size="small" fullWidth disabled={disabled} onChange={event => set('name', event.target.value)} />
                        <TextField label="Variable key" value={field.keyname ?? ''} size="small" fullWidth disabled={disabled} onChange={event => set('keyname', event.target.value)}
                            helperText={field.keyname ? '{{ ' + field.keyname + ' }}' : 'Used in the template and transform'} />
                        <TextField select label="Field type" value={type} size="small" fullWidth disabled={disabled} onChange={event => set('field_type', event.target.value)}>
                            {!supported && <MenuItem value={type}>{type} (custom)</MenuItem>}
                            {types.map(item => <MenuItem key={item} value={item}>{item.replaceAll('_', ' ')}</MenuItem>)}
                        </TextField>
                        <TextField label="Help text" value={field.help_text ?? ''} size="small" fullWidth multiline minRows={2} disabled={disabled} onChange={event => set('help_text', event.target.value)} />
                        <DefaultValue field={field} change={set} disabled={disabled} />
                        {['select', 'multi_select'].includes(type) && <Typography variant="caption" color="text.secondary">Edit choice options in YAML. Existing options are preserved.</Typography>}
                        {warnings[index].length > 0 && <Alert severity="warning">{warnings[index].join(' ')}</Alert>}
                    </Stack>
                </Box>;
            })}
        </>}
    </Stack>;
}
