// Generic profiles describe pixel dimensions, not certified hardware models.
export const profiles = [
    {id:'og', label:'TRMNL OG · 800 × 480', width:800,height:480,depth:2},
    {id:'compact',label:'Compact · 400 × 300',width:400,height:300,depth:1},
    {id:'large',label:'Large · 960 × 640',width:960,height:640,depth:4},
    {id:'hd',label:'HD · 1200 × 825',width:1200,height:825,depth:4},
];
export function deviceProfile(id,orientation='landscape',depth) {
    const profile=profiles.find(p=>p.id===id) ?? profiles[0];
    const portrait=orientation==='portrait';
    return {...profile,width:portrait?profile.height:profile.width,height:portrait?profile.width:profile.height,depth:[1,2,4].includes(depth)?depth:profile.depth};
}
export function slotDimensions(profile,key) {
    const {width,height}=profile;
    if(key==='full') return {width,height};
    return {
        width: ['half_vertical','quadrant'].includes(key)?Math.floor((width-30)/2):width-20,
        height: ['half_horizontal','quadrant'].includes(key)?Math.floor((height-30)/2):height-20,
    };
}
// Coordinates are native slot pixels; intentional clipping by inner containers is respected.
export function overflowRect(rect,width,height,tolerance=1) {
    if(rect.right<=rect.left || rect.bottom<=rect.top) return null;
    const edges=[];
    if(rect.left < -tolerance) edges.push('left');
    if(rect.top < -tolerance) edges.push('top');
    if(rect.right > width+tolerance) edges.push('right');
    if(rect.bottom > height+tolerance) edges.push('bottom');
    return edges.length?{left:Math.min(width,Math.max(0,rect.left)),top:Math.min(height,Math.max(0,rect.top)),right:Math.min(width,Math.max(0,rect.right)),bottom:Math.min(height,Math.max(0,rect.bottom)),edges}:null;
}
export function clipRect(rect,clip,x,y) {
    return {left:x?Math.max(rect.left,clip.left):rect.left,right:x?Math.min(rect.right,clip.right):rect.right,top:y?Math.max(rect.top,clip.top):rect.top,bottom:y?Math.min(rect.bottom,clip.bottom):rect.bottom};
}
export function inspectOverflow(doc,width,height) {
    const win=doc.defaultView;
    const result=[];
    const elements=doc.body.querySelectorAll('*');
    let checked=0;
    const clips=value=>['hidden','clip','auto','scroll'].includes(value);
    for(const element of elements) {
        if(++checked>5000 || result.length>=100) break;
        if(element.closest('svg') && element.tagName.toLowerCase()!=='svg') continue;
        const style=win.getComputedStyle(element);
        if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0) continue;
        let rect=element.getBoundingClientRect();
        for(let parent=element.parentElement;parent && parent!==doc.body;parent=parent.parentElement) {
            const s=win.getComputedStyle(parent);
            if(clips(s.overflowX)||clips(s.overflowY)) rect=clipRect(rect,parent.getBoundingClientRect(),clips(s.overflowX),clips(s.overflowY));
        }
        const overflow=overflowRect(rect,width,height);
        if(overflow) result.push({...overflow,label:element.tagName.toLowerCase()+(element.id?'#'+element.id:'')});
    }
    return {items:result,truncated:checked>5000||result.length>=100};
}
