// cad's check of where two meshed gears' teeth sit along their axes: a gear anchored at the wrong height (the wrong
// face, a missing spacer) meshes with nothing, however good its centre distance. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, ROOT_MODULES } from './helpers.mjs';

test("a meshed pair's faces must overlap along their axes: lifted clear fails, a third off warns, one plane passes; the rack too", () => {
  const { ws, cad, done } = workspace();
  try {
    const gear = (teeth) => ({
      variables: {
        module: { value: 1, unit: 'mm', rule: 'Tooth size' },
        teeth: { value: teeth, rule: 'Teeth' },
        width: { value: 6, unit: 'mm', rule: 'Face width' },
        bore: { value: 3, unit: 'mm', rule: 'Shaft' },
      },
      anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
    });
    const GEAR =
      'export function main (v) { return v.gears.spur({ module: v.module, teeth: v.teeth, width: v.width, bore: v.bore }) }\n';
    object(ws, 'demo/pinion', gear(18), GEAR);
    object(ws, 'demo/wheel', gear(30), GEAR);
    object(
      ws,
      'demo/bar',
      {
        variables: {
          module: { value: 1, unit: 'mm', rule: 'Tooth size' },
          teeth: { value: 20, rule: 'Teeth' },
          width: { value: 6, unit: 'mm', rule: 'Face width' },
        },
        anchors: { slide: { at: [0, 0, 0], axis: [1, 0, 0] } },
      },
      'export function main (v) { return v.gears.rack({ module: v.module, teeth: v.teeth, width: v.width }) }\n',
    );
    object(
      ws,
      'demo/plate',
      { variables: { t: { value: 2, unit: 'mm', rule: 'Plate' } } },
      "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cuboid({ size: [40, 30, v.t], center: [0, -40, v.t / 2] }) }\n",
    );
    fs.mkdirSync(path.join(ws, 'projects/demo/assemblies'));
    // the pinion, the wheel and the rack each lifted this far above the plate (no engage fit anywhere); shift, the
    // wheel's profile shift as its mesh gives it (the wheel is drawn unshifted)
    const train = ({ pinion = 0, wheel = 0, rack = 0, shift = 0 } = {}) =>
      fs.writeFileSync(
        path.join(ws, 'projects/demo/assemblies/train.json'),
        JSON.stringify({
          title: 'Train',
          kind: 'fit',
          items: [
            { id: 'plate', object: 'plate' },
            { id: 'pinion', object: 'pinion' },
            { id: 'wheel', object: 'wheel' },
            { id: 'bar', object: 'bar' },
          ],
          joints: [
            {
              id: 'drive',
              type: 'revolute',
              parent: { item: 'plate', at: [0, 0, `plate.t + ${pinion}`], axis: [0, 0, 1] },
              child: 'pinion.axis',
              min: -90,
              max: 90,
            },
            {
              id: 'turn',
              type: 'revolute',
              parent: { item: 'plate', at: [0, 24, `plate.t + ${wheel}`], axis: [0, 0, 1] },
              child: 'wheel.axis',
              min: -360,
              max: 360,
              mesh: {
                with: 'drive',
                module: 'pinion.module',
                teeth: ['pinion.teeth', 'wheel.teeth'],
                ...(shift ? { shift: [0, shift] } : {}),
              },
            },
            {
              id: 'slide',
              type: 'prismatic',
              parent: { item: 'plate', at: [-31.4, -9, `plate.t + ${rack}`], axis: [1, 0, 0] },
              child: 'bar.slide',
              min: -40,
              max: 40,
              mesh: { with: 'drive', module: 'pinion.module', teeth: ['pinion.teeth', 'bar.teeth'] },
            },
          ],
        }),
      );
    const faces = (out) =>
      Object.fromEntries(
        JSON.parse(out)
          .findings.filter((x) => x.code === 'mesh.face')
          .map((x) => [x.refs.joints[1], x]),
      );

    // on one plane: both meshes pass, the whole face shared
    train();
    const flat = faces(cad('check', 'demo/train', '--json'));
    assert.equal(flat.turn?.level, 'pass', JSON.stringify(flat));
    assert.equal(flat.slide?.level, 'pass', JSON.stringify(flat));
    assert.match(flat.turn.text, /drive and turn \(pinion and wheel\): faces overlap 6 of 6 mm/);
    // (the rack's tips are chamfered at its ends, so a little under its width is on its tip line)
    assert.match(flat.slide.text, /drive and slide \(pinion and bar\): faces overlap 5\.75 of 5\.75 mm/);
    assert.deepEqual(
      [flat.turn.values.overlap, flat.turn.values.narrower].map((x) => +x.toFixed(3)),
      [6, 6],
    );

    // the wheel lifted by more than its face, with no engage fit to catch it: its teeth never touch the pinion's
    train({ wheel: 8 });
    const lifted = faces(cad.refused('"mesh.face"', 'check', 'demo/train', '--json'));
    assert.equal(lifted.turn.level, 'fail');
    assert.match(lifted.turn.text, /drive and turn \(pinion and wheel\): faces overlap 0 of 6 mm/);
    assert.equal(+lifted.turn.values.overlap.toFixed(3), 0);
    assert.equal(lifted.slide.level, 'pass', 'the rack is still under the pinion');
    assert.match(
      cad.refused(/./, 'check', 'demo/train'),
      /drive and turn \(pinion and wheel\): faces overlap 0 of 6 mm/,
    );

    // the pinion offset by 30 % of its face: 70 % shared with both its mates, a warning each
    train({ pinion: 1.8 });
    const off = faces(cad('check', 'demo/train', '--json'));
    assert.equal(off.turn.level, 'warn', JSON.stringify(off.turn));
    assert.equal(off.slide.level, 'warn', JSON.stringify(off.slide));
    assert.match(off.turn.text, /faces overlap 4\.2 of 6 mm/);

    // the rack dropped by more than its width
    train({ rack: -7 });
    const dropped = faces(cad.refused('"mesh.face"', 'check', 'demo/train', '--json'));
    assert.equal(dropped.slide.level, 'fail');
    assert.match(dropped.slide.text, /drive and slide \(pinion and bar\): faces overlap 0 of 5\.75 mm/);
    assert.equal(dropped.turn.level, 'pass');

    // the mesh says the wheel is shifted by half a module, but it is drawn unshifted: its teeth are not on the tip
    // circle the mesh gives, so the overlap is unchecked, and said so (not passed)
    train({ shift: 0.5 });
    const unshifted = faces(JSON.stringify({ findings: cad.findings('check', 'demo/train', '--json') }));
    assert.equal(unshifted.turn.level, 'warn', JSON.stringify(unshifted.turn));
    assert.match(unshifted.turn.text, /drive and turn \(pinion and wheel\): no teeth found on wheel's tip circle/);
    assert.equal(unshifted.turn.values, undefined);
    assert.equal(unshifted.slide.level, 'pass');
  } finally {
    done();
  }
});

test("a compound gear's faces are its teeth's, step by step: the strap tensioner's second stage passes on its pinion, and fails when the wheel drops to the first stage's plane", () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  try {
    const bench = path.join(path.dirname(ROOT_MODULES), 'examples/bench/projects/gears');
    fs.cpSync(bench, path.join(ws, 'projects/gears'), {
      recursive: true,
      filter: (f) => !f.includes(`${path.sep}.`) && !/sampler/.test(path.basename(f)),
    });
    const file = path.join(ws, 'projects/gears/assemblies/tensioner.json'),
      a = JSON.parse(fs.readFileSync(file, 'utf8'));
    const faces = (out) =>
      Object.fromEntries(
        JSON.parse(out)
          .findings.filter((x) => x.code === 'mesh.face')
          .map((x) => [x.refs.joints[1], x]),
      );
    // as the kit draws it: the out wheel at the height of mid's pinion, which sits above mid's own 34 teeth
    const kit = faces(cad('check', 'gears/tensioner', '--json'));
    assert.equal(kit.mid?.level, 'pass', JSON.stringify(kit));
    assert.equal(kit.out?.level, 'pass', JSON.stringify(kit));
    assert.match(kit.out.text, /mid and out: faces overlap 6 of 6 mm/);
    // the out wheel dropped to the first stage's plane: level with mid's big gear, clear of its pinion
    a.joints.find((j) => j.id === 'out').parent.at[2] = 0;
    fs.writeFileSync(file, JSON.stringify(a));
    const low = faces(cad.refused('"mesh.face"', 'check', 'gears/tensioner', '--json'));
    assert.equal(low.out.level, 'fail', JSON.stringify(low.out));
    assert.match(low.out.text, /mid and out: faces overlap 0 of 6 mm/);
    assert.equal(low.mid.level, 'pass');
  } finally {
    done();
  }
});
