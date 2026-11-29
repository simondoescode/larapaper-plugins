<?php

declare(strict_types=1);

require_once __DIR__ . '/draft.php';
require_once __DIR__ . '/starters.php';

function previewPlugins(string $directory): array
{
    $plugins = [];
    foreach (glob($directory . '/*/fixtures/*.json') as $fixture) {
        $pluginDirectory = dirname($fixture, 2);
        $template = $pluginDirectory . '/full.blade.php';
        if (!is_file($template)) {
            continue;
        }
        $pluginKey = basename($pluginDirectory);
        $stateKey = basename($fixture, '.json');
        $plugins[$pluginKey] ??= [
            'template' => $template,
            'label' => ucwords(str_replace('-', ' ', $pluginKey)),
            'states' => [],
        ];
        $plugins[$pluginKey]['states'][$stateKey] = [
            'fixture' => $fixture,
            'label' => ucwords(str_replace('-', ' ', $stateKey)),
        ];
    }
    return $plugins;
}

function canManagePreviewPlugins(string $directory): bool
{
    return realpath($directory) === $directory && is_dir($directory) && is_writable($directory);
}

function removePluginDirectory(string $directory): bool
{
    try {
        $entries = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::CHILD_FIRST,
        );
        foreach ($entries as $entry) {
            $path = $entry->getPathname();
            $removed = $entry->isDir() && !$entry->isLink() ? @rmdir($path) : @unlink($path);
            if (!$removed) {
                return false;
            }
        }
        return @rmdir($directory);
    } catch (UnexpectedValueException) {
        return false;
    }
}

/** Keep new files editable by the checkout owner when the container runs as root. */
function setPluginOwnership(string $path, int $owner, int $group): bool
{
    return (fileowner($path) === $owner || @chown($path, $owner))
        && (filegroup($path) === $group || @chgrp($path, $group));
}

function createPreviewPlugin(string $stage, string $target, int $owner, int $group, string $starter = 'blank'): bool
{
    if (!@mkdir($stage . '/fixtures')) {
        return false;
    }
    $files = previewStarterFiles($starter);
    foreach ($files as $filename => $content) {
        $path = $stage . '/' . $filename;
        if (@file_put_contents($path, $content) !== strlen($content) || !setPluginOwnership($path, $owner, $group)) {
            return false;
        }
    }
    return setPluginOwnership($stage . '/fixtures', $owner, $group)
        && @chmod($stage, 0755)
        && @rename($stage, $target);
}

function copyPreviewPlugin(string $source, string $destination, int $owner, int $group): bool
{
    try {
        foreach (new FilesystemIterator($source, FilesystemIterator::SKIP_DOTS) as $entry) {
            $from = $entry->getPathname();
            $to = $destination . '/' . $entry->getFilename();
            if ($entry->isLink()) {
                return false;
            }
            $copied = $entry->isDir()
                ? @mkdir($to) && copyPreviewPlugin($from, $to, $owner, $group)
                : $entry->isFile() && @copy($from, $to);
            if (!$copied || !setPluginOwnership($to, $owner, $group)) {
                return false;
            }
        }
        return true;
    } catch (UnexpectedValueException) {
        return false;
    }
}

function previewPluginState(array $plugin, mixed $state): string
{
    $states = $plugin['states'];
    return is_string($state) && isset($states[$state]) ? $state : (string) array_key_first($states);
}

function createPreviewState(string $pluginDirectory, array $states, string $slug, mixed $fromState, mixed $provided = null): void
{
    $fixtures = $pluginDirectory . '/fixtures';
    if (!canManagePreviewPlugins($fixtures)) {
        draftError('The fixture directory is read-only or unavailable.', 403);
    }

    $content = "{}\n";
    if ($provided !== null) {
        if (!is_string($provided) || strlen($provided) > 900000 || !is_array(json_decode($provided, true))) {
            draftError('Provide valid sample JSON (object or array, under 900 KB).', 422);
        }
        $content = $provided;
    } elseif ($fromState !== null) {
        if (!is_string($fromState) || !isset($states[$fromState])) {
            draftError('The state you want to copy is no longer available.', 404);
        }
        $source = $states[$fromState]['fixture'];
        $content = realpath($source) === $source ? @file_get_contents($source) : false;
        if ($content === false || !is_array(json_decode($content, true))) {
            draftError('The state you want to copy needs valid Sample JSON.', 422);
        }
    }

    $target = $fixtures . '/' . $slug . '.json';
    $file = @fopen($target, 'xb');
    if ($file === false) {
        if (file_exists($target) || is_link($target)) {
            draftError('A state already uses this name.', 409);
        }
        draftError('Could not create the state fixture.', 500);
    }

    $written = false;
    try {
        $written = @fwrite($file, $content) === strlen($content) && fflush($file);
        if ($written && fileowner($target) === 0) {
            $owner = fileowner($fixtures);
            $group = filegroup($fixtures);
            $written = $owner !== false && $group !== false && setPluginOwnership($target, $owner, $group);
        }
    } finally {
        fclose($file);
        if (!$written) @unlink($target);
    }
    if (!$written) {
        draftError('Could not write the state fixture.', 500);
    }
}

function updatePreviewPlugins(string $directory, array $plugins): never
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        draftError('Send a POST request to manage plugins.', 405);
    }
    requireLocalEditorRequest();
    $body = file_get_contents('php://input', false, null, 0, 1024 * 1024 + 1);
    $request = $body !== false && strlen($body) <= 1024 * 1024 ? json_decode($body, true) : null;
    $action = $request['action'] ?? null;
    $key = $request['plugin'] ?? null;
    $slug = $request['slug'] ?? null;
    if (!in_array($action, ['create', 'duplicate', 'rename', 'delete', 'create-state', 'rename-state', 'delete-state', 'export'], true)) {
        draftError('Choose a plugin or state operation.', 400);
    }

    if ($action !== 'export' && !canManagePreviewPlugins($directory)) {
        draftError('The plugins directory is read-only or unavailable.', 403);
    }
    if (!in_array($action, ['delete', 'delete-state', 'export'], true)) {
        if (!is_string($slug) || strlen($slug) > 64 || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', $slug)) {
            draftError('Enter a name of up to 64 letters, numbers or hyphens.', 422);
        }
    }
    if (in_array($action, ['create', 'duplicate', 'rename'], true)) {
        $target = $directory . '/' . $slug;
        if (is_dir($target) || file_exists($target) || is_link($target)) {
            draftError('A folder or file already uses this name.', 409);
        }
    }

    if ($action !== 'create') {
        if (!is_string($key) || !isset($plugins[$key])) {
            draftError('This plugin is no longer in the checkout.', 404);
        }
        $source = $directory . '/' . $key;
        if (!is_dir($source) || realpath($source) !== $source) {
            draftError('This plugin folder cannot be managed from the editor.', 403);
        }
    }

    if ($action === 'export') {
        require_once __DIR__ . '/plugin-archive.php';
        exportPreviewPlugin($source, $plugins[$key], previewPluginState($plugins[$key], $request['state'] ?? null));
    }

    $starter = $request['starter'] ?? 'blank';
    if ($action === 'create' && (!is_string($starter) || !in_array($starter, ['blank','calendar','weather','photo','dashboard','chart','api'], true))) {
        draftError('Choose a valid starter template.', 422);
    }
    $result = [];
    if (in_array($action, ['rename-state','delete-state'], true)) {
        $states = $plugins[$key]['states'];
        $state = $request['state'] ?? null;
        if (!is_string($state) || !isset($states[$state])) draftError('This state no longer exists.', 404);
        $fixture = $states[$state]['fixture'];
        $fixtures = $source . '/fixtures';
        if (!canManagePreviewPlugins($fixtures) || realpath($fixture) !== $fixture || !is_file($fixture)) draftError('This fixture cannot be managed.', 403);
        if ($action === 'delete-state') {
            if (count($states) <= 1) draftError('Keep at least one sample state.', 422);
            if (!@unlink($fixture)) draftError('Could not delete this state.', 500);
            unset($states[$state]);
            $result['sample'] = $key . '/' . array_key_first($states);
        } else {
            $target = $fixtures . '/' . $slug . '.json';
            if (file_exists($target) || is_link($target)) draftError('A state already uses this name.', 409);
            if (!@rename($fixture, $target)) draftError('Could not rename this state.', 500);
            $result['sample'] = $key . '/' . $slug;
        }
    } elseif ($action === 'create-state') {
        createPreviewState($source, $plugins[$key]['states'], $slug, $request['fromState'] ?? null, $request['content'] ?? null);
        $result['sample'] = $key . '/' . $slug;
    } elseif ($action === 'rename') {
        if (!@rename($source, $target)) {
            draftError('Could not rename the plugin folder.', 500);
        }
        $result['sample'] = $slug . '/' . previewPluginState($plugins[$key], $request['state'] ?? null);
    } else {
        $stage = $directory . '/.larapaper-' . bin2hex(random_bytes(12));
        if (!@mkdir($stage, 0700)) {
            draftError('Could not prepare the plugins directory for this change.', 500);
        }
        $owner = fileowner($stage) === 0 ? fileowner($directory) : fileowner($stage);
        $group = fileowner($stage) === 0 ? filegroup($directory) : filegroup($stage);
        if ($owner === false || $group === false || !setPluginOwnership($stage, $owner, $group)) {
            @rmdir($stage);
            draftError('Could not set permissions for the plugin folder.', 500);
        }

        if ($action === 'create') {
            if (!createPreviewPlugin($stage, $target, $owner, $group, $starter)) {
                removePluginDirectory($stage);
                draftError('Could not create the starter files in the plugins directory.', 500);
            }
            $result['sample'] = $slug . '/sample';
        } elseif ($action === 'duplicate') {
            if (!copyPreviewPlugin($source, $stage, $owner, $group) || !@chmod($stage, 0755)) {
                removePluginDirectory($stage);
                draftError('Could not copy the plugin folder. Check that its files are readable and do not use symbolic links.', 500);
            }
            if (file_exists($target) || is_link($target) || !@rename($stage, $target)) {
                removePluginDirectory($stage);
                if (file_exists($target) || is_link($target)) {
                    draftError('A folder or file already uses this name.', 409);
                }
                draftError('Could not save the duplicate plugin folder.', 500);
            }
            $result['sample'] = $slug . '/' . previewPluginState($plugins[$key], $request['state'] ?? null);
        } else {
            if (!@rename($source, $stage . '/plugin')) {
                @rmdir($stage);
                draftError('Could not remove the plugin folder.', 500);
            }
            if (!removePluginDirectory($stage)) {
                $result['warning'] = 'Some removed files remain in plugins/' . basename($stage) . '/.';
            }
            unset($plugins[$key]);
            $next = array_key_first($plugins);
            $result['sample'] = $next === null ? null : $next . '/' . array_key_first($plugins[$next]['states']);
        }
    }

    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($result, JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
