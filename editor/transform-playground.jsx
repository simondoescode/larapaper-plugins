import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Copy, FlaskConical } from 'lucide-react';
import { Alert, Box, Button, Checkbox, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { buildInput, executeTransform, isRecord, previewPayload, readFields, parseLiveOrigins } from './transform-playground.mjs';

export function TransformPlayground({ transform, settings, fixture, applied, onApply, onClear }) {
    const [raw, setRaw] = useState(fixture || '{}');
    const [mocks, setMocks] = useState('{}');
    const [httpMode, setHttpMode] = useState('mock');
    const [origins, setOrigins] = useState('');
    const [values, setValues] = useState({});
    const [result, setResult] = useState(null);
    const [logs, setLogs] = useState([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const request = useRef(null);
    const schema = useMemo(() => {
        try { return { fields: readFields(settings) }; }
        catch (error) { return { fields: [], error: error.message }; }
    }, [settings]);

    useEffect(() => () => request.current?.abort(), []);
    const rawFields = useMemo(() => {
        try {
            const fields = JSON.parse(raw)?.trmnl?.plugin_settings?.custom_fields_values;
            return isRecord(fields) ? fields : {};
        } catch { return {}; }
    }, [raw]);

    function fieldValue(field) {
        return Object.prototype.hasOwnProperty.call(values, field.key) ? values[field.key]
            : Object.prototype.hasOwnProperty.call(rawFields, field.key) ? rawFields[field.key] : field.fallback;
    }

    async function run() {
        const controller = new AbortController();
        request.current?.abort();
        request.current = controller;
        setBusy(true); setError(''); setLogs([]); setResult(null); setCopied(false);
        try {
            const input = buildInput(JSON.parse(raw), schema.fields, values);
            const live = httpMode === 'live';
            const liveOrigins = live ? parseLiveOrigins(origins) : [];
            const responses = live ? {} : JSON.parse(mocks);
            const outcome = await executeTransform(transform, input, responses, {
                signal: controller.signal, liveOrigins, timeout: live ? 30000 : 5000,
            });
            if (controller.signal.aborted) return;
            setLogs(outcome.logs || []);
            if (outcome.error) throw new Error(outcome.error);
            const payload = previewPayload(outcome.result, JSON.parse(fixture || '{}'));
            setResult(JSON.stringify(outcome.result, null, 2));
            onApply(payload);
        } catch (failure) {
            if (!controller.signal.aborted) setError(failure.message);
        } finally {
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    async function copy() {
        try { await navigator.clipboard.writeText(result); setCopied(true); }
        catch { setError('Could not copy output. Select the JSON below to copy manually.'); }
    }

    return <Stack spacing={1.5} sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <FlaskConical size={19} aria-hidden="true" />
            <Typography variant="subtitle2">Transform playground</Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary">
            Run the current JavaScript draft against test input and settings. Successful results update every display layout without changing the saved fixture.
        </Typography>
        <Alert severity="info">Test values are held in this session, not saved to plugin files. Mock mode is offline by default. Only run trusted transforms with real credentials.</Alert>
        <Typography variant="subtitle2">Custom field values</Typography>
        {schema.error && <Alert severity="error">Settings YAML: {schema.error}</Alert>}
        {!schema.error && !schema.fields.length && <Typography variant="body2" color="text.secondary">No custom fields defined in settings.yml.</Typography>}
        {schema.fields.map(field => {
            const value = fieldValue(field);
            const change = next => setValues(previous => ({ ...previous, [field.key]: next }));
            if (field.type === 'boolean' || field.type === 'checkbox') return <Box key={field.key}>
                <FormControlLabel label={field.name} control={<Checkbox disabled={busy} checked={value === true || value === 'true' || value === 'yes'} onChange={event => change(event.target.checked)} />} />
                {field.help && <Typography variant="caption" color="text.secondary" display="block">{field.help}</Typography>}
            </Box>;
            const multiline = ['text', 'textarea'].includes(field.type);
            return <TextField key={field.key} label={field.name} size="small" fullWidth disabled={busy}
                value={typeof value === 'object' ? JSON.stringify(value) : value ?? ''}
                onChange={event => change(field.type === 'number' && event.target.value !== '' ? Number(event.target.value) : event.target.value)}
                type={field.type === 'password' ? 'password' : field.type === 'number' ? 'number' : 'text'}
                autoComplete="off" multiline={multiline} minRows={multiline ? 3 : undefined}
                helperText={field.help || field.key} />;
        })}
        {schema.fields.length > 0 && <Button size="small" disabled={busy} startIcon={<RotateCcw size={16} />} onClick={() => setValues({})} sx={{ alignSelf: 'flex-start' }}>Reset test settings</Button>}
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="subtitle2">Raw input JSON</Typography>
            <Button size="small" disabled={busy} onClick={() => setRaw(fixture || '{}')}>Load current fixture</Button>
        </Stack>
        <TextField aria-label="Raw transform input JSON" value={raw} onChange={event => setRaw(event.target.value)} disabled={busy}
            multiline minRows={5} maxRows={14} size="small" fullWidth slotProps={{ htmlInput: { spellCheck: false, style: { fontFamily: 'monospace', fontSize: 13 } } }} />
        <Typography variant="subtitle2" id="http-mode-label">HTTP request mode</Typography>
        <RadioGroup row aria-labelledby="http-mode-label" value={httpMode} onChange={event => setHttpMode(event.target.value)}>
            <FormControlLabel value="mock" control={<Radio size="small" disabled={busy} />} label="Mock responses" />
            <FormControlLabel value="live" control={<Radio size="small" disabled={busy} />} label="Live requests" />
        </RadioGroup>
        {httpMode === 'live' ? <>
            <Alert severity="warning">Live requests send test data and headers to the allowed API origins. Only GET and HEAD are supported. Browser CORS, HTTPS and local network permission rules still apply. Never enter production credentials into an untrusted transform.</Alert>
            <TextField label="Allowed API origins" value={origins} onChange={event => setOrigins(event.target.value)}
                disabled={busy} size="small" fullWidth placeholder="http://homeassistant.local:8123"
                helperText="Enter exact origins separated by commas or spaces. No wildcard, path or query." />
        </> : <>
        <Typography variant="subtitle2">Mock HTTP responses (JSON)</Typography>
        <Typography variant="caption" color="text.secondary">Map exact request URLs to objects with body and optional status. Body can be a JSON value or text.</Typography>
        <TextField aria-label="Mock HTTP responses JSON" value={mocks} onChange={event => setMocks(event.target.value)} disabled={busy}
            placeholder={'{"https://example.test/api":{"status":200,"body":[]}}'} multiline minRows={3} maxRows={10} size="small" fullWidth
            slotProps={{ htmlInput: { spellCheck: false, style: { fontFamily: 'monospace', fontSize: 13 } } }} />
        </>}
        {!transform && <Alert severity="warning">This plugin has no JavaScript transform. Other transform languages are not supported in the browser playground.</Alert>}
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
            <Button variant="contained" startIcon={<Play size={16} />} disabled={busy || !transform || Boolean(schema.error)} onClick={run}>{busy ? 'Running…' : 'Run transform'}</Button>
            {busy && <Button onClick={() => { request.current?.abort(); setBusy(false); }}>Cancel</Button>}
            <Button startIcon={<RotateCcw size={16} />} disabled={!applied || busy} onClick={onClear}>Use saved fixture</Button>
        </Stack>
        {applied && <Alert severity="success">Display is using the last successful transform result. Run again after editing test input or settings.</Alert>}
        {error && <Alert severity="error">{error}</Alert>}
        {result !== null && <>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="subtitle2">Output JSON</Typography>
                <Button size="small" startIcon={<Copy size={16} />} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
            </Stack>
            <TextField aria-label="Transform output JSON" value={result} multiline minRows={4} maxRows={14} fullWidth size="small"
                slotProps={{ input: { readOnly: true }, htmlInput: { style: { fontFamily: 'monospace', fontSize: 13 } } }} />
        </>}
        {logs.length > 0 && <>
            <Typography variant="subtitle2">Console ({logs.length})</Typography>
            <Box component="pre" sx={{ m: 0, p: 1, bgcolor: 'action.hover', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12, maxHeight: 240, overflow: 'auto' }}>{logs.map(log => '[' + log.level + '] ' + log.text).join('\n')}</Box>
        </>}
    </Stack>;
}
