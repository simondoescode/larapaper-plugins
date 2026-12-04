# LaraPaper Studio

Licensed under the GNU General Public License v3.0 only. See [LICENSE](LICENSE).

**v1.0 release candidate** · [Open the editor](https://simondoescode.github.io/larapaper-plugins/) · [Getting started](docs/getting-started.md) · [Changelog](CHANGELOG.md)

A browser-first development workspace for LaraPaper Blade plugins. The original family calendar, Google Photos and Home Assistant plugins remain included alongside two new self-contained example recipes.

Blade templates for a rolling family calendar, Google Photos, and Home Assistant, with a browser preview for the TRMNL OG display and its mashup slots.

## Hosted editor

GitHub Pages can serve the editor as an installable web app. Select **GitHub Actions** under the repository’s **Settings → Pages**, then run the **LaraPaper preview on Pages** workflow on `main`. The hosted editor runs PHP 8.4 and Laravel Blade in a browser worker, using bundled sample data and all four TRMNL layouts.

The first visit downloads the PHP runtime and starter plugins. After the offline cache is ready, the app and bundled sample images work without an internet connection. A recipe that references an external image still needs a connection to fetch it.

**Save in browser**, drafts, duplicates and states stay in this browser profile. From **Workspace**, use **Import ZIP** to add a LaraPaper Blade recipe or load the plugins from a workspace backup. If a name already exists, the imported plugin gets a numbered suffix. **Back up workspace** includes saved files and all sample states. The plugin menu’s **Export ZIP** produces a LaraPaper recipe with all saved sample states, which can also be imported back into a workspace. Save drafts you want to include, and keep a workspace backup when switching browsers or clearing site data.

To build and try the hosted app locally:

```sh
composer install
npm ci --prefix editor
npm test --prefix editor
npm run build --prefix editor
npm ci --prefix hosted
npm test --prefix hosted
npm run build --prefix hosted
python -m http.server 8080 --directory hosted/dist
```

## Local folder workspaces

In browsers that support the File System Access API (such as desktop Chrome and Edge), open **Workspace → Open folder** and grant read/write access. Choose the repository root (the editor detects its `plugins/` directory), a directory containing plugin folders, or one plugin folder with `full.blade.php` and a `fixtures/` JSON state. **Create workspace folder** opens an empty folder you select or create in the system picker.

**Save to folder** writes directly to the selected files. Create, rename, duplicate, delete and import plugins in multi-plugin workspaces; a single-plugin folder supports editing, adding states and exporting. Use **Reload from disk** after changes in Git or another editor. Saves check for external changes before writing; conflicts preserve drafts. Multi-file operations are not transactional; keep a backup. Hidden files and unrelated directories are not removed. **Recent folders** remembers folder handles, but the browser may ask for permission again. **Close folder** returns to the separate browser workspace. Drafts are stored separately for each folder. Unsupported browsers can still import and export ZIPs.

## Using the editor

Open the published GitHub Pages app (or the locally served hosted build at [http://localhost:8080](http://localhost:8080)). Choose a plugin, sample state and layout. Edit Blade, Sample JSON, transform and settings in **Widget setup**. The browser preview renders the selected JSON payload. Use Ctrl+F or Cmd+F inside the editor to find text, and drag the divider to resize the panes. **Copy** copies the current draft and **Reset** restores the saved file. Save your files in the browser and use **Back up workspace** or **Export ZIP** to move your work elsewhere.

In **Display**, choose **2-bit e-ink** from Rendering with the TRMNL OG profile to simulate the four-shade e-ink output in any layout, including Compare. HTML is captured at native slot resolution and processed by ImageMagick WebAssembly in a dedicated browser worker using the original Docker renderer’s fixed four-shade palette, grayscale quantization and 2-bit grayscale PNG encoding. Floyd–Steinberg dithering is enabled for a slot only if its rendered template contains an image with class `image-dither` or `image--dither`. In Single view, **PNG** downloads the simulated slot image. If WASM cannot load or process the image, the approximate browser fallback is used and the editor displays a warning; fallback PNGs are regular browser PNGs. No native ImageMagick installation, screenshot server or Docker is required. The pinned WASM library and worker are bundled and cached for offline use after the PWA cache is ready. Remote images need CORS permission for capture; the HTML-to-image capture can differ from the original native Chromium screenshot (especially CSS, SVG and fonts). If capture fails, the editor keeps the HTML visible and shows a warning. Check final fidelity against LaraPaper or the physical device.

The gutter marks edited lines and errors. **Show changes** compares the draft with the loaded file, including removed lines. Click an error with a source line in the editor footer to jump to it. The preview keeps the last successful render while you fix errors.

Use **Open plugins** on the left rail or in the page header on narrow screens to open the sidebar. Select a plugin by name or by its coloured initial in the collapsed rail. The active plugin appears in the page header. Use the **⋯** menu to rename, duplicate, export or delete a plugin. The sidebar marks the current plugin and any plugins with unsaved drafts. The theme control is at the bottom. **New plugin** creates a Blade template, sample JSON, a JavaScript transform and YAML settings.

**Duplicate** opens a new copy of the saved plugin in the browser workspace, with all its sample states and files.

**Export ZIP** downloads the saved Blade layouts, settings, transform and every saved JSON fixture under `fixtures/`. Import the ZIP into the hosted workspace to restore all sample states, including preview metadata. LaraPaper ignores the extra fixture files and uses its configured data strategy. Only include sample data that is safe to share. When exporting a static plugin without a transform or configured static data, the ZIP uses the current saved state or the first state for a plugin you haven't opened. Save your drafts before duplicating or exporting if you want to include those edits.

Use **State** in the Display toolbar to select a sample for the current plugin. **Add state** creates a fixture under the plugin’s `fixtures/` folder. Copy a saved state or start with blank JSON, then edit the new fixture in **Sample JSON**.

Select **Compare** in the Display toolbar to see all four layouts with the same fixture and rendering mode. Click a layout card to choose its Blade file in the editor. In **Single** view, choose the layout from **Size**. If sizes share a Blade file, its draft updates each of those sizes. A draft of a size-specific template updates its own layout, and sample JSON drafts update all four.

| Size | Preview area |
| --- | --- |
| Full screen | 800 × 480 px |
| Half vertical (left/right) | 385 × 460 px |
| Half horizontal (top/bottom) | 780 × 225 px |
| Quadrant | 385 × 225 px |

With the OG profile, the device frame stays at the full 800 × 480 aspect ratio so you can see each widget in context. The smaller sizes use the landscape TRMNL OG slot dimensions with the default 10 px spacing. [TRMNL Framework layout tokens](https://trmnl.com/framework/docs/3.4/tokens#layout)


### Edit plugin settings visually

Open **Widget setup → Settings** to edit custom fields in the visual editor. Add, remove or reorder fields, edit names, keys, types, help text, defaults and common choice options, or use **Preview form** to try the configuration controls. Preview values are temporary. Switch to **YAML** for advanced properties and use the existing Save, Reset, Copy and Show changes actions. Both custom-field lists and full recipe mappings are supported. Unknown properties are retained; YAML formatting may be normalized by visual edits. Invalid YAML must be corrected in code mode. This is a configuration preview, not a full emulation of server-side form behavior.

### Fixtures, starter templates and version history

Choose **Add state** to copy saved sample data, duplicate the current JSON draft, start empty or import/paste JSON. Use **Rename** and **Delete** to manage the selected state; the last state cannot be deleted. In Playground, **Save as fixture** prepares transform output for review before creating a new state. Common secret keys and known test credentials are redacted where possible, but review all data before saving or sharing.

**New plugin** offers blank, calendar, weather, photo frame, metrics dashboard, bar chart and API-driven starters, with editable Blade, JSON, settings and JavaScript. Samples are offline; configure an actual endpoint yourself for the API example.

Use **History** in a file toolbar to compare stored versions side by side, restore as an unsaved draft or clear history. Browser/PWA history is stored in IndexedDB separately for each workspace or opened folder, with up to 20 versions per file, a 5 MB workspace budget and a 500,000-character per-version limit. Older versions may be evicted. The legacy local preview keeps history only for the session. History is not included in workspace ZIP backups; saved plugin files still are. History can contain private content from saved files.

### Validate a plugin and edit code

Open **Widget setup → Validate** to check the current sample JSON, YAML and custom field keys, JavaScript syntax and every supported Blade layout. The editor renders each layout with its draft and measures possible scroll overflow using a script-disabled frame. Overflow checks are advisory and may be unavailable when assets cannot load. The saved recipe export is smoke-tested for ZIP output; this does not guarantee that a particular LaraPaper server will accept it. Save drafts before exporting.

Use **Ctrl+Space** (or automatic completion while typing) for Blade directives, common TRMNL classes, fixture variables, transform helpers and custom fields. **Format** pretty-prints JSON, serializes valid YAML and reindents Blade/JavaScript using CodeMirror; it is not a full semantic formatter. **Docs** links to reference material.

The playground's **HTTP inspector** lists completed mock and live requests with status, method, duration and masked headers/query values. Expand a request to see a bounded response preview. Known secret JSON keys are masked, but response text and URL paths can still contain private information. Inspector records are session-only and can be cleared.

### Test a JavaScript transform

Open **Widget setup → Playground**. The editor reads the current transform.js and settings.yml drafts, including both custom-field-only and full recipe YAML formats. Fill in the generated test fields and edit the raw input JSON (the selected fixture is a starting point; many fixtures already contain transformed data). Field values are merged into `trmnl.plugin_settings.custom_fields_values`. Test values are in memory only, and are not written into plugin files or archives.

Use dummy credentials and mock any HTTP requests. For example, set the Home Assistant URL to `http://homeassistant.test:8123`, a dummy token, and entity IDs. In **Mock HTTP responses**, enter:

```json
{
  "http://homeassistant.test:8123/api/states": {
    "status": 200,
    "body": [{"entity_id":"sensor.temperature","state":"21","attributes":{"unit_of_measurement":"°C"}}]
  }
}
```

Choose **Run transform** to execute the draft's async `run(input)` function in an isolated worker. The playground displays console output, errors and returned JSON, and successful object results replace the display data temporarily for all layouts and 2-bit mode. **Use saved fixture** restores the normal fixture/draft preview; the output does not overwrite it. Copy the output JSON manually if you want to keep it. Mock mode times out after five seconds. The playground supports JavaScript transforms only.

To test actual API data, select **Live requests** and enter your API URL and test token in the generated fields, if required by the plugin. No separate origin configuration is required. Live transforms can send credentials and test data to any HTTP(S) destination, so run trusted code only. Live mode allows GET/HEAD only, omits browser cookies, refuses redirects and has a 30-second run timeout, 20-request limit and 2 MB response limit. It keeps the isolated worker's network blocked and brokers requests through the app. Browser CORS and local network permissions apply; some HTTP endpoints may need HTTPS. Do not use a public CORS proxy for private credentials. Switch back to mocks for offline testing. Verify actual polling and network behavior on LaraPaper.


## Plugin files

| Folder | Sample data |
| --- | --- |
| `plugins/family-calendar/` | A busy and an empty calendar using `IDX_0.ical` for parsed Google Calendar events and `IDX_1.hourly` for Open-Meteo. |
| `plugins/google-photos/` | A sample image and an empty album. `photo_url` points to the image. |
| `plugins/home-assistant/` | Example room readings. The transform produces the same `sensors` list from selected Home Assistant entities. |

Each plugin has a `full.blade.php` and a `fixtures/` directory. Add `half_vertical.blade.php`, `half_horizontal.blade.php`, or `quadrant.blade.php` alongside it for a dedicated layout. The preview falls back to `full.blade.php` when a size-specific file is missing or empty. Templates receive the selected fixture as `$data`, an empty `$config`, and the selected layout key as `$size`. Use plain Blade, HTML, and CSS in the preview. Check LaraPaper-specific components, polling, transforms, and the final rendering pipeline in LaraPaper.

**Widget setup** sits beside the display on wider screens and below it on narrow screens. It shows the Blade file in use, the selected JSON fixture, and any `settings.yml` or `transform.js`, `transform.php`, `transform.py`, or `transform.rb` files alongside the plugin. The local preview renders the JSON fixtures as the data payload. A fixture can supply `_preview.trmnl` for the local clock or device values.

To try a template on the NUC, paste its Blade into the matching layout of a test LaraPaper recipe. Use the matching sample JSON as static data, or configure the recipe with your source data. Keep calendar URLs, album links, and Home Assistant credentials in your LaraPaper setup.

### Family Calendar on LaraPaper

| Layout | Calendar content |
| --- | --- |
| Full | Today’s events, hourly forecast, and upcoming events. |
| Half vertical | Today’s events above the hourly forecast. |
| Half horizontal | Today’s events beside the hourly forecast. |
| Quadrant | Up to two of today’s events, a count of additional events, and the hourly forecast. |

- **Import as a new recipe.** Zip `settings.yml` and `full.blade.php` from `plugins/family-calendar/` together at the root of the ZIP and import it into LaraPaper. Enter your Google Calendar **Secret address in iCal format** in the recipe’s **Google Calendar iCal URL** field. [Find the address in Google Calendar](https://support.google.com/calendar/answer/37648?hl=en)
- **Update an existing recipe.** Use **Blade** markup with the template in **Full** and leave the other layout tabs empty. Set **Data Strategy** to **Polling** with **GET**. In **Polling URL**, use your secret calendar URL on the first line and the Open-Meteo URL from `settings.yml` on the second. Turn on **Remove bleed margin** and leave **Dark Mode** off.

The local **Busy Week** and **Empty Week** samples use synthetic calendar and weather data. The preview clock is fixed to 27 November 2026 so the same events and forecast stay visible as time passes. LaraPaper uses the live render date.

### Google Photos on LaraPaper

1. Set the recipe to **Blade** and **Static**. Paste `plugins/google-photos/full.blade.php` into the full layout.
2. Paste `plugins/google-photos/settings.yml` into the recipe’s custom fields YAML editor, save, then enter your shared album link in **Google Photos album URL**.
3. With `TRANSFORM_PROVIDER=local` set on LaraPaper, add a **JavaScript** transform and paste `plugins/google-photos/transform.js`.
4. Save and select **Run transform now**. The transform chooses a photo and stores its URL as `photo_url`.

The local Google Photos preview uses a sample image and an empty album fixture.

Sample photo by Ansel Adams, public domain. [U.S. Geological Survey](https://www.usgs.gov/media/images/ansel-adams-photo-snake-river-and-teton-range)

### Home Assistant on LaraPaper

1. Create a recipe with **Blade** markup and the **Static** data strategy. Paste `plugins/home-assistant/full.blade.php` into the full layout.
2. Paste `plugins/home-assistant/settings.yml` into the recipe’s custom fields YAML editor and save.
3. Enter the Home Assistant URL reachable from LaraPaper. Use the NUC’s LAN address and Home Assistant port when both services run on the same NUC in separate containers.
4. In Home Assistant, open your profile’s **Security** tab and create a **Long-Lived Access Token** named `LaraPaper`. Paste it into the access token field in the live LaraPaper recipe.
5. In Home Assistant, open **Developer tools → States** to find the entity IDs. Enter one entity ID per line in display order. To override an entity’s display name, use `sensor.example_temperature | Living room`.
6. With `TRANSFORM_PROVIDER=local` configured on LaraPaper, add a **JavaScript** transform, paste `plugins/home-assistant/transform.js`, and save. Select **Run transform now** and check the recipe preview.

The transform fetches the Home Assistant state list in one request and returns only the selected readings, in order. Missing or unavailable entities appear as **Unavailable**. The template shows up to 20 readings on a full screen, up to 12 in either half, and up to 8 in a quadrant. Extra readings are counted below the grid. If the transform reports HTTP 401 or 403, check the token and its Home Assistant account. If the request times out, check that the LAN address is reachable from the LaraPaper container.

Keep the token in your live LaraPaper recipe. The repository and preview use sample values. [Home Assistant authentication](https://www.home-assistant.io/docs/authentication/)

### Display profiles and render comparison

Choose a **Device** resolution, orientation and grayscale depth (1, 2 or 4 bits) in Display. The OG profile preserves the original 800 × 480 slot geometry; other profiles are generic test canvases with the same 10 px layout insets and gaps, not certified hardware profiles. They change the browser viewport, not the plugin's layout key or server configuration. **Rendering** switches between HTML, grayscale, e-ink and comparison. Compare renders uses the same browser capture for original, grayscale and processed output. **Overflow** highlights element bounding boxes extending past the slot and reports affected edges; intentional inner clipping is respected where detectable. CSS effects, pseudo-elements and text-only overflow may escape detection. The inspection frame disables scripts. Native ImageMagick parity tests use the retired Docker command on synthetic PNGs when `IMAGEMAGICK_BIN` is available (CI enables it), and report color-gradient pixel differences; different ImageMagick builds and browser capture vs Chromium screenshots can still differ.

### Plugin testing and visual regression

Choose **Test** in Display. Select synthetic data scenarios and optionally include up to ten saved fixture states. The suite sends the current draft Blade/shared markup and temporary fixture payloads through the real preview renderer for all four layout keys. The current fixture may be the applied transform output. Inspect successful cases to capture an e-ink screenshot with overflow inspection using the selected device profile. Save an explicit screenshot baseline, rerun after edits, and view baseline/current/difference images with changed pixel counts and adjustable tolerance. Baselines are local IndexedDB records scoped to the folder/browser workspace, fixture, scenario, UTC time, layout and dimensions/depth; they are not in exported recipes. No fallback image is accepted as a baseline. Use the selected payload in Display without changing saved fixtures. Date simulation overrides `_preview.trmnl.system.timestamp_utc` in UTC; it does not freeze native PHP/JS clocks, change event timestamps or execute APIs. Synthetic API error scenarios test error-shaped data only. Render success is not a visual assertion; only inspected screenshots are compared, and remote images may fail capture because of CORS.

Use **Export test pack** to download the selected fixture data, scenarios, simulated time and saved visual baselines as JSON. **Import test pack** loads its fixtures into the current testing session and remaps baseline keys to those imported states. Imported fixture data does not overwrite workspace files. Packs can contain image data and may be large; review them before sharing.

### Productivity tools

Open the command palette with Ctrl/Command+K or the toolbar icon. Search workspace source files with Ctrl/Command+Shift+F; results include unsaved drafts and jump to the corresponding plugin, fixture, layout and line. Literal replacements create drafts only and require confirmation; save each file individually. Search indexes recognized Blade layouts, shared markup, transforms, settings and JSON fixtures, bounded to 1,000 files/8 MB; partial searches disable bulk replacement. Plugin tabs retain the last visited fixture, layout and source section during the session, and show a dot for unsaved drafts. Closing a tab does not discard changes. The Blade/Shared Assets button imports images and WOFF/WOFF2 fonts (200 KB each, 30 assets/3 MB per plugin) into local IndexedDB and inserts self-contained data URLs or font-face CSS. Imported assets themselves are not exported; inserted markup is. Large embedded images count toward existing draft and recipe size limits.

## Release readiness

The first-run guide can be reopened with the Help icon or command palette. New browser workspaces include the Daily Brief and Energy Dashboard examples, each with two fixtures. Existing browser workspaces are not overwritten. See the [release checklist](docs/release-checklist.md) before publishing a v1.0 tag. CI checks example renders and runs a hosted production smoke test. The repository has no declared distribution licence; choose one explicitly before broader redistribution.

### Stability and performance

Display settings groups device, orientation, depth and overflow controls; fixture management lives in the state menu. ImageMagick captures reuse a bounded, idle-evicted worker, and cancelled queued PHP requests are skipped. Offline status is shown explicitly. See the [stability audit](docs/stability-audit.md) for changes, measurement plan and outstanding manual checks.

### Studio workbench

LaraPaper Studio introduces Paper Light and Midnight Ink, a compact activity rail and file explorer, a status bar, saved layout preferences, focus modes and dedicated mobile Files / Code / Preview navigation. See the [Studio design system](docs/studio-design-system.md) for the design tokens and subsequent workbench iterations.

Studio file tabs now span plugins and restore per workspace, with independent plugin/fixture folder expansion, breadcrumbs and duplicate filename disambiguation. Closing a tab does not discard its draft.

The activity rail now groups navigation into Files, Search and Build. Build keeps Components, Assets and Data together in one tabbed panel; Validate, Transform and Tests stay in the developer panel. Desktop and mobile use the same groups, and the sidebar keeps a consistent width while switching views.

The bottom developer panel provides Problems, render Output, Transform and Test Results, with adjustable height, collapse and maximize controls. The active editor file remains selected.

The display canvas includes fit/25–200% zoom, native pixel rulers, optional 10 px guides, raster pixel inspection and grayscale distribution/estimated darkness. Pixel analysis uses the actual preview PNG, not a physical hardware model.

Studio settings exposes theme, density, layout reset and keyboard shortcuts. Use Ctrl/Command+P to quick-open files. Production CI includes visual-review screenshots of public example plugins.

Hosted Studio now builds an offline TRMNL 3.4.7 CSS/font bundle, with upstream notices and lazy decompression. Earlier versions remain online-only. See [framework compatibility](docs/framework-compatibility.md).

### Blade debugger

Problems now displays render stage, exception class, mapped source location and compiled PHP line when available. Expand source context or jump to the source; ambiguous Blade mappings remain explicitly unmapped. Output includes a searchable plain-text HTML snapshot from the last successful current render (up to 250,000 characters per layout). This is a diagnostic inspector, not an interactive PHP step debugger; it does not expose compiled PHP, execute inspected markup or persist snapshots. Framework/quantization timing and final DOM inspection are future profiler work.
