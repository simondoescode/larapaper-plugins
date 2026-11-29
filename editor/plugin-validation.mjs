import YAML from 'yaml';

export function validateSources({ settings, fixture, transform, layouts = [], drafts = {} }) {
    const results = [];
    const add = (severity, label, message) => results.push({ severity, label, message });
    if (!layouts.length) add('error', 'Templates', 'No renderable layouts found.');
    if (!layouts.some(layout => layout.key === 'full')) add('error', 'Templates', 'Full-screen layout is missing.');
    if (fixture == null || !fixture.trim()) add('error', 'Sample JSON', 'Sample data is missing.');
    else {
        try {
            const value = JSON.parse(fixture);
            if (value === null || typeof value !== 'object') throw new Error('Expected an object or array.');
            add('success', 'Sample JSON', 'Valid JSON.');
        } catch (error) { add('error', 'Sample JSON', error.message); }
    }
    if (!settings?.trim()) add('warning', 'Settings', 'No settings.yml content. A recipe may need configuration before importing.');
    else {
        try {
            const document = YAML.parseDocument(settings, { maxAliasCount: 30 });
            if (document.errors.length) throw document.errors[0];
            const recipe = document.toJSON();
            if (recipe === null || typeof recipe !== 'object') throw new Error('Expected a recipe mapping or field list.');
            const fields = Array.isArray(recipe) ? recipe : recipe.custom_fields ?? [];
            if (!Array.isArray(fields)) throw new Error('custom_fields must be a list.');
            const seen = new Set();
            for (const field of fields) {
                if (!field || typeof field.keyname !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field.keyname) ||
                    ['__proto__','constructor','prototype'].includes(field.keyname)) add('error', 'Settings', 'Invalid or missing custom field key.');
                else if (seen.has(field.keyname)) add('error', 'Settings', 'Duplicate key: ' + field.keyname);
                else seen.add(field.keyname);
                if (!field?.name) add('warning', 'Settings', 'A field has no display name.');
            }
            if (!results.some(item => item.label === 'Settings' && item.severity === 'error')) add('success','Settings','YAML and field keys checked.');
        } catch (error) { add('error', 'Settings', error.message); }
    }
    if (transform?.trim()) {
        try {
            // Compile only; never call the function or execute the transform.
            new Function(transform);
            if (!/\bfunction\s+run\s*\(/.test(transform)) add('warning','Transform','Expected a run(input) function.');
            else add('success','Transform','JavaScript syntax checked.');
        } catch (error) { add('error','Transform',error.message); }
    }
    if (Object.keys(drafts).length) add('warning','Export','Save plugin drafts before exporting; the ZIP contains saved files only.');
    return results;
}

export function isZip(bytes) {
    return bytes.length >= 4 && bytes[0] === 80 && bytes[1] === 75 &&
        ((bytes[2] === 3 && bytes[3] === 4) || (bytes[2] === 5 && bytes[3] === 6));
}
