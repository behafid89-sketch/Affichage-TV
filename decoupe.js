'use strict';
// Détourage : enlève le fond blanc d'une photo de produit, pour poser la viande sur le décor sombre.
// Renvoie null si la photo n'a pas de fond blanc : elle est alors montrée telle quelle.
const sharp = require('sharp');

async function detourer(jpeg) {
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

  // Le fond : tout ce qui est clair et sans couleur, relié au bord par une pente douce (les ombres en font partie)
  const fond = new Uint8Array(N), pile = new Int32Array(N); let n = 0;
  const seuil = blanc - 14, ombre = 150;
  const estFond = (i, j) => min[i] >= seuil ? sat[i] < 14 : min[i] >= ombre && sat[i] < 15 && Math.abs(min[i] - min[j]) < 7;
  for (const i of bords) if (!fond[i] && min[i] >= seuil && sat[i] < 14) { fond[i] = 1; pile[n++] = i; }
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
  for (let e = 0; e < portee && front.length; e++) {
    const suite = [];
    for (const i of front) for (const j of [i % W ? i - 1 : -1, i % W < W - 1 ? i + 1 : -1, i - W, i + W])
      if (j >= 0 && j < N && !fond[j] && min[j] > 90 && sat[j] < 27 && Math.abs(min[j] - min[i]) < 9) { fond[j] = 1; suite.push(j); }
    front = suite;
  }
  // Petites îles oubliées : le bruit du fond, pas la viande. Petits trous blancs purs entre les morceaux : du fond.
  const vu = new Uint8Array(N), petit = N * 0.0012, groupes = [];
  for (let s = 0; s < N; s++) {
    if (vu[s]) continue;
    const type = fond[s]; let k = 0; n = 0; pile[n++] = s; vu[s] = 1;
    while (k < n) {
      const i = pile[k++], x = i % W;
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !vu[j] && fond[j] === type) { vu[j] = 1; pile[n++] = j; }
    }
    if (!type) { if (n < petit) for (k = 0; k < n; k++) fond[pile[k]] = 1; else groupes.push(n); }
  }
  const sujet = groupes.reduce((a, b) => a + b, 0) / N;
  if (sujet < 0.08 || sujet > 0.9) return null;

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
  const image = await sharp(o, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: g, top: h, width: dr - g + 1, height: ba - h + 1 }).webp({ quality: 90, alphaQuality: 95, effort: 3 }).toBuffer();
  // « coupe » : le morceau touche le bord de la photo, il ne peut pas sortir du cadre de ce côté
  const m = 3;
  return { image, largeur: dr - g + 1, hauteur: ba - h + 1, coupe: (g < m ? 'g' : '') + (dr > W - 1 - m ? 'd' : '') + (h < m ? 'h' : '') + (ba > H - 1 - m ? 'b' : '') };
}
module.exports = { detourer };
