import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { json, jsonParseLinter } from '@codemirror/lang-json';
import { php } from '@codemirror/lang-php';
import { defaultHighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { lintGutter, linter } from '@codemirror/lint';
import { searchKeymap } from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import {
    Decoration, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap,
    lineNumbers, MatchDecorator, ViewPlugin,
} from '@codemirror/view';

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
    let activeTab = 'blade';

    function mount(panel) {
        const textarea = panel.querySelector('textarea[data-editor]');
        if (!textarea || views.has(textarea)) return;

        const extensions = [
            lineNumbers(),
            highlightActiveLine(),
            highlightActiveLineGutter(),
            history(),
            indentOnInput(),
            syntaxHighlighting(defaultHighlightStyle),
            keymap.of([...searchKeymap, ...defaultKeymap, ...historyKeymap]),
            EditorView.contentAttributes.of({
                'aria-label': textarea.getAttribute('aria-label'),
                spellcheck: 'false',
            }),
            EditorView.updateListener.of(update => {
                if (!update.docChanged) return;
                textarea.value = update.state.doc.toString();
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
            }),
        ];
        if (textarea.dataset.editor === 'blade') {
            extensions.push(php(), bladeHighlight);
        } else {
            extensions.push(json(), linter(jsonParseLinter()), lintGutter());
        }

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
        if (reuse) {
            view.scrollDOM.scrollTop = previous.top;
            view.scrollDOM.scrollLeft = previous.left;
        }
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
        reset(textarea) {
            const view = views.get(textarea);
            if (!view) return false;
            view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: textarea.defaultValue } });
            view.focus();
            return true;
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
