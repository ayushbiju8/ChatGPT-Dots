'use strict';
// No API requests or private responses are cached.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response('Gideon is offline. Wake your laptop and check your private connection.',{headers:{'Content-Type':'text/plain; charset=utf-8'}})));
});
