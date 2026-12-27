'use strict';
// Essai temporaire du service OVHcloud (sans clé) : enregistre des images orphelines, effacées après un jour.
const crypto = require('crypto');
const sharp = require('sharp');
const NEG = 'text, letters, watermark, logo, label, price tag, people, hands, cooked, burnt, plastic, illustration, drawing, cartoon, 3d render, blurry, deformed, wine, bottle, glass';
const ST = ', on a black slate board, dark black background, warm golden rim light, studio lighting, professional food photography, 85mm macro, sharp focus, highly detailed';
const A = 'https://stable-diffusion-xl.endpoints.kepler.ai.cloud.ovh.net/api/text2image', B = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/images/generations';
const essais = [
  ['A brut', A, { prompt: 'one thick raw boneless ribeye steak, bright red beef with white marbling' + ST, negative_prompt: NEG }],
  ['B 1344x768', B, { model: 'stable-diffusion-xl-base-v10', prompt: 'raw chicken drumsticks with skin, neatly arranged' + ST, size: '1344x768' }],
  ['A dimensions', A, { prompt: 'raw lamb rib chops, pink red meat with white fat' + ST, negative_prompt: NEG, width: 1344, height: 768 }],
  ['A dimensions 2', A, { prompt: 'raw merguez sausages, thin bright red sausages in a coil' + ST, negative_prompt: NEG, width: 1344, height: 768, num_inference_steps: 40, guidance_scale: 7 }]
];
module.exports = async (q, S) => {
  for (const [nom, url, corps] of essais) {
    const t = Date.now();
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', accept: url === A ? 'application/octet-stream' : 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(90000) });
      if (!r.ok) { console.log('ESSAI', nom, r.status, (await r.text()).slice(0, 300)); }
      else {
        const b = url === A ? Buffer.from(await r.arrayBuffer()) : Buffer.from((await r.json()).data[0].b64_json, 'base64');
        const m = await sharp(b).metadata(), id = crypto.randomBytes(16).toString('hex');
        await q(`insert into ${S}.photos(id,donnees) values($1,$2)`, [id, await sharp(b).jpeg({ quality: 88 }).toBuffer()]);
        console.log('ESSAI', nom, r.status, m.format, m.width + 'x' + m.height, Date.now() - t + ' ms', id);
      }
    } catch (e) { console.log('ESSAI', nom, 'échec', e.message, e.cause && e.cause.code); }
    await new Promise((ok) => setTimeout(ok, 33000));
  }
  console.log('ESSAI fini');
};
