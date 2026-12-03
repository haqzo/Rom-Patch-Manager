// Shiny is a palette swap: same 6-frame index map, a second 15-colour palette.
// These tests pin the mapping contract and, for every 2D sheet, which palette
// slots move and to what — the colours come from the shiny follower dumps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyShinyMap, paletteBytes, bgr555 } from '../app/regional/palette.js';

const META = JSON.parse(fs.readFileSync('app/regional/models.json', 'utf8'));

// Sheet colours in buildPalette() order (luma ascending, black excluded).
// `expect` lists the palette slots that the shiny map must move, with the new colour.
const SHEETS = {
  'surf-anorith': {
    order: [
      [49, 41, 49], [140, 24, 57], [66, 66, 74], [173, 66, 82], [74, 115, 57], [107, 107, 115],
      [198, 115, 107], [115, 156, 115], [132, 173, 123], [165, 165, 181], [206, 206, 222],
      [222, 222, 239], [239, 239, 255]
    ],
    expect: { 5: [132, 107, 49], 8: [198, 165, 99], 9: [255, 214, 156] }
  },
  'surf-latias': {
    order: [
      [33, 41, 41], [99, 24, 16], [148, 41, 41], [57, 66, 66], [198, 66, 66], [107, 123, 123],
      [66, 132, 173], [239, 90, 90], [132, 148, 156], [156, 173, 181], [239, 173, 0],
      [189, 206, 214], [239, 239, 255]
    ],
    expect: { 2: [115, 66, 16], 3: [189, 115, 0], 5: [231, 173, 16], 8: [231, 198, 41], 11: [231, 173, 16] }
  },
  'surf-latios': {
    order: [
      [33, 41, 41], [8, 57, 90], [165, 33, 33], [57, 66, 66], [33, 115, 173], [49, 132, 198],
      [107, 123, 123], [66, 156, 222], [132, 148, 156], [156, 173, 181], [90, 198, 255],
      [189, 206, 214], [239, 239, 255]
    ],
    expect: {
      2: [24, 107, 74], 3: [198, 140, 33], 5: [57, 140, 99], 6: [90, 173, 123],
      8: [123, 206, 156], 11: [156, 231, 181]
    }
  },
  'surf-mantine': {
    order: [
      [49, 49, 74], [16, 66, 107], [41, 66, 74], [57, 82, 123], [49, 90, 148], [82, 123, 189],
      [148, 140, 156], [123, 165, 222], [140, 181, 222], [181, 173, 189], [222, 214, 231],
      [214, 239, 255], [239, 239, 255]
    ],
    expect: {
      2: [16, 49, 99], 5: [49, 99, 148], 6: [82, 165, 206], 7: [181, 198, 189],
      8: [123, 206, 239], 10: [181, 198, 189], 11: [214, 239, 255]
    }
  },
  'surf-starmie-2d': {
    order: [
      [107, 24, 24], [49, 41, 66], [57, 49, 16], [66, 66, 115], [189, 41, 41], [90, 90, 198],
      [247, 90, 74], [140, 115, 239], [181, 148, 24], [239, 181, 33]
    ],
    // The dump pairs pixel for pixel with frame 2, so all nine body slots move.
    expect: {
      1: [33, 82, 115], 3: [82, 33, 66], 4: [74, 107, 189], 5: [57, 123, 181],
      6: [82, 148, 247], 7: [82, 173, 247], 8: [123, 189, 231], 9: [181, 107, 148],
      10: [239, 165, 181]
    }
  },
  'surf-buizel-2d': {
    order: [
      [90, 57, 49], [66, 99, 123], [165, 99, 41], [115, 115, 115], [206, 107, 33],
      [74, 140, 198], [247, 132, 16], [206, 148, 0], [222, 189, 74], [181, 198, 214],
      [255, 198, 33], [247, 231, 132], [239, 239, 255]
    ],
    expect: {
      1: [74, 66, 24], 3: [99, 99, 66], 4: [156, 156, 156], 5: [181, 148, 57],
      7: [239, 198, 90], 8: [181, 148, 57], 9: [247, 214, 99], 10: [173, 189, 206],
      11: [247, 214, 99], 12: [255, 247, 189]
    }
  },
  'surf-haunter': {
    order: [[66, 16, 57], [99, 33, 90], [66, 49, 57], [74, 74, 74], [99, 74, 107], [132, 99, 132], [165, 140, 165], [156, 156, 156], [189, 189, 189], [239, 239, 255]],
    expect: { 1: [57, 66, 165], 2: [57, 115, 214], 5: [99, 66, 90], 6: [132, 90, 123], 7: [156, 123, 148] }
  },
  'surf-kingler': {
    order: [[66, 41, 41], [173, 66, 57], [222, 107, 49], [165, 132, 82], [181, 156, 107], [231, 198, 156], [206, 206, 214], [239, 239, 255]],
    expect: { 1: [74, 82, 33], 2: [115, 132, 57], 3: [165, 181, 115], 4: [173, 165, 82], 5: [198, 189, 123], 6: [214, 206, 173] }
  },
  'surf-tangela': {
    order: [[24, 33, 33], [66, 66, 66], [165, 49, 41], [90, 115, 115], [74, 140, 148], [123, 148, 181], [107, 165, 173], [173, 189, 214], [239, 239, 255]],
    expect: { 4: [82, 99, 82], 5: [57, 140, 57], 7: [99, 189, 107] }
  },
  'surf-lanturn': {
    order: [[16, 33, 90], [82, 66, 8], [189, 49, 41], [66, 99, 173], [132, 107, 24], [99, 140, 231], [231, 165, 16], [115, 181, 247], [189, 206, 222], [165, 214, 247], [255, 214, 99], [231, 239, 247], [239, 239, 255]],
    expect: { 1: [49, 8, 74], 4: [107, 90, 165], 6: [132, 107, 231], 7: [214, 189, 16], 8: [148, 140, 247], 9: [173, 189, 214], 10: [181, 181, 255], 11: [222, 231, 148] }
  },
  'surf-suicune': {
    order: [[66, 33, 99], [24, 57, 90], [115, 57, 140], [189, 49, 49], [82, 82, 99], [49, 99, 140], [165, 99, 181], [49, 156, 140], [99, 156, 198], [132, 156, 156], [99, 206, 198], [189, 206, 206], [239, 239, 255]],
    expect: { 1: [0, 41, 66], 2: [24, 99, 156], 3: [8, 90, 156], 6: [49, 115, 181], 7: [99, 165, 222], 8: [57, 206, 181], 11: [123, 231, 222] }
  },
  'surf-lotad': {
    order: [[24, 49, 90], [33, 57, 16], [99, 66, 8], [41, 99, 66], [41, 99, 140], [82, 132, 24], [173, 123, 24], [82, 148, 198], [115, 173, 16], [148, 214, 16], [239, 189, 66], [239, 239, 255]],
    expect: { 1: [82, 49, 90], 2: [33, 57, 74], 4: [41, 99, 90], 5: [132, 82, 148], 6: [66, 107, 115], 8: [181, 115, 198], 10: [148, 214, 198] }
  },
  'surf-surskit': {
    order: [[33, 41, 57], [148, 41, 41], [41, 74, 99], [107, 82, 16], [198, 57, 57], [74, 107, 140], [148, 123, 33], [99, 148, 189], [189, 173, 49], [123, 181, 231], [231, 214, 74], [239, 239, 255]],
    expect: { 2: [49, 66, 132], 3: [49, 66, 132], 5: [57, 74, 140], 6: [57, 74, 140], 8: [74, 90, 140], 10: [107, 123, 156] }
  },
  'surf-metagross': {
    order: [[41, 41, 49], [33, 66, 82], [156, 41, 41], [66, 66, 66], [66, 99, 123], [90, 132, 173], [107, 148, 214], [148, 148, 165], [156, 156, 165], [148, 198, 239], [198, 198, 198], [156, 222, 247], [239, 239, 255]],
    expect: { 2: [57, 57, 57], 4: [57, 57, 57], 5: [115, 115, 115], 6: [173, 173, 173], 7: [198, 198, 198], 8: [198, 140, 0], 9: [132, 90, 0], 10: [222, 222, 222], 11: [239, 206, 0], 12: [222, 222, 222] }
  },
  'surf-kyogre': {
    order: [[16, 16, 16], [90, 16, 8], [156, 24, 24], [24, 57, 90], [57, 57, 57], [206, 41, 41], [41, 99, 156], [115, 123, 132], [66, 132, 198], [99, 165, 198], [156, 173, 181], [132, 189, 222], [231, 198, 33], [206, 222, 247]],
    expect: { 4: [99, 57, 107], 7: [123, 82, 140], 9: [156, 99, 173], 10: [181, 115, 206], 12: [214, 132, 239] }
  }
};

const paletteOf = order => {
  const palette = [[0, 0, 0], ...order.map(c => [...c])];
  while (palette.length < 16) palette.push([0, 0, 0]);
  return palette;
};

const model = id => META.models.find(m => m.id === id);

test('every 2D sheet ships a well-formed shiny map', () => {
  for (const id of Object.keys(SHEETS)) {
    const shiny = model(id)?.shiny;
    assert.ok(shiny, `${id} needs a shiny block`);
    assert.ok(Array.isArray(shiny.map) && shiny.map.length, `${id} needs map pairs`);
    for (const [from, to] of shiny.map) {
      for (const colour of [from, to]) {
        assert.equal(colour.length, 3, `${id} colour must be RGB`);
        assert.ok(colour.every(v => Number.isInteger(v) && v >= 0 && v <= 255), `${id} colour out of range`);
      }
    }
  }
});

test('each map source colour really exists in its sheet', () => {
  for (const [id, sheet] of Object.entries(SHEETS)) {
    const present = new Set(sheet.order.map(c => c.join()));
    for (const [from] of model(id).shiny.map) {
      assert.ok(present.has(from.join()), `${id}: ${from} is not a colour of the sheet — the entry would never fire`);
    }
  }
});

test('shiny maps move exactly the expected palette slots', () => {
  for (const [id, sheet] of Object.entries(SHEETS)) {
    const palette = paletteOf(sheet.order);
    const shiny = applyShinyMap(palette, model(id).shiny.map);
    assert.equal(shiny.length, 16, `${id} palette must stay 16 entries`);
    assert.deepEqual(shiny[0], [0, 0, 0], `${id}: index 0 stays transparent`);
    const changed = [];
    for (let k = 1; k < 16; k++) if (palette[k].join() !== shiny[k].join()) changed.push(k);
    assert.deepEqual(changed, Object.keys(sheet.expect).map(Number), `${id} moved the wrong slots`);
    for (const [slot, colour] of Object.entries(sheet.expect)) {
      assert.deepEqual(shiny[Number(slot)], colour, `${id} slot ${slot}`);
    }
  }
});

test('latias keeps its gold ramp pinned to BGR555', () => {
  const shine = applyShinyMap(paletteOf(SHEETS['surf-latias'].order), model('surf-latias').shiny.map);
  assert.equal(bgr555(shine[5]), 0x0ABC);
});

test('an empty or partial map leaves the palette intact', () => {
  const palette = paletteOf(SHEETS['surf-latias'].order);
  assert.deepEqual(applyShinyMap(palette, []), palette.map(c => [...c]));
  const single = applyShinyMap(palette, [[[99, 24, 16], [255, 0, 0]]]);
  assert.deepEqual(single[2], [255, 0, 0]);
  for (const k of [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) assert.deepEqual(single[k], palette[k]);
});

test('bad input is rejected instead of silently shipping', () => {
  const palette = paletteOf(SHEETS['surf-latias'].order);
  assert.throws(() => applyShinyMap(palette.slice(0, 15), []), /Invalid palette/);
  assert.throws(() => applyShinyMap(palette, 'nope'), /Invalid shiny map/);
  assert.throws(() => applyShinyMap(palette, [[[1, 2, 3]]]), /Invalid shiny map entry/);
  assert.throws(() => applyShinyMap(palette, [[[1, 2], [3, 4, 5]]]), /Invalid shiny colour/);
  assert.throws(() => applyShinyMap(palette, [[[1, 2, 3], [4, 5, 300]]]), /Invalid shiny colour/);
});

test('every shiny palette still fits the 30-byte writer', () => {
  for (const [id, sheet] of Object.entries(SHEETS)) {
    const palette = paletteOf(sheet.order);
    const bytes = paletteBytes(applyShinyMap(palette, model(id).shiny.map));
    assert.equal(bytes.length, 30, `${id} palette payload must stay 30 bytes`);
    assert.equal(bytes.length, paletteBytes(palette).length, `${id} must not grow the payload`);
  }
});

test('switching palettes only moves the bytes of the slots that changed', () => {
  const palette = paletteOf(SHEETS['surf-latias'].order);
  const normalBytes = paletteBytes(palette);
  const shinyBytes = paletteBytes(applyShinyMap(palette, model('surf-latias').shiny.map));
  const diff = [...normalBytes.keys()].filter(i => normalBytes[i] !== shinyBytes[i]);
  // the writer drops slot 0, so slot k sits at byte 2(k − 1): slots 2, 3, 5, 8, 11 → 2, 4, 8, 14, 20
  assert.deepEqual(diff, [2, 3, 4, 5, 8, 9, 14, 15, 20, 21]);
});
