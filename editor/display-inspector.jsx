import {useEffect,useState} from 'react';
import {Box,Stack,Typography} from '@mui/material';
import {inkCoverage,pixelAt,pixelPosition,rulerTicks} from './display-canvas.mjs';

export function Rulers({width,height,scale}){
    return <Box aria-hidden="true" className="studio-rulers">
        <Box className="studio-ruler-x">{rulerTicks(width,scale).map((n,i,a)=><span key={n} style={{left:n/width*100+'%',transform:i===a.length-1?'translateX(-100%)':undefined}}>{n}</span>)}</Box>
        <Box className="studio-ruler-y">{rulerTicks(height,scale).map((n,i,a)=><span key={n} style={{top:n/height*100+'%',transform:i===a.length-1?'translateY(-100%)':undefined}}>{n}</span>)}</Box>
    </Box>;
}
export function SafeGuides({width,height}){
    return <Box className="studio-safe-guide" aria-hidden="true" title="Illustrative 10 px inset, not a hardware specification" sx={{inset:10/height*100+'% '+10/width*100+'%'}}/>;
}
export function PixelInspector({capture,width,height,depth,enabled,onStats}){
    const [image,setImage]=useState(null);
    const [point,setPoint]=useState(null);
    useEffect(()=>{
        let live=true;setImage(null);setPoint(null);onStats(null);
        if(!capture?.png||!enabled)return;
        const img=new Image();
        img.onload=()=>{
            if(!live)return;
            try{
                const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
                const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,width,height);
                const rgba=ctx.getImageData(0,0,width,height).data;
                setImage(rgba);onStats(inkCoverage(rgba,depth));
            }catch{setImage(null);}
        };
        img.src=capture.png;
        return()=>{live=false;img.onload=null;};
    },[capture?.png,width,height,depth,enabled,onStats]);
    if(!enabled||!image)return null;
    const value=point&&pixelAt(image,width,height,point.x,point.y);
    function move(e){const p=pixelPosition(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect(),width,height);setPoint(p);}
    return <Box className="studio-pixel-overlay" tabIndex={0} role="group" aria-label="Inspect preview pixels; arrow keys move selection" onPointerMove={move} onPointerDown={move} onPointerLeave={()=>setPoint(null)} onKeyDown={e=>{
        const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!delta)return;e.preventDefault();setPoint(p=>({x:Math.min(width-1,Math.max(0,(p?.x??0)+delta[0])),y:Math.min(height-1,Math.max(0,(p?.y??0)+delta[1]))}));
    }}>
        {value&&<><Box className="studio-pixel-crosshair" sx={{left:(value.x+.5)/width*100+'%',top:(value.y+.5)/height*100+'%'}}/><Box className="studio-pixel-readout" role="status"><span style={{display:'inline-block',width:10,height:10,background:value.hex,border:'1px solid #999'}}/> {value.x}, {value.y} · {value.hex}</Box></>}
    </Box>;
}
export function InkStats({stats,depth,fallback}){
    if(!stats)return <Typography variant="caption" color="text.secondary">Waiting for a raster capture. If capture fails, pixel analysis is unavailable.</Typography>;
    return <Stack spacing={0.5} aria-label="Ink coverage statistics">
        <Stack direction="row" justifyContent="space-between"><Typography variant="caption" fontWeight={600}>Estimated ink coverage</Typography><Typography variant="caption">{stats.ink.toFixed(1)}%</Typography></Stack>
        <Box sx={{display:'flex',height:10,border:'1px solid',borderColor:'divider',overflow:'hidden'}}>{stats.shades.map(s=><Box key={s.gray} title={s.gray+' · '+s.percent.toFixed(1)+'%'} sx={{width:s.percent+'%',backgroundColor:'rgb('+s.gray+','+s.gray+','+s.gray+')'}}/>)}</Box>
        <Stack direction="row" useFlexGap spacing={0.75} flexWrap="wrap">{stats.shades.map(s=><Stack key={s.gray} direction="row" spacing={0.5} alignItems="center"><Box sx={{width:12,height:12,border:1,borderColor:'divider',backgroundColor:'rgb('+s.gray+','+s.gray+','+s.gray+')'}}/><Typography variant="caption">{s.percent.toFixed(1)}%</Typography></Stack>)}</Stack>
        <Typography variant="caption" color="text.secondary">{stats.total.toLocaleString()} slot pixels · nearest {1<<depth} shades{fallback?' · browser fallback':''}. Coverage measures image darkness, not power or hardware refresh behaviour.</Typography>
    </Stack>;
}
