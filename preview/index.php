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
$editorAssets = ['editor.css' => 'text/css', 'editor.js' => 'text/javascript'];
$hasEditorAssets = is_file($editorDirectory . '/editor.css') && is_file($editorDirectory . '/editor.js');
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
$editorVersion = $hasEditorAssets ? filemtime($editorDirectory . '/editor.js') : null;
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
    http_response_code(404);
    exit('Preview size not found.');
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
$greys = ($_GET['greys'] ?? '') === '1';
$saveUrl = '?' . http_build_query(['save' => '1', 'sample' => $selected, 'size' => $size]);
if ($isSave) {
    savePreviewFile($root, $savePaths);
}
if ($isScreen) {
    $sampleLabel = $plugin['label'] . ' · ' . $state['label'];
    $editing = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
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
        if ($editing) {
            draftError($renderError, 422, $renderLocation);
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
        if ($editing) {
            draftError($error->getMessage(), 503);
        }
        http_response_code(503);
        echo '<!doctype html><meta charset="utf-8"><p>'
            . htmlspecialchars($error->getMessage())
            . ' From the repo folder, rebuild the preview with <code>docker compose up -d --build --force-recreate preview</code>.</p>';
    }
    exit;
}

$compare = ($_GET['compare'] ?? '') === '1';
$visibleLayouts = $compare ? $layouts : [$size => $layout];
$screenQuery = ['sample' => $selected, 'screen' => '1'];
$fixtureRevision = $hasPlugin ? substr(@hash_file('sha256', $state['fixture']) ?: '', 0, 12) : '';
if ($greys) {
    $screenQuery['greys'] = '1';
}
$transforms = [];
foreach (['js', 'php', 'py', 'rb'] as $extension) {
    $filename = 'transform.' . $extension;
    $path = $pluginDirectory . '/' . $filename;
    if ($hasPlugin && is_file($path)) {
        $transforms[$filename] = file_get_contents($path);
    }
}

$settingsFiles = [];
$settingsPath = $pluginDirectory . '/settings.yml';
$settingsNote = 'The local preview uses the Sample JSON tab as its data payload.';
if ($hasPlugin && is_file($settingsPath)) {
    $settingsFiles['settings.yml'] = file_get_contents($settingsPath);
} elseif ($transforms === []) {
    $settingsFiles['Sample settings.yml'] = "strategy: static\n";
    $settingsNote = 'In LaraPaper, choose Blade, set Data strategy to Static, and paste the sample JSON into Data Payload.';
} else {
    $settingsNote .= ' Add settings.yml to record the recipe’s data strategy.';
}
$sourceSections = $hasPlugin ? [
    'blade' => [
        'label' => 'Blade',
        'files' => [basename($template) => file_get_contents($template)],
        'editor' => 'blade',
    ],
    'data' => [
        'label' => 'Sample JSON',
        'files' => [basename($state['fixture']) => file_get_contents($state['fixture'])],
        'editor' => 'data',
    ],
    'transform' => [
        'label' => 'Transform',
        'files' => $transforms,
        'note' => $transforms === [] ? 'This widget has no transform.' : null,
    ],
    'settings' => [
        'label' => 'Settings',
        'files' => $settingsFiles,
        'note' => $settingsNote,
    ],
] : [];
$sourceIndex = 0;
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>LaraPaper preview</title>
    <script>
        const themeStorageKey = 'larapaper-theme';
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
        let savedTheme;
        try {
            savedTheme = localStorage.getItem(themeStorageKey);
        } catch {}
        document.documentElement.dataset.theme = ['light', 'dark'].includes(savedTheme)
            ? savedTheme : (systemTheme.matches ? 'dark' : 'light');
    </script>
    <link rel="stylesheet" href="/preview.css">
    <?php if ($hasEditorAssets): ?>
        <link rel="stylesheet" href="?asset=editor.css&amp;v=<?= $editorVersion ?>">
    <?php endif ?>
</head>
<body>
    <main>
        <header class="preview-toolbar">
            <h1>LaraPaper preview</h1>
            <?php if ($canManagePlugins): ?>
                <button type="button" id="toggle-plugins" aria-controls="plugin-sidebar" aria-expanded="false" hidden>
                    <svg class="control-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M6 2.5v11"/></svg>
                    Plugins
                </button>
            <?php endif ?>
            <?php if ($hasPlugin): ?>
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
                <noscript><button type="submit">Preview</button></noscript>
            </form>
            <?php endif ?>
            <button type="button" class="theme-toggle" aria-pressed="false" hidden>Dark mode</button>
        </header>
        <?php if ($canManagePlugins): ?>
            <p id="plugin-notice" class="plugin-notice" role="status" hidden></p>
        <?php endif ?>
        <div class="preview-content">
        <?php if ($canManagePlugins): ?>
            <aside id="plugin-sidebar" class="plugin-sidebar" aria-labelledby="plugin-sidebar-title" hidden>
                <div class="plugin-sidebar-heading">
                    <h2 id="plugin-sidebar-title">Plugins</h2>
                    <button type="button" data-new-plugin aria-haspopup="dialog">New plugin</button>
                </div>
                <ul id="plugin-list" class="plugin-list"></ul>
                <template id="plugin-row">
                    <li class="plugin-row">
                        <div class="plugin-row-controls">
                            <button type="button" class="plugin-open">
                                <span class="plugin-row-name"></span>
                                <span class="plugin-unsaved" hidden>Unsaved</span>
                            </button>
                            <button type="button" class="plugin-row-more" aria-expanded="false">⋯</button>
                        </div>
                        <div class="plugin-row-actions" hidden>
                            <button type="button" data-plugin-mode="rename" aria-haspopup="dialog">Rename</button>
                            <button type="button" data-plugin-mode="delete" aria-haspopup="dialog" class="plugin-danger-outline">Delete</button>
                        </div>
                    </li>
                </template>
            </aside>
            <div id="plugin-scrim" class="plugin-scrim" aria-hidden="true" hidden></div>
        <?php endif ?>
        <?php if (!$hasPlugin): ?>
            <section class="plugins-empty" data-plugin-workspace>
                <h2>No plugins yet</h2>
                <?php if ($canManagePlugins): ?>
                    <p>Create a plugin to start editing its template and sample data.</p>
                    <button type="button" data-new-plugin aria-haspopup="dialog" hidden>New plugin</button>
                <?php else: ?>
                    <p>The plugins directory needs to be writable to create a plugin here.</p>
                <?php endif ?>
            </section>
        <?php else: ?>
        <div class="preview-workspace" data-plugin-workspace>
            <section class="preview-pane" aria-labelledby="preview-title">
                <div class="preview-heading">
                    <h2 id="preview-title">Display</h2>
                    <div class="display-controls">
                        <div class="field" id="state-field" <?= count($plugin['states']) < 2 ? 'hidden' : '' ?>>
                            <label for="state">
                                <svg class="control-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="m8 2.5 6 3.5-6 3.5L2 6l6-3.5ZM2 9l6 3.5L14 9m-12 3 6 3.5 6-3.5"/></svg>
                                State
                            </label>
                            <select name="sample" id="state" form="preview-settings">
                                <?php foreach ($plugin['states'] as $key => $option): ?>
                                    <option value="<?= htmlspecialchars($pluginKey . '/' . $key) ?>" <?= (string) $key === $stateKey ? 'selected' : '' ?>>
                                        <?= htmlspecialchars($option['label']) ?>
                                    </option>
                                <?php endforeach ?>
                            </select>
                        </div>
                        <div class="display-mode" role="group" aria-label="Preview mode">
                            <label>
                                <input type="radio" name="compare" value="0" form="preview-settings" <?= !$compare ? 'checked' : '' ?>>
                                <span>Single</span>
                            </label>
                            <label>
                                <input type="radio" id="compare-mode" name="compare" value="1" form="preview-settings" <?= $compare ? 'checked' : '' ?>>
                                <span>Compare</span>
                            </label>
                        </div>
                        <div class="field" id="size-field">
                            <label for="size">
                                <svg class="control-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M9 3v10m0-5h5.5"/></svg>
                                Size
                            </label>
                            <select name="size" id="size" form="preview-settings">
                                <?php foreach ($layouts as $key => $option): ?>
                                    <option value="<?= $key ?>" <?= $key === $size ? 'selected' : '' ?>>
                                        <?= $option['label'] ?>
                                    </option>
                                <?php endforeach ?>
                            </select>
                        </div>
                    </div>
                    <span id="dimensions" <?= $compare ? 'hidden' : '' ?>><?= $layout['width'] ?> × <?= $layout['height'] ?></span>
                    <label class="greys">
                        <input type="checkbox" id="four-greys" name="greys" value="1" form="preview-settings" <?= $greys ? 'checked' : '' ?>>
                        <span class="grey-swatches" aria-hidden="true"></span>
                        TRMNL OG (2-bit)
                    </label>
                </div>
                <div class="preview-displays<?= $compare ? ' is-comparing' : '' ?>">
                    <?php foreach ($visibleLayouts as $key => $option): ?>
                        <?php
                        $templateRevision = substr(@hash_file('sha256', $templates[$key]) ?: '', 0, 12);
                        $screenUrl = '?' . http_build_query($screenQuery + [
                            'size' => $key,
                            'revision' => $templateRevision . '-' . $fixtureRevision,
                        ]);
                        $layoutUrl = '?' . http_build_query(
                            array_diff_key($screenQuery, ['screen' => true]) + ['size' => $key, 'compare' => '1']
                        );
                        $emptySlots = match ($key) {
                            'full' => 0,
                            'quadrant' => 3,
                            default => 1,
                        };
                        ?>
                        <figure class="preview-tile">
                            <?php if ($compare): ?>
                                <figcaption class="preview-tile-heading">
                                    <a class="preview-tile-choice" href="<?= htmlspecialchars($layoutUrl) ?>" data-layout="<?= $key ?>"
                                       <?= $key === $size ? 'aria-current="true"' : '' ?>>
                                        <span class="preview-tile-name"><?= $option['label'] ?></span>
                                        <span class="preview-tile-dimensions"><?= $option['width'] ?> × <?= $option['height'] ?></span>
                                    </a>
                                    <span class="preview-tile-loading" aria-hidden="true">Rendering…</span>
                                </figcaption>
                            <?php endif ?>
                            <div class="device-stage">
                                <div class="device-frame">
                                    <div class="device-display">
                                        <div class="device-slots" data-size="<?= $key ?>">
                                            <div class="screen">
                                                <iframe src="<?= htmlspecialchars($screenUrl) ?>"
                                                        title="<?= htmlspecialchars($plugin['label'] . ' · ' . $state['label'] . ' · ' . $option['label']) ?>"
                                                        data-template="<?= htmlspecialchars($pluginKey . '/' . basename($templates[$key])) ?>"
                                                        width="<?= $option['width'] ?>" height="<?= $option['height'] ?>"></iframe>
                                            </div>
                                            <?php for ($slot = 0; $slot < $emptySlots; $slot++): ?>
                                                <div class="empty-slot" aria-hidden="true"></div>
                                            <?php endfor ?>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </figure>
                    <?php endforeach ?>
                </div>
            </section>
            <div class="workspace-divider" role="separator" tabindex="0" aria-label="Code pane width"
                 aria-orientation="vertical" aria-controls="code-pane" aria-valuemin="30"
                 aria-valuemax="65" aria-valuenow="40" hidden></div>
            <section class="widget-setup min-w-0" id="code-pane" aria-labelledby="widget-setup-title">
                <h2 id="widget-setup-title">Widget setup</h2>
                <div class="editor-shell rounded-lg border">
                    <div class="editor-files">
                        <div role="tablist" aria-label="Widget files" class="editor-tabs flex overflow-x-auto border-b" hidden>
                            <?php foreach ($sourceSections as $key => $section): ?>
                                <button type="button" role="tab" id="tab-<?= $key ?>" aria-controls="panel-<?= $key ?>"
                                        aria-selected="false" tabindex="-1" data-tab="<?= $key ?>"
                                        class="shrink-0 whitespace-nowrap px-3 py-2 text-sm font-medium">
                                    <?= htmlspecialchars($section['label']) ?>
                                </button>
                            <?php endforeach ?>
                        </div>
                        <?php foreach ($sourceSections as $key => $section): ?>
                            <section class="editor-panel p-2" id="panel-<?= $key ?>" role="tabpanel" aria-labelledby="tab-<?= $key ?>" tabindex="0">
                                <h3 class="editor-fallback-heading"><?= htmlspecialchars($section['label']) ?></h3>
                                <?php if (!empty($section['note'])): ?>
                                    <p class="text-sm"><?= htmlspecialchars($section['note']) ?></p>
                                <?php endif ?>
                                <?php foreach ($section['files'] as $filename => $source): ?>
                                    <?php
                                    $sourceId = 'source-' . ++$sourceIndex;
                                    $editor = match ($filename) {
                                        'transform.js' => 'transform',
                                        'settings.yml', 'Sample settings.yml' => 'settings',
                                        default => $section['editor'] ?? null,
                                    };
                                    $canSave = $editor !== null && $source !== false && isset($savePaths[$filename])
                                        && canSavePreviewFile($root, $savePaths[$filename]);
                                    ?>
                                    <div class="source-file flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-2 text-sm">
                                        <code><?= htmlspecialchars($filename) ?></code>
                                        <?php if ($source !== false): ?>
                                            <div class="ml-auto flex flex-wrap items-center gap-2">
                                                <?php if ($editor !== null): ?>
                                                    <button type="button" data-diff aria-pressed="false" hidden>Show changes</button>
                                                    <button type="button" data-reset="<?= $sourceId ?>" aria-label="Reset <?= htmlspecialchars($filename) ?>" hidden>Reset</button>
                                                <?php endif ?>
                                                <button type="button" data-copy="<?= $sourceId ?>" aria-label="Copy <?= htmlspecialchars($filename) ?>">Copy</button>
                                                <?php if ($canSave): ?>
                                                    <button type="button" data-save="<?= $sourceId ?>" hidden disabled>Save to repo</button>
                                                    <button type="button" data-reload="<?= $sourceId ?>" hidden>Discard draft and reload</button>
                                                <?php endif ?>
                                                <span data-copy-status role="status"></span>
                                            </div>
                                        <?php endif ?>
                                    </div>
                                    <?php if ($canSave): ?>
                                        <p data-save-status="<?= $sourceId ?>" role="status" class="text-sm" hidden></p>
                                    <?php endif ?>
                                    <?php if ($source === false): ?>
                                        <p>Could not read this file.</p>
                                    <?php elseif ($editor !== null): ?>
                                        <textarea id="<?= $sourceId ?>" class="draft-editor" rows="<?= $editor === 'blade' ? 14 : 8 ?>"
                                                  aria-label="<?= htmlspecialchars($filename) ?>" spellcheck="false" autocomplete="off" wrap="off"
                                                  data-editor="<?= $editor ?>" data-file="<?= htmlspecialchars($pluginKey . '/' . $filename) ?>"
                                                  <?php if ($canSave): ?>
                                                      data-save-url="<?= htmlspecialchars($saveUrl) ?>" data-filename="<?= htmlspecialchars($filename) ?>"
                                                      data-revision="<?= hash('sha256', $source) ?>"
                                                  <?php endif ?>><?=
                                            "\n" . htmlspecialchars($source)
                                        ?></textarea>
                                    <?php else: ?>
                                        <pre tabindex="0" aria-label="<?= htmlspecialchars($filename) ?>"><code id="<?= $sourceId ?>"><?= htmlspecialchars($source) ?></code></pre>
                                    <?php endif ?>
                                <?php endforeach ?>
                            </section>
                        <?php endforeach ?>
                    </div>
                    <footer class="editor-status flex flex-wrap items-baseline justify-between gap-x-3 border-t px-3 py-2 text-xs">
                        <span id="draft-status" role="status">Preview up to date</span>
                        <span>Reload clears drafts</span>
                    </footer>
                </div>
            </section>
        </div>
        <?php endif ?>
        </div>
    </main>
    <?php if ($canManagePlugins): ?>
        <dialog id="plugin-manager" aria-labelledby="plugin-dialog-title" aria-describedby="plugin-description">
            <form id="plugin-operation">
                <h2 id="plugin-dialog-title"></h2>
                <p id="plugin-description"></p>
                <div id="plugin-name-field" hidden>
                    <label for="plugin-name">Plugin name</label>
                    <input id="plugin-name" maxlength="100" autocomplete="off" required>
                    <p id="plugin-folder"></p>
                </div>
                <p id="plugin-feedback" role="status" hidden></p>
                <div class="plugin-dialog-footer">
                    <button type="button" id="plugin-cancel">Cancel</button>
                    <button type="submit" id="plugin-submit" hidden></button>
                </div>
            </form>
        </dialog>
        <script src="/plugin-manager.js" defer></script>
    <?php endif ?>
    <?php if ($hasPlugin && $hasEditorAssets): ?>
        <script src="?asset=editor.js&amp;v=<?= $editorVersion ?>"></script>
    <?php endif ?>
    <script>
        let codeEditor;
        const themeToggle = document.querySelector('.theme-toggle');
        function applyTheme(theme) {
            document.documentElement.dataset.theme = theme;
            const dark = theme === 'dark';
            themeToggle.setAttribute('aria-pressed', String(dark));
            codeEditor?.setDarkMode?.(dark);
        }

        applyTheme(document.documentElement.dataset.theme);
        themeToggle.hidden = false;
        themeToggle.addEventListener('click', () => {
            savedTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            try {
                localStorage.setItem(themeStorageKey, savedTheme);
            } catch {}
            applyTheme(savedTheme);
        });
        systemTheme.addEventListener('change', event => {
            if (!['light', 'dark'].includes(savedTheme)) applyTheme(event.matches ? 'dark' : 'light');
        });
        <?php if ($hasPlugin): ?>
        const form = document.querySelector('#preview-settings');
        const plugin = document.querySelector('#plugin');
        const stateField = document.querySelector('#state-field');
        const state = stateField.querySelector('select');
        const size = document.querySelector('#size');
        const dimensions = document.querySelector('#dimensions');
        const displays = document.querySelector('.preview-displays');
        const setup = document.querySelector('.widget-setup');
        const files = setup.querySelector('.editor-files');
        const draftStatus = document.querySelector('#draft-status');
        const createEditor = window.createPreviewEditor;
        const supportedModes = createEditor?.supportedModes ?? ['blade', 'data'];
        codeEditor = createEditor?.(setup, document.querySelector('.workspace-divider'));
        const drafts = new Map();
        const saves = new Map();
        let previewRequest;
        let draftRequest;
        let draftTimer;
        const renderedDrafts = new Map();
        const frameLoads = new WeakMap();
        const initialLoads = new WeakMap();

        function prepareDraftFields(container) {
            container.querySelectorAll('textarea[data-file]').forEach(editor => {
                const draft = drafts.get(editor.dataset.file);
                if (draft) {
                    editor.defaultValue = draft.original;
                    if (editor.dataset.saveUrl) editor.dataset.revision = draft.revision;
                    editor.value = draft.value;
                }
                updateReset(editor);
                updateSave(editor);
                if (!createEditor || supportedModes.includes(editor.dataset.editor)) return;

                // Older editor bundles apply JSON linting to every non-Blade file.
                editor.removeAttribute('data-editor');
                const note = document.createElement('p');
                note.className = 'text-sm';
                note.textContent = 'Rebuild the preview container to enable syntax highlighting and Show changes for this file.';
                editor.before(note);
            });
        }

        prepareDraftFields(files);
        codeEditor?.activate();

        function settingsUrl() {
            const url = new URL(window.location.href);
            const settings = new URLSearchParams(new FormData(form));
            if (settings.get('compare') !== '1') settings.delete('compare');
            url.search = settings;
            return url;
        }

        function scaleFrames() {
            displays.querySelectorAll('.screen iframe').forEach(frame => {
                const width = frame.parentElement.getBoundingClientRect().width;
                frame.style.transform = `scale(${width / frame.width})`;
            });
        }

        const frameObserver = new ResizeObserver(scaleFrames);

        function observeFrames() {
            frameObserver.disconnect();
            displays.querySelectorAll('.screen').forEach(screen => frameObserver.observe(screen));
            scaleFrames();
        }

        function startFrameLoad(frame) {
            const display = frame.closest('.device-display');
            frameLoads.set(display, (frameLoads.get(display) ?? 0) + 1);
            display.setAttribute('aria-busy', 'true');

            return () => {
                const remaining = frameLoads.get(display) - 1;
                frameLoads.set(display, remaining);
                if (remaining === 0) display.removeAttribute('aria-busy');
            };
        }

        function waitForFrame(frame, signal) {
            return new Promise(resolve => {
                function done() {
                    frame.removeEventListener('load', done);
                    signal?.removeEventListener('abort', done);
                    resolve();
                }

                if (signal?.aborted) {
                    resolve();
                    return;
                }
                frame.addEventListener('load', done);
                signal?.addEventListener('abort', done);
            });
        }

        function watchInitialLoad(frame, signal) {
            const document = frame.contentDocument;
            if (document?.readyState === 'complete' && document.URL !== 'about:blank') return;

            const finish = startFrameLoad(frame);
            initialLoads.set(frame, waitForFrame(frame, signal).finally(finish));
        }

        function releaseDraft(frame) {
            const image = renderedDrafts.get(frame)?.image;
            if (image) URL.revokeObjectURL(image);
            renderedDrafts.delete(frame);
        }

        function showStatus(message, error = false, editor = null, location = null) {
            draftStatus.textContent = message;
            draftStatus.classList.toggle('draft-error', error);
            if (!editor || !location?.line || !codeEditor) return;

            const link = document.createElement('button');
            link.type = 'button';
            link.textContent = `${message} (line ${location.line})`;
            link.addEventListener('click', () => codeEditor.jumpTo(editor, location));
            draftStatus.replaceChildren(link);
        }

        function updateReset(editor) {
            const button = editor.closest('.editor-panel').querySelector(`[data-reset="${editor.id}"]`);
            button.hidden = editor.value === editor.defaultValue;
        }

        function updateSave(editor) {
            if (!editor.dataset.saveUrl) return;
            const save = saves.get(editor.dataset.file);
            const panel = editor.closest('.editor-panel');
            const button = panel.querySelector(`[data-save="${editor.id}"]`);
            const reload = panel.querySelector(`[data-reload="${editor.id}"]`);
            const status = panel.querySelector(`[data-save-status="${editor.id}"]`);
            button.hidden = false;
            button.disabled = Boolean(save?.pending || save?.conflict) || editor.value === editor.defaultValue;
            button.textContent = save?.pending ? 'Saving…' : 'Save to repo';
            reload.hidden = !save?.conflict;
            status.textContent = save?.message ?? '';
            status.hidden = !save?.message;
            status.classList.toggle('draft-error', Boolean(save?.error));
        }

        function visibleEditor(file) {
            return [...files.querySelectorAll('textarea[data-file]')].find(field => field.dataset.file === file);
        }

        async function saveDraft(editor) {
            const { file, filename, saveUrl } = editor.dataset;
            const draft = drafts.get(file);
            if (!draft || saves.get(file)?.pending) return;

            const save = { pending: true };
            saves.set(file, save);
            updateSave(editor);

            try {
                const response = await fetch(saveUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ file: filename, revision: draft.revision, content: draft.value }),
                });
                const result = await response.json().catch(() => ({}));
                if (!response.ok || !result.revision) {
                    save.conflict = response.status === 409;
                    throw new Error(result.error ?? 'Could not save the plugin file.');
                }

                const latest = drafts.get(file).value;
                if (latest === draft.value) drafts.delete(file);
                else drafts.set(file, { value: latest, original: draft.value, revision: result.revision });
                const visible = visibleEditor(file);
                if (visible) {
                    visible.defaultValue = draft.value;
                    visible.dataset.revision = result.revision;
                    visible.value = latest;
                    codeEditor?.updateBaseline?.(visible);
                    updateReset(visible);
                }
                save.message = latest === draft.value ? 'Saved to repo' : 'Saved to repo. You have newer edits.';

                const fixture = files.querySelector('textarea[data-editor="data"]')?.dataset.file;
                let refresh = false;
                for (const frame of displayedFrames()) {
                    if (frame.dataset.template !== file && fixture !== file) continue;
                    const url = new URL(frame.dataset.source ?? frame.src, window.location.href);
                    url.searchParams.set('revision', result.revision);
                    frame.dataset.source = url.href;
                    refresh = true;
                }
                if (previewRequest) {
                    refreshPreview(false);
                } else if (refresh) {
                    clearTimeout(draftTimer);
                    draftRequest?.abort();
                    renderDraft();
                }
            } catch (error) {
                save.error = true;
                save.message = error.message;
                const latest = drafts.get(file);
                if (latest?.value === latest?.original) drafts.delete(file);
            } finally {
                save.pending = false;
                const visible = visibleEditor(file);
                if (visible) updateSave(visible);
                document.dispatchEvent(new Event('plugin-drafts-change'));
            }
        }

        function displayedFrames() {
            return Array.from(displays.querySelectorAll('.screen iframe:not(.pending-frame)'));
        }

        async function renderFrame(frame, body, signal) {
            const source = frame.dataset.source ?? frame.getAttribute('src');
            const rendered = renderedDrafts.get(frame) ?? { source: frame.getAttribute('src') };
            if (source === rendered.source && body === rendered.body) {
                await initialLoads.get(frame);
                return;
            }

            const finish = startFrameLoad(frame);
            try {
                const options = body === undefined ? { signal, cache: 'no-store' } : {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body,
                    signal,
                };
                const response = await fetch(source, options);
                if (!response.ok) {
                    const details = await response.json().catch(() => ({}));
                    throw Object.assign(new Error(details.error ?? 'Preview could not render.'), {
                        editor: details.editor, line: details.line,
                    });
                }

                const raster = response.headers.get('Content-Type') === 'image/png';
                const output = raster ? await response.blob() : await response.text();
                if (signal.aborted) return;

                const next = frame.cloneNode(false);
                next.removeAttribute('src');
                next.classList.add('pending-frame');
                next.dataset.source = source;
                const image = raster ? URL.createObjectURL(output) : undefined;
                next.srcdoc = raster
                    ? `<!doctype html><meta charset="utf-8"><body style="margin:0"><img src="${image}" alt="Rendered widget" style="display:block"></body>`
                    : output;
                const loaded = waitForFrame(next, signal);
                frame.after(next);
                await loaded;
                if (signal.aborted) {
                    next.remove();
                    if (image) URL.revokeObjectURL(image);
                    return;
                }

                next.classList.remove('pending-frame');
                renderedDrafts.set(next, { source, body, image });
                frame.remove();
                releaseDraft(frame);
            } finally {
                finish();
            }
        }

        async function renderDraft() {
            const dataEditor = setup.querySelector('textarea[data-editor="data"]');
            const bladeEditor = setup.querySelector('textarea[data-editor="blade"]');
            const data = drafts.get(dataEditor?.dataset.file)?.value;
            codeEditor?.markBladeError(bladeEditor);
            const sampleError = data === undefined ? null : codeEditor?.checkSample(dataEditor);
            if (sampleError) {
                showStatus(sampleError.message, true, dataEditor, sampleError);
                return;
            }

            const request = new AbortController();
            draftRequest = request;
            showStatus('Rendering…');
            const frames = displayedFrames();
            const results = await Promise.allSettled(frames.map(frame => {
                const blade = drafts.get(frame.dataset.template)?.value;
                const body = blade === undefined && data === undefined ? undefined : JSON.stringify({ blade, data });
                return renderFrame(frame, body, request.signal);
            }));
            if (draftRequest !== request) return;
            draftRequest = undefined;
            if (request.signal.aborted) return;

            const failures = results.flatMap((result, index) => {
                if (result.status !== 'rejected') return [];
                const frame = frames[index];
                const details = result.reason;
                const editor = details.editor === 'data' ? dataEditor
                    : details.editor === 'blade' && frame.dataset.template === bladeEditor?.dataset.file ? bladeEditor : null;
                return [{ details, editor, frame }];
            });
            const failure = failures.find(item => item.editor && item.details.line) ?? failures[0];
            if (!failure) {
                showStatus('Preview up to date');
                return;
            }

            const { details, editor, frame } = failure;
            const label = frame.closest('.preview-tile').querySelector('.preview-tile-name')?.textContent;
            const message = details.message || 'Preview could not render.';
            if (editor && editor === bladeEditor) codeEditor?.markBladeError(editor, details);
            showStatus(label ? `${label}: ${message}` : message, true, editor, details);
        }

        setup.addEventListener('input', event => {
            const editor = event.target;
            if (!editor.matches('textarea[data-file]')) return;

            updateReset(editor);
            const { file, revision } = editor.dataset;
            const save = saves.get(file);
            const wasDraft = drafts.has(file);
            if (editor.value === editor.defaultValue && !save?.pending) drafts.delete(file);
            else drafts.set(file, { value: editor.value, original: editor.defaultValue, revision });
            if (save && !save.pending && !save.conflict) saves.delete(file);
            updateSave(editor);
            if (drafts.has(file) !== wasDraft) document.dispatchEvent(new Event('plugin-drafts-change'));

            if (editor.dataset.editor !== 'blade' && editor.dataset.editor !== 'data') return;

            clearTimeout(draftTimer);
            draftRequest?.abort();
            if (!previewRequest) draftTimer = setTimeout(renderDraft, 400);
        });

        async function refreshPreview(showLoading = true, url = settingsUrl()) {
            clearTimeout(draftTimer);
            draftRequest?.abort();
            previewRequest?.abort();
            const request = new AbortController();
            previewRequest = request;
            if (showLoading) {
                displays.setAttribute('aria-busy', 'true');
                showStatus('Rendering…');
            }

            try {
                const response = await fetch(url, { signal: request.signal, cache: 'no-store' });
                if (!response.ok) throw new Error('Preview request failed.');
                const markup = await response.text();
                if (request.signal.aborted) return;

                const page = new DOMParser().parseFromString(markup, 'text/html');
                const nextDisplays = page.querySelector('.preview-displays');
                const nextDimensions = page.querySelector('#dimensions');
                const nextFiles = page.querySelector('.editor-files');
                const nextPlugin = page.querySelector('#plugin');
                const nextState = page.querySelector('#state');
                const nextPluginValue = nextPlugin.value;
                const nextStateValue = nextState.value;
                if (nextPlugin.innerHTML !== plugin.innerHTML || nextPluginValue !== plugin.value) {
                    plugin.replaceChildren(...nextPlugin.childNodes);
                    plugin.value = nextPluginValue;
                    document.dispatchEvent(new Event('plugin-list-change'));
                }
                if (nextState.innerHTML !== state.innerHTML || nextStateValue !== state.value) {
                    state.replaceChildren(...nextState.childNodes);
                    state.value = nextStateValue;
                }
                stateField.hidden = page.querySelector('#state-field').hidden;
                dimensions.textContent = nextDimensions.textContent;
                dimensions.hidden = nextDimensions.hidden;

                const currentFrames = displayedFrames();
                const nextFrames = Array.from(nextDisplays.querySelectorAll('.screen iframe'));
                const modeMatches = displays.classList.contains('is-comparing') === nextDisplays.classList.contains('is-comparing');
                const sameLayouts = modeMatches && currentFrames.length === nextFrames.length
                    && currentFrames.every((frame, index) =>
                        frame.closest('[data-size]').dataset.size === nextFrames[index].closest('[data-size]').dataset.size
                    );
                if (sameLayouts) {
                    currentFrames.forEach((frame, index) => {
                        const next = nextFrames[index];
                        frame.dataset.source = next.getAttribute('src');
                        frame.dataset.template = next.dataset.template;
                        frame.title = next.title;
                    });
                    const nextCards = nextDisplays.querySelectorAll('[data-layout]');
                    displays.querySelectorAll('[data-layout]').forEach((card, index) => {
                        const next = nextCards[index];
                        card.href = next.getAttribute('href');
                        if (next.hasAttribute('aria-current')) card.setAttribute('aria-current', 'true');
                        else card.removeAttribute('aria-current');
                    });
                } else {
                    displays.className = nextDisplays.className;
                    nextFrames.forEach(frame => watchInitialLoad(frame, request.signal));
                    displays.replaceChildren(...nextDisplays.childNodes);
                    currentFrames.forEach(releaseDraft);
                    observeFrames();
                }

                codeEditor?.detach();
                prepareDraftFields(nextFiles);
                files.replaceChildren(...nextFiles.childNodes);
                codeEditor?.activate();
                history.replaceState(null, '', settingsUrl());
                renderDraft();
            } catch {
                if (!request.signal.aborted) window.location.assign(url);
            } finally {
                if (previewRequest === request) {
                    previewRequest = undefined;
                    displays.removeAttribute('aria-busy');
                }
            }
        }

        window.pluginPreview = {
            hasPendingSave: () => [...saves.values()].some(save => save.pending),
            hasDrafts: key => [...drafts.keys()].some(file => file.startsWith(key + '/')),
            async update(action, key, sample) {
                if (action === 'rename' || action === 'delete') {
                    const newKey = sample?.split('/')[0];
                    for (const entries of [drafts, saves]) {
                        for (const [file, value] of [...entries]) {
                            if (!file.startsWith(key + '/')) continue;
                            entries.delete(file);
                            if (action === 'rename') entries.set(newKey + file.slice(key.length), value);
                        }
                    }
                }
                const url = settingsUrl();
                if (action === 'create' || plugin.value === key) url.searchParams.set('sample', sample);
                await refreshPreview(true, url);
            },
        };

        document.addEventListener('change', event => {
            if (event.target.form !== form) return;

            if (event.target === plugin) {
                const states = Object.entries(JSON.parse(plugin.selectedOptions[0].dataset.states));
                state.replaceChildren(...states.map(([key, label]) => new Option(label, `${plugin.value}/${key}`)));
                stateField.hidden = states.length < 2;
            }
            refreshPreview();
        });

        displays.addEventListener('click', event => {
            const card = event.target.closest('[data-layout]');
            if (!card || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

            event.preventDefault();
            if (size.value === card.dataset.layout) return;
            size.value = card.dataset.layout;
            refreshPreview(Boolean(previewRequest));
        });

        form.addEventListener('submit', event => {
            event.preventDefault();
            refreshPreview();
        });

        observeFrames();
        displays.querySelectorAll('iframe').forEach(frame => watchInitialLoad(frame));

        setup.addEventListener('click', async event => {
            const save = event.target.closest('[data-save]');
            if (save) {
                await saveDraft(document.getElementById(save.dataset.save));
                return;
            }
            const reload = event.target.closest('[data-reload]');
            if (reload) {
                const file = document.getElementById(reload.dataset.reload).dataset.file;
                drafts.delete(file);
                saves.delete(file);
                document.dispatchEvent(new Event('plugin-drafts-change'));
                refreshPreview();
                return;
            }
            const reset = event.target.closest('[data-reset]');
            if (reset) {
                const editor = document.getElementById(reset.dataset.reset);
                if (!codeEditor?.reset(editor)) {
                    editor.value = editor.defaultValue;
                    editor.dispatchEvent(new Event('input', { bubbles: true }));
                    editor.focus();
                }
                return;
            }

            const button = event.target.closest('[data-copy]');
            if (!button) return;

            const code = document.getElementById(button.dataset.copy);
            const status = button.parentElement.querySelector('[data-copy-status]');
            try {
                const source = code instanceof HTMLTextAreaElement ? code.value : code.textContent;
                await navigator.clipboard.writeText(source);
                status.textContent = 'Copied';
            } catch {
                if (code instanceof HTMLTextAreaElement) {
                    if (!codeEditor?.selectText(code)) {
                        code.focus();
                        code.select();
                    }
                } else {
                    const range = document.createRange();
                    range.selectNodeContents(code);
                    const selection = window.getSelection();
                    selection.removeAllRanges();
                    selection.addRange(range);
                }
                status.textContent = 'Code selected. Press Ctrl+C or ⌘C to copy.';
            }
        });
        <?php endif ?>
    </script>
</body>
</html>
