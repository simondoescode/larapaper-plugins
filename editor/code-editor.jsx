import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { defaultKeymap, history, historyKeymap, indentSelection } from '@codemirror/commands';
import { autocompletion, completionKeymap } from '@codemirror/autocomplete';
import {classAttributeContext} from './framework-class-index.mjs';
import { suggestions, formatStructured } from './smart-editor.mjs';
import { javascript } from '@codemirror/lang-javascript';
import { json, jsonLanguage, jsonParseLinter } from '@codemirror/lang-json';
import { php } from '@codemirror/lang-php';
import { yaml } from '@codemirror/lang-yaml';
import { defaultHighlightStyle, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { lintGutter, linter, setDiagnostics } from '@codemirror/lint';
import { Chunk, unifiedMergeView } from '@codemirror/merge';
import { searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, StateField, Text } from '@codemirror/state';
import {
    Decoration, EditorView, gutter, GutterMarker, highlightActiveLine, highlightActiveLineGutter, keymap,
    lineNumbers, MatchDecorator, ViewPlugin,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';

const darkTheme = EditorView.theme({
    '&': { color: 'var(--mui-palette-text-primary)', backgroundColor: 'var(--mui-palette-background-default)' },
    '&.cm-focused': { outline: '1px solid var(--mui-palette-primary-main)' },
    '.cm-content': { caretColor: 'var(--mui-palette-text-primary)' },
    '.cm-cursor': { borderLeftColor: 'var(--mui-palette-text-primary)' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--mui-palette-action-hover)' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: '#2c4d69',
    },
    '.cm-panels, .cm-tooltip': { backgroundColor: 'var(--mui-palette-background-paper)', borderColor: 'var(--mui-palette-divider)' },
    '.cm-searchMatch': { backgroundColor: '#4d482d' },
    '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: '#635521' },
}, { dark: true });

const darkHighlightStyle = HighlightStyle.define([
    { tag: [tags.keyword, tags.modifier, tags.operatorKeyword], color: '#e6a16c' },
    { tag: [tags.string, tags.regexp], color: '#b6c99d' },
    { tag: [tags.number, tags.bool, tags.null, tags.atom, tags.escape], color: '#edbc87' },
    { tag: [tags.propertyName, tags.attributeName, tags.function(tags.variableName)], color: '#b5c9dd' },
    { tag: [tags.tagName, tags.typeName, tags.className], color: '#a8c6ad' },
    { tag: [tags.comment, tags.meta], color: '#b5ac9a', fontStyle: 'italic' },
    { tag: tags.invalid, color: '#ffa9a2' },
]);

const paperHighlightStyle=HighlightStyle.define([
    {tag:[tags.keyword,tags.modifier,tags.operatorKeyword],color:'#963f16'},
    {tag:[tags.string,tags.regexp],color:'#3c642e'},
    {tag:[tags.number,tags.bool,tags.null,tags.atom,tags.escape],color:'#81551e'},
    {tag:[tags.propertyName,tags.attributeName,tags.function(tags.variableName)],color:'#285878'},
    {tag:[tags.tagName,tags.typeName,tags.className],color:'#37614a'},
    {tag:[tags.comment,tags.meta],color:'#676154',fontStyle:'italic'},
    {tag:tags.invalid,color:'#a62924'},
]);
function themeExtension(dark) {
    return dark ? [darkTheme, syntaxHighlighting(darkHighlightStyle)] : syntaxHighlighting(paperHighlightStyle);
}

const bladeDirectives = new MatchDecorator({
    regexp: /(?<![\w@])@(?:end)?(?:unless|isset|foreach|forelse|for|while|if|elseif|else|empty|switch|case|default|break|continue|php|include|extends|section|yield|push|stack|class|style|json|verbatim)\b|\{\{|\}\}|\{!!|!!\}/g,
    decoration: Decoration.mark({ class: 'blade-directive' }),
});

const bladeHighlight = ViewPlugin.fromClass(class {
    constructor(view) {
        this.decorations = bladeDirectives.createDeco(view);
    }

    update(update) {
        this.decorations = bladeDirectives.updateDeco(update, this.decorations);
    }
}, { decorations: plugin => plugin.decorations });

const lintJSON = jsonParseLinter();

function jsonErrorOffset(source) {
    const cursor = jsonLanguage.parser.parse(source).cursor();
    while (cursor.next()) {
        if (cursor.type.isError) return cursor.from;
    }
    return 0;
}

export function sampleErrorPosition(source) {
    const offset = jsonErrorOffset(source);
    const line = Text.of(source.split('\n')).lineAt(offset);
    return { line: line.number, column: offset - line.from };
}

function sampleDiagnostics(view) {
    const source = view.state.doc.toString();
    try {
        const data = JSON.parse(source);
        if (data !== null && typeof data === 'object') return [];
        return [{ from: 0, to: 0, severity: 'error', message: 'Expected an object or array.' }];
    } catch {
        const [error] = lintJSON(view);
        if (error.message.includes('Unexpected end of JSON')) {
            error.from = error.to = source.length;
        } else if (error.from === 0) {
            error.from = error.to = jsonErrorOffset(source);
        }
        return [error];
    }
}

const editorLanguages = {
    blade: () => [php(), bladeHighlight],
    data: () => [json(), linter(sampleDiagnostics)],
    transform: javascript,
    settings: yaml,
};

const changedLine = new class extends GutterMarker {
    elementClass = 'draft-line-changed';
};

function draftGutter(original) {
    const config = { scanLimit: 500 };
    const changes = StateField.define({
        create: state => Chunk.build(original, state.doc, config),
        update: (chunks, tr) => tr.docChanged ? Chunk.updateB(chunks, original, tr.newDoc, tr.changes, config) : chunks,
    });
    return [changes, gutter({
        class: 'cm-draft-gutter',
        lineMarker(view, line) {
            const { doc } = view.state;
            const mark = view.state.field(changes).some(chunk => {
                if (chunk.fromB === chunk.toB) {
                    return doc.lineAt(Math.min(chunk.fromB, doc.length)).from === line.from;
                }
                return chunk.fromB <= line.from && line.from < chunk.toB;
            });
            return mark ? changedLine : null;
        },
        lineMarkerChange: update => update.docChanged,
    })];
}

export const CodeEditor = forwardRef(function CodeEditor({
    file, text, original, dark, compared, issue, jump, snapshots, onEdit, completion,
}, ref) {
    const host = useRef(null);
    const current = useRef(null);
    const onChange = useRef(onEdit);
    onChange.current = onEdit;
    const contextData = useRef(completion);
    contextData.current = completion;

    useLayoutEffect(() => {
        const theme = new Compartment();
        const diff = new Compartment();
        const previous = snapshots.get(file.id);
        const reuse = previous?.text === text;
        const view = new EditorView({
            state: EditorState.create({
                doc: text,
                selection: reuse ? previous.selection : undefined,
                extensions: [
                    lineNumbers(),
                    lintGutter(),
                    editorLanguages[file.language](),
                    highlightActiveLine(),
                    highlightActiveLineGutter(),
                    history(),
                    autocompletion({ override: file.language === 'data' ? undefined : [context => {
                        const line = context.state.doc.lineAt(context.pos);
                        const before = line.text.slice(0, context.pos - line.from);
                        const classContext=file.language==='blade'?classAttributeContext(context.state.doc.sliceString(Math.max(0,context.pos-4096),context.pos),line.text.slice(context.pos-line.from)):null;
                        if(classContext){
                            if(!context.explicit&&!classContext.token)return null;
                            const options=suggestions(file.language,before,contextData.current,classContext);
                            return options.length?{from:context.pos-classContext.fromOffset,to:context.pos+classContext.toOffset,options}:null;
                        }
                        const token = context.matchBefore(file.language === 'blade' && /\$data\[/.test(before)
                            ? /\$data(?:\[['"][\w-]*['"]?\]?)*$/ : /[@$\w.-]*/);
                        if (!context.explicit && (!token || token.from === token.to)) return null;
                        const options = suggestions(file.language, before, contextData.current);
                        return { from: token?.from ?? context.pos, options };
                    }] }),
                    indentOnInput(),
                    theme.of([]),
                    diff.of([]),
                    keymap.of([...completionKeymap, ...searchKeymap, ...defaultKeymap, ...historyKeymap]),
                    EditorView.contentAttributes.of({ 'aria-label': file.name, spellcheck: 'false' }),
                    EditorView.updateListener.of(update => {
                        if (update.docChanged && !current.current.syncing) onChange.current(update.state.doc.toString());
                    }),
                ],
            }),
            parent: host.current,
        });
        current.current = { view, theme, diff, syncing: false };
        if (reuse) {
            view.scrollDOM.scrollTop = previous.top;
            view.scrollDOM.scrollLeft = previous.left;
        }
        return () => {
            snapshots.set(file.id, {
                text: view.state.doc.toString(), selection: view.state.selection,
                top: view.scrollDOM.scrollTop, left: view.scrollDOM.scrollLeft,
            });
            view.destroy();
            current.current = null;
        };
    }, [file.id]);

    useLayoutEffect(() => {
        const editor = current.current;
        const { view } = editor;
        if (view.state.doc.toString() === text) return;
        editor.syncing = true;
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
        editor.syncing = false;
    }, [text]);

    useLayoutEffect(() => {
        const { view, diff } = current.current;
        const baseline = Text.of(original.split('\n'));
        const extension = compared
            ? unifiedMergeView({ original: baseline, mergeControls: false, collapseUnchanged: { margin: 3 } })
            : draftGutter(baseline);
        view.dispatch({ effects: diff.reconfigure(extension) });
    }, [original, compared]);

    useEffect(() => {
        const { view, theme } = current.current;
        view.dispatch({ effects: theme.reconfigure(themeExtension(dark)) });
    }, [dark]);

    useEffect(() => {
        if (file.language !== 'blade') return;
        const { view } = current.current;
        const diagnostics = [];
        if (issue?.line && issue.line <= view.state.doc.lines) {
            const line = view.state.doc.line(issue.line);
            diagnostics.push({ from: line.from, to: line.to, severity: 'error', message: issue.message });
        }
        view.dispatch(setDiagnostics(view.state, diagnostics));
    }, [file.language, issue]);

    useEffect(() => {
        if (jump?.file !== file.id || !jump.line) return;
        const { view } = current.current;
        const line = view.state.doc.line(Math.min(jump.line, view.state.doc.lines));
        const anchor = Math.min(line.from + (jump.column ?? 0), line.to);
        view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) });
        view.focus();
    }, [file.id, jump]);

    useImperativeHandle(ref, () => ({
        reset(baseline) {
            const { view } = current.current;
            view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: baseline } });
            view.focus();
        },
        format() {
            const { view } = current.current;
            const source = view.state.doc.toString();
            const formatted = formatStructured(file.language, source);
            if (formatted !== null) {
                if (formatted !== source) view.dispatch({changes:{from:0,to:source.length,insert:formatted}});
            } else {
                const selection = view.state.selection;
                view.dispatch({selection:{anchor:0,head:view.state.doc.length}});
                indentSelection(view);
                const clamp = position => Math.min(position, view.state.doc.length);
                view.dispatch({selection:{anchor:clamp(selection.main.anchor),head:clamp(selection.main.head)}});
            }
            view.focus();
        },
        insert(text) {
            const { view } = current.current;
            view.dispatch(view.state.replaceSelection(text));
            view.focus();
        },
        selectText() {
            const { view } = current.current;
            view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
            view.focus();
        },
    }), []);

    return <div className="code-editor" ref={host} />;
});
