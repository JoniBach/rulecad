// The fab checks of plated holes: the copper ring round every plated hole (slotted ones, and those in a rectangular
// or oval pad, off its centre or not) and the least drill. The ring check used to look only at round holes in round
// pads, so a slot or a hole in a rectangular pad never had its ring measured, however thin; and a hole with no size
// made the drill check's smallest NaN, which is never under the fab's least, so it passed ("smallest NaN mm").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, checks } from '@rulecad/pcb';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
// a 20 mm board, one part at its centre with the one through-hole pad given
const board = (pad) =>
  render({
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [{ name: 'J1', x: 0, y: 0, layer: 'top', courtyard: null, pads: [{ pin: '1', x: 0, y: 0, ...pad }] }],
    nets: {},
  });
const said = (f) => f.map((x) => `${x.level}: ${x.text}`).join(' | ');
const ringFail = (f) =>
  f.find((x) => x.level === 'fail' && /plated holes with a .* mm ring, under JLCPCB's least/.test(x.text));
const ringPass = (f) => f.find((x) => x.level === 'pass' && /vias \(rings .* and \d+ plated holes/.test(x.text));

// a pill-shaped plated hole in a pill-shaped pad (as tscircuit and KiCad give one): its sizes by width and height
const pill = async (outer, hole) => {
  const json = await board({ hole: 0.6, outer: 1.2 });
  const e = json.find((x) => x.type === 'pcb_plated_hole');
  delete e.outer_diameter;
  delete e.hole_diameter;
  Object.assign(e, {
    shape: 'pill',
    outer_width: outer[0],
    outer_height: outer[1],
    hole_width: hole[0],
    hole_height: hole[1],
  });
  return json;
};

const cases = [
  // [what, a thin one, a good one, the good one's ring]
  ['a slotted hole in a pill pad', () => pill([3, 1], [2.6, 0.8]), () => pill([3, 1.6], [2.4, 1]), '0.3'],
  [
    'a round hole off-centre in a square pad (thin on one side only)',
    () => board({ hole: 1, rect: { w: 2, h: 2, corner: 0, offset: [0.4, 0] } }),
    () => board({ hole: 1, rect: { w: 2.4, h: 2.4, corner: 0, offset: [0.2, 0] } }),
    '0.5',
  ],
  [
    'a slotted hole in an oval pad',
    () => board({ hole: 0.6, rect: { w: 4.6, h: 0.8, slot: [4, 0.6] } }),
    () => board({ hole: 0.6, rect: { w: 4.6, h: 1.2, slot: [4, 0.6] } }),
    '0.3',
  ],
  [
    'a slotted hole off-centre in a rectangular pad, turned upright',
    () => board({ hole: 0.6, rect: { w: 1.2, h: 4.6, corner: 0, slot: [0.6, 4], offset: [0, 0.2] } }),
    () => board({ hole: 0.6, rect: { w: 1.2, h: 5, corner: 0, slot: [0.6, 4], offset: [0, 0.2] } }),
    '0.3',
  ],
];
for (const [what, thin, good, ring] of cases) {
  test(`${what}: a 0.1 mm ring fails the ring check, a good one passes and is counted`, async () => {
    const bad = await checks(await thin(), { jlcpcb });
    assert.ok(ringFail(bad), `a ring failure (the check said: ${said(bad)})`);
    assert.match(ringFail(bad).text, /^1 plated holes with a 0\.1 mm ring/);
    const ok = await checks(await good(), { jlcpcb });
    assert.ok(!ringFail(ok), `no ring failure (the check said: ${said(ok)})`);
    const pass = ringPass(ok);
    assert.ok(pass, `a ring pass (the check said: ${said(ok)})`);
    assert.match(pass.text, new RegExp(`and 1 plated holes \\(${ring.replace('.', '\\.')} mm or more\\)`));
  });
}

test('a round hole in a round pad is measured as before', async () => {
  const f = await checks(await board({ hole: 0.6, outer: 1.2 }), { jlcpcb });
  assert.match(ringPass(f)?.text ?? said(f), /and 1 plated holes \(0\.3 mm or more\)/);
});

for (const [what, unsize] of [
  [
    'a plated hole',
    (json) => {
      const e = json.find((x) => x.type === 'pcb_plated_hole');
      delete e.hole_diameter;
    },
  ],
  [
    'an unplated hole',
    (json) => {
      const e = json.find((x) => x.type === 'pcb_plated_hole');
      json.push({ type: 'pcb_hole', pcb_hole_id: 'pcb_hole_x', hole_shape: 'circle', x: 5, y: 5 });
      return e;
    },
  ],
  [
    'a via',
    (json) => {
      json.push({
        type: 'pcb_via',
        pcb_via_id: 'pcb_via_x',
        x: 5,
        y: 5,
        outer_diameter: 0.6,
        layers: ['top', 'bottom'],
      });
    },
  ],
]) {
  test(`${what} with no size fails the drill check by name, not passed as NaN`, async () => {
    const json = await board({ hole: 0.6, outer: 1.2 });
    unsize(json);
    const f = await checks(json, { jlcpcb });
    assert.ok(!f.some((x) => /NaN/.test(x.text)), `nothing says NaN (the check said: ${said(f)})`);
    assert.ok(!f.some((x) => x.level === 'pass' && /holes, smallest/.test(x.text)), 'no pass for the drill');
    const fail = f.find((x) => x.level === 'fail' && /no size/.test(x.text));
    assert.ok(fail, `a failure for the hole with no size (the check said: ${said(f)})`);
    assert.match(
      fail.text,
      what === 'a plated hole' ? /J1\.1's hole/ : what === 'a via' ? /a via at \(5, 5\)/ : /mounting hole 1/,
    );
  });
}

test("the drill check's pass line prints the smallest drill rounded", async () => {
  const f = await checks(await board({ hole: 0.1 + 0.2, outer: 0.9 }), { jlcpcb });
  const pass = f.find((x) => x.level === 'pass' && /holes, smallest/.test(x.text));
  assert.ok(pass, said(f));
  assert.match(pass.text, /^1 holes, smallest 0\.3 mm \(JLCPCB: 0\.15 mm\)$/);
});

test('a hole set off its pad far enough to break out of it is said to have no ring, by how far it breaks out', async () => {
  const f = await checks(await board({ hole: 1, rect: { w: 1.2, h: 1.2, corner: 0, offset: [0.6, 0] } }), { jlcpcb });
  const fail = f.find((x) => x.level === 'fail' && /plated holes with no ring/.test(x.text));
  assert.ok(fail, `a ring failure (the check said: ${said(f)})`);
  assert.match(
    fail.text,
    /^1 plated holes with no ring \(a hole breaks out of its pad by 0\.5 mm\), under JLCPCB's least/,
  );
});

test('an off-centre hole in a part turned a quarter is measured on its thin side, wherever the turn puts it', async () => {
  for (const rotation of [90, 180, 270]) {
    const json = await render({
      center: { x: 0, y: 0 },
      width: 20,
      height: 20,
      thickness: 1.6,
      track: 0.25,
      parts: [
        {
          name: 'J1',
          x: 0,
          y: 0,
          layer: 'top',
          rotation,
          courtyard: null,
          pads: [{ pin: '1', x: 1, y: 0.5, hole: 1, rect: { w: 2, h: 2, corner: 0, offset: [0.4, 0] } }],
        },
      ],
      nets: {},
    });
    const f = await checks(json, { jlcpcb });
    assert.match(ringFail(f)?.text ?? said(f), /^1 plated holes with a 0\.1 mm ring/, `turned ${rotation}°`);
  }
});

test("a pad turned on its part (a clone's pad at 45 or 30 degrees) is measured in its own turn", async () => {
  // (a turned pad is Circuit JSON's rotated_pill_hole_with_rect_pad: its rectangle and its hole turned together)
  for (const [what, pad, ring] of [
    ['an off-centre round hole at 45°', { hole: 1, rect: { w: 2, h: 2, corner: 0, offset: [0.4, 0], turn: 45 } }, 0.1],
    ['a slot at 30°', { hole: 0.6, rect: { w: 0.8, h: 4.6, corner: 0, slot: [0.6, 4], turn: 30 } }, 0.1],
  ]) {
    const json = await board(pad);
    assert.equal(json.find((x) => x.type === 'pcb_plated_hole').shape, 'rotated_pill_hole_with_rect_pad', what);
    const f = await checks(json, { jlcpcb });
    assert.match(ringFail(f)?.text ?? said(f), new RegExp(`^1 plated holes with a ${ring} mm ring`), what);
  }
  const ok = await checks(await board({ hole: 0.6, rect: { w: 1.2, h: 4.6, corner: 0, slot: [0.6, 4], turn: 30 } }), {
    jlcpcb,
  });
  assert.match(ringPass(ok)?.text ?? said(ok), /and 1 plated holes \(0\.3 mm or more\)/);
});
