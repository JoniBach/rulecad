// Issue #395: three of the catalogue's models answered outside what they model. The slip clutch's curved arms slip
// at two torques, one each way, where it reported one; a lattice cell with thick walls got thin-wall figures with no
// warning; and the cone four-bar never checked that links not joined stay apart, though the tube four-bar does.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };
import { firstByCode, relClose } from '../../../test/assert.mjs';

// The README's clutch: three arms of 75°, 1.2 × 6, the ring's bore 15, a 1 mm depth, 30° flanks, μ 0.3
const clutch = { radius: 15, thickness: 1.2, width: 6, depth: 1 };
const pla = { E: 2680, strainLimit: 0.02, name: 'PLA' };

// The slip torques the issue's own way, independent of the model's: the arm on the beam solver, its tip held in by the
// depth, a push w P along the bore on it, and P (the force that holds it in) found by plain repetition until it
// settles. w = (μ + tan α) / (1 - μ tan α); the torque is the arms times the flanks' middle radius times w P
function slipTorques() {
  const E = pla.E,
    t = 1.2,
    W = 6,
    R = 15,
    gap = 0.3,
    y = 1,
    mu = 0.3,
    al = (30 * Math.PI) / 180;
  const rc = R - gap - t / 2,
    phi = (75 * Math.PI) / 180,
    wedge = (mu + Math.tan(al)) / (1 - mu * Math.tan(al));
  const path = Array.from({ length: 49 }, (_, i) => {
    const a = Math.PI / 2 - phi + (phi * i) / 48;
    return [rc * Math.cos(a), rc * Math.sin(a)];
  });
  const sys = f.beamSystem({
    bodies: { ground: { at: path[0], fixed: true }, tip: { at: path[48] } },
    beams: [{ name: 'arm', path, thickness: t, width: W, E, from: 'ground', to: 'tip' }],
    segments: 48,
  });
  const d = sys.body.tip.dof,
    out = {};
  for (const [way, s] of [
    ['forward', 1],
    ['back', -1],
  ]) {
    let P = 1.5,
      q,
      r;
    for (let i = 1; i <= 8; i++) {
      r = f.equilibrium(sys, { held: new Map([[d + 1, (-y * i) / 8]]), start: q, iterations: 80 });
      q = r.q;
    }
    for (let it = 0; it < 200; it++) {
      r = f.equilibrium(sys, {
        held: new Map([[d + 1, -y]]),
        loads: new Map([[d, s * wedge * P]]),
        start: q,
        iterations: 80,
      });
      q = r.q;
      const next = -r.reaction.get(d + 1);
      if (Math.abs(next - P) < 1e-6) break;
      P = next;
    }
    assert.ok(r.converged, `the ${way} solve settles`);
    out[way] = 3 * (R + y / 2) * wedge * P;
  }
  return out;
}

test("a slip clutch's curved arms slip at two torques, forward and back, each the beam solver's with the flank's push along the bore; clutch.torque judges the smaller", () => {
  const ref = slipTorques();
  // the review's figures: 133.6 N·mm one way, 50.7 the other, where the model once said 73.5 both ways
  relClose(ref.forward, 133.6, 0.002, 'the forward solve');
  relClose(ref.back, 50.7, 0.002, 'the back solve');
  const c = f.slipClutchModel(clutch, pla, { torque: 30 });
  relClose(c.torque.forward, ref.forward, 0.05, 'forward');
  relClose(c.torque.back, ref.back, 0.05, 'back');
  assert.ok(c.lift.forward > c.lift.back, 'forward the push along the bore fights the lift, back it helps');
  for (const way of ['forward', 'back']) {
    relClose(c.push[way], c.lift[way] * 1.06115, 1e-4, `the wedge, ${way}`);
    relClose(c.torque[way], 3 * 15.5 * c.push[way], 1e-9, `three arms at 15.5 mm, ${way}`);
  }
  // 30 N·mm is 2.6 times under the forward torque but only 1.69 times under the back one: it warns, by the weak way
  const need = firstByCode(c.findings, 'clutch.torque');
  assert.equal(need.level, 'warn', need.text);
  assert.match(need.text, /turned back, the weaker way, it slips at 50\.7 N·mm, 1\.69x/);
  assert.equal(need.values.torque, c.torque.back);
  assert.equal(firstByCode(c.findings, 'clutch.solver'), undefined, 'both solves settle');
  // the smaller torque sets the verdict: a load between the two fails, as the clutch slips at it the weak way
  const level = (T) => firstByCode(f.slipClutchModel(clutch, pla, { torque: T }).findings, 'clutch.torque').level;
  assert.equal(level(c.torque.back / 2.5), 'pass');
  assert.equal(level((c.torque.back + c.torque.forward) / 2), 'fail');
  // the strain is the more strained way's
  assert.ok(c.strain > 0.0064 && c.strain < 0.0066, `the back way bends the arm most (${c.strain})`);
});

test("the README's clutch, in the kit's PLA, reports two slip torques and warns on 30 N·mm by the weaker one", () => {
  const plaR = f.flexureMaterial({
    modulus: plaRules.rules.modulus.value,
    strength: plaRules.rules.strength.value,
    density: plaRules.rules.density.value,
    name: 'PLA',
  });
  const c = f.slipClutchModel(clutch, plaR, { torque: 30 });
  assert.deepEqual(Object.keys(c.torque), ['forward', 'back']);
  assert.ok(c.torque.back < 0.75 * c.torque.forward, `directional (${c.torque.forward}, ${c.torque.back})`);
  assert.equal(firstByCode(c.findings, 'clutch.torque').level, 'warn');
});

test('a steep flank: back the lift is the least force that holds the arm in, forward the push along the bore holds the arm out and the clutch locks (clutch.lock)', () => {
  // the beam solver, a little push along the bore with the tip held in: how fast the force that holds it in grows
  // with the ring's push P each way (dR/dP), so the linear lift is R0 / (1 - dR/dP), and forward locks past 1
  const steep = (angle) => f.slipClutchModel({ ...clutch, angle }, pla, { torque: 30 });
  for (const angle of [55, 70]) {
    const c = steep(angle),
      w = (0.3 + Math.tan((angle * Math.PI) / 180)) / (1 - 0.3 * Math.tan((angle * Math.PI) / 180)),
      r0 = c.stiffness * 1,
      // back, the push helps the lift: positive and under the lift alone, near the linear figure
      linear = r0 / (1 + w * 0.4255);
    assert.ok(c.lift.back > 0 && c.lift.back < r0, `${angle}°: back ${c.lift.back} N, between 0 and ${r0}`);
    relClose(c.lift.back, linear, 0.1, `${angle}°: back, near the linear lift`);
    assert.equal(c.lift.forward, Infinity, `${angle}°: forward it locks`);
    assert.equal(c.torque.forward, Infinity);
    const lock = firstByCode(c.findings, 'clutch.lock');
    assert.equal(lock.level, 'fail');
    assert.match(lock.text, /turned forward it never slips/);
    assert.equal(lock.values.way, 'forward');
    assert.match(firstByCode(c.findings, 'clutch.torque').text, /it locks the other way/);
    assert.equal(firstByCode(c.findings, 'clutch.solver'), undefined, `${angle}°: the solves settle`);
  }
  // at 45° forward is near the lock but slips, at a torque far over the back one
  const near = steep(45);
  assert.ok(near.torque.forward > 5 * near.torque.back && Number.isFinite(near.torque.forward));
  assert.equal(firstByCode(near.findings, 'clutch.lock'), undefined);
});

test("a lattice cell with walls past a quarter of the slanted walls' length warns lattice.slender, in latticeCell and latticeFindings, pointing to latticeBlockModel", () => {
  const thick = { slant: 2, upright: 2, angle: 30, thickness: 1, depth: 5 },
    c = f.latticeCell(thick, pla),
    w = firstByCode(c.findings, 'lattice.slender');
  assert.equal(w.level, 'warn');
  assert.match(w.text, /0\.50 of their length, past the 0\.25/);
  assert.match(w.text, /latticeBlockModel/);
  assert.equal(w.values.ratio, 0.5);
  const found = firstByCode(f.latticeFindings(thick, { line: 0.5, layer: 0.2 }), 'lattice.slender');
  assert.equal(found.level, 'warn');
  // the bench's cell, t / l 0.084, and one at exactly a quarter, pass
  assert.equal(
    firstByCode(f.latticeCell({ ...thick, slant: 10, thickness: 0.84 }, pla).findings, 'lattice.slender').level,
    'pass',
  );
  assert.equal(firstByCode(f.latticeCell({ ...thick, slant: 4 }, pla).findings, 'lattice.slender').level, 'pass');
  assert.equal(
    firstByCode(f.latticeFindings({ ...thick, slant: 4 }, { line: 0.5, layer: 0.2 }), 'lattice.slender').level,
    'pass',
  );
});

test('a cone four-bar checks that links not joined stay apart (developable.gap), as the tube four-bar does', () => {
  const petg = f.flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 });
  const p = {
      radius: 26,
      angle: 20,
      wall: 2.5,
      height: 20,
      joints: [200, 140, 60, -20],
      hinge: { flex: 7, thickness: 0.84 },
    },
    m = f.coneFourBarModel(p, petg),
    printer = { line: 0.42, layer: 0.2 };
  // at the README's turn the links are far apart; turned -135° (far past the hinges' limit) two links not joined meet
  assert.ok(m.at(-3.7).gap > 20, `apart at -3.7° (${m.at(-3.7).gap})`);
  assert.equal(
    firstByCode(f.coneFourBarFindings({ ...p, turn: -3.7 }, printer, petg, m), 'developable.gap').level,
    'pass',
  );
  assert.ok(m.at(-135).gap < 0, `they meet at -135° (${m.at(-135).gap})`);
  const hit = firstByCode(f.coneFourBarFindings({ ...p, turn: -135 }, printer, petg, m), 'developable.gap');
  assert.equal(hit.level, 'fail');
  assert.match(hit.text, /links that are not joined stay -\d+\.\d\d mm apart, under 0\.3 mm/);
  // a wider clearance asked for, as the tube's findings take it
  assert.equal(
    firstByCode(f.coneFourBarFindings({ ...p, turn: -3.7 }, printer, petg, m, { clearance: 30 }), 'developable.gap')
      .level,
    'fail',
  );
  // as the cone flattens to a cylinder its gap is the tube's, turn for turn
  const flat = f.coneFourBarModel({ ...p, radius: 20, angle: 0.03, height: 1 }, petg),
    tube = f.tubeFourBarModel({ radius: 20, wall: 2.5, height: 1, joints: p.joints, hinge: p.hinge }, petg);
  for (const turn of [0, 20, -60, -135]) assert.ok(Math.abs(flat.at(turn).gap - tube.at(turn).gap) < 0.01, `${turn}°`);
});
