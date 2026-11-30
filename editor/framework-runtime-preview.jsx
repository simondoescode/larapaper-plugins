import {useEffect,useState} from 'react';
import {runFrameworkRuntime} from './framework-runtime.mjs';
export function useRuntimePreview(html,layout,context){
 const [result,setResult]=useState(null);
 const enabled=context.runtime&&html!==undefined&&context.status==='ready';
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();
  runFrameworkRuntime(html,layout,context,controller.signal).then(value=>{
   if(!controller.signal.aborted)setResult({source:html,key:context.key,width:layout.width,height:layout.height,...value});
  }).catch(error=>{if(!controller.signal.aborted)setResult({source:html,key:context.key,width:layout.width,height:layout.height,error:error.message});});
  return()=>controller.abort();
 },[enabled,html,layout.width,layout.height,context.key,context.asset?.url]);
 if(!context.runtime)return {html};
 if(!enabled||result?.source!==html||result?.key!==context.key||result?.width!==layout.width||result?.height!==layout.height)return {pending:true};
 return result;
}
