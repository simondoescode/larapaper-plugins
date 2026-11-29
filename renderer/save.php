<?php

declare(strict_types=1);

require_once __DIR__ . '/draft.php';

function canSavePreviewFile(string $root, string $path): bool
{
    $plugins = $root . '/plugins';
    return str_starts_with($path, $plugins . '/')
        && realpath($path) === $path
        && is_file($path)
        && is_writable($path)
        && is_writable(dirname($path));
}

function canCreateSharedPreviewFile(string $root, string $path): bool
{
    $directory = dirname($path);
    return basename($path) === 'shared.blade.php'
        && dirname($directory) === $root . '/plugins'
        && realpath($directory) === $directory && is_writable($directory)
        && !file_exists($path) && !is_link($path);
}

function savePreviewFile(string $root, array $paths): never
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        draftError('Send a POST request to save a file.', 405);
    }
    requireLocalEditorRequest();

    $limit = 1024 * 1024;
    $body = file_get_contents('php://input', false, null, 0, $limit + 1);
    if ($body === false || strlen($body) > $limit) {
        draftError('The draft is too large to save.', 413);
    }
    $request = json_decode($body, true);
    $filename = $request['file'] ?? null;
    $revision = $request['revision'] ?? null;
    $content = $request['content'] ?? null;
    if (!is_string($filename) || !is_string($content)
        || !is_string($revision) || !preg_match('/^[a-f0-9]{64}$/D', $revision)) {
        draftError('Send the file name, revision and draft text as JSON.', 400);
    }
    if (!isset($paths[$filename])) {
        draftError('This file is no longer available. Copy your draft before reloading.', 409);
    }
    $path = $paths[$filename];
    if ($filename === 'shared.blade.php' && $revision === hash('sha256', 'larapaper:missing-shared')) {
        if (!canCreateSharedPreviewFile($root, $path)) draftError('Shared markup changed on disk. Reload before saving.', 409);
        $file = @fopen($path, 'xb');
        if ($file === false) draftError('Could not create shared markup. Reload before saving.', 409);
        $written = false;
        try {
            $written = @fwrite($file, $content) === strlen($content) && fflush($file);
            if ($written && fileowner($path) === 0) {
                $owner = fileowner(dirname($path));
                $group = filegroup(dirname($path));
                $written = $owner !== false && $group !== false && setPluginOwnership($path, $owner, $group);
            }
        } finally {
            fclose($file);
            if (!$written) @unlink($path);
        }
        if (!$written) draftError('Could not write shared markup.', 500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['revision' => hash('sha256', $content)]);
        exit;
    }
    if (!canSavePreviewFile($root, $path)) {
        draftError('This plugin file is read-only or unavailable.', 403);
    }

    if (str_ends_with($filename, '.json') && !is_array(json_decode($content, true))) {
        draftError('Sample JSON must contain a valid object or array.', 422);
    }

    $file = @fopen($path, 'rb');
    if ($file === false || !@flock($file, LOCK_EX)) {
        draftError('Could not open the plugin file for saving.', 500);
    }

    $temporary = null;
    $error = null;
    $status = 500;
    $conflict = 'The file changed on disk. Copy your draft before reloading the file.';
    try {
        clearstatcache(true);
        $original = canSavePreviewFile($root, $path) ? @file_get_contents($path) : false;
        if ($original === false || hash('sha256', $original) !== $revision) {
            $status = 409;
            throw new RuntimeException($conflict);
        }
        if (str_contains($original, "\r\n") && !str_contains(str_replace("\r\n", '', $original), "\n")) {
            $content = str_replace("\n", "\r\n", str_replace("\r\n", "\n", $content));
        }
        if ($content !== $original) {
            $temporary = @tempnam(dirname($path), '.larapaper-');
            $permissions = @stat($path);
            if ($temporary === false || dirname($temporary) !== dirname($path)
                || $permissions === false
                || @file_put_contents($temporary, $content) !== strlen($content)
                || (fileowner($temporary) !== $permissions['uid'] && !@chown($temporary, $permissions['uid']))
                || (filegroup($temporary) !== $permissions['gid'] && !@chgrp($temporary, $permissions['gid']))
                || !@chmod($temporary, $permissions['mode'] & 0777)) {
                throw new RuntimeException('Could not prepare the plugin file for saving.');
            }
            clearstatcache(true);
            if (!canSavePreviewFile($root, $path) || @hash_file('sha256', $path) !== $revision) {
                $status = 409;
                throw new RuntimeException($conflict);
            }
            if (!@rename($temporary, $path)) {
                throw new RuntimeException('Could not replace the plugin file.');
            }
            $temporary = null;
        }
    } catch (RuntimeException $failure) {
        $error = $failure->getMessage();
    } finally {
        if (is_string($temporary)) {
            @unlink($temporary);
        }
        fclose($file);
    }

    if ($error !== null) {
        draftError($error, $status);
    }
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['revision' => hash('sha256', $content)]);
    exit;
}
