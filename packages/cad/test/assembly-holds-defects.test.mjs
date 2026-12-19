// Seeded defects for what holds two parts with no steel screw, and a board's holes in its case (issue #390), beside
// holds.test.mjs: two snap pins given more load than they carry, two magnets a pull more than they hold, and a board
// whose mounting hole lands on solid case. Each fails by its code; the same assembly with a load it carries, or a case
// with a hole under the board's, passes. scripts/check-codes.mjs lists every finding code cad gives that still has no
// such case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write, BOX } from './helpers.mjs';

const mm = (rule, value) => ({ value, unit: 'mm', rule });
// The findings of cad check with a code (the run's exit status held to them by the helper)
const check = (cad, ref, code) => cad.findings('check', ref, '--json').filter((x) => x.code === code);
const levels = (xs) => xs.map((x) => x.level);

test('two snap pins given more load than they carry fail fit.pin.load; with a load they carry it passes', () => {
  const { ws, cad, done } = workspace();
  try {
    // a plate 30 × 20 × 3 mm with two sockets drawn for a snap pin 4x6
    object(
      ws,
      'pins/plate',
      { uses: ['x1c'], variables: { thick: mm('The plate', 3) } },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const plate = cuboid({ size: [30, 20, v.thick], center: [0, 0, v.thick / 2] })
  const cut = (x) => v.fixings.pinHole('snap pin 4x6', { at: [x, 0, v.thick], depth: v.thick, through: true })
  return v.ops.subtract(plate, cut(-10), cut(10))
}
`,
    );
    const lid = (load) =>
      write(ws, 'projects/pins/assemblies/lid.json', {
        title: 'A lid on its base',
        kind: 'fit',
        items: [
          { id: 'base', object: 'plate' },
          { id: 'lid', object: 'plate', at: [0, 0, 3] },
        ],
        fits: [
          {
            a: 'lid',
            b: 'base',
            min: 0,
            note: 'The lid, pinned to the base',
            fastener: { pin: 'snap pin 4x6', count: 2, load },
          },
        ],
      });
    lid(5000);
    const weak = check(cad, 'pins/lid', 'fit.pin.load');
    assert.deepEqual(levels(weak), ['fail'], JSON.stringify(weak));
    lid(20);
    assert.deepEqual(levels(check(cad, 'pins/lid', 'fit.pin.load')), ['pass']);
  } finally {
    done();
  }
});

test('two magnets given a pull more than they hold fail fit.magnet.load; with a pull they hold it passes', () => {
  const { ws, cad, done } = workspace();
  try {
    // a box top 6 mm thick with two press pockets for 8 x 3 mm disc magnets, and a plain lid on it
    object(
      ws,
      'mag/box',
      { uses: ['x1c'], variables: { thick: mm("The box's top", 6) } },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const box = cuboid({ size: [30, 20, v.thick], center: [0, 0, v.thick / 2] })
  const cut = (x) => v.fixings.magnetSeat('disc magnet 8x3', { fit: 'press', at: [x, 0, v.thick] })
  return v.ops.subtract(box, cut(-8), cut(8))
}
`,
    );
    object(ws, 'mag/lid', { variables: { w: mm('Width', 30), d: mm('Depth', 20), h: mm('Height', 2) } }, BOX);
    // two N35 discs pull about 23 N together (holds.test.mjs works it by hand)
    const lid = (load) =>
      write(ws, 'projects/mag/assemblies/shut.json', {
        title: 'A lid on its box',
        kind: 'fit',
        items: [
          { id: 'box', object: 'box' },
          { id: 'lid', object: 'lid', at: [0, 0, 6] },
        ],
        fits: [
          {
            a: 'lid',
            b: 'box',
            min: 0,
            note: 'The lid, held by magnets',
            fastener: { magnet: 'disc magnet 8x3', count: 2, load },
          },
        ],
      });
    lid(30);
    const weak = check(cad, 'mag/shut', 'fit.magnet.load');
    assert.deepEqual(levels(weak), ['fail'], JSON.stringify(weak));
    lid(10);
    assert.deepEqual(levels(check(cad, 'mag/shut', 'fit.magnet.load')), ['pass']);
  } finally {
    done();
  }
});

test("a board whose mounting hole lands on solid case fails fit.holes; a case with a hole under the board's passes", () => {
  const { ws, cad, done } = workspace();
  try {
    // a bare board 30 × 20 mm with one M2 mounting hole at its middle
    object(
      ws,
      'pcb/board',
      {
        engine: 'pcb',
        role: 'board',
        uses: ['jlcpcb'],
        parts: { board: { label: 'PCB' } },
        variables: {
          w: mm('Width', 30),
          d: mm('Depth', 20),
          thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' },
        },
      },
      "export function main (v) { return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes: [v.pcb.mount('M2', 0, 0)] } }\n",
    );
    // a case block under it, with a hole of `bore` at its middle (0: solid)
    object(
      ws,
      'pcb/case',
      { variables: { bore: { ...mm('A pilot', 0), tweak: { min: 0, max: 4 } } } },
      `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [30, 20, 6], center: [0, 0, -3] })
  return v.bore ? v.ops.subtract(block, cylinder({ radius: v.bore / 2, height: 20, center: [0, 0, -3], segments: 32 })) : block
}
`,
    );
    const boxed = (bore) =>
      write(ws, 'projects/pcb/assemblies/boxed.json', {
        title: 'A board in its case',
        kind: 'fit',
        items: [
          { id: 'case', object: 'case', set: { bore } },
          { id: 'pcb', object: 'board' },
        ],
        fits: [{ holes: 'pcb.board', into: 'case.body', depth: 4, note: 'The board on its screws' }],
      });
    boxed(0);
    const solid = check(cad, 'pcb/boxed', 'fit.holes');
    assert.deepEqual(levels(solid), ['fail'], JSON.stringify(solid));
    assert.match(solid[0].text, /solid .* mm along the screw's path/);
    boxed(1.6);
    assert.deepEqual(levels(check(cad, 'pcb/boxed', 'fit.holes')), ['pass']);
  } finally {
    done();
  }
});
