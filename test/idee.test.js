// L'écran choisit une idée de repas selon le jour et l'heure : chaque idée doit trouver de vrais produits
const t = require('node:test'), a = require('node:assert'), s = require('fs').readFileSync(__dirname + '/../public/futur.js', 'utf8');
const noms = 'Noix de veau|Côte de veau|Collier de veau|Quasi de veau|Épaule de veau|Filet de veau|Jarret de veau|Entrecôte|Faux-filet|Rumsteck|Bavette|Filet de bœuf|Steak haché|Viande hachée|Bifteck|Côte de bœuf|Gîte|Paleron|Jarret de bœuf|Poitrine de bœuf|Épaule de bœuf|Côtelettes d’agneau|Gigot d’agneau|Épaule d’agneau|Souris d’agneau|Côte découverte|Carré d’agneau|Agneau entier|Côte filet|Collier d’agneau|Poitrine d’agneau|Filet de poulet|Cuisse de poulet|Cuisse fermière|Pilon de poulet|Ailes de poulet|Poulet entier|Poulet fermier|Filet de dinde|Merguez nature|Saucisses|Merguez piquante|Queue de bœuf|Brochettes de poulet|Brochettes marinées'.split('|');
const code = s.slice(s.indexOf('  function maintenantParis'), s.indexOf('  function construire(d)'));
const le = (date, produits) => new Function('location', 'donnees', 'decalage', code + '; return { i: idee(), b: accueilDuMoment(), f: fermeture() };')({ search: '?quand=' + date }, { rayons: [{ nom: 'Tout', produits: (produits || noms).map((nom) => ({ nom, photo: 'x', prix: 1 })) }] }, null);
t('une idée pour chaque jour', () => {
  const vu = {};
  for (const [d, titre, n] of [['2027-01-15T11:00', 'Couscous du vendredi', 4], ['2027-01-16T11:00', 'Grillades du samedi', 4], ['2027-01-17T18:00', 'Rôti du dimanche', 4], ['2027-01-18T10:00', 'Idée pot-au-feu', 4], ['2027-01-19T10:00', 'Idée tajine', 4], ['2027-01-20T10:00', 'Mercredi des enfants', 4], ['2027-01-21T10:00', 'Idée blanquette', 3], ['2027-01-21T17:00', 'Vite prêt ce soir', 4], ['2027-07-05T10:00', 'Idée barbecue', 4]]) {
    const x = le(d).i; a.equal(x.titre, titre); a.equal(x.produits.length, n, titre + ' : ' + x.produits.map((p) => p.nom)); vu[titre] = x.produits.map((p) => p.nom).join(', ');
  }
  if (process.env.VOIR) console.log(vu);
  a.equal(le('2027-01-15T11:00', ['Merguez nature']).i, null);
});
t('bonjour, bon appétit, bonsoir, bonne année', () => {
  a.equal(le('2027-02-02T09:00').b, 'Bonjour et bienvenue'); a.equal(le('2027-02-02T12:30').b, 'Bon appétit'); a.equal(le('2027-02-02T18:30').b, 'Bonsoir et bienvenue'); a.equal(le('2027-01-01T09:00').b, 'Bonne année 2027');
  a.equal(le('2027-02-02T19:29').f, ''); a.equal(le('2027-02-02T19:30').f, 'Nous fermons à 20 h'); a.equal(le('2027-02-02T20:00').f, '');
});
