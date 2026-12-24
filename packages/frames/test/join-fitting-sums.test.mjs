// Five sums in @rulecad/frames that used the wrong quantity (issue #402):
// - a printed bracket's head bearing was checked against the 100 N design load alone, and passed twelve times over a
//   seat the slot nut maker's 6.8 N·m tightening torque crushes;
// - a join's stiffness was scaled by the longer side cubed on every axis, so a 2080 blind join (still one M5 screw)
//   counted 64 times a 2020's, stiffer than the beam it holds;
// - a large design load grew a printed fitting until its cubes missed the screw's head, and it threw an internal error;
// - a sheet without a section modulus took the drawn outline's beside the sheet's second moment, and a slotted profile's
//   outline torsion constant (about 30% high on Bosch-like sections) was given as if worked out exactly;
// - the torsion raster put a wall half a cell from the last cell's centre, so thin strips came out 2 to 9% stiff.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bracketModel,
  plateModel,
  joinStiffness,
  beamModel,
  profileModel,
  beamFigures,
  torsionConstant,
} from '../frames.mjs';
import { seating } from '@rulecad/fixings';
import { load as loadFrames } from '@rulecad/frames';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await Promise.all([loadFrames(), loadFixings()]);

// Timoshenko's series for a solid rectangle a wide, b thick (a >= b): J = a b³ (1/3 - 64 b / (π⁵ a) Σ tanh(nπa/2b) / n⁵)
const timoshenko = (a, b) => {
  let s = 0;
  for (let n = 1; n < 200; n += 2) s += Math.tanh((n * Math.PI * a) / (2 * b)) / n ** 5;
  return a * b ** 3 * (1 / 3 - ((64 / Math.PI ** 5) * b * s) / a);
};
const rect = (a, b) => [
  [
    [-a / 2, -b / 2],
    [a / 2, -b / 2],
    [a / 2, b / 2],
    [-a / 2, b / 2],
  ],
];

test('a printed bracket states the most torque its plastic takes, and fails at the slot nut maker’s 6.8 N·m', () => {
  const m = bracketModel('2020-misumi-hfs5'),
    torque = m.findings.filter((f) => f.code === 'fitting.torque');
  assert.equal(torque.length, 2, 'one for each screw');
  const most = seating('M5', { head: 'cap', material: 'pla' }).most;
  for (const f of torque) {
    assert.equal(f.level, 'fail', f.text);
    assert.equal(f.values.spec, 6.8);
    assert.ok(f.values.torque > 0 && f.values.torque < 6.8, f.text);
    assert.ok(f.values.torque * 1000 <= most.torque, 'no more than the seat itself takes (fixings gives N·mm)');
    assert.match(f.text, /6\.8 N·m/);
    assert.match(f.text, new RegExp(`${f.values.torque} N·m at most`));
  }
  // tightened to what it states, it passes
  const held = bracketModel('2020-misumi-hfs5', { torque: torque[0].values.torque });
  for (const f of held.findings.filter((q) => q.code === 'fitting.torque')) assert.equal(f.level, 'pass', f.text);
  // tightened to what the seat takes, as cad's fasten check and its build order say: it passes
  for (const f of bracketModel('2020-misumi-hfs5', { torque: 'seat' }).findings.filter(
    (q) => q.code === 'fitting.torque',
  ))
    assert.equal(f.level, 'pass', f.text);
  // tightened past what the seat takes, it fails whatever the nut says
  const over = bracketModel('2020-misumi-hfs5', { torque: 5 });
  for (const f of over.findings.filter((q) => q.code === 'fitting.torque')) assert.equal(f.level, 'fail', f.text);
  assert.throws(() => bracketModel('2020-misumi-hfs5', { torque: 0 }), /torque is the tightening torque/);
});

test('a large design load gives a fail finding, not an internal error', () => {
  const b = bracketModel('2020-misumi-hfs5', { load: 5000 }),
    p = plateModel('2020-misumi-hfs5', { load: 3000 });
  for (const m of [b, p]) {
    const f = m.findings.find((q) => q.code === 'fitting.load');
    assert.ok(f, 'a fitting.load finding');
    assert.equal(f.level, 'fail');
    assert.match(
      f.text,
      /no printed fitting carries this load at 2× on this profile: use a bought .* or a larger profile/,
    );
    assert.ok(Number.isFinite(m.thickness) && m.thickness > 0);
  }
});

test('a join is scaled by the side across each axis and by its screw, and never past the beam’s own 4EI/L', () => {
  const L = 500,
    of = (name) => {
      const b = beamModel(name, { length: L }),
        F = beamFigures(b.profile ?? profileModel(name));
      return { b, k: joinStiffness('blind', b), E: b.material.modulus, Ix: F.inertiaX.value, Iy: F.inertiaY.value };
    };
  const base = of('2020-misumi-hfs5').k;
  assert.equal(base.end.ry, 1.5e6);
  assert.equal(base.end.rz, 1.5e6);
  for (const name of ['2040-misumi-hfs5', '2080-misumi-hfs5', '4040-item-8']) {
    const { b, k, E, Ix, Iy } = of(name),
      w = b.profile.width,
      h = b.profile.height,
      screw = name === '4040-item-8' ? 36.6 / 14.2 : 1; // (M8's stress area over an M5's)
    // ry turns about the section's x: the lever across it is the height; rz about its y, the width
    const want = {
      ry: Math.min(1.5e6 * (h / 20) ** 2 * screw, (4 * E * Ix) / L),
      rz: Math.min(1.5e6 * (w / 20) ** 2 * screw, (4 * E * Iy) / L),
    };
    assert.ok(Math.abs(k.end.ry / want.ry - 1) < 0.01, `${name} ry ${k.end.ry} against ${want.ry}`);
    assert.ok(Math.abs(k.end.rz / want.rz - 1) < 0.01, `${name} rz ${k.end.rz} against ${want.rz}`);
    assert.ok(
      k.end.ry <= (4 * E * Ix) / L + 1e-6 && k.end.rz <= (4 * E * Iy) / L + 1e-6,
      `${name}: no stiffer than its beam`,
    );
    assert.equal(k.kind, 'estimate');
  }
  // a 2080's blind join is one M5 screw: across its narrow side it is a 2020's
  assert.equal(of('2080-misumi-hfs5').k.end.ry, 1.5e6);
  // on a long beam a large profile's scaled join is held to the beam's own end, and says so
  const long = beamModel('4080-bosch-l', { length: 2000 }),
    F = beamFigures(long.profile),
    k = joinStiffness('blind', long),
    E = long.material.modulus;
  assert.deepEqual(k.capped, ['ry', 'rz']);
  assert.ok(Math.abs(k.end.ry / ((4 * E * F.inertiaX.value) / 2000) - 1) < 1e-9, `ry ${k.end.ry}`);
  assert.ok(Math.abs(k.end.rz / ((4 * E * F.inertiaY.value) / 2000) - 1) < 1e-9, `rz ${k.end.rz}`);
  assert.ok(k.rests.some((r) => /4EI\/L/.test(r.source)));
  // but the 20 mm figure itself is not cut down: a 2020's join on a 2 m beam keeps it
  const slim = joinStiffness('blind', beamModel('2020-misumi-hfs5', { length: 2000 }));
  assert.deepEqual([slim.end.ry, slim.end.rz, slim.capped], [1.5e6, 1.5e6, []]);
});

test('a profile’s figures: W from the sheet’s I, and an outline’s torsion constant marked an estimate', () => {
  const generic = beamFigures(profileModel('2020-generic'));
  assert.equal(generic.torsion.from, 'outline');
  assert.equal(generic.torsion.kind, 'estimate');
  assert.match(generic.torsion.source, /estimate/);
  for (const name of ['1515-8020', '1010-8020']) {
    const p = profileModel(name),
      F = beamFigures(p);
    assert.ok(Math.abs(F.modulusX.value - p.sheet.inertiaX / (p.height / 2)) < 1e-6 * F.modulusX.value, name);
    assert.ok(Math.abs(F.modulusY.value - p.sheet.inertiaY / (p.width / 2)) < 1e-6 * F.modulusY.value, name);
    assert.match(F.modulusX.source, /sheet's second moment/);
  }
  // a plain section's outline is the section: its figures stay worked out, not estimates
  assert.equal(beamFigures(profileModel('tube', { width: 25, height: 25, wall: 2 })).torsion.kind, 'derived');
});

test('the torsion raster settles thin strips to Timoshenko within 1%', () => {
  for (const [a, b] of [
    [40, 2],
    [25, 5],
    [10, 1],
    [20, 10],
    [20, 20],
  ]) {
    const J = torsionConstant(rect(a, b)).torsion,
      want = timoshenko(a, b);
    assert.ok(Math.abs(J / want - 1) < 0.01, `${a} x ${b}: ${J} against ${want}`);
  }
});
