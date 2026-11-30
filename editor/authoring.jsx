import { useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography, MenuItem, Alert, Chip } from '@mui/material';
import {NativeComponentLibrary} from './native-component-library';
import {ToolSurface} from './tool-surface';
import { components, componentMarkup, exploreData } from './authoring.mjs';

export function ComponentLibrary({onInsert,onClose,embedded=false,canInsert=true,frameworkContext,profile,layout='full'}) {
    const [id,setId]=useState(components[0].id);
    const [fields,setFields]=useState(components[0].fields);
    const component=components.find(item=>item.id===id);
    const markup=componentMarkup(id,fields);
    const native=frameworkContext?.version==='3.4.7';
    if(native)return <ToolSurface embedded={embedded} title="Component library" onClose={onClose}><NativeComponentLibrary context={frameworkContext} profile={profile} layout={layout} canInsert={canInsert} onInsert={value=>{onInsert(value);if(!embedded)onClose();}}/></ToolSurface>;
    return <ToolSurface embedded={embedded} title="Component library" onClose={onClose} actions={<Button variant="contained" disabled={!canInsert} onClick={()=>{onInsert(markup);if(!embedded)onClose();}}>Insert at cursor</Button>}>
            <Stack spacing={2} sx={{pt:1}}>
                <TextField select label="Component" value={id} onChange={event=>{const next=components.find(item=>item.id===event.target.value);setId(next.id);setFields(next.fields);}}>
                    {components.map(item=><MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
                </TextField>
                <Typography color="text.secondary" variant="body2">{component.description}</Typography>
                {Object.entries(fields).map(([key,value])=><TextField key={key} label={key[0].toUpperCase()+key.slice(1)} value={value} onChange={event=>setFields(previous=>({...previous,[key]:event.target.value}))}/>)}
                <Typography variant="subtitle2">Live example</Typography>
                <Box component="iframe" title="Component example" sandbox="" srcDoc={'<!doctype html><html><body style="font:16px Arial,sans-serif;padding:8px;color:#000;background:#fff">'+markup+'</body></html>'} sx={{width:'100%',height:128,border:1,borderColor:'divider',borderRadius:1,bgcolor:'#fff'}}/>
                <Box component="pre" sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:12,m:0,p:1,bgcolor:'action.hover'}}>{markup}</Box>
            </Stack>
    </ToolSurface>;
}

export function DataExplorer({fixture,previewData,onInsert,onClose,embedded=false,canInsert=true}) {
    const [query,setQuery]=useState('');
    const [collapsed,setCollapsed]=useState(new Set());
    const [source,setSource]=useState(previewData===undefined?'fixture':'preview');
    const result=useMemo(()=>{try{return exploreData(source==='preview' && previewData!==undefined?previewData:fixture);}catch(error){return {error:error.message,rows:[]};}},[source,fixture,previewData]);
    const search=query.trim().toLowerCase();
    const rows=result.rows.filter(row=>search ? (row.expression+' '+row.type+' '+row.value).toLowerCase().includes(search) : !row.path.slice(0,-1).some((_,i)=>collapsed.has(JSON.stringify(row.path.slice(0,i+1)))));
    function toggle(key){setCollapsed(previous=>{const next=new Set(previous);if(next.has(key))next.delete(key);else next.add(key);return next;});}
    return <ToolSurface embedded={embedded} title="JSON data explorer" onClose={onClose} maxWidth="md">
            <Stack spacing={1} sx={{pt:1}}>
                {previewData!==undefined && <TextField select size="small" label="Data source" value={source} onChange={event=>{setSource(event.target.value);setCollapsed(new Set());}}><MenuItem value="fixture">Sample JSON</MenuItem><MenuItem value="preview">Applied transform output</MenuItem></TextField>}
                <TextField size="small" label="Search paths, types or values" value={query} onChange={event=>setQuery(event.target.value)}/>
                <Typography variant="caption" color="text.secondary">Select a scalar to insert a safe Blade expression. Select a group to expand or collapse it.</Typography>
                {result.error && <Alert severity="error">Invalid JSON: {result.error}</Alert>}
                {result.truncated && <Alert severity="info">Showing up to 1,000 paths and 20 levels.</Alert>}
                {!result.error && !rows.length && <Typography color="text.secondary">No matching paths.</Typography>}
                <Box sx={{maxHeight:embedded?undefined:'50vh',overflow:'auto'}}>
                    {rows.map(row=>{const key=JSON.stringify(row.path);return <Stack key={key} direction="row" spacing={1} sx={{alignItems:'center',flexWrap:embedded?'wrap':'nowrap',borderBottom:1,borderColor:'divider',pl:Math.min(row.path.length-1,embedded?4:8)*1,py:0.5}}>
                        <Button size="small" disabled={!row.group&&!canInsert} sx={{justifyContent:'flex-start',textTransform:'none',minWidth:0,overflowWrap:'anywhere',textAlign:'left'}} onClick={()=>row.group?toggle(key):onInsert('{{ '+row.expression+" ?? '' }}")}>{row.group?(collapsed.has(key)?'▸ ':'▾ '):''}{String(row.path.at(-1))}</Button>
                        <Chip size="small" label={row.type}/><Typography variant="caption" noWrap sx={{flex:1,minWidth:0}} title={row.value}>{row.value}</Typography>
                        {row.group && <Button size="small" disabled={!canInsert} onClick={()=>onInsert(row.expression)}>Insert path</Button>}
                    </Stack>;})}
                </Box>
            </Stack>
    </ToolSurface>;
}
