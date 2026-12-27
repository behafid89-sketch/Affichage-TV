'use strict';
/* Catalogue de départ et description des photos à générer.
   Le porc n'y figure pas : Maison Hammamet est une boucherie halal. */
const cru = 'fresh raw ';
const CATALOGUE = {
  Volaille: {
    'Filet de poulet': cru + 'skinless boneless chicken breast fillets, pale pink, whole and plump',
    'Cuisse de poulet': cru + 'whole chicken legs, thigh and drumstick attached, skin on',
    'Haut de cuisse': cru + 'bone-in chicken thighs, skin on',
    'Pilon de poulet': cru + 'chicken drumsticks, skin on, neatly arranged',
    'Ailes de poulet': cru + 'chicken wings, skin on',
    'Poulet entier': 'one whole raw chicken, plucked and trussed, ready to roast, no head and no feet',
    'Escalope de poulet': cru + 'thin sliced chicken escalopes, pale pink, slightly overlapping',
    'Blanc de poulet': 'one ' + cru + 'chicken breast partly cut into thick even slices, pale pink',
    'Poulet fermier': 'one whole raw free-range chicken with golden yellow skin, trussed with butcher string, no head and no feet',
    'Dinde': 'one whole raw turkey, plucked and trussed, ready to roast, no head and no feet',
    'Escalope de dinde': cru + 'large thin turkey breast escalopes, pale pink, slightly overlapping'
  },
  'Bœuf': {
    'Entrecôte': 'one thick sliced ' + cru + 'boneless ribeye steak lying flat, bright red beef with rich white marbling',
    'Faux-filet': 'one thick sliced ' + cru + 'sirloin strip steak lying flat, bright red beef with a white fat edge',
    'Rumsteck': cru + 'thick beef rump steaks, lean deep red meat',
    'Bavette': 'one ' + cru + 'beef flank steak (bavette), long visible muscle fibres, deep red',
    'Filet de bœuf': 'one ' + cru + 'beef tenderloin with several thick round medallions sliced from it, very lean, deep red',
    'Steak haché': cru + 'round ground beef patties, coarse texture, bright red',
    'Viande hachée': 'a generous mound of ' + cru + 'minced beef, visible strands from the grinder, bright red',
    'Bourguignon': cru + 'large beef stewing cubes for a slow cooked stew, deep red with some connective tissue',
    'Côte de bœuf': 'one very thick ' + cru + 'bone-in beef rib steak, long clean bone, rich marbling'
  },
  Veau: {
    'Escalope de veau': cru + 'thin veal escalopes, very pale pink lean meat, slightly overlapping',
    'Côte de veau': cru + 'thick bone-in veal chops, pale pink meat',
    'Rôti de veau': 'one ' + cru + 'veal roast tied with butcher string, pale pink meat',
    'Blanquette de veau': cru + 'veal stewing cubes, pale pink meat',
    'Osso bucco': cru + 'cross-cut veal shank slices with the round marrow bone in the centre, pale pink meat',
    'Paupiette de veau': cru + 'veal paupiettes, small round parcels of thin veal tied with butcher string'
  },
  Agneau: {
    'Côtelettes d’agneau': cru + 'lamb rib chops with clean bones, pink red meat with a white fat edge',
    'Gigot d’agneau': 'one whole ' + cru + 'leg of lamb with the bone, pink red meat with a thin layer of white fat',
    'Épaule d’agneau': 'one whole ' + cru + 'lamb shoulder with the bone, pink red meat with white fat',
    'Souris d’agneau': cru + 'lamb shanks with the bone, pink red meat'
  },
  'Produits préparés': {
    'Brochettes de poulet': cru + 'chicken skewers, marinated chicken cubes with red and green peppers and onion on wooden sticks',
    'Brochettes de bœuf': cru + 'beef skewers, deep red beef cubes with peppers and onion on wooden sticks',
    'Brochettes d’agneau': cru + 'lamb skewers, pink red lamb cubes with peppers and onion on wooden sticks',
    'Viande marinée': cru + 'beef strips coated in a glossy marinade of oil, paprika, garlic and herbs',
    'Merguez': cru + 'merguez sausages, thin bright red-orange beef and lamb sausages in a coil',
    'Saucisses': cru + 'thick beef sausages in natural casing, linked together',
    'Viande hachée préparée': cru + 'seasoned minced beef shaped into small kefta, with visible parsley, onion and spices'
  }
};
const cle = (s) => String(s).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SUJETS = new Map();
for (const r of Object.values(CATALOGUE)) for (const [n, d] of Object.entries(r)) SUJETS.set(cle(n), d);

const STYLE = 'Photorealistic professional food photography, shot on a full-frame camera with an 85mm macro lens. ' +
  'Placed on a dark black slate board, elegant near-black background with subtle warm golden light glow. ' +
  'Soft studio key light from the left, delicate golden rim light, natural true-to-life meat colours, fresh moist texture, sharp focus on the product. ' +
  'A little coarse salt and one sprig of rosemary beside the product. High-end butcher shop presentation. ' +
  'Horizontal wide composition, the whole product fully visible and centred with space around it, eye-level three-quarter view. ' +
  'Only this product, no other kind of meat. No text, no letters, no price, no label, no logo, no watermark, no people, no hands, no wine, no alcohol.';

// Version courte pour Stable Diffusion XL, qui ne lit que les 77 premiers mots-clés.
function consigneCourte(nom, rayon, precision) {
  const sujet = SUJETS.get(cle(nom)) || `fresh raw ${nom}, ${rayon}, butcher shop product`;
  return `photo of ${sujet}${precision ? ', ' + precision : ''}, on a black slate board, dark black background, warm golden rim light, studio lighting, professional food photography, sharp focus`;
}
function consignePhoto(nom, rayon, precision) {
  const sujet = SUJETS.get(cle(nom)) || `the French butcher shop product "${nom}" (department: ${rayon}), fresh and accurately represented`;
  return `Subject: ${sujet}.` + (precision ? ` Extra details requested, in French: ${precision}.` : '') + ' ' + STYLE;
}
module.exports = { CATALOGUE, cle, consignePhoto, consigneCourte };
