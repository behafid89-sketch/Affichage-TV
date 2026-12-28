/* Écran de télévision. JavaScript ES5 volontairement : lisible par les anciennes Smart TV. */
(function () {
  'use strict';
  var APERCU = location.search.indexOf('apercu') >= 0;
  var MODELE = (/[?&]modele=([1-3])/.exec(location.search) || [])[1]; // essais de style : /tv?modele=1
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
  // Cadre de photo : un dessin à la craie tant que la photo n'est pas là.
  function cadre(id) {
    var c = el('div', 'cadre'), f = el('div', 'photo');
    c.appendChild(f);
    if (id) charger(id, function () { f.style.backgroundImage = 'url(/photo/' + id + '.jpg)'; classe(f, 'pleine', true); });
    return c;
  }

  /* --- Textes --- */
  function euros(c) { return Math.floor(c / 100) + ',' + ('0' + c % 100).slice(-2) + ' €'; }
  // L'étiquette de prix : 28 en grand, €90 et l'unité empilés à côté
  function etiquette(c, unite) {
    var e = el('div', 'etiquette'), s = el('span', 'sup');
    e.appendChild(el('span', 'entier', String(Math.floor(c / 100))));
    s.appendChild(el('span', 'cents', '€' + ('0' + c % 100).slice(-2))); s.appendChild(el('span', 'par', texteUnite(unite)));
    e.appendChild(s); return e;
  }
  function texteUnite(u) { return u === 'kg' ? 'le kilo' : u === 'pièce' ? 'la pièce' : u === 'lot' ? 'le lot' : u === 'barquette' ? 'la barquette' : 'les ' + u; }
  function dateFr(s) {
    var m = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], a = s.split('-');
    return (+a[2] === 1 ? '1er' : +a[2]) + ' ' + m[a[1] - 1];
  }
  function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function ecrire(e, t) { vider(e); if (t) e.appendChild(document.createTextNode(t)); }

  /* --- Mise en scène : un rayon, une offre, le rayon suivant... --- */
  // Chaque rayon a sa page, avec le maximum de photos : jusqu'à 15. Au-delà, des pages équilibrées (16 donne 8 + 8).
  var PLEIN = 15;
  function decouper(n) {
    var pages = Math.ceil(n / PLEIN), t = [], i;
    for (i = pages; i > 0; i--) { t.push(Math.ceil(n / i)); n -= Math.ceil(n / i); }
    return t;
  }
  // Lignes équilibrées : 14 donne 5 + 4 + 5, 10 donne 3 + 4 + 3.
  var LIGNES = { 7: [4, 3], 8: [4, 4], 9: [3, 3, 3], 10: [3, 4, 3], 11: [4, 3, 4], 12: [4, 4, 4], 13: [4, 5, 4], 14: [5, 4, 5], 15: [5, 5, 5] };
  function construire(d) {
    var avant = scenes[nScene], rayons = d.rayons, i, j, k = 0;
    clearTimeout(minuterie);
    donnees = d; scenes = [];
    for (i = 0; i < rayons.length; i++) {
      var l = rayons[i].produits, tailles = decouper(l.length), nb = tailles.length, debut = 0;
      for (j = 0; j < nb; j++) { scenes.push({ cle: rayons[i].nom + j, titre: rayons[i].nom, page: j, pages: nb, produits: l.slice(debut, debut + tailles[j]) }); debut += tailles[j]; }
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
  // Le nom du morceau, en rouge, sur un cartouche clair dans le coin de la photo
  function nomDansPhoto(nom) {
    var t = el('div', 'nom'); t.appendChild(el('h2', nom.length > 16 ? 'long' : '', nom)); return t;
  }
  function pageRayon(s) {
    var n = s.produits.length, p = el('div', 'rayon nb' + n + (n > 12 ? ' dense col5' : n === 9 ? ' dense col3' : n > 8 ? ' dense col4' : n > 6 ? ' dense col4 deux' : '')), i, ia = false;
    p.appendChild(el('h1', s.titre.length > 18 ? 'long' : '', s.titre));
    if (s.pages > 1) {
      var pts = el('div', 'reperes');
      for (i = 0; i < s.pages; i++) pts.appendChild(el('i', i === s.page ? 'ici' : ''));
      p.appendChild(pts);
    }
    // Le sommaire : tous les rayons, celui qui est à l'écran en or
    if (donnees.rayons.length > 1) {
      var m = el('div', 'sommaire');
      for (i = 0; i < donnees.rayons.length; i++) m.appendChild(el('span', donnees.rayons[i].nom === s.titre ? 'ici' : '', donnees.rayons[i].nom));
      p.appendChild(m);
    }
    var g = el('div', 'grille'), lignes = LIGNES[n], fin = lignes ? lignes[0] : 0, rang = 0;
    for (i = 0; i < n; i++) {
      var x = s.produits[i], c = el('div', 'produit' + (x.ancien ? ' en-promo' : '')), f = cadre(x.photo), t = nomDansPhoto(x.nom);
      if (x.illustration) ia = true;
      if (x.ancien) { var a = el('p', '', 'au lieu de '); a.appendChild(el('s', '', euros(x.ancien))); t.appendChild(a); }
      else if (x.detail) t.appendChild(el('p', '', x.detail));
      f.appendChild(t); c.appendChild(f); c.appendChild(etiquette(x.prix, x.unite));
      g.appendChild(c);
      if (i + 1 === fin && i + 1 < n) { g.appendChild(el('br')); fin += lignes[++rang]; }
    }
    p.appendChild(g);
    return { noeud: p, ia: ia };
  }
  /* --- Modèles à l'essai : 1 mosaïque, 2 vedette, 3 médaillons --- */
  var RANGS = [0, [1], [2], [3], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [3, 3, 3], [3, 4, 3], [4, 3, 4], [4, 4, 4], [4, 5, 4], [5, 4, 5], [5, 5, 5]];
  var defile;
  function prixNu(x) {
    var p = el('div', 'prix' + (x.ancien ? ' en-promo' : '')), u = el('span', 'sup');
    p.appendChild(el('span', 'entier', String(Math.floor(x.prix / 100))));
    u.appendChild(el('span', 'cents', '€' + ('0' + x.prix % 100).slice(-2))); u.appendChild(el('span', 'par', texteUnite(x.unite)));
    p.appendChild(u); return p;
  }
  function photoSeule(id) {
    var f = el('div', 'photo');
    if (id) charger(id, function () { f.style.backgroundImage = 'url(/photo/' + id + '.jpg)'; classe(f, 'pleine', true); });
    return f;
  }
  function pageModele(s) {
    var l = s.produits, n = l.length, p = el('div', 'modele'), i, x, ia = false;
    p.appendChild(el('h1', '', s.titre));
    var m = el('div', 'sommaire');
    for (i = 0; i < donnees.rayons.length; i++) m.appendChild(el('span', donnees.rayons[i].nom === s.titre ? 'ici' : '', donnees.rayons[i].nom));
    p.appendChild(m);
    for (i = 0; i < n; i++) if (l[i].illustration) ia = true;
    if (MODELE === '2') {
      var g = el('div', 'liste'), h = el('div', 'heros'), vues = [], lignes = [], k = -1;
      for (i = 0; i < n; i++) {
        x = l[i];
        var v = el('div', 'vue'), c = el('div', 'legende'), q = el('div', 'ligne');
        v.appendChild(photoSeule(x.photo)); c.appendChild(el('h2', '', x.nom));
        if (x.detail) c.appendChild(el('p', '', x.detail));
        c.appendChild(prixNu(x)); v.appendChild(c); h.appendChild(v); vues.push(v);
        q.appendChild(el('b', '', x.nom)); q.appendChild(el('i', '', euros(x.prix)));
        q.style.height = q.style.lineHeight = Math.min(.72, 7.1 / n) + 'rem'; q.style.fontSize = Math.min(.46, 4.9 / n) + 'rem';
        g.appendChild(q); lignes.push(q);
      }
      clearInterval(defile);
      (function avancer() {
        if (k >= 0) { classe(vues[k], 'vu', false); classe(lignes[k], 'ici', false); }
        k = (k + 1) % n; classe(vues[k], 'vu', true); classe(lignes[k], 'ici', true);
        if (!defile || k === 0) { clearInterval(defile); defile = setInterval(avancer, 2600); }
      })();
      p.appendChild(h); p.appendChild(g);
      return { noeud: p, ia: ia };
    }
    var rangs = RANGS[n], z = el('div', 'zone r' + rangs.length), a, b, t = 0, max = Math.max.apply(null, rangs);
    for (a = 0; a < rangs.length; a++) for (b = 0; b < rangs[a]; b++) {
      x = l[t++];
      var e = el('div', 'case'), large = 100 / (MODELE === '1' ? rangs[a] : max), nom = el('div', 'nom');
      e.style.width = large + '%'; e.style.height = 100 / rangs.length + '%'; e.style.top = 100 / rangs.length * a + '%';
      e.style.left = (100 - large * rangs[a]) / 2 + large * b + '%';
      var f = el('div', 'fond'); f.appendChild(photoSeule(x.photo)); e.appendChild(f);
      nom.appendChild(el('h2', x.nom.length > 16 ? 'long' : '', x.nom));
      if (x.detail) nom.appendChild(el('p', '', x.detail));
      e.appendChild(nom); e.appendChild(prixNu(x)); z.appendChild(e);
    }
    p.appendChild(z);
    return { noeud: p, ia: ia };
  }
  function pagePromo(o) {
    var p = el('div', 'offre'), t = el('div', 'texte');
    var f = cadre(o.photo); f.appendChild(nomDansPhoto(o.titre)); p.appendChild(f);
    t.appendChild(el('div', 'ruban', 'Promotion'));
    if (o.detail) t.appendChild(el('p', '', o.detail));
    var b = el('div', 'bas');
    if (o.ancien) { var a = el('div', 'avant', 'au lieu de '); a.appendChild(el('s', '', euros(o.ancien))); b.appendChild(a); }
    b.appendChild(etiquette(o.prix, o.unite));
    if (o.fin) b.appendChild(el('div', 'fin', 'Jusqu’au ' + dateFr(o.fin)));
    t.appendChild(b); p.appendChild(t);
    return { noeud: p, ia: o.illustration };
  }
  function jouer() {
    var s = scenes[nScene], page = s.promo ? pagePromo(s.promo) : MODELE ? pageModele(s) : pageRayon(s), avant = plans[devant];
    devant = 1 - devant;
    vider(plans[devant]); plans[devant].appendChild(page.noeud);
    classe(plans[devant], 'vu', true); classe(avant, 'vu', false);
    $('mention').style.display = page.ia ? 'block' : 'none';
    // La durée réglée vaut pour 6 produits ; une page plus remplie reste plus longtemps.
    minuterie = setTimeout(suivante, (s.promo ? donnees.duree_promo : MODELE === '2' ? 2.6 * s.produits.length : donnees.duree_page * Math.max(1, s.produits.length / 6)) * 1000);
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

  if (MODELE) { var css = el('link'); css.rel = 'stylesheet'; css.href = '/modeles.css'; document.getElementsByTagName('head')[0].appendChild(css); classe(scene, 'm' + MODELE, true); }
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
