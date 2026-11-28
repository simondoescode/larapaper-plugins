(() => {
    const toggle = document.querySelector('#toggle-plugins');
    const sidebar = document.querySelector('#plugin-sidebar');
    const list = document.querySelector('#plugin-list');
    const rowTemplate = document.querySelector('#plugin-row');
    const scrim = document.querySelector('#plugin-scrim');
    const workspace = document.querySelector('[data-plugin-workspace]');
    const docked = window.matchMedia('(min-width: 1100px)');
    const storageKey = 'larapaper-plugins-sidebar';
    const dialog = document.querySelector('#plugin-manager');
    const form = dialog.querySelector('#plugin-operation');
    const title = dialog.querySelector('#plugin-dialog-title');
    const description = dialog.querySelector('#plugin-description');
    const nameField = dialog.querySelector('#plugin-name-field');
    const name = dialog.querySelector('#plugin-name');
    const folder = dialog.querySelector('#plugin-folder');
    const feedback = dialog.querySelector('#plugin-feedback');
    const cancel = dialog.querySelector('#plugin-cancel');
    const submit = dialog.querySelector('#plugin-submit');
    const notice = document.querySelector('#plugin-notice');
    const picker = document.querySelector('#plugin');
    const preview = window.pluginPreview;
    let action;
    let selected;
    let dialogOpener;
    let pending = false;

    function focusSidebar() {
        (list.querySelector('[aria-current]') ?? sidebar.querySelector('[data-new-plugin]')).focus();
    }

    function closeRowActions({ restoreFocus = false } = {}) {
        const open = list.querySelector('.plugin-row-more[aria-expanded="true"]');
        if (!open) return;
        open.setAttribute('aria-expanded', 'false');
        open.closest('.plugin-row').querySelector('.plugin-row-actions').hidden = true;
        if (restoreFocus) open.focus();
    }

    function setSidebar(open, focus = false) {
        sidebar.hidden = !open;
        const overlayOpen = open && !docked.matches;
        scrim.hidden = !overlayOpen;
        workspace.inert = overlayOpen;
        toggle.setAttribute('aria-expanded', String(open));
        if (!open) closeRowActions();
        if (docked.matches) {
            try {
                localStorage.setItem(storageKey, String(open));
            } catch {}
        }
        if (focus) {
            if (open) focusSidebar();
            else toggle.focus();
        }
    }

    function updateRows() {
        for (const row of list.children) {
            const open = row.querySelector('.plugin-open');
            if (row.dataset.key === picker.value) open.setAttribute('aria-current', 'true');
            else open.removeAttribute('aria-current');
            row.querySelector('.plugin-unsaved').hidden = !preview.hasDrafts(row.dataset.key);
        }
    }

    function updateCatalog() {
        const options = Array.from(picker?.options ?? []);
        if (options.length !== list.children.length || options.some((option, index) =>
            option.value !== list.children[index].dataset.key
            || option.textContent.trim() !== list.children[index].querySelector('.plugin-row-name').textContent)) {
            const hadFocus = list.contains(document.activeElement);
            list.replaceChildren(...options.map(option => {
                const row = rowTemplate.content.firstElementChild.cloneNode(true);
                const label = option.textContent.trim();
                row.dataset.key = option.value;
                row.querySelector('.plugin-row-name').textContent = label;
                row.querySelector('.plugin-row-more').setAttribute('aria-label', 'Actions for ' + label);
                return row;
            }));
            updateRows();
            if (hadFocus) focusSidebar();
            return;
        }
        updateRows();
    }

    function folderName() {
        return name.value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }

    function updateFolder() {
        const slug = folderName();
        folder.textContent = slug ? 'plugins/' + slug + '/' : '';
        submit.disabled = !slug || slug.length > 64 || (action === 'rename' && slug === selected.key);
    }

    function showFeedback(message = '') {
        feedback.textContent = message;
        feedback.hidden = !message;
    }

    function openDialog(mode, plugin, opener) {
        action = mode;
        selected = plugin;
        dialogOpener = opener;
        const needsName = mode !== 'delete';
        submit.hidden = false;
        nameField.hidden = !needsName;
        name.disabled = !needsName;
        submit.disabled = false;
        submit.classList.toggle('plugin-danger', mode === 'delete');
        showFeedback();

        if (mode === 'create') {
            title.textContent = 'New plugin';
            description.textContent = 'Start with a Blade template, sample JSON, a JavaScript transform and YAML settings.';
            submit.textContent = 'Create plugin';
            name.value = '';
        } else if (mode === 'rename') {
            title.textContent = 'Rename ' + selected.label;
            description.textContent = 'Renaming moves the plugin’s folder and keeps its files and drafts.';
            submit.textContent = 'Rename plugin';
            name.value = selected.label;
        } else {
            title.textContent = 'Delete ' + selected.label + '?';
            description.textContent = 'This removes plugins/' + selected.key + '/ and all its files from the local checkout.'
                + (preview?.hasDrafts(selected.key) ? ' Unsaved drafts for this plugin will also be discarded.' : '');
            submit.textContent = 'Delete plugin';
        }

        dialog.showModal();
        if (needsName) {
            updateFolder();
            name.focus();
            if (mode === 'rename') name.select();
        } else {
            cancel.focus();
        }
    }

    let initiallyOpen = false;
    try {
        initiallyOpen = docked.matches && localStorage.getItem(storageKey) === 'true';
    } catch {}
    updateCatalog();
    setSidebar(initiallyOpen);
    toggle.hidden = false;
    toggle.addEventListener('click', () => setSidebar(sidebar.hidden, true));
    scrim.addEventListener('click', () => setSidebar(false, true));
    docked.addEventListener('change', () => setSidebar(!sidebar.hidden));
    picker?.addEventListener('change', updateRows);
    document.addEventListener('plugin-list-change', updateCatalog);
    document.addEventListener('plugin-drafts-change', updateRows);

    list.addEventListener('click', event => {
        const row = event.target.closest('.plugin-row');
        if (!row) return;
        const more = row.querySelector('.plugin-row-more');
        const key = row.dataset.key;
        const mode = event.target.closest('[data-plugin-mode]')?.dataset.pluginMode;
        if (mode) {
            closeRowActions();
            openDialog(mode, { key, label: row.querySelector('.plugin-row-name').textContent }, more);
        } else if (event.target.closest('.plugin-open')) {
            closeRowActions();
            if (picker.value !== key) {
                picker.value = key;
                picker.dispatchEvent(new Event('change', { bubbles: true }));
            }
            if (!docked.matches) setSidebar(false, true);
        } else if (event.target.closest('.plugin-row-more')) {
            const wasOpen = more.getAttribute('aria-expanded') === 'true';
            closeRowActions();
            if (!wasOpen) {
                more.setAttribute('aria-expanded', 'true');
                row.querySelector('.plugin-row-actions').hidden = false;
            }
        }
    });
    document.addEventListener('click', event => {
        if (!event.target.closest('.plugin-row')) closeRowActions();
    });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented || dialog.open || sidebar.hidden) return;
        if (list.querySelector('.plugin-row-more[aria-expanded="true"]')) {
            closeRowActions({ restoreFocus: sidebar.contains(event.target) });
        } else if (!docked.matches || sidebar.contains(event.target) || event.target === toggle) {
            setSidebar(false, true);
        }
    });
    document.querySelectorAll('[data-new-plugin]').forEach(button => {
        button.hidden = false;
        button.addEventListener('click', () => openDialog('create', null, button));
    });
    name.addEventListener('input', () => {
        updateFolder();
        showFeedback();
    });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => {
        if (pending) event.preventDefault();
    });
    dialog.addEventListener('close', () => {
        if (dialogOpener?.isConnected && !dialogOpener.closest('[hidden], [inert]')) dialogOpener.focus();
        else if (!sidebar.hidden) focusSidebar();
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!action || pending || submit.disabled) return;
        if (preview?.hasPendingSave()) {
            showFeedback('Wait for the current file save to finish, then try again.');
            return;
        }

        pending = true;
        submit.disabled = true;
        cancel.disabled = true;
        name.readOnly = true;
        showFeedback();
        try {
            const response = await fetch('?plugins=1', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action,
                    plugin: selected?.key,
                    slug: action === 'delete' ? undefined : folderName(),
                    state: selected?.key === picker?.value
                        ? document.querySelector('#state')?.value.split('/')[1] : undefined,
                }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !Object.hasOwn(result, 'sample')) {
                throw new Error(result.error ?? 'Could not update the plugins directory.');
            }

            if (preview && result.sample) {
                await preview.update(action, selected?.key, result.sample);
                notice.textContent = result.warning ?? '';
                notice.hidden = !result.warning;
                dialog.close();
            } else {
                const url = new URL(window.location.href);
                url.search = '';
                if (result.sample) url.searchParams.set('sample', result.sample);
                if (result.warning) url.searchParams.set('plugin-notice', result.warning);
                window.location.assign(url);
            }
        } catch (error) {
            showFeedback(error.message);
        } finally {
            pending = false;
            submit.disabled = false;
            cancel.disabled = false;
            name.readOnly = false;
        }
    });

    const warning = new URLSearchParams(window.location.search).get('plugin-notice');
    if (warning) {
        notice.textContent = warning;
        notice.hidden = false;
        const url = new URL(window.location.href);
        url.searchParams.delete('plugin-notice');
        history.replaceState(null, '', url);
    }
})();
