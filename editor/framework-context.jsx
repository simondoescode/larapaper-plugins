import {useEffect,useState} from 'react';
import {frameworkVersion,frameworkKey} from './framework.mjs';
import {offlineFrameworkVersions,loadOfflineFramework} from './framework-offline.mjs';
import {runtimeSupported} from './framework-runtime.mjs';
import {isHosted} from './transport';
function stored(plugin){try{return frameworkVersion(localStorage.getItem(frameworkKey+':'+plugin));}catch{return 'standalone';}}
export function useFrameworkContext(plugin){
    const [choice,setChoice]=useState(null);
    const version=choice&&choice.plugin===plugin?choice.version:stored(plugin);
    const local=isHosted&&offlineFrameworkVersions.includes(version);
    const [runtimeChoice,setRuntimeChoice]=useState(null);
    const runtimeKey=frameworkKey+':runtime:'+plugin;
    let savedRuntime=false;try{savedRuntime=localStorage.getItem(runtimeKey)==='true';}catch{}
    const runtime=runtimeSupported({version,local})&&(runtimeChoice?.plugin===plugin?runtimeChoice.enabled:savedRuntime);
    function chooseRuntime(enabled){setRuntimeChoice({plugin,enabled});try{localStorage.setItem(runtimeKey,String(enabled));}catch{}}
    const [asset,setAsset]=useState(null);
    useEffect(()=>{
        if(!local)return;
        let alive=true;
        setAsset({version,pending:true});
        loadOfflineFramework(version,location.href).then(url=>{if(alive)setAsset({version,url});}).catch(()=>{if(alive)setAsset({version,error:true});});
        return()=>{alive=false;};
    },[version,local]);
    const current=local?(asset?.version===version?asset:{pending:true}):null;
    const status=current?.error?'unavailable':current?.pending?'loading':'ready';
    function choose(value){
        const version=frameworkVersion(value);setChoice({plugin,version});
        try{localStorage.setItem(frameworkKey+':'+plugin,version);}catch{}
    }
    return {version,local,asset:current,status,choose,runtime,chooseRuntime,key:version==='standalone'?'standalone':version+(local?':local':':online')+(runtime?':runtime':'')};
}
