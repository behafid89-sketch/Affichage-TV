'use strict';
// Détourage : enlève le fond blanc d'une photo de produit, pour poser la viande sur le décor sombre.
// Renvoie null si la photo n'a pas de fond blanc : elle est alors montrée telle quelle.
const sharp = require('sharp');

const SEUIL_NET = 0.42;
const VERSION = 5; // à augmenter quand le détourage change : les photos sont refaites

// Plusieurs réglages sont essayés ; on garde le contour le plus propre. Aucun n'est propre : la photo reste entière.
const SEUIL_CONTOUR = 0.22;
async function detourer(jpeg) {
  let mieux = null;
  for (const marge of [17, 24, 31]) {
    const r = await essayer(jpeg, marge);
    if (!r) return null;
    if (r.coupe === 'p') return r;
    if (r.net) return r.pale < 0.6 ? r : null;
    if (!mieux || r.pale < mieux.pale) mieux = r;
  }
  return mieux.pale <= SEUIL_CONTOUR ? mieux : null;
}

async function essayer(jpeg, marge) {
  const { data: d, info } = await sharp(jpeg).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  if (W < 200 || H < 150) return null;
  const min = new Uint8Array(N), sat = new Uint8Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 3) {
    const r = d[p], v = d[p + 1], b = d[p + 2], m = Math.min(r, v, b);
    min[i] = m; sat[i] = Math.max(r, v, b) - m;
  }
  // Le blanc du fond, mesuré sur le bord
  const bords = [];
  for (let x = 0; x < W; x++) bords.push(x, W + x, N - W + x);
  for (let y = 0; y < H; y++) bords.push(y * W, y * W + 1, y * W + W - 1);
  const clair = bords.filter((i) => min[i] > 205 && sat[i] < 16);
  if (clair.length < bords.length * 0.6) return null;
  const tri = clair.map((i) => min[i]).sort((a, b) => a - b), blanc = tri[tri.length >> 1];
  if (blanc < 222) return null;

  const teinte = clair.map((i) => sat[i]).sort((a, b) => a - b)[clair.length >> 1]; // un blanc un peu jaune donne des ombres un peu jaunes

  // Une photo pleine avec une simple bande blanche en haut et en bas : on enlève la bande, c'est tout
  const vide = (y) => { let k = 0; for (let x = 0; x < W; x++) if (min[y * W + x] > 249) k++; return k > W * 0.985; };
  let y0 = 0, y1 = H - 1; while (y0 < H && vide(y0)) y0++; while (y1 > y0 && vide(y1)) y1--;
  const plein = (x) => { let k = 0; for (let y = y0; y <= y1; y++) if (min[y * W + x] < 238 || sat[y * W + x] > 16) k++; return k > (y1 - y0 + 1) * 0.6; };
  if (y1 - y0 > H * 0.3 && plein(2) && plein(W - 3)) {
    const t = y1 - y0 - 5;
    return { image: await sharp(d, { raw: { width: W, height: H, channels: 3 } }).extract({ left: 0, top: y0 + 3, width: W, height: t }).webp({ quality: 90 }).toBuffer(), largeur: W, hauteur: t, coupe: 'p' };
  }

  // Le fond : tout ce qui est clair et sans couleur, relié au bord par une pente douce (les ombres en font partie)
  const fond = new Uint8Array(N), pile = new Int32Array(N); let n = 0;
  const seuil = blanc - 14, ombre = 150;
  const estFond = (i, j) => min[i] >= seuil ? sat[i] < 9 + teinte : min[i] >= ombre && sat[i] < 9 + teinte && Math.abs(min[i] - min[j]) < 7;
  for (const i of bords) if (!fond[i] && min[i] >= seuil && sat[i] < 14) { fond[i] = 1; pile[n++] = i; }
  // Objet déjà découpé sur du blanc pur (bocal, emballage) : aucun dégradé d'ombre autour.
  // On n'enlève alors que le blanc pur, sinon le verre et le métal disparaîtraient.
  const pur = new Uint8Array(N), file = new Int32Array(N); let m1 = 0, doux = 0, francs = 0;
  for (const i of bords) if (!pur[i] && min[i] >= blanc - 6 && sat[i] < 8) { pur[i] = 1; file[m1++] = i; }
  while (m1) {
    const i = file[--m1], x = i % W;
    for (const [j, pas] of [[x ? i - 1 : -1, -1], [x < W - 1 ? i + 1 : -1, 1], [i - W, -W], [i + W, W]]) {
      if (j < 0 || j >= N || pur[j]) continue;
      if (min[j] >= blanc - 6 && sat[j] < 8) { pur[j] = 1; file[m1++] = j; }
      else { const k = j + pas * 3; if (k >= 0 && k < N) { if (min[i] - min[k] < 22 && sat[k] < 16) doux++; else francs++; } }
    }
  }
  const net = blanc > 250 && doux < (doux + francs) * SEUIL_NET;
  if (net) { fond.set(pur); n = 0; }
  while (n) {
    const i = pile[--n], x = i % W;
    if (x && !fond[i - 1] && estFond(i - 1, i)) { fond[i - 1] = 1; pile[n++] = i - 1; }
    if (x < W - 1 && !fond[i + 1] && estFond(i + 1, i)) { fond[i + 1] = 1; pile[n++] = i + 1; }
    if (i >= W && !fond[i - W] && estFond(i - W, i)) { fond[i - W] = 1; pile[n++] = i - W; }
    if (i < N - W && !fond[i + W] && estFond(i + W, i)) { fond[i + W] = 1; pile[n++] = i + W; }
  }
  // Les ombres claires posées au pied de la viande : même pente douce, un peu plus de couleur, mais tout près du fond
  let front = []; const portee = Math.round(W * 0.045);
  for (let i = W; i < N - W; i++) if (fond[i] && !(fond[i - 1] && fond[i + 1] && fond[i - W] && fond[i + W])) front.push(i);
  for (let e = 0; !net && e < portee && front.length; e++) {
    const suite = [];
    for (const i of front) for (const j of [i % W ? i - 1 : -1, i % W < W - 1 ? i + 1 : -1, i - W]) // jamais vers le bas : l'ombre est au pied, pas sur le dessus
      if (j >= 0 && j < N && !fond[j] && min[j] > 90 && sat[j] < marge + teinte * 2 && Math.abs(min[j] - min[i]) < 9) { fond[j] = 1; suite.push(j); }
    front = suite;
  }
  // Part de fond dans un carré autour de chaque point
  const voisinage = (rayon, action) => {
    const L = W + 1, I = new Int32Array(L * (H + 1));
    for (let y = 0; y < H; y++) for (let x = 0, l = 0; x < W; x++) { l += fond[y * W + x]; I[(y + 1) * L + x + 1] = I[y * L + x + 1] + l; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - rayon), x1 = Math.min(W, x + rayon + 1), y0 = Math.max(0, y - rayon), y1 = Math.min(H, y + rayon + 1);
      action(y * W + x, (I[y1 * L + x1] - I[y0 * L + x1] - I[y1 * L + x0] + I[y0 * L + x0]) / ((x1 - x0) * (y1 - y0)));
    }
  };
  // Traits gris et fins (ustensile, bord de planche) : enlevés
  for (let k = 0; !net && k < 3; k++) voisinage(Math.max(4, Math.round(W * 0.009)), (i, f) => { if (f > 0.58 && sat[i] < 24) fond[i] = 1; });
  // Contour lissé
  voisinage(2, (i, f) => { fond[i] = f > 0.5 ? 1 : 0; });
  // Petites îles oubliées : le bruit du fond, pas la viande. Petits trous blancs purs entre les morceaux : du fond.
  const vu = new Uint8Array(N), petit = N * 0.0012, groupes = [];
  for (let s = 0; s < N; s++) {
    if (vu[s]) continue;
    const type = fond[s]; let k = 0; n = 0; pile[n++] = s; vu[s] = 1;
    while (k < n) {
      const i = pile[k++], x = i % W;
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !vu[j] && fond[j] === type) { vu[j] = 1; pile[n++] = j; }
    }
    if (!type) {
      let gris = 0, bord = false; for (k = 0; k < n; k++) { const i = pile[k], x = i % W; if (sat[i] < 26) gris++; if (x < 2 || x > W - 3 || i < 2 * W || i >= N - 2 * W) bord = true; }
      if (n < petit || (n < N * 0.05 && gris > n * 0.8) || (bord && n < N * 0.2 && gris > n * 0.75)) for (k = 0; k < n; k++) fond[pile[k]] = 1; else groupes.push(n); }
  }
  const sujet = groupes.reduce((a, b) => a + b, 0) / N;
  if (sujet < 0.08 || sujet > 0.9) return null;

  // Contour pâle : soit un reste de fond, soit une chair claire entamée. Dans les deux cas la découpe se voit.
  let contour = 0, pales = 0;
  for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) {
    const i = y * W + x; if (fond[i]) continue;
    for (const pas of [1, -1, W, -W]) if (fond[i + pas]) { const k = i - pas * 3; if (!fond[k]) { contour++; if (min[k] > blanc - 75 && sat[k] < 42) pales++; } }
  }
  const pale = contour ? pales / contour : 1;

  // Transparence : bord adouci sur 2 points, et on retire le blanc mélangé au contour
  let a = new Float32Array(N), t = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = fond[i] ? 0 : 1;
  const flou = () => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; t[i] = (a[x ? i - 1 : i] + a[i] * 2 + a[x < W - 1 ? i + 1 : i]) / 4; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; a[i] = (t[y ? i - W : i] + t[i] * 2 + t[y < H - 1 ? i + W : i]) / 4; }
  };
  flou(); flou();
  const o = Buffer.alloc(N * 4); let g = W, dr = 0, h = H, ba = 0;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    let q = Math.max(0, Math.min(1, (a[i] - 0.5) * 2.2)); // on rentre d'un point dans la viande : pas de liseré blanc
    const p = i * 3, u = i * 4;
    if (q > 0 && q < 1) for (let c = 0; c < 3; c++) o[u + c] = Math.max(0, Math.min(255, (d[p + c] - blanc * (1 - q)) / q));
    else { o[u] = d[p]; o[u + 1] = d[p + 1]; o[u + 2] = d[p + 2]; }
    o[u + 3] = q * 255;
    if (q > 0.5) { if (x < g) g = x; if (x > dr) dr = x; if (y < h) h = y; if (y > ba) ba = y; }
  }
  // Une photo rectangulaire avec une marge blanche : on enlève juste la marge
  let pleins = 0; for (let y = h; y <= ba; y++) for (let x = g; x <= dr; x++) if (!fond[y * W + x]) pleins++;
  if (pleins > (dr - g + 1) * (ba - h + 1) * 0.94) {
    const b = Math.ceil(W * 0.006), l = dr - g + 1 - 2 * b, t = ba - h + 1 - 2 * b;
    return { image: await sharp(d, { raw: { width: W, height: H, channels: 3 } }).extract({ left: g + b, top: h + b, width: l, height: t }).webp({ quality: 90 }).toBuffer(), largeur: l, hauteur: t, coupe: 'p' };
  }
  const image = await sharp(o, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: g, top: h, width: dr - g + 1, height: ba - h + 1 }).webp({ quality: 90, alphaQuality: 95, effort: 3 }).toBuffer();
  // « coupe » : le morceau touche le bord de la photo, il ne peut pas sortir du cadre de ce côté
  const m = 3;
  return { image, pale, net, largeur: dr - g + 1, hauteur: ba - h + 1, coupe: (g < m ? 'g' : '') + (dr > W - 1 - m ? 'd' : '') + (h < m ? 'h' : '') + (ba > H - 1 - m ? 'b' : '') };
}
module.exports = { detourer, VERSION };
