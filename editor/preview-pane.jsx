import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus, Square, LayoutGrid, Monitor, Pencil, Trash2 } from 'lucide-react';
import {
    Alert, Box, Button, Card, CardActionArea, LinearProgress, Stack, ToggleButton,
    ToggleButtonGroup, Typography,
} from '@mui/material';
import { route } from './workspace';
import { isHosted, previewRequest } from './transport';
import { sampleErrorPosition } from './code-editor';
import { Picker } from './ui';
import { EinkPreview } from './eink-preview';

function screenError(detail) {
    if (detail?.error) return detail;
    return {
        error: 'The preview could not render this layout.',
    };
}

function DeviceFrame({ layout, view, fixture, draftBlade, draftData, shared, draftShared, onReport, report, compare, eink }) {
    const { key, label, width, height, template, revision } = layout;
    const sample = view.sample;
    const hasDraft = draftBlade !== undefined || draftData !== undefined || draftShared !== undefined;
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
    return <div className="device-stage">
        <div className="device-frame">
            <div className="device-display" aria-busy={pending}>
                <div className="device-slots" data-size={key}>
                    <div className="screen" ref={screen}>
                        {output?.html !== undefined && (eink
                            ? <EinkPreview key={output.html} html={output.html} title={title} width={width} height={height} scale={scale} compare={compare} />
                            : <iframe title={title} srcDoc={output.html} width={width} height={height}
                            sandbox={isHosted ? '' : undefined} referrerPolicy={isHosted ? 'no-referrer' : undefined}
                            tabIndex={compare ? -1 : undefined}
                            style={{ transform: 'scale(' + scale + ')' }} />)}
                    </div>
                    {Array.from({ length: emptySlots }, (_, index) => <div key={index} className="empty-slot" aria-hidden="true" />)}
                </div>
                {pending && <LinearProgress aria-label={'Rendering ' + label} sx={{ position: 'absolute', inset: '0 0 auto' }} />}
            </div>
        </div>
    </div>;
}

export function PreviewPane({
    view, layouts, compare, setCompare, chooseSize, states, chooseState, addState, renameState, deleteState,
    model, reports, onReport, transformData,
}) {
    const [eink, setEink] = useState(false);
    const fixture = view.sections.find(section => section.key === 'data').files[0];
    const shared = view.sections.find(section => section.key === 'shared')?.files[0];

    return <Box component="section" className="preview-pane" aria-labelledby="preview-title">
        <Typography id="preview-title" variant="subtitle1" component="h2" fontWeight={600}>Display</Typography>
        <Stack direction="row" useFlexGap spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Picker label="State" id="state" value={view.sample} onChange={chooseState} sx={{ width: 170 }}
                    options={states.map(state => ({ value: state.sample, label: state.label }))} />
                {view.canAddState && <><Button startIcon={<Plus size={16} aria-hidden="true" />} size="small" onClick={addState}>Add state</Button><Button size="small" startIcon={<Pencil size={16}/>} onClick={renameState}>Rename</Button><Button size="small" color="error" disabled={states.length<=1} startIcon={<Trash2 size={16}/>} onClick={deleteState}>Delete</Button></>}
            </Stack>
            <ToggleButtonGroup exclusive size="small" color="primary" value={compare ? 'compare' : 'single'}
                aria-label="Preview mode" onChange={(_, mode) => { if (mode) setCompare(mode === 'compare'); }}>
                <ToggleButton value="single" sx={{ gap: 0.75 }}><Square size={16} aria-hidden="true" />Single</ToggleButton>
                <ToggleButton value="compare" sx={{ gap: 0.75 }}><LayoutGrid size={16} aria-hidden="true" />Compare</ToggleButton>
            </ToggleButtonGroup>
            <ToggleButton size="small" value="eink" selected={eink} onChange={() => setEink(value => !value)}
                aria-label="TRMNL OG (2-bit)" color="primary" sx={{ gap: 0.75 }}><Monitor size={16} aria-hidden="true" />TRMNL OG (2-bit)</ToggleButton>
            {!compare && <Picker label="Size" id="size" value={view.size} onChange={chooseSize} sx={{ width: 160 }}
                options={view.layouts.map(layout => ({ value: layout.key, label: layout.label }))} />}
        </Stack>
        {transformData !== undefined && <Alert severity="info" sx={{ py: 0 }}>Preview source: transform output (temporary)</Alert>}
        <div className={compare ? 'preview-displays is-comparing' : 'preview-displays'}>
            {layouts.map(layout => {
                const report = reports[layout.key];
                const matching = report?.sample === view.sample ? report : null;
                const frame = <DeviceFrame layout={layout} view={view} fixture={fixture}
                    draftBlade={model.drafts[layout.template]?.text} draftData={transformData ?? model.drafts[fixture.id]?.text}
                    shared={shared} draftShared={model.drafts[shared?.id]?.text}
                    onReport={onReport} report={matching} compare={compare} eink={eink} />;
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
