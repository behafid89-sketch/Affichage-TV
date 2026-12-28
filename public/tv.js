/* Écran de télévision. JavaScript ES5 volontairement : lisible par les anciennes Smart TV. */
(function () {
  'use strict';
  var APERCU = location.search.indexOf('apercu') >= 0;
  var RYTHME = 5000;          // vérification des prix toutes les 5 secondes
  var racine = document.documentElement;
  var scene = $('scene');
  var plans = [$('plan-a'), $('plan-b')], devant = 0;
  var donnees = null, build = null, scenes = [], nScene = -1;
  var minuterie, minuteriePoll, echecs = 0, demande = null, photos = {};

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

  /* --- Photos : chargées d'avance, réessayées après une coupure --- */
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
  // Une arche : la porte bleue reste fermée tant que la photo n'est pas là.
  function arche(id) {
    var a = el('div', 'arche'), f = el('div', 'photo');
    a.appendChild(f); a.appendChild(el('div', 'cadre'));
    if (id) charger(id, function () { f.style.backgroundImage = 'url(/photo/' + id + '.jpg)'; });
    return a;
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

  /* --- Mise en scène : un rayon, une offre, le rayon suivant... --- */
  function construire(d) {
    var avant = scenes[nScene], i, j, k = 0, max = 4;
    clearTimeout(minuterie);
    donnees = d; scenes = [];
    for (i = 0; i < d.rayons.length; i++) {
      var l = d.rayons[i].produits, nb = Math.ceil(l.length / max);
      for (j = 0; j < nb; j++) scenes.push({ cle: d.rayons[i].nom + j, titre: d.rayons[i].nom, page: j, pages: nb, produits: l.slice(Math.round(j * l.length / nb), Math.round((j + 1) * l.length / nb)) });
      if (d.promos.length) scenes.push({ cle: 'promo' + k % d.promos.length, promo: d.promos[k++ % d.promos.length] });
    }
    while (k < d.promos.length) scenes.push({ cle: 'promo' + k, promo: d.promos[k++] });
    ecrire($('message'), d.message); classe(scene, 'avec-message', !!d.message);
    classe(scene, 'pret', !!scenes.length);
    if (!scenes.length) { nScene = -1; ecrire($('attente-texte'), 'Ouverture dans un instant'); return; }
    nScene = 0; // après un changement de prix, on reste sur la même page
    if (avant) for (i = 0; i < scenes.length; i++) if (scenes[i].cle === avant.cle) { nScene = i; break; }
    jouer();
  }
  function tarif(p, barre) {
    var t = el('div', 'tarif');
    if (barre && p.ancien) t.appendChild(el('s', '', euros(p.ancien)));
    t.appendChild(prix(p.prix));
    return t;
  }
  function pageRayon(s) {
    var n = s.produits.length, p = el('div', 'rayon nb' + n), i, ia = false;
    var q = el('div', 'plaque'); q.appendChild(el('span', '', s.titre)); p.appendChild(q);
    if (s.pages > 1) {
      var pts = el('div', 'reperes');
      for (i = 0; i < s.pages; i++) pts.appendChild(el('i', i === s.page ? 'ici' : ''));
      p.appendChild(pts);
    }
    for (i = 0; i < n; i++) {
      var x = s.produits[i], c = el('div', 'produit' + (x.ancien ? ' en-promo' : ''));
      if (x.illustration) ia = true;
      c.appendChild(arche(x.photo));
      c.appendChild(el('h2', x.nom.length > 20 ? 'tres-long' : x.nom.length > 14 ? 'long' : '', x.nom));
      c.appendChild(tarif(x));
      var u = el('div', 'unite', texteUnite(x.unite) + (x.ancien ? ' au lieu de ' : x.detail ? ', ' + x.detail : ''));
      if (x.ancien) u.appendChild(el('s', '', euros(x.ancien)));
      c.appendChild(u);
      p.appendChild(c);
    }
    return { noeud: p, ia: ia };
  }
  function pagePromo(o) {
    var p = el('div', 'offre'), t = el('div', 'texte');
    p.appendChild(arche(o.photo));
    t.appendChild(el('div', 'titre', 'L’offre du moment'));
    t.appendChild(el('h2', o.titre.length > 18 ? 'long' : '', o.titre));
    if (o.detail) t.appendChild(el('p', '', o.detail));
    var b = el('div', 'bas'); b.appendChild(tarif(o, true));
    b.appendChild(el('div', 'unite', texteUnite(o.unite) + (o.fin ? ', jusqu’au ' + dateFr(o.fin) : '')));
    t.appendChild(b); p.appendChild(t);
    return { noeud: p, ia: o.illustration };
  }
  function jouer() {
    var s = scenes[nScene], page = s.promo ? pagePromo(s.promo) : pageRayon(s), avant = plans[devant];
    devant = 1 - devant;
    vider(plans[devant]); plans[devant].appendChild(page.noeud);
    classe(plans[devant], 'vu', true); classe(avant, 'vu', false);
    $('mention').style.display = page.ia ? 'block' : 'none';
    minuterie = setTimeout(suivante, (s.promo ? donnees.duree_promo : donnees.duree_page) * 1000);
    // Charge les photos de la page suivante pendant que celle-ci est affichée.
    var n = scenes[(nScene + 1) % scenes.length], l = n.promo ? [n.promo] : n.produits;
    for (var i = 0; i < l.length; i++) charger(l[i].photo);
  }
  function suivante() {
    if (scenes.length < 2) { minuterie = setTimeout(suivante, 10000); return; }
    nScene = (nScene + 1) % scenes.length; jouer();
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
