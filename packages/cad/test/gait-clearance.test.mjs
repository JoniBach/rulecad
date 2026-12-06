// cad check's gait.clearance judges the lowest point of each swinging leg, its knee and shin as well as its foot, over
// the middle of the swing: a leg whose knee goes below the ground fails, where it used to pass on the peak of the foot's
// own lift arc (which is the lift, so it always passed). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

const LINK =
  "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, 6, 6], center: [v.long / 2, 0, 0] }) }\n";
const link = (name, long) => ({
  name,
  title: name,
  version: '0.1.0',
  engine: 'manifold',
  anchors: { base: { at: [0, 0, 0], axis: [0, 1, 0] }, tip: { at: ['long', 0, 0], axis: [0, 1, 0] } },
  variables: { long: { value: long, unit: 'mm', rule: 'Long' } },
});
// One leg on a stand, hip 120 mm over the ground; its thigh and shin lengths are the case
const leg = (upper, lower) => ({
  objects: { thigh: link('thigh', upper), shin: link('shin', lower) },
  asm: {
    title: 'Leg',
    kind: 'fit',
    items: [
      { id: 'thigh', object: 'thigh' },
      { id: 'shin', object: 'shin' },
    ],
    joints: [
      {
        id: 'h',
        type: 'revolute',
        parent: { at: [0, 0, 0], axis: [0, 1, 0] },
        child: 'thigh.base',
        min: 0,
        max: 180,
        value: 90,
      },
      { id: 'k', type: 'revolute', parent: 'thigh.tip', child: 'shin.base', min: -150, max: 0, value: -30 },
    ],
    fits: [{ a: 'thigh', b: 'shin', overlap: 'allowed' }],
    gait: {
      legs: ['shin.tip'],
      pattern: { duty: 0.6, phase: [0] },
      stride: 40,
      lift: 15,
      period: 2,
      height: 120,
      mass: 0.5,
    },
  },
});

function check(
  { objects, asm },
  run = (cad) => cad.findings('check', 'home/leg', '--json').filter((x) => x.code === 'gait.clearance'),
) {
  const { ws, cad, done } = workspace();
  try {
    const write = (f, x) => {
      fs.mkdirSync(path.dirname(path.join(ws, f)), { recursive: true });
      fs.writeFileSync(path.join(ws, f), typeof x === 'string' ? x : JSON.stringify(x));
    };
    write('projects/home/project.json', { name: 'home', material: 'PLA', objects: Object.keys(objects) });
    for (const [n, o] of Object.entries(objects)) {
      write(`projects/home/objects/${n}.json`, o);
      write(`projects/home/objects/${n}.js`, LINK);
    }
    write('projects/home/assemblies/leg.json', asm);
    return run(cad);
  } finally {
    done();
  }
}

test("a leg whose knee goes below the ground in its swing fails gait.clearance, naming the knee's joint", () => {
  // A 150 mm thigh over a 60 mm shin, the hip 120 mm up: the knee is about 25 mm under the ground while the foot lifts 15
  const f = check(leg(150, 60));
  assert.equal(f.length, 1, JSON.stringify(f));
  assert.equal(f[0].level, 'fail', f[0].text);
  assert.match(f[0].text, /joint k/);
  assert.ok(f[0].values.least < -20, JSON.stringify(f[0].values));
  assert.equal(f[0].values.lift, 15);
});

test('a leg that lifts its foot as asked passes gait.clearance on the foot in the middle of its swing', () => {
  const f = check(leg(90, 90));
  assert.equal(f.length, 1, JSON.stringify(f));
  assert.equal(f[0].level, 'pass', f[0].text);
  assert.ok(Math.abs(f[0].values.least - 15 * Math.sin(Math.PI / 3)) < 0.1, JSON.stringify(f[0].values));
  assert.equal(f[0].values.min, 7.5);
});

test('a gait of no steps is refused, not run at the 48 it would otherwise take', () => {
  const l = leg(90, 90);
  l.asm.gait.steps = 0;
  check(l, (cad) => cad.refused(/steps is a whole number of frames, 1 or more \(got 0\)/, 'check', 'home/leg'));
});
