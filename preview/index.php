<?php

declare(strict_types=1);

use Illuminate\Events\Dispatcher;
use Illuminate\Filesystem\Filesystem;
use Illuminate\View\Compilers\BladeCompiler;
use Illuminate\View\Engines\CompilerEngine;
use Illuminate\View\Engines\EngineResolver;
use Illuminate\View\Factory;
use Illuminate\View\FileViewFinder;

header('Content-Type: text/html; charset=utf-8');
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if ($path !== '/' && $path !== '/index.php') {
    http_response_code(404);
    exit('Preview page not found.');
}

$root = dirname(__DIR__);
$plugins = [];
foreach (glob($root . '/plugins/*/fixtures/*.json') as $fixture) {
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

$defaultPlugin = array_key_first($plugins);
$defaultState = array_key_first($plugins[$defaultPlugin]['states'] ?? []);
$selected = $_GET['sample'] ?? ($defaultPlugin . '/' . $defaultState);
[$pluginKey, $stateKey] = array_pad(explode('/', is_string($selected) ? $selected : '', 2), 2, '');
$plugin = $plugins[$pluginKey] ?? null;
$state = $plugin['states'][$stateKey] ?? null;
if ($state === null) {
    http_response_code(404);
    exit('Preview sample not found.');
}

$sampleLabel = $plugin['label'] . ' · ' . $state['label'];
if (($_GET['screen'] ?? '') === '1') {
    try {
        $vendor = getenv('COMPOSER_VENDOR_DIR') ?: $root . '/vendor';
        if (!is_file($vendor . '/autoload.php')) {
            throw new RuntimeException('Run composer install to install the preview dependencies.');
        }
        require $vendor . '/autoload.php';

        $data = json_decode(file_get_contents($state['fixture']), true, 512, JSON_THROW_ON_ERROR);
        $files = new Filesystem();
        $cache = sys_get_temp_dir() . '/larapaper-preview-' . hash('sha256', $root);
        $compiler = new BladeCompiler($files, $cache);
        $engines = new EngineResolver();
        $engines->register('blade', fn () => new CompilerEngine($compiler, $files));
        $views = new Factory($engines, new FileViewFinder($files, [$root . '/plugins']), new Dispatcher());
        $markup = $views->file($plugin['template'], ['data' => $data, 'config' => [], 'size' => 'full'])->render();
    } catch (Throwable $error) {
        http_response_code(500);
        $markup = '<pre style="white-space: pre-wrap">' . htmlspecialchars($error->getMessage()) . '</pre>';
    }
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
            background: #fff;
        }
    </style>
    <body><?= $markup ?></body>
    </html>
    <?php
    exit;
}

$screenUrl = '?' . http_build_query(['sample' => $selected, 'screen' => '1']);
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>LaraPaper preview</title>
    <link rel="stylesheet" href="/preview.css">
</head>
<body>
    <main>
        <header>
            <h1>LaraPaper preview</h1>
            <span>800 × 480</span>
        </header>
        <form method="get">
            <div class="field">
                <label for="plugin">Plugin</label>
                <select id="plugin">
                    <?php foreach ($plugins as $key => $option): ?>
                        <?php $labels = array_map(static fn (array $state) => $state['label'], $option['states']); ?>
                        <option value="<?= htmlspecialchars((string) $key) ?>" <?= (string) $key === $pluginKey ? 'selected' : '' ?>
                                data-states="<?= htmlspecialchars(json_encode($labels, JSON_FORCE_OBJECT)) ?>">
                            <?= htmlspecialchars($option['label']) ?>
                        </option>
                    <?php endforeach ?>
                </select>
            </div>
            <div class="field" id="state-field" <?= count($plugin['states']) < 2 ? 'hidden' : '' ?>>
                <label for="state">State</label>
                <select name="sample" id="state">
                    <?php foreach ($plugin['states'] as $key => $option): ?>
                        <option value="<?= htmlspecialchars($pluginKey . '/' . $key) ?>" <?= (string) $key === $stateKey ? 'selected' : '' ?>>
                            <?= htmlspecialchars($option['label']) ?>
                        </option>
                    <?php endforeach ?>
                </select>
            </div>
            <button type="submit">Preview</button>
            <label class="greys">
                <input type="checkbox" id="four-greys" name="greys" value="1" <?= ($_GET['greys'] ?? '') === '1' ? 'checked' : '' ?>>
                4 greys
            </label>
        </form>
        <div class="screen">
            <iframe src="<?= htmlspecialchars($screenUrl) ?>" title="<?= htmlspecialchars($sampleLabel) ?>"
                    width="800" height="480"></iframe>
        </div>
    </main>
    <svg class="filters" width="0" height="0" aria-hidden="true">
        <filter id="four-shades" color-interpolation-filters="sRGB">
            <feColorMatrix type="saturate" values="0"/>
            <feComponentTransfer>
                <feFuncR type="discrete" tableValues="0 .333 .667 1"/>
                <feFuncG type="discrete" tableValues="0 .333 .667 1"/>
                <feFuncB type="discrete" tableValues="0 .333 .667 1"/>
            </feComponentTransfer>
        </filter>
    </svg>
    <script>
        const plugin = document.querySelector('#plugin');
        const stateField = document.querySelector('#state-field');
        const state = stateField.querySelector('select');
        plugin.addEventListener('change', () => {
            const states = Object.entries(JSON.parse(plugin.selectedOptions[0].dataset.states));
            state.replaceChildren(...states.map(([key, label]) => new Option(label, `${plugin.value}/${key}`)));
            stateField.hidden = states.length < 2;
        });

        const screen = document.querySelector('.screen');
        const frame = screen.querySelector('iframe');
        new ResizeObserver(([entry]) => {
            frame.style.transform = `scale(${entry.contentRect.width / frame.width})`;
        }).observe(screen);
    </script>
</body>
</html>
