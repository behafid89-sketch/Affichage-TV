/* Écran de télévision. JavaScript ES5 volontairement : lisible par les anciennes Smart TV. */
(function () {
  'use strict';
  var APERCU = location.search.indexOf('apercu') >= 0;
  var RYTHME = 5000;          // vérification des prix toutes les 5 secondes
  var racine = document.documentElement;
  var scene = $('scene'), carte = $('carte'), liste = $('liste'), legende = $('legende'), invitation = $('invitation');
  var cliches = [$('cliche-a'), $('cliche-b')], devant = 0;
  var donnees = null, build = null, scenes = [], nScene = -1, nPiece = 0, lignes = [];
  var minuterie, minuteriePoll, echecs = 0, demande = null, photos = {};
  // Le lent mouvement de la photo demande un navigateur assez récent pour rester fluide.
  var chrome = /Chrome\/(\d+)/.exec(navigator.userAgent), ANIME = !!chrome && +chrome[1] >= 63;

  function $(id) { return document.getElementById(id); }
  function el(balise, classe, texte) {
    var e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte != null) e.appendChild(document.createTextNode(texte));
    return e;
  }
  function classe(e, nom, oui) {
    var c = (' ' + e.className + ' ').replace(' ' + nom + ' ', ' ');
    e.className = (c + (oui ? nom : '')).replace(/^\s+|\s+$/g, '');
  }

  /* --- Taille : s'adapte même si la barre du navigateur reste affichée --- */
  function taille() {
    var w = window.innerWidth || racine.clientWidth, h = window.innerHeight || racine.clientHeight;
    racine.style.fontSize = Math.min(w / 19.2, h / 10.8) + 'px';
  }

  /* --- Photos : deux calques en fondu, chargées d'avance, réessayées après une coupure --- */
  function charger(id, suite) {
    if (!id || (photos[id] && photos[id].pret)) return suite && suite();
    var p = photos[id] || (photos[id] = { suites: [], essais: 0 });
    if (suite) p.suites.push(suite);
    if (p.image) return;
    (function lancer() {
      var i = p.image = new Image();
      i.onload = function () { p.pret = true; var l = p.suites; p.suites = []; for (var n = 0; n < l.length; n++) l[n](); };
      i.onerror = function () { if (++p.essais < 500) setTimeout(lancer, Math.min(60000, 3000 * p.essais)); };
      i.src = '/photo/' + id + '.jpg';
    })();
  }
  var voulue = null;
  function montrer(id, duree) {
    var jeton = voulue = {};
    if (!id || !(photos[id] && photos[id].pret)) poser(null, duree); // monogramme en attendant
    if (id) charger(id, function () { if (voulue === jeton) poser(id, duree); });
  }
  function poser(id, duree) {
    var avant = cliches[devant], c = cliches[devant = 1 - devant], f = c.firstChild;
    c.className = 'cliche' + (id ? '' : ' sans-photo');
    f.style.backgroundImage = id ? 'url(/photo/' + id + '.jpg)' : '';
    if (ANIME && id) {
      f.style.transition = 'none'; f.style.transform = 'scale(1)';
      f.offsetHeight; // applique le point de départ
      f.style.transition = 'transform ' + (duree + 2) + 's linear'; f.style.transform = 'scale(1.06)';
    } else { f.style.transition = 'none'; f.style.transform = 'none'; }
    classe(c, 'vu', true); classe(avant, 'vu', false);
  }

  /* --- Textes --- */
  function euros(c) { return Math.floor(c / 100) + ',' + ('0' + c % 100).slice(-2) + ' €'; }
  // Grand prix à la française : 28€90
  function prix(c) {
    var d = el('div', 'prix', String(Math.floor(c / 100))), s = el('span', 'sup');
    s.appendChild(el('span', 'euro', '€')); s.appendChild(el('span', 'cents', ('0' + c % 100).slice(-2)));
    d.appendChild(s); return d;
  }
  function texteUnite(u) { return u === 'kg' ? 'le kilo' : u === 'pièce' ? 'la pièce' : u === 'lot' ? 'le lot' : u === 'barquette' ? 'la barquette' : 'les ' + u; }
  function dateFr(s) {
    var m = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], a = s.split('-');
    return (+a[2] === 1 ? '1er' : +a[2]) + ' ' + m[a[1] - 1];
  }
  function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function ecrire(e, t) { vider(e); if (t) e.appendChild(document.createTextNode(t)); }

  /* --- Mise en scène : un rayon, une promotion, le rayon suivant... --- */
  function construire(d) {
    var avant = scenes[nScene], piece = avant && avant.produits && avant.produits[nPiece], i, j, k = 0, max = 8;
    clearTimeout(minuterie);
    donnees = d; scenes = [];
    for (i = 0; i < d.rayons.length; i++) {
      var l = d.rayons[i].produits, nb = Math.ceil(l.length / max);
      for (j = 0; j < nb; j++) scenes.push({ titre: d.rayons[i].nom, produits: l.slice(Math.round(j * l.length / nb), Math.round((j + 1) * l.length / nb)) });
      if (d.promos.length) scenes.push({ promo: d.promos[k++ % d.promos.length] });
    }
    while (k < d.promos.length) scenes.push({ promo: d.promos[k++] });
    ecrire($('message'), d.message); classe(scene, 'avec-message', !!d.message);
    classe(scene, 'pret', !!scenes.length);
    if (!scenes.length) { nScene = -1; ecrire($('attente-texte'), 'Ouverture de la carte dans un instant'); return; }
    // Après un changement de prix, on reste sur le même produit.
    nScene = 0; nPiece = 0;
    if (piece) for (i = 0; i < scenes.length; i++) if (scenes[i].produits && scenes[i].titre === avant.titre) {
      for (j = 0; j < scenes[i].produits.length; j++) if (scenes[i].produits[j].nom === piece.nom) { nScene = i; nPiece = j; }
    }
    jouerScene();
  }
  function jouerScene() {
    var s = scenes[nScene];
    classe(scene, 'mode-promo', !!s.promo); classe(scene, 'mode-rayon', !s.promo);
    if (s.promo) { jouerPromo(s.promo); return; }
    ecrire($('rayon'), s.titre); vider(liste); lignes = [];
    for (var i = 0; i < s.produits.length; i++) {
      var p = s.produits[i], r = el('div', 'ligne' + (p.ancien ? ' en-promo' : '') + (p.nom.length > 19 ? ' longue' : ''));
      r.appendChild(el('span', 'nom', p.nom));
      var v = el('span', 'valeur');
      if (p.ancien) v.appendChild(el('s', '', euros(p.ancien)));
      v.appendChild(document.createTextNode(euros(p.prix)));
      v.appendChild(el('small', '', p.unite === 'kg' ? '/kg' : p.unite === '100 g' ? '/100 g' : '/' + p.unite));
      r.appendChild(v); liste.appendChild(r); lignes.push(r);
    }
    jouerPiece();
  }
  function jouerPiece() {
    var s = scenes[nScene], p = s.produits[nPiece], duree = Math.max(5, donnees.duree_page / s.produits.length), i;
    for (i = 0; i < lignes.length; i++) classe(lignes[i], 'active', i === nPiece);
    montrer(p.photo, duree);
    classe(legende, 'vue', false);
    setTimeout(function () {
      if (scenes[nScene] !== s || s.produits[nPiece] !== p) return;
      vider(legende);
      legende.appendChild(el('h2', p.nom.length > 17 ? 'long' : '', p.nom));
      if (p.detail) legende.appendChild(el('p', '', p.detail));
      var t = el('div', 'tarif'); t.appendChild(prix(p.prix));
      var u = el('div', 'autour'); if (p.ancien) u.appendChild(el('s', '', euros(p.ancien))); u.appendChild(el('span', '', texteUnite(p.unite)));
      t.appendChild(u); legende.appendChild(t);
      classe(legende, 'vue', true);
    }, 500);
    mention(p.illustration);
    minuterie = setTimeout(suivante, duree * 1000);
    preparer();
  }
  function jouerPromo(o) {
    vider(invitation);
    invitation.appendChild(el('div', 'offre', 'L’offre de la maison'));
    invitation.appendChild(el('h2', o.titre.length > 18 ? 'long' : '', o.titre));
    if (o.detail) invitation.appendChild(el('p', '', o.detail));
    var t = el('div', 'tarif');
    if (o.ancien) t.appendChild(el('s', '', euros(o.ancien)));
    t.appendChild(prix(o.prix)); t.appendChild(el('div', 'unite', texteUnite(o.unite)));
    if (o.fin) t.appendChild(el('div', 'fin', 'Jusqu’au ' + dateFr(o.fin)));
    invitation.appendChild(t);
    montrer(o.photo, donnees.duree_promo);
    mention(o.illustration);
    minuterie = setTimeout(suivante, donnees.duree_promo * 1000);
    preparer();
  }
  function mention(oui) { $('mention').style.display = oui ? 'block' : 'none'; }
  function apres() {
    var s = scenes[nScene];
    if (s.produits && nPiece + 1 < s.produits.length) return [nScene, nPiece + 1];
    return [(nScene + 1) % scenes.length, 0];
  }
  function preparer() { // charge la photo suivante pendant que celle-ci est affichée
    var n = apres(), s = scenes[n[0]];
    charger(s.promo ? s.promo.photo : s.produits[n[1]].photo);
  }
  function suivante() {
    var n = apres(), meme = n[0] === nScene && scenes[nScene].produits;
    nScene = n[0]; nPiece = n[1];
    if (meme) jouerPiece(); else jouerScene();
  }

  /* --- Mémoire de secours --- */
  function garder(t) { try { localStorage.setItem('affichage', t); } catch (e) {} }
  function reprendre() { try { return JSON.parse(localStorage.getItem('affichage')); } catch (e) { return null; } }

  /* --- Mise à jour automatique --- */
  function pleinEcran() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function verifier() {
    clearTimeout(minuteriePoll);
    if (demande) return;
    var x = demande = new XMLHttpRequest(), fini = false;
    function terminer(ok) {
      if (fini) return;
      fini = true; clearTimeout(garde); demande = null;
      echecs = ok ? 0 : echecs + 1;
      $('coupure').style.display = echecs >= 6 ? 'block' : 'none';
      if (!donnees && echecs) {
        vider($('attente-texte')); $('attente-texte').appendChild(document.createTextNode('Connexion en cours…'));
      }
      minuteriePoll = setTimeout(verifier, ok ? RYTHME : Math.min(30000, 3000 * echecs));
    }
    var garde = setTimeout(function () { terminer(false); try { x.abort(); } catch (e) {} }, 20000);
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || fini) return;
      var d = null;
      if (x.status === 200) try { d = JSON.parse(x.responseText); } catch (e) {}
      if (!d || !d.v) return terminer(false);
      try {
        if (d.rayons && (!donnees || d.v !== donnees.v)) { construire(d); garder(x.responseText); }
      } finally { terminer(true); }
      if (build && build !== d.build) nouvelleVersion();
      build = build || d.build;
    };
    try {
      x.open('GET', '/api/tv?v=' + (donnees ? donnees.v : '') + '&plein=' + (pleinEcran() ? 1 : 0) + (APERCU ? '&apercu=1' : '') + '&t=' + new Date().getTime(), true);
      x.send();
    } catch (e) { terminer(false); }
  }
  // Recharger la page fait quitter le plein écran : on attend la nuit si besoin.
  function nouvelleVersion() {
    var h = new Date().getHours();
    if (!pleinEcran() || h < 6) location.reload();
  }

  /* --- Plein écran et veille --- */
  function demanderPlein() {
    var f = racine.requestFullscreen || racine.webkitRequestFullscreen || racine.webkitRequestFullScreen;
    $('aide-plein').style.display = 'none';
    if (!f || pleinEcran()) return;
    try { var p = f.call(racine); if (p && p['catch']) p['catch'](function () {}); } catch (e) {}
  }
  function resterAllume() {
    try { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(null, function () {}); } catch (e) {}
  }

  taille();
  window.addEventListener('resize', taille);
  window.addEventListener('online', function () { echecs = 0; verifier(); });
  document.addEventListener('visibilitychange', function () { resterAllume(); if (!document.hidden) verifier(); });
  if (!APERCU) {
    document.addEventListener('click', demanderPlein);
    document.addEventListener('keydown', function (e) { if (e.keyCode === 13 || e.keyCode === 32) demanderPlein(); });
    if (racine.requestFullscreen || racine.webkitRequestFullscreen) {
      $('aide-plein').style.display = 'block';
      setTimeout(function () { $('aide-plein').style.display = 'none'; }, 12000);
    }
  }
  resterAllume();
  var ancien = reprendre();
  if (ancien && ancien.rayons) try { construire(ancien); } catch (e) { donnees = null; }
  verifier();
  if ('serviceWorker' in navigator) try { navigator.serviceWorker.register('/tv-sw.js', { scope: '/tv' }).then(null, function () {}); } catch (e) {}
})();
