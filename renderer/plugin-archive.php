<?php

declare(strict_types=1);

use Symfony\Component\Yaml\Exception\ParseException;
use Symfony\Component\Yaml\Yaml;

function readPluginArchiveFile(string $path): string
{
    $content = is_file($path) && realpath($path) === $path ? @file_get_contents($path) : false;
    if ($content === false) {
        throw new RuntimeException('Could not read ' . basename($path) . ' from the plugin folder.');
    }
    return $content;
}

function pluginArchiveSettings(string $directory, array $plugin, string $state, array $files): string
{
    $path = $directory . '/settings.yml';
    $settings = [];
    if (file_exists($path) || is_link($path)) {
        try {
            $settings = Yaml::parse(readPluginArchiveFile($path)) ?? [];
        } catch (ParseException $error) {
            throw new InvalidArgumentException('Fix settings.yml before exporting. ' . $error->getMessage());
        }
        if (!is_array($settings)) {
            throw new InvalidArgumentException('Settings must be a YAML mapping or a list of custom fields.');
        }
        if (array_is_list($settings)) {
            $settings = ['custom_fields' => $settings];
        }
    }
    // Let LaraPaper assign a fresh ID when importing.
    unset($settings['id']);
    $settings += ['name' => $plugin['label'], 'strategy' => 'static'];

    $transforms = array_filter(
        ['node' => 'transform.js', 'php' => 'transform.php', 'python' => 'transform.py', 'ruby' => 'transform.rb'],
        static fn (string $name): bool => isset($files[$name]),
    );
    $language = $settings['serverless_language'] ?? null;
    $usesTransform = $transforms !== [] && $language !== 'none';
    if ($usesTransform && count($transforms) > 1 && (!is_string($language) || !isset($transforms[$language]))) {
        throw new InvalidArgumentException('Set serverless_language in settings.yml to choose which transform LaraPaper imports.');
    }
    if (is_array($settings['static_data'] ?? null)) {
        $settings['static_data'] = json_encode($settings['static_data'], JSON_THROW_ON_ERROR);
    }
    if ($settings['strategy'] === 'static' && !$usesTransform && !isset($settings['static_data'])) {
        try {
            $data = json_decode(readPluginArchiveFile($plugin['states'][$state]['fixture']), false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new InvalidArgumentException('Fix the saved Sample JSON before exporting this static plugin.');
        }
        if (is_object($data)) {
            unset($data->_preview);
        } elseif (!is_array($data)) {
            throw new InvalidArgumentException('The saved Sample JSON must be an object or array.');
        }
        $settings['static_data'] = json_encode($data, JSON_THROW_ON_ERROR);
    }
    return Yaml::dump($settings, 20, 2, Yaml::DUMP_MULTI_LINE_LITERAL_BLOCK);
}

function exportPreviewPlugin(string $directory, array $plugin, string $state): never
{
    if (!class_exists(ZipArchive::class)) {
        draftError('Enable PHP’s zip extension to export plugins.', 503);
    }
    $vendor = getenv('COMPOSER_VENDOR_DIR') ?: dirname(__DIR__) . '/vendor';
    if (is_file($vendor . '/autoload.php')) {
        require_once $vendor . '/autoload.php';
    }
    if (!class_exists(Yaml::class)) {
        draftError('Run composer install or restart the Docker preview to install the ZIP export dependencies.', 503);
    }

    try {
        $files = ['full.blade.php' => readPluginArchiveFile($directory . '/full.blade.php')];
        foreach (['half_horizontal.blade.php', 'half_vertical.blade.php', 'quadrant.blade.php', 'shared.blade.php',
            'transform.js', 'transform.php', 'transform.py', 'transform.rb'] as $name) {
            $path = $directory . '/' . $name;
            if (file_exists($path) || is_link($path)) {
                $content = readPluginArchiveFile($path);
                if (trim($content) !== '') {
                    $files[$name] = $content;
                }
            }
        }
        // Fixtures are preview-only: LaraPaper ignores these extra ZIP entries.
        // Keep their original bytes and names so every state can be restored.
        foreach ($plugin['states'] as $sample) {
            $path = $sample['fixture'];
            $name = basename($path);
            if (dirname($path) !== $directory . '/fixtures' || !preg_match('/^[a-zA-Z0-9_-]+\.json$/D', $name)) {
                throw new InvalidArgumentException('Rename the sample fixture to use letters, numbers, underscores or hyphens before exporting.');
            }
            $files['fixtures/' . $name] = readPluginArchiveFile($path);
        }
        $files['settings.yml'] = pluginArchiveSettings($directory, $plugin, $state, $files);
    } catch (InvalidArgumentException | RuntimeException | JsonException $error) {
        draftError($error->getMessage(), 422);
    }

    $temporary = @tempnam(sys_get_temp_dir(), 'larapaper-zip-');
    if ($temporary === false) {
        draftError('Could not prepare a temporary ZIP file.', 500);
    }
    register_shutdown_function(static fn () => @unlink($temporary));
    $zip = new ZipArchive();
    if ($zip->open($temporary, ZipArchive::OVERWRITE) !== true) {
        draftError('Could not create the ZIP file.', 500);
    }
    foreach ($files as $name => $content) {
        if (!$zip->addFromString($name, $content)) {
            $zip->close();
            draftError('Could not add ' . $name . ' to the ZIP file.', 500);
        }
    }
    if (!@$zip->close()) {
        draftError('Could not finish writing the ZIP file.', 500);
    }

    $filename = preg_replace('/[^a-zA-Z0-9_-]+/', '-', basename($directory)) . '.zip';
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Content-Length: ' . filesize($temporary));
    readfile($temporary);
    exit;
}
