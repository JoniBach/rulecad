// Large text STLs (issue #522, a way round the fix): the viewer's drop screen reads files up to 100 MB, and a text
// (ASCII) STL of short lines holds far more triangles in that than a binary one. fromSTL kept a list of every match and
// a corner for each before counting, 2.4 GB to turn away a 99 MB file, enough to stop a browser tab; it now keeps the
// numbers flat and makes triangles only within the limit. And a limit that is not a count (NaN) no longer lets every
// file through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fromSTL } from '@rulecad/model-link';

const lib = fileURLToPath(new URL('../model-link.mjs', import.meta.url));

test('a text STL of short lines past the limit is turned away in little memory', () => {
  // 3,000,000 corners in 39 MB (1,000,000 triangles), read with a limit of 100,000 in a heap of 256 MB: the old reading
  // ran out of memory here
  const script = `
    const { fromSTL } = await import(${JSON.stringify(lib)});
    const u8 = new TextEncoder().encode('solid\\n' + 'vertex 0 0 0\\n'.repeat(3000000));
    try { fromSTL(u8, { limit: 100000 }); console.log('read'); } catch (e) { console.log(e.message); }`;
  const r = spawnSync(process.execPath, ['--max-old-space-size=256', '--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr.slice(-400));
  assert.match(r.stdout, /^1000000 triangles: more than can be read here \(100000\)/);
});

test('a text STL reads as before: corners in order, damaged files refused before the count', () => {
  const text = `solid x\n${'facet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0.5\nvertex 0 1 -2e3\nendloop\nendfacet\n'.repeat(2)}endsolid x\n`;
  assert.deepEqual(fromSTL(new TextEncoder().encode(text)), [
    [
      [0, 0, 0],
      [1, 0, 0.5],
      [0, 1, -2000],
    ],
    [
      [0, 0, 0],
      [1, 0, 0.5],
      [0, 1, -2000],
    ],
  ]);
  const nan = `solid x\n${'vertex 0 0 nan\n'.repeat(6)}`;
  assert.throws(() => fromSTL(new TextEncoder().encode(nan), { limit: 1 }), /damaged/);
});

test('a limit that is not a count is refused, not taken as no limit', () => {
  const text = new TextEncoder().encode(`solid x\n${'vertex 0 0 0\n'.repeat(3)}`);
  for (const limit of [NaN, -1, '5', null]) assert.throws(() => fromSTL(text, { limit }), /limit must be a number/);
  assert.equal(fromSTL(text, { limit: Infinity }).length, 1);
  assert.throws(() => fromSTL(text, { limit: 0 }), /1 triangles: more than can be read here \(0\)/);
});
