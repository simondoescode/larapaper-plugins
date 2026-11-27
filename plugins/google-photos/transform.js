async function run(input) {
  const fields = input?.trmnl?.plugin_settings?.custom_fields_values ?? {};
  const albumUrl = fields.album_url?.trim();

  if (!albumUrl) {
    throw new Error("Set the Google Photos album URL in the recipe settings.");
  }

  const response = await fetch(albumUrl);

  if (!response.ok) {
    throw new Error("Google Photos HTTP " + response.status);
  }

  const html = (await response.text())
    .replace(/\\u002f/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&");

  const pattern =
    /https:\/\/lh[3-6]\.googleusercontent\.com\/(?:pw\/|p\/)?[A-Za-z0-9_-]{35,}/g;

  const photos = [...new Set(html.match(pattern) || [])];

  console.log("Photos found:", photos.length);

  if (photos.length === 0) {
    throw new Error(
      "No photos found in album HTML (" + html.length + " characters)"
    );
  }

  const photo = photos[Math.floor(Math.random() * photos.length)];

  return {
    photo_url: photo + "=w1200",
    photo_count: photos.length
  };
}
