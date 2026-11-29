<?php

declare(strict_types=1);

function workspaceFile(string $root, string $id, string $name, string $path, ?string $language, array $savePaths): array
{
    $source = @file_get_contents($path);
    $revision = $source === false ? null : hash('sha256', $source);
    return [
        'id' => $id,
        'name' => $name,
        'text' => $source === false ? null : $source,
        'language' => $language,
        'revision' => $revision,
        'writable' => $language !== null && $revision !== null
            && isset($savePaths[$name]) && canSavePreviewFile($root, $path),
    ];
}

function previewWorkspace(
    string $root,
    array $plugins,
    bool $canManage,
    array $layouts,
    string $size,
    array $templates,
    string $pluginKey,
    string $stateKey,
    string $sample,
    array $savePaths,
): array {
    $catalog = [];
    foreach ($plugins as $key => $plugin) {
        $states = [];
        foreach ($plugin['states'] as $state => $info) {
            $states[] = ['sample' => $key . '/' . $state, 'label' => $info['label']];
        }
        $catalog[] = ['key' => (string) $key, 'label' => $plugin['label'], 'states' => $states];
    }
    $workspace = ['plugins' => $catalog, 'canManage' => $canManage, 'view' => null];
    if ($templates === []) {
        return $workspace;
    }

    $blade = $templates[$size];
    $directory = dirname($blade);
    $fixture = $plugins[$pluginKey]['states'][$stateKey]['fixture'];
    $prefix = $pluginKey . '/';
    $bladeFile = workspaceFile($root, $prefix . basename($blade), basename($blade), $blade, 'blade', $savePaths);
    $dataFile = workspaceFile($root, $prefix . 'fixtures/' . basename($fixture), basename($fixture), $fixture, 'data', $savePaths);
    $sections = [
        ['key' => 'blade', 'label' => 'Blade', 'files' => [$bladeFile]],
        ['key' => 'data', 'label' => 'Sample JSON', 'files' => [$dataFile]],
        ['key' => 'transform', 'label' => 'Transform', 'files' => []],
        ['key' => 'settings', 'label' => 'Settings', 'files' => [], 'note' => 'The preview renders the Sample JSON payload.'],
    ];

    foreach (['js', 'php', 'py', 'rb'] as $extension) {
        $name = 'transform.' . $extension;
        $path = $directory . '/' . $name;
        if (is_file($path)) {
            $sections[2]['files'][] = workspaceFile($root, $prefix . $name, $name, $path, $extension === 'js' ? 'transform' : null, $savePaths);
        }
    }
    if ($sections[2]['files'] === []) {
        $sections[2]['note'] = 'This plugin has no transform.';
    }

    $settings = $directory . '/settings.yml';
    if (is_file($settings)) {
        $sections[3]['files'][] = workspaceFile($root, $prefix . 'settings.yml', 'settings.yml', $settings, 'settings', $savePaths);
    } elseif ($sections[2]['files'] === []) {
        $sections[3]['files'][] = [
            'id' => $prefix . 'sample-settings',
            'name' => 'Sample settings.yml',
            'text' => "strategy: static\n",
            'language' => 'settings',
            'revision' => null,
            'writable' => false,
        ];
        $sections[3]['note'] = 'In LaraPaper, choose Blade and Static, then paste the sample JSON into Data Payload.';
    } else {
        $sections[3]['note'] = 'Add settings.yml to record the plugin’s data strategy.';
    }

    $sharedPath = $directory . '/shared.blade.php';
    $shared = workspaceFile($root, $prefix . 'shared.blade.php', 'shared.blade.php', $sharedPath, 'blade', $savePaths);
    if (!file_exists($sharedPath) && !is_link($sharedPath)) {
        $shared['text'] = '';
        $shared['revision'] = hash('sha256', 'larapaper:missing-shared');
        $shared['writable'] = canCreateSharedPreviewFile($root, $sharedPath);
    }
    $sections[] = ['key' => 'shared', 'label' => 'Shared', 'files' => [$shared], 'note' => 'Shared Blade is prepended to every layout, just as in LaraPaper. Use it for styles, variables and reusable markup. Save to create the file.'];
    $views = [];
    $revisions = [];
    foreach ($templates as $key => $path) {
        $revisions[$path] ??= @hash_file('sha256', $path) ?: null;
        $views[] = $layouts[$key] + [
            'key' => $key,
            'template' => $prefix . basename($path),
            'revision' => $revisions[$path],
        ];
    }
    $workspace['view'] = [
        'sample' => $sample,
        'sampleLabel' => $plugins[$pluginKey]['label'] . ' · ' . $plugins[$pluginKey]['states'][$stateKey]['label'],
        'plugin' => $pluginKey,
        'canAddState' => $canManage && canManagePreviewPlugins(dirname($fixture)),
        'size' => $size,
        'sections' => $sections,
        'layouts' => $views,
    ];
    return $workspace;
}
