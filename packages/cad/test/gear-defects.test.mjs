// Seeded defects for gears in an assembly (issue #390), beside gears.test.mjs: two bevel gears whose cones' apexes
// are 1 mm apart fail mesh.bevel, and the same pair with their apexes at one point passes, the mesh's ratio said.
// scripts/check-codes.mjs lists every finding code cad gives that still has no such case. The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write } from './helpers.mjs';

test("bevel gears whose cones' apexes are apart fail mesh.bevel; with one apex they mesh", () => {
  const { ws, cad, done } = workspace();
  try {
    const gear = (teeth, mate) => ({
      variables: {
        module: { value: 1.5, unit: 'mm', rule: 'Tooth size' },
        teeth: { value: teeth, rule: 'Teeth' },
        mate: { value: mate, rule: 'Its mate' },
        bore: { value: 4, unit: 'mm', rule: 'Shaft' },
      },
      anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
    });
    const BEVEL =
      'export function main (v) { return v.gears.bevel({ module: v.module, teeth: v.teeth, mate: v.mate, bore: v.bore }) }\n';
    object(ws, 'corner/small', gear(20, 30), BEVEL);
    object(ws, 'corner/large', gear(30, 20), BEVEL);
    // the small gear up z, its apex 22.5 mm over its back; the large one pointing back along -x, its back end `at`
    // (15 mm from the apex puts the two apexes at one point, as gears.test.mjs works out)
    const pair = (at) =>
      write(ws, 'projects/corner/assemblies/pair.json', {
        title: 'Corner drive',
        kind: 'fit',
        items: [
          { id: 'small', object: 'small' },
          { id: 'large', object: 'large' },
        ],
        joints: [
          {
            id: 'input',
            type: 'revolute',
            parent: { at: [0, 0, 0], axis: [0, 0, 1] },
            child: 'small.axis',
            min: -90,
            max: 90,
          },
          {
            id: 'output',
            type: 'revolute',
            parent: { at, axis: [-1, 0, 0] },
            child: 'large.axis',
            min: -360,
            max: 360,
            mesh: { with: 'input', module: 1.5, teeth: [20, 30], bevel: true },
          },
        ],
      });
    const of = (code) => cad.findings('check', 'corner/pair', '--json').filter((x) => x.code === code);
    pair([16, 0, 22.5]);
    const apart = of('mesh.bevel');
    assert.deepEqual(
      apart.map((x) => x.level),
      ['fail'],
      JSON.stringify(apart),
    );
    assert.match(apart[0].text, /the cones' apexes are 1 mm apart/);
    pair([15, 0, 22.5]);
    assert.deepEqual(of('mesh.bevel'), []);
    assert.deepEqual(
      of('mesh.ratio').map((x) => x.level),
      ['info'],
    );
  } finally {
    done();
  }
});
