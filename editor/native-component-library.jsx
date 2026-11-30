import {useEffect,useMemo,useRef,useState} from 'react';
import {Alert,Box,Button,MenuItem,Stack,TextField,Typography} from '@mui/material';
import {nativeComponents,nativeDefaults,nativeMarkup,nativePreviewMarkup} from './framework-components.mjs';
import {frameworkDocument} from './framework.mjs';
import {slotDimensions} from './display-profiles.mjs';

function NativeExample({component,markup,profile,layout,context}){
 const bounds=slotDimensions(profile,layout);
 const parent=useRef(null);
 const [scale,setScale]=useState(0);
 const [loaded,setLoaded]=useState(null);
 const html=useMemo(()=>frameworkDocument('<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fff}</style></head><body>'+nativePreviewMarkup(component,markup)+'</body></html>',context.version,profile,{key:layout,...bounds},undefined,context.asset?.url),[component.id,markup,profile.width,profile.height,profile.depth,layout,context.version,context.asset?.url]);
 useEffect(()=>{const observer=new ResizeObserver(([entry])=>setScale(Math.min(1,entry.contentRect.width/bounds.width)));observer.observe(parent.current);return()=>observer.disconnect();},[bounds.width]);
 return <Stack spacing={0.5}>
 <Typography variant="subtitle2">Live TRMNL example</Typography>
 <Box ref={parent} sx={{position:'relative',height:bounds.height*scale,bgcolor:'#fff',border:1,borderColor:'divider',overflow:'hidden'}}>
 {context.status==='ready'&&<Box component="iframe" key={html} title="TRMNL component example" sandbox="allow-same-origin" referrerPolicy="no-referrer" srcDoc={html} onLoad={e=>setLoaded({html,ok:Boolean(e.currentTarget.contentDocument?.querySelector('link[data-studio-framework]')?.sheet)})} sx={{position:'absolute',top:0,left:0,width:bounds.width,height:bounds.height,border:0,transformOrigin:'top left',transform:'scale('+scale+')'}}/>}
 </Box>
 {context.status!=='ready'?<Alert severity="warning">Framework {context.status}.</Alert>:loaded?.html===html&&!loaded.ok?<Alert severity="warning">Framework CSS unavailable.</Alert>:<Typography variant="caption" color="text.secondary">{bounds.width} × {bounds.height} · CSS only · scaled to fit</Typography>}
 </Stack>;
}
export function NativeComponentLibrary({context,profile,layout,onInsert,canInsert}){
 const [query,setQuery]=useState('');
 const [id,setId]=useState(nativeComponents[0].id);
 const [values,setValues]=useState(()=>nativeDefaults(nativeComponents[0]));
 const component=nativeComponents.find(c=>c.id===id);
 const markup=nativeMarkup(id,values);
 const matches=nativeComponents.filter(c=>(c.name+' '+c.category+' '+c.description).toLowerCase().includes(query.toLowerCase().trim()));
 const categories=[...new Set(matches.map(c=>c.category))];
 return <Stack spacing={1.5}>
 <Typography variant="caption" color="text.secondary">TRMNL 3.4 component catalogue · native markup without inline fallback styling.</Typography>
 <TextField size="small" label="Search components" value={query} onChange={e=>setQuery(e.target.value)}/>
 {categories.map(category=><Box key={category}><Typography variant="caption" color="text.secondary">{category}</Typography><Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.5}>{matches.filter(c=>c.category===category).map(c=><Button key={c.id} size="small" variant={id===c.id?'contained':'outlined'} aria-pressed={id===c.id} onClick={()=>{setId(c.id);setValues(nativeDefaults(c));}}>{c.name}</Button>)}</Stack></Box>)}
 {!matches.length&&<Typography variant="caption">No matching components.</Typography>}
 <Typography variant="body2">{component.description}</Typography>
 {Object.entries(component.fields).map(([key,field])=><TextField key={key} size="small" select={Boolean(field.options)} label={key[0].toUpperCase()+key.slice(1)} value={values[key]} onChange={e=>setValues(old=>({...old,[key]:e.target.value}))}>{field.options?.map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}</TextField>)}
 <NativeExample component={component} markup={markup} profile={profile} layout={layout} context={context}/>
 <Box component="pre" sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:12,m:0,p:1,bgcolor:'action.hover'}}>{markup}</Box>
 <Button variant="contained" disabled={!canInsert} onClick={()=>onInsert(markup)}>Insert at cursor</Button>
 <Button component="a" href={'https://trmnl.com/framework/docs/3.4/'+component.doc+'/'} target="_blank" rel="noreferrer" size="small">TRMNL documentation</Button>
 </Stack>;
}
