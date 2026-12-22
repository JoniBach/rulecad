// printableDensities() promises nothing overhangs by more than 45°. A cell touching the one below it only along an edge leans
// 45° and is held; a cell touching it only at a corner leans 54.7° (atan √2) and is not. The optimiser's overhang
// filter holds a cell by the cell below and that cell's four side neighbours; printableDensities() holds it the same way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printableDensities, overhangFilter } from '@rulecad/topopt';

const n = 6,
  size = { nx: n, ny: n, nz: n },
  at = (i, j, k) => (k * n + j) * n + i;

test('printableDensities: a staircase of cells touching only at their corners (54.7°) is emptied, as the overhang filter empties it', () => {
  const d = new Float64Array(n ** 3);
  for (let k = 0; k < n; k++) d[at(k, k, k)] = 1;
  const p = printableDensities(size, d, { up: '+z' });
  assert.equal(p.emptied, n - 1, 'every cell but the one on the bed is emptied');
  assert.equal(p.density[at(0, 0, 0)], 1, 'the cell on the bed stays');
  const o = overhangFilter(size, '+z').apply(d, new Float64Array(n ** 3));
  assert.ok(o[at(n - 1, n - 1, n - 1)] < 0.05, 'the overhang filter prints the top cell as nothing too');
  // Built downwards (-z), the same staircase read from the top
  const down = printableDensities(size, d, { up: '-z' });
  assert.equal(down.emptied, n - 1, 'built along -z too');
});

test('printableDensities: a staircase of cells touching along an edge (45°) is held, along each axis of the layer', () => {
  for (const which of ['x', 'y']) {
    const d = new Float64Array(n ** 3);
    for (let k = 0; k < n; k++) d[which === 'x' ? at(k, 0, k) : at(0, k, k)] = 1;
    assert.equal(printableDensities(size, d, { up: '+z' }).emptied, 0, `stepping along ${which}`);
  }
  // and built along x, stepping along z
  const d = new Float64Array(n ** 3);
  for (let k = 0; k < n; k++) d[at(k, 0, k)] = 1;
  assert.equal(printableDensities(size, d, { up: '+x' }).emptied, 0, 'built along +x');
});
