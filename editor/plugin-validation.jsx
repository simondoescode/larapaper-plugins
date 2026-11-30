import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { ShieldCheck, RotateCcw } from 'lucide-react';
import { validateSources, isZip } from './plugin-validation.mjs';
import { fileDraft, route } from './workspace';
import { previewRequest } from './transport';

import {measureFramework} from './framework-measure';
import {frameworkLabel} from './framework.mjs';
import {slotDimensions} from './display-profiles.mjs';

export function PluginValidation({ view, drafts, settings, fixture, transform, profile, frameworkContext, previewData }) {
    const [results,setResults] = useState([]);
    const [busy,setBusy] = useState(false);
    const active = useRef(null);
    const signature = JSON.stringify([view.sample,view.layouts,settings,fixture,transform,drafts,profile,frameworkContext.key,frameworkContext.status,previewData]);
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
                        body:JSON.stringify({blade:drafts[layout.template]?.text,data:previewData??fixture,shared:drafts[view.sections.find(s=>s.key==='shared')?.files[0]?.id]?.text}),
                    });
                    if (!response.ok) {
                        const detail = await response.json().catch(() => null);
                        throw new Error(detail?.error || 'Renderer returned HTTP ' + response.status);
                    }
                    const measured=await measureFramework(await response.text(),{...layout,...slotDimensions(profile,layout.key)},profile,frameworkContext,signal);
                    if(measured.asset===false){add({severity:'warning',label:layout.label,message:'Blade rendered, but the selected framework stylesheet could not load.'});continue;}
                    const overflow=measured.overflow;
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
        <Typography variant="body2" color="text.secondary">Check current drafts and render every layout for the selected sample. Export checks use saved files. Overflow detection is advisory. Context: {frameworkLabel(frameworkContext.version,frameworkContext.runtime)} · {profile.width} × {profile.height} · {profile.depth}-bit{previewData!==undefined?' · temporary transform output':''}.</Typography>
        <Stack direction="row" spacing={1}>
            <Button variant="contained" startIcon={<ShieldCheck size={16}/>} disabled={busy||frameworkContext.status!=='ready'} onClick={run}>{busy?'Checking…':'Validate plugin'}</Button>
            {busy && <Button onClick={()=>{active.current?.abort();setBusy(false);}}>Cancel</Button>}
        </Stack>
        {frameworkContext.status!=='ready'&&<Alert severity="warning">Selected framework bundle is {frameworkContext.status}. Validation is unavailable until it loads.</Alert>}
        {busy && <LinearProgress aria-label="Validating plugin"/>}
        {!busy && results.length>0 && <Alert severity={errors?'error':warnings?'warning':'success'}>{errors} errors · {warnings} warnings</Alert>}
        {results.map((item,index)=><Alert key={index} severity={item.severity}><strong>{item.label}</strong> — {item.message}</Alert>)}
    </Stack>;
}
