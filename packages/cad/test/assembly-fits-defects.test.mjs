// Seeded defects for an assembly's own checks (issue #390), beside assembly-defects.test.mjs: a part placed with
// nothing holding it, a part fastened to one a joint moves but left where it stands, an engage fit with no joint to
// measure along, a fit naming a part that is not there, a range with its min above its max, a version pinned for an
// object nothing uses or one that does not meet it, a plate with a reference on it, and a pin turning in a bore too
// tight for it. Each case expects its code at fail or warn, and its twin, the same assembly made right, passes.
// scripts/check-codes.mjs lists every finding code cad gives that still has no such case. The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write, BOX } from './helpers.mjs';

const v = (rule, value = 10) => ({ value, unit: 'mm', rule });
// A 10 mm block with an anchor on its top and one on its bottom
const block = (ws) =>
  object(
    ws,
    'demo/block',
    {
      variables: { w: v('Width'), d: v('Depth'), h: v('Height') },
      anchors: { top: { at: [0, 0, 'h'], axis: [0, 0, 1] }, bottom: { at: [0, 0, 0], axis: [0, 0, 1] } },
    },
    BOX,
  );
const assembly = (ws, name, a) =>
  write(ws, `projects/demo/assemblies/${name}.json`, { title: name, kind: 'fit', ...a });
// The findings of cad check with a code (the run's exit status held to them by the helper)
const check = (cad, name, code) => cad.findings('check', `demo/${name}`, '--json').filter((x) => x.code === code);
const levels = (xs) => xs.map((x) => x.level);

test('in a mechanism, a part placed with nothing holding it warns; one fastened to a moving part but left where it stands warns; carried by it, it is held', () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws);
    // an arm turning on the base, and a tag on the arm: placed by a point (and fastened or not), or by the arm's anchor
    const arm = (name, tag, fits = []) =>
      assembly(ws, name, {
        items: [
          { id: 'base', object: 'block' },
          { id: 'arm', object: 'block' },
          { id: 'tag', object: 'block', ...tag },
        ],
        joints: [
          { id: 'hinge', type: 'revolute', parent: 'base.top', child: 'arm.bottom', min: -90, max: 90, value: 0 },
        ],
        fits,
      });
    const fastened = [{ a: 'tag', b: 'arm', fastens: true, min: 0, note: 'The tag on the arm' }];
    arm('loose', { at: [0, 0, 20] });
    arm('behind', { at: [0, 0, 20] }, fastened);
    arm('carried', { at: 'arm.top' }, fastened);
    const loose = check(cad, 'loose', 'assembly.loose');
    assert.deepEqual(levels(loose), ['warn'], JSON.stringify(loose));
    assert.deepEqual(loose[0].refs.items, ['tag']);
    const behind = check(cad, 'behind', 'assembly.fastened');
    assert.deepEqual(levels(behind), ['warn'], JSON.stringify(behind));
    assert.deepEqual(behind[0].refs, { items: ['tag', 'arm'], joint: 'hinge' });
    const carried = cad.findings('check', 'demo/carried', '--json');
    assert.deepEqual(
      carried.filter((x) => /^assembly\.(loose|fastened)$/.test(x.code)),
      [],
      JSON.stringify(carried),
    );
    assert.deepEqual(levels(carried.filter((x) => x.code === 'assembly.held')), ['pass']);
  } finally {
    done();
  }
});

test('an engage fit with no joint, a fit naming a part that is not there, and a range upside down each fail; made right they pass', () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws);
    const items = [
      { id: 'base', object: 'block' },
      { id: 'top', object: 'block', at: [0, 0, 10] },
    ];
    // engage measures along the joint that holds one part on the other: with none, there is nothing to measure along
    assembly(ws, 'engage', { items, fits: [{ a: 'top', b: 'base', engage: 0, fastens: true }] });
    assembly(ws, 'engaged', {
      items: [
        { id: 'base', object: 'block' },
        { id: 'top', object: 'block' },
      ],
      joints: [{ id: 'j', type: 'fixed', parent: 'base.top', child: 'top.bottom' }],
      fits: [{ a: 'top', b: 'base', engage: 0 }],
    });
    const engage = check(cad, 'engage', 'fit.engage');
    assert.deepEqual(levels(engage), ['fail'], JSON.stringify(engage));
    assert.match(engage[0].text, /no joint between top and base/);
    assert.deepEqual(levels(check(cad, 'engaged', 'fit.engage')), ['pass']);

    // a part the object does not have
    assembly(ws, 'missing', { items, fits: [{ a: 'top.lid', b: 'base', fastens: true, min: 0 }] });
    assembly(ws, 'present', { items, fits: [{ a: 'top.body', b: 'base', fastens: true, min: 0 }] });
    const missing = check(cad, 'missing', 'fit.missing');
    assert.deepEqual(levels(missing), ['fail'], JSON.stringify(missing));
    assert.equal(missing[0].refs.missing, 'top.lid');
    assert.deepEqual(levels(check(cad, 'present', 'fit.missing')), []);

    // a min above its max: no gap is in range
    assembly(ws, 'upside', { items, fits: [{ a: 'top', b: 'base', fastens: true, min: 1, max: 0 }] });
    assembly(ws, 'upright', { items, fits: [{ a: 'top', b: 'base', fastens: true, min: 0, max: 1 }] });
    const range = check(cad, 'upside', 'fit.range');
    assert.deepEqual(levels(range), ['fail'], JSON.stringify(range));
    assert.deepEqual(levels(check(cad, 'upright', 'fit.range')), []);
  } finally {
    done();
  }
});

test('a version pinned for an object nothing uses, or one the object does not meet, fails; a plate with a reference on it fails', () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws);
    const items = [{ id: 'base', object: 'block' }];
    assembly(ws, 'unused', { items, requires: { lid: '^1.0.0' } });
    assembly(ws, 'old', { items, requires: { block: '^1.0.0' } });
    assembly(ws, 'pinned', { items, requires: { block: '^0.1.0' } });
    const unused = check(cad, 'unused', 'requires.unused');
    assert.deepEqual(levels(unused), ['fail'], JSON.stringify(unused));
    assert.deepEqual(unused[0].refs, { object: 'lid', range: '^1.0.0' });
    const old = check(cad, 'old', 'requires.version');
    assert.deepEqual(levels(old), ['fail'], JSON.stringify(old));
    assert.deepEqual(old[0].refs.items, ['base']);
    assert.deepEqual(levels(check(cad, 'pinned', 'requires.version')), ['pass']);

    // a plate prints what is on it: a reference (a bought thing drawn to fit against) is not printed
    object(ws, 'demo/thing', { role: 'reference', variables: { w: v('Width'), d: v('Depth'), h: v('Height') } }, BOX);
    const plate = (more) =>
      assembly(ws, 'plate', {
        kind: 'plate',
        items: [{ id: 'a', object: 'block' }, ...more],
      });
    plate([{ id: 'ref', object: 'thing', at: [30, 0, 0] }]);
    const refs = check(cad, 'plate', 'plate.reference');
    assert.deepEqual(levels(refs), ['fail'], JSON.stringify(refs));
    assert.deepEqual(refs[0].refs.items, ['ref']);
    plate([{ id: 'b', object: 'block', at: [30, 0, 0] }]);
    assert.deepEqual(levels(check(cad, 'plate', 'plate.reference')), []);
  } finally {
    done();
  }
});

test('a part turning on a printed pin in a bore with no running gap fails, a tight one warns, and one with the fit passes', () => {
  const { ws, cad, done } = workspace();
  try {
    // a block with a 2.8 mm pin standing on it, and a ring of a given bore that turns on the pin
    object(
      ws,
      'demo/post',
      {
        variables: { pin: v('The pin', 2.8) },
        anchors: { top: { at: [0, 0, 4], axis: [0, 0, 1] } },
      },
      `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
const { union } = jscad.booleans
export function main (v) { return union(cuboid({ size: [16, 16, 4], center: [0, 0, 2] }), cylinder({ radius: v.pin / 2, height: 8, center: [0, 0, 8], segments: 64 })) }
`,
    );
    object(
      ws,
      'demo/ring',
      {
        variables: { bore: { ...v('The bore', 3), tweak: { min: 2, max: 5 } } },
        anchors: { bottom: { at: [0, 0, 0], axis: [0, 0, 1] } },
      },
      `import jscad from '@jscad/modeling'
const { cylinder } = jscad.primitives
const { subtract } = jscad.booleans
export function main (v) { return subtract(cylinder({ radius: 6, height: 5, center: [0, 0, 3.5], segments: 64 }), cylinder({ radius: v.bore / 2, height: 9, center: [0, 0, 3.5], segments: 64 })) }
`,
    );
    const turning = (bore) =>
      assembly(ws, 'turning', {
        items: [
          { id: 'post', object: 'post' },
          { id: 'ring', object: 'ring', set: { bore } },
        ],
        joints: [
          { id: 'spin', type: 'revolute', parent: 'post.top', child: 'ring.bottom', min: -180, max: 180, value: 0 },
        ],
      });
    const running = () => check(cad, 'turning', 'joint.running');
    turning(2.85); // 0.025 mm a side as drawn: none once the bore prints small
    assert.deepEqual(levels(running()), ['fail'], JSON.stringify(running()));
    turning(3); // 0.1 mm a side, 0.05 printed: under the printer's fit
    assert.deepEqual(levels(running()), ['warn'], JSON.stringify(running()));
    turning(3.4); // 0.3 mm a side, 0.25 printed
    assert.deepEqual(levels(running()), ['pass'], JSON.stringify(running()));
  } finally {
    done();
  }
});
