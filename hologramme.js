'use strict';
// Détourage par réseau de neurones (U²-Netp, licence Apache 2.0, 4,5 Mo) : isole la viande, quel que soit le fond.
// Lancé dans un processus à part, une fois par photo : la mémoire est rendue aussitôt.
const fs = require('fs'), path = require('path'), sharp = require('sharp');
const VERSION = 1, N = 256, MAX = 900;

async function masque(photo) { // photo : objet sharp déjà réduit
  const ort = require('onnxruntime-node');
  const s = await ort.InferenceSession.create(path.join(__dirname, 'viande.onnx'), { enableCpuMemArena: false, enableMemPattern: false, intraOpNumThreads: 1, interOpNumThreads: 1, graphOptimizationLevel: 'basic', logSeverityLevel: 3 });
  const d = await photo.clone().resize(N, N, { fit: 'fill' }).raw().toBuffer();
  let max = 1; for (const v of d) if (v > max) max = v;
  const t = new Float32Array(3 * N * N), m = [0.485, 0.456, 0.406], e = [0.229, 0.224, 0.225];
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) t[c * N * N + i] = (d[i * 3 + c] / max - m[c]) / e[c];
  const o = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, N, N]) }))[s.outputNames[0]].data;
  let a = 1e9, b = -1e9; for (let i = 0; i < N * N; i++) { if (o[i] < a) a = o[i]; if (o[i] > b) b = o[i]; }
  const r = Buffer.alloc(N * N); for (let i = 0; i < N * N; i++) r[i] = (o[i] - a) / (b - a) * 255;
  return r;
}

async function hologramme(jpeg) {
  const base = await sharp(jpeg).rotate().resize(MAX, MAX, { fit: 'inside', withoutEnlargement: true }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const W = base.info.width, H = base.info.height, d = base.data, raw = { raw: { width: W, height: H, channels: 3 } };
  const petit = await masque(sharp(d, raw));
  // Surface trouvée et netteté du contour : trop petite, trop grande ou hésitante, la photo reste entière.
  let sur = 0, flou = 0; for (const v of petit) { if (v > 127) sur++; if (v > 50 && v < 205) flou++; }
  const part = sur / petit.length, doute = flou / Math.max(1, sur);
  const m = await sharp(petit, { raw: { width: N, height: N, channels: 1 } }).resize(W, H, { fit: 'fill', kernel: 'cubic' }).blur(0.8).extractChannel(0).raw().toBuffer();
  // Trous fermés au milieu de la viande : du gras clair pris pour du fond. On les rebouche, sauf si c'est vraiment du blanc de fond.
  const vu = new Uint8Array(W * H), pile = new Int32Array(W * H);
  for (let s0 = 0; s0 < W * H; s0++) {
    if (vu[s0] || m[s0] >= 150) continue;
    let k = 0, n = 0, bord = false, neutre = 0; pile[n++] = s0; vu[s0] = 1;
    while (k < n) {
      const i = pile[k++], x = i % W, y = (i / W) | 0, p = i * 3, mx = Math.max(d[p], d[p + 1], d[p + 2]), mn = Math.min(d[p], d[p + 1], d[p + 2]);
      if (!x || !y || x === W - 1 || y === H - 1) bord = true;
      if (mn > 226 && mx - mn < 13) neutre++;
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !vu[j] && m[j] < 150) { vu[j] = 1; pile[n++] = j; }
    }
    if (!bord && n < W * H * 0.03 && neutre < n * 0.5) for (k = 0; k < n; k++) {
      const X = pile[k] % W, Y = (pile[k] / W) | 0; // un peu plus large que le trou : pas de liseré autour
      for (let y = Math.max(0, Y - 6); y <= Math.min(H - 1, Y + 6); y++) for (let x = Math.max(0, X - 6); x <= Math.min(W - 1, X + 6); x++) { const j = y * W + x; if (m[j] >= 90) m[j] = 255; }
      m[pile[k]] = 255;
    }
  }
  const o = Buffer.alloc(W * H * 4); let g = W, dr = 0, h = H, ba = 0;
  for (let i = 0, y = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    let a = Math.max(0, Math.min(1, (m[i] / 255 - 0.42) / 0.34)); a = a * a * (3 - 2 * a);
    const p = i * 3, q = i * 4; let k = 1;
    // Le bord : un reste de fond clair y est assombri, il ne fait plus de liseré blanc
    if (a > 0 && a < 1) { const mn = Math.min(d[p], d[p + 1], d[p + 2]); if (mn > 150) k = 1 - (1 - a) * 0.55; }
    o[q] = d[p] * k; o[q + 1] = d[p + 1] * k; o[q + 2] = d[p + 2] * k; o[q + 3] = a * 255;
    if (a > 0.3) { if (x < g) g = x; if (x > dr) dr = x; if (y < h) h = y; if (y > ba) ba = y; }
  }
  const info = { v: VERSION, part: +part.toFixed(3), doute: +doute.toFixed(3) };
  if (part < 0.04 || part > 0.93 || doute > 0.6 || dr - g < 40 || ba - h < 40) return { info, image: null };
  info.l = dr - g + 1; info.h = ba - h + 1;
  const image = await sharp(o, { raw: { width: W, height: H, channels: 4 } }).extract({ left: g, top: h, width: info.l, height: info.h }).webp({ quality: 88, alphaQuality: 92, effort: 3 }).toBuffer();
  return { info, image };
}
module.exports = { hologramme, VERSION };

// Utilisé en processus séparé : photo sur l'entrée, « JSON\\n + image » sur la sortie
if (require.main === module) {
  sharp.cache(false); sharp.concurrency(1);
  const l = []; process.stdin.on('data', (c) => l.push(c)).on('end', async () => {
    try { const r = await hologramme(Buffer.concat(l)); process.stdout.write(Buffer.concat([Buffer.from(JSON.stringify(r.info) + '\n'), r.image || Buffer.alloc(0)]), () => process.exit(0)); }
    catch (e) { console.error(e.message); process.exit(1); }
  });
}
