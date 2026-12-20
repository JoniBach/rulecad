// An info note is neither a pass nor a fault (#480), so a check that passes on what another package found gives it no
// card, the short line the mirror's card lists as a fault: a worm and its wheel, whose mesh notes its ratio at info.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object } from './helpers.mjs';

test("a gear mesh's info notes carry no card: the worm's ratio is not shown as a fault", () => {
  const { ws, cad, done } = workspace();
  try {
    const vars = {
      module: { value: 1, unit: 'mm', rule: 'Tooth size' },
      bore: { value: 3, unit: 'mm', rule: 'Shaft' },
    };
    object(
      ws,
      'drive/worm',
      {
        variables: { ...vars, length: { value: 24, unit: 'mm', rule: 'Thread length' } },
        anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] } },
      },
      'export function main (v) { return v.gears.worm({ module: v.module, length: v.length, bore: v.bore }) }\n',
    );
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
          },
          {
            id: 'wheel',
            type: 'revolute',
            parent: { at: [0, -3, 0], axis: [0, 1, 0] },
            child: 'wheel.axis',
            min: -720,
            max: 720,
            mesh: { with: 'turn', module: 'worm.module', teeth: [1, 'wheel.teeth'], worm: true },
          },
        ],
      }),
    );
    const found = cad.findings('check', 'drive/box', '--json');
    const ratio = found.find((x) => x.code === 'worm.ratio');
    assert.ok(ratio, `the mesh notes the worm's ratio: ${JSON.stringify(found.map((x) => x.code))}`);
    assert.equal(ratio.level, 'info');
    const carded = found.filter((x) => x.level === 'info' && x.card);
    assert.deepEqual(
      carded.map((x) => `${x.code}: ${x.card}`),
      [],
      'an info note is no fault, so it has no line on the card',
    );
  } finally {
    done();
  }
});
