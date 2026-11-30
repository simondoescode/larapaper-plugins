import {useState} from 'react';
import {Alert,Box,Button,Dialog,DialogActions,DialogContent,DialogTitle,Stack,Typography} from '@mui/material';
import {ArrowRight,BookOpen,Code2,Download,FlaskConical,Monitor,Plus} from 'lucide-react';
import {availableExamples,examples,version} from './release.mjs';

const guide=[
    {title:'Start with a plugin',description:'Expand plugin folders in the Explorer, create a starter or import a LaraPaper recipe ZIP. Open a local folder in supported desktop browsers.',Icon:Code2},
    {title:'Edit and preview',description:'Edit Blade, Sample JSON, Shared markup, Transform and Settings. Switch layouts and compare original, grayscale and e-ink rendering.',Icon:Monitor},
    {title:'Test and refine',description:'Use the bottom Problems and Test Results panels to check data scenarios, overflow, simulated time and visual regressions.',Icon:FlaskConical},
    {title:'Save and export',description:'Save each draft before exporting a recipe ZIP or backing up your workspace. Import the ZIP into LaraPaper and verify the result on your device.',Icon:Download},
];
export function Welcome({catalog,canManage,isHosted,onOpenPlugin,onCreate,onClose,onImportExample}){
    const [step,setStep]=useState(0);
    const current=guide[step],Icon=current.Icon;
    const sample=availableExamples(catalog);
    const missing=onImportExample?examples.filter(e=>!sample.some(s=>s.key===e.key)):[];
    const [importing,setImporting]=useState(false),[error,setError]=useState('');
    async function install(example){setImporting(true);setError('');try{await onImportExample(example.key);onClose();}catch(e){setError(e.message);}finally{setImporting(false);}}
    return <Dialog open fullWidth maxWidth="sm" onClose={onClose} aria-labelledby="welcome-title">
        <DialogTitle id="welcome-title"><Typography variant="overline" color="text.secondary">LaraPaper Studio · v{version}</Typography><Typography variant="h5" component="span" display="block" fontWeight={600}>Build better e-ink plugins</Typography></DialogTitle>
        <DialogContent><Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">A browser-based development workspace for LaraPaper Blade plugins. No Docker or server connection is needed for the hosted editor.</Typography>
            <Stack direction="row" spacing={0.5} aria-label={'Step '+(step+1)+' of '+guide.length}>{guide.map((g,i)=><Box key={g.title} sx={{height:4,flex:1,borderRadius:1,bgcolor:i<=step?'primary.main':'action.disabledBackground'}}/>)}</Stack>
            <Box sx={{p:2,border:1,borderColor:'divider',borderRadius:2}}>
                <Stack direction="row" spacing={1} sx={{alignItems:'center',mb:1}}><Icon size={22}/><Typography variant="h6">{current.title}</Typography></Stack>
                <Typography variant="body2">{current.description}</Typography>
            </Box>
            {(sample.length>0||missing.length>0)&&<Stack spacing={0.5}>
                <Typography variant="subtitle2">Try an offline example</Typography>
                {sample.map(e=><Button key={e.key} variant="outlined" color="inherit" onClick={()=>{onOpenPlugin(e.plugin);onClose();}} sx={{justifyContent:'space-between',textAlign:'left',textTransform:'none',p:1.25}}>
                    <Box><Typography fontWeight={600}>{e.title}</Typography><Typography variant="caption" color="text.secondary">{e.description}</Typography></Box><ArrowRight size={16}/>
                </Button>)}
                {missing.map(e=><Button key={e.key} disabled={importing} variant="outlined" onClick={()=>install(e)} sx={{justifyContent:'space-between',textAlign:'left',textTransform:'none',p:1.25}}><Box><Typography fontWeight={600}>Import {e.title}</Typography><Typography variant="caption" color="text.secondary">{e.description}</Typography></Box><Download size={16}/></Button>)}
                {error&&<Alert severity="error">{error}</Alert>}
            </Stack>}
            <Alert severity="info">{isHosted?'Browser workspaces and drafts are stored locally. Keep ZIP backups; clearing site data can erase your work.':'Local preview saves change the selected checkout files. Keep backups and only open trusted recipes.'} Only import trusted Blade and transform code.</Alert>
            <Button component="a" href="https://github.com/simondoescode/larapaper-plugins/blob/main/docs/getting-started.md" target="_blank" rel="noreferrer" startIcon={<BookOpen size={16}/>}>Read the getting-started guide</Button>
        </Stack></DialogContent>
        <DialogActions sx={{flexWrap:'wrap',gap:0.5}}>
            <Button onClick={onClose}>Skip</Button>
            {step>0&&<Button onClick={()=>setStep(step-1)}>Back</Button>}
            {canManage&&step===guide.length-1&&<Button startIcon={<Plus size={16}/>} onClick={()=>{onClose();onCreate();}}>New plugin</Button>}
            <Button variant="contained" onClick={()=>step<guide.length-1?setStep(step+1):onClose()}>{step<guide.length-1?'Next':'Open editor'}</Button>
        </DialogActions>
    </Dialog>;
}
