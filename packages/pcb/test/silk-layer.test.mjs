// Silkscreen given without a layer is printed on the top of the board (issue #858). It used to be passed on with no
// layer at all: no Gerber picked it up, so the board passed its checks and came back from the fab without the label.
// A layer that is neither the top nor the bottom is refused, naming the entry, for the same reason.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, part, fabFiles } from '@rulecad/pcb';

const board = (silk) =>
  render({
    center: { x: 0, y: 0 },
    width: 30,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [part('R1', '0603', 5, 0)],
    silk,
  });
// the top silkscreen Gerber, without the lines that say when it was made
const topSilk = async (silk) =>
  (await fabFiles(await board(silk), 'b'))['b.GTO']
    .split('\n')
    .filter((l) => !/CreationDate|Created by/.test(l))
    .join('\n');

test('a silk text and bar given without a layer are on the top silkscreen', async () => {
  const json = await board([{ text: 'HELLO', x: -6, y: 0, size: 1.5 }, { rect: { x: -6, y: -5, w: 5, h: 0.3 } }]);
  const own = json.filter((e) => /^pcb_silkscreen_(text|rect)$/.test(e.type) && !e.pcb_component_id);
  assert.deepEqual(
    own.map((e) => [e.type, e.layer]),
    [
      ['pcb_silkscreen_text', 'top'],
      ['pcb_silkscreen_rect', 'top'],
    ],
  );
});

test('a silk text given without a layer is drawn in the top silkscreen Gerber, as one given the top', async () => {
  const text = { text: 'HELLO', x: -6, y: 0, size: 1.5 };
  const none = await topSilk([]),
    bare = await topSilk([text]),
    top = await topSilk([{ ...text, layer: 'top' }]);
  assert.ok(top !== none, 'the label is drawn on the top silkscreen');
  assert.ok(bare === top, 'the label with no layer is drawn as the one on the top');
});

test('a silk entry on a layer that is neither top nor bottom is refused, naming it', async () => {
  await assert.rejects(
    board([
      { text: 'OK', x: 0, y: 6, size: 1.5, layer: 'bottom' },
      { text: 'HELLO', x: -6, y: 0, size: 1.5, layer: 'front' },
    ]),
    /the board's silkscreen 2 \("HELLO"\): its layer is "front", and it must be 'top' or 'bottom'/,
  );
  await assert.rejects(
    board([{ rect: { x: -6, y: -5, w: 5, h: 0.3 }, layer: 'F.SilkS' }]),
    /the board's silkscreen 1 \(a bar\): its layer is "F.SilkS"/,
  );
});
