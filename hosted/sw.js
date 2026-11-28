const prefix = 'larapaper-preview:' + self.registration.scope + ':';
const cacheName = prefix + 'BUILD_ID';
const assets = BUILD_ASSETS;

self.addEventListener('install', event => {
    event.waitUntil(caches.open(cacheName).then(cache =>
        cache.addAll(assets.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' }))),
    ));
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
        event.respondWith(caches.open(cacheName).then(cache => cache.match(new URL('index.html', self.registration.scope))));
        return;
    }
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(event.request)) ?? fetch(event.request)));
});
