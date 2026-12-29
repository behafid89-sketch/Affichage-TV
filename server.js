'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { promisify } = require('util');
const { Pool } = require('pg');
const sharp = require('sharp');
const { spawn } = require('child_process');
const HOLO = 1; // à augmenter avec VERSION de hologramme.js : les photos sont refaites
const { detourer, VERSION } = require('./decoupe');
const { CATALOGUE, cle, consignePhoto } = require('./catalogue');
sharp.cache(false); sharp.concurrency(1);
const scrypt = promisify(crypto.scrypt);

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const S = 'affichage_tv'; // schéma séparé : invisible depuis l'API publique de Supabase
const SESSION_JOURS = 30;
const CATEGORIES = ['Bœuf', 'Agneau', 'Veau', 'Volaille', 'Abats', 'Canard', 'Rôtis', 'Charcuterie', 'Boisson', 'Grillades'];
const UNITES = ['kg', 'pièce', 'lot', 'barquette', '100 g'];
const REGLAGES = { message: '', duree_page: 12, duree_promo: 8, mention: true, luminosite: 2 };

class Erreur extends Error { constructor(code, msg) { super(msg); this.code_http = code; } }

/* ---------- Base de données ---------- */
// Accepte un mot de passe contenant des caractères spéciaux ou laissé entre [crochets].
function lireAdresse(url, motDePasse) {
  const m = /^postgres(?:ql)?:\/\/([^:/]+):(.*)@([^@/:]+)(?::(\d+))?\/([^?]+)/.exec(String(url || '').trim());
  if (!m) throw new Error("DATABASE_URL absente ou mal copiée (elle doit commencer par postgresql://)");
  let mdp = m[2].replace(/^\[(.*)\]$/, '$1');
  try { mdp = decodeURIComponent(mdp); } catch (e) { /* mot de passe brut */ }
  if (motDePasse) mdp = String(motDePasse).trim(); // DB_PASSWORD, saisi à part, remplace celui de l'adresse
  const local = /^(localhost|127\.0\.0\.1)$/.test(m[3]);
  const ca = process.env.DB_CA;
  return {
    user: decodeURIComponent(m[1]), password: mdp, host: m[3], port: +(m[4] || 5432), database: m[5],
    ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
    max: 4, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000
  };
}

let pool = null;
let pret = false;
let panne = 'Démarrage en cours';
let secret = null;
let cache = null;
const tele = { ips: '', vue: 0, ua: '', plein: false };
const q = (sql, p) => pool.query(sql, p);

const SCHEMA = `
create schema if not exists ${S};
create table if not exists ${S}.photos (
  id text primary key, donnees bytea not null, cree timestamptz not null default now());
create table if not exists ${S}.categories (
  id serial primary key, nom text not null, position int not null default 0);
create table if not exists ${S}.produits (
  id serial primary key, nom text not null, detail text not null default '',
  categorie_id int not null references ${S}.categories(id) on delete restrict,
  prix int not null check (prix >= 0), unite text not null default 'kg',
  photo_id text references ${S}.photos(id) on delete set null,
  visible boolean not null default true, position int not null default 0);
create table if not exists ${S}.promotions (
  id serial primary key, produit_id int references ${S}.produits(id) on delete cascade,
  titre text not null default '', detail text not null default '',
  prix int not null check (prix >= 0), ancien_prix int, unite text not null default 'kg',
  photo_id text references ${S}.photos(id) on delete set null,
  debut date, fin date, active boolean not null default true, position int not null default 0);
create table if not exists ${S}.reglages (cle text primary key, valeur jsonb not null);
create table if not exists ${S}.videos (id text primary key, donnees bytea not null, type text not null, duree real not null, cree timestamptz not null default now());
alter table ${S}.videos enable row level security;
alter table ${S}.produits alter column prix drop not null;
alter table ${S}.photos add column if not exists produit_id int references ${S}.produits(id) on delete cascade;
alter table ${S}.photos add column if not exists origine text not null default 'import';
alter table ${S}.photos add column if not exists etat text not null default 'ok'; -- 'proposition' : à valider
alter table ${S}.photos add column if not exists detoure bytea;
alter table ${S}.photos add column if not exists decoupe jsonb; -- null : à examiner, {l,h,c} : fond blanc enlevé, sans l : photo gardée telle quelle
alter table ${S}.photos add column if not exists holo bytea;
alter table ${S}.photos add column if not exists holo_info jsonb; -- viande isolée pour l'écran du futur ; sans l : photo gardée entière
create index if not exists photos_produit on ${S}.photos(produit_id);
update ${S}.photos f set produit_id=p.id from ${S}.produits p where p.photo_id=f.id and f.produit_id is null;
alter table ${S}.photos enable row level security;
alter table ${S}.categories enable row level security;
alter table ${S}.produits enable row level security;
alter table ${S}.promotions enable row level security;
alter table ${S}.reglages enable row level security;`;

async function lire(cle) { const r = await q(`select valeur from ${S}.reglages where cle=$1`, [cle]); return r.rows[0] && r.rows[0].valeur; }
async function ecrire(cle, v) { await q(`insert into ${S}.reglages values($1,$2) on conflict (cle) do update set valeur=excluded.valeur`, [cle, JSON.stringify(v)]); }

async function hacher(mdp) {
  const sel = crypto.randomBytes(16);
  return sel.toString('hex') + ':' + (await scrypt(mdp, sel, 64)).toString('hex');
}
async function verifier(mdp, h) {
  if (!h) return false;
  const [sel, attendu] = h.split(':');
  const r = await scrypt(mdp, Buffer.from(sel, 'hex'), 64);
  return crypto.timingSafeEqual(r, Buffer.from(attendu, 'hex'));
}

async function preparer() {
  const env = (process.env.ADMIN_PASSWORD || '').trim();
  const bdd = (process.env.DB_PASSWORD || '').trim();
  const soucis = [];
  if (!env) soucis.push('ADMIN_PASSWORD est absent ou vide');
  else if (env === 'A-CHANGER') soucis.push('ADMIN_PASSWORD contient encore A-CHANGER');
  else if (env.length < 10) soucis.push('ADMIN_PASSWORD a été changé mais fait moins de 10 caractères');
  if (bdd === 'A-CHANGER') soucis.push('DB_PASSWORD contient encore A-CHANGER');
  else if (/^postgres(ql)?:/.test(bdd)) soucis.push("DB_PASSWORD contient toute l'adresse au lieu du seul mot de passe");
  if (soucis.length) throw new Error(soucis.join(' ; '));
  const cfg = lireAdresse(process.env.DATABASE_URL, process.env.DB_PASSWORD);
  if (!pool) { pool = new Pool(cfg); pool.on('error', (e) => console.error('Base :', e.message)); }
  await q(SCHEMA);
  if (!(await lire('categories_creees'))) {
    for (let i = 0; i < CATEGORIES.length; i++) await q(`insert into ${S}.categories(nom,position) values($1,$2)`, [CATEGORIES[i], i]);
    await ecrire('categories_creees', true);
  }
  if (!(await lire('catalogue_cree'))) { await creerCatalogue(); await ecrire('catalogue_cree', true); }
  // Une seule fois, à la demande de la boucherie : les gésiers confits de 350 g sont vendus à la pièce, pas au kilo
  if (!(await lire('gesiers_piece'))) {
    const g = await q(`update ${S}.produits set unite='pièce' where unite='kg' and prix=1090 and nom ~* 'g.siers\\s+confits.*350' returning nom`);
    console.log('Gésiers à la pièce : ' + g.rows.length); await ecrire('gesiers_piece', true);
  }
  // Mot de passe oublié : changer ADMIN_PASSWORD chez l'hébergeur le réinitialise.
  if (!(await verifier(env, await lire('mdp_hebergeur')))) {
    const h = await hacher(env);
    await ecrire('mdp_hebergeur', h);
    await ecrire('mdp_admin', h);
    await ecrire('secret', crypto.randomBytes(32).toString('hex'));
  }
  secret = await lire('secret');
  await charger();
  await nettoyerPhotos();
  await relireDecoupes(); await relireHolos();
  pret = true; panne = '';
  remplir(); decouper().then(preparerHolos);
}

// Ajoute les produits du catalogue qui manquent. Sans prix, ils n'apparaissent pas sur la télévision.
async function creerCatalogue() {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const rayons = (await c.query(`select id,nom from ${S}.categories`)).rows;
    const connus = new Set((await c.query(`select nom from ${S}.produits`)).rows.map((p) => cle(p.nom)));
    for (const [rayon, liste] of Object.entries(CATALOGUE)) {
      let k = rayons.find((x) => cle(x.nom) === cle(rayon));
      if (!k) { k = (await c.query(`insert into ${S}.categories(nom,position) values($1,(select coalesce(max(position),0)+1 from ${S}.categories)) returning id,nom`, [rayon])).rows[0]; rayons.push(k); }
      for (const nom of Object.keys(liste)) {
        if (connus.has(cle(nom))) continue;
        await c.query(`insert into ${S}.produits(nom,categorie_id,prix,position) values($1,$2,null,(select coalesce(max(position),0)+1 from ${S}.produits))`, [nom, k.id]);
      }
    }
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}

async function charger() {
  const [c, p, o, r, f, ia, rem, vid] = await Promise.all([
    q(`select id,nom,position from ${S}.categories order by position,id`),
    q(`select id,nom,detail,categorie_id,prix,unite,photo_id,visible,position from ${S}.produits order by position,id`),
    q(`select id,produit_id,titre,detail,prix,ancien_prix,unite,photo_id,to_char(debut,'YYYY-MM-DD') debut,to_char(fin,'YYYY-MM-DD') fin,active,position from ${S}.promotions order by position,id`),
    lire('ecran'),
    q(`select id,produit_id,origine,etat,decoupe,holo_info ? 'l' as isolee from ${S}.photos where produit_id is not null order by cree,id`),
    lire('ia'), lire('remplissage'),
    q(`select id,type,duree from ${S}.videos order by cree desc limit 1`)
  ]);
  cache = { categories: c.rows, produits: p.rows, promotions: o.rows, reglages: Object.assign({}, REGLAGES, r), photos: f.rows, ia: !!ia, remplissage: !!rem, video: vid.rows[0] || null };
}

/* ---------- Fond blanc enlevé, une photo à la fois, en arrière-plan ---------- */
let decoupes = new Map(), decoupage = false;
async function relireDecoupes() {
  const r = await q(`select id,decoupe from ${S}.photos where decoupe ? 'l'`);
  decoupes = new Map(r.rows.map((f) => [f.id, f.decoupe]));
}
async function decouper() {
  if (decoupage || !pret) return;
  decoupage = true; let faites = 0;
  try {
    for (;;) {
      const r = await q(`select id,donnees from ${S}.photos f where (decoupe is null or (not decoupe ? 'non' and coalesce((decoupe->>'v')::int,0)<>${VERSION})) and (exists (select 1 from ${S}.produits where photo_id=f.id) or exists (select 1 from ${S}.promotions where photo_id=f.id)) limit 1`);
      if (!r.rows[0]) break;
      let d = null;
      try { d = await detourer(r.rows[0].donnees); } catch (e) { console.error('Détourage :', e.message); }
      await q(`update ${S}.photos set detoure=$2,decoupe=$3 where id=$1 and (decoupe is null or not decoupe ? 'non')`, [r.rows[0].id, d && d.image, JSON.stringify(d ? { l: d.largeur, h: d.hauteur, c: d.coupe, v: VERSION } : { v: VERSION })]);
      faites++;
      await new Promise((ok) => setTimeout(ok, 300));
    }
    // La télé ne reçoit le résultat qu'à la fin : la page n'est pas relancée à chaque photo.
    if (faites) { await charger(); await relireDecoupes(); }
  } catch (e) { console.error('Détourage :', e.message); } finally { decoupage = false; }
}

/* ---------- Écran du futur : chaque viande isolée par un petit réseau de neurones, dans un processus à part ---------- */
let holos = new Map(), enHolo = false;
async function relireHolos() {
  const r = await q(`select id,holo_info from ${S}.photos where holo_info ? 'l'`);
  holos = new Map(r.rows.map((f) => [f.id, f.holo_info]));
}
const isoler = (photo) => new Promise((ok, ko) => {
  const p = spawn(process.execPath, ['--max-old-space-size=100', path.join(__dirname, 'hologramme.js')], { stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: process.env.PATH, MALLOC_ARENA_MAX: '1' } });
  const l = []; let err = ''; const g = setTimeout(() => p.kill('SIGKILL'), 120e3);
  p.stdout.on('data', (c) => l.push(c)); p.stderr.on('data', (c) => { err = (err + c).slice(-300); }); p.stdin.on('error', () => {});
  p.on('error', ko); p.on('close', (code) => {
    clearTimeout(g); const b = Buffer.concat(l), i = b.indexOf(10);
    if (code !== 0 || i < 0) return ko(new Error(err || 'arrêt ' + code));
    ok({ info: JSON.parse(b.toString('utf8', 0, i)), image: b.length > i + 1 ? b.subarray(i + 1) : null });
  });
  p.stdin.end(photo);
});
async function preparerHolos() {
  if (enHolo || decoupage || !pret) return;
  enHolo = true; let faites = 0;
  try {
    for (;;) {
      const r = await q(`select id,donnees from ${S}.photos f where (holo_info is null or coalesce((holo_info->>'v')::int,0)<>${HOLO}) and (exists (select 1 from ${S}.produits where photo_id=f.id) or exists (select 1 from ${S}.promotions where photo_id=f.id)) limit 1`);
      if (!r.rows[0]) break;
      const id = r.rows[0].id;
      // Notée comme faite AVANT : si la mémoire manque et que le site redémarre, on ne recommence pas la même en boucle.
      await q(`update ${S}.photos set holo=null,holo_info=$2 where id=$1`, [id, JSON.stringify({ v: HOLO, essai: true })]);
      try {
        const d = await isoler(r.rows[0].donnees);
        await q(`update ${S}.photos set holo=$2,holo_info=$3 where id=$1`, [id, d.image, JSON.stringify(d.info)]);
      } catch (e) { console.error('Hologramme :', e.message); }
      if (++faites % 6 === 0) await relireHolos();
      await new Promise((ok) => setTimeout(ok, 1500));
    }
    if (faites) await relireHolos();
  } catch (e) { console.error('Hologramme :', e.message); } finally { enHolo = false; }
}

// Garde une journée de marge : la télé peut encore afficher l'ancienne photo.
const nettoyerPhotos = () => q(`delete from ${S}.photos f where cree < now() - interval '1 day' and produit_id is null
  and not exists (select 1 from ${S}.produits where photo_id=f.id)
  and not exists (select 1 from ${S}.promotions where photo_id=f.id)`);

/* ---------- Données envoyées à la télévision ---------- */
const jourParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
// L'heure de Paris, pour l'horloge de l'écran : celle de la télé peut être fausse.
function heureParis(d = new Date()) {
  const p = {}; for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(d)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
const enCours = (o, j) => o.active && (!o.debut || o.debut <= j) && (!o.fin || o.fin >= j);

// Accents et œ remis à l'écran ; ce qui est saisi dans l'admin n'est pas modifié.
const MOTS = { boeuf: 'bœuf', coeur: 'cœur', epaule: 'épaule', gite: 'gîte', cote: 'côte', cotes: 'côtes', cotelette: 'côtelette', cotelettes: 'côtelettes', fermiere: 'fermière', entrecote: 'entrecôte', hache: 'haché', hachee: 'hachée', carre: 'carré', pave: 'pavé', roti: 'rôti', decouverte: 'découverte', speciale: 'spéciale', 'paté': 'pâté', 'patés': 'pâtés', algerien: 'algérien', algerienne: 'algérienne', canarad: 'canard', qeue: 'queue' };
const soigner = (t) => String(t || '').replace(/[A-Za-zÀ-ÿœŒ]+/g, (m) => {
  const b = MOTS[m.toLowerCase()]; return !b ? m : /^[A-ZÀ-Þ]/.test(m) ? b[0].toUpperCase() + b.slice(1) : b;
}).replace(/'/g, '’');
const soignerDetail = (t) => /^\s*esp\.?\s*$/i.test(t || '') ? 'Espagne' : soigner(t);

function vueTele(c, jour, coupes, holos) {
  const entieres = new Set((c.photos || []).filter((f) => f.decoupe && f.decoupe.non).map((f) => f.id)); // « Garder la photo entière »
  const forme = (id) => { if (entieres.has(id)) return {}; const f = id && coupes && coupes.get(id); const h = id && holos && holos.get(id); return Object.assign(f ? { decoupe: f } : {}, h ? { holo: h.v, forme: +(h.h / h.l).toFixed(3) } : {}); };
  const actives = c.promotions.filter((o) => enCours(o, jour));
  const parProduit = new Map(c.produits.map((p) => [p.id, p]));
  const promoDe = new Map();
  const promos = [];
  const ia = new Set((c.photos || []).filter((f) => f.origine === 'ia').map((f) => f.id));
  const illustre = (id) => !!(c.reglages.mention && id && ia.has(id));
  for (const o of actives) {
    const p = o.produit_id && parProduit.get(o.produit_id);
    if (p && !p.visible) continue;
    if (p && !promoDe.has(p.id)) promoDe.set(p.id, o);
    promos.push(Object.assign({
      titre: soigner(o.titre || (p ? p.nom : '')), detail: soignerDetail(o.detail || (p ? p.detail : '')), prix: o.prix,
      ancien: p ? (o.unite === p.unite && p.prix > o.prix ? p.prix : null) : o.ancien_prix,
      unite: o.unite, photo: o.photo_id || (p && p.photo_id) || null, fin: o.fin,
      illustration: illustre(o.photo_id || (p && p.photo_id))
    }, forme(o.photo_id || (p && p.photo_id))));
  }
  const rayons = c.categories.map((k) => ({
    nom: k.nom,
    produits: c.produits.filter((p) => p.visible && p.prix != null && p.categorie_id === k.id).map((p) => {
      const o = promoDe.get(p.id);
      const ok = o && o.unite === p.unite && o.prix < p.prix;
      return Object.assign({ nom: soigner(p.nom), detail: soignerDetail(p.detail), prix: ok ? o.prix : p.prix, ancien: ok ? p.prix : null, unite: p.unite, photo: p.photo_id, illustration: illustre(p.photo_id) }, forme(p.photo_id));
    })
  })).filter((k) => k.produits.length);
  return { rayons, promos, message: c.reglages.message, duree_page: c.reglages.duree_page, duree_promo: c.reglages.duree_promo, luminosite: c.reglages.luminosite || 2, video: c.video ? { id: c.video.id, duree: c.video.duree } : null };
}
const empreinte = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

/* ---------- Validation ---------- */
const texte = (v, max, nom) => {
  const t = String(v == null ? '' : v).trim();
  if (nom && !t) throw new Erreur(400, `Remplissez le champ « ${nom} ».`);
  if (t.length > max) throw new Erreur(400, `Texte trop long (${max} caractères maximum).`);
  return t;
};
function centimes(v, nom) {
  const t = String(v == null ? '' : v).replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) throw new Erreur(400, `${nom} : écrivez un prix comme 14,90.`);
  const c = Math.round(parseFloat(t) * 100);
  if (c <= 0) throw new Erreur(400, `${nom} : le prix doit être supérieur à zéro.`);
  return c;
}
const entier = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new Erreur(400, 'Identifiant invalide.'); return n; };
const unite = (v) => { if (!UNITES.includes(v)) throw new Erreur(400, 'Unité inconnue.'); return v; };
const photo = (v) => { if (!v) return null; if (!/^[a-f0-9]{32}$/.test(v)) throw new Erreur(400, 'Photo invalide.'); return v; };
const jour = (v) => {
  if (!v) return null;
  if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) throw new Erreur(400, 'Date invalide.');
  return v;
};
const borne = (v, a, b) => { const n = Math.round(Number(v)); if (!(n >= a && n <= b)) throw new Erreur(400, `La durée doit être entre ${a} et ${b} secondes.`); return n; };

/* ---------- HTTP ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const fichiers = new Map();
for (const f of fs.readdirSync(PUB)) fichiers.set('/' + f, { corps: fs.readFileSync(path.join(PUB, f)), type: TYPES[path.extname(f)] || 'application/octet-stream' });
const BUILD = empreinte(Buffer.concat(['/tv.html', '/tv.js', '/tv.css', '/modeles.css', '/futur.html', '/actuel.html'].map((f) => fichiers.get(f).corps)));
const FUTUR = empreinte(Buffer.concat(['/futur.html', '/futur.js', '/futur.css', '/actuel.html', '/actuel.js', '/actuel.css'].map((f) => fichiers.get(f).corps)));
const PAGES = { '/tv': '/actuel.html', '/futur': '/futur.html', '/tv-ancien': '/tv.html', '/admin': '/admin.html', '/aide': '/aide.html' };

const SECU = {
  'X-Affichage': '1', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'SAMEORIGIN', 'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'"
};
function envoyer(res, code, corps, type, plus) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, SECU, plus));
  res.end(typeof corps === 'string' || Buffer.isBuffer(corps) ? corps : JSON.stringify(corps));
}
function recevoir(req, max) {
  return new Promise((ok, ko) => {
    const m = []; let n = 0;
    req.on('data', (d) => { n += d.length; if (n > max) { ko(new Erreur(413, 'Fichier trop lourd.')); req.destroy(); } else m.push(d); });
    req.on('end', () => ok(Buffer.concat(m)));
    req.on('error', ko);
  });
}
async function json(req) {
  try { const v = JSON.parse((await recevoir(req, 20000)).toString('utf8')); if (v && typeof v === 'object') return v; } catch (e) { if (e.code_http) throw e; }
  throw new Erreur(400, 'Demande illisible.');
}

/* ---------- Connexion ---------- */
const signer = (t) => crypto.createHmac('sha256', secret).update(t).digest('hex');
function connecte(req) {
  const m = /(?:^|;\s*)session=(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie || '');
  if (!m || +m[1] < Date.now()) return false;
  return crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(signer(m[1])));
}
function cookie(req, vide) {
  const fin = String(Date.now() + SESSION_JOURS * 864e5);
  const sur = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return { 'Set-Cookie': `session=${vide ? '' : fin + '.' + signer(fin)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${vide ? 0 : SESSION_JOURS * 86400}${sur}` };
}
const echecs = new Map();
const QUART = 15 * 60e3;
function essais(cle) {
  const e = echecs.get(cle);
  if (!e || Date.now() - e.t > QUART) { echecs.set(cle, { n: 0, t: Date.now() }); return echecs.get(cle); }
  return e;
}
setInterval(() => { for (const [k, e] of echecs) if (Date.now() - e.t > QUART) echecs.delete(k); }, QUART).unref();

/* ---------- Génération de photos : FLUX.2 chez Cloudflare Workers AI ---------- */
const IA_URL = process.env.IA_URL || 'https://api.cloudflare.com/client/v4'; // remplacé seulement pour les tests
const MODELES = { rapide: '@cf/black-forest-labs/flux-2-klein-4b', superieure: '@cf/black-forest-labs/flux-2-klein-9b' };
// La clé est chiffrée avant d'aller dans la base et n'est jamais renvoyée au téléphone.
const cleCoffre = () => crypto.createHash('sha256').update('coffre-ia:' + (process.env.DB_PASSWORD || process.env.DATABASE_URL)).digest();
function chiffrer(t) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', cleCoffre(), iv);
  const d = Buffer.concat([c.update(t, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64');
}
function dechiffrer(t) {
  try {
    const b = Buffer.from(t, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', cleCoffre(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch (e) { throw new Erreur(409, 'Le générateur doit être reconnecté : ouvrez Photos, puis « Réglages ».'); }
}
async function appelIA(compte, jeton, chemin, options, delai) {
  let r;
  try { r = await fetch(`${IA_URL}/accounts/${compte}/ai/${chemin}`, Object.assign({ headers: { Authorization: 'Bearer ' + jeton }, signal: AbortSignal.timeout(delai) }, options)); }
  catch (e) { throw new Erreur(502, 'Le générateur ne répond pas. Réessayez dans un instant.'); }
  const d = await r.json().catch(() => null);
  if (r.ok && d && d.success !== false) return d;
  const err = (d && d.errors && d.errors[0]) || {}, msg = String(err.message || '');
  console.error('Générateur :', r.status, err.code || '', msg.slice(0, 200));
  if (err.code === 4006 || /neurons|daily free allocation/i.test(msg)) throw new Erreur(429, 'Le quota gratuit du jour est épuisé. Il revient chaque nuit, vers 1 h ou 2 h.');
  if (r.status === 429) throw new Erreur(429, 'Le générateur est très demandé. Réessayez dans une minute.');
  if (r.status === 401 || r.status === 403 || err.code === 10000) throw new Erreur(400, 'Cloudflare refuse cette clé. Vérifiez l’identifiant de compte et la clé.');
  if (r.status === 404 || err.code === 7003) throw new Erreur(400, 'Identifiant de compte Cloudflare introuvable.');
  if (/flagged|nsfw|safety/i.test(msg)) throw new Erreur(422, 'Le générateur a refusé cette image. Modifiez la précision et réessayez.');
  throw new Erreur(502, 'Le générateur a renvoyé une erreur. Réessayez dans un instant.');
}
async function connecterIA(d) {
  const compte = String(d.compte || '').trim().toLowerCase(), jeton = String(d.jeton || '').trim();
  if (!/^[a-f0-9]{32}$/.test(compte)) throw new Erreur(400, 'L’identifiant de compte doit contenir 32 caractères (chiffres et lettres de a à f).');
  if (!/^[\w-]{30,200}$/.test(jeton)) throw new Erreur(400, 'La clé semble incomplète. Copiez-la en entier.');
  await appelIA(compte, jeton, 'models/search?per_page=1', {}, 15000);
  await ecrire('ia', { compte, jeton: chiffrer(jeton) });
}
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function genererPhoto(p, precision, qualite) {
  const ia = await lire('ia');
  if (!ia) throw new Erreur(409, 'Connectez d’abord le générateur de photos.');
  const rayon = (cache.categories.find((k) => k.id === p.categorie_id) || {}).nom || '';
  const f = new FormData();
  f.append('prompt', consignePhoto(p.nom, rayon, precision));
  f.append('width', '1280'); f.append('height', '720');
  f.append('seed', String(crypto.randomInt(1, 2147483647)));
  const r = await appelIA(ia.compte, dechiffrer(ia.jeton), 'run/' + (MODELES[qualite] || MODELES.rapide), { method: 'POST', body: f }, 90000);
  const image = r.result && r.result.image;
  if (typeof image !== 'string' || image.length < 1000) throw new Erreur(502, 'Le générateur n’a pas renvoyé d’image. Réessayez.');
  return sharp(Buffer.from(image, 'base64')).resize(1280, 720, { fit: 'cover' }).jpeg({ quality: 88 }).toBuffer();
}

// Crée une proposition pour chaque produit sans photo. Rien ne va sur la télévision avant validation.
let auTravail = false;
async function remplir() {
  if (auTravail) return;
  auTravail = true;
  const rates = new Map();
  try {
    while (cache.ia && (await lire('remplissage'))) {
      const p = cache.produits.find((x) => !x.photo_id && !cache.photos.some((f) => f.produit_id === x.id) && (rates.get(x.id) || 0) < 3);
      if (!p) { await ecrire('remplissage', false); await charger(); console.log('Photos : terminé.'); break; }
      try {
        const b = await genererPhoto(p, '', 'rapide'), id = crypto.randomBytes(16).toString('hex');
        await q(`insert into ${S}.photos(id,donnees,produit_id,origine,etat) select $1,$2,id,'ia','proposition' from ${S}.produits where id=$3`, [id, b, p.id]);
        await charger(); console.log('Photo proposée :', p.nom, id);
      } catch (e) {
        rates.set(p.id, (rates.get(p.id) || 0) + 1); console.error('Photo ratée :', p.nom, e.message);
        if (e.code_http === 429 || e.code_http === 400 || e.code_http === 409) { await ecrire('remplissage', false); await charger(); break; } // quota ou clé : inutile d'insister
        await pause(5000);
      }
      await pause(1000);
    }
  } catch (e) { console.error('Photos :', e.message); } finally { auTravail = false; }
}

let enGeneration = false;
async function generer(d) {
  const p = cache.produits.find((x) => x.id === entier(d.produit_id));
  if (!p) throw new Erreur(404, 'Ce produit a été supprimé entre-temps.');
  const precision = texte(d.precision, 200);
  if (enGeneration) throw new Erreur(429, 'Une photo est déjà en préparation. Attendez quelques secondes.');
  enGeneration = true;
  try { return { image: (await genererPhoto(p, precision, d.qualite)).toString('base64') }; } // aperçu seulement : rien n'est enregistré avant validation
  finally { enGeneration = false; }
}

/* ---------- Vidéo d'ouverture : gardée en mémoire, envoyée par morceaux comme le demandent les télés ---------- */
let film = null;
async function envoyerVideo(req, res, id) {
  if (!film || film.id !== id) {
    const r = await q(`select donnees,type from ${S}.videos where id=$1`, [id]);
    if (!r.rows[0]) throw new Erreur(404, 'Vidéo introuvable.');
    film = { id, corps: r.rows[0].donnees, type: r.rows[0].type };
  }
  const n = film.corps.length, plus = { 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let corps = film.corps, code = 200;
  if (m && (m[1] || m[2])) {
    const a = m[1] ? +m[1] : Math.max(0, n - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
    if (a > z) return envoyer(res, 416, '', film.type, { 'Content-Range': `bytes */${n}` });
    corps = film.corps.subarray(a, z + 1); code = 206; plus['Content-Range'] = `bytes ${a}-${z}/${n}`;
  }
  plus['Content-Length'] = corps.length;
  envoyer(res, code, corps, film.type, plus);
}

/* ---------- API administrateur ---------- */
const TABLES = { produits: 'produits', promotions: 'promotions', categories: 'categories' };
const etat = () => Object.assign({}, cache, { aujourdhui: jourParis(), tele: { depuis: tele.vue ? Math.round((Date.now() - tele.vue) / 1000) : null, ua: tele.ua, plein: tele.plein } });

async function admin(req, res, chemin) {
  const M = req.method;
  if (M === 'GET' && chemin === 'etat') return envoyer(res, 200, etat());
  if (M === 'POST' && chemin === 'photos') {
    const s = new URL(req.url, 'http://x').searchParams;
    const pid = s.get('produit') ? entier(s.get('produit')) : null;
    const b = await recevoir(req, 3e6);
    if (!(b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) throw new Erreur(400, "Cette image n'est pas lisible. Choisissez une autre photo.");
    const id = crypto.randomBytes(16).toString('hex');
    if (pid && !cache.produits.some((p) => p.id === pid)) throw new Erreur(404, 'Ce produit a été supprimé entre-temps.');
    await q(`insert into ${S}.photos(id,donnees,produit_id,origine) values($1,$2,$3,$4)`, [id, b, pid, s.get('origine') === 'ia' ? 'ia' : 'import']);
    if (pid) { // la photo validée devient la principale, l'ancienne reste en secondaire
      await q(`update ${S}.produits set photo_id=$1 where id=$2`, [id, pid]);
      await charger(); return envoyer(res, 200, etat());
    }
    return envoyer(res, 200, { id });
  }
  const ph = /^photos\/([a-f0-9]{32})(\/principale|\/fond)?$/.exec(chemin);
  if (ph) {
    const f = cache.photos.find((x) => x.id === ph[1]);
    if (!f) throw new Erreur(404, 'Cette photo a déjà été supprimée.');
    if (M === 'POST' && ph[2] === '/fond') { // garder le fond d'origine, ou l'enlever de nouveau
      const d = await json(req);
      await q(`update ${S}.photos set detoure=null,decoupe=$2 where id=$1`, [f.id, d.garder ? '{"non":true}' : null]);
      await relireDecoupes(); decouper();
    }
    else if (M === 'POST' && ph[2]) {
      await q(`update ${S}.photos set etat='ok' where id=$1`, [f.id]);
      await q(`update ${S}.produits set photo_id=$1 where id=$2`, [f.id, f.produit_id]);
    }
    else if (M === 'DELETE' && !ph[2]) {
      await q(`delete from ${S}.photos where id=$1`, [f.id]);
      const reste = cache.photos.filter((x) => x.produit_id === f.produit_id && x.id !== f.id && x.etat === 'ok').pop();
      if (reste) await q(`update ${S}.produits set photo_id=$1 where id=$2 and photo_id is null`, [reste.id, f.produit_id]);
    } else throw new Erreur(405, 'Action non permise.');
    await charger(); return envoyer(res, 200, etat());
  }
  if (chemin === 'video' && M === 'POST') { // la vidéo d'ouverture : une seule, la dernière envoyée
    const duree = Number(new URL(req.url, 'http://x').searchParams.get('duree'));
    if (!(duree >= 1 && duree <= 20)) throw new Erreur(400, 'La vidéo doit durer entre 1 et 20 secondes.');
    const b = await recevoir(req, 16e6);
    const type = b.toString('latin1', 4, 8) === 'ftyp' ? 'video/mp4' : b.length > 100 && b.readUInt32BE(0) === 0x1a45dfa3 ? 'video/webm' : null;
    if (!type) throw new Erreur(400, 'Cette vidéo n’est pas lisible. Choisissez-en une autre.');
    const id = crypto.randomBytes(16).toString('hex');
    await q(`insert into ${S}.videos(id,donnees,type,duree) values($1,$2,$3,$4)`, [id, b, type, duree]);
    await q(`delete from ${S}.videos where id<>$1`, [id]);
    await charger(); return envoyer(res, 200, etat());
  }
  if (chemin === 'video' && M === 'DELETE') { await q(`delete from ${S}.videos`); await charger(); return envoyer(res, 200, etat()); }
  if (M === 'POST' && chemin === 'remplir') {
    const d = await json(req);
    await ecrire('remplissage', !!d.actif); await charger(); if (d.actif) remplir();
    return envoyer(res, 200, etat());
  }
  if (M === 'POST' && chemin === 'tout-accepter') {
    await q(`update ${S}.produits p set photo_id=f.id from (select distinct on (produit_id) id,produit_id from ${S}.photos where etat='proposition' order by produit_id,cree) f where f.produit_id=p.id and p.photo_id is null`);
    await q(`update ${S}.photos set etat='ok' where etat='proposition'`);
    await charger(); return envoyer(res, 200, etat());
  }
  if (M === 'POST' && chemin === 'generer') return envoyer(res, 200, await generer(await json(req)));
  if (chemin === 'ia' && M === 'POST') { await connecterIA(await json(req)); await ecrire('remplissage', true); await charger(); remplir(); return envoyer(res, 200, etat()); }
  if (chemin === 'ia' && M === 'DELETE') { await q(`delete from ${S}.reglages where cle='ia'`); await charger(); return envoyer(res, 200, etat()); }
  if (M === 'POST' && chemin === 'reglages') {
    const d = await json(req);
    await ecrire('ecran', { message: texte(d.message, 140), duree_page: borne(d.duree_page, 5, 60), duree_promo: borne(d.duree_promo, 4, 60), luminosite: d.luminosite == null ? cache.reglages.luminosite : borne(d.luminosite, 1, 4), mention: d.mention !== false });
    await charger(); return envoyer(res, 200, etat());
  }
  if (M === 'POST' && chemin === 'motdepasse') {
    const d = await json(req);
    const e = essais('mdp');
    if (e.n >= 10) throw new Erreur(429, 'Trop d’essais. Réessayez dans 15 minutes.');
    if (!(await verifier(String(d.ancien || ''), await lire('mdp_admin')))) { e.n++; throw new Erreur(400, 'Le mot de passe actuel est incorrect.'); }
    if (String(d.nouveau || '').length < 10) throw new Erreur(400, 'Le nouveau mot de passe doit avoir au moins 10 caractères.');
    await ecrire('mdp_admin', await hacher(String(d.nouveau).slice(0, 200)));
    secret = crypto.randomBytes(32).toString('hex'); await ecrire('secret', secret); // déconnecte les autres appareils
    return envoyer(res, 200, { ok: true }, null, cookie(req));
  }
  const m = /^(produits|promotions|categories)(?:\/(\d+)(?:\/(deplacer|prix|visible))?)?$/.exec(chemin);
  if (!m) throw new Erreur(404, 'Adresse inconnue.');
  const table = `${S}.${TABLES[m[1]]}`;
  const id = m[2] ? entier(m[2]) : null;

  if (M === 'DELETE' && id && !m[3]) {
    try { await q(`delete from ${table} where id=$1`, [id]); }
    catch (e) { if (e.code === '23503' || e.code === '23001') throw new Erreur(409, 'Ce rayon contient encore des produits. Déplacez-les ou supprimez-les d’abord.'); throw e; }
  } else if (M === 'POST') {
    const d = await json(req);
    let r = null;
    if (m[3] === 'deplacer') await deplacer(m[1], table, id, d.sens === 'haut' ? -1 : 1);
    else if (m[3] === 'prix' && m[1] === 'produits') r = await q(`update ${table} set prix=$1 where id=$2`, [centimes(d.prix, 'Prix'), id]);
    else if (m[3] === 'visible' && m[1] !== 'categories') r = await q(`update ${table} set ${m[1] === 'produits' ? 'visible' : 'active'}=$1 where id=$2`, [!!d.visible, id]);
    else if (m[3]) throw new Erreur(404, 'Adresse inconnue.');
    else {
      let v;
      if (m[1] === 'categories') v = { nom: texte(d.nom, 30, 'Nom du rayon') };
      else if (m[1] === 'produits') v = {
        nom: texte(d.nom, 60, 'Nom'), detail: texte(d.detail, 60), categorie_id: entier(d.categorie_id),
        prix: String(d.prix == null ? '' : d.prix).trim() ? centimes(d.prix, 'Prix') : null, unite: unite(d.unite), photo_id: photo(d.photo_id), visible: d.visible !== false
      };
      else {
        const pid = d.produit_id ? entier(d.produit_id) : null;
        v = {
          produit_id: pid, titre: texte(d.titre, 60, pid ? null : 'Titre'), detail: texte(d.detail, 80),
          prix: centimes(d.prix, 'Prix promo'), ancien_prix: pid || !d.ancien_prix ? null : centimes(d.ancien_prix, 'Ancien prix'),
          unite: unite(d.unite), photo_id: photo(d.photo_id), debut: jour(d.debut), fin: jour(d.fin), active: d.active !== false
        };
        if (v.debut && v.fin && v.fin < v.debut) throw new Erreur(400, 'La date de fin est avant la date de début.');
        const p = pid && cache.produits.find((x) => x.id === pid);
        const ref = p ? (p.unite === v.unite ? p.prix : null) : v.ancien_prix;
        if (ref && v.prix >= ref) throw new Erreur(400, 'Le prix promo doit être plus bas que le prix normal.');
      }
      const k = Object.keys(v), vals = Object.values(v);
      if (id) r = await q(`update ${table} set ${k.map((c, i) => `${c}=$${i + 1}`).join(',')} where id=$${k.length + 1}`, [...vals, id]);
      else await q(`insert into ${table}(${k.join(',')},position) values(${k.map((_, i) => '$' + (i + 1)).join(',')},(select coalesce(max(position),0)+1 from ${table}))`, vals);
    }
    if (m[1] === 'produits') await q(`update ${S}.photos f set produit_id=p.id from ${S}.produits p where p.photo_id=f.id and f.produit_id is null`);
    if (r && !r.rowCount) { await charger(); throw new Erreur(404, 'Cet élément a été supprimé entre-temps.'); }
  } else throw new Erreur(405, 'Action non permise.');
  await charger();
  envoyer(res, 200, etat());
}

async function deplacer(nom, table, id, sens) {
  let l = cache[nom];
  const x = l.find((e) => e.id === id);
  if (!x) return;
  if (nom === 'produits') l = l.filter((e) => e.categorie_id === x.categorie_id);
  l = l.slice();
  const i = l.indexOf(x), j = i + sens;
  if (j < 0 || j >= l.length) return;
  l[i] = l[j]; l[j] = x;
  await q(`update ${table} t set position=v.p from unnest($1::int[],$2::int[]) v(i,p) where t.id=v.i`, [l.map((e) => e.id), l.map((_, n) => n + 1)]);
}

/* ---------- Routage ---------- */
let secours = ''; // dernier écran vu sur la page de secours
async function traiter(req, res) {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : u.pathname;
  const lecture = req.method === 'GET' || req.method === 'HEAD';

  if (p === '/healthz') return envoyer(res, 200, { ok: true, base: pret });
  if (p === '/' && lecture) { res.writeHead(302, { Location: '/tv' }); return res.end(); }
  if (lecture && PAGES[p]) return envoyer(res, 200, /^\/(futur|actuel)\.html$/.test(PAGES[p]) ? fichiers.get(PAGES[p]).corps.toString().replace(/__VERSION__/g, FUTUR) : fichiers.get(PAGES[p]).corps, TYPES['.html'], { 'Cache-Control': 'no-cache' });
  if (lecture && fichiers.has(p)) { const f = fichiers.get(p); return envoyer(res, 200, f.corps, f.type, { 'Cache-Control': /\.(ttf|woff2|png|jpg|bin)$/.test(p) ? 'public, max-age=604800' : 'no-cache' }); }

  if (!cache || !secret) return envoyer(res, 503, { erreur: 'Application pas encore reliée à sa base de données. ' + panne });

  if (p === '/api/futur' && lecture) {
    if (!u.searchParams.has('apercu')) {
      const ua = String(req.headers['user-agent'] || '').slice(0, 300), ips = String(u.searchParams.get('ips') || '').replace(/[^\d. x]/g, '').slice(0, 40);
      if (ips && (ua !== tele.ua || !tele.ips)) console.log(u.searchParams.get('gl') === '0' ? 'Écran sans puce :' : 'Écran :', ips, '|', ua); // vitesse, définition, part des points
      tele.vue = Date.now(); tele.ua = ua; tele.ips = ips; tele.plein = u.searchParams.get('plein') === '1';
    }
    const d = vueTele(cache, jourParis(), null, holos), v = empreinte(JSON.stringify(d));
    return envoyer(res, 200, Object.assign({ v, build: FUTUR, heure: heureParis(), reste: enHolo }, u.searchParams.get('v') === v ? {} : d));
  }
  if (p === '/api/tv' && lecture) {
    if (!u.searchParams.has('apercu')) { const ua = String(req.headers['user-agent'] || '').slice(0, 300); const gl = String(u.searchParams.get('gl') || '').replace(/[^\da-z]/g, '').slice(0, 8); if (ua + gl !== secours) { secours = ua + gl; console.log('Page de secours :', gl || '-', '|', ua); } tele.vue = Date.now(); tele.ua = ua; tele.plein = u.searchParams.get('plein') === '1'; }
    const d = vueTele(cache, jourParis(), decoupes);
    const v = empreinte(JSON.stringify(d));
    if (u.searchParams.get('v') === v) return envoyer(res, 200, { v, build: BUILD, heure: heureParis() });
    return envoyer(res, 200, Object.assign({ v, build: BUILD, heure: heureParis() }, d));
  }
  const ph = /^\/photo\/([a-f0-9]{32})\.jpg$/.exec(p);
  if (ph && lecture) {
    const r = await q(`select donnees from ${S}.photos where id=$1`, [ph[1]]);
    if (!r.rows[0]) throw new Erreur(404, 'Photo introuvable.');
    return envoyer(res, 200, r.rows[0].donnees, 'image/jpeg', { 'Cache-Control': 'public, max-age=31536000, immutable' });
  }
  const ho = /^\/photo\/([a-f0-9]{32})-h\d+\.webp$/.exec(p);
  if (ho && lecture) {
    const r = await q(`select holo from ${S}.photos where id=$1`, [ho[1]]);
    if (!r.rows[0] || !r.rows[0].holo) throw new Erreur(404, 'Photo introuvable.');
    return envoyer(res, 200, r.rows[0].holo, 'image/webp', { 'Cache-Control': 'public, max-age=31536000, immutable' });
  }
  const de = /^\/photo\/([a-f0-9]{32})(?:-\d+)?\.webp$/.exec(p);
  if (de && lecture) {
    const r = await q(`select detoure from ${S}.photos where id=$1`, [de[1]]);
    if (!r.rows[0] || !r.rows[0].detoure) throw new Erreur(404, 'Photo introuvable.');
    return envoyer(res, 200, r.rows[0].detoure, 'image/webp', { 'Cache-Control': 'public, max-age=31536000, immutable' });
  }
  const vi = /^\/video\/([a-f0-9]{32})$/.exec(p);
  if (vi && lecture) return envoyerVideo(req, res, vi[1]);
  if (p.startsWith('/api/')) {
    if (!lecture && req.headers['x-admin'] !== '1') throw new Erreur(403, 'Demande refusée.');
    if (p === '/api/connexion' && req.method === 'POST') {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
      const a = essais('ip:' + ip), g = essais('tous');
      if (a.n >= 8 || g.n >= 100) throw new Erreur(429, 'Trop d’essais. Réessayez dans 15 minutes.');
      a.n++; g.n++; // compté avant la vérification : des essais simultanés ne passent pas
      const d = await json(req);
      if (!(await verifier(String(d.motdepasse || '').slice(0, 200), await lire('mdp_admin')))) throw new Erreur(401, 'Mot de passe incorrect.');
      a.n = 0; g.n--;
      return envoyer(res, 200, { ok: true }, null, cookie(req));
    }
    if (p === '/api/deconnexion' && req.method === 'POST') return envoyer(res, 200, { ok: true }, null, cookie(req, true));
    if (p.startsWith('/api/admin/')) {
      if (!connecte(req)) throw new Erreur(401, 'Connectez-vous pour continuer.');
      return admin(req, res, p.slice(11));
    }
  }
  throw new Erreur(404, 'Page introuvable.');
}

const serveur = http.createServer((req, res) => {
  traiter(req, res).catch((e) => {
    if (!e.code_http) console.error(e);
    if (res.headersSent) return res.end();
    envoyer(res, e.code_http || 500, { erreur: e.code_http ? e.message : 'La base de données ne répond pas. Réessayez dans un instant.' });
  });
});

async function lancer() {
  try { await preparer(); console.log('Base de données reliée.'); }
  catch (e) { panne = /DATABASE_URL|ADMIN_PASSWORD|DB_PASSWORD/.test(e.message) ? e.message : 'Connexion refusée : vérifiez DB_PASSWORD et DATABASE_URL (' + (e.code || e.message) + ').'; console.error(panne); setTimeout(lancer, 10000).unref(); }
}
if (require.main === module) {
  serveur.listen(PORT, () => console.log('Affichage prêt sur le port ' + PORT));
  lancer();
  setInterval(() => { if (pret) charger().then(decouper).then(preparerHolos).catch((e) => console.error('Relecture :', e.message)); }, 60e3);
  setInterval(() => { if (pret) nettoyerPhotos().catch(() => {}); }, 6 * 3600e3);
  process.on('SIGTERM', () => { serveur.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
}
module.exports = { heureParis, lireAdresse, vueTele, centimes, chiffrer, dechiffrer };
