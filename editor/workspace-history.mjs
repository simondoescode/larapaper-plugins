export const MAX_HISTORY_BYTES = 5_000_000;
export const MAX_VERSIONS = 20;

export function recordVersion(history, id, before, after, now = new Date().toISOString()) {
    const next = {...history};
    let versions = [...(next[id] ?? [])];
    for (const text of [before, after]) {
        if (typeof text === 'string' && text !== versions[0]?.text && text.length <= 500_000) versions.unshift({text, at:now});
    }
    next[id] = versions.slice(0,MAX_VERSIONS);
    const entries = Object.entries(next).flatMap(([key, versions]) => versions.map((version,index)=>({key,index,version})));
    entries.sort((a,b)=>b.version.at.localeCompare(a.version.at) || a.index-b.index);
    let size=0;
    const kept = {};
    for(const {key,version} of entries) {
        size += version.text.length * 2 + 100;
        if(size>MAX_HISTORY_BYTES) break;
        (kept[key] ??= []).push(version);
    }
    return kept;
}

export function moveHistory(history, oldId, newId, prefix = false) {
    const next = {...history};
    for(const [id,versions] of Object.entries(history)) {
        if(prefix ? !id.startsWith(oldId+'/') : id!==oldId) continue;
        delete next[id];
        if(newId) next[newId+id.slice(oldId.length)] = versions;
    }
    return next;
}

export function redactFixture(source, secrets = []) {
    const parsed = JSON.parse(source);
    if(parsed===null || typeof parsed!=='object') throw new Error('Sample data must be an object or array.');
    const sensitive = /password|token|authorization|cookie|secret|api[_-]?key|credential|webhook_url/i;
    const strings = secrets.filter(value=>typeof value==='string' && value.length>=4);
    return JSON.stringify(parsed,(key,value)=>{
        if(sensitive.test(key)) return '[redacted]';
        if(typeof value==='string') for(const secret of strings) value=value.split(secret).join('[redacted]');
        return value;
    },2)+'\n';
}
