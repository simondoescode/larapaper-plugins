import {frameworkDocument} from './framework.mjs';
import {runFrameworkRuntime} from './framework-runtime.mjs';
import {inspectOverflow} from './display-profiles.mjs';

// Measure the same static output that the live preview captures.
export async function measureFramework(html,layout,profile,context,signal){
    if(context.status!=='ready')return Promise.resolve({overflow:null,asset:false});
    const wrapped=frameworkDocument(html,context.version,profile,layout,undefined,context.asset?.url);
    const prepared=await runFrameworkRuntime(wrapped,layout,context,signal);
    const markup=prepared.html;
    const doc=new DOMParser().parseFromString(markup,'text/html');
    doc.querySelectorAll('script, iframe, frame, object, embed, base, meta[http-equiv], form').forEach(node=>node.remove());
    const frame=document.createElement('iframe');
    frame.setAttribute('sandbox','allow-same-origin');
    frame.setAttribute('referrerpolicy','no-referrer');
    frame.title='Validation measurement';frame.tabIndex=-1;
    frame.style.cssText='position:fixed;left:-10000px;top:0;visibility:hidden;border:0;pointer-events:none;width:'+layout.width+'px;height:'+layout.height+'px';
    return new Promise(resolve=>{
        let timer,finished=false;
        function finish(value){if(finished)return;finished=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);frame.remove();resolve(value);}
        function cancel(){finish({overflow:null,asset:null});}
        if(signal.aborted)return cancel();
        signal.addEventListener('abort',cancel,{once:true});timer=setTimeout(cancel,10000);
        frame.onload=async()=>{
            try{
                const rendered=frame.contentDocument;
                if(!rendered?.body)return cancel();
                if(context.version!=='standalone'&&!rendered.head.querySelector('link[data-studio-framework]')?.sheet)return finish({overflow:null,asset:false});
                await rendered.fonts?.ready;
                await Promise.allSettled([...rendered.images].map(img=>img.decode()));
                if(signal.aborted||finished)return cancel();
                const found=inspectOverflow(rendered,layout.width,layout.height);
                const candidates=[rendered.documentElement,rendered.body,...rendered.querySelectorAll('.view, .layout, .content')];
                const overflow=found.items.length>0||candidates.some(node=>node.clientHeight>0&&node.clientWidth>0&&(node.scrollHeight>node.clientHeight+2||node.scrollWidth>node.clientWidth+2));
                finish({overflow,asset:true,preparedHtml:markup});
            }catch{cancel();}
        };
        frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;document.body.append(frame);
    });
}
