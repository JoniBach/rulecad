// cad's tests of what `cad check` passes on about the pose a kit part prints in (issue #405): a worm's laid-back
// flank, said of the worm as its object draws it, and a motor's mount, of which nothing is said that the part as
// drawn may not bear out. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, write } from './helpers.mjs';

test("a worm's mesh takes the flanks its object draws: worm.flanks is said of a laid-back thread and not of the rack's own", () => {
  const { ws, cad, done } = workspace();
  try {
    const vars = {
      module: { value: 1, unit: 'mm', rule: 'Tooth size' },
      bore: { value: 3, unit: 'mm', rule: 'Shaft' },
    };
    const worm = (flanks) =>
      object(
        ws,
        'drive/worm',
        {
          variables: { ...vars, length: { value: 24, unit: 'mm', rule: 'Thread length' } },
          anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
        },
        `export function main (v) { return v.gears.worm({ module: v.module, length: v.length, bore: v.bore${flanks ? `, flanks: '${flanks}'` : ''} }) }\n`,
      );
    worm();
    object(
      ws,
      'drive/wheel',
      {
        variables: {
          ...vars,
          teeth: { value: 30, rule: 'Teeth' },
          width: { value: 6, unit: 'mm', rule: 'Face width' },
        },
        anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
      },
      'export function main (v) { return v.gears.wormWheel({ module: v.module }, { teeth: v.teeth, width: v.width, bore: v.bore }) }\n',
    );
    fs.mkdirSync(path.join(ws, 'projects/drive/assemblies'));
    // the worm along x, 20 mm over the wheel's axis (along y), the wheel's middle on the worm's axis
    const drive = (how) =>
      fs.writeFileSync(
        path.join(ws, 'projects/drive/assemblies/box.json'),
        JSON.stringify({
          title: 'Worm drive',
          kind: 'fit',
          items: [
            { id: 'worm', object: 'worm' },
            { id: 'wheel', object: 'wheel' },
          ],
          joints: [
            {
              id: 'turn',
              type: 'revolute',
              parent: { at: [-12, 0, 20], axis: [1, 0, 0] },
              child: 'worm.axis',
              min: -720,
              max: 720,
              label: 'Worm',
            },
            {
              id: 'wheel',
              type: 'revolute',
              parent: { at: [0, -3, 0], axis: [0, 1, 0] },
              child: 'wheel.axis',
              min: -720,
              max: 720,
              mesh: { with: 'turn', module: 'worm.module', teeth: [1, 'wheel.teeth'], worm: how },
            },
          ],
        }),
      );
    const flanks = () => cad.findings('check', 'drive/box', '--json').filter((f) => f.code === 'worm.flanks');
    // as worm() draws it unless told: the flank that faces down laid back to 45°, driving on the one that faced up
    drive(true);
    const laid = flanks();
    assert.equal(laid.length, 1, JSON.stringify(laid));
    assert.match(
      laid[0].text,
      /laid back to 45°.*a contact ratio of about 1\.41 that way \(1\.82 with the rack's full flank\)/,
    );
    // the rack's own flanks on both sides: the mesh is told so, and nothing is said of a laid-back flank
    worm('standard');
    drive({ flanks: 'standard' });
    assert.deepEqual(flanks(), []);
    // laid back further, for a printer that lays less: the crest comes lower still, and the check warns
    drive({ overhang: 30 });
    const low = flanks();
    assert.equal(low[0]?.level, 'warn', JSON.stringify(low));
    assert.match(low[0].text, /laid back to 30°.*under 1\.2 a tooth can let go/);
    // a flank it does not know is refused by name (by the schema, read before anything is built: issue #523)
    drive({ flanks: 'flat' });
    cad.refused(/mesh\.worm\.flanks: should be one of "printed", "standard" \(got "flat"\)/, 'check', 'drive/box');
  } finally {
    done();
  }
});

test("a motor on a plate: cad check passes on the mount's screws and plate, and says nothing of a pose it cannot know", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: ['plate', 'arm'] });
    // a plate cut for the other pose, outer face down: its pocket keeps its flat end and there is no cone in it
    write(ws, 'projects/home/objects/plate.json', {
      name: 'plate',
      version: '0.1.0',
      engine: 'manifold',
      variables: { thick: { value: 6, unit: 'mm', rule: 'The plate' } },
    });
    write(
      ws,
      'projects/home/objects/plate.js',
      "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) {\n  const m = v.motors.motorModel('nema17')\n  return v.ops.subtract(cuboid({ size: [60, 60, v.thick], center: [0, 0, v.thick / 2] }), v.motors.mount(m, { plate: v.thick, pose: 'outside' }, v.ops))\n}\n",
    );
    write(ws, 'projects/home/objects/arm.json', {
      name: 'arm',
      version: '0.1.0',
      anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
      variables: { long: { value: 60, unit: 'mm', rule: 'The arm' } },
    });
    write(
      ws,
      'projects/home/objects/arm.js',
      "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, 6, 4], center: [v.long / 2 + 12, 0, 40] }) }\n",
    );
    write(ws, 'projects/home/assemblies/bracket.json', {
      title: 'Bracket',
      kind: 'fit',
      items: [
        { id: 'plate', object: 'plate' },
        { id: 'm', motor: { model: 'nema17', drives: 'j' } },
        { id: 'arm', object: 'arm' },
      ],
      joints: [{ id: 'j', type: 'revolute', parent: { at: [0, 0, 0], axis: [0, 0, 1] }, child: 'arm.axis' }],
      fits: [{ a: 'm', b: 'plate', fastens: true, min: 0 }],
      loads: [{ joint: 'j', torque: 0.05 }],
    });
    const mount = cad.findings('check', 'home/bracket', '--json').filter((f) => f.code === 'motor.mount');
    // what mountModel knows from the plate as drawn is still passed on: the screws' engagement in the motor's thread
    assert.ok(
      mount.some((f) => /m on plate: 4 M3x\d+ cap screws through 6 mm of plate engage/.test(f.text)),
      JSON.stringify(mount.map((f) => f.text)),
    );
    // (mount.printable speaks of the default pose's cone, which this plate does not have)
    for (const f of mount) assert.doesNotMatch(f.text, /drawn to print|45° cone|pose:/, f.text);
  } finally {
    done();
  }
});
