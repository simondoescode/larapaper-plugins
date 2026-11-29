import { useRef, useState } from 'react';
import { GitCompare, EyeOff, RotateCcw, Copy, Save, AlertCircle, Settings2, Code2 } from 'lucide-react';
import { Alert, Box, Button, Stack, Tab, Tabs, Typography } from '@mui/material';
import { CodeEditor } from './code-editor';
import { SettingsEditor } from './settings-editor';
import { TransformPlayground } from './transform-playground';
import { fileDraft } from './workspace';
import { hosted, isHosted } from './transport';

function SourceFile({ file, draft, saveStatus, compared, toggleDiff, edit, save, discardConflict, dark, snapshots, issue, jump }) {
    const editor = useRef(null);
    const source = useRef(null);
    const [copyStatus, setCopyStatus] = useState('');
    const changed = draft.text !== draft.original;
    const settings = file.name === 'settings.yml' && Boolean(file.language);
    const [visual, setVisual] = useState(true);
    const showVisual = settings && visual && !compared && !issue;

    async function copy() {
        try {
            await navigator.clipboard.writeText(draft.text);
            setCopyStatus('Copied');
        } catch {
            if (editor.current) editor.current.selectText();
            else if (source.current) {
                const range = document.createRange();
                range.selectNodeContents(source.current);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
                source.current.focus();
            }
            setCopyStatus('Code selected. Press Ctrl+C or ⌘C to copy.');
        }
    }

    function reset() {
        if (compared) toggleDiff();
        if (editor.current) editor.current.reset(draft.original);
        else edit(file, draft.original);
    }

    return <Box className={file.language ? 'source-file is-editable' : 'source-file'}>
        <Stack direction="row" useFlexGap spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography component="code" variant="body2" className="file-name">{file.name}</Typography>
            {draft.text !== null && <>
                {settings && <Button size="small" startIcon={showVisual ? <Code2 size={16} /> : <Settings2 size={16} />}
                    disabled={compared || Boolean(issue)} onClick={() => setVisual(!visual)}>{showVisual ? 'YAML' : 'Visual editor'}</Button>}
                {file.language && (changed || compared) && <Button size="small" startIcon={compared ? <EyeOff size={16} aria-hidden="true" /> : <GitCompare size={16} aria-hidden="true" />} aria-pressed={compared} onClick={toggleDiff}>
                    {compared ? 'Hide changes' : 'Show changes'}
                </Button>}
                {file.language && changed && <Button size="small" startIcon={<RotateCcw size={16} aria-hidden="true" />} onClick={reset}>Reset</Button>}
                <Button size="small" startIcon={<Copy size={16} aria-hidden="true" />} onClick={copy}>Copy</Button>
                {file.writable && <Button size="small" variant="contained" startIcon={<Save size={16} aria-hidden="true" />} disabled={!changed || saveStatus?.pending || saveStatus?.conflict}
                    onClick={() => save(file)}>
                    {saveStatus?.pending ? 'Saving…' : hosted?.activeFolder ? 'Save to folder' : isHosted ? 'Save in browser' : 'Save to repo'}
                </Button>}
            </>}
        </Stack>
        {copyStatus && <Typography role="status" variant="caption">{copyStatus}</Typography>}
        {saveStatus?.message && <Typography role="status" variant="caption" color="text.secondary">{saveStatus.message}</Typography>}
        {saveStatus?.error && <Alert severity="error" action={saveStatus.conflict &&
            <Button color="inherit" size="small" startIcon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => discardConflict(file.id)}>Discard draft and reload</Button>}>
            {saveStatus.error}
        </Alert>}
        {draft.text === null || draft.text === undefined ? <Alert severity="error">Could not read this file.</Alert>
            : showVisual ? <SettingsEditor text={draft.text} disabled={Boolean(saveStatus?.pending)} onEdit={value => edit(file, value)} />
            : file.language ? <CodeEditor ref={editor} file={file} text={draft.text} original={draft.original}
                dark={dark} compared={compared} snapshots={snapshots} issue={issue} jump={jump}
                onEdit={value => edit(file, value)} />
                : <Box component="pre" ref={source} tabIndex={0} aria-label={file.name} className="read-only-code">{draft.text}</Box>}
    </Box>;
}

export function SourcePane({ view, dark, model, tab, setTab, report, jump, setJump, applied, onApply, onClear }) {
    const snapshots = useRef(new Map());
    const [comparisons, setComparisons] = useState({});
    const section = view.sections.find(item => item.key === tab) ?? view.sections[0];
    const playground = tab === 'playground';
    const files = view.sections.flatMap(item => item.files);
    const draftText = file => file ? fileDraft(file, model.drafts).text : '';
    const transform = draftText(files.find(file => file.name === 'transform.js'));
    const settings = draftText(files.find(file => file.name === 'settings.yml'));
    const fixture = draftText(view.sections.find(item => item.key === 'data')?.files[0]);
    const issue = report?.error;
    const issueSection = view.sections.find(item => item.files.some(file => file.id === issue?.file));

    function jumpToIssue() {
        setTab(issueSection.key);
        setComparisons(current => ({ ...current, [issue.file]: null }));
        setJump({ ...issue });
    }

    return <Box component="section" id="source-pane" className="source-pane" aria-labelledby="source-title">
        <Typography id="source-title" variant="subtitle1" component="h2" fontWeight={600}>Widget setup</Typography>
        <Tabs value={playground ? 'playground' : section.key} onChange={(_, next) => setTab(next)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
            aria-label="Widget files">
            {view.sections.map(item => <Tab key={item.key} value={item.key} label={item.label} id={'tab-' + item.key} aria-controls={'panel-' + item.key} />)}
            <Tab value="playground" label="Playground" id="tab-playground" aria-controls="panel-playground" />
        </Tabs>
        <Box role="tabpanel" id="panel-playground" aria-labelledby="tab-playground" className="source-panel" sx={{ display: playground ? undefined : 'none', overflow: 'auto' }}>
            <TransformPlayground key={view.sample} transform={transform} settings={settings} fixture={fixture} applied={applied} onApply={onApply} onClear={onClear} />
        </Box>
        {!playground && <Box role="tabpanel" id={'panel-' + section.key} aria-labelledby={'tab-' + section.key} className="source-panel">
            {section.note && <Typography variant="body2" color="text.secondary">{section.note}</Typography>}
            {section.files.map(file => {
                const draft = fileDraft(file, model.drafts);
                const compared = comparisons[file.id] === draft.original;
                return <SourceFile key={file.id} file={file} draft={draft} compared={compared}
                    toggleDiff={() => setComparisons(current => ({ ...current, [file.id]: compared ? null : draft.original }))}
                    saveStatus={model.saves[file.id]} edit={model.edit} save={model.save} discardConflict={model.discardConflict}
                    dark={dark} snapshots={snapshots.current} issue={issue?.file === file.id ? issue : null} jump={jump} />;
            })}
        </Box>}
        <Stack className="source-status" direction="row" useFlexGap spacing={0.5}
            sx={{ flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box role="status">
                {issue ? issueSection && issue.line ? <Button size="small" color="error" startIcon={<AlertCircle size={16} aria-hidden="true" />} onClick={jumpToIssue}
                    sx={{ justifyContent: 'flex-start', textAlign: 'start' }}>
                    {issue.message} (line {issue.line})
                </Button> : <Typography variant="caption" color="error">{issue.message}</Typography>
                    : <Typography variant="caption" color="text.secondary">{report?.pending ? 'Rendering…' : 'Preview up to date'}</Typography>}
            </Box>
            {!isHosted && Object.keys(model.drafts).length > 0 && <Typography variant="caption" color="text.secondary">Reload clears drafts</Typography>}
        </Stack>
    </Box>;
}
