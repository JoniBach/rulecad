// cad link of an assembly whose poses set its items' variables but which has no joints, as the bench's
// flexures/tray-fit (a tray flat as printed and folded): the link carries each pose's shapes, and nothing crashes (#652).
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, BOX } from './helpers.mjs';

test('an assembly with poses and no joints links: each pose shape travels with the model', async () => {
  const { ws, cad, done } = workspace();
  try {
    const vars = {
      w: { value: 40, unit: 'mm', rule: 'Width' },
      d: { value: 20, unit: 'mm', rule: 'Depth' },
      h: { value: 2, unit: 'mm', rule: 'Height' },
    };
    object(ws, 'demo/base', { variables: vars }, BOX);
    object(
      ws,
      'demo/flap',
      { variables: { ...vars, h: { value: 10, unit: 'mm', rule: 'Height', tweak: { min: 1, max: 30 } } } },
      BOX,
    );
    fs.mkdirSync(path.join(ws, 'projects/demo/assemblies'));
    // The tray-fit's shape: two items, no joints, a pose that sets one item's variable (the tray's fold). The base is
    // placed by a variable no pose sets, as the tray-fit's block is: an item placed by a posed variable stays where the
    // first pose put it on the page, a limit of every link's poses, so this test leaves it out
    fs.writeFileSync(
      path.join(ws, 'projects/demo/assemblies/fold.json'),
      JSON.stringify({
        title: 'Fold',
        kind: 'fit',
        items: [
          { id: 'flap', object: 'flap' },
          { id: 'base', object: 'base', at: [0, 0, 'flap.d / 2 + 0.5'] },
        ],
        poses: { flat: { 'flap.h': 10 }, folded: { 'flap.h': 5 } },
      }),
    );
    const out = cad('link', 'demo/fold', '--long');
    const url = out.match(/view\s+(\S+)/)[1],
      token = url.split('#m=')[1],
      { decode, partsOf, posesOf, jointValues, placeItems } = await import('@rulecad/model-link');
    const m = await decode(token);
    assert.deepEqual(
      partsOf(m).map((p) => p[0]),
      ['flap.body', 'base.body'],
    );
    assert.deepEqual(
      posesOf(m).map((x) => x.part[0]),
      ['flap.body@folded'],
      "the flap's folded shape is in the link",
    );
    assert.deepEqual(m.motion.joints, [], 'nothing moves on a joint');
    assert.deepEqual(Object.keys(m.motion.poses), ['flat', 'folded'], 'the page offers both poses');
    assert.deepEqual(m.motion.swap, { folded: [[0, 2]] }, 'in the folded pose, the flap is drawn folded');
    // the page places every item from the motion alone, in either pose: each sits where the assembly put it
    for (const pose of ['flat', 'folded']) {
      const places = placeItems(m.motion, jointValues(m.motion, pose));
      assert.equal(places.length, 2);
      assert.equal(places[1][11], 10.5, `the base sits 10.5 mm up, as placed (${pose})`);
    }
  } finally {
    done();
  }
});

test('an assembly with no joints and no poses links as before: no motion in the link', async () => {
  const { ws, cad, done } = workspace();
  try {
    const vars = {
      w: { value: 40, unit: 'mm', rule: 'Width' },
      d: { value: 20, unit: 'mm', rule: 'Depth' },
      h: { value: 2, unit: 'mm', rule: 'Height' },
    };
    object(ws, 'demo/base', { variables: vars }, BOX);
    fs.mkdirSync(path.join(ws, 'projects/demo/assemblies'));
    fs.writeFileSync(
      path.join(ws, 'projects/demo/assemblies/pair.json'),
      JSON.stringify({
        title: 'Pair',
        kind: 'fit',
        items: [
          { id: 'a', object: 'base' },
          { id: 'b', object: 'base', at: [0, 0, 5] },
        ],
      }),
    );
    const out = cad('link', 'demo/pair', '--long');
    const token = out.match(/view\s+(\S+)/)[1].split('#m=')[1],
      { decode } = await import('@rulecad/model-link');
    const m = await decode(token);
    assert.equal(m.motion, undefined);
  } finally {
    done();
  }
});
