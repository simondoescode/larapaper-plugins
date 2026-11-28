import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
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
    '&': { color: '#e6eee8', backgroundColor: '#19211e' },
    '&.cm-focused': { outline: '1px solid #6d897a' },
    '.cm-content': { caretColor: '#e6eee8' },
    '.cm-cursor': { borderLeftColor: '#e6eee8' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: '#28342e' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: '#395e4b',
    },
    '.cm-panels, .cm-tooltip': { backgroundColor: '#26312c', borderColor: '#435047' },
    '.cm-searchMatch': { backgroundColor: '#4d482d' },
    '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: '#635521' },
}, { dark: true });

const darkHighlightStyle = HighlightStyle.define([
    { tag: [tags.keyword, tags.modifier, tags.operatorKeyword], color: '#d1b7ef' },
    { tag: [tags.string, tags.regexp], color: '#b5d69b' },
    { tag: [tags.number, tags.bool, tags.null, tags.atom, tags.escape], color: '#edbc87' },
    { tag: [tags.propertyName, tags.attributeName, tags.function(tags.variableName)], color: '#a4d5e7' },
    { tag: [tags.tagName, tags.typeName, tags.className], color: '#9bd2bd' },
    { tag: [tags.comment, tags.meta], color: '#a5b7ac', fontStyle: 'italic' },
    { tag: tags.invalid, color: '#ffa9a2' },
]);

function themeExtension(dark) {
    return dark ? [darkTheme, syntaxHighlighting(darkHighlightStyle)] : syntaxHighlighting(defaultHighlightStyle);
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
            const cursor = jsonLanguage.parser.parse(source).cursor();
            while (cursor.next()) {
                if (!cursor.type.isError) continue;
                error.from = error.to = cursor.from;
                break;
            }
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

function enableDivider(divider, workspace) {
    function resize(share) {
        const clamped = Math.min(65, Math.max(30, Math.round(share)));
        divider.setAttribute('aria-valuenow', clamped);
        workspace.style.setProperty('--editor-share', clamped + 'fr');
        workspace.style.setProperty('--preview-share', 100 - clamped + 'fr');
    }

    function drag(event) {
        const bounds = workspace.getBoundingClientRect();
        resize((event.clientX - bounds.left - divider.offsetWidth / 2) * 100 / (bounds.width - divider.offsetWidth));
    }

    divider.hidden = false;
    divider.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        divider.focus();
        divider.setPointerCapture(event.pointerId);
    });
    divider.addEventListener('pointermove', event => {
        if (divider.hasPointerCapture(event.pointerId)) drag(event);
    });
    divider.addEventListener('keydown', event => {
        const current = Number(divider.getAttribute('aria-valuenow'));
        const positions = { ArrowLeft: current - 5, ArrowRight: current + 5, Home: 30, End: 65 };
        if (!(event.key in positions)) return;
        event.preventDefault();
        resize(positions[event.key]);
    });
}

window.createPreviewEditor = (setup, divider) => {
    const snapshots = new Map();
    const views = new Map();
    const comparing = new Set();
    const diffMode = new Compartment();
    const themeMode = new Compartment();
    let activeTab = 'blade';
    let darkMode = document.documentElement.dataset.theme === 'dark';

    function diffExtension(textarea) {
        const original = Text.of(textarea.defaultValue.split('\n'));
        return comparing.has(textarea.dataset.file)
            ? unifiedMergeView({ original, mergeControls: false, collapseUnchanged: { margin: 3 } })
            : draftGutter(original);
    }

    function syncDiffButton(textarea, button) {
        const open = comparing.has(textarea.dataset.file);
        button.hidden = !open && textarea.value === textarea.defaultValue;
        button.setAttribute('aria-pressed', String(open));
    }

    function setDiff(textarea, open) {
        if (open) comparing.add(textarea.dataset.file);
        else comparing.delete(textarea.dataset.file);
        views.get(textarea).dispatch({ effects: diffMode.reconfigure(diffExtension(textarea)) });
        syncDiffButton(textarea, textarea.closest('.editor-panel').querySelector('[data-diff]'));
    }

    function mount(panel) {
        const textarea = panel.querySelector('textarea[data-editor]');
        if (!textarea) return;
        if (views.has(textarea)) return views.get(textarea);

        const diffButton = panel.querySelector('[data-diff]');
        const extensions = [
            lineNumbers(),
            lintGutter(),
            diffMode.of(diffExtension(textarea)),
            editorLanguages[textarea.dataset.editor](),
            highlightActiveLine(),
            highlightActiveLineGutter(),
            history(),
            indentOnInput(),
            themeMode.of(themeExtension(darkMode)),
            keymap.of([...searchKeymap, ...defaultKeymap, ...historyKeymap]),
            EditorView.contentAttributes.of({
                'aria-label': textarea.getAttribute('aria-label'),
                spellcheck: 'false',
            }),
            EditorView.updateListener.of(update => {
                if (!update.docChanged) return;
                textarea.value = update.state.doc.toString();
                syncDiffButton(textarea, diffButton);
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
            }),
        ];
        const previous = snapshots.get(textarea.dataset.file);
        const reuse = previous?.text === textarea.value;
        const host = document.createElement('div');
        host.className = 'code-editor';
        textarea.after(host);
        const view = new EditorView({
            state: EditorState.create({
                doc: textarea.value,
                selection: reuse ? previous.selection : undefined,
                extensions,
            }),
            parent: host,
        });
        textarea.hidden = true;
        views.set(textarea, view);
        syncDiffButton(textarea, diffButton);
        if (reuse) {
            view.scrollDOM.scrollTop = previous.top;
            view.scrollDOM.scrollLeft = previous.left;
        }
        return view;
    }

    function select(tab, focus = false) {
        activeTab = tab.dataset.tab;
        setup.querySelectorAll('[data-tab]').forEach(button => {
            const selected = button === tab;
            button.setAttribute('aria-selected', String(selected));
            button.tabIndex = selected ? 0 : -1;
            const panel = document.getElementById(button.getAttribute('aria-controls'));
            panel.hidden = !selected;
            if (selected) mount(panel);
        });
        if (focus) tab.focus();
    }

    setup.addEventListener('click', event => {
        const tab = event.target.closest('[data-tab]');
        if (tab) select(tab);

        const button = event.target.closest('[data-diff]');
        if (!button) return;
        const textarea = button.closest('.editor-panel').querySelector('textarea[data-editor]');
        setDiff(textarea, !comparing.has(textarea.dataset.file));
    });
    setup.addEventListener('keydown', event => {
        if (!event.target.matches('[data-tab]')) return;
        const tabs = [...setup.querySelectorAll('[data-tab]')];
        const index = tabs.indexOf(event.target);
        const keys = { ArrowLeft: (index + tabs.length - 1) % tabs.length,
            ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 };
        if (!(event.key in keys)) return;
        event.preventDefault();
        select(tabs[keys[event.key]], true);
    });

    enableDivider(divider, setup.parentElement);

    return {
        setDarkMode(dark) {
            if (darkMode === dark) return;
            darkMode = dark;
            const extension = themeExtension(dark);
            for (const view of views.values()) {
                view.dispatch({ effects: themeMode.reconfigure(extension) });
            }
        },
        activate() {
            setup.classList.add('editor-enhanced');
            setup.querySelector('[role="tablist"]').hidden = false;
            select(setup.querySelector(`[data-tab="${activeTab}"]`));
        },
        detach() {
            for (const [textarea, view] of views) {
                snapshots.set(textarea.dataset.file, {
                    text: view.state.doc.toString(), selection: view.state.selection,
                    top: view.scrollDOM.scrollTop, left: view.scrollDOM.scrollLeft,
                });
                view.destroy();
            }
            views.clear();
        },
        checkSample(textarea) {
            const view = mount(textarea.closest('.editor-panel'));
            const diagnostics = sampleDiagnostics(view);
            view.dispatch(setDiagnostics(view.state, diagnostics));
            const [error] = diagnostics;
            if (!error) return null;

            const line = view.state.doc.lineAt(error.from);
            return { message: 'Sample JSON: ' + error.message, line: line.number, column: error.from - line.from };
        },
        markBladeError(textarea, error) {
            if (!textarea) return;
            const view = error?.line ? mount(textarea.closest('.editor-panel')) : views.get(textarea);
            if (!view) return;

            const diagnostics = [];
            if (error?.line && error.line <= view.state.doc.lines) {
                const line = view.state.doc.line(error.line);
                diagnostics.push({ from: line.from, to: line.to, severity: 'error', message: error.message });
            }
            view.dispatch(setDiagnostics(view.state, diagnostics));
        },
        jumpTo(textarea, { line, column = 0 }) {
            select(setup.querySelector(`[data-tab="${textarea.dataset.editor}"]`));
            if (comparing.has(textarea.dataset.file)) setDiff(textarea, false);
            const view = views.get(textarea);
            const target = view.state.doc.line(Math.min(line, view.state.doc.lines));
            const anchor = Math.min(target.from + column, target.to);
            view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) });
            view.focus();
        },
        reset(textarea) {
            const view = views.get(textarea);
            if (!view) return false;
            if (comparing.has(textarea.dataset.file)) setDiff(textarea, false);
            view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: textarea.defaultValue } });
            view.focus();
            return true;
        },
        updateBaseline(textarea) {
            if (views.has(textarea)) setDiff(textarea, false);
        },
        selectText(textarea) {
            const view = views.get(textarea);
            if (!view) return false;
            view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
            view.focus();
            return true;
        },
    };
};

window.createPreviewEditor.supportedModes = Object.keys(editorLanguages);
