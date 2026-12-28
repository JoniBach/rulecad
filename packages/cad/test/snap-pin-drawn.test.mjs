// A snap pin a design draws itself (issue #752). A snap pin named as a fastener ('snap pin 4x6') is held by
// @rulecad/fixings' pinModel to the strain the kit's printed pins have taken (fixings.snap_pin_brief, 3.12% in PLA): a
// 3 mm pin with the default 0.4 mm barb bends 5.19% and fails. Drawn by hand with v.flexures.snapPin or
// v.fixings.snapPin, the same pin got its solid and nothing else, and passed cad check without a word. Now each pin a
// design draws is recorded with its build (as v.fixings records holes), handed back by the sandbox's runner in its
// reply, kept with the build, and checked by cad check against the project's plastic, with the code a named pin's
// strain has (pin.strain).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, object } from './helpers.mjs';

const LIB = (f) => pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href;

// An object that draws a snap pin (or two, side by side) through v.flexures or v.fixings
const pinObject = (ws, ref, { d, l, via = 'flexures', two = false }) =>
  object(
    ws,
    ref,
    {
      variables: {
        d: { value: d, unit: 'mm', rule: "The peg's diameter" },
        l: { value: l, unit: 'mm', rule: "The shaft's length" },
      },
    },
    `import jscad from '@jscad/modeling'
const { translate } = jscad.transforms
export function main (v) {
  const pin = () => v.${via}.snapPin({ diameter: v.d, length: v.l })
  return ${two ? '[pin(), translate([v.d * 3, 0, 0], pin())]' : 'pin()'}
}
`,
  );

const strainOf = (cad, ref) => cad.findings('check', ref, '--json').filter((x) => x.code === 'pin.strain');

for (const [how, env] of [
  ['in the sandbox', {}],
  ['run here', { CAD_TRUST: '1' }],
])
  test(`a snap pin 3x4 a design draws fails its strain in cad check, naming the barb and slot that pass; a 4x6 passes (${how})`, () => {
    const { ws, cad: plain, done } = workspace();
    const cad = plain.with({ env });
    try {
      pinObject(ws, 'demo/thin', { d: 3, l: 4 });
      pinObject(ws, 'demo/thin-fixings', { d: 3, l: 4, via: 'fixings' });
      pinObject(ws, 'demo/stout', { d: 4, l: 6, two: true });
      for (const ref of ['demo/thin', 'demo/thin-fixings']) {
        for (const run of ['built', 'kept']) {
          const found = strainOf(cad, ref);
          assert.equal(found.length, 1, `${ref} (${run}): one pin.strain finding\n${JSON.stringify(found)}`);
          const [f] = found;
          assert.equal(f.level, 'fail', `${ref} (${run}): ${f.text}`);
          assert.match(f.text, /snap pin 3x4/);
          assert.match(f.text, /5\.19%/, 'the strain a named snap pin 3x4 bends');
          assert.match(
            f.text,
            /A barb of 0\.\d+ mm at most passes on this slot \(lip: 0\.\d+\)/,
            'the barb that would pass',
          );
          assert.match(f.text, /slot: \d/, 'the slot that would pass');
          assert.equal(f.values.permissible, 0.0312);
        }
      }
      const [stout] = strainOf(cad, 'demo/stout');
      assert.ok(stout, 'a pin.strain finding for the 4x6 pins');
      assert.equal(stout.level, 'pass', stout.text);
      assert.match(stout.text, /snap pin 4x6/);
      assert.equal(stout.values.count, 2, 'the two pins alike, said once');
    } finally {
      done();
    }
  });

test("the sandbox's reply carries the pins drawn, and a reply whose pins are not figures is refused", async () => {
  const { checkReply } = await import(LIB('sandbox.mjs'));
  const pin = { diameter: 3, length: 4, lip: 0.4, slot: null, gap: 1, lead: 45, back: 45, head: null, count: 1 };
  assert.equal(checkReply({ parts: [], read: [], pins: [pin] }), null);
  for (const pins of [
    'none',
    [1],
    [{ ...pin, diameter: '3' }],
    [{ diameter: 3, length: 4, count: 1 }],
    [{ ...pin, count: 0 }],
    [{ ...pin, count: 1.5 }],
    [{ ...pin, lip: Infinity }],
    [{ ...pin, note: 'x' }],
  ])
    assert.equal(typeof checkReply({ parts: [], read: [], pins }), 'string', JSON.stringify(pins));
});

test('the pin recorded is the pin drawn, read once; a figure given as null is not taken for the default; pins alike but for their back are told apart', async () => {
  const { designFixings } = await import(LIB('fixings.mjs'));
  const { drawnPins } = await import(LIB('drawn-pins.mjs'));
  const { fixingsFor } = await import('@rulecad/fixings');
  let drawn = null;
  const df = designFixings({}, { snapPin: (p) => (drawn = p.lip) });
  // a figure that reads differently each time it is read: the copy snapPin draws is the one recorded
  let reads = 0;
  df.flexures.snapPin({
    diameter: 3,
    length: 4,
    get lip() {
      return ++reads === 1 ? 0.2 : 0.8;
    },
  });
  assert.equal(df.pins()[0].lip, drawn, 'the barb recorded is the barb drawn');
  // lip: null draws no 0.4 mm barb (snapPin's default is for a barb left out), so it is not checked as one
  const nulled = designFixings({}, { snapPin: () => null });
  nulled.flexures.snapPin({ diameter: 4, length: 6, lip: null });
  assert.equal(nulled.pins()[0].lip, null);
  const [f] = drawnPins(nulled.pins(), { F: fixingsFor({}) });
  assert.equal(f.level, 'fail');
  assert.match(f.text, /give each a number above 0 mm/);
  // two pins alike but for the barb's back: two findings, each saying which
  const two = designFixings({}, { snapPin: () => null });
  two.flexures.snapPin({ diameter: 4, length: 6 });
  two.flexures.snapPin({ diameter: 4, length: 6, back: 90 });
  const said = drawnPins(two.pins(), { F: fixingsFor({}) }).map((x) => x.text.split(':')[0]);
  assert.equal(said.length, 2);
  assert.notEqual(said[0], said[1]);
  assert.match(said[1], /back 90/);
});
