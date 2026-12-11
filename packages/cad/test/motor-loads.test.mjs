// The motor checks count the weight of what the motor moves (issue #366): motor.torque, motor.holds and motor.accel
// read one sum, the parts as drawn and the bought parts with the declared masses, under gravity (down when the assembly
// gives none); and a slide (a lead screw or a belt) is held to the hand figures of motion sizing, m (lead / 2π)², in
// mm/s², with motor.torque's available force in the same unit as the need. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

const G = 9.80665;
const near = (got, want, share, what) =>
  assert.ok(Math.abs(got - want) <= Math.abs(want) * share, `${what}: ${got} against ${want} by hand`);

// PLA's density, as the kit's rule set gives it (g/cm³)
const PLA = JSON.parse(fs.readFileSync(new URL('../../rules/pla.json', import.meta.url), 'utf8')).rules.density.value;

function bench() {
  const { ws, cad, done } = workspace();
  const write = (f, x) => {
    fs.mkdirSync(path.dirname(path.join(ws, f)), { recursive: true });
    fs.writeFileSync(path.join(ws, f), typeof x === 'string' ? x : JSON.stringify(x));
  };
  write('projects/home/project.json', { name: 'home', material: 'PLA', objects: ['bigarm', 'block'] });
  // a heavy arm: 300 x 40 x 40 mm of PLA, its centre 162 mm from the axis
  write('projects/home/objects/bigarm.json', {
    name: 'bigarm',
    version: '0.1.0',
    anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] }, tip: { at: [300, 0, 0], axis: [0, 0, 1] } },
    variables: { long: { value: 300, unit: 'mm', rule: 'The arm' } },
  });
  write(
    'projects/home/objects/bigarm.js',
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, 40, 40], center: [v.long / 2 + 12, 0, 60] }) }\n",
  );
  // a 100 mm cube of PLA, to ride a vertical slide
  write('projects/home/objects/block.json', {
    name: 'block',
    version: '0.1.0',
    anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
    variables: { w: { value: 100, unit: 'mm', rule: 'The block' } },
  });
  write(
    'projects/home/objects/block.js',
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.w, v.w, v.w], center: [120, 0, v.w / 2] }) }\n",
  );
  const check = (name, a) => {
    write(`projects/home/assemblies/${name}.json`, a);
    return cad.findings('check', `home/${name}`, '--json').filter((x) => /^motor\./.test(x.code));
  };
  return { check, done };
}

const arm = (extra = {}) => ({
  title: 'Arm',
  kind: 'fit',
  items: [
    { id: 'm', motor: { model: 'nema17', drives: 'j' }, at: [0, 0, 0], rotate: [-90, 0, 0] },
    { id: 'arm', object: 'bigarm' },
  ],
  joints: [{ id: 'j', type: 'revolute', parent: { at: [0, 0, 0], axis: [0, 1, 0] }, child: 'arm.axis' }],
  ...extra,
});
const slide = (motor, extra = {}) => ({
  title: 'Slide',
  kind: 'fit',
  items: [
    { id: 'm', motor: { model: 'nema17', drives: 's', ...motor }, at: [0, 0, 0] },
    { id: 'blk', object: 'block' },
  ],
  joints: [
    { id: 's', type: 'prismatic', parent: { at: [0, 0, 30], axis: [0, 0, 1] }, child: 'blk.axis', min: 0, max: 100 },
  ],
  ...extra,
});

test("a motor turning a heavy arm counts the arm's own weight: motor.torque fails where motor.accel says it stalls", () => {
  const { check, done } = bench();
  try {
    // 300 x 40 x 40 mm, its centre 12 + 150 mm out: m g r by hand
    const kg = (300 * 40 * 40 * PLA) / 1e6,
      hand = kg * G * 0.162;
    for (const [name, extra, payload] of [
      ['bare', {}, 0], // no loads, no gravity key: down is -Z, and the arm still weighs what it weighs
      ['payload', { gravity: [0, 0, -1], loads: [{ mass: 0.01, at: 'arm.tip' }] }, 0.01],
    ]) {
      const f = check(name, arm(extra)),
        torque = f.find((x) => x.code === 'motor.torque'),
        accel = f.find((x) => x.code === 'motor.accel'),
        holds = f.filter((x) => x.code === 'motor.holds');
      assert.equal(torque?.level, 'fail', `${name}: ${torque?.text}`);
      assert.equal(accel?.level, 'fail', `${name}: ${accel?.text}`);
      assert.match(accel.text, /stalls/);
      // one sum: the torque the motor checks need is the one motor.accel says the load takes
      near(torque.values.needed, accel.values.gravity, 1e-9, `${name}: motor.torque against motor.accel`);
      near(torque.values.needed, hand + payload * G * 0.3, 0.02, `${name}: the arm's weight about the axis`);
      assert.equal(torque.values.unit, 'N m');
      assert.ok(
        holds.some((x) => x.level === 'fail' && /slips with the power on/.test(x.text)),
        name,
      );
      // each says what it counted
      for (const x of [torque, accel, ...holds.filter((h) => h.values?.counted)]) {
        assert.match(x.text, new RegExp(`counted: the parts' own ${Math.round(kg * 1000)} g`), `${name}: ${x.text}`);
        near(x.values.counted.parts, kg, 0.01, `${name}: the parts' mass in ${x.code}`);
        assert.equal(x.values.counted.payload, payload);
      }
      assert.match(
        torque.text,
        name === 'bare' ? /gravity down \(-Z, as the assembly gives no "gravity"\)/ : /gravity along/,
      );
    }
  } finally {
    done();
  }
});

test('a slide on a lead screw or a belt: inertia through its lever, gravity along the travel, mm/s², one unit', () => {
  const { check, done } = bench();
  try {
    const kg = (100 * 100 * 100 * PLA) / 1e6,
      weight = kg * G,
      rotor = 8.2; // kg mm², the NEMA 17's 82 g cm²
    // a lead screw with only its 8 mm lead, a T8 by MOTOR_CHECK (7 mm pitch diameter, 15° flanks, friction 0.15):
    // lever lead / 2π mm a radian, efficiency tan λ / tan (λ + atan(f / cos 15°)), the t8-screw set's 66.1%
    const lead = 8,
      lambda = Math.atan(lead / (Math.PI * 7)),
      eff = Math.tan(lambda) / Math.tan(lambda + Math.atan(0.15 / Math.cos((15 * Math.PI) / 180)));
    for (const [name, motor, mmPerTurn, η] of [
      ['screw', { leadscrew: { lead } }, lead, eff],
      ['belt', { belt: { teeth: 20 } }, 40, 0.95],
    ]) {
      const f = check(name, slide(motor, { gravity: [0, 0, -1] })),
        lever = mmPerTurn / (2 * Math.PI),
        accel = f.find((x) => x.code === 'motor.accel'),
        torque = f.find((x) => x.code === 'motor.torque');
      // the load's inertia at the screw, m (lead / 2π)²: 2.0 kg mm² for the screw, 51 for the belt
      near(accel.values.load, kg * lever * lever, 0.05, `${name}: load inertia`);
      near(accel.values.inertia, (kg * lever * lever) / η + rotor, 0.05, `${name}: reflected inertia`);
      // gravity along the travel, through the same lever: 0.027 N m at the motor for the screw
      near(accel.values.gravity, (weight * lever) / 1000, 0.05, `${name}: gravity at the screw`);
      assert.equal(accel.values.unit, 'mm/s²');
      assert.match(accel.text, /mm\/s²/);
      const left = torque.values.shaft - (weight * lever) / 1000 / η,
        hand = ((left * 1e6) / ((kg * lever * lever) / η + rotor)) * lever;
      near(accel.values.alpha, hand, 0.05, `${name}: acceleration`);
      // motor.torque: the weight along the slide needed, the force the screw gives, both in N
      assert.equal(torque.values.unit, 'N');
      near(torque.values.needed, weight, 0.02, `${name}: the force needed`);
      near(torque.values.available, (torque.values.shaft * η * 1000) / lever, 0.01, `${name}: the force given`);
      near(torque.values.available / torque.values.needed, torque.values.margin, 1e-6, `${name}: margin`);
    }
    // a declared force adds to the weight, never cancels it
    const declared = check('declared', slide({ leadscrew: { lead } }, { loads: [{ joint: 's', force: 12 }] })).find(
      (x) => x.code === 'motor.torque',
    );
    near(declared.values.needed, weight + 12, 0.02, 'the weight and a declared 12 N');
    assert.equal(declared.values.counted.declared, 1);
  } finally {
    done();
  }
});
