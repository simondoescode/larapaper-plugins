import {Box,Button,Dialog,DialogActions,DialogContent,DialogTitle,FormControl,FormControlLabel,FormLabel,Radio,RadioGroup,Stack,Typography} from '@mui/material';
import {studioShortcuts} from './studio.mjs';
export function StudioSettings({mode,onTheme,layout,onDensity,onReset,onClose}){
 return <Dialog open fullWidth maxWidth="sm" onClose={onClose} aria-labelledby="studio-settings-title">
 <DialogTitle id="studio-settings-title">Studio settings</DialogTitle>
 <DialogContent dividers><Stack spacing={2}>
 <FormControl><FormLabel id="studio-theme-label">Appearance</FormLabel><RadioGroup aria-labelledby="studio-theme-label" value={mode??'system'} onChange={e=>onTheme(e.target.value)}>
 <FormControlLabel value="light" control={<Radio size="small"/>} label="Paper Light"/>
 <FormControlLabel value="dark" control={<Radio size="small"/>} label="Midnight Ink"/>
 <FormControlLabel value="system" control={<Radio size="small"/>} label="Follow system"/>
 </RadioGroup></FormControl>
 <FormControl><FormLabel id="studio-density-label">Interface density</FormLabel><RadioGroup aria-labelledby="studio-density-label" value={layout.density} onChange={e=>onDensity(e.target.value)}>
 <FormControlLabel value="compact" control={<Radio size="small"/>} label="Compact"/>
 <FormControlLabel value="comfortable" control={<Radio size="small"/>} label="Comfortable"/>
 </RadioGroup></FormControl>
 <Box><Typography variant="subtitle2">Workspace layout</Typography><Typography variant="body2" color="text.secondary">Restore workbench, sidebar and developer panel defaults. Files and drafts are unchanged.</Typography><Button size="small" onClick={onReset}>Reset workspace layout</Button></Box>
 <Box><Typography variant="subtitle2" sx={{mb:1}}>Keyboard shortcuts</Typography><Box component="dl" className="studio-shortcut-list">{studioShortcuts.map(([key,label])=><Box key={key} component="div"><Typography component="dt" variant="body2">{label}</Typography><Box component="dd"><kbd>{key}</kbd></Box></Box>)}</Box></Box>
 </Stack></DialogContent><DialogActions><Button onClick={onClose}>Done</Button></DialogActions></Dialog>;
}
