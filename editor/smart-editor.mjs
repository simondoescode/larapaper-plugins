import YAML from 'yaml';
import {classOptions} from './framework-class-index.mjs';

const blade = ['if','elseif','else','endif','unless','endunless','foreach','endforeach','forelse','empty','endforelse','isset','endisset','for','endfor','php','endphp','include','switch','case','break','endswitch','json','class','style'];
const classes = ['view','layout','layout--col','layout--row','layout--stretch','layout--center','title','title_bar','title_bar--large','description','value','value--small','value--large','label','label--small','label--large','item','content','divider','grid','columns','column','flex','flex--col','gap','gap--small','gap--large','text--center','text--left','text--right','image','image--contain','image--cover','w--full','h--full'];
const yamlKeys = ['name','strategy','polling_url','polling_verb','polling_headers','no_screen_padding','dark_mode','custom_fields','keyname','field_type','help_text','placeholder','default','default_value','options','multiple'];
const js = ['async function run(input) {\n    return {};\n}','fetch','response.json()','response.text()','response.ok','console.log','JSON.parse','JSON.stringify','input.trmnl.plugin_settings.custom_fields_values'];

export function completionData(fixture, settings) {
    let variables = [], fields = [];
    try {
        const data = JSON.parse(fixture || '{}');
        const walk = (value, prefix='', depth=0) => {
            if (!value || typeof value !== 'object' || depth>3 || variables.length>=150) return;
            for (const [key,item] of Object.entries(Array.isArray(value)?value.slice(0,1):value)) {
                if (!prefix && key === '_preview') continue;
                if (variables.length>=150) break;
                const path = prefix ? prefix+'.'+key : key;
                variables.push(path);
                walk(item,path,depth+1);
            }
        };
        walk(data);
    } catch {}
    try {
        const config = YAML.parse(settings || '',{maxAliasCount:30});
        const list = Array.isArray(config)?config:config?.custom_fields;
        if (Array.isArray(list)) fields = list.filter(field=>typeof field?.keyname==='string').map(field=>field.keyname);
    } catch {}
    return {variables, fields};
}
const unique = values => [...new Set(values)];
export function suggestions(language, context, {variables=[],fields=[],framework='standalone',frameworkClasses}={},classContext=null) {
    if (language==='blade') {
        if (/@[\w]*$/.test(context)) return unique(blade.map(name=>'@'+name)).map(label=>({label,type:'keyword',detail:'Blade directive'}));
        if(classContext||/class\s*=\s*["'][^"']*$/.test(context)){
            const token=classContext?.token??'',existing=classContext?.existing??[];
            if(frameworkClasses)return classOptions(frameworkClasses,token,existing,framework);
            return classes.filter(label=>!existing.includes(label)&&label.startsWith(token)).map(label=>({label,type:'class',detail:'Generic layout hint',info:framework==='standalone'?'Standalone helper; CSS is supplied by your markup.':'Generic hint; exact availability is not verified for this framework.'}));
        }
        if (/\$data(?:\[[^\]]*\])*\[?['"]?[\w]*$/.test(context)) {
            const root = unique(variables.map(key=>key.split('.')[0]));
            return root.map(key=>({label:"$data['"+key+"']",type:'variable',detail:'Sample JSON key'}));
        }
        return [...unique([...variables,...fields]).map(label=>({label:"$data['"+label.split('.').join("']['")+"']",type:'variable',detail:'Sample / custom field'})),
            ...['$data','$trmnl','$config','$size'].map(label=>({label,type:'variable'}))];
    }
    if (language==='settings') return [...yamlKeys.map(label=>({label,type:'property'})),...['string','text','password','number','select','boolean','url','polling','static'].map(label=>({label,type:'constant'}))];
    if (language==='transform') return [...js.map(label=>({label,type:'function',detail:'Transform helper'})),...fields.map(label=>({label,type:'property',detail:'Custom field'})),...variables.map(label=>({label,type:'property',detail:'Sample JSON'}))];
    return [];
}
export function formatStructured(language, source) {
    if (language==='data') return JSON.stringify(JSON.parse(source),null,2)+'\n';
    if (language==='settings') {
        const doc=YAML.parseDocument(source,{maxAliasCount:30});
        if(doc.errors.length) throw doc.errors[0];
        return String(doc);
    }
    return null;
}
