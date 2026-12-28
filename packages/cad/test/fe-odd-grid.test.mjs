// cad's FE on parts (a printed clip, a link, a motor's mount) sizes its grid from the part: its extent over the cell,
// rounded up. A size that gave an odd count fell, in @rulecad/fea's multigrid, to a direct solve of the whole grid: a
// clip 41 × 21 × 21 cells took about three minutes and 850 MB, where 40 × 20 × 20 took a second (issue #518). fea now
// pads such a grid; where its solve still takes the slow way, the check says so, as a note (code fea.slow). Run here,
// in this process, on a workspace of its own.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import jscad from '@jscad/modeling';
import { remove } from './helpers.mjs';

const { cuboid } = jscad.primitives,
  { geom3 } = jscad.geometries;

// a solid's triangles, as cad reads a part's
const triangles = (g) =>
  geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [p.vertices[0], p.vertices[i + 1], p.vertices[i + 2]].map((v) => [...v])),
    );
// a block sx × sy × sz mm standing on z = 0
const block = (sx, sy, sz) => triangles(cuboid({ size: [sx, sy, sz], center: [0, 0, sz / 2] }));

let ws, loads, slowSolve;
before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-fe-odd-grid-'));
  fs.writeFileSync(path.join(ws, 'cad.config.json'), '{}');
  process.env.CAD_WORKSPACE = ws; // (the workspace is found as cad's modules are loaded)
  process.env.CAD_NO_CACHE = '1';
  loads = await import('../lib/loads.mjs');
  ({ slowSolve } = await import('../lib/fe-note.mjs'));
});
after(() => {
  delete process.env.CAD_NO_CACHE;
  remove(ws);
});

test('a clip whose size gives an odd count of cells (41 × 21 × 21) is solved in seconds, not minutes', () => {
  const t0 = performance.now(),
    r = loads.clipStress(block(20.5, 10.5, 10.5), [0.5, 0, -2], 2500, 0.36, 0.5),
    seconds = (performance.now() - t0) / 1000;
  assert.ok(seconds < 30, `took ${seconds.toFixed(1)} s`);
  assert.ok(r.stress > 0 && Number.isFinite(r.stress));
  assert.equal(r.slow, undefined, 'padded, the solve takes the quick way');
});

test("where the FE still takes the slow way, the solver's warning is handed on, and said as a note", () => {
  // a strip 0.5 × 7.5 × 950 mm at 0.5 mm cells: solved directly, the quickest way for it, but it takes seconds
  const r = loads.clipStress(block(0.5, 7.5, 950), [0.5, 0, -2], 2500, 0.36, 0.5);
  assert.match(r.slow, /multigrid stopped at 1 × 15 × 1900 cells/);
  // 13 mm a side: 26 × 26 × 26, which halves once to 13 × 13 × 13. That was solved directly, in seconds, and is now
  // halved again (issue #880): nothing said
  assert.equal(loads.clipStress(block(13, 13, 13), [0.5, 0, -2], 2500, 0.36, 0.5).slow, undefined);
  // a shorter thin clip (398 × 10 × 6 halves to 199 × 5 × 3) is quick to solve directly: nothing said
  assert.equal(loads.clipStress(block(199, 5, 3), [0.5, 0, -2], 2500, 0.36, 0.5).slow, undefined);
  const said = [];
  slowSolve((level, text, short, extra) => said.push({ level, text, short, ...extra }), 'j1: clip c1', r.slow);
  assert.deepEqual(
    said.map((x) => [x.level, x.code]),
    [['info', 'fea.slow']],
  );
  assert.match(said[0].text, /^j1: clip c1: the finite-element \(FE\) solve took the slow way: multigrid stopped/);
  // nothing is said where the solver gave no warning
  slowSolve(() => assert.fail('said a note with no warning'), 'j1: clip c1', undefined);
});
