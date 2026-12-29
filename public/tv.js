/* Écran de télévision. JavaScript ES5 volontairement : lisible par les anciennes Smart TV. */
(function () {
  'use strict';
  // Page de secours : dès que l'écran sait de nouveau afficher la vraie page, il y retourne tout seul (au plus un essai toutes les 5 minutes)
  var GL = '';
  function revenir() {
    if (location.pathname !== '/tv-ancien' || /[?&](apercu|rester)/.test(location.search)) return false;
    try {
      var essai = document.createElement('canvas'), g = essai.getContext('webgl') || essai.getContext('experimental-webgl'), n = new Date().getTime(), der = 0;
      GL = g ? '1' : '0'; if (!window.Proxy && (!g || g.isContextLost())) return false; // la vraie page sait aussi se passer de la puce
      try { der = +localStorage.getItem('retour') || 0; } catch (e) {}
      if (n - der < 300000) { GL = 'attend'; return false; }
      try { localStorage.setItem('retour', n); } catch (e) { return false; }
      location.replace('/tv'); return true;
    } catch (e) { GL = 'erreur'; return false; }
  }
  if (revenir()) return;
  setInterval(revenir, 60000);
  var APERCU = location.search.indexOf('apercu') >= 0;
  var MODELE = +(/[?&]modele=([0-4])/.exec(location.search) || [0, 4])[1]; // 4 = cinéma 3D, l'écran normal ; 0 à 3 = autres styles, /tv?modele=1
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
  // La clé d'une photo : celle sans fond blanc quand elle existe
  function cle(x) { return x.photo ? x.photo + (x.decoupe && MODELE === 4 ? '-' + (x.decoupe.v || 1) + '.webp' : '.jpg') : null; }
  function charger(id, suite) {
    if (!id || (photos[id] && photos[id].pret)) return suite && suite();
    var p = photos[id] || (photos[id] = { suites: [], essais: 0 });
    if (suite) p.suites.push(suite);
    if (p.image) return;
    (function lancer() {
      var i = p.image = new Image();
      i.onload = function () { p.pret = true; p.claire = bordClair(i); var l = p.suites; p.suites = []; for (var n = 0; n < l.length; n++) l[n](); };
      i.onerror = function () { if (++p.essais < 500) setTimeout(lancer, Math.min(60000, 3000 * p.essais)); };
      i.src = '/photo/' + id;
    })();
  }
  // Les bords de la photo sont-ils clairs ? (décor blanc : on adoucit un peu les coins)
  function bordClair(i) {
    try {
      var c = document.createElement('canvas'), x, d, k, t = 0; c.width = 8; c.height = 6; x = c.getContext('2d');
      x.fillRect(0, 0, 8, 6); x.drawImage(i, 0, 0, 8, 6); d = x.getImageData(0, 0, 8, 1).data;
      for (k = 0; k < 32; k += 4) t += d[k] + d[k + 1] + d[k + 2];
      return t / 24 > 150;
    } catch (e) { return false; }
  }
  // Cadre de photo : un dessin à la craie tant que la photo n'est pas là.
  function cadre(x) {
    var id = cle(x);
    var c = el('div', 'cadre'), f = el('div', 'photo');
    c.appendChild(f);
    if (id) charger(id, function () { f.style.backgroundImage = 'url(/photo/' + id + ')'; classe(f, 'pleine', true); });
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
    if (MODELE === 4 && rayons.length) { preparerFilm(d.video); scenes.push({ cle: 'accueil', accueil: true }); }
    for (i = 0; i < rayons.length; i++) {
      var l = rayons[i].produits, tailles = decouper(l.length), nb = tailles.length, debut = 0;
      for (j = 0; j < nb; j++) { scenes.push({ cle: rayons[i].nom + j, titre: rayons[i].nom, page: j, pages: nb, produits: l.slice(debut, debut + tailles[j]) }); debut += tailles[j]; }
      if (d.promos.length) scenes.push({ cle: 'promo' + k % d.promos.length, promo: d.promos[k++ % d.promos.length] });
    }
    while (k < d.promos.length) scenes.push({ cle: 'promo' + k, promo: d.promos[k++] });
    for (i = 1; i < 5; i++) classe(scene, 'lum' + i, i === (d.luminosite || 2));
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
      var x = s.produits[i], c = el('div', 'produit' + (x.ancien ? ' en-promo' : '')), f = cadre(x), t = nomDansPhoto(x.nom);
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
  function photoSeule(x) {
    // Fond blanc enlevé : le morceau est posé sur l'ardoise ; s'il touchait un bord de la photo, il touche ce bord ici aussi
    var id = cle(x), c = x.decoupe && MODELE === 4 && x.decoupe.c !== 'p' ? x.decoupe.c : null, f = el('div', 'photo' + (c !== null ? ' pose' : ''));
    if (c) {
      f.style.backgroundPosition = cote(x, 'g', 'd') + ' ' + cote(x, 'h', 'b');
      if (c.indexOf('g') >= 0) f.style.left = 0;
      if (c.indexOf('d') >= 0) f.style.right = 0;
      if (c.indexOf('h') >= 0) f.style.top = 0;
      if (c.indexOf('g') >= 0 && c.indexOf('d') >= 0) f.style.backgroundSize = '100% auto';
    }
    if (id) charger(id, function () { f.style.backgroundImage = 'url(/photo/' + id + ')'; classe(f, 'claire', photos[id].claire); classe(f, 'pleine', true); });
    return f;
  }
  function cote(x, a, b) { var c = x.decoupe.c; return c.indexOf(a) >= 0 && c.indexOf(b) < 0 ? '0%' : c.indexOf(b) >= 0 && c.indexOf(a) < 0 ? '100%' : '50%'; }
  // Photo entière dans un cadre d'or, jamais étirée au-delà de sa vraie taille : elle reste nette
  // Trois faisceaux de projecteur qui balaient lentement la scène
  function projecteurs() {
    var p = el('div', 'projecteurs');
    for (var i = 1; i < 4; i++) p.appendChild(el('div', 'faisceau f' + i));
    return p;
  }
  // Le présentoir : le morceau posé sur un plateau noir cerclé d'or
  function photoSocle(x) {
    var id = cle(x), b = el('div', 'vitrine'), f = el('div', 'socle'), i = el('img');
    f.appendChild(el('div', 'halo')); f.appendChild(el('div', 'pied')); f.appendChild(el('div', 'plateau')); f.appendChild(el('div', 'ombre-sol'));
    charger(id, function () {
      var o = photos[id].image, rem = parseFloat(racine.style.fontSize) || 100, k = Math.min(9.4 * rem / o.naturalWidth, 6.7 * rem / o.naturalHeight, 1.7);
      var w = o.naturalWidth * k / rem, h = o.naturalHeight * k / rem;
      i.style.width = w + 'rem'; i.style.height = h + 'rem'; i.style.left = (10.4 - w) / 2 + 'rem'; i.style.top = 7.35 - h + 'rem';
      i.src = '/photo/' + id; classe(f, 'pleine', true);
    });
    f.appendChild(i); b.appendChild(f); return b;
  }
  function photoNette(x) {
    var id = cle(x), b = el('div', 'vitrine'), f = el('div', 'tirage'), i = el('img'), LV = 10.4, HV = 7.9, sort = x.decoupe && !x.decoupe.c;
    charger(id, function () {
      var o = photos[id].image, rem = parseFloat(racine.style.fontSize) || 100, k = Math.min((sort ? 10.9 : LV) * rem / o.naturalWidth, HV * rem / o.naturalHeight, sort ? 1.6 : 1.35);
      var w = o.naturalWidth * k / rem, h = o.naturalHeight * k / rem, lc = w, hc = h, d = LV / 2;
      if (sort) { // le morceau déborde du cadre d'or : le cadre est plus petit que lui
        lc = Math.max(5.4, w * .84); hc = Math.max(4.6, Math.min(7.2, h * .86));
        i.className = 'sort'; i.style.width = w + 'rem'; i.style.height = h + 'rem'; i.style.left = (lc - w) / 2 - .05 + 'rem'; i.style.top = (hc - h) / 2 - .05 + 'rem';
      }
      f.style.width = lc + 'rem'; f.style.height = hc + 'rem'; f.style.left = d - lc / 2 + 'rem'; f.style.top = (HV - hc) / 2 + 'rem';
      i.src = '/photo/' + id; classe(f, 'pleine', true);
    });
    if (x.decoupe && x.decoupe.c !== 'p') classe(f, 'ardoise', true);
    f.appendChild(el('div', 'lustre')); if (sort) f.appendChild(i); else f.insertBefore(i, f.firstChild);
    b.appendChild(f); return b;
  }
  function nette(x) { var p = photos[cle(x)]; return p && p.pret && p.image.naturalWidth >= (x.decoupe ? 640 : 800) ? 1 : 0; }
  function pageModele(s) {
    if (MODELE === 4) return pageCinema(s);
    var l = s.produits, n = l.length, p = el('div', 'modele'), i, x, ia = false;
    p.appendChild(el('h1', '', s.titre));
    var m = el('div', 'sommaire');
    for (i = 0; i < donnees.rayons.length; i++) m.appendChild(el('span', donnees.rayons[i].nom === s.titre ? 'ici' : '', donnees.rayons[i].nom));
    p.appendChild(m);
    for (i = 0; i < n; i++) if (l[i].illustration) ia = true;
    if (MODELE === 2) {
      var g = el('div', 'liste'), h = el('div', 'heros'), vues = [], lignes = [], k = -1;
      for (i = 0; i < n; i++) {
        x = l[i];
        var v = el('div', 'vue'), c = el('div', 'legende'), q = el('div', 'ligne');
        v.appendChild(photoSeule(x)); c.appendChild(el('h2', '', x.nom));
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
    p.appendChild(mosaique(l, p));
    return { noeud: p, ia: ia };
  }
  // Un nom long rétrécit un peu, puis passe sur deux lignes : il ne déborde jamais chez le voisin
  function ajuster(h, texte, place, corps) {
    var besoin = texte.length * .6, t = Math.max(corps * .74, Math.min(corps, place / besoin));
    if (t < corps) { h.style.fontSize = t + 'rem'; h.style.lineHeight = t * 1.12 + 'rem'; }
    if (t * besoin > place) { h.style.whiteSpace = 'normal'; h.style.width = place + 'rem'; h.style.maxHeight = t * 2.3 + 'rem'; h.style.overflow = 'hidden'; }
  }
  function mosaique(l) {
    var n = l.length, x, rangs = RANGS[n], z = el('div', 'zone r' + rangs.length), a, b, t = 0, max = Math.max.apply(null, rangs);
    for (a = 0; a < rangs.length; a++) for (b = 0; b < rangs[a]; b++) {
      x = l[t++];
      var e = el('div', 'case'), large = 100 / (MODELE === 3 ? max : rangs[a]), nom = el('div', 'nom');
      e.style.width = large + '%'; e.style.height = 100 / rangs.length + '%'; e.style.top = 100 / rangs.length * a + '%';
      e.style.left = (100 - large * rangs[a]) / 2 + large * b + '%';
      var f = el('div', 'fond'); f.appendChild(photoSeule(x)); e.appendChild(f);
      var h2 = el('h2', x.nom.length > 16 ? 'long' : '', x.nom); nom.appendChild(h2);
      if (MODELE === 4) ajuster(h2, x.nom, 19.2 / rangs[a] - .35, rangs.length === 3 ? (x.nom.length > 16 ? .36 : .4) : rangs.length === 2 ? .58 : .7);
      if (x.detail) nom.appendChild(el('p', '', x.detail));
      e.appendChild(nom); e.appendChild(prixNu(x)); z.appendChild(e);
    }
    return z;
  }

  /* --- Modèle 4, cinéma : ouverture du rayon, trois vedettes plein écran, puis toute la mosaïque --- */
  var OUVERTURE = 3400, VEDETTE = 4400, plan = [];
  function vedettes(l) {
    var v = [], i;
    for (i = 0; i < l.length; i++) if (l[i].photo) v.push(l[i]);
    v.sort(function (a, b) { return (b.ancien ? 1 : 0) - (a.ancien ? 1 : 0) || nette(b) - nette(a) || b.prix - a.prix; });
    v = v.slice(0, 3);
    // Le présentoir est en deuxième : on y met de préférence un morceau sans fond
    function libre(x) { return x && x.decoupe && !x.decoupe.c; }
    if (v.length > 1 && !libre(v[1])) { i = libre(v[2]) ? 2 : libre(v[0]) ? 0 : 1; var x = v[1]; v[1] = v[i]; v[i] = x; }
    return v;
  }
  function dureeTableau(s) { return Math.max(9000, donnees.duree_page * 1000 * Math.max(1, s.produits.length / 6) + 3600); }
  function dureeCinema(s) { return (OUVERTURE + VEDETTE * vedettes(s.produits).length + dureeTableau(s)) / 1000; }
  // Le coup de couteau entre deux écrans
  function couteau() {
    var t = el('div', 'tranche'), axe = el('div', 'axe'), noms = ['haut', 'bas', 'eclair', 'lame'];
    for (var i = 0; i < noms.length; i++) axe.appendChild(el('div', noms[i]));
    t.appendChild(axe); return t;
  }
  function trancher(t, suite) {
    clearTimeout(finLame); classe(t, 'joue', false); void t.offsetWidth; classe(t, 'joue', true);
    finLame = setTimeout(function () { classe(t, 'joue', false); }, 1750);
    return setTimeout(suite, 480);
  }
  var finLame, lame = null; // une seule lame, au-dessus de tout

  /* --- L'ouverture : la vidéo de la boucherie (ou un mur de photos), puis le grand logo dans les flammes --- */
  var film = null;
  function preparerFilm(v) {
    if (!v) { film = null; return; }
    if (film && film.id === v.id) return;
    var e = el('video', 'film'); e.muted = true; e.defaultMuted = true; e.loop = true; e.preload = 'auto';
    e.setAttribute('muted', ''); e.setAttribute('playsinline', '');
    film = { id: v.id, duree: Math.max(4, Math.min(15, v.duree)), e: e, casse: false };
    var f = film;
    e.onplaying = function () { classe(e, 'pleine', true); };
    e.onerror = function () { f.casse = true; classe(e, 'pleine', false); }; // vidéo illisible : le mur de photos reste
    e.src = '/video/' + v.id;
  }
  function dureeMur() { return film && !film.casse ? film.duree : 5; }
  function choixMur() { // une photo de chaque rayon à tour de rôle
    var r = donnees.rayons, l = [], i, j, plus = true;
    for (j = 0; plus && l.length < 18; j++) for (i = 0, plus = false; i < r.length; i++) if (r[i].produits[j]) { plus = true; if (r[i].produits[j].photo && l.length < 18) l.push(r[i].produits[j]); }
    return l;
  }
  function pageAccueil() {
    var p = el('div', 'modele cine accueil'), a = el('div', 'ecran devanture vu'), b = el('div', 'ecran ouverture enseigne'), l = choixMur(), mur = el('div', 'mur'), i, j;
    for (i = 0; i < plan.length; i++) clearTimeout(plan[i]);
    plan = [];
    for (i = 0; l.length && i < 3; i++) {
      var g = el('div', 'rangee' + (i === 1 ? ' retour' : ''));
      for (j = 0; j < 6; j++) { var c = el('div', 'carreau'); c.appendChild(photoSeule(l[(i * 6 + j) % l.length])); g.appendChild(c); }
      mur.appendChild(g);
    }
    a.appendChild(mur);
    var braise = flamme(a, 'feu-mur');
    if (film && !film.casse) {
      classe(film.e, 'pleine', false); a.appendChild(film.e);
      try { film.e.currentTime = 0; } catch (e) {}
      try { var ok = film.e.play(); if (ok && ok['catch']) ok['catch'](function () {}); } catch (e) {}
    }
    var g1 = el('img', 'grand-logo'), g2 = el('img', 'halal'); g1.src = '/logo-grand.png'; g2.src = '/halal.png';
    b.appendChild(projecteurs()); b.appendChild(g1); b.appendChild(el('div', 'trait')); b.appendChild(g2);
    p.appendChild(a); p.appendChild(b);
    classe(scene, 'spectacle', true); classe(scene, 'debut', true);
    if (feu) { feu.mettre(null, .6); feu.copies = [braise]; }
    plan.push(setTimeout(function () {
      plan.push(trancher(lame, function () { classe(a, 'vu', false); classe(b, 'vu', true); if (film) try { film.e.pause(); } catch (e) {} if (feu) { feu.copies = []; feu.mettre(b, 1); } }));
    }, dureeMur() * 1000 - 480));
    return { noeud: p, ia: false };
  }
  function pageCinema(s) {
    var p = el('div', 'modele cine'), v = vedettes(s.produits), ecrans = [], i, ia = false, t = 0, braises = [];
    for (i = 0; i < plan.length; i++) clearTimeout(plan[i]);
    plan = [];
    for (i = 0; i < s.produits.length; i++) if (s.produits[i].illustration) ia = true;
    function ecran(nom) { var e = el('div', 'ecran ' + nom); p.appendChild(e); ecrans.push(e); return e; }
    var o = ecran('ouverture'); o.appendChild(projecteurs());
    o.appendChild(el('div', 'ombre')); var ho = el('h1', '', s.titre); ho.style.fontSize = Math.min(3.5, 17 / (s.titre.length * .52)) + 'rem'; o.appendChild(ho); o.appendChild(el('div', 'trait')); var ha = el('img', 'halal'); ha.src = '/halal.png'; o.appendChild(ha);
    for (i = 0; i < v.length; i++) {
      var e = ecran('plein' + (i % 2 ? ' pair' : '')), c = el('div', 'legende');
      e.appendChild(projecteurs()); e.appendChild(i % 2 && v[i].decoupe && !v[i].decoupe.c ? photoSocle(v[i]) : photoNette(v[i])); e.appendChild(el('div', 'ombre'));
      c.appendChild(el('h2', v[i].nom.length > 13 ? 'long' : '', v[i].nom)); c.appendChild(el('div', 'trait'));
      if (v[i].ancien) c.appendChild(el('p', '', 'au lieu de ' + euros(v[i].ancien))); else if (v[i].detail) c.appendChild(el('p', '', v[i].detail));
      c.appendChild(prixNu(v[i])); e.appendChild(c);
      braises[i + 1] = feu ? [flamme(e, 'feu-devant')] : [];
    }
    var m = ecran('tableau'), z = mosaique(s.produits), cases = z.childNodes;
    var tete = el('div', 'tete'); var ht = el('h1', '', s.titre); if (s.titre.length > 9) ht.style.fontSize = '.82rem'; tete.appendChild(ht);
    // Le rayon qui vient ensuite, et la barre d'or qui avance
    for (i = 0; i < donnees.rayons.length; i++) if (donnees.rayons[i].nom === s.titre) break;
    if (donnees.rayons.length > 1 && s.titre.length <= 12) tete.appendChild(el('div', 'suite', 'À suivre : ' + donnees.rayons[(i + 1) % donnees.rayons.length].nom));
    var avance = el('div', 'avance'); avance.style.webkitAnimationDuration = avance.style.animationDuration = dureeTableau(s) / 1000 + 's';
    m.appendChild(tete); m.appendChild(z); m.appendChild(avance);
    var toutes = braises[ecrans.length - 1] = [];
    if (feu) for (i = 0; i < cases.length; i++) toutes.push(flamme(cases[i].firstChild, 'feu-photo'));
    for (i = 0; i < cases.length; i++) cases[i].style.webkitAnimationDelay = cases[i].style.animationDelay = .25 + i * .07 + 's';
    
    function plusTard(f, ms) { plan.push(setTimeout(f, ms)); }
    function montrer(k) { for (var j = 0; j < ecrans.length; j++) classe(ecrans[j], 'vu', j === k); if (feu) { feu.copies = braises[k] || []; feu.mettre(k < ecrans.length - 1 ? ecrans[k] : null, k ? .62 : 1); feu.miroir = ecrans[k].className.indexOf('pair') >= 0; } classe(scene, 'spectacle', k < ecrans.length - 1); classe(scene, 'debut', !k); }
    function passer(k) {
      plan.push(trancher(lame, function () { montrer(k); }));
    }
    montrer(0); t = OUVERTURE;
    for (i = 1; i < ecrans.length; i++) { (function (k, quand) { plusTard(function () { passer(k); }, quand - 480); })(i, t); t += VEDETTE; }
    t = OUVERTURE + VEDETTE * v.length + 2600;
    // La lumière passe d'un morceau à l'autre
    var tour = cases.length ? Math.max(500, Math.min(1500, (dureeTableau(s) - 3600) / cases.length)) : 0;
    for (i = 0; i < cases.length; i++) (function (k) {
      plusTard(function () { classe(z, 'eclaire', true); if (k) classe(cases[k - 1], 'phare', false); classe(cases[k], 'phare', true); }, t + tour * k);
    })(i);
    plusTard(function () { classe(z, 'eclaire', false); if (cases.length) classe(cases[cases.length - 1], 'phare', false); }, t + tour * cases.length);
    return { noeud: p, ia: ia };
  }
  function promoCinema(o) {
    var p = el('div', 'modele cine'), e = el('div', 'ecran plein promo vu'), c = el('div', 'legende'), f;
    for (var i = 0; i < plan.length; i++) clearTimeout(plan[i]);
    plan = []; f = photoNette(o);
    e.appendChild(projecteurs()); e.appendChild(f); e.appendChild(el('div', 'ombre'));
    c.appendChild(el('div', 'ruban', 'Promotion')); c.appendChild(el('h2', o.titre.length > 13 ? 'long' : '', o.titre)); c.appendChild(el('div', 'trait'));
    if (o.detail) c.appendChild(el('p', '', o.detail));
    if (o.ancien) { var a = el('p', '', 'au lieu de '); a.appendChild(el('s', '', euros(o.ancien))); c.appendChild(a); }
    c.appendChild(prixNu(o));
    if (o.fin) c.appendChild(el('p', '', 'Jusqu’au ' + dateFr(o.fin)));
    e.appendChild(c); p.appendChild(e); classe(scene, 'spectacle', true); classe(scene, 'debut', false); if (feu) { feu.copies = [flamme(e, 'feu-devant')]; feu.mettre(e, .55); feu.miroir = false; }
    return { noeud: p, ia: o.illustration };
  }
  // Le feu : calculé point par point en petit puis agrandi, sans carte graphique, pour marcher sur toutes les télés
  var feu = null;
  // Une flamme dans une photo : une tranche du grand feu, recopiée en petit (presque gratuit pour la télé)
  function flamme(parent, nom) {
    if (!feu) return null;
    var c = el('canvas', nom); c.width = 150; c.height = 66; parent.appendChild(c);
    return { c: c, x: c.getContext('2d'), debut: Math.random() * .5 };
  }
  function allumer() {
    var c = el('canvas', 'feu'), W = 320, H = 135, x, im, o, N = 512, bruit = new Float32Array(N * N), pal = new Uint8Array(1024), i, j, k, temps = 0, avant = 0, cout = 0, tours = 0, force = 0;
    if (!window.requestAnimationFrame) return;
    function taille() { c.width = W; c.height = H; x = c.getContext('2d'); im = x.createImageData(W, H); o = im.data; }
    taille();
    // Bruit doux qui se répète sans raccord
    for (k = 0; k < 4; k++) {
      var g = 8 << k, pas = N / g, amp = [.5, .27, .15, .08][k], v = [];
      for (i = 0; i < g * g; i++) v.push(Math.random());
      for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
        var a = i / pas, b = j / pas, a0 = Math.floor(a), b0 = Math.floor(b), fa = a - a0, fb = b - b0, a1 = (a0 + 1) % g, b1 = (b0 + 1) % g;
        fa = fa * fa * (3 - 2 * fa); fb = fb * fb * (3 - 2 * fb);
        bruit[j * N + i] += amp * ((v[b0 * g + a0] * (1 - fa) + v[b0 * g + a1] * fa) * (1 - fb) + (v[b1 * g + a0] * (1 - fa) + v[b1 * g + a1] * fa) * fb);
      }
    }
    // Du rouge sombre au jaune clair
    for (i = 0; i < 256; i++) {
      var q = i / 255;
      pal[i * 4] = 255 * Math.min(1, .45 + q * 1.5); pal[i * 4 + 1] = 255 * Math.max(0, Math.min(.95, (q - .22) * 1.35)); pal[i * 4 + 2] = 255 * Math.max(0, Math.min(.72, (q - .82) * 2.2)); pal[i * 4 + 3] = 255 * Math.min(1, q * 2.1);
    }
    feu = { copies: [], dans: null, hauteur: 1, mettre: function (e, h) { feu.dans = e; feu.hauteur = h; if (e) e.insertBefore(c, e.firstChild); } };
    function peindre() {
      var M = N - 1, y, z, p = 0, t = temps, l = 1024 / W, ta = t * 235, tb = t * 390, tw = t * 95;
      for (y = 0; y < H; y++) {
        var h = 1 - y / H, bas = h * 1.18 / feu.hauteur, yy = y * l;
        for (z = 0; z < W; z++, p += 4) {
          var xx = z * l, tordu = (bruit[(((yy * .8 + tw) & M) * N) + ((xx * .8) & M)] - .5) * 120 * (h + .12);
          var langue = bruit[((t * 34) & M) * N + ((xx * .5 + 121) & M)];
          var f = bruit[((yy * .42 + ta) & M) * N + ((xx + tordu) & M)] * .62 + bruit[((yy * .85 + tb) & M) * N + ((xx * 1.9 + 187 - tordu) & M)] * .38;
          var q = ((f - .32) * 2.1 + (langue - .5) * 1.1 + .32 - bas * 1.25) * force;
          if (h < .1) q += (.1 - h) * 1.6 * force;
          if (q <= 0) { o[p + 3] = 0; continue; }
          var n = (q >= 1 ? 255 : (q * 255) | 0) * 4;
          o[p] = pal[n]; o[p + 1] = pal[n + 1]; o[p + 2] = pal[n + 2]; o[p + 3] = pal[n + 3];
        }
      }
      x.putImageData(im, 0, 0);
    }
    (function brule(t) {
      requestAnimationFrame(brule);
      if (!t || !(feu.dans || feu.copies.length) || t - avant < 38) return;
      var d = Math.min(.1, (t - avant) / 1000); avant = t; temps += d; force = Math.min(1, force + d * 1.4);
      var deb = new Date().getTime(); peindre();
      for (var i = 0; i < feu.copies.length; i++) { var k = feu.copies[i]; k.x.clearRect(0, 0, 150, 66); k.x.drawImage(c, W * k.debut, H * .5, W * .5, H * .5, 0, 0, 150, 66); } cout += new Date().getTime() - deb;
      if (++tours === 40) { if (cout / tours > 22 && W > 160) { W = W / 2; H = Math.round(H / 2); taille(); } tours = cout = 0; }
    })();
  }
  // Étincelles d'or ; elles s'arrêtent d'elles-mêmes si la télé est trop lente.
  function etincelles() {
    var c = el('canvas', 'etincelles'), W = c.width = 960, H = c.height = 540, x = c.getContext('2d'), g = el('canvas'), y, l = [], i, avant = 0, images = 0, debut = 0;
    if (!x || !window.requestAnimationFrame) return;
    g.width = g.height = 32; y = g.getContext('2d');
    var d = y.createRadialGradient(16, 16, 0, 16, 16, 16);
    d.addColorStop(0, 'rgba(255,240,190,1)'); d.addColorStop(.25, 'rgba(255,190,70,.85)'); d.addColorStop(1, 'rgba(255,90,20,0)');
    y.fillStyle = d; y.fillRect(0, 0, 32, 32);
    function naitre(q, n) { q.x = Math.random() * W; q.y = n ? Math.random() * H : H + 10; q.v = 14 + Math.random() * 46; q.r = 2 + Math.random() * 7; q.p = Math.random() * 6.3; return q; }
    for (i = 0; i < 46; i++) l.push(naitre({}, true));
    scene.appendChild(c);
    (function dessiner(t) {
      if (!c.parentNode) return;
      requestAnimationFrame(dessiner);
      if (!t) return;
      if (!debut) debut = avant = t;
      images++;
      if (t - debut > 8000) { if (images / (t - debut) * 1000 < 16) { scene.removeChild(c); return; } debut = t; images = 0; }
      if (t - avant < 30) return;
      var s = Math.min(.1, (t - avant) / 1000); avant = t;
      x.clearRect(0, 0, W, H);
      for (var i = 0; i < l.length; i++) {
        var q = l[i]; q.y -= q.v * s; q.p += s * 2; q.x += Math.sin(q.p) * 14 * s;
        if (q.y < -10) naitre(q);
        if (feu && feu.hauteur < 1 && (feu.miroir ? q.x < W * .59 : q.x > W * .41) && q.y > H * .08 && q.y < H * .91) continue; // jamais devant la photo
        x.globalAlpha = Math.max(0, Math.min(1, q.y / H * 1.5)) * (.45 + .55 * Math.abs(Math.sin(q.p * 1.7)));
        x.drawImage(g, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
      }
    })();
  }
  function pagePromo(o) {
    if (MODELE === 4) return promoCinema(o);
    var p = el('div', 'offre'), t = el('div', 'texte');
    var f = cadre(o); f.appendChild(nomDansPhoto(o.titre)); p.appendChild(f);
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
    var s = scenes[nScene], page = s.accueil ? pageAccueil() : s.promo ? pagePromo(s.promo) : MODELE ? pageModele(s) : pageRayon(s), avant = plans[devant];
    devant = 1 - devant;
    vider(plans[devant]); plans[devant].appendChild(page.noeud);
    classe(scene, 'accueil', !!s.accueil);
    classe(plans[devant], 'vu', true); classe(avant, 'vu', false);
    $('mention').style.display = page.ia ? 'block' : 'none';
    // La durée réglée vaut pour 6 produits ; une page plus remplie reste plus longtemps.
    minuterie = setTimeout(suivante, (s.accueil ? dureeMur() + 5 : s.promo ? donnees.duree_promo : MODELE === 4 ? dureeCinema(s) : MODELE === 2 ? 2.6 * s.produits.length : donnees.duree_page * Math.max(1, s.produits.length / 6)) * 1000);
    // Charge les photos de la page suivante pendant que celle-ci est affichée.
    var n = scenes[(nScene + 1) % scenes.length], l = n.accueil ? choixMur() : n.promo ? [n.promo] : n.produits;
    for (var i = 0; i < l.length; i++) charger(cle(l[i]));
  }
  function suivante() {
    if (scenes.length < 2) { minuterie = setTimeout(suivante, 10000); return; }
    nScene = (nScene + 1) % scenes.length;
    if (MODELE === 4) minuterie = trancher(lame, jouer); else jouer();
  }

  /* --- La date et l'heure de Paris, données par le site ; sans Internet, l'horloge de la télé prend le relais --- */
  var decalage = null, affichee = '';
  function horloge() {
    var n = new Date(), d = decalage === null ? new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes())) : new Date(n.getTime() + decalage);
    var jours = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], h = $('horloge');
    var t = ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
    var j = jours[d.getUTCDay()] + ' ' + dateFr(d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate());
    if (t + j === affichee) return;
    affichee = t + j; ecrire(h.getElementsByTagName('b')[0], t); ecrire(h.getElementsByTagName('span')[0], j);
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
      if (d.heure) { decalage = d.heure - new Date().getTime(); horloge(); }
      try {
        if (d.rayons && (!donnees || d.v !== donnees.v)) { construire(d); garder(x.responseText); }
      } finally { terminer(true); }
      if (build && build !== d.build) nouvelleVersion();
      build = build || d.build;
    };
    try {
      x.open('GET', '/api/tv?v=' + (donnees ? donnees.v : '') + '&gl=' + GL + '&plein=' + (pleinEcran() ? 1 : 0) + (APERCU ? '&apercu=1' : '') + '&t=' + new Date().getTime(), true);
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

  if (MODELE) { classe(scene, 'm' + MODELE, true); if (MODELE === 4) { lame = couteau(); scene.appendChild(lame); etincelles(); allumer(); } }
  taille(); horloge(); setInterval(horloge, 1000);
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
  function demarrer() {
    resterAllume();
    var ancien = reprendre();
    if (ancien && ancien.rayons) try { construire(ancien); } catch (e) { donnees = null; }
    verifier();
  }
  demarrer();
  if ('serviceWorker' in navigator) try { navigator.serviceWorker.register('/tv-sw.js', { scope: '/tv' }).then(null, function () {}); } catch (e) {}
})();
