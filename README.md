# LaraPaper Plugins

Blade templates for a rolling family calendar, Google Photos, and Home Assistant, with a browser preview for the TRMNL OG display and its mashup slots.

## Hosted editor

GitHub Pages can serve the editor as an installable web app. Select **GitHub Actions** under the repository’s **Settings → Pages**, then run the **LaraPaper preview on Pages** workflow on `main`. The hosted editor runs PHP 8.4 and Laravel Blade in a browser worker, using the same sample data and display layouts as the Docker preview.

The first visit downloads the PHP runtime and starter plugins. After the offline cache is ready, the app and bundled sample images work without an internet connection. A recipe that references an external image still needs a connection to fetch it.

**Save in browser**, drafts, duplicates and states stay in this browser profile. From **Workspace**, use **Import ZIP** to add a LaraPaper Blade recipe or load the plugins from a workspace backup. If a name already exists, the imported plugin gets a numbered suffix. **Back up workspace** includes saved files and all sample states. The plugin menu’s **Export ZIP** produces a LaraPaper recipe with all saved sample states, which can also be imported back into a workspace. Save drafts you want to include, and keep a workspace backup when switching browsers or clearing site data. The Docker preview supports **Save to repo** and four-shade PNG capture.

To build and try the hosted app locally:

```sh
composer install
npm ci --prefix editor
npm run build --prefix editor
npm ci --prefix hosted
npm run build --prefix hosted
python -m http.server 8080 --directory hosted/dist
```

## Start the preview

With Docker Desktop or Docker Compose running, open a terminal in this repo and run:

```sh
docker compose up --build --watch preview
```

Open [http://localhost:8080](http://localhost:8080). Choose a plugin, a state if available, and a size. The screen and widget setup update as you change the selection. Edit Blade or Sample JSON in **Widget setup** to update the preview. Edit `transform.js` and `settings.yml` in their tabs to try changes and copy them into LaraPaper. The preview renders the Sample JSON payload. Use Ctrl+F or Cmd+F inside the editor to find text, and drag the divider to resize the panes. **Copy** copies the current draft and **Reset** restores the file. Drafts stay in the tab until you reload. To use live editing, open the preview at localhost. Refresh after editing a file on disk. Enable **TRMNL OG (2-bit)** to see a four-shade PNG captured at the selected viewport size. It uses LaraPaper’s four-grey palette and Floyd–Steinberg dithering for photos marked `image-dither` or `image--dither`. The preview uses local markup and fixtures. Check exact device and mashup settings in LaraPaper.

Keep the Compose Watch session running and use another terminal for `git pull`. Compose rebuilds the preview image when editor sources, npm dependencies, or the renderer build inputs change. The checkout is mounted into the preview, so PHP and plugin files are available as soon as they change. Refresh the browser to pick up changes when your drafts are saved.

The gutter marks edited lines and errors. **Show changes** compares the draft with the loaded file, including removed lines. Click an error with a source line in the editor footer to jump to it. The preview keeps the last successful render while you fix errors.

Use **Save to repo** in an edited tab to write that file to the local checkout. It works with existing Blade, sample JSON, JavaScript transform, and YAML settings files when you open the preview on localhost. Docker Compose gives the editor write access to `plugins/`. Review the saved edits with `git diff`, then commit and push them when ready. If the file has changed on disk since you started editing, use **Copy** to keep your draft, then select **Discard draft and reload** to open the current file.

Use **Open plugins** on the left rail or in the page header on narrow screens to open the sidebar. Select a plugin by name or by its coloured initial in the collapsed rail. The active plugin appears in the page header. Use the **⋯** menu to rename, duplicate, export or delete a plugin. The sidebar marks the current plugin and any plugins with unsaved drafts. The theme control is at the bottom. **New plugin** creates a Blade template, sample JSON, a JavaScript transform and YAML settings.

**Duplicate** opens a new copy of the saved plugin folder under `plugins/`, with all its sample states and files. Review the new folder with Git before committing.

**Export ZIP** downloads the saved Blade layouts, settings, transform and every saved JSON fixture under `fixtures/`. Import the ZIP into the hosted workspace to restore all sample states, including preview metadata. LaraPaper ignores the extra fixture files and uses its configured data strategy. Only include sample data that is safe to share. When exporting a static plugin without a transform or configured static data, the ZIP uses the current saved state or the first state for a plugin you haven't opened. Save your drafts before duplicating or exporting if you want to include those edits.

Use **State** in the Display toolbar to select a sample for the current plugin. **Add state** creates a fixture under the plugin’s `fixtures/` folder. Copy a saved state or start with blank JSON, then edit the new fixture in **Sample JSON**.

Select **Compare** in the Display toolbar to see all four layouts with the same fixture and rendering mode. Click a layout card to choose its Blade file in the editor. In **Single** view, choose the layout from **Size**. If sizes share a Blade file, its draft updates each of those sizes. A draft of a size-specific template updates its own layout, and sample JSON drafts update all four.

| Size | Preview area |
| --- | --- |
| Full screen | 800 × 480 px |
| Half vertical (left/right) | 385 × 460 px |
| Half horizontal (top/bottom) | 780 × 225 px |
| Quadrant | 385 × 225 px |

The device frame stays at the full 800 × 480 aspect ratio so you can see each widget in context. The smaller sizes use the landscape TRMNL OG slot dimensions with the default 10 px spacing. [TRMNL Framework layout tokens](https://trmnl.com/framework/docs/3.4/tokens#layout)

If the preview reports that Node.js could not start, rebuild and replace the running preview container from the repo folder.

```sh
docker compose up -d --build --force-recreate preview
```

The editor build installs Debian's system CA certificates. If `npm ci` still reports `UNABLE_TO_VERIFY_LEAF_SIGNATURE` on a network that inspects HTTPS, use the verified CA certificate for that network in PEM format. In PowerShell, set its path and include the Compose override for the build.

```powershell
$env:LARAPAPER_REGISTRY_CA = 'C:\path\to\trusted-ca.pem'
docker compose -f compose.yaml -f compose.registry-ca.yaml up --build --watch preview
```

Compose makes the CA available during the editor dependency install. npm verifies HTTPS using its standard trust store plus the supplied CA. The build leaves the certificate out of the preview image.

Docker includes the renderer and builds the editor. For the HTML preview outside Docker, use PHP 8.4+, mbstring, Composer, and Node.js 20+. Enable PHP’s zip extension if you want to export plugins.

```sh
composer install
npm ci --prefix editor
npm run build --prefix editor
php -S 127.0.0.1:8080 -t preview
```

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
