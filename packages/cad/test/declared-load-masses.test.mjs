// A load the assembly declares with a mass ("loads": [{ "mass": 2, "at": ... }]) is counted in what each joint's bearing
// takes (joint.moment) and in how far the links bend (link.deflection), as the motor checks count it: all three read
// one list of masses (lib/carried.mjs pointMasses). Before issue #748 the joint and link checks counted the parts and
// the task's payload only, so a bearing or an arm that was fine bare passed however heavy the declared load was. The
// shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

// a two-link arm swinging about +y, gravity slanting across its axis (so its weight tips the shoulder), its shoulder on one 6800 bearing, a 100 g payload at the forearm's tip
function arm(ws, loads) {
  fs.mkdirSync(path.join(ws, 'projects/home/objects'), { recursive: true });
  fs.mkdirSync(path.join(ws, 'projects/home/assemblies'), { recursive: true });
  fs.writeFileSync(
    path.join(ws, 'projects/home/project.json'),
    JSON.stringify({ name: 'home', material: 'PLA', objects: ['link'] }),
  );
  fs.writeFileSync(
    path.join(ws, 'projects/home/objects/link.json'),
    JSON.stringify({
      name: 'link',
      title: 'Link',
      version: '0.1.0',
      engine: 'manifold',
      anchors: { base: { at: [0, 0, 0], axis: [0, 1, 0] }, tip: { at: ['long', 0, 0], axis: [0, 1, 0] } },
      variables: {
        long: { value: 150, unit: 'mm', rule: 'Long' },
        wide: { value: 12, unit: 'mm', rule: 'Wide' },
        thick: { value: 8, unit: 'mm', rule: 'Thick' },
      },
    }),
  );
  fs.writeFileSync(
    path.join(ws, 'projects/home/objects/link.js'),
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long + 20, v.wide, v.thick], center: [v.long / 2, 0, 0] }) }\n",
  );
  fs.writeFileSync(
    path.join(ws, 'projects/home/assemblies/arm.json'),
    JSON.stringify({
      title: 'Arm',
      kind: 'fit',
      gravity: [0, 0.7, -1],
      items: [
        { id: 'upper', object: 'link' },
        { id: 'fore', object: 'link' },
        { id: 'b1', bought: 'bearing-6800', at: [0, 30, 0], rotate: [90, 0, 0] },
      ],
      joints: [
        {
          id: 'shoulder',
          type: 'revolute',
          parent: { at: [0, 0, 0], axis: [0, 1, 0] },
          child: 'upper.base',
          min: -130,
          max: 130,
          support: { bearings: ['b1'] },
        },
        { id: 'elbow', type: 'revolute', parent: 'upper.tip', child: 'fore.base', min: -150, max: 150 },
      ],
      fits: [
        { a: 'upper', b: 'fore', overlap: 'allowed', silent: true },
        { a: 'b1', b: 'upper', overlap: 'allowed', silent: true },
      ],
      ...(loads ? { loads } : {}),
      task: { tool: 'fore.tip', sheet: { size: [60, 60], at: [200, 0, 80], normal: [0, 1, 0] }, payload: 0.1 },
    }),
  );
}

test("a declared load's mass is counted in joint.moment and link.deflection, as in the motor checks, and said in each", () => {
  const { ws, cad, done } = workspace();
  try {
    const by = (list, code) => list.find((x) => x.code === code && (!x.refs?.joint || x.refs.joint === 'shoulder'));
    arm(ws);
    const bare = cad.findings('check', 'home/arm', '--json'),
      m0 = by(bare, 'joint.moment'),
      d0 = by(bare, 'link.deflection');
    assert.equal(m0.level, 'pass', m0.text);
    // 2 kg declared on the forearm, 10 mm short of the tool (so it is not taken to be the payload, which stays 100 g)
    arm(ws, [{ mass: 2, at: { item: 'fore', at: [140, 0, 0] }, note: 'a 2 kg tool' }]);
    const loaded = cad.findings('check', 'home/arm', '--json'),
      m1 = by(loaded, 'joint.moment'),
      d1 = by(loaded, 'link.deflection');
    assert.ok(
      Math.abs(m1.values.carried - m0.values.carried - 2) < 1e-6,
      `2 kg more carried: ${m0.values.carried} then ${m1.values.carried}`,
    );
    // the 2 kg sits about 290 mm out at the worst pose, and gravity's part across the shoulder's axis is 0.7 / 1.22 of
    // it: 2 x 9.81 x 0.57 x 0.29, about 3.3 N m more tipping than the arm bare
    assert.ok(m1.values.tipping > m0.values.tipping + 3, `${m0.values.tipping} then ${m1.values.tipping} N m`);
    assert.ok(m1.values.margin < m0.values.margin / 5, `${m0.values.margin} then ${m1.values.margin}`);
    // its level is the one its margin gives (a 6800's 1.27 kN static rating against the tipping on its pitch circle)
    assert.equal(m1.level, m1.values.margin < 1 ? 'fail' : m1.values.margin < 2 ? 'warn' : 'pass', m1.text);
    assert.notEqual(m1.level, 'pass', m1.text);
    // the links bend under the 2 kg too: more than ten times the bare arm's drop
    assert.ok(d1.values.total > d0.values.total * 10, `${d0.values.total} then ${d1.values.total} mm`);
    assert.match(d1.text, /counted: the parts' own \d+ g, 2000 g declared, 100 g of payload/);
    // each says what it counted, as the motor findings do
    assert.match(m0.text, /counted: the parts' own \d+ g, 100 g of payload/);
    assert.deepEqual([m0.values.counted.loads, m0.values.counted.payload], [0, 0.1]);
    assert.match(m1.text, /counted: the parts' own \d+ g, 2000 g declared, 100 g of payload/);
    assert.deepEqual([m1.values.counted.loads, m1.values.counted.payload], [2, 0.1]);
  } finally {
    done();
  }
});

// an MGN12 rail on a 2020 beam, its carriage the task's tool with a 500 g payload, and a 1 kg declared on the carriage
// 50 mm ahead of its middle; or the payload declared at the tool as well, as the motor checks once asked
function axis(ws, loads) {
  const at = (f) => path.join(ws, 'projects/slide', f);
  fs.mkdirSync(at('assemblies'), { recursive: true });
  fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'slide', material: 'PLA', objects: [] }));
  fs.writeFileSync(
    at('assemblies/axis.json'),
    JSON.stringify({
      title: 'Axis',
      kind: 'fit',
      gravity: [0, 0, -1],
      items: [{ id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [400, 0, 0] }],
      guides: [{ kind: 'rail', rail: 'rail-mgn12', on: 'x1.top', from: 50, length: 300 }],
      loads,
      task: { tool: 'g1-carriage-1.top', volume: { x: [150, 250], y: [0, 0], z: [23, 23] }, payload: 0.5 },
    }),
  );
}

test("a guide's carriage counts the same list: the declared loads and the task's payload, the payload once where it is declared at the tool too", () => {
  const { ws, cad, done } = workspace();
  try {
    const carriage = () => cad.findings('check', 'slide/axis', '--json').find((x) => x.code === 'joint.moment');
    axis(ws, [{ mass: 1, at: { item: 'g1-carriage-1', at: [50, 0, 13] } }]);
    const both = carriage();
    // the carriage's own, the 1 kg declared and the 500 g payload (before #748 the payload was left out: 1034 g)
    assert.deepEqual([both.values.counted.loads, both.values.counted.payload], [1, 0.5]);
    assert.ok(Math.abs(both.values.carried - both.values.counted.parts - 1.5) < 1e-9, both.text);
    assert.match(both.text, /g carried \(counted: the parts' own \d+ g, 1000 g declared, 500 g of payload\)/);
    // the payload declared at the tool as well: counted once, as the motor checks count it
    axis(ws, [{ mass: 0.5, at: 'g1-carriage-1.top' }]);
    const once = carriage();
    assert.deepEqual([once.values.counted.loads, once.values.counted.payload], [0.5, 0]);
    assert.ok(Math.abs(once.values.carried - once.values.counted.parts - 0.5) < 1e-9, once.text);
  } finally {
    done();
  }
});
