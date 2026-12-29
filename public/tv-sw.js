/* Permet à /tv de se rouvrir même sans Internet, avec les derniers prix et photos. ES5 volontairement. */
var CACHE = 'tv-46';
var BASE = ['/tv', '/coucher-1.jpg', '/socle.svg', '/actuel.css', '/actuel.js', '/tv-ancien', '/tv.css', '/modeles.css', '/tv.js', '/logo-or.png', '/noir.jpg', '/ardoise.jpg', '/craie.png', '/couteau.svg', '/halal.png', '/faisceau.png', '/logo-grand.png', '/marcellus.ttf', '/abril.woff2', '/hanken.ttf', '/icon.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function reseau(req, cle) {
  return fetch(req).then(function (r) {
    // X-Affichage distingue notre page de l'écran d'attente de l'hébergeur.
    if (r.ok && r.headers.get('X-Affichage')) {
      var copie = r.clone();
      caches.open(CACHE).then(function (c) {
        c.put(cle, copie).then(function () { return c.keys(); }).then(function (l) {
          var p = l.filter(function (k) { return k.url.indexOf('/photo/') > 0; });
          for (var i = 0; i < p.length - 150; i++) c['delete'](p[i]);
        })['catch'](function () {});
      });
      return r;
    }
    throw new Error('indisponible');
  });
}
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  var photo = u.pathname.indexOf('/photo/') === 0;
  if (!photo && BASE.indexOf(u.pathname) < 0) return;
  var cle = u.pathname, version = u.search.indexOf('?b=') === 0;
  // Un fichier numéroté ne change jamais : la copie exacte suffit ; sinon le réseau, et en secours l'ancienne copie
  if (version) { cle += u.search; e.respondWith(caches.match(cle).then(function (g) { return g || reseau(e.request, cle)['catch'](function () { return caches.match(u.pathname).then(function (a) { return a || fetch(e.request); }); }); })); return; }
  e.respondWith(caches.match(cle).then(function (garde) {
    if (photo && garde) return garde;
    if (!garde) return reseau(e.request, cle)['catch'](function () { return fetch(e.request); });
    return new Promise(function (ok) {
      var t = setTimeout(function () { ok(garde); }, 12000);
      reseau(e.request, cle).then(function (r) { clearTimeout(t); ok(r); }, function () { clearTimeout(t); ok(garde); });
    });
  }));
});
