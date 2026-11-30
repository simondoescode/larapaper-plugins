import {useEffect,useState} from 'react';
const pending=new Map();
export function useFrameworkIndex(context){
 const version=context.version;
 const enabled=context.local&&version==='3.4.7';
 const [result,setResult]=useState(null);
 useEffect(()=>{
  if(!enabled)return;
  let live=true;
  const url=new URL('framework/'+version+'/classes.json',location.href).href;
  if(!pending.has(url)){
   const task=fetch(url).then(async response=>{
    if(!response.ok)throw Error('Class index unavailable');
    const data=await response.json();
    if(data.version!==version||!Array.isArray(data.classes)||!data.classes.every(c=>typeof c==='string'))throw Error('Invalid class index');
    return data.classes;
   });
   pending.set(url,task);task.catch(()=>pending.delete(url));
  }
  pending.get(url).then(classes=>{if(live)setResult({version,classes});}).catch(()=>{if(live)setResult({version,error:true});});
  return()=>{live=false;};
 },[enabled,version]);
 return enabled&&result?.version===version?result: null;
}
