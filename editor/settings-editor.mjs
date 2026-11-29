import YAML from 'yaml';

const isMap = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

export function readSettings(source) {
    const doc = YAML.parseDocument(source || '', { maxAliasCount: 30 });
    if (doc.errors.length) throw new Error(doc.errors[0].message);
    const value = doc.toJSON();
    if (value != null && !Array.isArray(value) && !isMap(value)) throw new Error('Settings must be a custom fields list or a recipe mapping.');
    const recipe = isMap(value);
    const fields = recipe ? (value.custom_fields ?? []) : (value ?? []);
    if (!Array.isArray(fields) || fields.some(field => !isMap(field))) throw new Error('Custom fields must be a list of mappings.');
    return { doc, recipe, metadata: recipe ? value : {}, fields, path: recipe ? ['custom_fields'] : [] };
}

function ensureList(settings) {
    const { doc, path } = settings;
    if (path.length) {
        if (!doc.getIn(path, true)?.items) doc.setIn(path, YAML.createNode([]));
        return doc.getIn(path, true);
    }
    if (!doc.contents?.items) doc.contents = YAML.createNode([]);
    return doc.contents;
}

export function updateSettings(source, action) {
    const settings = readSettings(source);
    const { doc, path, fields, recipe, metadata } = settings;
    const index = action.index;
    if (action.type === 'metadata') {
        if (!recipe) throw new Error('Recipe settings are only available for full recipe YAML.');
        if (action.value === metadata[action.key]) return source;
        const node = doc.getIn([action.key], true);
        if (node && own(node, 'value') && (action.value === null || typeof action.value !== 'object')) node.value = action.value;
        else doc.setIn([action.key], YAML.createNode(action.value));
    } else {
        if (action.type !== 'add' && (!Number.isInteger(index) || index < 0 || index >= fields.length)) throw new Error('Field no longer exists.');
        const list = ensureList(settings);
        switch (action.type) {
            case 'add': {
                const keys = new Set(fields.map(field => field.keyname));
                let key = 'new_field';
                for (let n = 2; keys.has(key); n++) key = 'new_field_' + n;
                list.items.push(YAML.createNode({ keyname: key, name: 'New field', field_type: 'string' }));
                break;
            }
            case 'remove':
                list.items.splice(index, 1);
                break;
            case 'move': {
                const to = index + action.direction;
                if (to < 0 || to >= fields.length) return source;
                const [node] = list.items.splice(index, 1);
                list.items.splice(to, 0, node);
                break;
            }
            case 'field': {
                if (fields[index][action.key] === action.value) return source;
                const fieldPath = [...path, index, action.key];
                const node = doc.getIn(fieldPath, true);
                if (node && own(node, 'value') && (action.value === null || typeof action.value !== 'object')) node.value = action.value;
                else doc.setIn(fieldPath, YAML.createNode(action.value));
                break;
            }
            case 'unset':
                if (!own(fields[index], action.key)) return source;
                doc.deleteIn([...path, index, action.key]);
                break;
            default: throw new Error('Unknown settings action.');
        }
    }
    return String(doc);
}

export function fieldWarnings(fields) {
    const keys = new Map();
    for (const field of fields) keys.set(field.keyname, (keys.get(field.keyname) || 0) + 1);
    return fields.map(field => {
        const warnings = [];
        if (typeof field.keyname !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field.keyname)) warnings.push('Use a key with letters, numbers and underscores, starting with a letter or underscore.');
        if (['__proto__', 'constructor', 'prototype'].includes(field.keyname)) warnings.push('This key is reserved.');
        if (keys.get(field.keyname) > 1) warnings.push('Field keys must be unique.');
        if (!field.name) warnings.push('Add a display label.');
        return warnings;
    });
}
