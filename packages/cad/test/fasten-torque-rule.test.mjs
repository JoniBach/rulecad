// cad's tests of how tight a fasten says to do its screws up (issue #582): one rule with a load and without (half what
// the seat under the head takes, fixings.load_margin), a torque given held against what a thread in plastic strips at,
// and, where several screws share a load, each reckoned at the one torque they are all tightened to. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, fastened } from './helpers.mjs';
import { relClose } from '../../../test/assert.mjs';

const stepOf = (cad) =>
  JSON.parse(cad('order', 'demo/joint', '--json'))
    .steps.flatMap((x) => x.fasteners || [])
    .find((x) => /cap$/.test(x.fastener));

test('fasten: the same nut joint is tightened alike with no load and with a light one: half what the seat takes', () => {
  const { cad, ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    // By hand: an M3 cap head on PLA (35 MPa, pla.strength_z, the weaker way of the print) bears on its 5.07 mm face
    // (m3.head_face, ISO 4762's dw) round its 3.5 mm clearance hole, 10.57 mm², taking 370 N; a torque T clamps with
    // T / (K d) = T / (0.2 × 3 mm), so the seat takes 0.222 N m, and half that, 185 N, is 0.11 N m rounded down. Into a steel nut nothing else holds it lower.
    write({ base: { end: 'trap' } });
    let r = check();
    assert.deepEqual(r.fails, []);
    const free = stepOf(cad).tighten;
    assert.deepEqual(free, { torque: 0.11, given: false });
    const seat = r.of('fasten.seat')[0];
    relClose(seat.values.torque, 0.22, 0.03, 'the tightening the seat takes');
    assert.match(seat.text, /takes 3[67]\d N, a tightening of 0\.22 N m, so tighten to 0\.11 N m at most, half that/);
    assert.match(seat.text, /\(fixings\.load_margin: a torque's clamp scatters by a quarter to a third\)/);
    // 6 g hung on it (0.06 N): the torque cad order gives is within 5 per cent of the unloaded one
    write({ base: { end: 'trap' }, more: { gravity: [0, 0, 1], loads: [{ mass: 0.006, at: 'bracket.h2' }] } });
    r = check();
    const loaded = stepOf(cad).tighten;
    assert.ok(
      Math.abs(loaded.torque - free.torque) <= 0.05 * free.torque,
      `${loaded.torque} N m with 0.06 N on it, ${free.torque} N m with none`,
    );
  } finally {
    done();
  }
});

test('fasten.torque: a torque given for a steel screw into a printed thread is held to half what the thread strips at', () => {
  const { ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    // By hand: with its washer the M3x12 cap engages 6.5 mm of the PLA pilot, 0.875 π 3 × 6.5 = 53.603 mm² at
    // 35 / √3 = 20.207 MPa (pla.strength_z), over the share of the standard's tooth the pilot leaves (issue #710): drawn
    // 2.9 mm, it prints 2.8 mm (less x1c.hole_comp 0.1 mm), a tooth 0.1 mm deep of the standard's 0.271 mm. It strips at
    // about 399.7 N: half that is 199.9 N, 0.11 N m rounded down; the whole of it is 0.23 N m
    write({ fasten: { torque: 0.1, washer: true } });
    let r = check();
    let t = r.of('fasten.torque');
    assert.ok(t.length && t.every((x) => x.level === 'pass'), t.map((x) => x.text).join('\n'));
    assert.deepEqual([t[0].values.torque, t[0].values.force, t[0].values.margin], [0.1, 166.7, 2.4]);
    relClose(t[0].values.strip, 400, 0.01, 'where the thread strips');
    assert.match(t[0].text, /at 0\.1 N m the screw clamps with about 166\.7 N /);
    assert.match(t[0].text, /2\.4 times under the 400 N its thread in pla, in its 2\.8 mm pilot as printed, is/);
    // 0.2 N m clamps with 333.3 N, 83% of the strip: it warns, naming the torque to keep to
    write({ fasten: { torque: 0.2, washer: true } });
    r = check();
    t = r.of('fasten.torque');
    assert.equal(t[0].level, 'warn', t[0].text);
    assert.deepEqual([t[0].values.torque, t[0].values.force], [0.2, 333.3]);
    assert.match(
      t[0].text,
      /at 0\.2 N m the screw clamps with about 333\.3 N .*more than half the 400 N its thread in pla/,
    );
    assert.match(t[0].text, /is estimated to strip at.*Tighten to 0\.11 N m at most/);
    assert.equal(t[0].values.most, 0.11);
    // 0.3 N m clamps with 500 N, past the strip: it fails
    write({ fasten: { torque: 0.3, washer: true } });
    r = check();
    t = r.of('fasten.torque');
    assert.equal(t[0].level, 'fail', t[0].text);
    assert.match(t[0].text, /strips the thread\. Tighten to 0\.11 N m at most/);
  } finally {
    done();
  }
});

test('fasten.load: two screws, one loaded, are reckoned at the torque both are tightened to, so the unloaded one is never named as taking the most', () => {
  const { ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    // An M3x10 with its washer engages 4.5 mm of PLA, stripping at about 276.7 N (35 MPa across the layers, over the
    // 0.369 of the standard's tooth its pilot leaves as printed, issue #710). On its own the unloaded screw 1 would be
    // tightened to 0.08 N m (133.3 N, held to half the strip, 138.4 N), the loaded screw 2 to 0.07 N m (116.7 N, half
    // the strip less its 9.8 N of pull): both are tightened to 0.07 N m, so screw 2, pulled the harder, has the lower
    // margin
    write({
      fasten: { washer: true, length: 10 },
      more: { gravity: [0, 0, 1], loads: [{ mass: 1, at: 'bracket.h2' }] },
    });
    let r = check();
    let load = r.of('fasten.load').find((x) => x.values?.margin != null);
    assert.match(load.text, /screw 2 \(bracket\.h2\) takes the most: an M3 screw with 9\.8 N of pull/);
    assert.ok(!/screw 1 \(bracket\.h1\) takes the most/.test(load.text), load.text);
    const [one, two] = load.values.screws;
    assert.ok(two.margin < one.margin, `screw 1 ${one.margin}, screw 2 ${two.margin}`);
    assert.equal(load.values.torque, 0.07);
    // a load so light both screws hold the same margin to the hundredth: they share it, and neither is named alone
    write({ more: { gravity: [0, 0, 1], loads: [{ mass: 0.001, at: 'bracket.h2' }] } });
    r = check();
    load = r.of('fasten.load').find((x) => x.values?.margin != null);
    assert.match(load.text, /screw 1 \(bracket\.h1\) and screw 2 \(bracket\.h2\) take the most alike/);
    assert.ok(!/takes the most/.test(load.text), load.text);
    assert.deepEqual(load.refs.alike, ['bracket.h1', 'bracket.h2']);
  } finally {
    done();
  }
});
