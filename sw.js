/* Mes recettes — garde l'appli sur le téléphone pour qu'elle s'ouvre instantanément, même sans réseau.
   À chaque ouverture, la nouvelle version (si elle existe) est téléchargée en arrière-plan
   et utilisée à l'ouverture suivante. Changer VERSION à chaque mise à jour du site. */
var VERSION = 'mes-recettes-3.2';
var FICHIERS = ['./', 'index.html', 'app.js', 'donnees.js', 'fetes.js', 'config.js', 'manifest.webmanifest',
  'icones/icone-192.png', 'icones/icone-512.png', 'icones/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FICHIERS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;   /* Google, recettes : jamais en cache */
  /* Page d'accueil (avec ou sans ?code=…, ?foyer=…) → toujours la même page en cache */
  var cle = req.mode === 'navigate' ? './' : req;
  var cache = caches.open(VERSION);
  var reseau = cache.then(function (c) {
    return fetch(req).then(function (rep) {
      if (rep && rep.ok && rep.type === 'basic') return c.put(cle, rep.clone()).then(function () { return rep; });
      return rep;
    });
  });
  e.waitUntil(reseau.catch(function () {}));
  e.respondWith(cache.then(function (c) { return c.match(cle, { ignoreSearch: req.mode === 'navigate' }); }).then(function (enCache) {
    return enCache || reseau;
  }));
});
