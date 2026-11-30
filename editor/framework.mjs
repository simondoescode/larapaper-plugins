// Opt-in versioned CSS, no execution of third-party framework JavaScript.
export const frameworkVersions=['1.2.0','2.3.7','3.1.7','3.4.7'];
export const frameworkKey='larapaper-studio-framework-v1';
export function frameworkVersion(value){return frameworkVersions.includes(value)?value:'standalone';}
export function frameworkUrl(version){
 if(!frameworkVersions.includes(version))return null;
 return 'https://trmnl.com/css/'+version+'/plugins.css';
}
export function frameworkClasses(version,profile,layout){
 const size=['full','half_vertical','half_horizontal','quadrant'].includes(layout.key)?layout.key:'full';
 const modern=version!=='1.2.0';
 return {screen:['screen',...(modern?['screen--og','screen--'+profile.depth+'bit',...(profile.height>profile.width?['screen--portrait']:[])]:[])].join(' '),view:'view view--'+size};
}
export function frameworkLabel(version,runtime=false){return version==='standalone'?'Standalone':'TRMNL '+version+(runtime?' · isolated runtime':' · CSS only');}
// Render a single slot, not the full mashup. Keep existing user wrappers if present.
export function frameworkDocument(html,version,profile,layout,Parser=globalThis.DOMParser,localUrl=null){
 const url=localUrl??frameworkUrl(version);if(!url)return html;
 const doc=new Parser().parseFromString(html,'text/html');
 const link=doc.createElement('link');link.rel='stylesheet';link.href=url;link.crossOrigin='anonymous';link.referrerPolicy='no-referrer';link.dataset.studioFramework=version;
 doc.head.prepend(link);
 const classes=frameworkClasses(version,profile,layout);
 const screen=doc.body.querySelector(':scope > .screen');
 if(!screen){
   const wrapper=doc.createElement('div');wrapper.className=classes.screen;
   const current=doc.body.querySelector(':scope > .view');
   if(current){while(doc.body.firstChild)wrapper.append(doc.body.firstChild);}
   else{const view=doc.createElement('div');view.className=classes.view;while(doc.body.firstChild)view.append(doc.body.firstChild);wrapper.append(view);}
   wrapper.style.setProperty('width',layout.width+'px','important');
   wrapper.style.setProperty('height',layout.height+'px','important');
   wrapper.style.setProperty('padding','0','important');
   const view=wrapper.querySelector(':scope > .view');
   if(view){view.style.setProperty('width','100%','important');view.style.setProperty('height','100%','important');}
   doc.body.append(wrapper);
 }
 return '<!doctype html>'+doc.documentElement.outerHTML;
}
