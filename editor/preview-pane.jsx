import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import {
    Alert, Box, Button, Card, CardActionArea, FormControlLabel, LinearProgress, Stack, Switch, ToggleButton,
    ToggleButtonGroup, Typography,
} from '@mui/material';
import { route } from './workspace';
import { sampleErrorPosition } from './code-editor';
import { Picker } from './ui';

function screenError(response, detail) {
    if (detail?.error) return detail;
    return {
        error: response.status === 503
            ? 'The 2-bit renderer failed. Try the regular preview or rebuild the Docker image.'
            : 'The preview could not render this layout.',
    };
}

function DeviceFrame({ layout, view, fixture, draftBlade, draftData, greys, onReport, report, compare }) {
    const { key, label, width, height, template, revision } = layout;
    const sample = view.sample;
    const hasDraft = draftBlade !== undefined || draftData !== undefined;
    const [output, setOutput] = useState(null);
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
        onReport(key, { sample, greys, pending: true });

        async function render() {
            try {
                const url = route({ screen: '1', sample, size: key, ...(greys && { greys: '1' }) });
                const headers = { Accept: 'application/json, text/html, image/png' };
                const options = { cache: 'no-store', signal: request.signal, headers };
                if (hasDraft) Object.assign(options, {
                    method: 'POST',
                    headers: { ...headers, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ blade: draftBlade, data: draftData }),
                });
                const response = await fetch(url, options);
                const type = response.headers.get('Content-Type') ?? '';
                if (!response.ok) {
                    const detail = screenError(response, type.includes('application/json') ? await response.json() : null);
                    if (!request.signal.aborted) onReport(key, {
                        sample, greys, error: {
                            message: detail.error,
                            file: detail.editor === 'data' ? fixture.id : detail.editor === 'blade' ? template : null,
                            ...(detail.editor === 'data' && !detail.line && draftData !== undefined
                                ? sampleErrorPosition(draftData) : { line: detail.line }),
                        },
                    });
                    return;
                }

                const raster = type.startsWith('image/png');
                const body = raster ? await response.blob() : await response.text();
                if (request.signal.aborted) return;
                setOutput(raster ? { image: body } : { html: body });
                onReport(key, { sample, greys });
            } catch {
                if (!request.signal.aborted) onReport(key, { sample, greys, error: { message: 'Could not reach the preview server.' } });
            }
        }

        const timer = setTimeout(render, hasDraft ? 380 : 0);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [key, template, revision, sample, fixture.id, fixtureRevision, greys, draftBlade, draftData, hasDraft, onReport]);

    const [image, setImage] = useState(null);
    useEffect(() => {
        if (!output?.image) {
            setImage(null);
            return;
        }
        const url = URL.createObjectURL(output.image);
        setImage(url);
        return () => URL.revokeObjectURL(url);
    }, [output]);

    const title = view.sampleLabel + ' · ' + label;
    const emptySlots = key === 'full' ? 0 : key === 'quadrant' ? 3 : 1;
    const pending = !report || report.pending;
    return <div className="device-stage">
        <div className="device-frame">
            <div className="device-display" aria-busy={pending}>
                <div className="device-slots" data-size={key}>
                    <div className="screen" ref={screen}>
                        {output?.html !== undefined && <iframe title={title} srcDoc={output.html} width={width} height={height}
                            tabIndex={compare ? -1 : undefined}
                            style={{ transform: 'scale(' + scale + ')' }} />}
                        {output?.image && image && <img className="eink-image" src={image} alt={title} />}
                    </div>
                    {Array.from({ length: emptySlots }, (_, index) => <div key={index} className="empty-slot" aria-hidden="true" />)}
                </div>
                {pending && <LinearProgress aria-label={'Rendering ' + label} sx={{ position: 'absolute', inset: '0 0 auto' }} />}
            </div>
        </div>
    </div>;
}

export function PreviewPane({
    view, layouts, compare, setCompare, greys, setGreys, chooseSize, states, chooseState, addState, pluginName, menu,
    model, reports, onReport,
}) {
    const fixture = view.sections.find(section => section.key === 'data').files[0];

    return <Box component="section" className="preview-pane" aria-labelledby="preview-title">
        <Stack spacing={1.5}>
            <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                {menu}
                <Typography id="preview-title" variant="h6" component="h2">Display</Typography>
                <Typography variant="body2" color="text.secondary">{pluginName}</Typography>
            </Stack>
            <Stack direction="row" useFlexGap spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Picker label="State" id="state" value={view.sample} onChange={chooseState} sx={{ width: 170 }}
                        options={states.map(state => ({ value: state.sample, label: state.label }))} />
                    {view.canAddState && <Button startIcon={<AddIcon />} size="small" onClick={addState}>Add state</Button>}
                </Stack>
                <ToggleButtonGroup exclusive size="small" color="primary" value={compare ? 'compare' : 'single'}
                    aria-label="Preview mode" onChange={(_, mode) => { if (mode) setCompare(mode === 'compare'); }}>
                    <ToggleButton value="single">Single</ToggleButton>
                    <ToggleButton value="compare">Compare</ToggleButton>
                </ToggleButtonGroup>
                {!compare && <Picker label="Size" id="size" value={view.size} onChange={chooseSize} sx={{ width: 160 }}
                    options={view.layouts.map(layout => ({ value: layout.key, label: layout.label }))} />}
                <FormControlLabel label="TRMNL OG (2-bit)" sx={{ m: 0, whiteSpace: 'nowrap' }}
                    control={<Switch checked={greys} onChange={(_, checked) => setGreys(checked)} />} />
            </Stack>
        </Stack>
        <div className={compare ? 'preview-displays is-comparing' : 'preview-displays'}>
            {layouts.map(layout => {
                const report = reports[layout.key];
                const matching = report?.sample === view.sample && report.greys === greys ? report : null;
                const frame = <DeviceFrame layout={layout} view={view} fixture={fixture} greys={greys}
                    draftBlade={model.drafts[layout.template]?.text} draftData={model.drafts[fixture.id]?.text}
                    onReport={onReport} report={matching} compare={compare} />;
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
                return <figure key={layout.key} className="preview-tile" data-layout={layout.key}>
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
