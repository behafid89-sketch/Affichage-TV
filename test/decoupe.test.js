'use strict';
const test = require('node:test'), assert = require('node:assert'), sharp = require('sharp');
const { detourer } = require('../decoupe');
const photo = (fond, x) => sharp({ create: { width: 600, height: 400, channels: 3, background: fond } })
  .composite([{ input: { create: { width: 300, height: 200, channels: 3, background: '#a02030' } }, left: x, top: 100 }]).jpeg({ quality: 95 }).toBuffer();
test('le fond blanc est enlevé, la viande garde sa taille', async () => {
  const r = await detourer(await photo('#ffffff', 150));
  assert.ok(Math.abs(r.largeur - 300) < 8 && Math.abs(r.hauteur - 200) < 8); assert.equal(r.coupe, '');
  const { data, info } = await sharp(r.image).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4); assert.equal(data[(100 * info.width + 150) * 4 + 3], 255);
});
test('un morceau qui touche le bord est signalé', async () => assert.equal((await detourer(await photo('#ffffff', 300))).coupe, 'd'));
test('une photo à fond sombre est laissée telle quelle', async () => assert.equal(await detourer(await photo('#202020', 150)), null));
