export const zoomLevels=[25,50,75,100,125,150,200];
export function stepZoom(value,direction){
    if(value==='fit')return direction>0?100:50;
    const index=zoomLevels.indexOf(value);
    return zoomLevels[Math.max(0,Math.min(zoomLevels.length-1,index+direction))];
}
export function canvasPreferences(value){
    let saved;try{saved=JSON.parse(value??'null');}catch{}
    return {zoom:zoomLevels.includes(saved?.zoom)?saved.zoom:'fit',rulers:saved?.rulers===true,guides:saved?.guides===true};
}
export function pixelPosition(clientX,clientY,rect,width,height){
    if(rect.width<=0||rect.height<=0||!Number.isFinite(clientX)||!Number.isFinite(clientY))return null;
    const x=Math.floor((clientX-rect.left)*width/rect.width),y=Math.floor((clientY-rect.top)*height/rect.height);
    return x<0||y<0||x>=width||y>=height?null:{x,y};
}
export function pixelAt(rgba,width,height,x,y){
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=width||y>=height)return null;
    const offset=(y*width+x)*4;
    if(offset+3>=rgba.length)return null;
    const alpha=rgba[offset+3]/255;
    const rgb=[0,1,2].map(i=>Math.round(rgba[offset+i]*alpha+255*(1-alpha)));
    const gray=Math.round(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]);
    return {x,y,rgb,gray,hex:'#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('')};
}
// Nearest nominal grayscale levels. Alpha is composited over white.
export function inkCoverage(rgba,depth){
    const levels=(1<<depth),counts=Array(levels).fill(0);
    let total=0,ink=0;
    for(let i=0;i+3<rgba.length;i+=4){
        const alpha=rgba[i+3]/255;
        const gray=(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])*alpha+255*(1-alpha);
        counts[Math.round(gray/255*(levels-1))]++;total++;ink+=1-gray/255;
    }
    return {total,ink:total?ink/total*100:0,shades:counts.map((count,i)=>({gray:Math.round(i*255/(levels-1)),count,percent:total?count/total*100:0}))};
}
export function rulerTicks(length,scale=1){
    const step=[10,20,50,100,200,500].find(n=>n*scale>=44)??500;
    const values=[0];
    for(let n=step;n<length;n+=step)values.push(n);
    if(length>0)values.push(length);
    return values;
}
