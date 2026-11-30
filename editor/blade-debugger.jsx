import {useState} from 'react';
import {Alert,Box,Button,Chip,MenuItem,Stack,TextField,Typography} from '@mui/material';
import {sourceExcerpt,matchingLines} from './blade-debugger.mjs';
export function RenderProblem({layout,error,source,onJump}){
 const [expanded,setExpanded]=useState(false);
 const excerpt=sourceExcerpt(source,error.line);
 return <Alert severity="error" action={error.file&&<Button size="small" onClick={()=>onJump(error)}>{error.line?'Go to line':'Open file'}</Button>}>
 <Stack spacing={0.5}>
 <Typography variant="body2" fontWeight={600}>{layout} · {error.exception??'Render error'}{error.line?' · line '+error.line:''}</Typography>
 <Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{error.message}</Typography>
 <Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.5}><Chip size="small" label={error.stage??'request'}/>{error.compiledLine&&<Chip size="small" label={'Compiled PHP line '+error.compiledLine}/>}</Stack>
 {error.mapping==='unmapped'&&<Typography variant="caption">Blade source line could not be mapped uniquely. The compiled PHP line is not a Blade line.</Typography>}
 {excerpt.length>0&&<><Button size="small" sx={{alignSelf:'flex-start'}} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Hide source context':'Show source context'}</Button>{expanded&&<Box component="pre" sx={{m:0,p:1,bgcolor:'background.paper',overflow:'auto',maxHeight:160,fontSize:12}}>{excerpt.map(row=><Box component="div" key={row.number} sx={{color:row.active?'error.main':'text.secondary',fontWeight:row.active?700:400}}>{row.active?'› ':'  '}{row.number.toString().padStart(4)}  {row.text}</Box>)}</Box>}</>}
 </Stack></Alert>;
}
export function RenderInspector({view,reports}){
 const [layout,setLayout]=useState('');
 const [query,setQuery]=useState('');
 const [copied,setCopied]=useState('');
 const selected=view.layouts.some(l=>l.key===layout)?layout:view.size;
 const report=reports[selected]?.sample===view.sample?reports[selected]:null;
 const snapshot=report?.snapshot;
 const rows=snapshot?matchingLines(snapshot.html,query):[];
 async function copy(){try{await navigator.clipboard.writeText(snapshot.html);setCopied('Copied');}catch{setCopied('Clipboard unavailable. Select and copy the source manually.');}}
 return <Stack spacing={1}>
 <Typography variant="subtitle2">Rendered HTML inspector</Typography>
 <Typography variant="caption" color="text.secondary">Raw successful Blade response before framework styling or runtime processing. Displayed as text only.</Typography>
 <TextField select size="small" label="Inspect layout" value={selected} onChange={e=>{setLayout(e.target.value);setQuery('');setCopied('');}}>{view.layouts.map(l=><MenuItem key={l.key} value={l.key}>{l.label}</MenuItem>)}</TextField>
 {report?.pending?<Typography color="text.secondary">Rendering…</Typography>:report?.error?<Alert severity="warning">Current render failed. Fix the Problems entry to inspect fresh output.</Alert>:!snapshot?<Typography color="text.secondary">Open this layout in Display to generate a render.</Typography>:<>
 <Stack direction="row" alignItems="center" spacing={1}><Typography variant="caption">{snapshot.characters.toLocaleString()} characters{snapshot.truncated?' · truncated to 250,000':''}</Typography><Box sx={{flex:1}}/><Button size="small" onClick={copy}>Copy HTML</Button></Stack>
 {copied&&<Typography role="status" variant="caption">{copied}</Typography>}
 <TextField size="small" label="Find in rendered HTML" value={query} onChange={e=>setQuery(e.target.value)}/>
 <Box component="pre" aria-label="Rendered HTML source" sx={{m:0,p:1,bgcolor:'background.default',maxHeight:260,overflow:'auto',fontSize:12,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{rows.map(r=><Box component="div" key={r.number}><Box component="span" sx={{color:'text.secondary',userSelect:'none'}}>{String(r.number).padStart(4)}  </Box>{r.text}</Box>)}{!rows.length?'No matching lines.':''}</Box>
 <Typography variant="caption" color="text.secondary">Showing up to 200 matching lines. Copy includes the full available snapshot.</Typography></>}
 </Stack>;
}
