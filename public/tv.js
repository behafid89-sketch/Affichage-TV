/* Écran de télévision. JavaScript ES5 volontairement : lisible par les anciennes Smart TV. */
(function () {
  'use strict';
  var APERCU = location.search.indexOf('apercu') >= 0;
  var RYTHME = 5000;          // vérification des prix toutes les 5 secondes
  var racine = document.documentElement;
  var scene = $('scene'), etal = $('etal'), zonePromos = $('promos');
  var donnees = null, build = null, pages = [], nPage = -1, nPromo = -1;
  var minuteriePage, minuteriePromo, minuteriePoll, echecs = 0, demande = null, changer = null;
  var depart = new Date().getTime(), photos = {};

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

  /* --- Photos : affichées seulement une fois chargées, réessayées après une coupure --- */
  function mettrePhoto(e, id) {
    if (!id) { classe(e, 'vide', true); return; }
    var url = '/photo/' + id + '.jpg';
    if (photos[id]) { e.style.backgroundImage = 'url(' + url + ')'; return; }
    classe(e, 'vide', true);
    var essais = 0;
    (function charger() {
      var i = new Image();
      i.onload = function () { photos[id] = true; classe(e, 'vide', false); e.style.backgroundImage = 'url(' + url + ')'; };
      i.onerror = function () {
        // Un élément retiré de l'écran n'a plus besoin de sa photo.
        if (++essais < 500 && document.body.contains(e)) setTimeout(charger, Math.min(60000, 3000 * essais));
      };
      i.src = url;
    })();
  }

  function prix(c) {
    var d = el('div', 'prix', Math.floor(c / 100) + ',' + ('0' + c % 100).slice(-2));
    d.appendChild(el('small', '', '€'));
    return d;
  }
  function texteUnite(u) { return u === 'kg' ? 'le kg' : u === 'pièce' ? 'la pièce' : u === 'lot' ? 'le lot' : u === 'barquette' ? 'la barquette' : 'les ' + u; }
  function texteAncien(c) { return Math.floor(c / 100) + ',' + ('0' + c % 100).slice(-2) + ' €'; }

  /* --- Construction de l'écran --- */
  function colonnes(n) { return n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4; }
  function fabriquerPage(rayon, liste) {
    var col = colonnes(liste.length), lig = Math.ceil(liste.length / col), p = el('div', 'page' + (col > 2 ? ' serre' : '')), i;
    for (i = 0; i < liste.length; i++) {
      var x = liste[i], b = el('div', 'produit' + (x.ancien ? ' en-promo' : '')), c = el('div', 'carte');
      b.style.width = 100 / col + '%'; b.style.height = 100 / lig + '%';
      b.style.left = (i % col) * 100 / col + '%'; b.style.top = Math.floor(i / col) * 100 / lig + '%';
      var f = el('div', 'photo'); mettrePhoto(f, x.photo); c.appendChild(f);
      var n = el('div', 'nom' + (x.nom.length > (col > 3 ? 17 : 20) ? ' long' : '')); n.appendChild(el('b', '', x.nom));
      if (x.detail) n.appendChild(el('i', '', x.detail));
      c.appendChild(n);
      var t = el('div', 'etiquette');
      if (x.ancien) t.appendChild(el('div', 'ancien', texteAncien(x.ancien)));
      t.appendChild(prix(x.prix)); t.appendChild(el('div', 'unite', texteUnite(x.unite)));
      c.appendChild(t); b.appendChild(c); p.appendChild(b);
    }
    return { noeud: p, titre: rayon };
  }
  function dateFr(s) {
    var m = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], a = s.split('-');
    return (+a[2] === 1 ? '1er' : +a[2]) + ' ' + m[a[1] - 1];
  }
  function fabriquerPromo(o) {
    var p = el('div', 'promo'), f = el('div', 'image'), t = el('div', 'texte'), b = el('div', 'bas');
    mettrePhoto(f, o.photo); p.appendChild(f);
    t.appendChild(el('h2', o.titre.length > 22 ? 'long' : '', o.titre));
    if (o.detail) t.appendChild(el('p', '', o.detail));
    if (o.ancien) b.appendChild(el('div', 'ancien', texteAncien(o.ancien)));
    b.appendChild(prix(o.prix)); b.appendChild(el('div', 'unite', texteUnite(o.unite)));
    b.appendChild(el('div', 'fin', o.fin ? 'Jusqu’au ' + dateFr(o.fin) : ''));
    t.appendChild(b); p.appendChild(t);
    return p;
  }
  function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); }

  function construire(d) {
    var titre = pages[nPage] && pages[nPage].titre, i, j;
    clearTimeout(minuteriePage); clearTimeout(minuteriePromo);
    donnees = d; pages = [];
    var promo = d.promos.length > 0, max = promo ? 6 : 8;
    classe(scene, 'avec-promo', promo);
    classe(scene, 'avec-message', !!d.message);
    vider($('message')); $('message').appendChild(document.createTextNode(d.message || ''));
    vider(etal); vider(zonePromos);
    for (i = 0; i < d.rayons.length; i++) {
      var l = d.rayons[i].produits, nb = Math.ceil(l.length / max);
      for (j = 0; j < nb; j++) {
        // Répartit également : 7 produits donnent 4 + 3 et non 6 + 1.
        pages.push(fabriquerPage(d.rayons[i].nom, l.slice(Math.round(j * l.length / nb), Math.round((j + 1) * l.length / nb))));
        etal.appendChild(pages[pages.length - 1].noeud);
      }
    }
    for (i = 0; i < d.promos.length; i++) zonePromos.appendChild(fabriquerPromo(d.promos[i]));
    var vide = !pages.length && !promo;
    classe(scene, 'pret', !vide);
    vider($('attente-texte'));
    if (vide) $('attente-texte').appendChild(document.createTextNode('Les produits arrivent bientôt'));
    // Après un changement de prix, on reste sur le même rayon.
    nPage = -1; nPromo = -1;
    for (i = 0; i < pages.length; i++) if (pages[i].titre === titre) { nPage = i - 1; break; }
    pageSuivante(); promoSuivante();
  }
  function pageSuivante() {
    if (!pages.length) { vider($('rayon')); return; }
    var avant = pages[nPage];
    nPage = (nPage + 1) % pages.length;
    if (avant && avant !== pages[nPage]) classe(avant.noeud, 'vue', false);
    classe(pages[nPage].noeud, 'vue', true);
    vider($('rayon')); $('rayon').appendChild(document.createTextNode(pages[nPage].titre));
    minuteriePage = setTimeout(pageSuivante, donnees.duree_page * 1000);
  }
  function promoSuivante() {
    var l = zonePromos.children;
    if (!l.length) return;
    var avant = l[nPromo];
    nPromo = (nPromo + 1) % l.length;
    var x = l[nPromo];
    if (avant !== x) {
      x.style.webkitTransition = x.style.transition = 'none';
      classe(x, 'sortie', false);
      if (avant) x.offsetHeight; // applique la position de départ, en bas
      if (avant) x.style.webkitTransition = x.style.transition = '';
      classe(x, 'vue', true);
      if (!avant) { x.offsetHeight; x.style.webkitTransition = x.style.transition = ''; }
      if (avant) { classe(avant, 'vue', false); classe(avant, 'sortie', true); }
    }
    minuteriePromo = setTimeout(promoSuivante, donnees.duree_promo * 1000);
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
