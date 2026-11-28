(() => {
    const dialog = document.querySelector('#plugin-manager');
    const form = dialog.querySelector('#plugin-operation');
    const title = dialog.querySelector('#plugin-dialog-title');
    const description = dialog.querySelector('#plugin-description');
    const actions = dialog.querySelector('#plugin-actions');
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
    let pending = false;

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

    function showMode(mode) {
        action = mode;
        const needsName = mode === 'create' || mode === 'rename';
        actions.hidden = Boolean(mode);
        submit.hidden = !mode;
        nameField.hidden = !needsName;
        name.disabled = !needsName;
        submit.disabled = false;
        submit.classList.toggle('plugin-danger', mode === 'delete');
        cancel.textContent = mode ? 'Cancel' : 'Close';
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
        } else if (mode === 'delete') {
            title.textContent = 'Delete ' + selected.label + '?';
            description.textContent = 'This removes plugins/' + selected.key + '/ and all its files from the local checkout.'
                + (preview?.hasDrafts(selected.key) ? ' Unsaved drafts for this plugin will also be discarded.' : '');
            submit.textContent = 'Delete plugin';
        } else {
            title.textContent = 'Manage plugins';
            description.textContent = selected.label + ' · plugins/' + selected.key + '/';
        }

        if (needsName) {
            updateFolder();
            name.focus();
            if (mode === 'rename') name.select();
        } else if (mode) {
            cancel.focus();
        } else {
            actions.querySelector('button').focus();
        }
    }

    document.querySelectorAll('[data-manage-plugins]').forEach(button => {
        button.hidden = false;
        button.addEventListener('click', () => {
            selected = picker ? { key: picker.value, label: picker.selectedOptions[0].textContent.trim() } : null;
            dialog.showModal();
            showMode(selected ? null : 'create');
        });
    });
    actions.addEventListener('click', event => {
        const button = event.target.closest('[data-plugin-mode]');
        if (button) showMode(button.dataset.pluginMode);
    });
    name.addEventListener('input', () => {
        updateFolder();
        showFeedback();
    });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => {
        if (pending) event.preventDefault();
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
                    state: document.querySelector('#state')?.value.split('/')[1],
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
