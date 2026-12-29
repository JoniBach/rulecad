// A generated frame on castors builds and checks (#377). "feet": { "kind": "castor", "holes", "thread" } gives each
// castor plate its castor's hole spacing and bolts; the plate is screwed into its upright's tapped end as any printed
// foot, and its four bolts, their nuts and washers go on the list with a seat finding and a tightening torque. Before,
// "feet": "castor" stopped every build: the plate needs holes and thread, and the generator had nowhere to take them.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write } from './helpers.mjs';

const frame = (feet) => ({
  title: 'Cart',
  kind: 'fit',
  frame: { kind: 'box', inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind', feet },
  // (2 kg on each top beam front and back, so it stands under frame.tip's 20 N push: empty it tips at about 9 N)
  loads: [
    { mass: 2, at: 'x3.top@50%' },
    { mass: 2, at: 'x4.top@50%' },
  ],
});

test('a generated box on castor plates for a 100 x 40 mm M6 castor builds and checks, lists 4 M6 bolts a castor with a seat and a torque each', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    write(ws, 'projects/frame/assemblies/cart.json', frame({ kind: 'castor', holes: [100, 40], thread: 'M6' }));
    const findings = cad.findings('check', 'frame/cart', '--json');
    assert.deepEqual(
      findings.filter((x) => x.level === 'fail').map((x) => x.text),
      [],
    );
    // each castor plate: its four bolts seated on washers on the plastic, a torque to tighten them to
    const seats = findings.filter((x) => x.code === 'fitting.seat');
    assert.deepEqual(seats.map((x) => x.refs.item).sort(), ['foot-z1', 'foot-z2', 'foot-z3', 'foot-z4']);
    for (const s of seats) {
      assert.equal(s.level, 'pass', s.text);
      assert.deepEqual([s.values.count, s.values.length, s.values.washer, s.values.torque], [4, 25, true, 1.44]); // half the washer's seat at PLA's 31 MPa
      assert.match(s.text, /four M6x25 cap bolts hold the castor/);
    }
    // its plate's margin is the long lever's: 40 mm over its 54 mm depth, 11.4 mm thick (sized for 250 N: 4.27 MPa, 8.19
    // times under PLA's), judged at the frame's reaction at its end, half of it on each pair of bolts (#378)
    const margin = findings.find((x) => x.code === 'fitting.margin' && x.refs?.item === 'foot-z1'),
      F = margin.values.load,
      want = 35 / ((6 * (F / 2) * 40) / (54 * 11.4 * 11.4));
    assert.ok(F > 0 && F < 250, `the cart's own reaction, well under the default: ${margin.text}`);
    assert.ok(Math.abs(margin.values.margin - want) < 0.05 * want, margin.text);
    // (with frame.rack's 20 N push at the top, the far side's share of its turning on each plate: #641)
    assert.equal(margin.refs.support, 'z1.a');
    assert.match(margin.text, /\(the frame's largest reaction at z1\.a/);
    if (margin.refs.push)
      assert.match(margin.text, /with frame\.rack's push at the top, 20 N along [xy], from frame\.push/);
    // each plate is screwed into its upright's tapped end, and its screw is seated and given a torque by the fasten check
    const fastenSeat = findings.filter((x) => x.code === 'fasten.seat' && /foot-z\d screwed into/.test(x.text));
    assert.equal(fastenSeat.length, 4);
    for (const x of fastenSeat) assert.equal(x.level, 'pass', x.text);
    // on the list: 16 M6x25 caps, 16 nuts and 16 washers for the four castors, beside the four M5 screws into the ends
    const list = cad('list', 'frame/cart');
    assert.match(
      list,
      /16 × {2}M6x25 cap .*foot-z1-castor bolted to foot-z1/, // (each castor's fasten, #648: castor-bolts.test.mjs)
    );
    assert.match(list, /16 × {2}M6 hex nut /);
    assert.match(list, /16 × {2}M6 washer /);
    assert.match(list, /4 × {2}M5x16 cap .*foot-z1 screwed into z1's end a/);
    // "castor" alone is refused by name, with both keys it needs
    write(ws, 'projects/frame/assemblies/bare.json', frame('castor'));
    cad.refused(
      /feet "castor" needs its castor's own figures, from its maker's drawing: give feet \{ kind: 'castor', holes: \[x, y\], thread: 'M6' \}/,
      'check',
      'frame/bare',
    );
  } finally {
    done();
  }
});

test("an expanded frame on castors still matches the assembly schema, its castor plates' top included", async () => {
  const { validate, schema } = await import('../lib/schema.mjs');
  const { expandFrame } = await import('../lib/framegen.mjs');
  const a = frame({ kind: 'castor', holes: [100, 40], thread: 'M6', top: 4 });
  assert.deepEqual(validate(a, schema('assembly')), []);
  const x = expandFrame(a, (s) => +s).a;
  assert.deepEqual(x.items.find((i) => i.id === 'foot-z1').fitting, {
    kind: 'castor-plate',
    profile: '2020-misumi-hfs5',
    holes: [100, 40],
    thread: 'M6',
    top: 4,
  });
  assert.deepEqual(validate(x, schema('assembly')), []);
});
