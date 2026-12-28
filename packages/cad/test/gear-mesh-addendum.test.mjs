// A gear pair in an assembly given shorter tips (issue #591): mesh.tipClearance tells a profile-shifted pair to be drawn
// with a smaller addendum, and the assembly's "mesh" takes that pair, so the advice can be followed and the finding
// clears. Before, "mesh" had no "addendum", and refused one. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gearModel, mesh } from '@rulecad/gears';
import { workspace, object, testDesign, write } from './helpers.mjs';
import { firstByCode, relClose } from '../../../test/assert.mjs';

const TEETH = 18,
  SHIFT = 0.6;
// a gear of 18 teeth shifted 0.6 of a module, its tips as high as said
const gear = (addendum) => ({
  variables: {
    module: { value: 1, unit: 'mm', rule: 'Tooth size' },
    teeth: { value: TEETH, rule: 'Teeth' },
    shift: { value: SHIFT, rule: 'Profile shift, in modules' },
    addendum: { value: addendum, rule: 'Tooth height past the pitch circle, in modules' },
    width: { value: 6, unit: 'mm', rule: 'Face width' },
    bore: { value: 3, unit: 'mm', rule: 'Shaft' },
  },
  anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
});
// where the shifted pair's axes belong
const CENTRE = mesh(
  gearModel({ module: 1, teeth: TEETH, shift: SHIFT }),
  gearModel({ module: 1, teeth: TEETH, shift: SHIFT }),
).centre;
const revolute = (id, y, more = {}) => ({
  id,
  type: 'revolute',
  parent: { item: 'plate', at: [0, y, 'plate.t'], axis: [0, 0, 1] },
  child: `${id}.axis`,
  min: -90,
  max: 90,
  ...more,
});
const pair = (more = {}) => ({
  title: 'Shifted pair',
  kind: 'fit',
  items: ['plate', 'pinion', 'wheel'].map((id) => ({ id, object: id })),
  joints: [
    revolute('pinion', 0),
    revolute('wheel', CENTRE, {
      mesh: {
        with: 'pinion',
        module: 'pinion.module',
        teeth: ['pinion.teeth', 'wheel.teeth'],
        shift: ['pinion.shift', 'wheel.shift'],
        ...more,
      },
    }),
  ],
});

test('a shifted pair warned of its tips is cleared by the addendum the finding advises, given in its mesh', () => {
  const { ws, cad, done } = workspace();
  try {
    const PAIR = 'projects/demo/assemblies/pair.json',
      GEAR = testDesign('gear-spur-shifted'),
      cut = (a, b) => {
        object(ws, 'demo/pinion', gear(a), GEAR);
        object(ws, 'demo/wheel', gear(b), GEAR);
      };
    object(ws, 'demo/plate', { variables: { t: { value: 2, unit: 'mm', rule: 'Plate' } } }, testDesign('plate-40x30'));
    cut(1, 1);
    write(ws, PAIR, pair());
    const tip = firstByCode(cad.findings('check', 'demo/pair', '--json'), 'mesh.tipClearance');
    assert.equal(tip.level, 'warn', tip.text);
    assert.match(tip.text, /addendum: 0\.\d+ on the first/);
    const advised = tip.values.addendum;
    assert.ok(
      advised.every((x) => x > 0.5 && x < 1),
      'a shorter tip on each',
    );

    // both gears drawn with it, and the mesh told so from the parts' own figures
    cut(...advised);
    write(ws, PAIR, pair({ addendum: ['pinion.addendum', 'wheel.addendum'] }));
    const found = cad.findings('check', 'demo/pair', '--json'),
      cleared = firstByCode(found, 'mesh.tipClearance');
    assert.equal(cleared.level, 'pass', cleared.text);
    relClose(cleared.values.clearance, 0.25, 0.01, 'the quarter module a pair is drawn with');
    // the teeth are looked for on the shorter tip circle, so the faces are found in the drawn parts
    assert.equal(firstByCode(found, 'mesh.face').level, 'pass');

    // what is not a pair of addenda a gear takes is refused, naming the joint
    write(ws, PAIR, pair({ addendum: [0.2, 1] }));
    cad.refused(/joint wheel: mesh: .*addendum is a number from 0\.5 to 1\.5/, 'check', 'demo/pair');
    write(ws, PAIR, pair({ addendum: [0.9, 0.9], shift: undefined, bevel: true }));
    cad.refused(/joint wheel: mesh: addendum is for spur gears/, 'check', 'demo/pair');
  } finally {
    done();
  }
});

test("a rack's and a ring's addendum reaches their models: each mesh's contact is of the teeth as given", async () => {
  const { ws, cad, done } = workspace();
  try {
    const GEAR = testDesign('gear-spur-shifted');
    object(ws, 'demo/plate', { variables: { t: { value: 2, unit: 'mm', rule: 'Plate' } } }, testDesign('plate-40x30'));
    object(ws, 'demo/pinion', gear(1), GEAR);
    object(ws, 'demo/wheel', gear(1), GEAR);
    const contactAt = (joint) => {
      const a = pair();
      a.joints[1] = joint;
      write(ws, 'projects/demo/assemblies/pair.json', a);
      const [status, out] = ((r) => [r.status, r.stdout])(cad.run('check', 'demo/pair', '--json'));
      assert.ok(status === 0 || status === 1, out);
      return firstByCode(JSON.parse(out).findings, 'mesh.contact').values.contact;
    };
    const rack = (addendum) => ({
      ...revolute('wheel', 0),
      type: 'prismatic',
      parent: { item: 'plate', at: [0, -9, 'plate.t'], axis: [1, 0, 0], ref: [0, 1, 0] },
      child: { item: 'wheel', at: [0, 0, 0], axis: [1, 0, 0], ref: [0, 1, 0] },
      min: -5,
      max: 5,
      mesh: { with: 'pinion', module: 1, teeth: [18, 20], ...(addendum ? { addendum } : {}) },
    });
    const ring = (addendum) =>
      revolute('wheel', 11, {
        mesh: { with: 'pinion', module: 1, teeth: [18, 40], ring: true, ...(addendum ? { addendum } : {}) },
      });
    for (const kind of [rack, ring])
      assert.ok(contactAt(kind([0.8, 0.8])) < contactAt(kind()) - 0.05, 'shorter tips share fewer teeth at a time');
  } finally {
    done();
  }
});
