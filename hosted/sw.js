const prefix = 'larapaper-preview:' + self.registration.scope + ':';
const cacheName = prefix + 'BUILD_ID';
const assets = BUILD_ASSETS;

async function refreshAssets() {
    const cache = await caches.open(cacheName);
    const requests = assets.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' }));
    // addAll is atomic: a failed download leaves the existing offline assets intact.
    await cache.addAll(requests);
    const urls = new Set(requests.map(request => request.url));
    await Promise.all((await cache.keys()).filter(request => !urls.has(request.url)).map(request => cache.delete(request)));
}

self.addEventListener('install', event => {
    event.waitUntil(refreshAssets());
});

self.addEventListener('message', event => {
    if (event.data?.type === 'ACTIVATE_UPDATE') {
        event.waitUntil(self.skipWaiting());
    } else if (event.data?.type === 'REFRESH_APP_CACHE' && event.ports[0]) {
        const port = event.ports[0];
        event.waitUntil(refreshAssets().then(
            () => port.postMessage({ ok: true }),
            () => port.postMessage({ ok: false, error: 'Could not refresh the offline cache. Check your connection and try again.' }),
        ));
    }
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
    if (event.request.mode === 'navigate') {
        event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(new URL('index.html', self.registration.scope))) ?? fetch(event.request)));
        return;
    }
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(event.request)) ?? fetch(event.request)));
});
