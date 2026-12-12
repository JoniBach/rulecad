// A panel's clips with no "nut" take a slot nut that goes in through the slot's opening (issue #525). Before, they took
// the clip's own first choice, a slide-in nut, which a closed bay's beams shut in at both ends: the README's panel on
// any bay of a box gave six frame.nut failures and assembly.order, and cad kit refused to write the kit. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write } from './helpers.mjs';

test('the README\'s panel checks clean on a closed bay of a box, with its "nut" and without', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    write(ws, 'projects/frame/assemblies/box.json', {
      title: 'Box frame',
      kind: 'fit',
      // (a light box tips over under the default side push at its top, frame.tip: a gentler push keeps that apart)
      frame: {
        kind: 'box',
        inside: [300, 300, 350],
        profile: '2020-misumi-hfs5',
        join: 'blind',
        feet: 'levelling',
        rack: { load: 5 },
      },
      items: [
        // the README's panel, as it is written there, on the box's front bay
        {
          id: 'front',
          panel: { sheet: 'acrylic', thickness: 3, bay: ['x1', 'z2', 'x3', 'z1'], out: [0, -1, 0], nut: 'roll-in' },
        },
        // and with no "nut", on the left bay
        { id: 'left', panel: { sheet: 'acrylic', thickness: 3, bay: ['y1', 'z3', 'y3', 'z1'], out: [-1, 0, 0] } },
      ],
    });
    const found = cad.findings('check', 'frame/box', '--json'),
      bad = found.filter((x) => x.level === 'fail' || x.level === 'warn');
    assert.deepEqual(
      bad.map((x) => `${x.level} ${x.code}: ${x.text}`),
      [],
    );
    const nuts = found.filter((x) => x.code === 'frame.nut');
    for (const side of ['front', 'left']) {
      const mine = nuts.filter((x) => x.text.startsWith(`${side}: a clip`));
      assert.ok(mine.length >= 8, `${side}: a frame.nut finding for each clip (${mine.length})`);
      // the clip keeps its M5 thread (and so its size): a 2020's M5 nut that goes in through the opening is a roll-in
      for (const x of mine)
        assert.match(x.text, /1 roll-in nut \(slot-nut-6-misumi-m5-roll-in\)[^]*through its opening/);
    }
    // the clips hold the panel 6.5 mm in from each slot's line, as an M5 clip on a 2020 does (README)
    const size = found.find((x) => x.code === 'panel.size' && x.text.startsWith('left:'));
    assert.match(size.text, /^left: 307 x 357 mm of 3 mm/);
  } finally {
    done();
  }
});
