// One expensive worker, bounded lifetime and sequential requests. Queued aborts
// are removed immediately; an active abort lets the current operation finish
// under its watchdog rather than repeatedly rebooting WASM while typing.
export function createRenderQueue(makeWorker,{timeout=10000,idle=30000,maxJobs=24}={}) {
    let worker=null,active=null,queue=[],timer=null,idleTimer=null,jobs=0,nextId=0;
    function dispose(){
        clearTimeout(idleTimer);clearTimeout(timer);
        worker?.terminate();worker=null;jobs=0;
    }
    function settle(task,error,value){
        task.signal?.removeEventListener('abort',task.abort);
        if(task.aborted)return;
        if(error)task.reject(error);else task.resolve(value);
    }
    function finish(error,value){
        const task=active;if(!task)return;
        active=null;clearTimeout(timer);
        if(error||jobs>=maxJobs)dispose();
        settle(task,error,value);pump();
    }
    function pump(){
        if(active)return;
        clearTimeout(idleTimer);
        if(!queue.length){if(worker)idleTimer=setTimeout(dispose,idle);return;}
        active=queue.shift();
        try{
            if(!worker){
                const instance=makeWorker();worker=instance;
                instance.onmessage=({data})=>{if(worker===instance&&active?.id===data.id)finish(data.error?new Error(data.error):null,data.png);};
                instance.onerror=()=>{if(worker===instance)finish(new Error('ImageMagick worker unavailable.'));};
                instance.onmessageerror=()=>{if(worker===instance)finish(new Error('ImageMagick response could not be decoded.'));};
            }
            jobs++;
            timer=setTimeout(()=>finish(new Error('ImageMagick timed out.')),timeout);
            worker.postMessage({...active.payload,id:active.id},active.transfer);
        }catch(error){finish(error);}
    }
    return function render(payload,transfer=[],signal){
        return new Promise((resolve,reject)=>{
            if(signal?.aborted){reject(signal.reason??new Error('Aborted'));return;}
            const task={id:++nextId,payload,transfer,signal,resolve,reject,aborted:false};
            task.abort=()=>{
                task.aborted=true;
                signal.removeEventListener('abort',task.abort);
                reject(signal.reason??new Error('Aborted'));
                if(active!==task){queue=queue.filter(item=>item!==task);pump();}
            };
            signal?.addEventListener('abort',task.abort,{once:true});
            queue.push(task);pump();
        });
    };
}
