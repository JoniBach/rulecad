// The frame check (lamina.frame) puts each load on the frame where it bears, and warns when one lands where there is no
// frame and had to be moved onto it (#645). Two loads that do bear on the frame were taken for loads off it (#802):
// a spring rooted in its own base block, where the block stands out of the frame it sits on (a guide whose frame
// reaches only a little into its base, as the kit's key and latch are drawn), and a flexure pushing on the frame,
// which the physics measures at the middle of its beam, half the beam's thickness off the face it pushes (the kit's
// wave spring). A root in a block that stands in the air, with no frame under it, is still off the frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import { guided } from './own-block-guide.mjs';

const frameOf = (m) => m.findings.filter((f) => f.code === 'lamina.frame');
const show = (frame) => frame.map((f) => `${f.level} ${f.text}`).join('; ') || 'no lamina.frame finding';
const movedOf = (frame) => frame.flatMap((f) => f.moved || []);

test("a guide's leaves rooted in its own base block, the block on the frame, are on the frame: no load is moved", async () => {
  const frame = frameOf(await lamina(guided({ post: 'into' })));
  assert.ok(frame.length, 'the frame is checked');
  assert.deepEqual(movedOf(frame), [], show(frame));
  assert.ok(!frame.some((f) => f.level === 'warn' && /where there is no frame/.test(f.text)), show(frame));
});

test('a base block standing in the air, with no frame under it, leaves its roots off the frame: they are moved, and it warns', async () => {
  const frame = frameOf(await lamina(guided({ post: 'apart' })));
  const warn = frame.find((f) => f.level === 'warn' && /where there is no frame/.test(f.text));
  assert.ok(warn, show(frame));
  assert.ok(
    warn.moved.some((x) => x.kind === 'spring' && x.by === 'guide' && x.distance > 3),
    `the guide's roots, at the block's face, over 3 mm from the post: ${JSON.stringify(warn.moved)}`,
  );
  assert.match(warn.text, /the guide flexure's root lands where there is no frame/);
});

test("a flexure pressed onto the frame pushes where the frame is, though the physics measures it at the beam's middle", async () => {
  // (the guide rooted in the frame, so the push is the only load that can be moved; leaves 1.2 mm thick, so the push
  // is measured 0.6 mm off the floor, more than two of the plate's 0.25 mm cells)
  const frame = frameOf(await lamina(guided({ post: 'whole', floor: true, t: 1.2 })));
  // The leaf does press on the floor, and its push is in the frame's loads
  assert.ok(
    frame.some((f) => /the guide flexure pushing [1-9]\d*\.\d+ N/.test(f.text)),
    `the lower leaf pressed onto the floor: ${show(frame)}`,
  );
  assert.ok(!frame.some((f) => f.level === 'warn' && /where there is no frame/.test(f.text)), show(frame));
  // (no further from the frame than a cell: it was half the leaf's thickness, 0.6 mm, further)
  for (const x of movedOf(frame)) assert.ok(x.distance <= 0.25, JSON.stringify(x));
});
