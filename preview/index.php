<?php

declare(strict_types=1);

use Illuminate\Events\Dispatcher;
use Illuminate\Filesystem\Filesystem;
use Illuminate\View\Compilers\BladeCompiler;
use Illuminate\View\Engines\CompilerEngine;
use Illuminate\View\Engines\EngineResolver;
use Illuminate\View\Factory;
use Illuminate\View\ViewException;
use Illuminate\View\FileViewFinder;

header('Content-Type: text/html; charset=utf-8');
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if ($path !== '/' && $path !== '/index.php') {
    http_response_code(404);
    exit('Preview page not found.');
}

$root = dirname(__DIR__);
$editorDirectory = getenv('PREVIEW_EDITOR_ASSETS') ?: $root . '/editor/dist';
$editorAssets = ['app.css' => 'text/css', 'app.js' => 'text/javascript'];
$hasEditorAssets = is_file($editorDirectory . '/app.css') && is_file($editorDirectory . '/app.js');
$asset = $_GET['asset'] ?? null;
if ($asset !== null) {
    if (!is_string($asset) || !isset($editorAssets[$asset]) || !$hasEditorAssets) {
        http_response_code(404);
        exit;
    }
    header('Content-Type: ' . $editorAssets[$asset] . '; charset=utf-8');
    header('Cache-Control: no-cache');
    readfile($editorDirectory . '/' . $asset);
    exit;
}

require $root . '/renderer/plugins.php';
require $root . '/renderer/save.php';
$pluginsDirectory = $root . '/plugins';
$plugins = previewPlugins($pluginsDirectory);
$canManagePlugins = canManagePreviewPlugins($pluginsDirectory);
if (($_GET['plugins'] ?? '') === '1') {
    updatePreviewPlugins($pluginsDirectory, $plugins);
}

$defaultPlugin = array_key_first($plugins);
$defaultState = array_key_first($plugins[$defaultPlugin]['states'] ?? []);
$selected = $_GET['sample'] ?? ($defaultPlugin . '/' . $defaultState);
[$pluginKey, $stateKey] = array_pad(explode('/', is_string($selected) ? $selected : '', 2), 2, '');
$isSave = ($_GET['save'] ?? '') === '1';
$isScreen = ($_GET['screen'] ?? '') === '1';
if (!isset($plugins[$pluginKey]['states'][$stateKey])) {
    if ($isSave) {
        draftError('This plugin or sample is no longer available. Copy your draft before reloading.', 409);
    }
    if ($isScreen) {
        http_response_code(404);
        exit('Preview sample not found.');
    }
    $pluginKey = (string) $defaultPlugin;
    $stateKey = (string) $defaultState;
    $selected = $pluginKey . '/' . $stateKey;
}
$plugin = $plugins[$pluginKey] ?? null;
$state = $plugin['states'][$stateKey] ?? null;
$hasPlugin = $state !== null;

$layouts = [
    'full' => ['label' => 'Full screen', 'width' => 800, 'height' => 480],
    'half_vertical' => ['label' => 'Half vertical', 'width' => 385, 'height' => 460],
    'half_horizontal' => ['label' => 'Half horizontal', 'width' => 780, 'height' => 225],
    'quadrant' => ['label' => 'Quadrant', 'width' => 385, 'height' => 225],
];
$size = $_GET['size'] ?? 'full';
if (!is_string($size) || !isset($layouts[$size])) {
    if ($isSave || $isScreen) {
        http_response_code(404);
        exit('Preview size not found.');
    }
    $size = 'full';
}
$layout = $layouts[$size];

$pluginDirectory = $hasPlugin ? dirname($plugin['template']) : null;
$templates = [];
$savePaths = [];
if ($hasPlugin) {
    foreach ($layouts as $key => $option) {
        $variant = $pluginDirectory . '/' . $key . '.blade.php';
        $templates[$key] = is_file($variant) && filesize($variant) > 0 ? $variant : $plugin['template'];
    }
    $template = $templates[$size];
    $savePaths = [
        basename($template) => $template,
        basename($state['fixture']) => $state['fixture'],
        'transform.js' => $pluginDirectory . '/transform.js',
        'settings.yml' => $pluginDirectory . '/settings.yml',
    ];
}
if ($isSave) {
    savePreviewFile($root, $savePaths);
}
if ($isScreen) {
    $greys = ($_GET['greys'] ?? '') === '1';
    $sampleLabel = $plugin['label'] . ' · ' . $state['label'];
    $editing = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
    $jsonErrors = str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json');
    $draft = [];
    if ($editing) {
        $draft = readPreviewDraft();
    }

    $draftDirectory = null;
    $renderLocation = [];
    try {
        $vendor = getenv('COMPOSER_VENDOR_DIR') ?: $root . '/vendor';
        if (!is_file($vendor . '/autoload.php')) {
            throw new RuntimeException('Run composer install to install the preview dependencies.');
        }
        require $vendor . '/autoload.php';

        try {
            $data = json_decode($draft['data'] ?? file_get_contents($state['fixture']), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $error) {
            $renderLocation = ['editor' => 'data'];
            throw new RuntimeException('Sample JSON: ' . $error->getMessage(), previous: $error);
        }
        if (!is_array($data)) {
            $renderLocation = ['editor' => 'data', 'line' => 1];
            throw new RuntimeException('Sample JSON must contain an object or array.');
        }
        $trmnl = $data['_preview']['trmnl'] ?? [];
        unset($data['_preview']);
        $files = new Filesystem();
        $cache = sys_get_temp_dir() . '/larapaper-preview-' . hash('sha256', $root);
        if (isset($draft['blade'])) {
            $draftDirectory = sys_get_temp_dir() . '/larapaper-draft-' . bin2hex(random_bytes(16));
            if (!@mkdir($draftDirectory, 0700)) {
                throw new RuntimeException('Could not open temporary workspace for the draft.');
            }
            $template = $draftDirectory . '/draft.blade.php';
            if (@file_put_contents($template, $draft['blade']) !== strlen($draft['blade'])) {
                throw new RuntimeException('Could not prepare the draft template.');
            }
            $cache = $draftDirectory;
        }
        $compiler = new BladeCompiler($files, $cache);
        $engines = new EngineResolver();
        $engines->register('blade', fn () => new CompilerEngine($compiler, $files));
        $views = new Factory($engines, new FileViewFinder($files, [$root . '/plugins']), new Dispatcher());
        $markup = $views->file($template, ['data' => $data, 'config' => [], 'size' => $size, 'trmnl' => $trmnl])->render();
    } catch (Throwable $error) {
        if ($editing && isset($views)) {
            while ($error instanceof ViewException && $error->getPrevious() !== null) {
                $error = $error->getPrevious();
            }
            $renderLocation = ['editor' => 'blade', 'line' => draftBladeLine($error, $compiler, $template)];
        }
        $renderError = $error->getMessage();
    } finally {
        if ($draftDirectory !== null) {
            $files->deleteDirectory($draftDirectory);
        }
    }

    if (isset($renderError)) {
        if ($editing || $jsonErrors) {
            draftError($renderError, $editing ? 422 : 500, $renderLocation);
        }
        http_response_code(500);
        $markup = '<pre style="white-space: pre-wrap">' . htmlspecialchars($renderError) . '</pre>';
    }
    ob_start();
    ?>
    <!doctype html>
    <html lang="en">
    <meta charset="utf-8">
    <title><?= htmlspecialchars($sampleLabel) ?></title>
    <style>
        html, body {
            width: 100%;
            height: 100%;
            margin: 0;
            overflow: hidden;
            color: #000;
            color-scheme: only light;
            background: #fff;
        }
    </style>
    <body><?= $markup ?></body>
    </html>
    <?php
    $document = ob_get_clean();
    if (!$greys || http_response_code() === 500) {
        echo $document;
        exit;
    }

    try {
        require $root . '/renderer/render.php';
        $png = renderOgPreview($document, $layout['width'], $layout['height']);
        header('Content-Type: image/png');
        header('Cache-Control: no-store');
        echo $png;
    } catch (Throwable $error) {
        if ($editing || $jsonErrors) {
            draftError($error->getMessage(), 503);
        }
        http_response_code(503);
        echo '<!doctype html><meta charset="utf-8"><p>'
            . htmlspecialchars($error->getMessage())
            . ' From the repo folder, rebuild the preview with <code>docker compose up -d --build --force-recreate preview</code>.</p>';
    }
    exit;
}

if (($_GET['workspace'] ?? '') === '1') {
    require $root . '/renderer/workspace.php';
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(
        previewWorkspace($root, $plugins, $canManagePlugins, $layouts, $size, $templates, $pluginKey, $stateKey, $selected, $savePaths),
        JSON_INVALID_UTF8_SUBSTITUTE,
    );
    exit;
}

header('Cache-Control: no-cache');
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>LaraPaper preview</title>
    <?php if ($hasEditorAssets): ?>
        <?php $styleVersion = filemtime($editorDirectory . '/app.css'); ?>
        <link rel="stylesheet" href="?asset=app.css&amp;v=<?= $styleVersion ?>">
    <?php endif ?>
</head>
<body>
    <?php if ($hasEditorAssets): ?>
        <?php $scriptVersion = filemtime($editorDirectory . '/app.js'); ?>
        <div id="root"></div>
        <noscript><p>Enable JavaScript to use the LaraPaper editor.</p></noscript>
        <script src="?asset=app.js&amp;v=<?= $scriptVersion ?>" defer></script>
    <?php else: ?>
        <main>
            <h1>LaraPaper preview</h1>
            <p>The editor needs a new build. From the checkout, run
                <code>docker compose up -d --build --force-recreate preview</code>.</p>
            <p>For a local PHP server, run <code>npm ci --prefix editor</code> followed by
                <code>npm run build --prefix editor</code>.</p>
        </main>
    <?php endif ?>
</body>
</html>
