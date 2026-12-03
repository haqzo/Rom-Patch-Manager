// Shiny is a palette swap: same 6-frame index map, a second 15-colour palette.
// These tests pin the mapping contract and the Latias colours taken from the shiny dump.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyShinyMap, paletteBytes, bgr555 } from '../app/regional/palette.js';

const META = JSON.parse(fs.readFileSync('app/regional/models.json', 'utf8'));
const latias = META.models.find(m => m.id === 'surf-latias');
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// The exact colour set of models/surf-latias.png, ordered the way buildPalette() orders it.
const NORMAL_COLOURS = [
  [0, 0, 0], [33, 41, 41], [99, 24, 16], [57, 66, 66], [148, 41, 41],
  [198, 66, 66], [66, 132, 173], [107, 123, 123], [239, 90, 90], [132, 148, 156],
  [156, 173, 181], [239, 173, 0], [189, 206, 214], [239, 239, 255]
];
const palette = [[0, 0, 0], ...NORMAL_COLOURS];
while (palette.length < 16) palette.push([0, 0, 0]);

test('every model with a shiny block carries a well-formed map', () => {
  const withShiny = META.models.filter(m => m.shiny);
  assert.ok(withShiny.length >= 1);
  for (const model of withShiny) {
    assert.ok(Array.isArray(model.shiny.map) && model.shiny.map.length, `${model.id} needs map pairs`);
    for (const [from, to] of model.shiny.map) {
      for (const colour of [from, to]) {
        assert.equal(colour.length, 3, `${model.id} colour must be RGB`);
        assert.ok(colour.every(v => Number.isInteger(v) && v >= 0 && v <= 255), `${model.id} colour out of range`);
      }
    }
  }
});

test('the latias shiny palette swaps exactly the five body colours', () => {
  const shiny = applyShinyMap(palette, latias.shiny.map);
  assert.equal(shiny.length, 16);
  assert.deepEqual(shiny[0], [0, 0, 0], 'index 0 stays transparent');
  const changed = [];
  for (let k = 1; k < 16; k++) if (palette[k].join() !== shiny[k].join()) changed.push(k);
  assert.deepEqual(changed, [3, 5, 6, 9, 12]);
  assert.deepEqual(shiny[3], [115, 66, 16]);
  assert.deepEqual(shiny[5], [189, 115, 0]);
  assert.deepEqual(shiny[6], [231, 173, 16]);
  assert.deepEqual(shiny[9], [231, 198, 41]);
  assert.deepEqual(shiny[12], [231, 173, 16]);
  // Neutrals, white chest and the blue accent must survive untouched.
  for (const k of [1, 2, 4, 7, 8, 10, 11, 13, 14]) assert.deepEqual(shiny[k], palette[k]);
  assert.equal(bgr555(shiny[6]), 0x0ABC);
});

test('an empty or partial map leaves the palette intact', () => {
  assert.deepEqual(applyShinyMap(palette, []), palette.map(c => [...c]));
  const single = applyShinyMap(palette, [[[99, 24, 16], [255, 0, 0]]]);
  assert.deepEqual(single[3], [255, 0, 0]);
  for (const k of [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) assert.deepEqual(single[k], palette[k]);
});

test('bad input is rejected instead of silently shipping', () => {
  assert.throws(() => applyShinyMap(palette.slice(0, 15), []), /Invalid palette/);
  assert.throws(() => applyShinyMap(palette, 'nope'), /Invalid shiny map/);
  assert.throws(() => applyShinyMap(palette, [[[1, 2, 3]]]), /Invalid shiny map entry/);
  assert.throws(() => applyShinyMap(palette, [[[1, 2], [3, 4, 5]]]), /Invalid shiny colour/);
  assert.throws(() => applyShinyMap(palette, [[[1, 2, 3], [4, 5, 300]]]), /Invalid shiny colour/);
});

test('the shiny palette still fits the 30-byte writer', () => {
  const bytes = paletteBytes(applyShinyMap(palette, latias.shiny.map));
  assert.equal(bytes.length, 30);
  assert.equal(bytes[10] | (bytes[11] << 8), bgr555([231, 173, 16]));
});

test('switching palettes moves exactly 10 of the 30 written bytes', () => {
  const normalBytes = paletteBytes(palette);
  const shinyBytes = paletteBytes(applyShinyMap(palette, latias.shiny.map));
  const diff = [...normalBytes.keys()].filter(i => normalBytes[i] !== shinyBytes[i]);
  // entries 3, 5, 6, 9, 12 -> two bytes each, and nothing else in the palette payload moves
  assert.deepEqual(diff, [4, 5, 8, 9, 10, 11, 16, 17, 22, 23]);
});
