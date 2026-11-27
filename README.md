# LaraPaper Plugins

Blade templates for a rolling family calendar, Google Photos, and Home Assistant, with an 800 × 480 browser preview for the TRMNL OG display.

## Start the preview

With Docker Desktop or Docker Compose running, open a terminal in this repo and run:

```sh
docker compose up
```

Open [http://localhost:8080](http://localhost:8080). Choose a plugin and, when it has multiple samples, a state. Click **Preview**, then edit the corresponding `full.blade.php` and refresh to see your changes. Enable **4 greys** to see an approximation of the display's four shades. For the final crop and dithering, check the rendered image in LaraPaper on your device.

With PHP 8.4+, the mbstring extension, and Composer installed, you can also run:

```sh
composer install
php -S 127.0.0.1:8080 -t preview
```

## Plugin files

| Folder | Sample data |
| --- | --- |
| `plugins/family-calendar/` | A busy calendar and an empty calendar. `days` contains a `label` and an `events` list for each day. |
| `plugins/google-photos/` | A sample image and an empty album. `photo_url` points to the image. |
| `plugins/home-assistant/` | Example room readings. `sensors` contains a `label` and formatted `value` for each reading. |

Each plugin has a `full.blade.php` and a `fixtures/` directory. The preview discovers these files automatically and exposes the selected fixture as `$data`, with empty `$config` and `$size` set to `full`. Use plain Blade, HTML, and CSS in the preview. Check LaraPaper-specific components, polling, transforms, and the final rendering pipeline in LaraPaper.

To try a template on the NUC, paste its Blade into the **Full** layout of a test LaraPaper recipe. Use the matching sample JSON as static data, or configure the recipe with your source data. The photo fixture uses a local preview asset. Set `photo_url` to an image LaraPaper can access when testing that recipe on the NUC. Keep calendar URLs, album links, and Home Assistant credentials in your LaraPaper setup.

Sample photo by Ansel Adams, public domain. [U.S. Geological Survey](https://www.usgs.gov/media/images/ansel-adams-photo-snake-river-and-teton-range)
