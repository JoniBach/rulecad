// cad's tests of the torque a fasten says to tighten to, where its screws thread into a pilot in printed plastic and a
// washer under the head lets the seat take more than the thread does (issue #372, review finding fixings-1): the
// preload that torque gives is at most half the thread's estimated stripping load. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, fastened } from './helpers.mjs';

// By hand: with its washer the M3x12 cap engages 6.5 mm of the base's PLA pilot. Its thread: 0.875 π d Le =
// 0.875 × π × 3 × 6.5 = 53.603 mm² at 39 MPa (pla.strength) / √3 = 22.517 MPa: it strips at about 1206.9 N, so the
// preload is held to 603.5 N. A torque T clamps with F = T / (K d) = T / (0.2 × 3 mm) (fixings.nut_factor 0.2). On the
// washer, 7 mm across, the PLA seat takes 1127.3 N (0.68 N m): 93% of what the thread strips at, which the step said
// to tighten to before. Since issue #582 the seat's share is half its take on every joint, 563.6 N (0.33 N m), just
// under half the thread's.
const STRIP = 1206.9,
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
    assert.deepEqual(step.tighten, { torque: 0.33, given: false }); // 0.2 × 3 × 563.6 / 1000 = 0.338, rounded down
    assert.match(
      cad('order', 'demo/joint'),
      /with a 2\.5 mm hex key, to 0\.33 N m at most \(half what the seat takes\)/,
    );
    // the seat's finding says the same: what the seat takes, and half that, under the thread's 0.36 N m
    assert.match(
      seat.text,
      /takes 1127 N, a tightening of 0\.68 N m, so tighten to 0\.33 N m at most, half that \(fixings\.load_margin: a torque's clamp scatters by a quarter to a third\)$/,
    );
    // a torque given past what the seat takes: the torque it says to tighten to instead is half the seat's, and
    // fasten.torque fails it, past what the thread strips at, naming the thread's 0.36 N m
    write({ fasten: { washer: true, torque: 1.2 } });
    r = check();
    assert.match(
      r.of('fasten.seat')[0].text,
      /The seat takes 1127 N, a tightening of 0\.68 N m, so tighten to 0\.33 N m at most, half that \(fixings\.load_margin: a torque's clamp scatters by a quarter to a third\), or spread the load wider$/,
    );
    assert.equal(r.of('fasten.torque')[0].level, 'fail');
    assert.match(r.of('fasten.torque')[0].text, /Tighten to 0\.36 N m at most$/);
    // and past half what the thread takes, under the head alone, it names no washer to keep that torque
    write({ fasten: { torque: 0.5 } });
    r = check();
    assert.ok(!/give "washer": true/.test(r.of('fasten.seat')[0].text), r.of('fasten.seat')[0].text);
    // a light load: fasten.load's torque leaves the thread twice the preload and the pull, so again at most half
    write({ fasten: { washer: true }, more: { gravity: [0, 0, 1], loads: [{ mass: 0.2, at: 'bracket.h2' }] } });
    r = check();
    const load = r.of('fasten.load').find((x) => x.values?.margin != null);
    assert.equal(load.level, 'pass', load.text);
    // (both screws hold 2.19 times to the hundredth at the 0.33 N m both are tightened to: they share the most)
    assert.match(
      load.text,
      /take the most alike, screw 2 \(bracket\.h2\) pulled the harder: .* strips at about 1207 N/,
    );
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
