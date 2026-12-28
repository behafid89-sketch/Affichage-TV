'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const UNITES = { kg: 'Le kg', 'pièce': 'La pièce', lot: 'Le lot', barquette: 'La barquette', '100 g': 'Les 100 g' };
let E = null;

function el(b, props = {}, ...enfants) {
  const e = document.createElement(b);
  for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...enfants.filter((x) => x != null));
  return e;
}
const cle = (s) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const euros = (c) => c == null ? '' : (c / 100).toFixed(2).replace('.', ',');
let minuterie;
function info(t) { const i = $('#info'); i.textContent = t; i.className = 'vue'; clearTimeout(minuterie); minuterie = setTimeout(() => (i.className = ''), 2600); }

async function api(methode, chemin, corps) {
  let r;
  const image = corps instanceof Blob;
  try {
    r = await fetch('/api/' + chemin, {
      method: methode, headers: { 'X-Admin': '1', 'Content-Type': image ? corps.type || 'image/jpeg' : 'application/json' },
      body: corps == null ? undefined : image ? corps : JSON.stringify(corps)
    });
  } catch (e) { throw new Error('Pas de connexion Internet. Rien n’a été enregistré.'); }
  const d = await r.json().catch(() => ({ erreur: 'Le serveur se réveille. Réessayez dans une minute.' }));
  if (r.status === 401 && chemin !== 'connexion') { fermerTout(); montrer(false); }
  if (!r.ok || d.erreur) throw new Error(d.erreur || 'Erreur inconnue.');
  return d;
}
async function agir(methode, chemin, corps, message) {
  const d = await api(methode, 'admin/' + chemin, corps);
  E = d; dessiner();
  if (message) info(message);
}
const tenter = (f) => async () => { try { await f(); } catch (e) { info(e.message); } };

/* Un formulaire : bloque le double envoi et affiche l'erreur à côté du bouton. */
function formulaire(f, action) {
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const b = $('button.fort, button:not([type=button])', f), err = $('.erreur', f);
    err.textContent = ''; b.disabled = true;
    try { await action(Object.fromEntries(new FormData(f)), f); } catch (e) { err.textContent = e.message; }
    b.disabled = false;
  });
}
const fermerTout = () => $$('dialog[open]').forEach((d) => d.close());
$$('dialog .fermer').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
function ouvrir(id, titre) {
  const d = $(id); $('h2', d).textContent = titre; $('.erreur', d).textContent = ''; $('form', d).reset(); d.showModal(); return d;
}

/* ---------- Photos : réduites sur le téléphone avant l'envoi ---------- */
async function reduire(fichier) {
  const img = new Image(), url = URL.createObjectURL(fichier);
  try {
    img.src = url;
    try { await img.decode(); } catch (e) { throw new Error('Cette photo n’est pas lisible. Choisissez-en une autre.'); }
    const k = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
    reduire.petite = img.naturalWidth < 900;
    const c = el('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  } finally { URL.revokeObjectURL(url); }
}
function poserPhoto(v, id) { v.className = 'vignette' + (id ? ' pleine' : ''); v.style.backgroundImage = id ? `url(/photo/${id}.jpg)` : ''; return v; }
function gererPhoto(d) {
  const f = $('form', d), v = $('.vignette', d), i = $('input[type=file]', d), b = $('.fort', d), r = $('.sans-photo', d);
  d.photo = (id) => { d.photoId = id || null; poserPhoto(v, d.photoId); r.hidden = !d.photoId; };
  r.onclick = () => d.photo(null);
  i.onchange = async () => {
    if (!i.files[0]) return;
    b.disabled = true; $('.erreur', f).textContent = '';
    const texte = b.textContent; b.textContent = 'Envoi de la photo…';
    try { d.photo((await api('POST', 'admin/photos', await reduire(i.files[0]))).id); if (reduire.petite) $('.erreur', f).textContent = 'Cette photo est trop petite : elle sera floue sur la télé. Prenez-la plutôt avec votre téléphone.'; }
    catch (e) { $('.erreur', f).textContent = e.message; }
    b.textContent = texte; b.disabled = false; i.value = '';
  };
}
gererPhoto($('#d-produit')); gererPhoto($('#d-promo'));
$$('select[name=unite]').forEach((s) => s.append(...Object.entries(UNITES).map(([v, t]) => new Option(t, v))));

/* ---------- Listes ---------- */
const enPromo = (p) => E.promotions.some((o) => o.produit_id === p.id && statut(o) === 'En cours');
function statut(o) {
  if (!o.active) return 'En pause';
  if (o.debut && o.debut > E.aujourdhui) return 'Commence le ' + date(o.debut);
  if (o.fin && o.fin < E.aujourdhui) return 'Terminée le ' + date(o.fin);
  return 'En cours';
}
const date = (s) => s.split('-').reverse().join('/');

function dessiner() {
  if (!$('#v-fichier').disabled) dessinerVideo();
  const lp = $('#l-produits'); lp.replaceChildren(); const cherche = cle($('#cherche-produit').value.trim());
  for (const k of E.categories) {
    const l = E.produits.filter((p) => p.categorie_id === k.id);
    if (!l.some((p) => cle(p.nom).includes(cherche))) continue;
    lp.append(el('h2', { className: 'rayon' }, k.nom));
    l.forEach((p, i) => cle(p.nom).includes(cherche) && lp.append(el('div', { className: 'ligne' + (p.visible ? '' : ' masque') },
      poserPhoto(el('div'), p.photo_id),
      el('button', { className: 'quoi', onclick: () => editerProduit(p) }, el('b', {}, p.nom),
        el('span', {}, [p.detail, p.visible ? '' : 'Masqué sur la TV', p.prix == null ? 'Sans prix, absent de la TV' : '', enPromo(p) ? 'En promo' : ''].filter(Boolean).join(', '))),
      el('button', { className: 'prix' + (p.prix == null ? ' sans-prix' : ''), ariaLabel: p.prix == null ? `Fixer le prix de ${p.nom}` : `Changer le prix de ${p.nom}, ${euros(p.prix)} euros`, onclick: () => editerPrix(p) }, p.prix == null ? 'Prix ?' : euros(p.prix) + ' €'),
      el('div', { className: 'outils' },
        el('button', { onclick: tenter(() => agir('POST', `produits/${p.id}/visible`, { visible: !p.visible }, p.visible ? 'Produit masqué' : 'Produit affiché')) }, p.visible ? 'Masquer' : 'Afficher'),
        el('button', { disabled: i === 0, onclick: tenter(() => agir('POST', `produits/${p.id}/deplacer`, { sens: 'haut' })) }, 'Monter'),
        el('button', { disabled: i === l.length - 1, onclick: tenter(() => agir('POST', `produits/${p.id}/deplacer`, { sens: 'bas' })) }, 'Descendre')))));
  }
  if (!E.produits.length) lp.append(el('p', { className: 'vide' }, 'Aucun produit pour le moment. Ajoutez le premier : il apparaîtra sur la télévision en quelques secondes.'));

  dessinerPhotos();
  const lo = $('#l-promos'); lo.replaceChildren();
  E.promotions.forEach((o, i) => {
    const p = E.produits.find((x) => x.id === o.produit_id);
    const cache = p && !p.visible ? ', produit masqué' : '';
    lo.append(el('div', { className: 'ligne' + (statut(o) === 'En cours' && !cache ? '' : ' masque') },
      poserPhoto(el('div'), o.photo_id || (p && p.photo_id)),
      el('button', { className: 'quoi', onclick: () => editerPromo(o) }, el('b', {}, o.titre || (p ? p.nom : '')), el('span', {}, statut(o) + cache + (o.fin && statut(o) === 'En cours' ? ', jusqu’au ' + date(o.fin) : ''))),
      el('button', { className: 'prix', onclick: () => editerPromo(o) }, euros(o.prix) + ' €'),
      el('div', { className: 'outils' },
        el('button', { onclick: tenter(() => agir('POST', `promotions/${o.id}/visible`, { visible: !o.active }, o.active ? 'Promo en pause' : 'Promo activée')) }, o.active ? 'Mettre en pause' : 'Activer'),
        el('button', { disabled: i === 0, onclick: tenter(() => agir('POST', `promotions/${o.id}/deplacer`, { sens: 'haut' })) }, 'Monter'),
        el('button', { disabled: i === E.promotions.length - 1, onclick: tenter(() => agir('POST', `promotions/${o.id}/deplacer`, { sens: 'bas' })) }, 'Descendre'))));
  });
  if (!E.promotions.length) lo.append(el('p', { className: 'vide' }, 'Aucune promotion. Sans promo, les produits occupent tout l’écran.'));

  const lr = $('#l-rayons'); lr.replaceChildren();
  E.categories.forEach((k, i) => lr.append(el('div', { className: 'rayon-ligne' }, el('span', {}, k.nom),
    el('button', { ariaLabel: 'Monter ' + k.nom, disabled: i === 0, onclick: tenter(() => agir('POST', `categories/${k.id}/deplacer`, { sens: 'haut' })) }, 'Monter'),
    el('button', { ariaLabel: 'Renommer ' + k.nom, onclick: () => editerRayon(k) }, 'Renommer'),
    el('button', { ariaLabel: 'Supprimer ' + k.nom, onclick: tenter(async () => { if (confirm(`Supprimer le rayon ${k.nom} ?`)) await agir('DELETE', 'categories/' + k.id, null, 'Rayon supprimé'); }) }, 'Supprimer'))));
  dessinerTele();
}
function moteur(ua) {
  const t = /Tizen ([\d.]+)/.exec(ua), w = /Web0S|webOS/i.test(ua), c = /Chrome\/(\d+)/.exec(ua);
  return (t ? 'Samsung Tizen ' + t[1] : w ? 'LG webOS' : 'Navigateur') + (c ? ', moteur Chrome ' + c[1] : '');
}
function dessinerTele() {
  const t = E.tele, a = t.depuis != null && t.depuis < 60;
  $('#tele').textContent = a ? `La télévision est connectée (${moteur(t.ua)})${t.plein ? ', en plein écran.' : ', sans plein écran : appuyez sur OK de la télécommande.'}`
    : t.depuis != null ? `La télévision ne répond plus depuis ${Math.round(t.depuis / 60)} min. Vérifiez qu’elle est allumée et reliée au Wi-Fi.`
      : 'Aucune télévision ne s’est encore connectée depuis le démarrage du serveur.';
}

/* ---------- Édition ---------- */
let cible = null;
function editerPrix(p) { cible = p; const d = ouvrir('#d-prix', p.nom); const i = $('input', d); i.value = euros(p.prix); i.select(); }
formulaire($('#d-prix form'), async (v) => { await agir('POST', `produits/${cible.id}/prix`, v, 'Prix enregistré'); fermerTout(); });

function editerRayon(k) { cible = k; const d = ouvrir('#d-rayon', k ? 'Renommer le rayon' : 'Ajouter un rayon'); if (k) $('input', d).value = k.nom; }
$('#b-rayon').onclick = () => editerRayon(null);
formulaire($('#d-rayon form'), async (v) => { await agir('POST', 'categories' + (cible ? '/' + cible.id : ''), v, 'Rayon enregistré'); fermerTout(); });

function editerProduit(p) {
  if (!E.categories.length) return info('Ajoutez d’abord un rayon dans Écran TV.');
  cible = p; const d = ouvrir('#d-produit', p ? 'Modifier le produit' : 'Ajouter un produit'), f = $('form', d);
  f.categorie_id.replaceChildren(...E.categories.map((k) => new Option(k.nom, k.id)));
  if (p) { f.nom.value = p.nom; f.detail.value = p.detail; f.categorie_id.value = p.categorie_id; f.prix.value = euros(p.prix); f.unite.value = p.unite; }
  f.visible.checked = !p || p.visible; d.photo(p && p.photo_id); $('.supprimer', d).hidden = !p; d.scrollTop = 0;
}
$('#b-produit').onclick = () => editerProduit(null);
formulaire($('#d-produit form'), async (v, f) => {
  v.visible = f.visible.checked; v.photo_id = $('#d-produit').photoId;
  await agir('POST', 'produits' + (cible ? '/' + cible.id : ''), v, 'Produit enregistré'); fermerTout();
});
$('#d-produit .supprimer').onclick = tenter(async () => {
  if (!confirm(`Supprimer ${cible.nom} et ses promotions ?`)) return;
  await agir('DELETE', 'produits/' + cible.id, null, 'Produit supprimé'); fermerTout();
});

const fp = $('#d-promo form');
function promoLiee() { const lie = !!fp.produit_id.value; $('.libre', fp).hidden = lie; fp.titre.required = !lie; fp.titre.placeholder = lie ? 'Le nom du produit par défaut' : ''; }
fp.produit_id.onchange = () => { promoLiee(); const p = E.produits.find((x) => x.id === +fp.produit_id.value); if (p) fp.unite.value = p.unite; };
function editerPromo(o) {
  cible = o; const d = ouvrir('#d-promo', o ? 'Modifier la promo' : 'Ajouter une promo');
  fp.produit_id.replaceChildren(new Option('Aucun, promo libre', ''), ...E.produits.map((p) => new Option(p.prix == null ? p.nom : `${p.nom} (${euros(p.prix)} €)`, p.id)));
  if (o) {
    fp.produit_id.value = o.produit_id || ''; for (const k of ['titre', 'detail', 'unite', 'debut', 'fin']) fp[k].value = o[k] || '';
    fp.prix.value = euros(o.prix); fp.ancien_prix.value = o.ancien_prix ? euros(o.ancien_prix) : '';
  }
  fp.active.checked = !o || o.active; d.photo(o && o.photo_id); promoLiee(); $('.supprimer', d).hidden = !o; d.scrollTop = 0;
}
$('#b-promo').onclick = () => editerPromo(null);
formulaire(fp, async (v) => {
  v.active = fp.active.checked; v.photo_id = $('#d-promo').photoId;
  await agir('POST', 'promotions' + (cible ? '/' + cible.id : ''), v, 'Promo enregistrée'); fermerTout();
});
$('#d-promo .supprimer').onclick = tenter(async () => { if (confirm('Supprimer cette promo ?')) { await agir('DELETE', 'promotions/' + cible.id, null, 'Promo supprimée'); fermerTout(); } });

/* ---------- Bibliothèque de photos ---------- */
$('#cherche-produit').oninput = () => dessiner();
for (const s of ['#cherche-photo', '#filtre-rayon', '#filtre-photo']) $(s).addEventListener('input', dessinerPhotos);
function image(classe, id) { const e = el('div', { className: classe + (id ? ' pleine' : '') }); if (id) e.style.backgroundImage = `url(/photo/${id}.jpg)`; return e; }

const aValider = (p) => E.photos.filter((x) => x.produit_id === p.id && x.etat === 'proposition');
function dessinerPhotos() {
  const r = $('#filtre-rayon'), garde = r.value;
  r.replaceChildren(new Option('Tous les rayons', ''), ...E.categories.map((k) => new Option(k.nom, k.id)));
  r.value = garde; if (r.selectedIndex < 0) r.value = '';
  const t = cle($('#cherche-photo').value.trim()), f = $('#filtre-photo').value;
  const l = E.categories.flatMap((k) => E.produits.filter((p) => p.categorie_id === k.id))
    .filter((p) => cle(p.nom).includes(t) && (!r.value || p.categorie_id === +r.value) && (!f || (f === 'valider' ? aValider(p).length : (f === 'avec') === !!p.photo_id)));
  $('#compte-photos').textContent = `${E.produits.filter((p) => p.photo_id).length} produits sur ${E.produits.length} ont une photo.`;
  const attente = E.photos.filter((x) => x.etat === 'proposition').length, manque = E.produits.filter((p) => !E.photos.some((x) => x.produit_id === p.id)).length;
  $('#avis-ia').hidden = !attente && !manque && E.ia;
  $('#avis-ia p').textContent = (E.ia && E.remplissage ? `Création des photos en cours : il en reste ${manque}.` : !E.ia ? 'Pour créer les photos de tous vos produits d’un coup, connectez le générateur gratuit. Vous pouvez aussi importer vos propres photos : touchez un produit.' : manque ? `${manque} produits n’ont pas de photo.` : '')
    + (attente ? ` ${attente} ${attente > 1 ? 'photos attendent' : 'photo attend'} votre accord : touchez un produit pour la voir en grand.` : '');
  $('#b-remplir').hidden = E.ia && !manque; $('#b-remplir').textContent = !E.ia ? 'Connecter le générateur' : E.remplissage ? 'Arrêter' : 'Créer les photos manquantes';
  $('#b-tout').hidden = !attente;
  $('#galerie').replaceChildren(...l.map((p) => {
    const v = aValider(p), n = E.photos.filter((x) => x.produit_id === p.id && x.etat === 'ok').length;
    return el('button', { className: 'tuile', onclick: () => ouvrirPhotos(p) }, image('image', p.photo_id || (v[0] && v[0].id)),
      el('span', {}, p.nom), el('small', { className: v.length ? 'a-valider' : '' }, v.length ? 'À valider' : !p.photo_id ? 'Aucune photo' : n > 1 ? n + ' photos' : '1 photo'));
  }));
  if (!l.length) $('#galerie').append(el('p', { className: 'vide' }, 'Aucun produit ne correspond.'));
  if ($('#d-photos').open) ficherPhotos();
}

const dp = $('#d-photos');
let produit = null, essai = null, demandeIA = null, passage = 0;
function etape(n) { for (const k of ['p-fiche', 'p-reglages', 'p-apercu']) $('#' + k).hidden = k !== n; $$('.erreur', dp).forEach((e) => (e.textContent = '')); dp.scrollTop = 0; }
function ouvrirPhotos(p) { produit = p.id; essai = null; $('h2', dp).textContent = p.nom; etape('p-fiche'); ficherPhotos(); dp.showModal(); }
dp.addEventListener('close', () => { passage++; essai = null; });

function ficherPhotos() {
  const p = E.produits.find((x) => x.id === produit);
  if (!p) return dp.close();
  const v = aValider(p);
  $('#p-propositions').replaceChildren(...v.map((x) => el('div', {}, image('grande', x.id), el('p', {}, 'Cette photo ressemble-t-elle à votre produit ?'),
    el('div', { className: 'actions' }, el('button', { onclick: tenter(() => agir('DELETE', 'photos/' + x.id, null, 'Photo refusée')) }, 'Refuser'),
      el('button', { className: 'fort', onclick: tenter(async () => { await agir('POST', `photos/${x.id}/principale`, {}, 'Photo acceptée'); suivante(); }) }, 'Accepter')))));
  $('#p-fiche > .grande').replaceWith(image('grande', p.photo_id)); $('#p-fiche > .grande').hidden = !p.photo_id; $('#p-etat').hidden = !p.photo_id;
  $('#p-etat').textContent = !p.photo_id ? 'Pas encore de photo : un dessin à la craie est affiché à la place.'
    : p.prix == null ? 'Photo principale. Fixez un prix pour afficher ce produit sur la télévision.' : p.visible ? 'Photo principale, affichée sur la télévision.' : 'Photo principale. Ce produit est masqué sur la télévision.';
  $('#p-generer').textContent = p.photo_id ? 'Générer une nouvelle photo' : 'Générer une photo';
  $('#p-supprimer').hidden = !p.photo_id;
  const pp = E.photos.find((x) => x.id === p.photo_id), dc = pp && pp.decoupe, bf = $('#p-fond');
  bf.hidden = !pp || !(pp.isolee || (dc && dc.non));
  bf.textContent = dc && dc.non ? 'Isoler la viande sur la télé' : 'Garder la photo entière sur la télé';
  bf.onclick = tenter(() => agir('POST', `photos/${pp.id}/fond`, { garder: !(dc && dc.non) }, dc && dc.non ? 'La viande sera isolée sur la télé' : 'Photo entière remise'));
  const autres = E.photos.filter((x) => x.produit_id === p.id && x.id !== p.photo_id && x.etat === 'ok');
  $('#p-autres').replaceChildren(...(autres.length ? [el('h3', {}, 'Photos secondaires'), el('div', { className: 'deux' }, ...autres.map((x) => el('div', {}, image('grande', x.id),
    el('button', { onclick: tenter(() => agir('POST', `photos/${x.id}/principale`, {}, 'Photo principale changée')) }, 'Mettre en principale'),
    el('button', { onclick: () => supprimerPhoto(x.id) }, 'Supprimer'))))] : []));
}
// Après un accord, passe directement à la prochaine photo à valider.
function suivante() {
  const p = E.categories.flatMap((k) => E.produits.filter((x) => x.categorie_id === k.id)).find((x) => aValider(x).length);
  if (!p) { info('Toutes les photos sont validées'); return dp.close(); }
  produit = p.id; $('h2', dp).textContent = p.nom; ficherPhotos(); dp.scrollTop = 0;
}
$('#b-remplir').onclick = tenter(async () => { if (!E.ia) return ouvrirIA(); await agir('POST', 'remplir', { actif: !E.remplissage }); });
$('#b-tout').onclick = tenter(async () => { if (confirm('Accepter toutes les photos sans les vérifier une par une ?')) await agir('POST', 'tout-accepter', {}, 'Photos acceptées'); });
setInterval(async () => { // suit l'avancement sans déranger une saisie en cours
  if (!E || !E.remplissage || document.hidden || $('#v-photos').hidden || $('dialog[open]')) return;
  try { E = await api('GET', 'admin/etat'); if (!$('dialog[open]')) dessinerPhotos(); } catch (e) { /* prochain essai */ }
}, 5000);
const supprimerPhoto = (id) => tenter(async () => { if (confirm('Supprimer définitivement cette photo ?')) await agir('DELETE', 'photos/' + id, null, 'Photo supprimée'); })();
$('#p-supprimer').onclick = () => supprimerPhoto(E.produits.find((x) => x.id === produit).photo_id);

/* Toutes les photos sont mises au même format : 1280 x 720, JPEG lisible par les anciennes télés. */
async function lireImage(url) {
  const i = new Image(); i.src = url;
  try { await i.decode(); } catch (e) { throw new Error('Cette photo n’est pas lisible. Choisissez-en une autre.'); }
  return i;
}
function cadrer() {
  const c = essai.toile, x = c.getContext('2d'), i = essai.image, k = Math.max(1280 / i.naturalWidth, 720 / i.naturalHeight);
  const w = i.naturalWidth * k, h = i.naturalHeight * k, d = $('#p-cadre input').value / 100;
  x.fillStyle = '#0d0a09'; x.fillRect(0, 0, 1280, 720); x.imageSmoothingQuality = 'high'; x.drawImage(i, (1280 - w) * d, (720 - h) * d, w, h);
}
function apercevoir(i, origine) {
  essai = { image: i, origine, toile: el('canvas', { width: 1280, height: 720 }) };
  essai.toile.style.width = '100%';
  $('#p-cadre input').value = 50;
  $('#p-cadre').hidden = Math.abs(i.naturalWidth / i.naturalHeight - 16 / 9) < 0.02;
  $('#p-refaire').hidden = origine !== 'ia';
  $('#p-conseil').textContent = origine === 'ia' ? 'Vérifiez que l’image ressemble bien au produit que vous vendez. Rien n’est enregistré avant votre accord.' : 'Rien n’est enregistré avant votre accord.';
  etape('p-apercu'); const g = $('#p-apercu .grande'); g.className = 'grande pleine'; g.style.backgroundImage = 'none'; g.replaceChildren(essai.toile); cadrer();
}
$('#p-cadre input').oninput = cadrer;
$('#p-fichier').onchange = async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f);
  try { apercevoir(await lireImage(url), 'import'); } catch (e) { info(e.message); } finally { URL.revokeObjectURL(url); }
};
$('#p-generer').onclick = () => { if (!E.ia) return ouvrirIA(); etape('p-reglages'); };
$('#p-retour').onclick = () => { passage++; etape('p-fiche'); };
$('#p-refuser').onclick = () => { passage++; essai = null; etape('p-fiche'); };

async function creer(bouton) {
  const tour = ++passage, texte = bouton.textContent;
  bouton.disabled = true; bouton.textContent = 'Création en cours, patientez…';
  try {
    const d = await api('POST', 'admin/generer', demandeIA);
    const i = await lireImage(`data:image/${d.image.startsWith('iVBOR') ? 'png' : d.image.startsWith('UklG') ? 'webp' : 'jpeg'};base64,${d.image}`);
    if (tour === passage && dp.open) apercevoir(i, 'ia');
  } finally { bouton.textContent = texte; bouton.disabled = false; }
}
formulaire($('#p-reglages'), async (v, f) => { demandeIA = { produit_id: produit, precision: v.precision, qualite: v.qualite }; await creer($('.fort', f)); f.precision.value = ''; });
const surApercu = (f) => async (ev) => {
  const err = $('#p-apercu .erreur'), b = ev.currentTarget, tous = $$('#p-apercu button'); err.textContent = '';
  tous.forEach((x) => x !== $('#p-refuser') && (x.disabled = true));
  try { await f(b); } catch (e) { err.textContent = e.message; }
  tous.forEach((x) => (x.disabled = false));
};
$('#p-refaire').onclick = surApercu((b) => creer(b));
$('#p-accepter').onclick = surApercu(async () => {
  const blob = await new Promise((ok) => essai.toile.toBlob(ok, 'image/jpeg', 0.86));
  await agir('POST', `photos?produit=${produit}&origine=${essai.origine}`, blob, 'Photo enregistrée');
  essai = null; etape('p-fiche');
});

function ouvrirIA() { const d = ouvrir('#d-ia', E.ia ? 'Cloudflare est connecté' : 'Connecter le générateur'); $('.supprimer', d).hidden = !E.ia; }
$('#b-ia').onclick = ouvrirIA;
formulaire($('#d-ia form'), async (v, f) => { await agir('POST', 'ia', v, 'Connecté. Vos photos se préparent.'); f.reset(); $('#d-ia').close(); if (dp.open) dp.close(); });
$('#d-ia .supprimer').onclick = tenter(async () => { if (confirm('Déconnecter le générateur ? Vos photos restent en place.')) { await agir('DELETE', 'ia', null, 'Générateur déconnecté'); $('#d-ia').close(); } });

/* ---------- Vidéo d'ouverture : préparée sur le téléphone, 12 secondes, 1280 x 720, sans le son ---------- */
const MAX_FILM = 12;
async function preparerVideo(fichier, avancer) {
  const v = el('video', { muted: true, playsInline: true, preload: 'auto' }), url = URL.createObjectURL(fichier);
  try {
    await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = () => ko(new Error('Cette vidéo n’est pas lisible sur ce téléphone.')); setTimeout(() => ko(new Error('Cette vidéo ne s’ouvre pas. Essayez-en une autre.')), 20000); v.src = url; });
    if (v.videoHeight > v.videoWidth) throw new Error('Cette vidéo est en hauteur. Filmez avec le téléphone à l’horizontale.');
    const type = window.MediaRecorder && ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp8'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) throw new Error('Ouvrez cette page dans Google Chrome pour envoyer une vidéo.');
    const fin = Math.min(MAX_FILM, isFinite(v.duration) ? v.duration : MAX_FILM);
    if (fin < 2) throw new Error('Cette vidéo est trop courte : filmez une dizaine de secondes.');
    const c = el('canvas', { width: 1280, height: 720 }), x = c.getContext('2d'), k = Math.max(1280 / v.videoWidth, 720 / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
    const image = () => x.drawImage(v, (1280 - w) / 2, (720 - h) / 2, w, h);
    image();
    const bouts = [], r = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 });
    r.ondataavailable = (e) => e.data.size && bouts.push(e.data);
    const arret = new Promise((ok) => (r.onstop = ok));
    await v.play(); r.start(1000);
    const debut = performance.now();
    await new Promise((ok, ko) => (function pas() {
      if (document.hidden) return ko(new Error('Gardez cette page ouverte pendant la préparation, puis recommencez.'));
      image(); avancer(Math.min(1, v.currentTime / fin));
      if (v.ended || v.currentTime >= fin) return ok();
      if (performance.now() - debut > 60000) return ko(new Error('La préparation est trop longue. Essayez une vidéo plus courte.'));
      requestAnimationFrame(pas);
    })());
    const duree = Math.max(1, Math.min(20, (performance.now() - debut) / 1000));
    r.stop(); v.pause(); await arret;
    return { blob: new Blob(bouts, { type: type.split(';')[0] }), duree };
  } finally { v.pause(); v.removeAttribute('src'); URL.revokeObjectURL(url); }
}
$('#v-fichier').onchange = async (ev) => {
  const i = ev.target, err = $('#bloc-video .erreur'), t = $('#v-etat'); if (!i.files[0]) return;
  err.textContent = ''; i.disabled = true;
  try {
    const { blob, duree } = await preparerVideo(i.files[0], (p) => (t.textContent = `Préparation : ${Math.round(p * 100)} %. Gardez cette page ouverte.`));
    t.textContent = 'Envoi de la vidéo…';
    await agir('POST', 'video?duree=' + duree.toFixed(2), blob, 'Vidéo enregistrée');
  } catch (e) { err.textContent = e.message; }
  i.disabled = false; i.value = ''; dessinerVideo();
};
$('#v-supprimer').onclick = tenter(async () => { if (confirm('Supprimer la vidéo ? L’écran ouvrira avec vos photos.')) await agir('DELETE', 'video', null, 'Vidéo supprimée'); });
function dessinerVideo() {
  const b = $('#v-vue'), id = E.video ? E.video.id : '';
  $('#v-etat').textContent = id ? 'Cette vidéo ouvre chaque tour de l’écran.' : 'Pas encore de vidéo : l’écran ouvre avec vos photos.';
  $('#v-supprimer').hidden = !id;
  if (b.dataset.id !== id) { b.dataset.id = id; b.replaceChildren(...(id ? [el('video', { src: '/video/' + id, muted: true, loop: true, autoplay: true, playsInline: true })] : [])); }
}

/* ---------- Écran TV ---------- */
formulaire($('#f-reglages'), (v, f) => (v.mention = f.mention.checked, agir('POST', 'reglages', v, 'Réglages enregistrés')));
formulaire($('#f-mdp'), async (v, f) => { await api('POST', 'admin/motdepasse', v); f.reset(); info('Mot de passe changé'); });
$('#b-actualiser').onclick = tenter(async () => { E = await api('GET', 'admin/etat'); dessiner(); info('Actualisé'); });
$('#b-sortir').onclick = tenter(async () => { await api('POST', 'deconnexion'); montrer(false); });
$('#adresse').textContent = location.host + '/tv';

function vue(n) {
  $$('nav button').forEach((b) => (b.dataset.vue === n ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  for (const k of ['produits', 'photos', 'promotions', 'ecran']) $('#v-' + k).hidden = k !== n;
  $('#apercu').replaceChildren(...(n === 'ecran' ? [el('iframe', { src: '/tv?apercu=1', title: 'Aperçu de la télévision' })] : []));
  if (n === 'ecran' && E) { dessinerVideo(); const f = $('#f-reglages'); for (const k of ['message', 'duree_page', 'duree_promo', 'luminosite']) f[k].value = E.reglages[k]; f.mention.checked = E.reglages.mention; }
  scrollTo(0, 0);
}
$$('nav button').forEach((b) => (b.onclick = () => vue(b.dataset.vue)));
function montrer(ouvert) { $('#connexion').hidden = ouvert; $('#app').hidden = !ouvert; if (!ouvert) { E = null; $('#apercu').replaceChildren(); } }
async function entrer() { E = await api('GET', 'admin/etat'); montrer(true); dessiner(); vue('produits'); }
formulaire($('#f-connexion'), async (v, f) => { await api('POST', 'connexion', v); f.reset(); await entrer(); });
entrer().catch((e) => { montrer(false); if (!/Connectez-vous/.test(e.message)) $('#f-connexion .erreur').textContent = e.message; });
