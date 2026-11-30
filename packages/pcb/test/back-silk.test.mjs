// Text on the back of a board reads the right way round from below: every text on a back layer of the KiCad board is
// mirrored before KiCad checks it or plots the fab files, and the fab files are refused if KiCad still finds one that
// isn't (KiCad itself counts that only a warning).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, part } from '@rulecad/pcb';
import { mirrorBackText, unmirroredBackText, kicadCli, kicadDrc, kicadFab } from '../kicad.mjs';

const text = (layer, effects) =>
  `  (gr_text "a (label)" (at 100 100 0) (layer ${layer}) (uuid 1)\n    (effects (font (size 1 1) (thickness 0.15))${effects})\n  )`;
const mirrored = (s) => /\(justify[^()]*\bmirror\b/.test(s);

test('text on a back layer is mirrored; front text, and text mirrored already, are left as they are', () => {
  const back = mirrorBackText(text('B.SilkS', ''));
  assert.ok(mirrored(back), back);
  assert.match(back, /"a \(label\)"/, 'a bracket inside the text is the text, not the end of the item');
  assert.match(mirrorBackText(text('"B.Fab"', ' (justify left bottom)')), /\(justify left bottom mirror\)/);
  assert.equal(mirrorBackText(text('F.SilkS', '')), text('F.SilkS', ''));
  assert.equal(mirrorBackText(text('B.SilkS', ' (justify mirror)')), text('B.SilkS', ' (justify mirror)'));
  // a footprint's property on the back, and one with no effects at all
  assert.ok(mirrored(mirrorBackText('(property "Reference" "D1" (at 0 0 0) (layer "B.SilkS") (uuid 2))')));
});

test('back text KiCad finds unmirrored stops the fab files, naming it', () => {
  assert.throws(
    () =>
      unmirroredBackText([
        { type: 'silk_over_copper', items: [] },
        { type: 'nonmirrored_text_on_back_layer', items: [{ description: "PCB text '+' on B.SilkS" }] },
      ]),
    /1 texts on the back of the board aren't mirrored.*PCB text '\+' on B\.SilkS/,
  );
  assert.doesNotThrow(() => unmirroredBackText([{ type: 'silk_over_copper', items: [] }]));
});

const backBoard = () =>
  render({
    center: { x: 0, y: 0 },
    width: 30,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [{ ...part('D1', 'sod123', -5, 0, { layer: 'bottom' }), ftype: 'simple_diode' }, part('R1', '0603', 5, 0)],
    silk: [{ text: 'BACK', x: 0, y: -6, size: 1.5, layer: 'bottom' }],
  });

test(
  'KiCad finds no unmirrored text on the back of a board, and plots its fab files',
  { skip: !kicadCli() && "KiCad isn't installed" },
  async () => {
    const json = await backBoard();
    const drc = await kicadDrc(json);
    assert.deepEqual(
      drc.warnings.filter((x) => x.type === 'nonmirrored_text_on_back_layer').map((x) => x.items?.[0]?.description),
      [],
    );
    const files = await kicadFab(json, 'b', { allow: () => true });
    assert.ok(files['b.GBO'], 'the back silkscreen is plotted');
  },
);
