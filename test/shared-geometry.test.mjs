// The geometry and small solves the kit's libraries share are written once, in @rulecad/fea/geom (issue #468): an
// edge-case fix (a point on an edge, a hole, a singular matrix) is then made in one place, and tested there
// (packages/fea/test/geom.test.mjs). This holds the packages that take them from it to that: no shipped module of fea
// (but geom.mjs), topopt, gears, frames, flexures, smooth or pcb writes its own even-odd point in a polygon test, sums
// a loop's area by hand to turn it anticlockwise, or eliminates a small dense system with a pivot search of its own.
// (cad's own copies are being moved by its own issues, pcb's were by #488; model-link and robots keep theirs until the
// viewer can copy geom.mjs beside them.) Each pattern below is how every copy the review found was written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shippedModules } from '../scripts/shipped.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATED = ['fea', 'topopt', 'gears', 'frames', 'flexures', 'smooth', 'pcb'];
const COPIES = {
  // a ray's crossing of an edge: one end above the point's height and the other not (p[1] > y !== q[1] > y, as
  // yi > y !== yj > y, or as a.y > p.y !== b.y > p.y)
  'point in polygon': /(?:[\w\]]+\[1\]|\b\w*y\w*|\.y) > [\w.[\]]+ !== (?:[\w[\]]+\[1\]|\b\w*y\w*|[\w[\]]+\.y) > /,
  // the shoelace sum, p[0] * q[1] - q[0] * p[1]
  'signed area': /\w+\[0\] \* \w+\[1\] - \w+\[0\] \* \w+\[1\]/,
  // a column's pivot looked for row by row: Math.abs(A[i * n + k]) > Math.abs(A[m * n + k]), or A[i][c] against A[m][c]
  'dense solve':
    /Math\.abs\(\w+\[\w+(?: \* \w+ \+ \w+\]|\]\[\w+\])\) > Math\.abs\(\w+\[\w+(?: \* \w+ \+ \w+\]|\]\[\w+\])\)/,
};

test('the packages that take the shared geometry from @rulecad/fea/geom keep no copy of it', () => {
  const found = [];
  for (const pkg of MIGRATED) {
    const dir = path.join(ROOT, 'packages', pkg);
    for (const file of shippedModules(dir)) {
      if (pkg === 'fea' && file === 'geom.mjs') continue;
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      for (const [what, re] of Object.entries(COPIES)) if (re.test(text)) found.push(`${pkg}/${file}: ${what}`);
    }
  }
  assert.deepEqual(
    found,
    [],
    'take it from @rulecad/fea/geom (pointInPolygon, signedArea, anticlockwise, solve, invert)',
  );
});

test('the patterns find the copies the review found (they are in geom.mjs itself, written the same way)', () => {
  const geom = fs.readFileSync(path.join(ROOT, 'packages/fea/geom.mjs'), 'utf8');
  assert.match(geom, COPIES['point in polygon']);
  assert.match('a += p[0] * q[1] - q[0] * p[1];', COPIES['signed area']);
  assert.match(
    'for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]) > Math.abs(A[m * n + k])) m = i;',
    COPIES['dense solve'],
  );
  assert.match('if (Math.abs(A[i][c]) > Math.abs(A[best][c])) best = i;', COPIES['dense solve']);
  assert.match('if (Math.abs(a[r * n + c]) > Math.abs(a[p * n + c])) p = r;', COPIES['dense solve']);
  assert.match('if (yi > y !== yj > y && x < xi) c = !c;', COPIES['point in polygon']);
  assert.match('if (poly[i].y > p.y !== poly[j].y > p.y) n = !n;', COPIES['point in polygon']);
});
