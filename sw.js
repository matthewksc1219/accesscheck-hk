/* AccessCheck HK service worker：首次開啟需要網絡，之後快取基本檔案可離線重開 */
var CACHE = 'accesscheck-v1.0.0';
var ASSETS = ['./', 'index.html', 'styles.css', 'app.js', 'checker.js', 'i18n.js',
  'icon.svg', 'manifest.webmanifest', 'version.json'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== location.origin) return; /* 被檢網址抓取唔入快取 */
  if (url.pathname.endsWith('version.json')) {
    e.respondWith(fetch(e.request).catch(function () { return caches.match(e.request); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (hit) {
    return hit || fetch(e.request);
  }));
});
