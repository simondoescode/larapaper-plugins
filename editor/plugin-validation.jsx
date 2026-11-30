import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { ShieldCheck, RotateCcw } from 'lucide-react';
import { validateSources, isZip } from './plugin-validation.mjs';
import { fileDraft, route } from './workspace';
import { previewRequest } from './transport';

async function measureOverflow(html, layout, signal) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, iframe, frame, object, embed, base, meta[http-equiv], form').forEach(node => node.remove());
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox','allow-same-origin');
    frame.setAttribute('referrerpolicy','no-referrer');
    frame.title = 'Validation measurement';
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;border:0;pointer-events:none;width:'+layout.width+'px;height:'+layout.height+'px';
    return new Promise(resolve => {
        let timer;
        const finish = result => {
            clearTimeout(timer); signal.removeEventListener('abort', cancel); frame.remove(); resolve(result);
        };
        const cancel = () => finish(null);
        if (signal.aborted) return cancel();
        signal.addEventListener('abort',cancel,{once:true});
        timer = setTimeout(cancel, 4000);
        frame.onload = async () => {
            try {
                const rendered = frame.contentDocument;
                if (!rendered?.body) return finish(null);
                await rendered.fonts?.ready;
                if (signal.aborted) return finish(null);
                const candidates = [rendered.documentElement, rendered.body, ...rendered.querySelectorAll('.view, .layout, .content')];
                const overflow = candidates.some(node => node.clientHeight > 0 && node.clientWidth > 0 &&
                    (node.scrollHeight > node.clientHeight + 2 || node.scrollWidth > node.clientWidth + 2));
                finish(overflow);
            } catch { finish(null); }
        };
        frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
        document.body.append(frame);
    });
}

export function PluginValidation({ view, drafts, settings, fixture, transform }) {
    const [results,setResults] = useState([]);
    const [busy,setBusy] = useState(false);
    const active = useRef(null);
    const signature = JSON.stringify([view.sample,view.layouts,settings,fixture,transform,drafts]);
    useEffect(() => { active.current?.abort(); setBusy(false); setResults([]); return () => active.current?.abort(); }, [signature]);
    async function run() {
        active.current?.abort();
        const controller = new AbortController();
        active.current = controller;
        const {signal} = controller;
        const relevantDrafts = Object.fromEntries(Object.entries(drafts).filter(([id]) => id.startsWith(view.plugin + '/')));
        setResults(validateSources({settings,fixture,transform,layouts:view.layouts,drafts:relevantDrafts}));
        setBusy(true);
        const add = result => { if (!signal.aborted) setResults(previous => [...previous,result]); };
        try {
            for (const layout of view.layouts) {
                if (signal.aborted) return;
                try {
                    const response = await previewRequest(route({screen:'1',sample:view.sample,size:layout.key}),{
                        method:'POST',signal,headers:{'Content-Type':'application/json',Accept:'application/json, text/html'},
                        body:JSON.stringify({blade:drafts[layout.template]?.text,data:fixture,shared:drafts[view.sections.find(s=>s.key==='shared')?.files[0]?.id]?.text}),
                    });
                    if (!response.ok) {
                        const detail = await response.json().catch(() => null);
                        throw new Error(detail?.error || 'Renderer returned HTTP ' + response.status);
                    }
                    const overflow = await measureOverflow(await response.text(),layout,signal);
                    add({severity:overflow === false ? 'success' : 'warning',label:layout.label,message:overflow === true
                        ? 'Rendered, but possible layout overflow detected.' : overflow === null ? 'Rendered; overflow could not be measured.' : 'Rendered; no measured overflow.'});
                } catch(error) { add({severity:'error',label:layout.label,message:error.message}); }
            }
            if (signal.aborted) return;
            try {
                const response = await previewRequest(route({plugins:'1'}),{method:'POST',signal,headers:{'Content-Type':'application/json'},
                    body:JSON.stringify({action:'export',plugin:view.plugin,state:view.sample.split('/')[1]})});
                if (!response.ok) throw new Error('Export returned HTTP ' + response.status);
                if (!isZip(new Uint8Array(await response.arrayBuffer()))) throw new Error('Export did not produce a ZIP.');
                add({severity:'success',label:'Saved recipe ZIP',message:'Export endpoint generated a ZIP archive. Server import compatibility still requires testing.'});
            } catch(error) {add({severity:'error',label:'Saved recipe ZIP',message:error.message});}
        } finally { if (!signal.aborted) setBusy(false); }
    }
    const errors = results.filter(item=>item.severity==='error').length;
    const warnings = results.filter(item=>item.severity==='warning').length;
    return <Stack spacing={1.5} sx={{overflow:'auto',minHeight:0}}>
        <Typography variant="subtitle2">Plugin validation</Typography>
        <Typography variant="body2" color="text.secondary">Check current drafts and render every layout for the selected sample. Export checks use saved files. Overflow detection is advisory.</Typography>
        <Stack direction="row" spacing={1}>
            <Button variant="contained" startIcon={<ShieldCheck size={16}/>} disabled={busy} onClick={run}>{busy?'Checking…':'Validate plugin'}</Button>
            {busy && <Button onClick={()=>{active.current?.abort();setBusy(false);}}>Cancel</Button>}
        </Stack>
        {busy && <LinearProgress aria-label="Validating plugin"/>}
        {!busy && results.length>0 && <Alert severity={errors?'error':warnings?'warning':'success'}>{errors} errors · {warnings} warnings</Alert>}
        {results.map((item,index)=><Alert key={index} severity={item.severity}><strong>{item.label}</strong> — {item.message}</Alert>)}
    </Stack>;
}
