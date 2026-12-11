// besideHolds: the cells beside a held or loaded node, out to 3 mm (never under one ring of cells), where stress on a
// few points reads higher the smaller the cells. cad's analysis and topopt's stress limits both judge a part away from
// them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grid, besideHolds } from '@rulecad/fea';

// A 12 × 4 strip of cells: held along its left edge, loaded at one node in the middle of its right edge
function strip(h) {
  const g = grid({ nx: 12, ny: 4, h }),
    fixed = new Uint8Array(g.dofs),
    force = new Float64Array(g.dofs);
  for (let j = 0; j <= 4; j++) fixed[2 * g.node(0, j)] = fixed[2 * g.node(0, j) + 1] = 1;
  force[2 * g.node(12, 2) + 1] = -10;
  return { g, fixed, force };
}
const column = (g, mark, i) => Array.from({ length: g.ny }, (_, j) => mark[j * g.nx + i]);

test('on 1 mm cells, the cells touching a support or load and three rings round them', () => {
  const { g, fixed, force } = strip(1),
    mark = besideHolds(g, fixed, force);
  for (const i of [0, 1, 2, 3]) assert.deepEqual(column(g, mark, i), [1, 1, 1, 1], `column ${i}`);
  assert.deepEqual(column(g, mark, 4), [0, 0, 0, 0]);
  for (const i of [8, 9, 10, 11]) assert.deepEqual(column(g, mark, i), [2, 2, 2, 2], `column ${i}`);
  assert.deepEqual(column(g, mark, 7), [0, 0, 0, 0]);
});

test('on 4 mm cells, never under one ring: the touching cells and the next', () => {
  const { g, fixed, force } = strip(4),
    mark = besideHolds(g, fixed, force);
  for (const i of [0, 1]) assert.deepEqual(column(g, mark, i), [1, 1, 1, 1]);
  assert.deepEqual(column(g, mark, 2), [0, 0, 0, 0]);
  // and a narrower reach, asked: within 0 mm is still the one ring
  assert.deepEqual(besideHolds(g, fixed, force, 0), mark);
});
