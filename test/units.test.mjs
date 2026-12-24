// One torque unit across the kit, and one material shape (issue #493). Every torque the design libraries take or give
// is in N·mm (they work in newtons, millimetres and MPa); @rulecad/motors gives N·m, as data sheets do, and N·mm beside
// it (torqueNmm). Before, a NEMA 17's 0.417 N·m handed to gears' strength as it came passed 1,560 times under PLA's
// strength, and 0.2 N·m to flexures' slider-crank (which took N·m) beside the clutch's N·mm pushed a thousand times the
// force, every check passing. And a material from @rulecad/rules ({ modulus, poisson }) goes into fea, topopt, gears
// and flexures as it is, where they asked { E, nu } and refused it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motorModel, performance } from '@rulecad/motors';
import { gearModel, strength, toothStress } from '@rulecad/gears';
import {
  sliderCrankModel,
  slipClutchModel,
  splitToothGearModel,
  latticeCell,
  flexureMaterial,
} from '@rulecad/flexures';
import { preload, seating, screwLoad, screwGroup } from '@rulecad/fixings';
import { grid, analyse, material } from '@rulecad/fea';
import { statics, sizing } from '@rulecad/fea/frame';
import { discretise, optimise } from '@rulecad/topopt';
import plaSet from '@rulecad/rules/pla.json' with { type: 'json' };

// (fixings, frames and motors load their rule sets when asked, issue #509: every one is loaded here, as cad loads them)
await Promise.all(['fixings', 'frames', 'motors'].map(async (p) => (await import(`@rulecad/${p}`)).load()));

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} against ${b}`);
const PLA = { strength: 39, name: 'PLA' };
// PLA's values as @rulecad/rules gives them, in its own spelling
const rulesPla = Object.fromEntries(
  Object.entries(plaSet.rules)
    .filter(([, v]) => typeof v.value === 'number')
    .map(([k, v]) => [k, v.value]),
);

test("a motor into a gear: performance gives N·mm beside N·m, and gears' strength at it gives the hand sum's verdict", () => {
  const drive = performance(motorModel('nema17'), { speed: 300 });
  near(drive.output.torqueNmm, drive.output.torque * 1000, 1e-9, 'the same torque, in N·mm');
  near(drive.motor.torqueNmm, drive.motor.torque * 1000, 1e-9, "the motor's own too");
  // By hand (Lewis): an 18-tooth module 1 pinion 6 mm wide, Y = 0.309 (18 teeth), at T N·mm: F = T / 9, σ = F / (b m Y)
  const g = gearModel({ module: 1, teeth: 18 }),
    T = drive.output.torqueNmm,
    sigma = T / 9 / (6 * 1 * 0.309),
    n = 39 / sigma;
  assert.ok(n >= 1 && n < 2, `the hand sum: ${n.toFixed(2)} times under, short of the 2 asked`);
  const s = strength(g, { width: 6, material: PLA, torque: T });
  near(s.stress, sigma, 0.05, 'the stress as by hand');
  assert.equal(s.findings[0].level, 'warn', 'under the twice asked, as by hand: not a pass 1,560 times over');
  assert.match(s.findings[0].text, /at 417\.2 N·mm \(0\.417 N·m\) the teeth see/);
});

test('a torque that shows as 0 in the printed unit is refused, saying the unit: N·m given where N·mm is asked', () => {
  const g = gearModel({ module: 1, teeth: 18 }),
    inNm = performance(motorModel('nema17'), { speed: 300 }).output.torque; // 0.417: N·m
  assert.throws(
    () => strength(g, { width: 6, material: PLA, torque: inNm }),
    /strength: torque is in N·mm \(newton millimetres\): 0\.4172 N·mm is 0\.000417 N·m, which shows as 0 N·m.*give 417\.2/,
  );
  assert.throws(
    () => toothStress({ module: 1, teeth: 18 }, { width: 6, torque: 0.4, material: { E: 2680, nu: 0.36 } }),
    /toothStress: torque is in N·mm/,
  );
  const crank = { crank: 15, coupler: 35, angle: 100, width: 6, flex: { length: 6, thickness: 0.84 } },
    pla = flexureMaterial(rulesPla);
  assert.throws(
    () => sliderCrankModel({ ...crank, guide: { length: 25, thickness: 0.84 } }, pla, { torque: 0.2 }),
    (e) =>
      e.code === 'flexure.torque' &&
      /in N·mm \(newton millimetres\): 0\.2 N·mm shows as 0 N·m.*give 200/.test(e.message),
  );
  assert.throws(
    () => slipClutchModel({ radius: 15, thickness: 1.2, width: 6, depth: 1 }, pla, { torque: 0.03 }),
    /slipClutchModel: torque is the most it must carry in N·mm/,
  );
  // a tightening torque in N·m: under a hundredth of what tightens the screw fully (1,313 N·mm on an M3) is refused
  assert.throws(
    () => preload('M3', { torque: 0.5 }),
    /preload: torque is in N·mm .*under a hundredth of the 1313 N·mm/,
  );
  assert.throws(() => seating('M3', { material: 'pla', torque: 3.68 }), /seating: torque is in N·mm.*give 3680/);
  assert.throws(() => screwLoad('M3', { tension: 10, torque: 0.33 }), /torque is in N·mm/);
  // the split-tooth gear takes a torque too, in N·mm like the clutch beside it
  const gear = { module: 2, teeth: 24, width: 6, bore: 5 };
  assert.throws(
    () => splitToothGearModel(gear, pla, { torque: 0.3 }),
    (e) =>
      e.code === 'flexure.torque' && /what the gear drives in N·mm \(newton millimetres\).*give 300/.test(e.message),
  );
  assert.equal(splitToothGearModel(gear, pla, { torque: 300 }).driven.torque, 300);
});

test("slider-crank and clutch agree on one torque: N·mm, and the slider-crank's joints are held from buckling", () => {
  const pla = flexureMaterial(rulesPla),
    p = {
      crank: 15,
      coupler: 35,
      angle: 100,
      width: 6,
      flex: { length: 6, thickness: 0.84 },
      guide: { length: 25, thickness: 0.84 },
    };
  // 200 N·mm pushes 200 / 13.5595 = 14.75 N at rest (virtual work), and a joint 6 mm long, 0.84 thick and 6 wide
  // buckles at 4π² E I / l² = 4π² × 2680 × (6 × 0.84³ / 12) / 36 = 871 N
  const m = sliderCrankModel(p, pla, { torque: 200 });
  near(m.force(0, 200), 14.75, 0.01, 'the push at rest, from N·mm');
  const buckle = m.findings.find((x) => x.code === 'linkage.buckle');
  assert.equal(buckle.level, 'pass');
  near(buckle.values.buckle, (4 * Math.PI ** 2 * 2680 * ((6 * 0.84 ** 3) / 12)) / 36, 0.5, 'Euler on the joint');
  // the README's 200 given as N·m, 200,000 N·mm: 14,750 N through a joint that buckles at 871 N fails
  const over = sliderCrankModel(p, pla, { torque: 200000 }).findings.find((x) => x.code === 'linkage.buckle');
  assert.equal(over.level, 'fail');
  assert.match(over.text, /it buckles/);
  // the clutch takes the same unit: 30 N·mm against its slip torque in N·mm
  const c = slipClutchModel({ radius: 15, thickness: 1.2, width: 6, depth: 1 }, pla, { torque: 30 });
  assert.ok(c.torque.forward > 30 && c.torque.back > 30, 'its slip torques, in N·mm, above the 30 asked');
  assert.equal(c.findings.find((x) => x.code === 'clutch.torque').values.need, 30);
});

test('fixings work in N·mm too: a tightening torque, a moment on a screw group, and the findings say N·m beside', () => {
  const p = preload('M3', { torque: 500 });
  assert.equal(p.force, 833.3);
  assert.equal(p.full.torque, 1313);
  assert.match(p.findings[0].text, /^500 N·mm \(0\.5 N·m\) on an M3 screw/);
  // a NEMA 17's torque straight from motors onto its four mount screws, in N·mm: T / (4 r) each
  const T = performance(motorModel('nema17'), { speed: 0 }).motor.torqueNmm,
    holes = [
      [-15.5, -15.5],
      [15.5, -15.5],
      [15.5, 15.5],
      [-15.5, 15.5],
    ];
  for (const sc of screwGroup(holes, { moment: [0, 0, T] }).screws)
    near(sc.shear, T / (4 * 15.5 * Math.SQRT2), 1e-6, 'shared');
});

test("one material shape: material() reads a rule set's spelling, the rule set itself, or E and nu", () => {
  assert.deepEqual(material({ modulus: 2680, poisson: 0.36, strength: 39 }), {
    modulus: 2680,
    poisson: 0.36,
    strength: 39,
    E: 2680,
    nu: 0.36,
  });
  const set = material(plaSet);
  assert.equal(set.E, 2680);
  assert.equal(set.nu, 0.36);
  assert.equal(set.strength, 39);
  assert.equal(set.name, 'pla');
  assert.deepEqual(material({ E: 200000, nu: 0.3 }), { E: 200000, nu: 0.3, modulus: 200000, poisson: 0.3 });
  assert.throws(() => material({ E: 2680, modulus: 2.68 }), /E and modulus are the same figure.*give one/);
  assert.equal(material(undefined), undefined, 'nothing comes back as it was, for the model to refuse');
});

test("a rules material goes unchanged into fea's own models and topopt", () => {
  // fea: a cantilever 20 × 4 cells of 1 mm, 1 mm thick, held at its left edge, 1 N down at its right
  const g = grid({ nx: 20, ny: 4, h: 1 }),
    fixed = new Uint8Array(g.dofs),
    load = new Float64Array(g.dofs);
  for (let j = 0; j <= 4; j++) fixed.fill(1, 2 * g.node(0, j), 2 * g.node(0, j) + 2);
  load[2 * g.node(20, 4) + 1] = -1;
  const common = { grid: g, density: new Float64Array(g.cells).fill(1), fixed, loads: [load] };
  const byRules = analyse({ ...common, material: rulesPla }),
    bySet = analyse({ ...common, material: plaSet }),
    byE = analyse({ ...common, material: { E: 2680, nu: 0.36 } });
  near(byRules.compliance[0], byE.compliance[0], 1e-12, 'a rules material, as { E, nu }');
  near(bySet.compliance[0], byE.compliance[0], 1e-12, 'the rule set itself');
  // a frame of one beam: the rule set's spelling in an element's material
  const beam = (mat) =>
    statics({
      nodes: { a: [0, 0, 0], b: [100, 0, 0] },
      elements: [{ a: 'a', b: 'b', section: { A: 20, Iy: 50, Iz: 50, J: 80 }, material: mat }],
      supports: { a: 'fixed' },
      loads: [{ node: 'b', force: [0, 0, -1] }],
    });
  near(beam(rulesPla).displacements.b[2], beam({ E: 2680, nu: 0.36 }).displacements.b[2], 1e-12, 'frame');
  // fea's sizing: a column held to Euler buckling, its choice's material and the frame's own spelt either way
  const euler = (mat, own = true) => {
    const square = { A: 400, Iy: 20 ** 4 / 12, Iz: 20 ** 4 / 12, J: 0.141 * 20 ** 4 },
      r = sizing(
        {
          nodes: { a: [0, 0, 0], b: [0, 0, 1000] },
          elements: [{ id: 'c', a: 'a', b: 'b', section: square, material: mat }],
          supports: { a: 'fixed', b: { x: 0, y: 0 } },
          loads: [{ node: 'b', force: [0, 0, -50] }],
          gravity: [0, 0, 0],
        },
        {
          groups: { c: ['c'] },
          choices: [{ name: 'square', section: square, ...(own ? { material: mat } : {}) }],
          limits: { buckling: { factor: 2, euler: 1 } },
        },
      );
    return r.checks.find((c) => c.where === 'c (Euler)').ratio;
  };
  near(euler(rulesPla), euler({ E: 2680, nu: 0.36, density: 1.24 }), 1e-12, 'sizing');
  near(euler(rulesPla, false), euler(rulesPla), 1e-12, "sizing, the choice taking the frame's material");
  near(euler(rulesPla), (2 * 50 * 1000 ** 2) / ((Math.PI ** 2 * 2680 * 20 ** 4) / 12), 1e-6, 'sizing, by hand');
  // flexures' lattice cell, the one model that asked for E before it read the material
  const cell = { slant: 6, upright: 6, angle: 30, thickness: 0.84, depth: 5 };
  near(latticeCell(cell, rulesPla).E1, latticeCell(cell, { E: 2680 }).E1, 1e-12, 'latticeCell');
  near(latticeCell(cell, plaSet).E1, latticeCell(cell, { E: 2680 }).E1, 1e-12, 'latticeCell, the rule set itself');
  // topopt: the same material spelt either way gives the same part
  const problem = (mat) => ({
    space: { at: [20, 10], size: [40, 20] },
    cell: 2,
    volume: 0.4,
    filter: 3,
    material: mat,
    thickness: 1,
    supports: [{ at: [1, 10], size: [2, 20] }],
    loads: [{ at: [39, 10], size: [2, 4], force: [0, -1] }],
  });
  const a = optimise(discretise(problem(rulesPla)), { tol: 0.2 }),
    b = optimise(discretise(problem({ E: 2680, nu: 0.36 })), { tol: 0.2 });
  near(a.compliance, b.compliance, 1e-9, 'topopt');
});
