const t = require('node:test'), a = require('node:assert');
const { lireAdresse, vueTele, centimes } = require('../server.js');
t('adresse de base avec mot de passe spécial', () => {
  const c = lireAdresse(' postgresql://postgres.abc:[p@ss:w/rd#1%]@aws-0-eu-west-3.pooler.supabase.com:5432/postgres ');
  a.equal(c.password, 'p@ss:w/rd#1%'); a.equal(c.user, 'postgres.abc'); a.equal(c.port, 5432);
  a.throws(() => lireAdresse(''));
  a.equal(lireAdresse('postgresql://u.x:a-part@h.supabase.com:5432/postgres', ' Secret%41 ').password, 'Secret%41');
});
t('prix', () => { a.equal(centimes('14,90 €', 'P'), 1490); a.equal(centimes('19.99', 'P'), 1999); for (const x of ['', '0', 'abc', '-3', '1,234']) a.throws(() => centimes(x, 'P')); });
t('promotions selon la date', () => {
  const p = { id: 1, nom: 'X', detail: '', categorie_id: 1, prix: 2000, unite: 'kg', photo_id: null, visible: true };
  const o = { id: 1, produit_id: 1, titre: '', detail: '', prix: 1500, unite: 'kg', debut: '2026-12-10', fin: '2026-12-12', active: true };
  const c = { categories: [{ id: 1, nom: 'B' }], produits: [p], promotions: [o], reglages: {} };
  a.equal(vueTele(c, '2026-12-09').promos.length, 0); a.equal(vueTele(c, '2026-12-13').promos.length, 0);
  const v = vueTele(c, '2026-12-12'); a.equal(v.promos[0].ancien, 2000); a.equal(v.rayons[0].produits[0].prix, 1500);
  p.visible = false; a.equal(vueTele(c, '2026-12-12').promos.length, 0);
});
const { chiffrer, dechiffrer } = require('../server.js');
const { CATALOGUE, consignePhoto, cle } = require('../catalogue.js');
t('la clé du générateur est chiffrée', () => {
  const c = chiffrer('cle-secrete'); a.ok(!c.includes('cle')); a.equal(dechiffrer(c), 'cle-secrete');
  a.throws(() => dechiffrer(c.slice(0, -6) + 'AAAA=='));
});
t('catalogue', () => {
  const n = Object.values(CATALOGUE).flatMap(Object.keys);
  a.equal(n.length, 37); a.equal(new Set(n.map(cle)).size, 37); a.ok(!n.some((x) => /porc|échine|mignon/i.test(x)));
  a.match(consignePhoto("Gigot d'agneau", 'Agneau', ''), /leg of lamb/); a.match(consignePhoto('Jarret', 'Bœuf', 'deux'), /"Jarret".*deux/);
});
t('un produit sans prix ne va pas sur la télévision', () => {
  const c = { categories: [{ id: 1, nom: 'B' }], produits: [{ id: 1, nom: 'X', detail: '', categorie_id: 1, prix: null, unite: 'kg', visible: true }], promotions: [], reglages: {} };
  a.equal(vueTele(c, '2026-12-12').rayons.length, 0);
});

t('orthographe soignée à l’écran', () => {
  const p = (id, nom, detail) => ({ id, nom, detail, categorie_id: 1, prix: 100, unite: 'kg', visible: true });
  const v = vueTele({ categories: [{ id: 1, nom: 'B' }], produits: [p(1, "Epaule de boeuf", 'esp'), p(2, 'Cote filet', 'Esp'), p(3, "Coeur d'agneau", 'Espagne'), p(4, 'Entrecôte', '')], promotions: [], reglages: {} }, '2026-12-28').rayons[0].produits;
  a.deepEqual(v.map((x) => x.nom + '/' + x.detail), ['Épaule de bœuf/Espagne', 'Côte filet/Espagne', 'Cœur d’agneau/Espagne', 'Entrecôte/']);
});

t('l’heure de Paris suit l’été et l’hiver', () => {
  const { heureParis } = require('../server');
  a.equal(heureParis(new Date('2026-12-28T17:58:00Z')), Date.UTC(2026, 11, 28, 18, 58));
  a.equal(heureParis(new Date('2026-07-01T22:30:00Z')), Date.UTC(2026, 6, 2, 0, 30));
});

t('une photo gardée entière n’est pas isolée', () => {
  const p = (id, photo) => ({ id, nom: 'X', detail: '', categorie_id: 1, prix: 100, unite: 'kg', photo_id: photo, visible: true });
  const c = { categories: [{ id: 1, nom: 'R' }], produits: [p(1, 'a'), p(2, 'b')], promotions: [], reglages: {}, photos: [{ id: 'a', decoupe: { non: true } }, { id: 'b' }] };
  const h = new Map([['a', { l: 2, h: 1, v: 1 }], ['b', { l: 2, h: 1, v: 1 }]]), r = vueTele(c, '2026-12-28', null, h).rayons[0].produits;
  a.equal(r[0].holo, undefined); a.equal(r[1].holo, 1);
});
