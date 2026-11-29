import {Box,Button,Dialog,DialogActions,DialogContent,DialogTitle,Stack,Typography} from '@mui/material';

export function ToolSurface({embedded,title,onClose,children,actions,maxWidth='sm'}){
    if(embedded)return <Box component="section" aria-label={title} className="studio-tool-surface">
        <Typography variant="caption" component="h2" sx={{fontWeight:650,letterSpacing:'.06em',mb:1}}>{title}</Typography>
        {children}
        {actions&&<Stack direction="row" spacing={1} sx={{mt:1,flexWrap:'wrap'}}>{actions}</Stack>}
    </Box>;
    return <Dialog open fullWidth maxWidth={maxWidth} onClose={onClose}>
        <DialogTitle>{title}</DialogTitle><DialogContent>{children}</DialogContent>
        <DialogActions><Button onClick={onClose}>Close</Button>{actions}</DialogActions>
    </Dialog>;
}
