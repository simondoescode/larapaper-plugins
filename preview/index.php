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

$layouts = [
    'full' => ['label' => 'Full screen', 'width' => 800, 'height' => 480],
    'half_vertical' => ['label' => 'Half vertical', 'width' => 385, 'height' => 460],
    'half_horizontal' => ['label' => 'Half horizontal', 'width' => 780, 'height' => 225],
    'quadrant' => ['label' => 'Quadrant', 'width' => 385, 'height' => 225],
];
$size = $_GET['size'] ?? 'full';
if (!is_string($size) || !isset($layouts[$size])) {
    http_response_code(404);
    exit('Preview size not found.');
}
$layout = $layouts[$size];

$pluginDirectory = dirname($plugin['template']);
$variant = $pluginDirectory . '/' . $size . '.blade.php';
$template = is_file($variant) && filesize($variant) > 0 ? $variant : $plugin['template'];
$sampleLabel = $plugin['label'] . ' · ' . $state['label'];
$greys = ($_GET['greys'] ?? '') === '1';
if (($_GET['screen'] ?? '') === '1') {
    try {
        $vendor = getenv('COMPOSER_VENDOR_DIR') ?: $root . '/vendor';
        if (!is_file($vendor . '/autoload.php')) {
            throw new RuntimeException('Run composer install to install the preview dependencies.');
        }
        require $vendor . '/autoload.php';

        $data = json_decode(file_get_contents($state['fixture']), true, 512, JSON_THROW_ON_ERROR);
        $trmnl = $data['_preview']['trmnl'] ?? [];
        unset($data['_preview']);
        $files = new Filesystem();
        $cache = sys_get_temp_dir() . '/larapaper-preview-' . hash('sha256', $root);
        $compiler = new BladeCompiler($files, $cache);
        $engines = new EngineResolver();
        $engines->register('blade', fn () => new CompilerEngine($compiler, $files));
        $views = new Factory($engines, new FileViewFinder($files, [$root . '/plugins']), new Dispatcher());
        $markup = $views->file($template, ['data' => $data, 'config' => [], 'size' => $size, 'trmnl' => $trmnl])->render();
    } catch (Throwable $error) {
        http_response_code(500);
        $markup = '<pre style="white-space: pre-wrap">' . htmlspecialchars($error->getMessage()) . '</pre>';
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
        http_response_code(503);
        echo '<!doctype html><meta charset="utf-8"><p>'
            . htmlspecialchars($error->getMessage())
            . ' From the repo folder, rebuild the preview with <code>docker compose up -d --build --force-recreate preview</code>.</p>';
    }
    exit;
}

$screenQuery = ['sample' => $selected, 'size' => $size, 'screen' => '1'];
if ($greys) {
    $screenQuery['greys'] = '1';
}
$screenUrl = '?' . http_build_query($screenQuery);
$emptySlots = match ($size) {
    'full' => 0,
    'quadrant' => 3,
    default => 1,
};
$transforms = [];
foreach (['js', 'php', 'py', 'rb'] as $extension) {
    $filename = 'transform.' . $extension;
    $path = $pluginDirectory . '/' . $filename;
    if (is_file($path)) {
        $transforms[$filename] = file_get_contents($path);
    }
}

$settingsFiles = [];
$settingsPath = $pluginDirectory . '/settings.yml';
$settingsNote = 'The local preview uses the sample JSON below as its data payload.';
if (is_file($settingsPath)) {
    $settingsFiles['settings.yml'] = file_get_contents($settingsPath);
} elseif ($transforms === []) {
    $settingsFiles['Sample settings.yml'] = "strategy: static\n";
    $settingsNote = 'In LaraPaper, choose Blade, set Data strategy to Static, and paste the sample JSON into Data Payload.';
} else {
    $settingsNote .= ' Add settings.yml to record the recipe’s data strategy.';
}
$settingsFiles[basename($state['fixture'])] = file_get_contents($state['fixture']);

$sourceSections = [
    'Blade template' => ['files' => [basename($template) => file_get_contents($template)]],
    'Transform' => [
        'files' => $transforms,
        'note' => $transforms === [] ? 'No transform file is configured for this widget.' : null,
    ],
    'Settings and data' => ['files' => $settingsFiles, 'note' => $settingsNote],
];
$sourceIndex = 0;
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
        <header class="preview-toolbar">
            <h1>LaraPaper preview</h1>
            <form method="get" id="preview-settings">
                <div class="field">
                    <label for="plugin">
                        <svg class="control-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v4m4-4v4M4 7h8v1a4 4 0 0 1-4 4v2m0-2a4 4 0 0 1-4-4"/></svg>
                        Plugin
                    </label>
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
                    <label for="state">
                        <svg class="control-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="m8 2.5 6 3.5-6 3.5L2 6l6-3.5ZM2 9l6 3.5L14 9m-12 3 6 3.5 6-3.5"/></svg>
                        State
                    </label>
                    <select name="sample" id="state">
                        <?php foreach ($plugin['states'] as $key => $option): ?>
                            <option value="<?= htmlspecialchars($pluginKey . '/' . $key) ?>" <?= (string) $key === $stateKey ? 'selected' : '' ?>>
                                <?= htmlspecialchars($option['label']) ?>
                            </option>
                        <?php endforeach ?>
                    </select>
                </div>
                <div class="field">
                    <label for="size">
                        <svg class="control-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M9 3v10m0-5h5.5"/></svg>
                        Size
                    </label>
                    <select name="size" id="size">
                        <?php foreach ($layouts as $key => $option): ?>
                            <option value="<?= $key ?>" <?= $key === $size ? 'selected' : '' ?>>
                                <?= $option['label'] ?>
                            </option>
                        <?php endforeach ?>
                    </select>
                </div>
                <noscript><button type="submit">Preview</button></noscript>
                <label class="greys">
                    <input type="checkbox" id="four-greys" name="greys" value="1" <?= $greys ? 'checked' : '' ?>>
                    <span class="grey-swatches" aria-hidden="true"></span>
                    TRMNL OG (2-bit)
                </label>
            </form>
        </header>
        <div class="preview-workspace">
            <section class="preview-pane" aria-labelledby="preview-title">
                <div class="preview-heading">
                    <h2 id="preview-title">Display</h2>
                    <span id="dimensions"><?= $layout['width'] ?> × <?= $layout['height'] ?></span>
                </div>
                <div class="device-frame">
                    <div class="device-display">
                        <div class="device-slots" data-size="<?= $size ?>">
                            <div class="screen">
                                <iframe src="<?= htmlspecialchars($screenUrl) ?>" title="<?= htmlspecialchars($sampleLabel) ?>"
                                        width="<?= $layout['width'] ?>" height="<?= $layout['height'] ?>"></iframe>
                            </div>
                            <?php for ($slot = 0; $slot < $emptySlots; $slot++): ?>
                                <div class="empty-slot" aria-hidden="true"></div>
                            <?php endfor ?>
                        </div>
                    </div>
                </div>
            </section>
            <section class="widget-setup" aria-labelledby="widget-setup-title">
                <h2 id="widget-setup-title">Widget setup</h2>
                <?php foreach ($sourceSections as $title => $section): ?>
                    <details open>
                        <summary><?= htmlspecialchars($title) ?></summary>
                        <?php if (!empty($section['note'])): ?>
                            <p><?= htmlspecialchars($section['note']) ?></p>
                        <?php endif ?>
                        <?php foreach ($section['files'] as $filename => $source): ?>
                            <?php $sourceId = 'source-' . ++$sourceIndex; ?>
                            <div class="source-file">
                                <code><?= htmlspecialchars($filename) ?></code>
                                <?php if ($source !== false): ?>
                                    <button type="button" data-copy="<?= $sourceId ?>" aria-label="Copy <?= htmlspecialchars($filename) ?>">Copy</button>
                                    <span role="status"></span>
                                <?php endif ?>
                            </div>
                            <?php if ($source === false): ?>
                                <p>Could not read this file.</p>
                            <?php else: ?>
                                <pre tabindex="0" aria-label="<?= htmlspecialchars($filename) ?>"><code id="<?= $sourceId ?>"><?= htmlspecialchars($source) ?></code></pre>
                            <?php endif ?>
                        <?php endforeach ?>
                    </details>
                <?php endforeach ?>
            </section>
        </div>
    </main>
    <script>
        const toolbar = document.querySelector('.preview-toolbar');
        const form = document.querySelector('#preview-settings');
        const plugin = document.querySelector('#plugin');
        const stateField = document.querySelector('#state-field');
        const state = stateField.querySelector('select');
        const dimensions = document.querySelector('#dimensions');
        const display = document.querySelector('.device-display');
        const setup = document.querySelector('.widget-setup');
        let previewRequest;

        function settingsUrl() {
            const url = new URL(window.location.href);
            url.search = new URLSearchParams(new FormData(form));
            return url;
        }

        function scaleFrame() {
            const screen = display.querySelector('.screen');
            const frame = screen.querySelector('iframe');
            frame.style.transform = `scale(${screen.getBoundingClientRect().width / frame.width})`;
        }

        async function refreshPreview() {
            previewRequest?.abort();
            const request = new AbortController();
            previewRequest = request;
            display.setAttribute('aria-busy', 'true');

            try {
                const response = await fetch(settingsUrl(), { signal: request.signal });
                if (!response.ok) throw new Error('Preview request failed.');
                const markup = await response.text();
                if (request.signal.aborted) return;

                const page = new DOMParser().parseFromString(markup, 'text/html');
                const nextDisplay = page.querySelector('.device-display');
                const nextSetup = page.querySelector('.widget-setup');
                dimensions.textContent = page.querySelector('#dimensions').textContent;
                display.replaceChildren(...nextDisplay.childNodes);
                scaleFrame();

                const openSections = [...setup.querySelectorAll('details')].map(section => section.open);
                nextSetup.querySelectorAll('details').forEach((section, index) => {
                    section.open = openSections[index];
                });
                setup.replaceChildren(...nextSetup.childNodes);
                history.replaceState(null, '', settingsUrl());
            } catch {
                if (!request.signal.aborted) window.location.assign(settingsUrl());
            } finally {
                if (previewRequest === request) {
                    previewRequest = undefined;
                    display.removeAttribute('aria-busy');
                }
            }
        }

        form.addEventListener('change', event => {
            if (event.target === plugin) {
                const states = Object.entries(JSON.parse(plugin.selectedOptions[0].dataset.states));
                state.replaceChildren(...states.map(([key, label]) => new Option(label, `${plugin.value}/${key}`)));
                stateField.hidden = states.length < 2;
            }
            refreshPreview();
        });

        form.addEventListener('submit', event => {
            event.preventDefault();
            refreshPreview();
        });

        new ResizeObserver(scaleFrame).observe(display);
        new ResizeObserver(() => {
            document.documentElement.style.setProperty('--toolbar-height', `${toolbar.getBoundingClientRect().height}px`);
        }).observe(toolbar);

        setup.addEventListener('click', async event => {
            const button = event.target.closest('[data-copy]');
            if (!button) return;

            const code = document.getElementById(button.dataset.copy);
            const status = button.parentElement.querySelector('[role="status"]');
            try {
                await navigator.clipboard.writeText(code.textContent);
                status.textContent = 'Copied';
            } catch {
                const range = document.createRange();
                range.selectNodeContents(code);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
                status.textContent = 'Code selected. Press Ctrl+C or ⌘C to copy.';
            }
        });
    </script>
</body>
</html>
