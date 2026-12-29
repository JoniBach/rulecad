// cad's tests of the torque a fasten says to tighten to, where its screws thread into a pilot in printed plastic and a
// washer under the head lets the seat take more than the thread does (issue #372, review finding fixings-1): the
// preload that torque gives is at most half the thread's estimated stripping load. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, fastened } from './helpers.mjs';
import { relClose } from '../../../test/assert.mjs';

// By hand: with its washer the M3x12 cap engages 6.5 mm of the base's PLA pilot. Its thread: 0.875 π d Le =
// 0.875 × π × 3 × 6.5 = 53.603 mm² at 31 MPa (pla.strength_z, the weaker way of the print) / √3 = 17.898 MPa, over the
// share of the standard's tooth the pilot leaves (issue #710): drawn 2.9 mm (x1c.pilot_m3), it prints 2.8 mm
// (less x1c.hole_comp 0.1 mm), a tooth (3 - 2.8) / 2 = 0.1 mm deep of the standard's 0.271 mm, 0.369 of it. It strips
// at about 354 N, so the preload is held to 177 N. A torque T clamps with F = T / (K d) = T / (0.2 × 3 mm)
// (fixings.nut_factor 0.2). On the washer, 7 mm across, the PLA seat takes 896.1 N (0.54 N m), and half that is
// 448.1 N (0.26 N m, issue #582): more than half the thread's, so the thread sets the torque, 0.1 N m.
const STRIP = 354,
  preloadOf = (torque) => (torque * 1000) / (0.2 * 3);

test("fasten: a washer over a printed pilot thread: every torque it says to tighten to clamps with at most half the thread's stripping load, with a load and without", () => {
  const { cad, ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    // no load: the step tightens to the least of half what the seat and the thread take: here the seat's
    write({ fasten: { washer: true } });
    let r = check();
    assert.equal(r.status, 0, r.fails.join('\n'));
    const seat = r.of('fasten.seat')[0];
    assert.ok(
      seat.values.force > STRIP / 2,
      `the washer's seat takes ${seat.values.force} N, more than half the thread: the case is the one asked`,
    );
    let step = JSON.parse(cad('order', 'demo/joint', '--json'))
      .steps.flatMap((x) => x.fasteners || [])
      .find((x) => x.fastener === 'M3x12 cap');
    assert.ok(
      preloadOf(step.tighten.torque) <= STRIP / 2 + 1e-9,
      `${step.tighten.torque} N m clamps with ${preloadOf(step.tighten.torque)} N, over half of ${STRIP} N`,
    );
    assert.deepEqual(step.tighten, { torque: 0.1, given: false, thread: true }); // 0.2 × 3 × 177 / 1000 = 0.1062, rounded down
    assert.match(
      cad('order', 'demo/joint'),
      /with a 2\.5 mm hex key, to 0\.1 N m at most \(half what the thread strips at\)/,
    );
    // the seat's finding says the same: what the seat takes, and half that, and the thread's 0.1 N m under it
    // golden message: check fasten.seat
    assert.match(
      seat.text,
      /takes 896 N, a tightening of 0\.54 N m, so tighten to 0\.26 N m at most, half that \(fixings\.load_margin: a torque's clamp scatters by a quarter to a third\); its thread in pla, in its 2\.8 mm pilot as printed, strips at about 354 N, an estimate, so tighten to 0\.1 N m at most, half that$/,
    );
    // a torque given past what the seat takes: the torque it says to tighten to instead is half the thread's, and
    // fasten.torque fails it, past what the thread strips at, naming the thread's 0.1 N m
    write({ fasten: { washer: true, torque: 1.2 } });
    r = check();
    const washered = r.of('fasten.seat')[0];
    relClose(washered.values.force, 896.1, 0.001, 'what the seat takes');
    assert.match(washered.text, /The seat takes 896 N \(0\.54 N m\), and its thread in pla, in its 2\.8 mm pilot/);
    assert.match(washered.text, /strips at about 354 N, an estimate: tighten to 0\.1 N m at most, half that$/);
    assert.equal(r.of('fasten.torque')[0].level, 'fail');
    assert.match(r.of('fasten.torque')[0].text, /Tighten to 0\.1 N m at most$/);
    // and past half what the thread takes, under the head alone, it names no washer to keep that torque
    write({ fasten: { torque: 0.5 } });
    r = check();
    assert.ok(!/give "washer": true/.test(r.of('fasten.seat')[0].text), r.of('fasten.seat')[0].text);
    // a light load: fasten.load's torque leaves the thread twice the preload and the pull, so again at most half
    write({ fasten: { washer: true }, more: { gravity: [0, 0, 1], loads: [{ mass: 0.2, at: 'bracket.h2' }] } });
    r = check();
    const load = r.of('fasten.load').find((x) => x.values?.margin != null);
    assert.equal(load.level, 'pass', load.text);
    // (at the 0.1 N m both are tightened to, screw 2's pull leaves it the lower margin)
    assert.match(load.text, /screw 2 \(bracket\.h2\) takes the most: .* strips at about 354 N/);
    assert.match(load.text, /the torque to tighten to/);
    assert.match(load.text, /scatters by a quarter to a third/);
    assert.ok(
      load.values.preload <= STRIP / 2 + 1e-9,
      `a preload of ${load.values.preload} N, over half of ${STRIP} N`,
    );
    assert.ok(preloadOf(load.values.torque) <= STRIP / 2 + 1e-9, `${load.values.torque} N m, over half of ${STRIP} N`);
    step = JSON.parse(cad('order', 'demo/joint', '--json'))
      .steps.flatMap((x) => x.fasteners || [])
      .find((x) => x.fastener === 'M3x12 cap');
    assert.deepEqual(step.tighten, { torque: load.values.torque, given: false, load: true });
  } finally {
    done();
  }
});
