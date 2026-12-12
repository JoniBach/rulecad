// What the gears package says matches what it does (issue #533, from the November 2026 review's findings
// gears-motors-11 and gears-motors-13): a NaN is shown as NaN, not null; a tooth brought to a point by its backlash
// names the backlash, not the profile shift; the README names the package it depends on; Barth's velocity factor is
// cited as the cast-profile form it is; toothStress's cells default is the one the code uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gearModel, internalModel, strength, DEFAULTS } from '@rulecad/gears';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('a NaN is shown as NaN in a refusal', () => {
  assert.throws(() => gearModel({ module: NaN, teeth: 20 }), /module is a size above 0 \(got NaN\)/);
  assert.throws(
    () => gearModel({ module: 1, teeth: 20, backlash: Infinity }),
    /backlash is 0 or more \(got Infinity\)/,
  );
});

test('teeth brought to a point by a big backlash name the backlash', () => {
  assert.throws(() => gearModel({ module: 1, teeth: 20, backlash: 3 }), /less backlash \(3 mm now\)/);
  assert.throws(() => internalModel({ module: 1, teeth: 40, backlash: 3 }), /less backlash \(3 mm now\)/);
  // a profile shift that does it is still named
  assert.throws(() => gearModel({ module: 1, teeth: 20, shift: 1.4 }), /less profile shift \(1\.4 now\)/);
  assert.ok(DEFAULTS.backlash.value < 3);
});

test("the README names what the package depends on, and Barth's factor as the cast-profile form", () => {
  const readme = read('README.md'),
    pkg = JSON.parse(read('package.json'));
  assert.doesNotMatch(readme, /No dependencies but JSCAD/);
  for (const dep of Object.keys(pkg.dependencies ?? {})) assert.ok(readme.includes(dep), `the README names ${dep}`);
  assert.match(readme, /Velocity factor \(Barth, cast profile\) \| K_v = \(3\.05 \+ V\) \/ 3\.05/);
  assert.match(readme, /Shigley, eq\. 14-4a \|/);
  assert.doesNotMatch(read('core.mjs'), /for a cut \(here a\s+\* printed\) profile/);
  // the number itself: (3.05 + V) / 3.05, V the pitch line speed in m/s
  const g = gearModel({ module: 1, teeth: 20 }),
    s = strength(g, { width: 5, material: { strength: 40 }, speed: 1000 }),
    V = (1000 * 2 * Math.PI * 10) / 60000;
  assert.ok(Math.abs(s.velocity - (3.05 + V) / 3.05) < 1e-12);
});

test("toothStress's JSDoc gives the cells default the code uses", () => {
  const src = read('tooth.mjs'),
    used = src.match(/cells = (\d+)/)[1],
    said = src.match(/cells: across a module \((\d+)\)/)[1];
  assert.equal(said, used);
});

test("mesh's options name width, and it says what it returns", () => {
  const src = read('core.mjs');
  assert.match(
    src,
    /@param \{GearModel\} a @param \{GearModel\} b @param \{\{ centre\?: number, width\?: number \}\} \[o\]/,
  );
  assert.match(src, /@returns \{MeshResult\}\s+\*\/\s+export function mesh\(/);
});
