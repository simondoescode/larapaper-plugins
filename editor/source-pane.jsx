import { useRef, useState } from 'react';
import { GitCompare, EyeOff, RotateCcw, Copy, Save, AlertCircle, Settings2, Code2, WandSparkles, ShieldCheck, BookOpen, History, Trash2 } from 'lucide-react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Tab, Tabs, TextField, Typography, Menu } from '@mui/material';
import { CodeEditor } from './code-editor';
import { PluginValidation } from './plugin-validation';
import { completionData } from './smart-editor.mjs';
import { SettingsEditor } from './settings-editor';
import { TransformPlayground } from './transform-playground';
import { AssetManager } from './productivity';
import { ComponentLibrary, DataExplorer } from './authoring';
import { fileDraft } from './workspace';
import { hosted, isHosted } from './transport';

function FileHistory({ file, versions, current, onRestore, onClear, onClose }) {
    const [index,setIndex] = useState(0);
    const [confirm,setConfirm] = useState(false);
    const [confirmClear,setConfirmClear] = useState(false);
    const version = versions[index];
    const pane = {m:0,p:1,bgcolor:'action.hover',borderRadius:1,overflow:'auto',maxHeight:'50vh',whiteSpace:'pre',fontSize:12};
    return <Dialog open fullWidth maxWidth="lg" onClose={onClose} aria-labelledby="history-title">
        <DialogTitle id="history-title">Version history · {file.name}</DialogTitle>
        <DialogContent>
            <Stack spacing={2}>
                <Typography variant="body2" color="text.secondary">Saved versions are stored locally in this browser. Restore loads a version as a draft; Save writes it to the workspace.</Typography>
                {!version ? <Alert severity="info">No saved versions yet. History is captured when a file is saved.</Alert> : <>
                    <TextField select label="Saved version" size="small" fullWidth value={index} onChange={event=>{setIndex(Number(event.target.value));setConfirm(false);}}>
                        {versions.map((entry,i)=><MenuItem key={i} value={i}>{new Date(entry.at).toLocaleString()} · Version {versions.length-i}{entry.text===current?' (matches current)':''}</MenuItem>)}
                    </TextField>
                    <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1fr'},gap:2,minWidth:0}}>
                        <Box sx={{minWidth:0}}><Typography variant="subtitle2">Selected version</Typography><Box component="pre" sx={pane}>{version.text}</Box></Box>
                        <Box sx={{minWidth:0}}><Typography variant="subtitle2">Current draft</Typography><Box component="pre" sx={pane}>{current}</Box></Box>
                    </Box>
                    {confirm && <Alert severity="warning">Replace the current draft with this version? Your saved file remains unchanged until you save.</Alert>}
                    {confirmClear && <Alert severity="warning">Remove all stored versions of this file? The current file and draft will remain.</Alert>}
                </>}
            </Stack>
        </DialogContent>
        <DialogActions>
            {versions.length>0 && <Button color="error" startIcon={<Trash2 size={16}/>} onClick={async()=>{if(!confirmClear){setConfirmClear(true);return;}await onClear();onClose();}}>{confirmClear?'Confirm clear':'Clear history'}</Button>}
            <Button onClick={onClose}>Close</Button>
            <Button variant="contained" disabled={!version || version.text===current} startIcon={<RotateCcw size={16}/>} onClick={()=>{if(!confirm){setConfirm(true);return;}onRestore(version.text);onClose();}}>{confirm?'Confirm restore':'Restore as draft'}</Button>
        </DialogActions>
    </Dialog>;
}

function SourceFile({ file, draft, saveStatus, compared, toggleDiff, edit, save, discardConflict, dark, snapshots, issue, jump, completion, versions, clearHistory, fixture, previewData }) {
    const editor = useRef(null);
    const source = useRef(null);
    const [copyStatus, setCopyStatus] = useState('');
    const [authoring,setAuthoring] = useState(null);
    const [historyOpen,setHistoryOpen] = useState(false);
    const [formatError, setFormatError] = useState('');
    const changed = draft.text !== draft.original;
    const settings = file.name === 'settings.yml' && Boolean(file.language);
    const [visual, setVisual] = useState(true);
    const showVisual = settings && visual && !compared && !issue && jump?.file!==file.id;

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
                    disabled={compared || Boolean(issue) || jump?.file===file.id} onClick={() => setVisual(!visual)}>{showVisual ? 'YAML' : 'Visual editor'}</Button>}
                {file.writable && <Button size="small" startIcon={<History size={16}/>} disabled={saveStatus?.pending} onClick={()=>setHistoryOpen(true)}>History</Button>}
                {file.language === 'blade' && !compared && <><Button size="small" startIcon={<Code2 size={16}/>} onClick={()=>setAuthoring('components')}>Components</Button><Button size="small" startIcon={<BookOpen size={16}/>} onClick={()=>setAuthoring('data')}>Data explorer</Button><Button size="small" startIcon={<BookOpen size={16}/>} onClick={()=>setAuthoring('assets')}>Assets</Button></>}
                {file.language && !showVisual && !compared && <Button size="small" startIcon={<WandSparkles size={16}/>} onClick={() => {
                    try { setFormatError(''); editor.current?.format(); } catch (error) { setFormatError(error.message); }
                }}>Format</Button>}
                {file.language && !showVisual && <Button size="small" component="a" href={file.language === 'blade' ? 'https://trmnl.com/framework/docs' : file.language === 'settings' ? 'https://help.trmnl.com/en/articles/10542599-custom-plugin-form-fields' : file.language === 'transform' ? 'https://developer.mozilla.org/en-US/docs/Web/JavaScript' : 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/JSON'} target="_blank" rel="noreferrer" startIcon={<BookOpen size={16}/>}>Docs</Button>}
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
        {authoring === 'components' && <ComponentLibrary onClose={()=>setAuthoring(null)} onInsert={value=>editor.current?.insert(value)}/>}
        {authoring === 'assets' && <AssetManager plugin={file.id.split('/')[0]} onClose={()=>setAuthoring(null)} onInsert={value=>editor.current?.insert(value)}/>}
        {authoring === 'data' && <DataExplorer fixture={fixture} previewData={previewData} onClose={()=>setAuthoring(null)} onInsert={value=>{editor.current?.insert(value);setAuthoring(null);}}/>}
        {historyOpen && <FileHistory file={file} versions={versions} current={draft.text} onRestore={value=>edit(file,value)} onClear={()=>clearHistory(file.id)} onClose={()=>setHistoryOpen(false)}/>}
        {formatError && <Alert severity="warning" onClose={()=>setFormatError('')}>Could not format: {formatError}</Alert>}
        {copyStatus && <Typography role="status" variant="caption">{copyStatus}</Typography>}
        {saveStatus?.message && <Typography role="status" variant="caption" color="text.secondary">{saveStatus.message}</Typography>}
        {saveStatus?.error && <Alert severity="error" action={saveStatus.conflict &&
            <Button color="inherit" size="small" startIcon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => discardConflict(file.id)}>Discard draft and reload</Button>}>
            {saveStatus.error}
        </Alert>}
        {draft.text === null || draft.text === undefined ? <Alert severity="error">Could not read this file.</Alert>
            : showVisual ? <SettingsEditor text={draft.text} disabled={Boolean(saveStatus?.pending)} onEdit={value => edit(file, value)} />
            : file.language ? <CodeEditor ref={editor} file={file} text={draft.text} original={draft.original}
                dark={dark} compared={compared} snapshots={snapshots} issue={issue} jump={jump} completion={completion}
                onEdit={value => edit(file, value)} />
                : <Box component="pre" ref={source} tabIndex={0} aria-label={file.name} className="read-only-code">{draft.text}</Box>}
    </Box>;
}

export function SourcePane({ view, dark, model, tab, setTab, activeFile,fileTabs,onExplorer,report, jump, setJump, applied, onApply, onClear, onSaveFixture, previewData }) {
    const snapshots = useRef(new Map());
    const [comparisons, setComparisons] = useState({});
    const [fileMenu,setFileMenu]=useState(null);
    const section = view.sections.find(item => item.key === tab) ?? view.sections[0];
    const playground = tab === 'playground';
    const validation = tab === 'validation';
    const empty=tab==='none';
    const selected=section.files.find(file=>file.id===activeFile)??section.files[0];
    const files = view.sections.flatMap(item => item.files);
    const draftText = file => file ? fileDraft(file, model.drafts).text : '';
    const transform = draftText(files.find(file => file.name === 'transform.js'));
    const settings = draftText(files.find(file => file.name === 'settings.yml'));
    const fixture = draftText(view.sections.find(item => item.key === 'data')?.files[0]);
    const completion = completionData(fixture, settings);
    const issue = report?.error;
    const issueSection = view.sections.find(item => item.files.some(file => file.id === issue?.file));

    function jumpToIssue() {
        setTab(issueSection.key,issue.file);
        setComparisons(current => ({ ...current, [issue.file]: null }));
        setJump({ ...issue });
    }

    return <Box component="section" id="source-pane" className="source-pane" aria-labelledby="source-title">
        <Stack direction="row" alignItems="center" className="studio-editor-heading">
            <Typography id="source-title" variant="subtitle2" component="h2" fontWeight={600}>Widget setup</Typography><Box sx={{flex:1}}/>
            <Button size="small" aria-label="Open current plugin file" onClick={event=>setFileMenu(event.currentTarget)}>Open file</Button>
            <Button size="small" color={playground?'primary':'inherit'} onClick={()=>setTab('playground')}>Playground</Button>
            <Button size="small" color={validation?'primary':'inherit'} startIcon={<ShieldCheck size={14}/>} onClick={()=>setTab('validation')}>Validate</Button>
            <Menu anchorEl={fileMenu} open={Boolean(fileMenu)} onClose={()=>setFileMenu(null)}>{view.sections.flatMap(s=>s.files.length?s.files.map(f=><MenuItem key={f.id} onClick={()=>{setFileMenu(null);setTab(s.key,f.id);}}>{f.name}</MenuItem>):[<MenuItem key={s.key} onClick={()=>{setFileMenu(null);setTab(s.key);}}>{s.label}</MenuItem>])}<MenuItem onClick={()=>{setFileMenu(null);onExplorer();}}>Open explorer</MenuItem></Menu>
        </Stack>
        {fileTabs}
        {!empty&&!playground&&!validation&&selected&&<Typography className="studio-breadcrumb" variant="caption" color="text.secondary" noWrap title={selected.id}>{selected.id.split('/').join(' / ')}</Typography>}
        {empty&&<Stack sx={{flex:1,alignItems:'center',justifyContent:'center',gap:1}}><Typography color="text.secondary">No open file selected</Typography><Button onClick={onExplorer}>Open explorer</Button></Stack>}
        <Box role="region" id="panel-playground" aria-label="Transform playground" className="source-panel" sx={{ display: playground ? undefined : 'none', overflow: 'auto' }}>
            <TransformPlayground key={view.sample} transform={transform} settings={settings} fixture={fixture} applied={applied} onApply={onApply} onClear={onClear} onSaveFixture={onSaveFixture} />
        </Box>
        {validation && <Box role="region" id="panel-validation" aria-label="Validation" className="source-panel" sx={{overflow:'auto'}}>
            <PluginValidation key={view.sample} view={view} drafts={model.drafts} settings={settings} fixture={fixture} transform={transform}/>
        </Box>}
        {!empty && !playground && !validation && <Box role="region" id={'panel-' + section.key} aria-label={selected?.name??section.label} className="source-panel">
            {section.note && <Typography variant="body2" color="text.secondary">{section.note}</Typography>}
            {(selected?[selected]:[]).map(file => {
                const draft = fileDraft(file, model.drafts);
                const compared = comparisons[file.id] === draft.original;
                return <SourceFile key={file.id} file={file} draft={draft} compared={compared}
                    toggleDiff={() => setComparisons(current => ({ ...current, [file.id]: compared ? null : draft.original }))}
                    saveStatus={model.saves[file.id]} edit={model.edit} save={model.save} discardConflict={model.discardConflict}
                    dark={dark} snapshots={snapshots.current} completion={completion} fixture={fixture} previewData={previewData} versions={model.history[file.id] ?? []} clearHistory={model.clearHistory} issue={issue?.file === file.id ? issue : null} jump={jump} />;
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
