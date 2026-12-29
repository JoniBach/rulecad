// The README's tables are the code's figures, each from exactly the call the README prints (#532). The buckled-switch
// row used to be computed, and tested, with a frame base of 12 mm the README never showed (the default is 10), so a
// reader making the documented switch got a weaker one and a warning the README did not mention. Moved here from
// ../test.mjs with that hidden base taken out; the waterbomb's grams and the Kresling tube's print check are here too.
// Since #863 the default base is 12, so the documented switch no longer warns of its frame, and the README shows a
// 10 mm bar as the one that does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import jscad from '@jscad/modeling';
import * as f from '@rulecad/flexures';
import { check as printCheck } from '@rulecad/printcheck';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };

const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n'),
  has = (s) => assert.ok(readme.includes(s), `the README should read: ${s}`);
// the README's PLA: the kit's rule set through flexureMaterial, as the README builds it (a limit of 0.90%)
const pla = f.flexureMaterial({
  modulus: plaRules.rules.modulus.value,
  strength: plaRules.rules.strength.value,
  density: plaRules.rules.density.value,
  name: 'PLA',
});
const tpu = f.flexureMaterial({ modulus: 9.2, strength: 29.6, flex_strain: 0.25, density: 1.2, name: 'TPU' });
const x1 = (v) => v.toFixed(1),
  x2 = (v) => v.toFixed(2);
// The object a README line passes, read as data: `{ length: 50, ... }` with bare keys and plain numbers
const printed = (line) => {
  const at = readme.indexOf(line);
  assert.ok(at >= 0, `the README should have the line starting ${line}`);
  const text = readme.slice(at + line.length, readme.indexOf('}', at) + 1);
  return JSON.parse(text.replace(/([A-Za-z]\w*)\s*:/g, '"$1":'));
};

test("the README's linkages, amplifiers and bistables table is the code's, each part called as the README calls it", () => {
  const flex = { length: 6, thickness: 0.84 };
  const m = f.fourBarModel({ ground: 40, crank: 15, coupler: 40, rocker: 30, angle: 60, width: 6, flex }, pla);
  has(`m.swing;         // [${m.swing.map(x1).join(', ')}] degrees`);
  has(`m.torque(10);    // ${x1(m.torque(10))} N·mm at the crank, 10° on (the beam solver: ${x1(m.solve(10).torque)})`);
  has(
    `each joint ${x1(m.K)} N·mm a radian; swung ±${x1(m.travel)}° (to half the limit) the rocker turns ${x1(m.rocker(m.travel))}° | ${x1(m.grams)} |`,
  );
  const b = f.bridgeAmplifierModel({ link: 20, angle: 10, width: 6, flex }, pla, { input: 0.1 });
  has(
    `cot 10° = ${x2(b.ratio)}; over 0.1 mm the rigid links give ${x2(b.output(0.1) / 0.1)} and the drawn flexures ${x2(b.solved)}; the strain limit stops the input at ${b.limit.toFixed(3)} mm (the links would lie flat at ${(40 * (1 - Math.cos(Math.PI / 18))).toFixed(3)}) | ${x1(b.grams)} |`,
  );
  const t = f.tiltedBistableModel({ length: 30, angle: 8, thickness: 0.84, width: 6 }, pla);
  has(
    `rises ${x2(t.rise)} mm; ${x2(t.snap.force)} N switches it, ${x2(t.snap.push)} mm in; it rests again ${x2(t.second)} mm down, and ${x2(-t.back.force)} N brings it back (${x2(-t.rigid.back.force)} N on a rigid frame); ${x2(t.strain * 100)}% on the way | ${x1(t.grams)} |`,
  );
  // the switch: exactly the parameters the README's call prints, so the frame's default base
  const p = printed('const s = buckledSwitchModel(');
  assert.deepEqual(p, { length: 50, thickness: 0.84, width: 6, squeeze: 0.4 }, 'no base: the default');
  const s = f.buckledSwitchModel(p, pla);
  has(
    `the frame gives ${s.give.toFixed(3)} mm; the strip pushes its pockets with ${x1(s.load)} N and bows ${x2(s.rise)} mm; ${x2(s.snap.force)} N switches it either way; ${x1(s.strain * 100)}% | ${x1(s.grams)} (strip and frame) |`,
  );
  // what the paragraph under the table says of the two bistables and the switch's frame, and of a 10 mm base
  for (const x of [t, s]) assert.equal(x.findings.find((y) => y.code === 'flexure.strain').level, 'fail');
  has(`they snap through at ${x2(t.strain * 100)}% and ${x2(s.strain * 100)}%, past what PLA keeps`);
  assert.ok(!s.findings.some((y) => y.code === 'switch.frame' && y.level !== 'pass'), 'the default bar holds it');
  assert.deepEqual(s.give, f.buckledSwitchModel({ ...p, base: 12 }, pla).give, 'the default bar is 12 mm');
  has(`The frame's default 12 mm bar gives ${s.give.toFixed(3)} mm, about a fifth of\nthe 0.4 mm squeeze`);
  assert.ok(s.give / 0.4 > 0.19 && s.give / 0.4 < 0.21, `about a fifth: ${s.give / 0.4}`);
  const shallow = f.buckledSwitchModel({ ...p, base: 10 }, pla);
  assert.equal(shallow.findings.find((y) => y.code === 'switch.frame').level, 'warn');
  has(
    `with \`base: 10\` the frame gives ${shallow.give.toFixed(3)} mm, the strip bows\n${x2(shallow.rise)} mm and ${x2(shallow.snap.force)} N switches it, at ${x2(shallow.strain * 100)}% and ${x1(shallow.grams)} g.`,
  );
});

test("the README's constant-force leaf pushes as hard as it says, at three lines and at six", () => {
  const force = (lines) => f.constantForceModel({ leaf: 40, width: 8, thickness: 0.42 * lines }, pla).flat.force;
  has(`${x1(force(3))} N at three lines (1.26 mm) on a 40 mm leaf 8 mm wide in PLA, ${force(6).toFixed(0)} N at six`);
});

test("the README's waterbomb weighs what the model says, in TPU", () => {
  const w = f.waterbombModel({ sides: 4, radius: 40, thickness: 1.6, hinge: { flex: 5.2, thickness: 0.4 } }, tpu);
  has(
    `at ${(w.at(w.end).strain.corner * 100).toFixed(2)}% in\nTPU, ${x2(w.margin)} times under its limit, in ${x2(w.grams)} g`,
  );
});

test("the README's Kresling tube: what the print check says of it is what the README quotes", () => {
  const p = { sides: 6, radius: 20, height: 30, twist: 100, wall: 0.8, panel: { thickness: 1.6 }, hinge: { flex: 4 } };
  has(
    `const tube = ${JSON.stringify(p)
      .replace(/"(\w+)":/g, '$1: ')
      .replace(/,/g, ', ')
      .replace(/{/g, '{ ')
      .replace(/}/g, ' }')};`,
  );
  const k = f.kreslingTubeModel(p, tpu),
    tris = [];
  for (const poly of jscad.geometries.geom3.toPolygons(f.kreslingTube(p))) {
    const v = poly.vertices;
    for (let i = 1; i < v.length - 1; i++) tris.push([v[0], v[i], v[i + 1]]);
  }
  const out = printCheck(tris, { bed: 256, overhang: 45, layer: 0.2 }),
    at = (code) => out.find((x) => x.code === code);
  for (const code of ['print.bed', 'print.base', 'print.pieces', 'print.closed'])
    assert.equal(at(code).level, 'pass', code);
  // no face past 45°: the model's steepest underside
  assert.equal(at('print.overhang').values.area, 0);
  has(`finds no face leaning past 45° (the steepest underside is the model's ${x2(k.overhang)}°)`);
  // sliced: the overhang spread thin, and the specks
  const sl = at('print.overhang.sliced'),
    is = at('print.islands').values.islands;
  assert.equal(sl.level, 'warn');
  has(`\`print.overhang.sliced\`: ${x1(sl.values.area)} mm² of layers lie out past what the layer below holds`);
  assert.equal(at('print.islands').level, 'warn');
  const area = is.map((x) => x.area),
    z = is.map((x) => x.z);
  has(
    `\`print.islands\`: ${is.length} islands of ${x1(Math.min(...area))} to ${x1(Math.max(...area))} mm², from ${x1(Math.min(...z))} to ${x1(Math.max(...z))} mm up`,
  );
  assert.ok(Math.min(...z) >= 8.5 && Math.max(...z) <= 24, 'between 9 and 24 mm up, as the README says');
});
