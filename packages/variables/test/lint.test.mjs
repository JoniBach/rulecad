// lint(): regex literals are read as patterns, not code, and a sum made only of the small numbers that pass (0, 1 and
// 2) is a measurement too (issue #414). A number that only picks (an index) or converts (degrees to radians) passes, and
// the others say what they are, so a finding can say what to write (issue #1189)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lint, unnamedAngles, generatedBy } from '@rulecad/variables';

const texts = (source) => lint(source).map((r) => `${r.line}: ${r.text}`);

test('a regex holding a quote, or /*, hides none of the numbers after it', () => {
  assert.deepEqual(texts("const re = /'/; const a = 45; const b = 7"), ['1: 45', '1: 7']);
  assert.deepEqual(texts('const re = /"/;\nconst a = 45;'), ['2: 45']);
  assert.deepEqual(texts('const re = /`/;\nconst a = 45;'), ['2: 45']);
  assert.deepEqual(texts('const r = /a\\/*b/; const c = 6;'), ['1: 6']);
  assert.deepEqual(texts('const r = /[/*]x/; const c = 6;'), ['1: 6'], 'a / inside a character class does not end it');
  assert.deepEqual(texts("if (/'/.test(s)) x = 9;"), ['1: 9']);
  assert.deepEqual(texts("const ok = s.split(/'/g);\nconst w = 30;"), ['2: 30']);
  assert.deepEqual(texts("function f(s) {\n  return /'/.test(s);\n}\nconst w = 30;"), ['4: 30']);
  assert.deepEqual(texts("const t = `${/'/.source}`;\nconst w = 30;"), ['2: 30'], 'a regex inside a template');
  assert.deepEqual(texts('const t = [/\'/, /"/];\nconst w = 30;'), ['2: 30']);
});

test("the digits in a regex's pattern are not measurements", () => {
  assert.deepEqual(texts('const three = /\\d{3}/;'), []);
  assert.deepEqual(texts('const ok = /^[0-9]{4,8}$/u.test(s);'), []);
  assert.deepEqual(texts('if (/v(\\d+)\\.(\\d+)/.exec(s)) n = 5;'), ['1: 5']);
});

test('a slash after a value is still division, and the numbers either side are read', () => {
  assert.deepEqual(texts('const a = v.w / 3 / 4;'), ['1: 3', '1: 4']);
  assert.deepEqual(texts('const a = (v.w + v.d) / 5;'), ['1: 5']);
  assert.deepEqual(texts('const a = v.list[0] / 6;'), ['1: 6']);
  assert.deepEqual(texts("const a = v.w / 2; const q = '/'; const b = 7;"), ['1: 7']);
  assert.deepEqual(texts('let i = 0; i++ / 2; const b = 7;'), ['1: 7']);
  assert.deepEqual(texts('const a = v.w /= 2, b = 7;'), ['1: 7']);
});

test('a sum made only of 0, 1 and 2 that comes to another number is flagged', () => {
  assert.deepEqual(texts('const a = v.length + (2 + 2) * 2;'), ['1: 2 + 2']);
  assert.deepEqual(texts('const a = 2 * 2;'), ['1: 2 * 2']);
  assert.deepEqual(texts('const a = v.w - 2 * 2;'), ['1: 2 * 2'], '2 * 2 is worked out before the subtraction');
  assert.deepEqual(
    texts('const a = v.w * ((1 + 1) * (1 + 1));'),
    ['1: (1 + 1) * (1 + 1)'],
    'each 1 + 1 is a 2; their product, 4',
  );
  assert.deepEqual(texts('const a = v.w * (2 * 2 * 2 * 2);'), ['1: 2 * 2']);
  assert.deepEqual(texts('const a = (2 + 2 + 2);'), ['1: 2 + 2']);
  assert.deepEqual(texts('const a = 1 / 2 + 2;'), ['1: 1 / 2 + 2'], 'a half passes, but not 2.5');
  assert.deepEqual(texts('const a = -2 - 2;'), ['1: -2 - 2']);
  assert.deepEqual(texts('const a = v.w + -2 - 2;'), [], 'that is (v.w + -2) - 2');
  assert.deepEqual(texts('const a = (2) * (2);'), ['1: (2) * (2)']);
  assert.deepEqual(texts('const a = v.w ** 2 ** 2;'), ['1: 2 ** 2'], '** groups from the right');
  assert.deepEqual(texts('const a = `${2 + 1} mm`;'), ['1: 2 + 1']);
  assert.deepEqual(texts('return 2 + 2;'), ['1: 2 + 2']);
});

test('the idioms that pass: halves, doubles, one minus, chains on a variable, and sums that come to 0, 1 or 2', () => {
  for (const ok of [
    'const a = v.w / 2;',
    'const a = 2 * v.w;',
    'const a = 1 - v.t;',
    'const a = v.plate / 2 / 2;',
    'const a = v.w * 2 + 2 * v.d;',
    'const a = v.w + 2 * v.d;',
    'const a = 2 * v.w + 1;',
    'const a = v.n - 1 - 1;',
    'const a = f(1) * 2;',
    'const a = v.list[1] - 1;',
    'const a = i % 2 === 0;',
    'const a = 2 < 1;',
    'const a = [1, 2, 0];',
    'const a = -1;',
    'const a = v.w ** 2 * 2;',
    'const a = v.w * (1 + 1);',
    'const a = 0 - 1;',
    'const a = [0 - 1, 1 - 2, 2 - 0];',
    'const a = v.depth / 2 + 1 / 2;',
    'const a = 1 / 2 / 2;',
  ])
    assert.deepEqual(texts(ok), [], ok);
});

test('an index into a list picks a size and is none, so it passes as list[1] does', () => {
  for (const ok of [
    'const a = v.sizes[3];',
    'const a = v.sizes?.[3];',
    'const a = rows(i)[12];',
    'const a = grid[1][3];',
    "const a = 'abcdef'[4];",
  ])
    assert.deepEqual(texts(ok), [], ok);
});

test('a size in square brackets that is not an index is still listed', () => {
  for (const [source, ...found] of [
    ['const a = [45];', '1: 45'],
    ['const a = [45][0];', '1: 45'],
    ['const a = [12, 45][1];', '1: 12', '1: 45'],
    ['f([3]);', '1: 3'],
    ['return [45];', '1: 45'],
    ['export default [45];', '1: 45'],
    ['if (v.on) [45].forEach(f);', '1: 45'],
    ['for (const s of v.sizes) [45].forEach(f);', '1: 45'],
    ['{ f(); }\n[45].forEach(f);', '2: 45'],
    ['const a = { [3]: 1 };', '1: 3'],
    ['const a = list[2.5];', '1: 2.5'],
    ['const a = list[v.w > 45 ? 0 : 1];', '1: 45'],
    ['const a = list[3 * 4];', '1: 3', '1: 4'],
  ])
    assert.deepEqual(texts(source), found, source);
});

test('the 180 between degrees and radians converts, so it passes; the angle beside it is still listed', () => {
  for (const ok of [
    'const a = (v.lean * Math.PI) / 180;',
    'const a = v.lean * Math.PI / 180;',
    'const a = v.lean * (Math.PI / 180);',
    'const a = (v.leans[3] * Math.PI) / 180;',
    'const a = (Math.atan(v.rise) * 180) / Math.PI;',
    'const a = Math.atan(v.rise) * (180 / Math.PI);',
  ])
    assert.deepEqual(texts(ok), [], ok);
  for (const [source, ...found] of [
    ['const a = (45 * Math.PI) / 180;', '1: 45'],
    ['const a = (Math.PI / 180) * 45;', '1: 45'],
    ['const a = 180;', '1: 180'],
    ['const a = v.w / 180;', '1: 180'],
    ['const a = Math.PI * 180;', '1: 180'],
    ['const a = (v.w + Math.PI) / 180;', '1: 180'],
    ['const a = f(Math.PI) / 180;', '1: 180'],
    ['const a = v.w / 180 / Math.PI;', '1: 180'],
    ['const a = 1 / Math.PI / 180;', '1: 180'],
  ])
    assert.deepEqual(texts(source), found, source);
});

test('a size standing alone is listed, and each listed number says what it is where the code shows it', () => {
  for (const [source, ...found] of [
    ['const a = 45;', ['45', undefined]],
    ['const a = 2.5;', ['2.5', undefined]],
    ['const a = 12;', ['12', undefined]],
    ['const a = 2 * 2;', ['2 * 2', 'sum']],
    ['const a = Math.PI / 4;', ['4', 'turn']],
    ['const a = (2 * Math.PI) / 6;', ['6', 'turn']],
    ['const a = (3 * Math.PI) / 4;', ['3', undefined], ['4', 'turn']],
    ['const a = Math.PI * 12;', ['12', undefined]], // (round a 12 mm circle: a size, and no angle)
    ['for (let i = 0; i < 4; i++) f(i);', ['4', 'count']],
    ['if (v.w < 4) f();', ['4', undefined]],
  ])
    assert.deepEqual(
      lint(source).map((n) => [n.text, n.kind]),
      found,
      source,
    );
});

test('unnamedAngles lists an angle worked out from small numbers alone, and no quarter turn nor one of a variable', () => {
  const angles = (source) => unnamedAngles(source).map((r) => `${r.line}: ${r.text}`);
  assert.deepEqual(angles('const s = 1;\nconst a = Math.atan(1);'), ['2: Math.atan(1)']);
  assert.deepEqual(angles('const a = Math.atan2(1, 1);'), ['1: Math.atan2(1, 1)']);
  assert.deepEqual(angles('const a = Math.acos(1 / 2);'), ['1: Math.acos(1 / 2)']);
  for (const ok of [
    'const a = Math.acos(0);',
    'const a = Math.acos(-1);',
    'const a = Math.atan(0);',
    'const a = Math.atan(v.rise / v.run);',
    'const a = Math.atan2(v.y, 1);',
    'const a = Math.sqrt(2);',
    "const a = 'Math.atan(1)';",
  ])
    assert.deepEqual(angles(ok), [], ok);
});

test('generatedBy reads the generated-data header on the first line only', () => {
  assert.equal(
    generatedBy('// generated: ../shape-hinge.mjs (the hinge, shaped)\nexport const a = 45;'),
    '../shape-hinge.mjs',
  );
  assert.equal(generatedBy('// generated: scripts/make.mjs\n'), 'scripts/make.mjs');
  assert.equal(generatedBy('// a note\n// generated: ../shape-hinge.mjs\n'), null, 'not on the first line');
  assert.equal(generatedBy('export const a = 45; // generated: ../shape-hinge.mjs'), null);
  assert.equal(generatedBy('// generated:\n'), null, 'names no script');
  assert.equal(generatedBy('// Written by ../shape-hinge.mjs\n'), null);
});
