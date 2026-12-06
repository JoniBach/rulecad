// Seeded defects for assemblies (issue #389): each case builds an assembly wrong in one way and expects the check's
// fail, beside its good twin, the same assembly made right, which must pass (as test/defects/README.md asks of every
// seeded defect). The joints the November review found no test of in an assembly, a cylindrical, a ball and a path
// joint, are each taken past their range; a loop is left apart; and the keys the README documents are held to the
// schema, which still refuses them (marked todo until issue #523 lands).
//
// The other assembly faults the review listed have their cases in the files of the issues that fixed them:
//   parts apart under a fasten (fasten.stack)           fasten-gaps.test.mjs (#359)
//   an arm's own weight (motor.torque, motor.holds)     motor-loads.test.mjs, motor-accel-train.test.mjs (#366)
//   a slide's motor.accel against the hand figure       motor-loads.test.mjs (#366)
//   a box or polygon support in a flat analysis         flat-analysis-regions.test.mjs (#360)
//   an edited part keeping its count of triangles       fe-cache.test.mjs (#417)
//   a press fit too deep                                fit-ranges.test.mjs (#383)
//   stress against a closed form (beam theory)          analysis-surface-stress.test.mjs (#369)
// scripts/check-codes.mjs lists every finding code cad gives that still has no such case. The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write, BOX } from './helpers.mjs';
import { schemaFindings } from '../lib/schema.mjs';

const TODO_523 =
  '#523 Hardening 9.1: the schema validator honours every keyword, and malformed assemblies are refused by name';

// A 10 mm block with an anchor on its top and one on its bottom, and an assembly of two of them, base and top, the top
// carried by `joint` (and `more` added to the assembly: poses, loops)
function pair(ws, joint, more = {}) {
  const v = (rule) => ({ value: 10, unit: 'mm', rule });
  object(
    ws,
    'demo/block',
    {
      variables: { w: v('Width'), d: v('Depth'), h: v('Height') },
      anchors: { top: { at: [0, 0, 'h'], axis: [0, 0, 1] }, bottom: { at: [0, 0, 0], axis: [0, 0, 1] } },
    },
    BOX,
  );
  write(ws, 'projects/demo/assemblies/pair.json', {
    title: 'Pair',
    kind: 'fit',
    items: [
      { id: 'base', object: 'block' },
      { id: 'top', object: 'block' },
    ],
    joints: [{ id: 'j', parent: 'base.top', child: 'top.bottom', ...joint }],
    ...more,
  });
}

// The findings of `cad check demo/pair --json` (its exit status held to them by the helper) with a code
const check = (cad, code) => cad.findings('check', 'demo/pair', '--json').filter((x) => x.code === code);

// Each joint kind with a pose past its range (the defect) and a pose within it (the twin), and what the fail says
const JOINTS = [
  {
    kind: 'cylindrical',
    joint: { type: 'cylindrical', min: [-90, 0], max: [90, 20], value: [0, 5] },
    out: [0, 30],
    in: [45, 15],
    says: /past: joints out of range: j 30 \(0 to 20\)/,
  },
  {
    kind: 'ball',
    // (its anchor 25 mm over the base's middle, so a tipped top swings clear of it)
    joint: {
      type: 'ball',
      parent: { item: 'base', at: [0, 0, 25], axis: [0, 0, 1] },
      min: [-90, -90, -180],
      max: [90, 90, 180],
      value: [0, 0, 0],
      cone: 30,
    },
    out: [45, 0, 0],
    in: [20, 0, 0],
    says: /past: joints out of range: j tips 45° \(cone 30°\)/,
  },
  {
    kind: 'path',
    // (a rail 20 mm up, then 20 mm up and 20 mm across: 48.28 mm long)
    joint: {
      type: 'path',
      parent: { item: 'base', at: [0, 0, 25], axis: [1, 0, 0] },
      path: [
        [0, 0, 0],
        [0, 0, 20],
        [0, 20, 40],
      ],
      value: 0,
    },
    out: 60,
    in: 40,
    says: /past: joints out of range: j 60 \(0 to 48\.284\)/,
  },
];

for (const c of JOINTS)
  test(`joint.range: a ${c.kind} joint taken past its range in a pose fails, naming the joint and its range; within it, it passes`, () => {
    const { ws, cad, done } = workspace();
    try {
      pair(ws, c.joint, { poses: { within: { j: c.in }, past: { j: c.out } } });
      const range = check(cad, 'joint.range');
      assert.deepEqual(
        range.map((x) => x.level),
        ['fail'],
      );
      assert.match(range[0].text, c.says);
      // the good twin: the same assembly with every pose within the joint's range
      pair(ws, c.joint, { poses: { within: { j: c.in } } });
      assert.deepEqual(check(cad, 'joint.range'), [], 'no joint out of range');
    } finally {
      done();
    }
  });

// A top that slides up a post from the base, and a loop that says its bottom lies on the base's top: 0.5 mm up, the
// loop is apart
const slide = { type: 'prismatic', min: 0, max: 10, value: 0.5 };
const lies = { a: 'base.top', b: 'top.bottom', label: 'Top on base' };

test('loop: a loop whose two anchors stand 0.5 mm apart fails, naming the gap; closed, it passes', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, slide, { loops: [lies] });
    const loop = cad.findings('check', 'demo/pair', '--json').filter((x) => x.code === 'loop');
    assert.deepEqual(
      loop.map((x) => [x.level, x.text]),
      [['fail', 'Top on base: apart (0.5 mm, axes 0° apart)']],
    );
    pair(ws, { ...slide, value: 0 }, { loops: [lies] });
    assert.deepEqual(
      check(cad, 'loop').map((x) => [x.level, x.text]),
      [['pass', 'Top on base: closed (0 mm, axes 0° apart)']],
    );
  } finally {
    done();
  }
});

// The README documents a loop's "tolerance" (how far apart its anchors may be) and the code reads it, but the schema
// refuses it, so the documented assembly fails cad check. The twin is the same loop 0.5 mm apart with no tolerance,
// which must still fail (above).
test('documented keys: a loop given the tolerance the README documents checks clean', { todo: TODO_523 }, () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, slide, { loops: [{ ...lies, tolerance: 1 }] });
    const all = cad.findings('check', 'demo/pair', '--json');
    assert.deepEqual(
      all.filter((x) => x.level === 'fail').map((x) => x.text),
      [],
    );
    assert.equal(all.find((x) => x.code === 'loop').level, 'pass');
  } finally {
    done();
  }
});

// The README documents a motor's "deflection" (the shaft's allowed movement, mm) and a set screw written with "into"
// alone (fasten.mjs's own message asks for it so): the schema refuses both. A misspelt key must still be refused.
test(
  "documented keys: a motor's deflection and a set screw with into alone match the assembly schema",
  { todo: TODO_523 },
  () => {
    const assembly = (item, fasten = []) => ({ title: 'M', kind: 'fit', items: [item], fasten });
    const motor = { id: 'm', motor: { model: 'nema17', drives: 'j', deflection: 0.2 } };
    assert.deepEqual(schemaFindings(assembly(motor), 'assembly', 'm.json'), []);
    const grub = { screw: 'M3x4 set', into: 'hub' };
    assert.deepEqual(schemaFindings(assembly({ id: 'hub', object: 'hub' }, [grub]), 'assembly', 'm.json'), []);
  },
);

test('documented keys: a misspelt key in a motor is refused by the assembly schema', () => {
  const found = schemaFindings(
    { title: 'M', kind: 'fit', items: [{ id: 'm', motor: { model: 'nema17', drives: 'j', deflect: 0.2 } }] },
    'assembly',
    'm.json',
  );
  assert.deepEqual(
    found.map((x) => [x.level, x.code, x.refs.path]),
    [['fail', 'schema', 'items[0].motor.deflect']],
  );
});
