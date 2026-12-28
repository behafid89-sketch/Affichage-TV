'use strict';
const test = require('node:test'), assert = require('node:assert'), sharp = require('sharp');
const { detourer } = require('../decoupe');
const photo = (fond, x) => sharp({ create: { width: 600, height: 400, channels: 3, background: fond } })
  .composite([{ input: Buffer.from('<svg width="300" height="200"><ellipse cx="150" cy="100" rx="150" ry="100" fill="#a02030"/></svg>'), left: x, top: 100 }]).jpeg({ quality: 95 }).toBuffer();
test('le fond blanc est enlevé, la viande garde sa taille', async () => {
  const r = await detourer(await photo('#ffffff', 150));
  assert.ok(Math.abs(r.largeur - 300) < 8 && Math.abs(r.hauteur - 200) < 8); assert.equal(r.coupe, '');
  const { data, info } = await sharp(r.image).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4); assert.equal(data[(100 * info.width + 150) * 4 + 3], 255);
});
test('un morceau qui touche le bord est signalé', async () => assert.equal((await detourer(await photo('#ffffff', 300))).coupe, 'd'));
test('une photo à fond sombre est laissée telle quelle', async () => assert.equal(await detourer(await photo('#202020', 150)), null));
test('une marge blanche autour d’une photo sombre est simplement rognée', async () => {
  const b = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#fff' } }).composite([{ input: { create: { width: 560, height: 370, channels: 3, background: '#101010' } }, left: 20, top: 15 }]).jpeg().toBuffer();
  assert.equal((await detourer(b)).coupe, 'p');
});
test('un ustensile gris et fin est enlevé avec le fond', async () => {
  const b = await sharp(await photo('#ffffff', 150)).composite([{ input: { create: { width: 90, height: 5, channels: 3, background: '#8a8a8a' } }, left: 455, top: 150 }, { input: { create: { width: 60, height: 30, channels: 3, background: '#777777' } }, left: 30, top: 330 }]).jpeg({ quality: 95 }).toBuffer();
  const r = await detourer(b); assert.ok(Math.abs(r.largeur - 300) < 14, String(r.largeur)); assert.ok(Math.abs(r.hauteur - 200) < 10);
});
